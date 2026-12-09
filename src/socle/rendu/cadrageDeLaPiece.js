// Le cadrage d'une pièce peinte en perspective (V4, mission J3). Le rectangle de la pièce à l'écran se calcule sur le
// sol projeté, pas sur l'image : le sol entier (plus, au fond, la hauteur de ce qui s'y tient debout) est visible,
// centré dans la place laissée par l'habillage, le plus grand possible. La caméra reste fixe pendant la visite. Là où
// l'image ne couvre pas l'écran, la même image, assombrie et agrandie, prolonge la pièce derrière l'habillage.
// Sans perspective, la pièce carrée garde son cadrage (interieur.js, cadrerLaPiece).
// Réglages : data/socle/rendu, clé interieur.perspective.cadrage.

import { lireDonnees } from '../noyau/noyau.js';
import { densite } from './jeu.js';
import { reglagesDeLaPerspective } from './perspective.js';

// La boîte à montrer, dans le monde : celle du sol projeté, rehaussée au fond de la hauteur d'un poste ou d'une
// personne debout (à l'échelle du fond).
export function boiteAMontrer(projection) {
  const { taillePostePx, taillePersonnagePx } = lireDonnees('socle/rendu').interieur;
  const { deboutPart } = reglagesDeLaPerspective().cadrage;
  const xs = projection.sol.map((p) => p.x);
  const ys = projection.sol.map((p) => p.y);
  const haut = Math.min(...ys);
  const debout = Math.max(taillePostePx, taillePersonnagePx) * projection.echelle(haut) * deboutPart;
  return { gauche: Math.min(...xs), droite: Math.max(...xs), haut: haut - debout, bas: Math.max(...ys) };
}

// L'échelle (px de la maquette par px du monde) et le point du monde au centre de la caméra, pour un écran et sa place
// libre ({ x, y, largeur, hauteur }, en px de la maquette).
export function cadrageSurLeSol(projection, ecran, place) {
  const { remplissage } = reglagesDeLaPerspective().cadrage;
  const boite = boiteAMontrer(projection);
  const largeur = boite.droite - boite.gauche;
  const hauteur = boite.bas - boite.haut;
  const echelle = Math.min(place.largeur / largeur, place.hauteur / hauteur) * remplissage;
  const milieuDeLaPlace = { x: place.x + place.largeur / 2, y: place.y + place.hauteur / 2 };
  const ecart = { x: (milieuDeLaPlace.x - ecran.largeur / 2) / echelle, y: (milieuDeLaPlace.y - ecran.hauteur / 2) / echelle };
  return { echelle, centre: { x: (boite.gauche + boite.droite) / 2 - ecart.x, y: (boite.haut + boite.bas) / 2 - ecart.y } };
}

// Pose la caméra de la scène sur le sol de sa pièce (scene.projection, scene.placeLibre) ; cleDeLImage : la texture de la
// pièce peinte, reprise assombrie autour.
export function cadrerSurLeSol(scene, ecran, cleDeLImage) {
  const { echelle, centre } = cadrageSurLeSol(scene.projection, ecran, scene.placeLibre(ecran));
  const camera = scene.cameras.main;
  camera.stopFollow();
  camera.removeBounds();
  camera.setZoom(densite() * echelle).centerOn(centre.x, centre.y);
  prolongerLaPiece(scene, ecran, echelle, centre, cleDeLImage);
}

// Derrière l'image, la même, assombrie, assez grande pour couvrir l'écran (aucun bord noir à côté de l'habillage).
function prolongerLaPiece(scene, ecran, echelle, centre, cle) {
  if (!scene.textures.exists(cle)) return;
  const { rect } = scene.projection;
  const { assombri } = reglagesDeLaPerspective().cadrage;
  const vue = { largeur: ecran.largeur / echelle, hauteur: ecran.hauteur / echelle };
  const milieu = { x: rect.x + rect.largeur / 2, y: rect.y + rect.hauteur / 2 };
  // L'image agrandie autour de son milieu doit atteindre chaque bord de la vue.
  const facteur = Math.max(
    1,
    (2 * (Math.abs(centre.x - milieu.x) + vue.largeur / 2)) / rect.largeur,
    (2 * (Math.abs(centre.y - milieu.y) + vue.hauteur / 2)) / rect.hauteur,
  );
  if (!scene.fondDeLaPiece?.scene) {
    scene.fondDeLaPiece = scene.add.image(0, 0, cle).setDepth(-Number.MAX_VALUE).setTint(Number.parseInt(assombri.slice(1), 16));
  }
  scene.fondDeLaPiece.setPosition(milieu.x, milieu.y).setDisplaySize(rect.largeur * facteur, rect.hauteur * facteur);
}
