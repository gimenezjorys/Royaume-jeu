// Les pièces en perspective (V2, mission G2) : une pièce peinte en 3/4 remplit l'écran, et son sol est un quadrilatère
// mesuré sur l'image (4 coins, en parts de l'image : haut gauche, haut droite, bas droite, bas gauche). La grille logique
// de la pièce (colonnes x lignes) est posée dans ce quadrilatère : les cases du fond sont plus petites et plus serrées,
// comme dans une vraie perspective (la profondeur suit 1/z). Les trajets, les postes et les règles ne changent pas : seul
// le passage entre les cases et l'écran passe par ici.
// Réglages : data/socle/rendu, clé interieur.perspective (familles : la fiche de chaque famille de pièce).

import { lireDonnees } from '../noyau/noyau.js';
import { imageDe } from '../effets/effets.js';

const ZONE = 'socle/rendu';
const ITERATIONS = 8;

export function reglagesDeLaPerspective() {
  return lireDonnees(ZONE).interieur.perspective;
}

// La fiche en perspective d'une famille de pièce (image, sol, échelle au fond, fenêtre, lueurs, premier plan), avec
// l'image du palier atteint ; null sans fiche ou sans image : la pièce carrée reste.
export function ficheEnPerspective(famille, niveau) {
  const { familles, paliers } = reglagesDeLaPerspective();
  const fiche = familles?.[famille];
  if (!fiche) return null;
  const atteints = paliers.filter((p) => p <= Math.max(1, niveau)).sort((a, b) => b - a);
  for (const palier of atteints) {
    const chemin = imageDe(`${fiche.image}-${palier}`, null);
    if (chemin) return { ...fiche, chemin, palier };
  }
  const chemin = imageDe(fiche.image, null) ?? (fiche.imageEnAttente ? imageDe(fiche.imageEnAttente, null) : null);
  return chemin ? { ...fiche, chemin, palier: 1 } : null;
}

// Le palier de mobilier d'un niveau : le plus haut palier atteint (1, 4, 7, 10).
export function palierDuNiveau(niveau) {
  return reglagesDeLaPerspective().paliers.filter((p) => p <= Math.max(1, niveau)).reduce((a, b) => Math.max(a, b), 1);
}

function melanger(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// La projection d'une pièce : rect, la place de l'image dans le monde ({ x, y, largeur, hauteur }) ; colonnes et lignes,
// la grille. Renvoie { versLeMonde(colonne, ligne), versLaGrille(x, y), echelle(y), rect } (colonne et ligne en cases,
// réelles : 0.5 est le milieu de la première case ; une valeur hors de la grille se prolonge, pour un meuble le long d'un
// mur).
export function creerProjection(fiche, rect, colonnes, lignes) {
  const coin = ([px, py]) => ({ x: rect.x + px * rect.largeur, y: rect.y + py * rect.hauteur });
  const [hg, hd, bd, bg] = fiche.sol.map(coin);
  const largeurFond = Math.hypot(hd.x - hg.x, hd.y - hg.y);
  const largeurDevant = Math.hypot(bd.x - bg.x, bd.y - bg.y);
  const r = largeurFond / largeurDevant;
  const echelleAuFond = fiche.echelleAuFond ?? r;
  // t (profondeur réelle, 0 au fond, 1 devant) → s (part de la hauteur du sol à l'écran), et l'inverse.
  const versLEcranDeProfondeur = (t) => (Math.abs(r - 1) < 1e-6 ? t : (1 / (1 + t * (r - 1)) - 1) / (1 / r - 1));
  const depuisLEcran = (s) => (Math.abs(r - 1) < 1e-6 ? s : (1 / (1 + s * (1 / r - 1)) - 1) / (r - 1));
  const point = (u, s) => melanger(melanger(hg, hd, u), melanger(bg, bd, u), s);

  function versLeMonde(colonne, ligne) {
    return point(colonne / colonnes, versLEcranDeProfondeur(ligne / lignes));
  }

  // L'inverse du quadrilatère (méthode de Newton, quelques pas suffisent) : (x, y) du monde → (u, s).
  function inverse(x, y) {
    let u = 0.5;
    let s = 0.5;
    for (let i = 0; i < ITERATIONS; i++) {
      const p = point(u, s);
      const du = { x: (hd.x - hg.x) * (1 - s) + (bd.x - bg.x) * s, y: (hd.y - hg.y) * (1 - s) + (bd.y - bg.y) * s };
      const ds = { x: (bg.x - hg.x) * (1 - u) + (bd.x - hd.x) * u, y: (bg.y - hg.y) * (1 - u) + (bd.y - hd.y) * u };
      const det = du.x * ds.y - du.y * ds.x;
      if (Math.abs(det) < 1e-9) break;
      const ex = x - p.x;
      const ey = y - p.y;
      u += (ex * ds.y - ey * ds.x) / det;
      s += (du.x * ey - du.y * ex) / det;
    }
    return { u, s };
  }

  function versLaGrille(x, y) {
    const { u, s } = inverse(x, y);
    return { colonne: u * colonnes, ligne: depuisLEcran(s) * lignes };
  }

  // L'échelle d'une image posée à cette hauteur du monde : 1 devant, echelleAuFond au fond.
  function echelle(y) {
    const s = Math.min(1.1, Math.max(0, (y - (hg.y + hd.y) / 2) / ((bg.y + bd.y) / 2 - (hg.y + hd.y) / 2)));
    return echelleAuFond + (1 - echelleAuFond) * s;
  }

  return { versLeMonde, versLaGrille, echelle, rect, sol: [hg, hd, bd, bg] };
}

// La place de l'image dans le monde : la case du devant fait casePx de large ; l'image garde ses proportions (ratio de
// la fiche, sinon celles du fichier).
export function rectDeLImage(fiche, colonnes, casePx, ratioDuFichier) {
  const [, , bd, bg] = fiche.sol;
  const largeur = (colonnes * casePx) / (bd[0] - bg[0]);
  const ratio = fiche.ratio ?? ratioDuFichier;
  return { x: 0, y: 0, largeur, hauteur: largeur / ratio };
}
