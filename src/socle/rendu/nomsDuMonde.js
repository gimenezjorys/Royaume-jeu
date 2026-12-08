// Les noms des lieux de la carte du monde (V3, mission R2 : B6). Dans la police de la ville (textes.js), à une taille fixe à
// l'écran quel que soit le zoom (écrits à la taille voulue au zoom zooms.nomsDes, réduits au-delà : toujours nets).
// À chaque image, chaque nom cherche sa place : sous son lieu, sinon un peu plus bas ou au-dessus ; jamais sur un autre
// nom ni sous l'interface (barre du haut, boutons, mentor) ; un lieu au bord de l'écran garde son nom dans l'écran ; un
// lieu hors de l'écran ou un nom sans place : le nom se cache. « Ton royaume » se place le premier.
// Réglages : data/socle/rendu/equilibrage.json, clé monde.etiquette.

import { boitesDeLInterface } from './nomsDesPostes.js';

const seCroisent = (a, b) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
const borner = (valeur, min, max) => Math.max(min, Math.min(max, valeur));
// Au-dessus des lieux, des bêtes et du château (leur profondeur est leur y), sous les jetons et le brouillard (monde.js).
const PROFONDEUR_DES_NOMS = 3390;

// noms : [{ texte (un texte Phaser, origine (0.5, 0)), x, y (le haut du nom, centré, px du monde), voulu, premier }].
// zoom : le zoom vu par le joueur ; zoomNet : celui où le nom est à sa taille d'écriture ; r : la clé monde.etiquette.
export function placerLesNoms(scene, noms, { zoom, zoomNet, r }) {
  const echelle = Math.min(1, zoomNet / zoom);
  const vue = scene.cameras.main.worldView;
  const marge = r.margeBordPx / zoom;
  const ecart = r.ecartEntreNomsPx / zoom;
  const pris = boitesDeLInterface(r.ecartEntreNomsPx).map((b) => ({ x: vue.x + b.x / zoom, y: vue.y + b.y / zoom, l: b.l / zoom, h: b.h / zoom }));
  const ordre = [...noms].sort((a, b) => Number(b.premier) - Number(a.premier) || a.y - b.y);
  for (const nom of ordre) {
    const { texte } = nom;
    if (!texte?.active) continue;
    texte.setScale(echelle).setDepth(PROFONDEUR_DES_NOMS);
    const l = texte.width * echelle;
    const h = texte.height * echelle;
    const surLEcran = nom.x > vue.x - l / 2 && nom.x < vue.right + l / 2 && nom.y > vue.y - h && nom.y < vue.bottom + h;
    const boite = nom.voulu && surLEcran ? chercherLaPlace(nom, l, h, { vue, marge, ecart, pris }) : null;
    texte.setVisible(Boolean(boite));
    if (!boite) continue;
    pris.push({ x: boite.x - ecart, y: boite.y - ecart, l: boite.l + 2 * ecart, h: boite.h + 2 * ecart });
    texte.setPosition(boite.x + l / 2, boite.y);
  }
}

function chercherLaPlace(nom, l, h, { vue, marge, ecart, pris }) {
  for (const dy of [0, h + ecart, -(h + ecart), 2 * (h + ecart)]) {
    const x = borner(nom.x - l / 2, vue.x + marge, vue.right - marge - l);
    const y = borner(nom.y + dy, vue.y + marge, vue.bottom - marge - h);
    const boite = { x, y, l, h };
    if (!pris.some((autre) => seCroisent(autre, boite))) return boite;
  }
  return null;
}
