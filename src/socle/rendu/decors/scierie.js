// Le mobilier de la scierie (V3-JB6) : rondins empilés, chevalet et sa bille, lame ronde au mur, planches dressées,
// billot et sa hache, banc de scie, tas de sciure. Forme : (g, x, y, t, k), comme dans communs.js.

import { boite, clair, cylindre, ombrePortee, planche, reflet, sombre } from './peinture.js';
import { table } from './communs.js';

// Le bout d'un rondin vu de face : écorce, bois clair, cernes.
function boutDeRondin(g, x, y, r, k) {
  g.fillStyle(sombre(k.bois, 0.35)).fillCircle(x, y, r);
  g.fillStyle(clair(k.bois, 0.35)).fillCircle(x - r * 0.05, y - r * 0.05, r * 0.8);
  g.lineStyle(1, sombre(k.bois, 0.1), 0.6).strokeCircle(x, y, r * 0.55).strokeCircle(x, y, r * 0.3);
}

// Une lame ronde de scie (dents tout autour).
function lame(g, x, y, r, k) {
  const pointes = [];
  for (let i = 0; i < 32; i += 1) {
    const a = (i / 32) * Math.PI * 2;
    const rr = i % 2 ? r : r * 0.86;
    pointes.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
  }
  g.fillStyle(k.metal).fillPoints(pointes, true);
  g.fillStyle(clair(k.metal, 0.35)).fillCircle(x - r * 0.15, y - r * 0.15, r * 0.6);
  g.fillStyle(sombre(k.metal, 0.4)).fillCircle(x, y, r * 0.14);
  reflet(g, x - r * 0.5, y - r * 0.3, x - r * 0.1, y - r * 0.6, 2, 0.8);
}

export const FORMES = {
  rondins(g, x, y, t, k) {
    const r = t * 0.16;
    ombrePortee(g, x, y, t * 1.1, t * 0.35);
    [[-2, 0], [0, 0], [2, 0], [-1, 1], [1, 1], [0, 2]].forEach(([c, l]) => boutDeRondin(g, x + c * r, y - r - l * r * 1.7, r, k));
  },
  chevalet(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 1.2, t * 0.35);
    g.lineStyle(4, sombre(k.bois, 0.3));
    for (const dx of [-t * 0.4, t * 0.4]) g.lineBetween(x + dx - t * 0.12, y, x + dx + t * 0.12, y - t * 0.45).lineBetween(x + dx + t * 0.12, y, x + dx - t * 0.12, y - t * 0.45);
    g.fillStyle(sombre(k.bois, 0.3)).fillRect(x - t * 0.6, y - t * 0.62, t * 1.15, t * 0.2);
    g.fillStyle(k.bois).fillRect(x - t * 0.6, y - t * 0.66, t * 1.15, t * 0.08);
    boutDeRondin(g, x + t * 0.58, y - t * 0.52, t * 0.11, k);
    g.lineStyle(1, sombre(k.bois, 0.6)).strokeRect(x - t * 0.6, y - t * 0.66, t * 1.15, t * 0.24);
  },
  'lame-murale'(g, x, y, t, k) {
    lame(g, x, y, t * 0.3, k);
  },
  'planches-dressees'(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.7, t * 0.2);
    for (let i = 0; i < 5; i += 1) planche(g, x - t * 0.35 + i * t * 0.14, y - t * (1 - i * 0.05), t * 0.13, t * (1 - i * 0.05), i % 2 ? k.bois : clair(k.bois, 0.15), i);
  },
  billot(g, x, y, t, k) {
    cylindre(g, { x, y, r: t * 0.25, h: t * 0.3, c: sombre(k.bois, 0.25), haut: clair(k.bois, 0.3) });
    g.lineStyle(4, sombre(k.bois, 0.1)).lineBetween(x - t * 0.02, y - t * 0.34, x - t * 0.32, y - t * 0.75);
    g.fillStyle(k.metal).fillTriangle(x - t * 0.1, y - t * 0.42, x + t * 0.16, y - t * 0.4, x + t * 0.02, y - t * 0.26);
  },
  'banc-de-scie'(g, x, y, t, k) {
    const haut = table(g, x, y, t * 1.3, t * 0.4, t * 0.4, k.bois);
    lame(g, x + t * 0.05, haut - t * 0.12, t * 0.24, k);
    g.fillStyle(k.bois).fillRect(x - t * 0.6, haut - t * 0.02, t * 1.2, t * 0.06);
    g.fillStyle(k.poussiere, 0.9).fillEllipse(x + t * 0.3, y + 2, t * 0.6, t * 0.18);
  },
  sciure(g, x, y, t, k) {
    g.fillStyle(sombre(k.poussiere, 0.15)).fillEllipse(x, y - t * 0.08, t * 0.8, t * 0.32);
    g.fillStyle(k.poussiere).fillEllipse(x - t * 0.04, y - t * 0.12, t * 0.55, t * 0.22);
  },
  'pile-de-planches'(g, x, y, t, k) {
    for (let i = 0; i < 4; i += 1) boite(g, { x: x + (i % 2) * 3, y: y - i * t * 0.1, l: t * 1.2, p: t * 0.3, h: t * 0.1, c: i % 2 ? k.bois : clair(k.bois, 0.1), ombre: i === 0 });
  },
};
