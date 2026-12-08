// Le mobilier de la mine (V3-JB6) : étais de bois contre la roche, rails et wagonnet de minerai, tas de minerai qui
// brille, pioches. Forme : (g, x, y, t, k), comme dans communs.js.

import { boite, clair, hasard, lueur, ombrePortee, planche, sombre } from './peinture.js';

function minerai(g, x, y, l, k, n, seed) {
  for (let i = 0; i < n; i += 1) {
    const px = x + (hasard(seed + i) - 0.5) * l;
    const py = y - hasard(seed + i * 2) * l * 0.3;
    const r = l * (0.07 + hasard(seed + i * 3) * 0.06);
    g.fillStyle(sombre(k.pierre, 0.2)).fillEllipse(px, py, r * 2, r * 1.5);
    if (i % 3 === 0) {
      g.fillStyle(k.cristal).fillEllipse(px - r * 0.2, py - r * 0.2, r, r * 0.7);
      g.fillStyle(0xffffff, 0.7).fillCircle(px - r * 0.35, py - r * 0.35, Math.max(1, r * 0.2));
    }
  }
}

export const FORMES = {
  // Au mur : un cadre d'étai (deux poteaux et une poutre) contre la roche.
  etai(g, x, y, t, k) {
    planche(g, x - t * 0.6, y - t * 0.9, t * 0.16, t * 1.8, k.bois, 1);
    planche(g, x + t * 0.44, y - t * 0.9, t * 0.16, t * 1.8, k.bois, 2);
    planche(g, x - t * 0.7, y - t * 0.95, t * 1.4, t * 0.18, clair(k.bois, 0.05), 3);
  },
  // À plat : deux rails et leurs traverses, du fond de la pièce vers la sortie.
  rails(g, x, y, t, k) {
    for (let i = 0; i < 8; i += 1) planche(g, x - t * 0.35, y - t * 1.6 + i * t * 0.4, t * 0.7, t * 0.1, sombre(k.bois, 0.15), i);
    g.lineStyle(3, k.metal).lineBetween(x - t * 0.22, y - t * 1.7, x - t * 0.22, y + t * 1.4).lineBetween(x + t * 0.22, y - t * 1.7, x + t * 0.22, y + t * 1.4);
    g.lineStyle(1, clair(k.metal, 0.4)).lineBetween(x - t * 0.23, y - t * 1.7, x - t * 0.23, y + t * 1.4).lineBetween(x + t * 0.21, y - t * 1.7, x + t * 0.21, y + t * 1.4);
  },
  wagonnet(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.9, t * 0.25);
    for (const dx of [-0.25, 0.25]) g.fillStyle(0x2a2420).fillCircle(x + dx * t, y - t * 0.08, t * 0.1);
    boite(g, { x, y: y - t * 0.1, l: t * 0.8, p: t * 0.3, h: t * 0.4, c: sombre(k.metal, 0.25), ombre: false });
    minerai(g, x, y - t * 0.55, t * 0.7, k, 9, 5);
  },
  minerai(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.9, t * 0.25);
    minerai(g, x, y, t * 0.9, k, 14, 11);
    lueur(g, x, y - t * 0.15, t * 0.3, k.cristal, 0.4);
  },
};
