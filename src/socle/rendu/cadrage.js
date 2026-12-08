// Le cadrage du guidage (V3, mission R2 : A12, A19, A25). Quand le tutoriel ou un bouton « Montrer » fait glisser la
// caméra vers un bâtiment, il se pose au milieu de la place libre : sous la barre du haut et ce qui y pend (suivi de
// quête), au-dessus des boutons du bas et de la boîte du mentor, dans la bande de l'écran où il tombe. S'il n'y tient
// pas avec sa marge (le halo autour de lui), la caméra recule juste assez : le halo n'est jamais coupé par un bord.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.cadrage.

import { cadre, ecran, reglagesDeLaVille } from './format.js';
import { boitesDeLInterface } from './nomsDesPostes.js';

// La place libre (px de la maquette) dans la bande verticale [gauche, droite] de l'écran : { haut, bas }.
function placeLibre(gauche, droite) {
  const { hauteur } = ecran();
  const { hautPx, basPx } = cadre();
  let haut = hautPx;
  let bas = hauteur - basPx;
  for (const boite of boitesDeLInterface(0)) {
    if (boite.x >= droite || boite.x + boite.l <= gauche) continue;
    const milieu = boite.y + boite.h / 2;
    if (milieu < hauteur / 2) haut = Math.max(haut, boite.y + boite.h);
    else bas = Math.min(bas, boite.y);
  }
  return bas - haut > hauteur * 0.25 ? { haut, bas } : { haut: hautPx, bas: hauteur - basPx };
}

// Où mettre le centre de la caméra pour que le bâtiment (son cadre dans le monde : gauche, droite, haut, bas) soit au
// milieu de la place libre, et à quel zoom (celui d'avant, ou moins s'il n'y tient pas). zoom : le zoom vu par le joueur.
export function cadrerLeBatiment(cadreDuBatiment, zoom) {
  const { margePart } = reglagesDeLaVille().cadrage;
  const { largeur, hauteur } = ecran();
  const milieu = { x: (cadreDuBatiment.gauche + cadreDuBatiment.droite) / 2, y: (cadreDuBatiment.haut + cadreDuBatiment.bas) / 2 };
  const l = (cadreDuBatiment.droite - cadreDuBatiment.gauche) * (1 + margePart);
  const h = (cadreDuBatiment.bas - cadreDuBatiment.haut) * (1 + margePart);
  const libre = placeLibre(largeur / 2 - (l * zoom) / 2, largeur / 2 + (l * zoom) / 2);
  const zoomVise = Math.min(zoom, (libre.bas - libre.haut) / h, largeur / l);
  const viseY = (libre.haut + libre.bas) / 2;
  return { x: milieu.x, y: milieu.y + (hauteur / 2 - viseY) / zoomVise, zoom: zoomVise };
}
