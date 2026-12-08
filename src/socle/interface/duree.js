// Une durée en secondes de jeu, écrite pour le joueur : « 23 s », « 4 min 10 s », « 5 h », « 2 h 15 min », « 3 j »,
// « 3 j 4 h » (V3-PA2, B16 : jamais « 5 h 0 min »). Aussi exportée par nombres.js, avec nombre et les listes.

import { decouperDuree, texte } from '../noyau/noyau.js';

const ZONE = 'socle/interface';
const MILLISECONDES_PAR_SECONDE = 1000;

// La plus grande unité, puis la suivante si elle n'est pas nulle.
export function texteDeDuree(secondes) {
  const { jours, heures, minutes, secondes: reste } = decouperDuree(Math.ceil(Math.max(0, secondes)) * MILLISECONDES_PAR_SECONDE);
  if (jours > 0) return texte(ZONE, heures ? 'duree.jours' : 'duree.jours_seuls', { j: jours, h: heures });
  if (heures > 0) return texte(ZONE, minutes ? 'duree.heures' : 'duree.heures_seules', { h: heures, m: minutes });
  if (minutes > 0) return texte(ZONE, reste ? 'duree.minutes' : 'duree.minutes_seules', { m: minutes, s: reste });
  return texte(ZONE, 'duree.secondes', { s: reste });
}
