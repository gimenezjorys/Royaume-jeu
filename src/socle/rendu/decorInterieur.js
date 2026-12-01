// Le décor des intérieurs (phase 8, mission Romain 2) : sol, murs, fenêtres et objets (caisses, sacs, tonneaux, plantes,
// outils, foin), dessinés en code selon la famille de la pièce (ferme, magasin, atelier, taverne). Quand l'image de la
// pièce arrive au registre (Jorys 8 : interieur-<famille>-propre et -sale, par imageDe), elle remplace ce dessin.
// Réglages : data/socle/rendu, clé interieur.decors (familles, parBatiment, couleurs, murPx, murHautPx).

import { lireDonnees } from '../noyau/noyau.js';
import { imageDe } from '../effets/effets.js';
import { PALETTE } from './palette.js';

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

// Le sol : planches pour le bois, dalles pour la pierre, terre mouchetée sinon.
function dessinerLeSol(dessin, x, y, largeur, hauteur, sol, casePx) {
  const c = reglages().couleurs;
  dessin.fillStyle(PALETTE[sol] ?? PALETTE.terre).fillRect(x, y, largeur, hauteur);
  if (sol === 'bois') {
    dessin.lineStyle(2, couleur(c.joint), 0.35);
    for (let ly = y + casePx / 2; ly < y + hauteur; ly += casePx / 2) dessin.lineBetween(x, ly, x + largeur, ly);
    for (let rang = 0, ly = y; ly < y + hauteur; rang++, ly += casePx / 2) {
      for (let lx = x + ((rang % 2) * casePx) / 2 + casePx; lx < x + largeur; lx += casePx * 1.5) dessin.lineBetween(lx, ly, lx, ly + casePx / 2);
    }
  } else if (sol === 'pierre') {
    dessin.lineStyle(2, couleur(c.joint), 0.3);
    for (let ly = y; ly <= y + hauteur; ly += casePx) dessin.lineBetween(x, ly, x + largeur, ly);
    for (let lx = x; lx <= x + largeur; lx += casePx) dessin.lineBetween(lx, y, lx, y + hauteur);
  } else {
    dessin.fillStyle(couleur(c.moucheture), 0.35);
    for (let i = 0; i < (largeur * hauteur) / (casePx * casePx) * 3; i++) {
      const px = x + ((i * 97) % 1000) / 1000 * largeur;
      const py = y + ((i * 61) % 1000) / 1000 * hauteur;
      dessin.fillCircle(px, py, 2 + (i % 3));
    }
  }
}

// Les murs : une bande épaisse autour, plus haute en haut, avec des fenêtres et la porte en bas.
function dessinerLesMurs(dessin, x, y, largeur, hauteur, fenetres, casePx, seuil) {
  const { murPx, murHautPx, couleurs: c } = reglages();
  dessin.fillStyle(couleur(c.mur)).fillRect(x - murPx, y - murHautPx, largeur + 2 * murPx, murHautPx);
  dessin.fillRect(x - murPx, y, murPx, hauteur + murPx);
  dessin.fillRect(x + largeur, y, murPx, hauteur + murPx);
  dessin.fillRect(x - murPx, y + hauteur, largeur + 2 * murPx, murPx);
  dessin.fillStyle(couleur(c.murOmbre)).fillRect(x, y - 6, largeur, 6);
  dessin.lineStyle(3, PALETTE.encre, 0.8).strokeRect(x - murPx, y - murHautPx, largeur + 2 * murPx, hauteur + murHautPx + murPx);
  for (const part of fenetres) {
    const fx = x + part * largeur;
    const l = casePx * 0.9;
    const h = murHautPx * 0.62;
    dessin.fillStyle(couleur(c.cadre)).fillRect(fx - l / 2 - 3, y - murHautPx + 4, l + 6, h + 6);
    dessin.fillStyle(couleur(c.vitre)).fillRect(fx - l / 2, y - murHautPx + 7, l, h);
    dessin.lineStyle(2, couleur(c.cadre)).lineBetween(fx, y - murHautPx + 7, fx, y - murHautPx + 7 + h);
  }
  dessin.fillStyle(PALETTE.seuil).fillRect(seuil.x - casePx / 2, y + hauteur, casePx, murPx);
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

// Où poser un objet : le long d'un bord (haut, gauche, droite, bas), à une part de sa longueur, collé au mur.
function placeDeLObjet({ bord, part }, x, y, largeur, hauteur, t) {
  if (bord === 'gauche') return { px: x + t * 0.45, py: y + part * hauteur };
  if (bord === 'droite') return { px: x + largeur - t * 0.45, py: y + part * hauteur };
  if (bord === 'bas') return { px: x + part * largeur, py: y + hauteur - t * 0.45 };
  return { px: x + part * largeur, py: y + t * 0.45 };
}

// Dessine la pièce entière (sous les postes) et renvoie les objets créés. cle : la clé de l'image peinte chargée, s'il y
// en a une ; sinon le dessin en code.
export function dessinerLaPieceDecoree(scene, { piece, origine, casePx, famille, cleImage, seuil }) {
  const largeur = piece.colonnes * casePx;
  const hauteur = piece.lignes * casePx;
  const { murPx, murHautPx, familles, tailleObjetPart } = reglages();
  if (cleImage && scene.textures.exists(cleImage)) {
    const image = scene.add.image(origine.x - murPx, origine.y - murHautPx, cleImage).setOrigin(0, 0);
    image.setDisplaySize(largeur + 2 * murPx, hauteur + murHautPx + murPx);
    return [image];
  }
  const decor = familles[famille] ?? familles[reglages().parDefaut];
  const dessin = scene.add.graphics();
  dessinerLeSol(dessin, origine.x, origine.y, largeur, hauteur, piece.sol ?? decor.sol, casePx);
  dessinerLesMurs(dessin, origine.x, origine.y, largeur, hauteur, decor.fenetres, casePx, seuil);
  const t = casePx * tailleObjetPart;
  for (const objet of decor.objets) {
    const { px, py } = placeDeLObjet(objet, origine.x, origine.y, largeur, hauteur, t);
    dessinerObjet(dessin, objet.forme, px, py, t * (objet.taille ?? 1));
  }
  return [dessin];
}
