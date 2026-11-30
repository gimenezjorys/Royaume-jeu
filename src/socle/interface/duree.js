// Une durée en secondes de jeu, écrite pour le joueur : « 23 s », « 4 min 10 s », « 2 h 15 min ».

import { decouperDuree, texte } from '../noyau/noyau.js';

const ZONE = 'socle/interface';
const MILLISECONDES_PAR_SECONDE = 1000;
const HEURES_PAR_JOUR = 24;

export function texteDeDuree(secondes) {
  const { jours, heures, minutes, secondes: reste } = decouperDuree(Math.ceil(secondes) * MILLISECONDES_PAR_SECONDE);
  const h = jours * HEURES_PAR_JOUR + heures;
  if (h > 0) return texte(ZONE, 'duree.heures', { h, m: minutes });
  if (minutes > 0) return texte(ZONE, 'duree.minutes', { m: minutes, s: reste });
  return texte(ZONE, 'duree.secondes', { s: reste });
}
