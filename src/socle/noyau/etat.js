// État de la partie, découpé par zone. Tout le monde le lit ; chaque zone ne modifie que sa partie.
// Domaines : etat.tycoon, etat.ville, etat.guerre. Socle : etat.socle.economie, etat.socle.progression, etc.
// Une partie est remplacée en entier à chaque nouvelle partie : on la relit par etat ou partieDe à chaque usage,
// sans la garder dans une variable.

import { ZONES } from './donnees.js';

export const etat = { socle: {} };

// Ce que chaque zone met dans sa partie au début d'une partie neuve.
const partiesNeuves = new Map();

// Où se range la partie d'une zone : 'tycoon' dans etat, 'socle/economie' dans etat.socle.
function emplacement(zone) {
  if (!ZONES.includes(zone)) throw new Error(`zone inconnue : ${zone}`);
  const [premier, second] = zone.split('/');
  return second ? [etat.socle, second] : [etat, premier];
}

// La partie d'une zone au début d'une partie neuve (un objet vide si la zone n'en a pas déclaré).
export function partieNeuveDe(zone) {
  const fabrique = partiesNeuves.get(zone);
  return fabrique ? fabrique() : {};
}

// Remplace la partie d'une zone : réservé à la sauvegarde, quand elle relit une partie.
export function poserPartie(zone, partie) {
  const [parent, cle] = emplacement(zone);
  parent[cle] = partie;
}

function poserPartieNeuve(zone) {
  poserPartie(zone, partieNeuveDe(zone));
}

// Renvoie la partie de l'état d'une zone : partieDe('socle/economie') est etat.socle.economie.
export function partieDe(zone) {
  const [parent, cle] = emplacement(zone);
  return parent[cle];
}

// Une zone donne la fonction qui fabrique sa partie neuve. À appeler une fois, au chargement de son module.
export function declarerPartieNeuve(zone, fabrique) {
  partiesNeuves.set(zone, fabrique);
  poserPartieNeuve(zone);
}

// Remet chaque partie à son état de départ.
export function nouvellePartie() {
  for (const zone of ZONES) poserPartieNeuve(zone);
}

nouvellePartie();
