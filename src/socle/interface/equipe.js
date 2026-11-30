// L'équipe choisie par le joueur : 1 à 4 héros et bêtes, pour les expéditions, les combats et les donjons.
// Elle est gardée dans la partie de l'interface (etat.socle.interface.equipe, une liste d'uids de la guerre).
// Les autres zones la lisent par equipeChoisie() (docs/contrats.md, section socle/interface).

import { declarerPartieNeuve, ecouter, gesteCommun, jeMene, lireDonnees, partieDe } from '../noyau/noyau.js';
import { encaisser } from '../economie/economie.js';
import { listeDesMembres } from '../../guerre/guerre.js';

const ZONE = 'socle/interface';

// Les potions données sont gardées par la guerre (potionDe, donnerPotion, reprendrePotion) depuis la fin de la phase 5.
function partieNeuve() {
  return { equipe: [] };
}

// Sauvegarde : complète une ancienne partie avec ce qui lui manque (elle n'avait pas d'équipe). Les potions qu'une
// ancienne partie gardait ici (provisoire de la phase 3) sont rendues au stock au chargement, puis oubliées.
export function migrer(partieAncienne = {}) {
  return { ...partieNeuve(), ...partieAncienne };
}

declarerPartieNeuve(ZONE, partieNeuve);

ecouter('partie_chargee', () => {
  if (!jeMene()) return; // chez un suiveur d'une partie commune, le meneur l'a déjà fait
  const anciennes = partieDe(ZONE).potions;
  if (!anciennes) return;
  for (const idPotion of Object.values(anciennes)) encaisser({ [idPotion]: 1 });
  delete partieDe(ZONE).potions;
});

function etat() {
  return partieDe(ZONE);
}

export function tailleMaxDeLEquipe() {
  return lireDonnees('guerre').expeditions.membresMax;
}

// Les uids de l'équipe, sans ceux qui ne sont plus au royaume.
export function equipeChoisie() {
  const presents = new Set(listeDesMembres().map((m) => m.uid));
  etat().equipe = etat().equipe.filter((uid) => presents.has(uid));
  return [...etat().equipe];
}

export function estDansLEquipe(uid) {
  return equipeChoisie().includes(uid);
}

function ajouterIci(uid) {
  if (!listeDesMembres().some((m) => m.uid === uid) || estDansLEquipe(uid) || equipeChoisie().length >= tailleMaxDeLEquipe()) return false;
  etat().equipe.push(uid);
  return true;
}

function retirerIci(uid) {
  etat().equipe = etat().equipe.filter((u) => u !== uid);
  return true;
}

// Partie commune (phase 9, mission Paulin 9-2) : l'équipe est commune ; la changer est un geste (gesteCommun du noyau),
// joué chez le meneur.
const ajouter = gesteCommun('interface.ajouterALEquipe', ajouterIci);
const retirer = gesteCommun('interface.retirerDeLEquipe', retirerIci);

// Ajoute un membre à l'équipe ; renvoie faux si elle est pleine ou s'il y est déjà (vrai chez un suiveur : la demande est
// partie au meneur).
export function ajouterALEquipe(uid) {
  return ajouter(uid);
}

export function retirerDeLEquipe(uid) {
  return retirer(uid);
}
