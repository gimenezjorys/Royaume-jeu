// Le cadre opaque d'une image (chantier « ville plus belle ») : le rectangle de ses pixels pleins, sans le vide
// transparent autour. Une image peinte n'occupe qu'une part de son carré (la ferme, le bas seulement) : c'est ce cadre
// qui dit où poser la bulle au-dessus du toit, et où la forêt autour de la ville ne doit pas mettre d'arbre.
// La texture est dessinée une fois, petite, dans un canevas ; le cadre est gardé pour chaque clé de texture.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.lisiere.cadres.

import { lireDonnees } from '../noyau/noyau.js';
import { selonLEcran } from './format.js';

const ZONE = 'socle/rendu';
const IMAGE_ENTIERE = { gauche: 0, haut: 0, droite: 1, bas: 1 };
const PIXEL = 4; // r, g, b, a
const MILIEU = 0.5; // un arbre peint est posé par le milieu de sa largeur (decors.js)

const mesures = new Map(); // clé de texture → cadre en part de l'image (0 à 1)

// Les réglages de la mesure (clé ville.lisiere.cadres) ; undefined sans la clé.
function reglages() {
  return selonLEcran(lireDonnees(ZONE).ville).lisiere?.cadres;
}

// Le cadre des pixels d'alpha au-dessus du seuil dans un canevas carré de côté cote ; null s'il n'y en a aucun.
function bornesOpaques(pixels, cote, seuil) {
  let gauche = cote;
  let haut = cote;
  let droite = -1;
  let bas = -1;
  for (let i = 0; i < cote * cote; i++) {
    if (pixels[i * PIXEL + PIXEL - 1] <= seuil) continue;
    const x = i % cote;
    const y = Math.floor(i / cote);
    gauche = Math.min(gauche, x);
    droite = Math.max(droite, x);
    haut = Math.min(haut, y);
    bas = Math.max(bas, y);
  }
  return droite < 0 ? null : { gauche: gauche / cote, haut: haut / cote, droite: (droite + 1) / cote, bas: (bas + 1) / cote };
}

// Le cadre opaque d'une texture, en part de sa largeur et de sa hauteur ({ gauche, haut, droite, bas }, de 0 à 1).
// Une texture absente, illisible ou vide, ou des réglages absents, donnent l'image entière (repli), qu'on ne garde
// pas : elle sera remesurée.
export function cadreOpaque(scene, cle) {
  if (mesures.has(cle)) return mesures.get(cle);
  if (!cle || !scene.textures.exists(cle) || !reglages()) return IMAGE_ENTIERE;
  const { canevasPx, alphaOpaque } = reglages();
  try {
    const canevas = document.createElement('canvas');
    canevas.width = canevasPx;
    canevas.height = canevasPx;
    const contexte = canevas.getContext('2d', { willReadFrequently: true });
    contexte.drawImage(scene.textures.get(cle).getSourceImage(), 0, 0, canevasPx, canevasPx);
    const cadre = bornesOpaques(contexte.getImageData(0, 0, canevasPx, canevasPx).data, canevasPx, alphaOpaque) || IMAGE_ENTIERE;
    mesures.set(cle, cadre);
    return cadre;
  } catch {
    return IMAGE_ENTIERE;
  }
}

// Le cadre opaque d'une image posée dans le monde, en px du monde ({ gauche, haut, droite, bas }). pose : { cle, x, y,
// largeur, hauteur, origineX, origineY } (la taille affichée voulue, pas celle d'un rebond en cours).
export function cadreDansLeMonde(scene, { cle, x, y, largeur, hauteur, origineX, origineY }) {
  const part = cadreOpaque(scene, cle);
  const gauche = x - largeur * origineX;
  const haut = y - hauteur * origineY;
  return { gauche: gauche + largeur * part.gauche, haut: haut + hauteur * part.haut, droite: gauche + largeur * part.droite, bas: haut + hauteur * part.bas };
}

// La pose d'une image de Phaser déjà posée, à sa taille affichée du moment.
export function poseDeLImage(image) {
  return { cle: image.texture.key, x: image.x, y: image.y, largeur: image.displayWidth, hauteur: image.displayHeight, origineX: image.originX, origineY: image.originY };
}

// Le cadre opaque d'un arbre peint (decors.js) dont le pied est en (x, y) : une image carrée de côté tailleAffichee,
// le pied à la hauteur pied de l'image (0 haut, 1 bas).
export function cadreDUnArbre(scene, cle, x, y, tailleAffichee, pied) {
  return cadreDansLeMonde(scene, { cle, x, y, largeur: tailleAffichee, hauteur: tailleAffichee, origineX: MILIEU, origineY: pied });
}
