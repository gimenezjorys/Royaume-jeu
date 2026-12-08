// Le mobilier de la carrière (V3-JB6) : blocs taillés empilés, pioches croisées au mur, brouette de pierres, établi du
// tailleur, gravats, colonne sculptée. Forme : (g, x, y, t, k), comme dans communs.js.

import { boite, clair, cylindre, hasard, ombrePortee, reflet, sombre } from './peinture.js';
import { table } from './communs.js';

function cailloux(g, x, y, l, k, n, seed) {
  for (let i = 0; i < n; i += 1) {
    const r = l * (0.08 + hasard(seed + i) * 0.08);
    const px = x + (hasard(seed + i * 3) - 0.5) * l;
    const py = y - hasard(seed + i * 5) * l * 0.25;
    g.fillStyle(sombre(k.pierre, 0.25)).fillEllipse(px + 1, py + 1, r * 2, r * 1.4);
    g.fillStyle(i % 3 ? k.pierre : clair(k.pierre, 0.2)).fillEllipse(px, py, r * 1.9, r * 1.3);
  }
}

function pioche(g, x, y, t, angle, k) {
  const dx = Math.cos(angle) * t * 0.45;
  const dy = Math.sin(angle) * t * 0.45;
  g.lineStyle(4, sombre(k.bois, 0.15)).lineBetween(x - dx, y - dy, x + dx, y + dy);
  const hx = x + dx;
  const hy = y + dy;
  g.lineStyle(4, k.metal).lineBetween(hx - dy * 0.5, hy + dx * 0.5, hx + dy * 0.5, hy - dx * 0.5);
  reflet(g, hx - dy * 0.4, hy + dx * 0.4, hx, hy, 1);
}

export const FORMES = {
  blocs(g, x, y, t, k) {
    boite(g, { x: x - t * 0.22, y, l: t * 0.55, p: t * 0.25, h: t * 0.4, c: k.pierre });
    boite(g, { x: x + t * 0.3, y: y + 2, l: t * 0.5, p: t * 0.25, h: t * 0.35, c: sombre(k.pierre, 0.08) });
    boite(g, { x: x + t * 0.02, y: y - t * 0.4, l: t * 0.5, p: t * 0.22, h: t * 0.32, c: clair(k.pierre, 0.08), ombre: false });
  },
  pioches(g, x, y, t, k) {
    pioche(g, x, y, t, -0.8, k);
    pioche(g, x, y, t, -2.35, k);
  },
  brouette(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 1.1, t * 0.3);
    g.lineStyle(3, sombre(k.bois, 0.3)).lineBetween(x - t * 0.2, y - t * 0.3, x - t * 0.6, y - t * 0.05);
    g.fillStyle(sombre(k.bois, 0.1)).fillPoints([{ x: x - t * 0.35, y: y - t * 0.5 }, { x: x + t * 0.4, y: y - t * 0.5 }, { x: x + t * 0.3, y: y - t * 0.2 }, { x: x - t * 0.25, y: y - t * 0.2 }], true);
    cailloux(g, x, y - t * 0.48, t * 0.7, k, 7, 3);
    g.fillStyle(sombre(k.metal, 0.3)).fillCircle(x + t * 0.38, y - t * 0.12, t * 0.12);
    g.fillStyle(k.metal).fillCircle(x + t * 0.38, y - t * 0.12, t * 0.05);
  },
  etabli(g, x, y, t, k) {
    const haut = table(g, x, y, t * 1.2, t * 0.4, t * 0.4, k.bois);
    boite(g, { x: x - t * 0.15, y: haut + t * 0.05, l: t * 0.45, p: t * 0.2, h: t * 0.3, c: clair(k.pierre, 0.1), ombre: false });
    g.lineStyle(1, sombre(k.pierre, 0.4), 0.7).lineBetween(x - t * 0.3, haut - t * 0.15, x - t * 0.1, haut - t * 0.05);
    g.lineStyle(3, k.metal).lineBetween(x + t * 0.25, haut, x + t * 0.4, haut - t * 0.15);
    g.fillStyle(sombre(k.bois, 0.2)).fillRect(x + t * 0.3, haut - t * 0.06, t * 0.18, t * 0.08);
  },
  gravats(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.9, t * 0.25);
    cailloux(g, x, y, t * 0.9, k, 12, 17);
  },
  colonne(g, x, y, t, k) {
    boite(g, { x, y, l: t * 0.6, p: t * 0.22, h: t * 0.12, c: k.pierre });
    cylindre(g, { x, y: y - t * 0.12, r: t * 0.2, h: t * 0.8, c: clair(k.pierre, 0.12), ombre: false });
    g.lineStyle(1, sombre(k.pierre, 0.3), 0.6);
    for (const dx of [-0.1, 0, 0.1]) g.lineBetween(x + dx * t, y - t * 0.15, x + dx * t, y - t * 0.88);
    boite(g, { x, y: y - t * 0.9, l: t * 0.55, p: t * 0.2, h: t * 0.1, c: k.pierre, ombre: false });
  },
};
