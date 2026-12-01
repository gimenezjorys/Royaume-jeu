// La partie commune (phase 9, mission Paulin 9-1) : une partie jouée à plusieurs, gardée et relayée par le serveur
// (serveur/cloudflare/communes.js, contrat : docs/contrats/communs.md). Le meneur (désigné par le serveur) fait tourner
// la partie comme en solo : il joue les actions, envoie son état aux autres (zone par zone, seulement ce qui a changé,
// au plus toutes les etatMs ; l'état complet toutes les completSecondes) et la sauvegarde sur le serveur. Les autres
// (suiveurs) montrent l'état reçu (etat_synchronise) et envoient leurs actions au meneur. Le meneur part : un autre
// reprend l'état qu'il a en main ; personne : la partie attend sur le serveur, et le premier qui revient la mène et
// rattrape l'absence, comme en solo. Rien de tout cela ne tourne en solo.
// Réglages : data/socle/noyau/equilibrage.json, clé communes (lue aussi par le serveur) ; textes : commune.raison.*.

import { maintenant } from './calendrier.js';
import { deballer } from './coffre.js';
import { ecouter, emettre } from './diffusion.js';
import { lireDonnees, texte, ZONES } from './donnees.js';
import { brancherLEnvoiAuMeneur, jouableAvantLeDemarrage, jouerIci, refuser } from './actions.js';
import { codeDeLEmplacement, garderLaRevisionDeLaCommune, revisionDeLaCommune } from './emplacements.js';
import { partieDe } from './etat.js';
import { personnageDe, poserLesPersonnages } from './joueur.js';
import { noter } from './journal.js';
import { jeMene, poserLeStatut, revenirAuSolo, statutDeLaCommune } from './meneur.js';
import { charger, compterLAbsence, garderLaCopieEnSolo, poserUnEtat, prendreLaPartie, signalerLeRetour, texteDeLaPartie, VERSION } from './sauvegarde.js';
import { adresseDuLien, appelerLeServeur, pseudoConnecte, serveurConnu } from './serveur.js';

const ZONE = 'socle/noyau';
const MS = 1000;
const OUVERT = 1; // WebSocket.OPEN
const PING = JSON.stringify({ type: 'ping' });
const CLE_OUVRIR = 'jeu-du-royaume.ouvrir'; // sessionStorage : la partie à ouvrir au rechargement, sans l'accueil
const CLE_AVIS = 'jeu-du-royaume.avis'; // sessionStorage : pourquoi on revient à l'accueil
const REFUS_DEFINITIFS = ['jeton', 'code', 'inconnue', 'pas_membre']; // refus du lien : on ne revient pas seul

const statut = statutDeLaCommune();
let emplacement = null; // l'emplacement de la partie commune ouverte
let lien = null; // le WebSocket de la partie
let ouvertureEnCours = false; // un ticket est demandé au serveur, le lien va s'ouvrir
let fermetureVoulue = false;
let expulse = false;
let essaisDeRetour = 0;
let minuterieDeRetour = null;
let attenteDeLaBienvenue = null; // { resoudre, minuterie } pendant l'ouverture
let attenteDuComplet = null; // fonction appelée au premier état complet
let enOuverture = false; // une décision sur le meneur est en cours (ouverture, retour) : les présences attendent
let meneurAnnonce = null; // le dernier meneur dit par le serveur
let branchee = false;
let veille = null;
let modifieeParLAdmin = false; // la partie vient d'être changée par un administrateur : on recharge, on n'envoie plus
const RAISON_MODIFIEE = 'modifiee'; // la raison de fermeture du lien quand un administrateur a changé la partie
let battement = null;
let dernierMessageLe = 0; // tout message du serveur (pong compris) : le lien vit
let dernierPingLe = 0;
let derniereVeilleLe = 0;
let dernierEtatLe = 0; // dernier état reçu du meneur (chez un suiveur)
let muetSignaleLe = 0;
let demandeLe = 0;
let fermerApresLEnvoi = false; // page cachée chez le meneur : le lien se ferme une fois la sauvegarde partie
const enAttente = new Map(); // id → { nom, repondre, minuterie } : actions parties au meneur
let prochainId = 1;
const cache = new Map(); // zone → JSON envoyé à tous (chez le meneur)
let dernierCompletLe = 0;
const positions = new Map(); // pseudo → { lieu, x, y }
let dernierePosition = null;
let dernierePositionEnvoyee = null;
const departsPrevus = new Map(); // pseudo → minuterie de l'annonce du départ
const partisAnnonces = new Set();
let envoiEnCours = null;
let dernierEnvoye = null;
let envoyeLe = 0;
let sante = null; // la promesse de GET /sante, demandée une fois

function reglages() {
  return lireDonnees(ZONE).communes;
}

// La version de ce jeu pour la partie commune : deux jeux de versions différentes ne jouent pas ensemble.
export function versionDeLaCommune() {
  return `${reglages().protocole}.${VERSION}`;
}

function chemin(suite) {
  return `/communes/${statut.code}${suite}`;
}

// ----- Mémoire de la page (sessionStorage) : ouvrir directement une partie, ou un avis pour l'accueil -----

function garderPourLeRechargement(cle, valeur) {
  try {
    window.sessionStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    // Pas de stockage : l'accueil s'ouvrira simplement.
  }
}

function reprendreDuRechargement(cle) {
  try {
    const lu = JSON.parse(window.sessionStorage.getItem(cle) ?? 'null');
    window.sessionStorage.removeItem(cle);
    return lu && typeof lu === 'object' ? lu : null;
  } catch {
    return null;
  }
}

// Au rechargement suivant, ouvrir tout de suite cette partie ({ emplacement }, ou un choix complet de l'accueil).
export function demanderLOuverture(choix) {
  garderPourLeRechargement(CLE_OUVRIR, choix);
}

// Au démarrage : la partie à ouvrir sans passer par l'accueil, ou null (lue une fois).
export function ouvertureDemandee() {
  return reprendreDuRechargement(CLE_OUVRIR);
}

// Au démarrage : pourquoi on revient à l'accueil ({ raison, createur }), ou null (lu une fois).
export function avisDuDemarrage() {
  return reprendreDuRechargement(CLE_AVIS);
}

// Retour à l'accueil, qui dira pourquoi (avis : { raison, createur }). Le rechargement attend le tour suivant : une
// fenêtre que l'accueil vient de fermer rend son entrée d'historique à ce moment-là, et l'annulerait (docs/pieges.md).
export function retournerALAccueil(avis) {
  garderPourLeRechargement(CLE_AVIS, avis);
  setTimeout(() => window.location.reload());
}

// Recharge la page sur cette partie commune (règle 2 : la sauvegarde du serveur est reprise au démarrage).
// Corrigé le 25 novembre 2026 (Jorys : les ressources changées depuis la page admin ne restaient pas dans une partie
// commune) : plus aucun envoi, puis la page recharge sur la sauvegarde du serveur.
function reprendreApresLAdmin() {
  modifieeParLAdmin = true;
  lien = null;
  emettre('partie_modifiee', {});
  rechargerSurLaCommune();
}

function rechargerSurLaCommune() {
  fermetureVoulue = true;
  demanderLOuverture({ emplacement });
  window.location.reload();
}

// L'absence d'une partie commune (V2, mission M) : c'est le serveur qui la tient et il ne la donne qu'une fois, au
// meneur (POST /communes/<code>/absence). Les gains et les nuits hors ligne ne sont donc pris qu'une fois, même si deux
// téléphones ouvrent la partie l'un après l'autre. Un serveur d'avant (sans absenceCommune dans /sante), ou qui ne
// répond pas : l'heure de ce téléphone, comme avant.
async function compterLAbsenceDeLaCommune() {
  const connu = (await lireLaSante())?.absenceCommune === true;
  const reponse = connu ? await appelerLeServeur(chemin('/absence'), { avecJeton: true, delaiMs: lireDonnees(ZONE).nuage.delaiMs }) : null;
  compterLAbsence(reponse?.ok ? reponse.secondes : null);
}

// ----- Serveur : possible ? créer, rejoindre -----

// La réponse de GET /sante (null : serveur injoignable, redemandée la fois suivante).
async function lireLaSante() {
  if (!sante) sante = appelerLeServeur('/sante', { methode: 'GET', delaiMs: lireDonnees(ZONE).nuage.delaiMs }).then((r) => (r.ok ? r : null));
  const reponse = await sante;
  if (reponse === null) sante = null;
  return reponse;
}

async function serveurDesCommunes() {
  const reponse = await lireLaSante();
  if (reponse === null) return null;
  return reponse.communes === true ? 'oui' : 'ancien';
}

// 'oui' | 'sans_compte' | 'hors_ligne' | 'ancien' (un serveur d'avant les parties communes : aucune route /communes).
export async function communesPossibles() {
  if (!serveurConnu()) return 'hors_ligne';
  const serveur = await serveurDesCommunes();
  if (serveur === null) return 'hors_ligne';
  if (serveur === 'ancien') return 'ancien';
  return pseudoConnecte() ? 'oui' : 'sans_compte';
}

// La raison d'un refus quand le serveur ne permet pas les parties communes.
function raisonDuServeur(possible) {
  return { ancien: 'serveur_ancien', sans_compte: 'jeton' }[possible] ?? 'hors_ligne';
}

// POST /communes : { ok, code, joueursMax } ou { ok: false, raison }.
export async function creerUneCommune() {
  const possible = await communesPossibles();
  if (possible !== 'oui') return { ok: false, raison: raisonDuServeur(possible) };
  return appelerLeServeur('/communes', { methode: 'POST', avecJeton: true, corps: {}, delaiMs: lireDonnees(ZONE).nuage.delaiMs });
}

// POST /communes/rejoindre { code } : { ok, code, deja, createur, membres, joueursMax } ou { ok: false, raison }.
export async function rejoindreUneCommune(code) {
  const possible = await communesPossibles();
  if (possible !== 'oui') return { ok: false, raison: raisonDuServeur(possible) };
  return appelerLeServeur('/communes/rejoindre', { methode: 'POST', avecJeton: true, corps: { code: String(code ?? '') }, delaiMs: lireDonnees(ZONE).nuage.delaiMs });
}

// ----- Renvoyer un joueur (phase 9, Paulin 9-2 ; question F2 : seul le créateur) -----

// Vrai si ce téléphone peut renvoyer un joueur de la partie commune ouverte (il l'a créée).
export function peutRenvoyer() {
  return statut.mode === 'commune' && statut.moi !== null && statut.moi === statut.createur;
}

// POST /communes/<code>/renvoyer { pseudo } : { ok, membres } ou { ok: false, raison }. Un serveur d'avant le renvoi
// (sans renvoi dans /sante) n'est pas appelé : serveur_ancien.
export async function renvoyerUnJoueur(pseudo) {
  if (!peutRenvoyer()) return { ok: false, raison: 'pas_createur' };
  if (pseudo === statut.moi) return { ok: false, raison: 'soi' };
  const serveur = await lireLaSante();
  if (serveur === null) return { ok: false, raison: 'hors_ligne' };
  if (serveur.renvoi !== true) return { ok: false, raison: 'serveur_ancien' };
  return appelerLeServeur(chemin('/renvoyer'), { methode: 'POST', avecJeton: true, corps: { pseudo: String(pseudo ?? '') }, delaiMs: lireDonnees(ZONE).nuage.delaiMs });
}

// ----- Le lien -----

function lienOuvert() {
  return lien?.readyState === OUVERT;
}

function envoyerTexte(message) {
  if (!lienOuvert()) return false;
  try {
    lien.send(message);
    return true;
  } catch {
    return false;
  }
}

function envoyer(message) {
  try {
    return envoyerTexte(JSON.stringify(message));
  } catch (erreur) {
    noter('message de la partie commune illisible', erreur?.message ?? String(erreur));
    return false;
  }
}

// Ouvre le WebSocket de la partie. attendre : l'ouverture attend l'accueil du serveur (bienvenue) et rend
// { ok, bienvenue } ou { ok: false, raison } ; sinon (retour après une coupure), la bienvenue est traitée à son arrivée.
function ouvrirLeLien({ attendre = false } = {}) {
  if (ouvertureEnCours) return Promise.resolve({ ok: false, raison: 'hors_ligne' });
  ouvertureEnCours = true;
  fermetureVoulue = false;
  // V2, mission C : le lien s'ouvre avec un ticket à usage unique, demandé d'abord au serveur (plus de jeton dans l'adresse).
  return new Promise((resoudre) => adresseDuLien(chemin('/direct')).then((adresse) => {
    ouvertureEnCours = false;
    let socket = null;
    try {
      if (adresse && !fermetureVoulue && !lien) {
        adresse.searchParams.set('version', versionDeLaCommune());
        socket = new WebSocket(adresse);
      }
    } catch {
      socket = null;
    }
    if (!socket) {
      resoudre({ ok: false, raison: 'hors_ligne' });
      // Pas de ticket (réseau coupé) : nouvel essai plus tard, comme après une coupure.
      if (!lien && !fermetureVoulue && !expulse && statut.mode === 'commune') prevoirLeRetour();
      return;
    }
    lien = socket;
    dernierMessageLe = Date.now();
    if (attendre) attenteDeLaBienvenue = { resoudre, minuterie: setTimeout(() => finirLAttente({ ok: false, raison: 'hors_ligne' }), reglages().connexionMs) };
    else resoudre({ ok: true });
    socket.addEventListener('message', (evenement) => {
      if (lien === socket) recevoir(evenement.data);
    });
    socket.addEventListener('close', (evenement) => {
      if (lien !== socket) return;
      // Un administrateur vient de changer la partie sur le serveur (ressources) : on la reprend telle quelle, sans rien
      // renvoyer d'ici (sinon le meneur l'écraserait avec son état, et le changement serait perdu).
      if (evenement.reason === RAISON_MODIFIEE) return reprendreApresLAdmin();
      apresLaFermeture();
    });
  }));
}

function finirLAttente(resultat) {
  const attente = attenteDeLaBienvenue;
  if (!attente) return;
  attenteDeLaBienvenue = null;
  clearTimeout(attente.minuterie);
  if (!resultat.ok) fermerLeLien();
  attente.resoudre(resultat);
}

// Fermeture voulue : pas de retour seul.
function fermerLeLien() {
  fermetureVoulue = true;
  clearTimeout(minuterieDeRetour);
  const ancien = lien;
  if (!ancien) return;
  try {
    ancien.close();
  } catch {
    // Déjà fermé.
  }
  if (lien === ancien) apresLaFermeture();
}

// Le lien s'est fermé (voulu ou non) : plus de meneur connu (l'horloge s'arrête), les actions en route échouent.
function apresLaFermeture() {
  lien = null;
  finirLAttente({ ok: false, raison: 'hors_ligne' });
  refuserLesActionsEnAttente('hors_ligne');
  if (statut.mode !== 'commune') return;
  const avant = statut.meneur;
  poserLeStatut({ meneur: null, membres: statut.membres.map((m) => ({ ...m, enLigne: false })) });
  if (avant !== null) emettre('meneur_change', { meneur: null, avant, passation: false });
  if (!fermetureVoulue && !expulse) prevoirLeRetour();
}

// Coupure non voulue : nouvel essai après retourSecondes (la dernière attente se répète).
function prevoirLeRetour() {
  const attentes = reglages().retourSecondes;
  const attente = attentes[Math.min(essaisDeRetour, attentes.length - 1)];
  essaisDeRetour += 1;
  clearTimeout(minuterieDeRetour);
  minuterieDeRetour = setTimeout(rouvrir, attente * MS);
}

function rouvrir() {
  if (lien || expulse || statut.mode !== 'commune' || document.hidden) return;
  ouvrirLeLien();
}

// Un lien à moitié ouvert (réseau mobile) reste OPEN dans le navigateur : sans aucun message pendant lienMortMs, il est
// lâché et refait.
function relancerLeLien() {
  const ancien = lien;
  lien = null;
  try {
    ancien?.close();
  } catch {
    // Déjà fermé.
  }
  fermetureVoulue = false;
  apresLaFermeture();
}

// ----- Ce qui arrive du serveur -----

function recevoir(brut) {
  dernierMessageLe = Date.now();
  let message;
  try {
    message = JSON.parse(brut);
  } catch {
    return;
  }
  if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.type !== 'string') return;
  const traiter = {
    bienvenue: recevoirLaBienvenue,
    presence: recevoirLaPresence,
    etat: recevoirLEtat,
    action: recevoirUneAction,
    reponse: recevoirUneReponse,
    demande_etat: repondreALaDemande,
    position: recevoirUnePosition,
    refus: recevoirUnRefus,
    expulse: (m) => etreExpulse(typeof m.raison === 'string' ? m.raison : 'expulse'),
  }[message.type];
  traiter?.(message);
}

function pseudoLisible(pseudo) {
  return typeof pseudo === 'string' && pseudo !== '' ? pseudo : null;
}

function lireLesMembres(liste) {
  if (!Array.isArray(liste)) return statut.membres;
  return liste
    .filter((m) => m && pseudoLisible(m.pseudo))
    .map((m) => ({ pseudo: m.pseudo, enLigne: m.enLigne === true, version: typeof m.version === 'string' ? m.version : null }));
}

function versionDe(pseudo, membres = statut.membres) {
  return membres.find((m) => m.pseudo === pseudo)?.version ?? null;
}

// Vrai si le meneur (ou, sans meneur, n'importe quel autre joueur en ligne) n'a pas la version de ce jeu.
function versionDifferente(meneur, membres) {
  const mienne = versionDeLaCommune();
  const autres = membres.filter((m) => m.enLigne && m.pseudo !== statut.moi && (meneur === null || m.pseudo === meneur));
  return autres.some((m) => m.version !== mienne);
}

function autresEnLigne() {
  return statut.membres.some((m) => m.enLigne && m.pseudo !== statut.moi);
}

function recevoirLaBienvenue(message) {
  const membres = lireLesMembres(message.membres);
  const meneur = pseudoLisible(message.meneur);
  meneurAnnonce = meneur;
  poserLeStatut({ membres, createur: pseudoLisible(message.createur) ?? statut.createur });
  essaisDeRetour = 0;
  if (attenteDeLaBienvenue) return finirLAttente({ ok: true, bienvenue: { meneur, membres, createur: statut.createur } });
  apresLeRetour(meneur);
}

function recevoirUnRefus(message) {
  const raison = typeof message.raison === 'string' ? message.raison : 'erreur';
  if (attenteDeLaBienvenue) return finirLAttente({ ok: false, raison });
  if (REFUS_DEFINITIFS.includes(raison)) return etreExpulse(raison);
  if (raison === 'pas_meneur') return perdreLaMain();
  noter('partie commune : refus du serveur', raison);
}

function recevoirLaPresence(message) {
  poserLeStatut({ membres: lireLesMembres(message.membres) });
  if (pseudoLisible(message.arrive)) annoncerLArrivee(message.arrive);
  if (pseudoLisible(message.parti)) prevoirLeDepart(message.parti);
  meneurAnnonce = pseudoLisible(message.meneur);
  if (!enOuverture && meneurAnnonce !== statut.meneur) changerDeMeneur(statut.meneur, meneurAnnonce);
}

// ----- Arrivées et départs -----

function annoncerLArrivee(pseudo) {
  if (pseudo === statut.moi) return;
  renvoyerMaPosition();
  // Revenu avant que son départ soit annoncé (page rechargée, application changée) : ni départ, ni arrivée.
  if (departsPrevus.has(pseudo)) {
    clearTimeout(departsPrevus.get(pseudo));
    departsPrevus.delete(pseudo);
    return;
  }
  partisAnnonces.delete(pseudo);
  emettre('joueur_rejoint', { pseudo });
}

function prevoirLeDepart(pseudo) {
  if (pseudo === statut.moi || departsPrevus.has(pseudo) || partisAnnonces.has(pseudo)) return;
  departsPrevus.set(pseudo, setTimeout(() => {
    departsPrevus.delete(pseudo);
    if (statut.membres.find((m) => m.pseudo === pseudo)?.enLigne) return;
    partisAnnonces.add(pseudo);
    positions.delete(pseudo);
    emettre('joueur_parti', { pseudo });
  }, reglages().departAnnonceMs));
}

// ----- Le meneur -----

// Ce téléphone mène : son état fait foi, l'horloge tourne (jeMene), et les autres reçoivent tout son état.
function devenirMeneur() {
  poserLeStatut({ meneur: statut.moi, synchro: true });
  cache.clear();
  dernierCompletLe = 0;
  poserLesPersonnages(statut.createur);
}

function refuserLesActionsEnAttente(raison) {
  for (const id of [...enAttente.keys()]) terminer(id, { ok: false, raison: texte(ZONE, `commune.raison.${raison}`) });
}

// La présence dit un autre meneur que celui connu.
function changerDeMeneur(avant, apres) {
  if (apres !== null && apres === statut.moi) return prendreLaMainEnDirect(avant);
  // Une action partie à l'ancien meneur n'est jamais renvoyée au nouveau (elle serait jouée deux fois).
  refuserLesActionsEnAttente('meneur_parti');
  poserLeStatut({ meneur: apres });
  dernierEtatLe = Date.now();
  if (apres !== null && versionDifferente(apres, statut.membres)) return partirPourLaVersion();
  if (apres !== null) demanderLEtat();
  emettre('meneur_change', { meneur: apres, avant, passation: false });
}

// Passation en direct : un suiveur à jour, lien ouvert, garde l'état reçu et mène, sans absence. Sinon, il repart de la
// sauvegarde du serveur (rechargement).
function prendreLaMainEnDirect(avant) {
  if (!statut.synchro || !lienOuvert()) return rechargerSurLaCommune();
  refuserLesActionsEnAttente('meneur_parti');
  devenirMeneur();
  partieDe(ZONE).vueLe = maintenant();
  emettre('meneur_change', { meneur: statut.moi, avant, passation: true });
  envoyerLaCommune();
}

// Le serveur dit que ce téléphone ne mène plus (sauvegarde refusée, état refusé) : il suit, et redemande l'état.
function perdreLaMain() {
  if (statut.meneur !== statut.moi) return;
  poserLeStatut({ meneur: null });
  emettre('meneur_change', { meneur: null, avant: statut.moi, passation: false });
  demanderLEtat();
}

// Le lien revient en cours de partie (coupure, page revenue).
async function apresLeRetour(meneur) {
  if (versionDifferente(meneur, statut.membres)) return partirPourLaVersion();
  const avant = statut.meneur;
  if (meneur !== statut.moi) {
    poserLeStatut({ meneur });
    dernierEtatLe = Date.now();
    if (meneur !== null) demanderLEtat();
    if (meneur !== avant) emettre('meneur_change', { meneur, avant, passation: false });
    return;
  }
  // Règle 3 : quelqu'un a mené pendant l'absence de ce téléphone (sa révision a avancé) : on recharge sur la sauvegarde
  // du serveur plutôt que de remplacer la partie à chaud.
  enOuverture = true;
  const lu = await appelerLeServeur(chemin('/sauvegarde'), { methode: 'GET', avecJeton: true, delaiMs: lireDonnees(ZONE).nuage.delaiMs });
  enOuverture = false;
  if (!lu.ok || lu.revision > revisionDeLaCommune(emplacement)) return rechargerSurLaCommune();
  if (meneurAnnonce !== statut.moi) return changerDeMeneur(avant, meneurAnnonce);
  devenirMeneur();
  await compterLAbsenceDeLaCommune();
  signalerLeRetour();
  emettre('meneur_change', { meneur: statut.moi, avant, passation: false });
}

// Le meneur a une autre version : ce téléphone ne joue pas avec lui.
function partirPourLaVersion() {
  expulse = true;
  fermerLeLien();
  emettre('expulse_commune', { raison: 'version' });
  retournerALAccueil({ raison: 'version' });
}

function etreExpulse(raison) {
  if (expulse) return;
  expulse = true;
  fermerLeLien();
  // Renvoyé (ou plus membre) : la copie de la partie reste à ce joueur, en solo (Paulin 9-2).
  if (emplacement && (raison === 'renvoye' || raison === 'pas_membre')) garderLaCopieEnSolo(emplacement, statut.moi);
  emettre('expulse_commune', { raison });
  setTimeout(() => retournerALAccueil({ raison }), lireDonnees(ZONE).nuage.rechargementMs);
}

// ----- L'état en direct -----

// Chez le meneur : envoie les zones dont le JSON a changé (toutes si complet), à tous, ou au seul pour (alors le cache ne
// bouge pas). Un message vide est le battement : le meneur est vivant.
function envoyerLEtat({ complet = false, pour = null } = {}) {
  const morceaux = [];
  const nouveaux = [];
  for (const zone of ZONES) {
    const json = JSON.stringify(partieDe(zone) ?? {});
    if (!complet && cache.get(zone) === json) continue;
    morceaux.push(`${JSON.stringify(zone)}:${json}`);
    if (!pour) nouveaux.push([zone, json]);
  }
  const destinataire = pour ? `,"pour":${JSON.stringify(pour)}` : '';
  const message = `{"type":"etat","complet":${complet}${destinataire},"zones":{${morceaux.join(',')}}}`;
  if (message.length > reglages().messageMax) {
    noter('état de la partie commune trop gros, pas envoyé', message.length);
    return false;
  }
  if (!envoyerTexte(message)) return false;
  for (const [zone, json] of nouveaux) cache.set(zone, json);
  if (complet && !pour) dernierCompletLe = Date.now();
  return true;
}

// À chaque tour de etatMs, chez le meneur, quand un autre joueur est en ligne.
function battre() {
  if (statut.mode !== 'commune' || !jeMene() || !lienOuvert() || !autresEnLigne()) return;
  envoyerLEtat({ complet: Date.now() - dernierCompletLe >= reglages().completSecondes * MS });
}

function demanderLEtat() {
  demandeLe = Date.now();
  envoyer({ type: 'demande_etat' });
}

// Un suiveur demande l'état complet (il arrive, ou il revient) : il l'a tout de suite, l'état est en mémoire.
function repondreALaDemande(message) {
  if (jeMene() && pseudoLisible(message.de)) envoyerLEtat({ complet: true, pour: message.de });
}

// Chez un suiveur : l'état du meneur. Un partiel avant le premier complet est ignoré.
function recevoirLEtat(message) {
  if (statut.mode !== 'commune' || jeMene()) return;
  const { zones } = message;
  if (!zones || typeof zones !== 'object' || Array.isArray(zones)) return;
  dernierEtatLe = Date.now();
  const complet = message.complet === true;
  if (!complet && !statut.synchro) return;
  const posees = poserUnEtat(zones);
  if (complet) {
    poserLeStatut({ synchro: true });
    attenteDuComplet?.();
  }
  emettre('etat_synchronise', { complet, zones: posees });
}

// ----- Les actions -----

// Chez un suiveur : l'action part au meneur ; la promesse se résout à sa réponse, ou sur un échec (délai, lien coupé,
// meneur changé), qui émet action_refusee.
function envoyerUneAction(nom, donnees) {
  return new Promise((repondre) => {
    const id = prochainId;
    prochainId += 1;
    const minuterie = setTimeout(() => terminer(id, { ok: false, raison: texte(ZONE, 'commune.raison.sans_reponse') }), reglages().reponseMs);
    enAttente.set(id, { nom, repondre, minuterie });
    if (!lienOuvert()) return terminer(id, { ok: false, raison: texte(ZONE, 'commune.raison.hors_ligne') });
    if (statut.meneur === null) return terminer(id, { ok: false, raison: texte(ZONE, 'commune.raison.sans_meneur') });
    if (!envoyer({ type: 'action', id, nom, donnees })) terminer(id, { ok: false, raison: texte(ZONE, 'commune.raison.hors_ligne') });
  });
}

function terminer(id, reponse) {
  const enCours = enAttente.get(id);
  if (!enCours) return;
  enAttente.delete(id);
  clearTimeout(enCours.minuterie);
  enCours.repondre(reponse.ok ? reponse : refuser(enCours.nom, reponse));
}

// Une raison du serveur (sans_meneur, trop_gros, invalide) devient un texte ; celle du meneur est déjà un texte.
function traduire(raison) {
  if (typeof raison !== 'string' || !raison) return null;
  if (!/^[a-z_]+$/.test(raison)) return raison;
  const cle = `commune.raison.${raison}`;
  const traduite = texte(ZONE, cle);
  return traduite === cle ? raison : traduite;
}

function recevoirUneReponse(message) {
  if (!Number.isInteger(message.id) || !enAttente.has(message.id)) return;
  const reponse = { ok: message.ok === true, raison: traduire(message.raison) };
  if (Object.hasOwn(message, 'valeur')) reponse.valeur = message.valeur;
  terminer(message.id, reponse);
}

// Chez le meneur : l'action d'un autre, jouée dès son arrivée, donc dans l'ordre d'arrivée (décision F5). Tant que la
// partie n'a pas démarré ici (création du personnage, ou main donnée et décision en cours), seules les actions
// avantLeDemarrage se jouent ; les autres sont refusées tout de suite, jamais gardées pour plus tard (leur auteur,
// sans réponse, croirait à un refus, et la referait).
function recevoirUneAction(message) {
  const { de, id, nom, donnees } = message;
  const pourMoi = jeMene() || meneurAnnonce === statut.moi; // la main m'est donnée, la décision est en cours
  if (!pourMoi || !Number.isInteger(id) || !pseudoLisible(de)) return;
  let reponse;
  if (!jeMene() || !(branchee || jouableAvantLeDemarrage(String(nom)))) {
    reponse = { ok: false, raison: texte(ZONE, 'commune.raison.pas_pret', { pseudo: statut.moi }) };
  } else if (versionDe(de) !== versionDeLaCommune()) {
    reponse = { ok: false, raison: texte(ZONE, 'commune.raison.version') };
  } else {
    reponse = jouerIci(String(nom), donnees, de);
    // D'abord le nouvel état, puis la réponse : l'auteur a le nouvel état quand sa promesse se résout.
    envoyerLEtat();
  }
  const { ok, raison = null, valeur } = reponse;
  if (!envoyer({ type: 'reponse', pour: de, id, ok, raison, ...(valeur === undefined ? {} : { valeur }) })) {
    envoyer({ type: 'reponse', pour: de, id, ok, raison });
  }
  // Ici, l'état a changé sans geste de ce joueur : les fenêtres vivantes se remplissent de nouveau (Paulin 9-2).
  if (ok) emettre('action_jouee', { nom: String(nom), auteur: de });
}

brancherLEnvoiAuMeneur(envoyerUneAction);

// ----- Positions des personnages (Romain 9-1 : socle/rendu/autresJoueurs.js) -----

// Où est mon personnage ({ lieu, x, y }, x et y en cases). Hors d'une partie commune, rien ne part ; une position
// identique à la dernière envoyée n'est pas renvoyée.
export function envoyerPosition(position) {
  dernierePosition = position ?? null;
  if (statut.mode !== 'commune' || !position) return;
  let message;
  try {
    message = JSON.stringify({ type: 'position', position });
  } catch {
    return;
  }
  if (message === dernierePositionEnvoyee) return;
  if (envoyerTexte(message)) dernierePositionEnvoyee = message;
}

function renvoyerMaPosition() {
  dernierePositionEnvoyee = null;
  if (dernierePosition) envoyerPosition(dernierePosition);
}

function recevoirUnePosition(message) {
  const de = pseudoLisible(message.de);
  const { lieu, x, y } = message.position ?? {};
  if (!de || typeof lieu !== 'string' || !Number.isFinite(x) || !Number.isFinite(y)) return;
  positions.set(de, { lieu, x, y });
}

// Les autres joueurs en ligne de la partie commune : [{ pseudo, apparence, position }] (position null tant qu'elle n'est
// pas connue) ; personne hors d'une partie commune.
export function positionsDesJoueurs() {
  if (statut.mode !== 'commune') return [];
  return statut.membres
    .filter((m) => m.enLigne && m.pseudo !== statut.moi)
    .map((m) => ({ pseudo: m.pseudo, apparence: personnageDe(m.pseudo), position: positions.get(m.pseudo) ?? null }));
}

// ----- La sauvegarde du meneur -----

function attendre(ms) {
  return new Promise((fini) => setTimeout(fini, ms));
}

// Envoie la partie au serveur si elle a changé (un seul envoi à la fois : un envoi demandé pendant un autre l'attend
// puis envoie ce qui a changé). insister : attendre son tour si le dernier envoi est trop proche ; keepalive : l'envoi
// survit à la page fermée. Renvoie vrai si la partie est à jour sur le serveur.
export async function envoyerLaCommune({ insister = false, keepalive = false } = {}) {
  if (statut.mode !== 'commune' || !jeMene()) return false;
  if (envoiEnCours) return insister ? envoiEnCours.then(() => envoyerLaCommune({ insister, keepalive })) : false;
  envoiEnCours = envoyerLaSauvegarde(insister, keepalive);
  try {
    return await envoiEnCours;
  } finally {
    envoiEnCours = null;
  }
}

async function envoyerLaSauvegarde(insister, keepalive) {
  const reste = envoyeLe + lireDonnees(ZONE).nuage.secondesEntreEnvois * MS - Date.now();
  if (reste > 0) {
    if (!insister) return false;
    await attendre(reste);
  }
  for (let essai = 0; essai < 2; essai += 1) {
    if (!jeMene() || modifieeParLAdmin) return false;
    const texteDeLaCommune = texteDeLaPartie();
    if (!texteDeLaCommune || texteDeLaCommune === dernierEnvoye) return true;
    envoyeLe = Date.now();
    const corps = { texte: texteDeLaCommune, base: revisionDeLaCommune(emplacement) };
    const reponse = await appelerLeServeur(chemin('/sauvegarde'), { methode: 'PUT', avecJeton: true, corps, keepalive });
    if (reponse.ok) {
      dernierEnvoye = texteDeLaCommune;
      garderLaRevisionDeLaCommune(emplacement, reponse.revision);
      // V2, mission M : une partie commune est un royaume comme un autre (#CODE) ; sa copie publique part avec sa sauvegarde.
      import('./voisins.js').then(({ envoyerMaCopie }) => envoyerMaCopie()).catch(() => {});
      return true;
    }
    // Je mène : mon état fait foi ; la révision du serveur (écrite par l'ancien meneur) devient ma base. Sauf si un
    // administrateur l'a écrite : sa fermeture « modifiee » arrive alors, et on recharge au lieu d'écraser.
    if (reponse.raison === 'conflit' && Number.isInteger(reponse.revision)) {
      // La fermeture d'un administrateur peut arriver juste après cette réponse : on lui laisse le temps avant d'écraser.
      await attendre(reglages().conflitAttenteMs);
      if (modifieeParLAdmin) return false;
      garderLaRevisionDeLaCommune(emplacement, reponse.revision);
      continue;
    }
    if (reponse.raison === 'pas_meneur') perdreLaMain();
    return false;
  }
  return false;
}

// ----- Ouvrir la partie commune (demarrage.js) -----

function echouer(raison, plus = {}) {
  fermerLeLien();
  clearInterval(veille);
  clearInterval(battement);
  veille = null;
  battement = null;
  revenirAuSolo();
  emplacement = null;
  return { ok: false, raison, ...plus };
}

// La partie du serveur sert d'état de départ quand le meneur ne répond pas (synchro reste faux : la demande est refaite).
async function partirDeLaSauvegarde() {
  const lu = await appelerLeServeur(chemin('/sauvegarde'), { methode: 'GET', avecJeton: true, delaiMs: lireDonnees(ZONE).nuage.delaiMs });
  const partie = lu.ok ? deballer(lu.texte) : null;
  if (!partie?.etat || statut.synchro) return;
  const zones = {};
  for (const zone of ZONES) {
    const [premier, second] = zone.split('/');
    const sienne = second ? partie.etat.socle?.[second] : partie.etat[premier];
    if (sienne) zones[zone] = sienne;
  }
  poserUnEtat(zones);
}

// Le suiveur qui arrive demande l'état complet et l'attend (etatAttenteMs).
function attendreLeComplet() {
  return new Promise((resoudre) => {
    const minuterie = setTimeout(async () => {
      attenteDuComplet = null;
      await partirDeLaSauvegarde();
      resoudre();
    }, reglages().etatAttenteMs);
    attenteDuComplet = () => {
      clearTimeout(minuterie);
      attenteDuComplet = null;
      resoudre();
    };
    demanderLEtat();
  });
}

// Règle 2 (au démarrage, ce téléphone mène) : la sauvegarde du serveur, si elle est plus récente que celle connue ici,
// prend la place de celle du téléphone ; puis l'absence est comptée, comme en solo.
async function reprendreLaSauvegarde() {
  const lu = await appelerLeServeur(chemin('/sauvegarde'), { methode: 'GET', avecJeton: true, delaiMs: lireDonnees(ZONE).nuage.delaiMs });
  if (!lu.ok) return { ok: false, raison: lu.raison ?? 'hors_ligne' };
  let recuperee = false;
  if (lu.texte && lu.revision > revisionDeLaCommune(emplacement)) {
    if (!prendreLaPartie(lu.texte)) return { ok: false, raison: 'version' };
    garderLaRevisionDeLaCommune(emplacement, lu.revision);
    poserLeStatut({ meneur: statut.moi });
    charger();
    recuperee = true;
  }
  devenirMeneur();
  await compterLAbsenceDeLaCommune();
  return { ok: true, recuperee };
}

function demarrerLaVeille() {
  clearInterval(veille);
  clearInterval(battement);
  veille = setInterval(veiller, MS);
  battement = setInterval(battre, reglages().etatMs);
}

// Chaque seconde : ping, lien mort, meneur muet, état complet toujours attendu. Une page restée figée (chargement lourd,
// téléphone qui rame) n'a pas encore lu les messages arrivés entre-temps : la veille attend le tour suivant.
function veiller() {
  const instant = Date.now();
  const figee = instant - derniereVeilleLe > 3 * MS;
  derniereVeilleLe = instant;
  if (statut.mode !== 'commune' || !lienOuvert() || figee) return;
  const r = reglages();
  if (instant - dernierPingLe >= r.pingSecondes * MS) {
    dernierPingLe = instant;
    envoyerTexte(PING);
  }
  if (instant - dernierMessageLe > r.lienMortMs) return relancerLeLien();
  if (jeMene() || statut.meneur === null || enOuverture) return;
  if (instant - dernierEtatLe > r.silenceMs && instant - muetSignaleLe > r.silenceMs) {
    muetSignaleLe = instant;
    envoyer({ type: 'meneur_muet' });
  }
  if (!statut.synchro && instant - demandeLe > r.etatAttenteMs) demanderLEtat();
}

// Ouvre la partie commune de l'emplacement n (appelé par demarrage.js, avant le démarrage du jeu). neuve : le créateur,
// sa partie neuve déjà chargée. Rend { ok, nouvelle, recuperee } ou { ok: false, raison } (le statut revient au solo).
export async function ouvrirLaCommune(n, { neuve = false } = {}) {
  const code = codeDeLEmplacement(n);
  const moi = pseudoConnecte();
  if (!code) return { ok: false, raison: 'erreur' };
  if (!moi) return { ok: false, raison: 'jeton' };
  const possible = await communesPossibles();
  if (possible !== 'oui') return { ok: false, raison: raisonDuServeur(possible) };
  emplacement = n;
  expulse = false;
  poserLeStatut({ mode: 'commune', code, moi, meneur: null, createur: null, membres: [], synchro: neuve });
  enOuverture = true;
  const ouverture = await ouvrirLeLien({ attendre: true });
  // Plus membre (renvoyé pendant son absence) : sa copie reste en solo, à la place de la partie commune (Paulin 9-2).
  if (!ouverture.ok && ouverture.raison === 'pas_membre' && garderLaCopieEnSolo(n, moi)) return finirLOuverture(echouer('renvoye'));
  if (!ouverture.ok) return finirLOuverture(echouer(ouverture.raison));
  const { meneur, membres, createur } = ouverture.bienvenue;
  if (versionDifferente(meneur, membres)) return finirLOuverture(echouer('version'));
  demarrerLaVeille();
  if (meneur === null) return finirLOuverture(echouer('pas_commencee', { createur }));
  if (meneur === moi && neuve) {
    devenirMeneur();
    envoyerLaCommune();
    return finirLOuverture({ ok: true, nouvelle: true, recuperee: false });
  }
  if (meneur === moi) {
    const reprise = await reprendreLaSauvegarde();
    return finirLOuverture(reprise.ok ? { ok: true, nouvelle: false, recuperee: reprise.recuperee } : echouer(reprise.raison));
  }
  poserLeStatut({ meneur });
  dernierEtatLe = Date.now();
  await attendreLeComplet();
  return finirLOuverture({ ok: true, nouvelle: false, recuperee: false });
}

// Fin de l'ouverture : un changement de meneur arrivé pendant la décision est appliqué maintenant.
function finirLOuverture(resultat) {
  enOuverture = false;
  if (resultat.ok && statut.mode === 'commune' && meneurAnnonce !== statut.meneur) changerDeMeneur(statut.meneur, meneurAnnonce);
  return resultat;
}

// ----- Pendant la partie (après le démarrage du jeu) -----

// Page cachée : le meneur envoie la partie, puis ferme le lien (le serveur donne la main à un autre) ; un suiveur ferme
// le lien tout de suite (un téléphone caché ne doit jamais mener). Un téléphone fige vite une page cachée : avec d'autres
// joueurs en ligne, ils reçoivent tout l'état aussitôt et la main passe sans attendre (le suivant garde l'état reçu,
// passation en direct), la sauvegarde ne part que si son tour est déjà venu ; seul, le meneur attend son tour pour
// l'envoyer. Page revenue : le lien revient.
async function suivreLaPage() {
  if (statut.mode !== 'commune' || expulse) return;
  if (!document.hidden) {
    fermerApresLEnvoi = false;
    clearTimeout(minuterieDeRetour);
    if (lienOuvert()) {
      if (!jeMene()) demanderLEtat();
      return;
    }
    if (!lien) {
      essaisDeRetour = 0;
      ouvrirLeLien();
    }
    return;
  }
  if (!jeMene()) return fermerLeLien();
  fermerApresLEnvoi = true;
  const passerLaMain = autresEnLigne() && envoyerLEtat({ complet: true });
  // L'envoi part avant que le lien ne se ferme (il est lancé tout de suite, ou pas du tout).
  const envoi = envoyerLaCommune({ insister: !passerLaMain, keepalive: true }).catch(() => false);
  if (!passerLaMain) await envoi;
  if (document.hidden && fermerApresLEnvoi) fermerLeLien();
}

// Après le démarrage du jeu : sauvegardes régulières, toutes les actions des autres, page cachée ou revenue, compte qui
// change.
export function brancherLaCommune() {
  if (statut.mode !== 'commune' || branchee) return;
  branchee = true;
  setInterval(() => envoyerLaCommune(), reglages().envoiSecondes * MS);
  document.addEventListener('visibilitychange', suivreLaPage);
  ecouter('compte_change', ({ pseudo }) => {
    if (statut.mode === 'commune' && pseudo !== statut.moi) etreExpulse('jeton');
  });
}

// Retour à l'accueil depuis une partie commune : la partie part (chez le meneur), puis le lien se ferme.
export async function quitterLaCommune() {
  if (statut.mode !== 'commune') return;
  await envoyerLaCommune({ insister: true }).catch(() => false);
  fermerLeLien();
}
