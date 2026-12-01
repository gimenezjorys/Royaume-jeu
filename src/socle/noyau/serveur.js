// Le lien du jeu avec le serveur du village (phase 5) : inscription, connexion, et présence des joueurs.
// Le jeu fonctionne sans serveur : si le serveur ne répond pas, ces fonctions renvoient { ok: false, raison }
// et la partie solo continue. Adresse : data/socle/noyau/equilibrage.json, clé village (phase 7, Paulin 4 : adresse
// complète en ligne, https et wss ; en local, la machine qui sert le jeu, au port indiqué).
// Le jeton de session est gardé dans le navigateur (localStorage) : une simple commodité, jamais une donnée de partie.
// En ligne (serveur Cloudflare, serveur/cloudflare) : la session est vérifiée au démarrage, la partie est gardée aussi sur
// le serveur (nuage.js), et un joueur qui était au village y revient seul, même après une coupure du réseau.
// Phase 9 (mission Paulin 9-1) : pendant une partie commune ou d'entraînement, pas de village partagé.

import { lireDonnees } from './donnees.js';
import { emettre } from './diffusion.js';
import { modeDeLaPartie } from './meneur.js';
import { surUnPortail } from './portail.js';

const ZONE = 'socle/noyau';
const CLE_JETON = 'jeu-du-royaume.jeton';
const CLE_PSEUDO = 'jeu-du-royaume.pseudo';
const CLE_AU_VILLAGE = 'jeu-du-royaume.au-village';
const CLE_A_CHANGER = 'jeu-du-royaume.mot-de-passe-a-changer';
const NON_RETOUR = ['remplace', 'banni', 'expulse']; // fermetures après lesquelles on ne revient pas seul au village
const KEEPALIVE_MAX = 60000; // un envoi qui doit survivre à la page (keepalive) : corps plus petit que la limite des navigateurs
let socket = null;
let fermetureVoulue = false;
let essaisDeRetour = 0;
let minuterieDeRetour = null;
let pingMinuterie = null;
let ouverture = null; // la demande de ticket en route, avant l'ouverture du lien du village
let village = null; // { joueurs, roles, votes } tel que le serveur l'a envoyé, null hors du village

function reglages() {
  return lireDonnees(ZONE).village;
}

// Vrai pour un jeu ouvert en local : cet ordinateur, ou une adresse du réseau de la maison (téléphone en wifi).
function enLocal(hote) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hote) || hote.endsWith('.local') || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(hote);
}

// Vrai quand on sait où chercher le serveur : une adresse en ligne est réglée, ou le jeu est ouvert en local.
export function serveurConnu() {
  if (surUnPortail()) return false; // sur un portail de jeux : pas de compte ni de jeu en ligne (portail.js)
  return Boolean(reglages().adresse) || enLocal(window.location.hostname);
}

// Vrai pour le jeu ouvert en local (cette machine ou le réseau de la maison) : le serveur est alors celui de npm run serveur.
export function jeuEnLocal() {
  return enLocal(window.location.hostname);
}

// Vrai si le serveur répond (GET /sante) dans le délai. En ligne, on suppose qu'il répond (sans attendre).
export async function serveurJoignable(delaiMs) {
  if (!serveurConnu()) return false;
  if (!jeuEnLocal() && reglages().adresse) return true;
  const resultat = await appelerLeServeur('/sante', { methode: 'GET', delaiMs });
  return resultat.ok === true;
}

// L'adresse d'un chemin du serveur : en ligne, l'adresse des données (https, et wss pour le village) ; en local (ou
// sans adresse), la machine qui sert le jeu, au port des données. protocole : 'http:' ou 'ws:'.
export function adresseDuServeur(chemin, protocole = 'http:') {
  const { adresse, port } = reglages();
  const hote = window.location.hostname;
  const base = adresse && !enLocal(hote) ? new URL(adresse) : new URL(`http://${hote}:${port}`);
  if (protocole === 'ws:') base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  return new URL(chemin, base);
}

function lire(cle) {
  try {
    return window.localStorage.getItem(cle);
  } catch {
    return null;
  }
}

function garder(cle, valeur) {
  try {
    if (valeur) window.localStorage.setItem(cle, valeur);
    else window.localStorage.removeItem(cle);
  } catch {
    // Pas de stockage (navigation privée) : il faudra se reconnecter après un rechargement.
  }
}

function lireJeton() {
  return lire(CLE_JETON);
}

// Le jeton de session (pour le lien d'une partie commune, commune.js), ou null.
export function jetonDuCompte() {
  return lireJeton();
}

function garderJeton(jeton, pseudo = null) {
  const avant = pseudoConnecte();
  garder(CLE_JETON, jeton);
  garder(CLE_PSEUDO, jeton ? pseudo : null);
  if (avant !== pseudoConnecte()) emettre('compte_change', { pseudo: pseudoConnecte() });
}

// Le pseudo du compte connecté sur ce téléphone, ou null.
export function pseudoConnecte() {
  return lireJeton() ? lire(CLE_PSEUDO) : null;
}

// Vrai quand le lien avec le village est ouvert.
export function auVillage() {
  return socket?.readyState === WebSocket.OPEN;
}

// Le dernier état du village reçu ({ joueurs, roles: { role: pseudo ou null }, votes }), ou null hors du village.
export function etatDuVillage() {
  return village;
}

// Envoie un message au village (rôles, votes, opérations du stock). Renvoie faux hors du village.
export function envoyerAuVillage(message) {
  if (!auVillage()) return false;
  socket.send(JSON.stringify(message));
  return true;
}

// Appel HTTP vers le serveur. Une panne, un refus ou une attente trop longue renvoie { ok: false, raison, statut } au lieu
// de lever une erreur. avecJeton : la session du compte part avec la demande. keepalive : l'envoi survit à la page fermée
// (seulement pour un corps assez petit ; sinon envoi normal).
export async function appelerLeServeur(chemin, { methode = 'POST', corps, avecJeton = false, delaiMs = 0, keepalive = false } = {}) {
  const jeton = lireJeton();
  if (avecJeton && !jeton) return { ok: false, raison: 'pas_connecte' };
  const arret = delaiMs ? AbortSignal.timeout(delaiMs) : undefined;
  const texte = corps === undefined ? undefined : JSON.stringify(corps);
  try {
    const reponse = await fetch(adresseDuServeur(chemin), {
      method: methode,
      headers: { 'Content-Type': 'application/json', ...(avecJeton ? { Authorization: `Bearer ${jeton}` } : {}) },
      body: texte,
      signal: arret,
      ...(keepalive && (texte?.length ?? 0) < KEEPALIVE_MAX ? { keepalive: true } : {}),
    });
    const donnees = await reponse.json();
    if (avecJeton && reponse.status === 401 && lireJeton()) {
      // Le serveur a fermé la session (mot de passe reposé par un admin, sessions fermées) : on le dit (T4, bug 3).
      oublierLaSession();
      emettre('expulse_village', { raison: 'session' });
    }
    return { statut: reponse.status, ...(donnees.ok === undefined ? { ok: reponse.ok, ...donnees } : donnees) };
  } catch {
    return { ok: false, raison: 'hors_ligne' };
  }
}

// L'adresse d'un WebSocket du serveur, avec un ticket à usage unique (POST /ticket, V2 mission C) : le jeton du compte
// ne voyage jamais dans une adresse, que les serveurs écrivent dans leurs journaux. null sans compte, sans réseau ou
// si le serveur refuse.
export async function adresseDuLien(chemin) {
  const reponse = await appelerLeServeur('/ticket', { avecJeton: true });
  if (!reponse.ok || typeof reponse.ticket !== 'string') return null;
  const adresse = adresseDuServeur(chemin, 'ws:');
  adresse.searchParams.set('ticket', reponse.ticket);
  return adresse;
}

function appeler(chemin, corps) {
  return appelerLeServeur(chemin, { corps });
}

// La session n'est plus valable (expirée, compte banni ou supprimé) : on l'oublie, la partie continue en solo.
function oublierLaSession() {
  garder(CLE_AU_VILLAGE, null);
  quitterLeVillage();
  garderJeton(null);
}

// Au démarrage : la session gardée est-elle encore valable ? Renvoie { ok, pseudo } ; hors ligne, on la garde telle quelle.
export async function verifierLaSession(delaiMs) {
  if (!lireJeton()) return { ok: false, raison: 'pas_connecte' };
  const resultat = await appelerLeServeur('/compte', { methode: 'GET', avecJeton: true, delaiMs });
  if (resultat.ok && resultat.pseudo !== lire(CLE_PSEUDO)) garderJeton(lireJeton(), resultat.pseudo);
  return resultat;
}

// Crée un compte. Renvoie { ok, pseudo } ou { ok: false, raison } (pseudo, mot_de_passe, pris, hors_ligne).
export function inscrire(pseudo, motDePasse) {
  // raisonsPrecises : ce jeu sait dire les refus de la mission C (mot_de_passe_faible, grossier).
  return appeler('/inscription', { pseudo, motDePasse, raisonsPrecises: true });
}

// Ouvre une session : garde le jeton. Renvoie { ok, pseudo } ou { ok: false, raison }.
export async function seConnecter(pseudo, motDePasse) {
  const resultat = await appeler('/connexion', { pseudo, motDePasse });
  if (resultat.ok) {
    garderJeton(resultat.jeton, resultat.pseudo);
    garder(CLE_A_CHANGER, resultat.aChanger ? '1' : null);
  }
  return resultat.ok ? { ok: true, pseudo: resultat.pseudo, aChanger: Boolean(resultat.aChanger) } : resultat;
}

// Vrai tant que le mot de passe du compte connecté est celui qu'un administrateur a posé (aChanger à la connexion) :
// le jeu demande alors d'en choisir un autre avant tout (V2, G3+ ; gardé sur ce téléphone, il tient un rechargement).
export function motDePasseAChanger() {
  return Boolean(lireJeton()) && lire(CLE_A_CHANGER) === '1';
}

// Ferme la session et le lien avec le village.
export function seDeconnecter() {
  if (lireJeton()) appelerLeServeur('/deconnexion', { avecJeton: true });
  garder(CLE_AU_VILLAGE, null);
  quitterLeVillage();
  garderJeton(null);
}

// V2, mission C : le joueur change son mot de passe (les autres appareils sont déconnectés) ; { ok } ou { ok: false, raison }
// (identifiants, mot_de_passe, mot_de_passe_faible, trop_d_essais).
export async function changerLeMotDePasse(ancien, nouveau) {
  const resultat = await appelerLeServeur('/compte/mot-de-passe', { corps: { ancien, nouveau }, avecJeton: true });
  if (resultat.ok) garder(CLE_A_CHANGER, null);
  return resultat;
}

// V2, mission C : le joueur efface son compte et tout ce que le serveur garde de lui (parties en ligne, guilde, royaume).
// La partie du téléphone reste. { ok } ou { ok: false, raison }.
export async function supprimerSonCompte(motDePasse) {
  const resultat = await appelerLeServeur('/compte/supprimer', { corps: { motDePasse }, avecJeton: true });
  if (resultat.ok) oublierLaSession();
  return resultat;
}

// Rejoint le village avec le jeton gardé. Renvoie { ok } ; les joueurs présents arrivent par l'événement joueurs_village.
// Pas de village pendant une partie commune ou d'entraînement ({ ok: false, raison: 'commune' }).
export function rejoindreLeVillage() {
  const jeton = lireJeton();
  if (modeDeLaPartie() !== 'solo') return { ok: false, raison: 'commune' };
  if (!jeton) return { ok: false, raison: 'pas_connecte' };
  if (socket || ouverture) return { ok: true };
  fermetureVoulue = false;
  garder(CLE_AU_VILLAGE, '1');
  // Le lien s'ouvre dès que le serveur a donné son ticket ; sans ticket (réseau coupé), on réessaie comme après une coupure.
  ouverture = adresseDuLien('/village').then((adresse) => {
    ouverture = null;
    if (fermetureVoulue || socket) return;
    if (!adresse) return void prevoirLeRetour();
    ouvrirLeVillage(adresse);
  });
  return { ok: true };
}

function ouvrirLeVillage(adresse) {
  try {
    socket = new WebSocket(adresse);
  } catch {
    return void prevoirLeRetour();
  }
  const celleCi = socket;
  socket.addEventListener('message', (evenement) => recevoir(evenement.data));
  socket.addEventListener('close', () => {
    if (socket !== celleCi) return;
    socket = null;
    arreterLePing();
    changerLeVillage(null);
    if (!fermetureVoulue) prevoirLeRetour();
  });
  socket.addEventListener('open', () => {
    essaisDeRetour = 0;
    demarrerLePing();
  });
}

export function quitterLeVillage() {
  fermetureVoulue = true;
  garder(CLE_AU_VILLAGE, null);
  clearTimeout(minuterieDeRetour);
  arreterLePing();
  if (socket) socket.close();
  socket = null;
}

// Le lien s'est coupé sans que le joueur quitte le village (réseau, téléphone en veille, serveur mis à jour) : on y
// revient seul, de plus en plus lentement (retourSecondes, data/socle/noyau clé village).
function prevoirLeRetour() {
  const attentes = reglages().retourSecondes;
  const attente = attentes[Math.min(essaisDeRetour, attentes.length - 1)];
  essaisDeRetour += 1;
  clearTimeout(minuterieDeRetour);
  minuterieDeRetour = setTimeout(() => {
    if (!socket && lire(CLE_AU_VILLAGE) && lireJeton()) rejoindreLeVillage();
  }, attente * 1000);
}

// Au démarrage : un joueur qui était au village quand il a quitté le jeu y revient.
export function revenirAuVillage() {
  if (modeDeLaPartie() !== 'solo') return;
  if (lire(CLE_AU_VILLAGE) && lireJeton() && serveurConnu()) rejoindreLeVillage();
}

// Le serveur nous met dehors : ce compte s'est connecté ailleurs (remplace), un administrateur l'a expulsé ou banni.
function etreExpulse(raison) {
  fermetureVoulue = true;
  if (raison !== 'remplace') garder(CLE_AU_VILLAGE, null);
  if (raison === 'banni') oublierLaSession();
  emettre('expulse_village', { raison });
}

function recevoir(brut) {
  let message;
  try {
    message = JSON.parse(brut);
  } catch {
    return;
  }
  if (message.type === 'village') {
    emettre('joueurs_village', { joueurs: message.joueurs });
    changerLeVillage({ joueurs: message.joueurs, roles: message.roles, votes: message.votes });
  }
  if (message.type === 'vote_termine') emettre('vote_termine', { vote: message.vote, adopte: message.adopte });
  if (message.type === 'operations') emettre('operations_village', { operations: message.operations });
  if (message.type === 'refus') emettre('refus_village', { raison: message.raison });
  if (message.type === 'message') emettre('message_recu', { de: message.de, id: message.id, moment: message.moment });
  if (message.type === 'bloques') emettre('bloques_change', { bloques: message.bloques });
  if (message.type === 'classement') emettre('classement_recu', { liste: message.liste, moi: message.moi });
  if (message.type === 'expulse') etreExpulse(message.raison);
  if (message.type === 'partie_modifiee') emettre('partie_modifiee', {});
  if (message.type === 'guerre') emettre('guerre_village', { de: message.de, sujet: message.sujet, ville: message.ville, valeur: message.valeur });
}

function changerLeVillage(nouveau) {
  if (!nouveau && !village) return;
  village = nouveau;
  emettre('village_change', { village });
}

// Un ping régulier garde la connexion ouverte sur un téléphone qui met la page en veille.
function demarrerLePing() {
  arreterLePing();
  pingMinuterie = setInterval(() => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }));
  }, reglages().pingSecondes * 1000);
}

function arreterLePing() {
  if (pingMinuterie) clearInterval(pingMinuterie);
  pingMinuterie = null;
}
