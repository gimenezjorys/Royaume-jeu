// Le décor des pièces sans peinture (phase 8, mission Romain 2 ; redessiné par V3-JB6) : chaque métier a sa famille
// (scierie, carrière, moulin, boulangerie, forgeron, alchimiste, mine…), son sol et son mur à sa matière, une fenêtre et
// son rai de lumière chaude venu du haut à gauche, son mobilier en volume (dossier decors/) et la pénombre brune vers les
// bords : la pièce remplit l'écran. Tout est peint une seule fois dans une texture à l'ouverture (de la taille de
// l'écran, piège 31), rendue à la fermeture ; repeint seulement si le bâtiment passe un palier pendant la visite.
// Quand l'image peinte de la pièce arrive au registre (interieur-<famille>-propre et -sale, par imageDe), elle remplace
// ce dessin. Réglages : data/socle/rendu, clé interieur.decors (familles, parBatiment, teintes, couleurs, murPx, murHautPx).

import { ecouter, lireDonnees } from '../noyau/noyau.js';
import { imageDe } from '../effets/effets.js';
import { PALETTE } from './palette.js';
import { niveauDuBatiment } from './batiments.js';
import { FORMES } from './decors/formes.js';
import { enNombre, planche, sombre } from './decors/peinture.js';
import {
  dessinerClarte, dessinerFenetre, dessinerMur, dessinerPenombre, dessinerPoussiere, dessinerRai, dessinerSol, ombreDeLaPlinthe,
} from './decors/matieres.js';

const CLE_DU_DECOR = 'decor-interieur';

const ZONE = 'socle/rendu';

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

function reglages() {
  return lireDonnees(ZONE).interieur.decors;
}

// La famille d'une pièce : celle qu'elle dit (clé famille), celle de son bâtiment dans les données, sinon par défaut.
export function familleDeLaPiece(piece, idBatiment) {
  const { parBatiment, parDefaut } = reglages();
  return piece.famille ?? parBatiment[idBatiment] ?? (piece.modele ? parBatiment[piece.modele] : null) ?? parDefaut;
}

// L'image peinte de la pièce au registre, propre ou sale ; null tant qu'elle n'existe pas.
export function imageDeLaPiece(famille, sale) {
  return imageDe(`interieur-${famille}-${sale ? 'sale' : 'propre'}`, null);
}

// Un objet du décor, centré sur (px, py), à la taille t.
export function dessinerObjet(dessin, forme, px, py, t) {
  const c = reglages().couleurs;
  const bord = () => dessin.lineStyle(2, PALETTE.encre, 0.85);
  if (forme === 'caisse') {
    dessin.fillStyle(couleur(c.bois)).fillRect(px - t / 2, py - t / 2, t, t); bord(); dessin.strokeRect(px - t / 2, py - t / 2, t, t);
    dessin.lineBetween(px - t / 2, py - t / 2, px + t / 2, py + t / 2); dessin.lineBetween(px + t / 2, py - t / 2, px - t / 2, py + t / 2);
  } else if (forme === 'sac') {
    dessin.fillStyle(couleur(c.toile)).fillEllipse(px, py + t * 0.1, t * 0.8, t * 0.9); bord(); dessin.strokeEllipse(px, py + t * 0.1, t * 0.8, t * 0.9);
    dessin.fillStyle(couleur(c.corde)).fillRect(px - t * 0.2, py - t * 0.38, t * 0.4, t * 0.1);
  } else if (forme === 'tonneau') {
    dessin.fillStyle(couleur(c.bois)).fillEllipse(px, py, t * 0.75, t); bord(); dessin.strokeEllipse(px, py, t * 0.75, t);
    dessin.lineStyle(3, couleur(c.cercle)).lineBetween(px - t * 0.36, py - t * 0.22, px + t * 0.36, py - t * 0.22).lineBetween(px - t * 0.36, py + t * 0.22, px + t * 0.36, py + t * 0.22);
  } else if (forme === 'plante') {
    dessin.fillStyle(couleur(c.pot)).fillRect(px - t * 0.25, py, t * 0.5, t * 0.4);
    dessin.fillStyle(couleur(c.feuille)).fillCircle(px, py - t * 0.1, t * 0.3).fillCircle(px - t * 0.22, py, t * 0.2).fillCircle(px + t * 0.22, py, t * 0.2);
  } else if (forme === 'outil') {
    dessin.lineStyle(4, couleur(c.manche)).lineBetween(px - t * 0.35, py + t * 0.45, px + t * 0.3, py - t * 0.4);
    dessin.lineStyle(3, couleur(c.metal)).lineBetween(px + t * 0.2, py - t * 0.5, px + t * 0.45, py - t * 0.25).lineBetween(px + t * 0.3, py - t * 0.4, px + t * 0.5, py - t * 0.45);
  } else if (forme === 'foin') {
    dessin.fillStyle(couleur(c.foin)).fillEllipse(px, py, t * 1.1, t * 0.6); bord(); dessin.strokeEllipse(px, py, t * 1.1, t * 0.6);
  } else if (forme === 'pots') {
    dessin.fillStyle(couleur(c.pot)).fillCircle(px - t * 0.25, py, t * 0.2).fillCircle(px + t * 0.05, py - t * 0.05, t * 0.23).fillCircle(px + t * 0.32, py + t * 0.02, t * 0.18);
  }
}

// Les couleurs de la famille, en nombres : celles de tous (teintes), puis les siennes.
function teintesDe(decor) {
  const toutes = { ...reglages().teintes, ...(decor.teintes ?? {}) };
  return Object.fromEntries(Object.entries(toutes).map(([nom, valeur]) => [nom, enNombre(valeur)]));
}

// Ce que la caméra montre, en px du monde (la pièce vient d'être cadrée).
function vueDeLaCamera(scene) {
  const camera = scene.cameras.main;
  const l = camera.width / camera.zoom;
  const h = camera.height / camera.zoom;
  return { x: camera.midPoint.x - l / 2, y: camera.midPoint.y - h / 2, l, h };
}

// Le mur de devant (vu de dessus) et sa porte au seuil, d'où entre un peu de jour.
function dessinerLeDevant(g, vue, piece, seuil, t, casePx, murPx) {
  const y = piece.y + piece.h;
  planche(g, vue.x, y, vue.l, murPx, sombre(t.accent, 0.25), 8);
  g.fillStyle(PALETTE.seuil).fillRect(seuil.x - casePx / 2, y, casePx, murPx);
  for (let i = 1; i <= 3; i += 1) g.fillStyle(t.lumiere, 0.07).fillEllipse(seuil.x, y, casePx * (0.8 + i * 0.4), casePx * (0.3 + i * 0.25));
  planche(g, seuil.x - casePx / 2 - 6, y - 4, 6, murPx + 4, t.accent, 2);
  planche(g, seuil.x + casePx / 2, y - 4, 6, murPx + 4, t.accent, 3);
}

// Les poteaux du mur du fond qui encadrent la pièce.
function dessinerLesPoteaux(g, vue, piece, t, casePx) {
  for (const x of [piece.x - casePx * 0.18, piece.x + piece.l]) planche(g, x, vue.y, casePx * 0.18, piece.y - vue.y, t.accent, Math.round(x));
}

// Peint toute la pièce dans un pinceau : sol, poussière, objets à plat, mur, fenêtres, lumière, mobilier, devant, pénombre.
function peindre(g, { vue, piece, decor, t, casePx, seuil, niveau }) {
  const { murPx, tailleObjetPart } = reglages();
  dessinerSol(g, { x: vue.x, y: piece.y, l: vue.l, h: vue.y + vue.h - piece.y }, decor.sol, t, casePx);
  dessinerPoussiere(g, { x: piece.x - casePx, y: piece.y, l: piece.l + 2 * casePx, h: piece.h }, t, casePx);
  const objets = decor.objets.filter((objet) => (objet.palier ?? 1) <= niveau).map((objet) => ({
    ...objet, x: piece.x + objet.case[0] * casePx, y: piece.y + objet.case[1] * casePx, t: casePx * tailleObjetPart * (objet.taille ?? 1),
  }));
  const poser = (objet) => (FORMES[objet.forme] ?? FORMES.caisse)(g, objet.x, objet.y, objet.t, t);
  objets.filter((objet) => objet.plat).forEach(poser);
  dessinerMur(g, { x: vue.x, y: vue.y, l: vue.l, h: piece.y - vue.y }, decor.mur, t, casePx);
  dessinerLesPoteaux(g, vue, piece, t, casePx);
  ombreDeLaPlinthe(g, vue.x, piece.y, vue.l, casePx);
  dessinerClarte(g, piece, t);
  const fenetres = decor.fenetres.map((part) => ({ x: piece.x + part * piece.l, y: piece.y - casePx * 0.95, l: casePx * 0.75, h: casePx * 0.8 }));
  fenetres.forEach((fenetre) => dessinerFenetre(g, fenetre.x, fenetre.y, fenetre.l, fenetre.h, t));
  if (fenetres.length) dessinerRai(g, fenetres[0], piece, t);
  objets.filter((objet) => !objet.plat && objet.case[1] < 0).forEach(poser);
  objets.filter((objet) => !objet.plat && objet.case[1] >= 0).sort((a, b) => a.y - b.y).forEach(poser);
  dessinerLeDevant(g, vue, piece, seuil, t, casePx, murPx);
  dessinerPenombre(g, vue, piece, casePx);
}

// Peint la pièce une fois dans une texture de la taille de l'écran (à la netteté de la caméra) et la pose sous tout ;
// un fond uni de la couleur des bords couvre au-delà (un écran qui grandit pendant la visite). Renvoie de quoi la rendre.
function poserLaPeinture(scene, options) {
  const vue = vueDeLaCamera(scene);
  const nettete = scene.cameras.main.zoom;
  const fond = scene.add.graphics().setDepth(-Number.MAX_SAFE_INTEGER);
  fond.fillStyle(sombre(options.t.sol, 0.75)).fillRect(vue.x - 2 * vue.l, vue.y - 2 * vue.h, 5 * vue.l, 5 * vue.h);
  const pinceau = scene.make.graphics({}, false);
  peindre(pinceau, { ...options, vue });
  if (scene.textures.exists(CLE_DU_DECOR)) scene.textures.remove(CLE_DU_DECOR);
  const texture = scene.textures.addDynamicTexture(CLE_DU_DECOR, Math.ceil(vue.l * nettete), Math.ceil(vue.h * nettete));
  pinceau.setScale(nettete);
  texture.draw(pinceau, -vue.x * nettete, -vue.y * nettete);
  pinceau.destroy();
  const image = scene.add.image(vue.x, vue.y, CLE_DU_DECOR).setOrigin(0, 0).setDisplaySize(vue.l, vue.h).setDepth(-Number.MAX_SAFE_INTEGER + 1);
  return {
    objets: [fond, image],
    rendre() {
      fond.destroy();
      image.destroy();
      if (scene.textures.exists(CLE_DU_DECOR)) scene.textures.remove(CLE_DU_DECOR);
    },
  };
}

// Dessine la pièce entière (sous les postes) et renvoie les objets créés. cleImage : la clé de l'image peinte chargée,
// s'il y en a une ; sinon la peinture en code de sa famille, au niveau du bâtiment (scene.idBatiment).
export function dessinerLaPieceDecoree(scene, { piece, origine, casePx, famille, cleImage, seuil }) {
  const largeur = piece.colonnes * casePx;
  const hauteur = piece.lignes * casePx;
  const { murPx, murHautPx, familles, parDefaut } = reglages();
  if (cleImage && scene.textures.exists(cleImage)) {
    const image = scene.add.image(origine.x - murPx, origine.y - murHautPx, cleImage).setOrigin(0, 0);
    image.setDisplaySize(largeur + 2 * murPx, hauteur + murHautPx + murPx);
    return [image];
  }
  const decor = familles[famille] ?? familles[parDefaut];
  const paliers = decor.objets.map((objet) => objet.palier ?? 1);
  const options = { piece: { x: origine.x, y: origine.y, l: largeur, h: hauteur }, decor, t: teintesDe(decor), casePx, seuil, niveau: niveauDuBatiment(scene.idBatiment) };
  let peinture = poserLaPeinture(scene, options);
  // Un palier passé pendant la visite : la pièce est repeinte avec ses nouveaux objets (une fois, pas à chaque image).
  const arreter = ecouter('batiment_ameliore', ({ id, niveau }) => {
    if (id !== scene.idBatiment) return;
    const avant = options.niveau;
    options.niveau = niveau;
    if (!paliers.some((palier) => palier > avant && palier <= niveau)) return;
    peinture.rendre();
    peinture = poserLaPeinture(scene, options);
  });
  scene.events.once('shutdown', () => {
    arreter();
    peinture.rendre();
  });
  return peinture.objets;
}
