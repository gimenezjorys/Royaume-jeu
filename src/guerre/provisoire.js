// Versions provisoires de ce qu'une autre zone doit fournir (CLAUDE.md, « Les zones et les voies »). À retirer quand
// la vraie est dans main.

import { lireDonnees } from '../socle/noyau/noyau.js';
import { formatDeLEcran, selonLEcran } from '../socle/rendu/rendu.js';
import { ARRIERE, COULOIRS } from './formation.js';

// Où la scène de combat pose chaque ennemi, en px de la maquette : [{ cle, x, y, taille }]. Le même calcul que places()
// de src/socle/rendu/combat.js (clé combat de data/socle/rendu). DEMANDE à Romain (V1, mission A2) : que la scène
// donne ses places, ou dessine elle-même la marque de la cible.
export function placesDesEnnemis(combat) {
  const { colonnes, hautDuChampPx, hauteurDesCartesPx, taillePx } = selonLEcran(lireDonnees('socle/rendu').combat);
  const { largeur, hauteur } = formatDeLEcran();
  const haut = hautDuChampPx + taillePx / 2;
  const bas = hauteur - hauteurDesCartesPx - taillePx / 2;
  const dansLaCase = (u) => combat.ennemis.filter((v) => v.ligne === u.ligne && v.couloir === u.couloir);
  const profondeur = Math.max(1, ...combat.ennemis.filter((u) => u.ligne !== ARRIERE).map((u) => dansLaCase(u).length));
  return combat.ennemis.map((unite) => {
    const rang = dansLaCase(unite).indexOf(unite);
    const depart = colonnes.ennemis + (unite.ligne === ARRIERE ? profondeur * colonnes.pas + (colonnes.ecartDesLignes || 0) : 0);
    const y = haut + ((bas - haut) * Math.max(0, COULOIRS.indexOf(unite.couloir))) / (COULOIRS.length - 1) + (rang % 2 ? colonnes.decalagePx : 0);
    return { cle: unite.cle, x: (depart + rang * colonnes.pas) * largeur, y, taille: taillePx };
  });
}
