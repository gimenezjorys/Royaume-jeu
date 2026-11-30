// Les images peintes des postes des intérieurs (phase 8, mission Jorys 8, lot 4 de l'atelier d'images) : un poste dont le
// type est dans les données prend l'image du registre général (imageDe) qui lui va, sinon le dessin de son domaine.
// Ids : poste-<nom>-<propre|sale>, et poste-<nom>-<état>-<propre|sale> pour un état qui a son image (le domaine dit
// l'état du poste par etat(contexte), pieces.js). La pièce est sale pendant un nettoyage. Un état sans image à lui (un
// champ qui pousse, une étagère vide) garde l'image du poste, teintée pour qu'on voie qu'il n'est pas prêt.
// Réglages : data/socle/rendu, clé interieur.postesPeints (nom des images, taille et place de chaque type).

import { lireDonnees } from '../noyau/noyau.js';
import { imageDe } from '../effets/images.js';
import { pieceDuBatiment } from './pieces.js';

const ZONE = 'socle/rendu';
const PROPRETES = ['propre', 'sale'];

function reglages() {
  return lireDonnees(ZONE).interieur.postesPeints;
}

function proprete(sale) {
  return sale ? 'sale' : 'propre';
}

// L'image peinte d'un poste ({ type, comportement }) tel qu'il est : { chemin, echelle, decalageYPart, teinte } (teinte :
// une couleur, ou null), ou null tant que le registre n'a pas son image (le dessin du domaine reste).
export function imagePeinteDuPoste(poste, contexte, sale) {
  const { parType, etatsEnAttente, teinteEnAttente } = reglages();
  const reglage = parType[poste.type];
  if (!reglage) return null;
  const etat = poste.comportement.etat?.(contexte) ?? null;
  const aLui = etat ? imageDe(`${reglage.id}-${etat}-${proprete(sale)}`, null) : null;
  const chemin = aLui ?? imageDe(`${reglage.id}-${proprete(sale)}`, null);
  if (!chemin) return null;
  const teinte = !aLui && etatsEnAttente.includes(etat) ? teinteEnAttente : null;
  return { chemin, echelle: reglage.echelle ?? 1, decalageYPart: reglage.decalageYPart ?? 0, teinte };
}

// Toutes les images peintes que les postes de cette pièce peuvent prendre (propres, sales, et par état) : à charger.
export function imagesPeintesDeLaPiece(idBatiment) {
  const { parType } = reglages();
  const chemins = new Set();
  for (const { type } of pieceDuBatiment(idBatiment).postes) {
    const reglage = parType[type];
    if (!reglage) continue;
    for (const nettete of PROPRETES) {
      for (const id of [`${reglage.id}-${nettete}`, ...(reglage.etats ?? []).map((etat) => `${reglage.id}-${etat}-${nettete}`)]) {
        const chemin = imageDe(id, null);
        if (chemin) chemins.add(chemin);
      }
    }
  }
  return [...chemins];
}
