// Qui a fait le geste en train de se jouer (phase 9, mission Jorys 9-1) : dans une partie commune, le meneur joue les
// actions de tous ; ses effets (sons, célébrations, vibrations) ne sont pour lui que si le geste est le sien.
// Ce fichier n'importe que le provisoire (qui ne lit que le noyau) : la guerre et la progression le lisent sans cycle
// d'imports.

import { auteurDeLAction } from '../noyau/noyau.js';

let auteurDonne; // undefined : aucune action ne l'a dit ; null : un geste de ce téléphone en solo

// Joue fonction en disant qui en est l'auteur (le pseudo reçu par une action déclarée) ; rend ce qu'elle rend.
export function avecLAuteur(auteur, fonction) {
  const avant = auteurDonne;
  auteurDonne = auteur ?? null;
  try {
    return fonction();
  } finally {
    auteurDonne = avant;
  }
}

// Le pseudo de celui dont le geste se joue maintenant, ou null (le temps qui passe, ou un geste en solo).
export function auteurDuGeste() {
  return auteurDonne !== undefined ? auteurDonne : auteurDeLAction();
}
