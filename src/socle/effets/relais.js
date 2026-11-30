// Les effets dans une partie commune (phase 9, mission Jorys 9-1) : les célébrations, sons et vibrations se jouent chez
// celui qui a fait le geste ; chez les autres, seulement un message court (« Bertrand a amélioré la ferme »).
// Le meneur joue les actions de tous : un effet du geste d'un autre est tu chez lui (estDUnAutre). Il note les faits de
// chacun dans l'état (etat.socle.effets.faits, les derniers seulement) ; chaque suiveur les lit à l'état reçu : les siens
// rejouent leurs effets (rejouer, data), ceux des autres donnent leur message. Le chantier lancé par un joueur garde son
// auteur jusqu'à sa fin (chantiers) : c'est lui qui fête l'amélioration finie. En solo, rien de tout cela.
// Réglages : data/socle/effets/equilibrage.json, clé commune ; textes : commune.fait.*.

import { jeMene, lireDonnees, modeDeLaPartie, partieCommune, partieDe, personnageDe, texte } from '../noyau/noyau.js';
import { ficheDuBatiment } from '../rendu/rendu.js';
import { afficherMessage } from '../interface/messages.js';
import { auteurDuGeste } from './auteurs.js';

const ZONE = 'socle/effets';
const rejoueurs = new Map(); // événement → [fonction] : ses effets, rejoués chez l'auteur
let dernierVu = null; // le dernier fait lu chez un suiveur (null : rien lu encore)

function reglages() {
  return lireDonnees(ZONE).commune;
}

function moi() {
  return partieCommune()?.moi ?? null;
}

// La partie de l'état des effets, créée au premier fait (une partie solo n'en a jamais).
function partie() {
  const p = partieDe(ZONE);
  p.faits ??= [];
  p.chantiers ??= {};
  p.numero ??= 0;
  return p;
}

// L'auteur d'un événement : celui du geste qui se joue ; pour une amélioration finie, celui qui a lancé le chantier.
export function auteurDuFait(nom, donnees = {}) {
  if (nom === 'batiment_ameliore' && modeDeLaPartie() === 'commune') {
    const lanceur = partieDe(ZONE)?.chantiers?.[donnees.id];
    if (lanceur) return lanceur;
  }
  return auteurDuGeste();
}

// Vrai dans une partie commune quand cet événement vient du geste d'un autre joueur : ses effets ne sont pas pour moi.
export function estDUnAutre(nom, donnees) {
  const pseudo = moi();
  if (!pseudo) return false;
  const auteur = auteurDuFait(nom, donnees);
  return Boolean(auteur) && auteur !== pseudo;
}

// Un effet branché sur un événement : tu quand le geste est d'un autre, rejoué chez son auteur (rejouer, data).
export function surEffet(nom, fonction, ecouterSiDeclare) {
  if (!rejoueurs.has(nom)) rejoueurs.set(nom, []);
  rejoueurs.get(nom).push(fonction);
  return ecouterSiDeclare(nom, (donnees) => { if (!estDUnAutre(nom, donnees)) fonction(donnees); });
}

function jouerLesEffets(nom, donnees) {
  for (const fonction of rejoueurs.get(nom) || []) {
    try {
      fonction(donnees);
    } catch (erreur) {
      console.error(`effet de « ${nom} » en erreur`, erreur);
    }
  }
}

// ----- Les noms des messages -----

function nomDuBatiment(id) {
  const fiche = ficheDuBatiment(id);
  return fiche ? texte(fiche.zone, `batiment.${id}.nom`) : id;
}

function nomDeLEtape(numero) {
  const etape = lireDonnees('guerre').carte.etapes.find((e) => e.numero === numero);
  return etape ? texte('guerre', `etape.${etape.id}.nom`) : String(numero);
}

const NOMMER = {
  batiment: nomDuBatiment,
  heros: (id) => texte('guerre', `heros.${id}.nom`),
  ville: (id) => texte('guerre', `ville.${id}.nom`),
  zone: (id) => texte('guerre', `branche.${id}`),
  etape: nomDeLEtape,
  nombre: (n) => n,
};

function qui(pseudo) {
  return personnageDe(pseudo)?.nom || pseudo;
}

function message({ nom, auteur, donnees }) {
  const fiche = reglages().faits[nom];
  if (!fiche?.message) return;
  if (fiche.si && Object.entries(fiche.si).some(([cle, valeur]) => donnees[cle] !== valeur)) return;
  const variables = { qui: qui(auteur) };
  for (const [variable, [genre, champ]] of Object.entries(fiche.variables || {})) variables[variable] = NOMMER[genre](donnees[champ]);
  afficherMessage(ZONE, fiche.message, variables);
}

// ----- Chez le meneur : noter les faits -----

// Ce qu'on garde des données d'un événement : ses champs simples (nombres, textes, vrai ou faux).
function resume(donnees = {}) {
  return Object.fromEntries(Object.entries(donnees).filter(([, valeur]) => ['string', 'number', 'boolean'].includes(typeof valeur)));
}

function noterLeFait(nom, donnees) {
  if (modeDeLaPartie() !== 'commune' || !jeMene()) return;
  const auteur = auteurDuFait(nom, donnees);
  const p = partie();
  if (nom === 'chantier_lance' && auteur) p.chantiers[donnees.id] = auteur;
  // Le lanceur reste lisible jusqu'à la fin de cet événement (les effets le lisent aussi).
  if (nom === 'batiment_ameliore') queueMicrotask(() => { delete partie().chantiers[donnees.id]; });
  if (!auteur || !reglages().faits[nom]) return;
  p.numero += 1;
  const fait = { n: p.numero, auteur, nom, donnees: resume(donnees) };
  p.faits = [...p.faits, fait].slice(-reglages().faitsMax);
  if (auteur !== moi()) message(fait);
}

// ----- Chez un suiveur : lire les faits reçus -----

function lireLesFaits({ complet, zones = [] }) {
  if (modeDeLaPartie() !== 'commune' || jeMene()) return;
  if (!complet && !zones.includes(ZONE)) return;
  const faits = partieDe(ZONE)?.faits || [];
  const dernier = faits.length ? faits[faits.length - 1].n : 0;
  // Le premier état reçu : ce qui s'est passé avant l'arrivée n'est pas rejoué.
  if (dernierVu === null || dernier < dernierVu) {
    dernierVu = dernier;
    return;
  }
  for (const fait of faits.filter((f) => f.n > dernierVu)) {
    const fiche = reglages().faits[fait.nom];
    if (fait.auteur === moi()) { if (fiche?.rejouer) jouerLesEffets(fait.nom, fait.donnees); } else message(fait);
  }
  dernierVu = dernier;
}

// Le meneur change : celui qui prend la main reprend la numérotation de l'état ; celui qui la perd relira la suite.
function suivreLeMeneur() {
  dernierVu = partieDe(ZONE)?.faits?.at(-1)?.n ?? 0;
}

export function brancherLeRelais(ecouterSiDeclare) {
  for (const nom of Object.keys(reglages().faits).filter((cle) => !cle.startsWith('_'))) ecouterSiDeclare(nom, (donnees) => noterLeFait(nom, donnees));
  ecouterSiDeclare('etat_synchronise', lireLesFaits);
  ecouterSiDeclare('meneur_change', suivreLeMeneur);
}
