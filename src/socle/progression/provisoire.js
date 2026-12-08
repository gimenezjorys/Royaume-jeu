// Provisoire (V3, mission JB1) : amener tout de suite la nuit du tutoriel. src/guerre/nuits.js (voie Jorys A) n'a pas
// encore de fonction qui lance la nuit maintenant (DEMANDE dans journal/demandes.md) : en attendant, le temps passe plus
// vite jusqu'au lancement de l'attaque (le soir tombe en quelques secondes), puis reprend sa vitesse. Le temps de jeu
// reste juste : la journée passe, rien n'est donné en plus. À retirer quand la guerre aura sa fonction.

import { vitesseDuTemps } from '../noyau/noyau.js';

let vitesseAvant = null; // la vitesse du temps avant l'accélération, ou null

// Le temps passe à cette vitesse (au moins) jusqu'à rendreLaVitesse.
export function amenerLaNuit(vitesse) {
  if (vitesseAvant !== null) return;
  vitesseAvant = vitesseDuTemps();
  vitesseDuTemps(Math.max(vitesseAvant, vitesse));
}

export function rendreLaVitesse() {
  if (vitesseAvant === null) return;
  vitesseDuTemps(vitesseAvant);
  vitesseAvant = null;
}
