// Les images peintes du décor (phase 8, mission Jorys 7 ; atelier d'images) : les arbres de la ville et du dehors, et
// les buissons fleuris semés dans le dégagé (lisiere.js).
// Les images sont listées dans les données (data/socle/rendu, clé ville.decors) ; sans image, l'arbre dessiné en code
// revient : le jeu marche à chaque instant.

import { lireDonnees } from '../noyau/noyau.js';
import { adresse } from './jeu.js';

const ZONE = 'socle/rendu';

function reglages() {
  return lireDonnees(ZONE).ville.decors ?? { arbres: [] };
}

function cleDeLImage(rang) {
  return `decor-arbre-${rang}`;
}

function cleDuBuisson(rang) {
  return `decor-buisson-${rang}`;
}

// À appeler dans preload : les images des arbres et des buissons.
export function chargerLesDecors(scene) {
  reglages().arbres.forEach((chemin, rang) => {
    if (!scene.textures.exists(cleDeLImage(rang))) scene.load.image(cleDeLImage(rang), adresse(chemin));
  });
  (reglages().buissons ?? []).forEach((chemin, rang) => {
    if (!scene.textures.exists(cleDuBuisson(rang))) scene.load.image(cleDuBuisson(rang), adresse(chemin));
  });
}

// Un nombre tiré de la place : le même arbre revient toujours au même endroit.
function rangDeLaPlace(x, y, nombre) {
  const graine = Math.abs(Math.round(x) * 73856093 ^ Math.round(y) * 19349663);
  return graine % nombre;
}

// La clé de l'image d'arbre pour cette place (ou celle du rang donné), ou null s'il n'y a pas d'image chargée.
export function imageDArbre(scene, x, y, rang = null) {
  const nombre = reglages().arbres.length;
  if (!nombre) return null;
  const cle = cleDeLImage(rang === null ? rangDeLaPlace(x, y, nombre) : rang % nombre);
  return scene.textures.exists(cle) ? cle : null;
}

// Pose une image d'arbre, son pied en (x, y), pour un arbre de cette taille (celle de l'arbre en code), ou null.
export function poserUnArbre(scene, x, y, taille, rang = null) {
  const cle = imageDArbre(scene, x, y, rang);
  if (!cle) return null;
  const { echelle, pied } = reglages();
  return scene.add.image(x, y, cle).setOrigin(0.5, pied).setDisplaySize(taille * echelle, taille * echelle);
}

// La clé de l'image de buisson pour cette place (toujours la même au même endroit), ou null sans image chargée.
export function imageDeBuisson(scene, x, y) {
  const nombre = (reglages().buissons ?? []).length;
  if (!nombre) return null;
  const cle = cleDuBuisson(rangDeLaPlace(x, y, nombre));
  return scene.textures.exists(cle) ? cle : null;
}

// Pose un buisson, son pied en (x, y), à cette taille affichée (px du monde), ou null sans image.
export function poserUnBuisson(scene, x, y, taille) {
  const cle = imageDeBuisson(scene, x, y);
  if (!cle) return null;
  return scene.add.image(x, y, cle).setOrigin(0.5, reglages().piedDuBuisson).setDisplaySize(taille, taille);
}
