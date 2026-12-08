// Les guildes, côté jeu (V2, mission M ; serveur/cloudflare/guildes.js ; règles : data/socle/noyau, clé guildes). Les
// gestes sont des demandes au serveur ; le salon est un WebSocket ouvert seulement pendant que la fenêtre de la guilde
// est à l'écran (messages prédéfinis et émotes, blocage, signalement : B17). Ce que la guilde change dans la partie
// (récompense de saison, entraide) arrive par le grand livre (livre.js). Sans compte, ou avec un serveur qui ne connaît
// pas les guildes (GET /sante : guildes), rien n'est demandé.
// Événements émis : guilde_changee, message_de_guilde.

import { ecouter, emettre } from './diffusion.js';
import { adresseDuLien, appelerLeServeur, jetonDuCompte, pseudoConnecte } from './serveur.js';
import { capacitesDuServeur, cheminDeLaPartie } from './livre.js';

let breve = null; // ce que le grand livre a dit de ma guilde : { id, nom, blason, role, bonus, demandes, entraides } ou { id: null, invitations }
let salon = null; // le WebSocket du salon
let salonDemande = false; // un ticket est demandé, le salon va s'ouvrir
let messages = []; // [{ de, id, moment }], du plus ancien au plus récent
let bloques = [];

// Vrai si le serveur connaît les guildes et qu'un compte est connecté.
export async function guildesEnLigne() {
  return Boolean(pseudoConnecte()) && (await capacitesDuServeur()).guildes === true;
}

// Ma guilde en bref, relue à chaque synchronisation : { id, nom, blason, role, bonus: { production, bouclier, butin },
// demandes, entraides }, ou null (pas de guilde, pas de compte).
export function maGuilde() {
  return breve?.id ? breve : null;
}

// Les invitations qui m'attendent (un nombre), quand je n'ai pas de guilde.
export function invitationsDeGuilde() {
  return breve?.id ? 0 : breve?.invitations ?? 0;
}

function noterLaBreve(nouvelle) {
  const avant = JSON.stringify(breve);
  breve = nouvelle;
  if (JSON.stringify(breve) !== avant) emettre('guilde_changee', { guilde: maGuilde(), invitations: invitationsDeGuilde() });
}

function noterLEtat(guilde) {
  noterLaBreve(guilde ? { id: guilde.id, nom: guilde.nom, blason: guilde.blason, role: guilde.role, bonus: guilde.bonus, demandes: guilde.demandes?.filter((d) => d.sorte === 'demande').length ?? 0, entraides: guilde.entraides?.length ?? 0 } : { id: null, invitations: 0 });
}

// GET /guildes : { guilde (tout son état) } ou { guilde: null, invitations, demandes } ; null si le serveur ne répond pas.
export async function lireMaGuilde() {
  if (!(await guildesEnLigne())) return null;
  const reponse = await appelerLeServeur('/guildes', { methode: 'GET', avecJeton: true });
  if (!reponse.ok) return null;
  if (reponse.guilde) noterLEtat(reponse.guilde);
  else noterLaBreve({ id: null, invitations: reponse.invitations?.length ?? 0 });
  return reponse;
}

// Un geste de guilde : creer ({ nom, blason }), demander ({ id }), accepter, refuser, inviter, renvoyer, transmettre
// ({ pseudo }), rejoindre, decliner ({ id }), quitter, role ({ pseudo, role }), guerre, paix ({ id }), don ({ lot }),
// entraide ({ batiment }), aider ({ id }). Rend { ok, guilde } ou { ok: false, raison }.
export async function gesteDeGuilde(geste, corps = {}) {
  const reponse = await appelerLeServeur(cheminDeLaPartie(geste === 'creer' ? '/guildes' : `/guildes/${geste}`), { avecJeton: true, corps });
  if (reponse.ok && reponse.guilde !== undefined) noterLEtat(reponse.guilde);
  if (reponse.ok && geste === 'aider') emettre('guilde_aidee', {});
  return reponse;
}

// Les guildes dont le nom commence par ces lettres (les plus récentes sans lettres) : [{ id, nom, blason, membres, max }].
export async function chercherDesGuildes(debut = '') {
  const reponse = await appelerLeServeur(`/guildes/liste?q=${encodeURIComponent(debut)}`, { methode: 'GET', avecJeton: true });
  return reponse.ok ? reponse.guildes : [];
}

// La fiche publique d'une guilde : { id, nom, blason, max, membres: [{ pseudo, role }], bonus, points } ou null.
export async function ficheDeLaGuilde(id) {
  const reponse = await appelerLeServeur(`/guildes/${id}`, { methode: 'GET', avecJeton: true });
  return reponse.ok ? reponse.guilde : null;
}

// Le classement des guildes de la saison : { liste: [{ id, nom, blason, points }], saison: { numero, fin }, mienne,
// maPlace: { points, place } (place nulle sans point) } ou null.
export async function classementDesGuildes() {
  const reponse = await appelerLeServeur('/guildes/classement', { methode: 'GET', avecJeton: true });
  return reponse.ok ? reponse : null;
}

// ----- Le salon -----

function recevoir(brut) {
  let message;
  try {
    message = JSON.parse(brut);
  } catch {
    return;
  }
  if (message.type === 'salon') {
    messages = message.messages ?? [];
    bloques = message.bloques ?? [];
    emettre('message_de_guilde', { message: null });
  } else if (message.type === 'message') {
    messages.push({ de: message.de, id: message.id, moment: message.moment });
    emettre('message_de_guilde', { message });
  } else if (message.type === 'bloques') {
    bloques = message.bloques ?? [];
    emettre('message_de_guilde', { message: null });
  } else if (message.type === 'guilde') emettre('guilde_changee', { guilde: maGuilde(), invitations: 0, evenement: message.evenement });
}

// Ouvre le salon de ma guilde (rien si déjà ouvert, sans guilde ou sans compte). Rend vrai s'il est ouvert ou en route.
export function ouvrirLeSalon() {
  if (salon || salonDemande) return true;
  if (!jetonDuCompte() || !maGuilde()) return false;
  // V2, mission C : le salon s'ouvre avec un ticket à usage unique (plus de jeton dans l'adresse).
  salonDemande = true;
  adresseDuLien('/guildes/salon').then((adresse) => {
    const voulu = salonDemande;
    salonDemande = false;
    if (!adresse || !voulu || salon) return;
    let celuiCi;
    try {
      celuiCi = new WebSocket(adresse);
    } catch {
      return;
    }
    salon = celuiCi;
    celuiCi.addEventListener('message', (evenement) => recevoir(evenement.data));
    celuiCi.addEventListener('close', () => { if (salon === celuiCi) salon = null; });
  });
  return true;
}

export function fermerLeSalon() {
  if (salon) salon.close();
  salon = null;
  salonDemande = false;
}

// Les messages du salon reçus pendant qu'il est ouvert, sans ceux des joueurs bloqués.
export function messagesDuSalon() {
  return messages.filter((message) => !bloques.includes(message.de));
}

export function bloquesAuSalon() {
  return [...bloques];
}

function envoyer(message) {
  if (salon?.readyState !== WebSocket.OPEN) return false;
  salon.send(JSON.stringify(message));
  return true;
}

// Envoie un message prédéfini ou une émote (son id, data/socle/interface, clé discussion). Rend faux si le salon est fermé.
export function direAuSalon(id) {
  return envoyer({ type: 'message', id });
}

export function bloquerAuSalon(joueur, oui = true) {
  return envoyer({ type: 'bloquer', joueur, oui });
}

export function signalerAuSalon(joueur) {
  return envoyer({ type: 'signaler', joueur });
}

export function brancherLesGuildes() {
  ecouter('nouvelles_du_serveur', ({ guilde }) => { if (guilde) noterLaBreve(guilde); });
  ecouter('compte_change', () => { fermerLeSalon(); breve = null; messages = []; });
}
