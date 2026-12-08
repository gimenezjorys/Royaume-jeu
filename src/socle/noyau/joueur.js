// Le personnage du joueur et le nom du royaume (phase 8, mission Paulin 2 ; document §3.8), rangés dans la partie du
// noyau : etat.socle.noyau.joueur = { cree, genre, visage, couleurs: { peau, cheveux, tenue }, nom, royaume }.
// cree est faux tant que le joueur n'a pas passé l'écran de création (une ancienne partie reçoit le personnage par
// défaut : les couleurs du dessin actuel ; il pourra le changer depuis le profil, Paulin 3 ; V3-PA3 : une partie neuve
// reçoit un personnage tiré au hasard, et la fiche lui est proposée quand le manoir est libéré). Les statistiques du
// personnage restent dans src/guerre. Choix possibles : data/socle/noyau/equilibrage.json, clé joueur.
// Phase 9 (mission Paulin 9-1) : dans une partie commune, chacun a son personnage, etat.socle.noyau.joueurs =
// { <pseudo>: { cree, genre, visage, couleurs, nom } } ; joueur.royaume reste le nom du royaume, commun. Une partie solo
// n'a pas de joueurs (sa forme ne change pas). Le personnage et le nom du royaume changent par deux actions
// (noyau.personnage et noyau.royaume, actions.js) : tout de suite en solo, par le meneur dans une partie commune.

import { agir, declarerAction } from './actions.js';
import { declarerGenreDuTexte, lireDonnees } from './donnees.js';
import { migrerLeLivre } from './livreNeuf.js';
import { etat, partieDe } from './etat.js';
import { moiDansLaCommune } from './meneur.js';

const ZONE = 'socle/noyau';
const INTERDITS = new Set(['__proto__', 'constructor', 'prototype']); // jamais une clé de joueurs

function choix() {
  return lireDonnees(ZONE).joueur;
}

// Le personnage par défaut : le premier de chaque choix, sans nom (une ancienne partie, un joueur d'une partie commune).
function joueurParDefaut() {
  const { genres, visages, couleurs } = choix();
  return {
    cree: false,
    genre: genres[0],
    visage: visages[0],
    couleurs: { peau: couleurs.peau[0], cheveux: couleurs.cheveux[0], tenue: couleurs.tenue[0] },
    nom: '',
    royaume: '',
  };
}

function auHasard(liste) {
  return liste[Math.floor(Math.random() * liste.length)];
}

// V3-PA3 : une partie neuve part avec un personnage tiré parmi les choix de la création (le visage qui va au genre tiré,
// des couleurs au hasard), sans nom ; cree reste faux : la fiche lui sera proposée quand le manoir est libéré.
export function joueurNeuf() {
  const { genres, visages, visageDuGenre, couleurs } = choix();
  const genre = auHasard(genres);
  const propose = visageDuGenre?.[genre];
  return {
    ...joueurParDefaut(),
    genre,
    visage: visages.includes(propose) ? propose : auHasard(visages),
    couleurs: Object.fromEntries(Object.entries(couleurs).map(([partie, teintes]) => [partie, auHasard(teintes)])),
  };
}

// Le personnage d'un joueur d'une partie commune, par défaut (sans le nom du royaume, qui est commun).
function personnageNeuf() {
  const { royaume, ...personnage } = joueurParDefaut();
  return personnage;
}

function pseudoPermis(pseudo) {
  return typeof pseudo === 'string' && pseudo !== '' && !INTERDITS.has(pseudo);
}

// Le personnage rangé d'un joueur de la partie commune, ou null.
function personnageRange(pseudo) {
  const joueurs = partieDe(ZONE).joueurs;
  return pseudoPermis(pseudo) && joueurs && Object.hasOwn(joueurs, pseudo) ? joueurs[pseudo] : null;
}

// Le personnage de la partie en cours (une copie : on le change par changerLeJoueur). Dans une partie commune, celui de
// ce téléphone, avec le nom du royaume.
// Le genre, lu sans copie (texte() le demande à chaque phrase) ; null avant qu'une partie soit chargée.
function genreActuel() {
  const moi = moiDansLaCommune();
  return (moi ? personnageRange(moi)?.genre : partieDe(ZONE)?.joueur?.genre) ?? null;
}
declarerGenreDuTexte(genreActuel);

export function joueur() {
  const noyau = partieDe(ZONE);
  const moi = moiDansLaCommune();
  if (!moi) return structuredClone(noyau.joueur);
  return structuredClone({ ...(personnageRange(moi) ?? personnageNeuf()), royaume: noyau.joueur.royaume });
}

// Le personnage d'un joueur de la partie commune (une copie ; pour les positions et la liste des joueurs), ou null.
export function personnageDe(pseudo) {
  const personnage = personnageRange(pseudo);
  return personnage ? structuredClone(personnage) : null;
}

// Vrai si ce joueur de la partie commune a passé l'écran de création.
export function aSonPersonnage(pseudo) {
  return Boolean(personnageRange(pseudo)?.cree);
}

function propre(texte, longueur) {
  return String(texte ?? '').trim().slice(0, longueur);
}

// Une valeur permise, sinon celle d'avant.
function permise(valeur, liste, avant) {
  return liste.includes(valeur) ? valeur : avant;
}

// Applique un choix (ce qui manque ne change pas, une valeur non permise est ignorée) à un personnage, qui compte alors
// comme créé.
function appliquer(personnage, { genre, visage, couleurs, nom } = {}) {
  const { genres, visages, couleurs: teintes, nomMax } = choix();
  const choisies = couleurs && typeof couleurs === 'object' ? couleurs : {};
  personnage.genre = permise(genre, genres, personnage.genre);
  personnage.visage = permise(visage, visages, personnage.visage);
  if (!personnage.couleurs || typeof personnage.couleurs !== 'object') personnage.couleurs = {};
  for (const partie of Object.keys(teintes)) personnage.couleurs[partie] = permise(choisies[partie], teintes[partie], personnage.couleurs[partie]);
  if (nom !== undefined) personnage.nom = propre(nom, nomMax);
  personnage.cree = true;
}

// Action noyau.personnage ({ genre, visage, couleurs, nom }) : le personnage de son auteur dans une partie commune,
// celui de la partie sinon.
function jouerLePersonnage(donnees, auteur) {
  const noyau = partieDe(ZONE);
  if (auteur === null) {
    appliquer(noyau.joueur, donnees);
    return { ok: true };
  }
  if (!pseudoPermis(auteur)) return { ok: false, raison: null };
  if (!noyau.joueurs || typeof noyau.joueurs !== 'object') noyau.joueurs = {};
  if (!Object.hasOwn(noyau.joueurs, auteur)) noyau.joueurs[auteur] = personnageNeuf();
  appliquer(noyau.joueurs[auteur], donnees);
  return { ok: true };
}

// Action noyau.royaume ({ nom }) : le nom du royaume, commun à tous.
function jouerLeRoyaume({ nom } = {}) {
  partieDe(ZONE).joueur.royaume = propre(nom, choix().royaumeMax);
  return { ok: true };
}

// Elles ne touchent que l'état du noyau : un ami qui arrive pendant que le créateur fait son personnage a déjà le sien.
declarerAction('noyau.personnage', jouerLePersonnage, { avantLeDemarrage: true });
declarerAction('noyau.royaume', jouerLeRoyaume, { avantLeDemarrage: true });

// Change le personnage (genre, visage, couleurs, nom ; ce qui manque ne change pas) ; il compte alors comme créé.
// Tout de suite en solo et chez le meneur ; renvoie la promesse de l'action.
export function changerLeJoueur({ genre, visage, couleurs, nom } = {}) {
  return agir('noyau.personnage', { genre, visage, couleurs, nom });
}

// Range le nom du royaume dans la partie (Jorys 5 : Aubin le fait nommer).
export function nommerLeRoyaume(nom) {
  return agir('noyau.royaume', { nom });
}

// Le nom du royaume, '' tant qu'il n'est pas choisi. En attendant que Jorys 5 passe par nommerLeRoyaume, le nom
// rangé par son provisoire (etat.socle.progression.royaume.nom) compte aussi.
export function nomDuRoyaume() {
  return partieDe(ZONE).joueur.royaume || etat.socle.progression?.royaume?.nom || '';
}

// Une partie commune qui n'a pas encore de personnages (partie neuve, ou partie solo devenue commune) : son créateur
// garde le personnage de la partie. Appelé par commune.js chez le meneur.
export function poserLesPersonnages(createur) {
  const noyau = partieDe(ZONE);
  if (noyau.joueurs || !pseudoPermis(createur)) return;
  const { royaume, ...personnage } = structuredClone(noyau.joueur);
  noyau.joueurs = { [createur]: personnage };
}

// Les personnages d'une partie commune relue : chacun complété par le personnage neuf, ses valeurs vérifiées.
function migrerLesPersonnages(joueurs) {
  const propres = {};
  for (const [pseudo, personnage] of Object.entries(joueurs)) {
    if (!pseudoPermis(pseudo) || !personnage || typeof personnage !== 'object') continue;
    const neuf = personnageNeuf();
    const { genres, visages, couleurs: teintes } = choix();
    const couleurs = personnage.couleurs && typeof personnage.couleurs === 'object' ? personnage.couleurs : {};
    propres[pseudo] = {
      cree: personnage.cree === true,
      genre: permise(personnage.genre, genres, neuf.genre),
      visage: permise(personnage.visage, visages, neuf.visage),
      couleurs: Object.fromEntries(Object.keys(teintes).map((partie) => [partie, permise(couleurs[partie], teintes[partie], neuf.couleurs[partie])])),
      nom: propre(personnage.nom, choix().nomMax),
    };
  }
  return propres;
}

// Migration de la partie du noyau (version 2) : une ancienne partie reçoit le personnage par défaut (la partie neuve
// le complète) et garde le nom du royaume que le provisoire de Jorys 5 avait rangé. ancien : tout l'état relu.
// Phase 9 : les personnages d'une partie commune (joueurs) sont vérifiés ; une partie sans joueurs n'en reçoit pas.
export function migrerLeNoyau(partieAncienne = {}, version, ancien = {}) {
  const partie = partieAncienne ?? {};
  if (!partie.joueur) partie.joueur = joueurParDefaut();
  if (!partie.joueur.royaume) partie.joueur.royaume = ancien.socle?.progression?.royaume?.nom || '';
  if (partie.joueurs !== undefined) {
    if (partie.joueurs && typeof partie.joueurs === 'object' && !Array.isArray(partie.joueurs)) partie.joueurs = migrerLesPersonnages(partie.joueurs);
    else delete partie.joueurs;
  }
  // V2, mission M : le grand livre et les gemmes tenues par le serveur (livre.js).
  migrerLeLivre(partie);
  return partie;
}
