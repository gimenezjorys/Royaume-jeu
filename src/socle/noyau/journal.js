// Journal interne : les derniers avertissements et les dernières erreurs du jeu.
// Rien n'est écrit dans la console, qui doit rester vide en jeu : on relit le journal quand on cherche un problème.
// Repris de Fort Boutique. Nombre de lignes gardées : data/socle/noyau/equilibrage.json, clé journal.
// Phase 8 (mission Paulin 5, faite par Romain) : chaque ligne a son heure ; la boîte noire (boiteNoire.js) garde le
// journal sur l'appareil, à part de la sauvegarde, et le reprend au lancement suivant.

import { lireDonnees } from './donnees.js';

const lignes = [];
let quandOnNote = null;

function garderLesDernieres() {
  const maximum = lireDonnees('socle/noyau').journal.lignesGardees;
  if (lignes.length > maximum) lignes.splice(0, lignes.length - maximum);
}

// L'heure réelle de la ligne, hh:mm:ss.
function heure() {
  return new Date().toTimeString().slice(0, 8);
}

export function noter(message, detail) {
  lignes.push(`${heure()} ${detail === undefined ? message : `${message} : ${detail}`}`);
  garderLesDernieres();
  quandOnNote?.();
}

export function avertissements() {
  return [...lignes];
}

// La boîte noire : les lignes d'avant (gardées sur l'appareil) reviennent en tête, et elle est prévenue de chaque ligne.
export function reprendreLeJournal(anciennes, fonction) {
  lignes.unshift(...anciennes);
  garderLesDernieres();
  quandOnNote = fonction;
}
