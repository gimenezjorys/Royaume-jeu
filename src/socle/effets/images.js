// Registre général des images (phase 8, mission Jorys 7) : tout ce qui n'est pas un bâtiment (cadres, boutons,
// onglets, pastilles, icônes des ressources, décor). Les lignes sont dans data/socle/effets/equilibrage.json, clé images.
// Tant qu'une image n'est pas au registre, l'ancienne s'affiche : le jeu marche à chaque instant.
// Les images peintes des bâtiments restent dans data/socle/rendu (clé ville.images, visuel() de socle/rendu).

import { lireDonnees } from '../noyau/noyau.js';

const ZONE = 'socle/effets';

// La ligne du registre d'une image : { chemin, taille, densite, bords | ancrage, remplir, repetition, licence },
// ou null si l'id n'y est pas. Une image attendue (V2, G3+ : une ligne sans chemin) rend la ligne de son repli (un id
// du registre, ou un chemin du dépôt) ; sans repli, null : le jeu dessine en code. Le jour où l'image arrive, sa ligne
// reçoit son chemin et rien d'autre ne change.
export function ligneDImage(id, tours = 0) {
  if (typeof id !== 'string' || id.startsWith('_')) return null;
  const ligne = lireDonnees(ZONE).images?.[id] ?? null;
  if (!ligne || ligne.chemin) return ligne;
  if (!ligne.repli || tours > 3) return null;
  return ligne.repli.includes('/') ? { chemin: ligne.repli } : ligneDImage(ligne.repli, tours + 1);
}

// Vrai si l'image elle-même est au registre (pas son repli).
export function imagePeinte(id) {
  return Boolean(lireDonnees(ZONE).images?.[id]?.chemin);
}

// Le chemin de la nouvelle image si elle est au registre, sinon l'ancienne (null si aucune n'est donnée).
export function imageDe(id, ancienne = null) {
  return ligneDImage(id)?.chemin ?? ancienne;
}

// La valeur CSS border-image d'une pièce étirable du registre, prête pour element.style.borderImage (le chemin est
// pris depuis la page du jeu) ; null si l'id n'y est pas ou si la pièce ne s'étire pas (alors : l'ancien style reste).
// Le border-width de l'élément doit valoir bords / densite (en px CSS).
export function bordureDe(id) {
  const ligne = ligneDImage(id);
  if (!ligne?.bords) return null;
  const densite = ligne.densite ?? 1;
  const tranche = ligne.bords.join(' ') + (ligne.remplir ? ' fill' : '');
  const largeurs = ligne.bords.map((bord) => `${bord / densite}px`).join(' ');
  return `url("${ligne.chemin}") ${tranche} / ${largeurs} ${ligne.repetition ?? 'stretch'}`;
}
