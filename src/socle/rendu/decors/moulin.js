// Le mobilier du moulin (V3-JB6) : meule de pierre et sa trémie, sacs de farine, grande roue dentée au mur, gerbes de
// blé, balance. Forme : (g, x, y, t, k), comme dans communs.js.

import { boite, clair, cylindre, hasard, ombrePortee, planche, reflet, sac, sombre } from './peinture.js';

function gerbe(g, x, y, t) {
  g.lineStyle(1.5, 0xb08a30, 0.9);
  for (let i = 0; i < 9; i += 1) g.lineBetween(x, y - t * 0.1, x + (i - 4) * t * 0.05, y - t * 0.7 - hasard(i) * t * 0.08);
  g.fillStyle(0xe8c860);
  for (let i = 0; i < 9; i += 1) g.fillEllipse(x + (i - 4) * t * 0.05, y - t * 0.72 - hasard(i) * t * 0.08, t * 0.07, t * 0.16);
  g.fillStyle(0x8a5a2e).fillRect(x - t * 0.09, y - t * 0.38, t * 0.18, t * 0.05);
}

export const FORMES = {
  meule(g, x, y, t, k) {
    cylindre(g, { x, y, r: t * 0.55, h: t * 0.22, c: k.bois });
    cylindre(g, { x, y: y - t * 0.22, r: t * 0.48, h: t * 0.2, c: k.pierre, ombre: false });
    const cy = y - t * 0.42;
    g.lineStyle(1, sombre(k.pierre, 0.35), 0.7);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.lineBetween(x + Math.cos(a) * t * 0.1, cy + Math.sin(a) * t * 0.05, x + Math.cos(a) * t * 0.44, cy + Math.sin(a) * t * 0.24);
    }
    g.fillStyle(sombre(k.pierre, 0.5)).fillEllipse(x, cy, t * 0.14, t * 0.07);
    g.fillStyle(k.poussiere, 0.7).fillEllipse(x + t * 0.25, y + 2, t * 0.5, t * 0.14);
    // La trémie au-dessus : un entonnoir de bois sur son axe.
    g.lineStyle(4, sombre(k.bois, 0.3)).lineBetween(x, cy, x, cy - t * 0.35);
    g.fillStyle(k.bois).fillPoints([{ x: x - t * 0.3, y: cy - t * 0.7 }, { x: x + t * 0.3, y: cy - t * 0.7 }, { x: x + t * 0.08, y: cy - t * 0.35 }, { x: x - t * 0.08, y: cy - t * 0.35 }], true);
    g.fillStyle(0xe8c860).fillEllipse(x, cy - t * 0.7, t * 0.56, t * 0.12);
    g.lineStyle(1.5, sombre(k.bois, 0.6)).strokePoints([{ x: x - t * 0.3, y: cy - t * 0.7 }, { x: x + t * 0.3, y: cy - t * 0.7 }, { x: x + t * 0.08, y: cy - t * 0.35 }, { x: x - t * 0.08, y: cy - t * 0.35 }], true);
  },
  'sacs-farine'(g, x, y, t, k) {
    sac(g, x - t * 0.3, y, t * 0.68, k.toile, k.corde);
    sac(g, x + t * 0.3, y + 1, t * 0.64, clair(k.toile, 0.1), k.corde);
    sac(g, x, y - t * 0.38, t * 0.62, clair(k.toile, 0.2), k.corde);
    g.fillStyle(k.poussiere, 0.6).fillEllipse(x, y + 3, t * 0.9, t * 0.12);
  },
  engrenage(g, x, y, t, k) {
    const r = t * 0.42;
    g.fillStyle(sombre(k.bois, 0.25));
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      g.fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, t * 0.07);
    }
    g.lineStyle(t * 0.09, k.bois).strokeCircle(x, y, r * 0.85);
    g.lineStyle(t * 0.06, k.bois);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI;
      g.lineBetween(x - Math.cos(a) * r * 0.8, y - Math.sin(a) * r * 0.8, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    }
    g.fillStyle(sombre(k.metal, 0.3)).fillCircle(x, y, t * 0.08);
    reflet(g, x - r * 0.6, y - r * 0.5, x - r * 0.2, y - r * 0.8, 2, 0.5);
  },
  gerbes(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.9, t * 0.22);
    gerbe(g, x - t * 0.22, y, t);
    gerbe(g, x + t * 0.2, y + 2, t * 0.95);
  },
  balance(g, x, y, t, k) {
    boite(g, { x, y, l: t * 0.5, p: t * 0.2, h: t * 0.12, c: k.bois });
    g.lineStyle(3, k.metal).lineBetween(x, y - t * 0.12, x, y - t * 0.75).lineBetween(x - t * 0.35, y - t * 0.72, x + t * 0.35, y - t * 0.72);
    for (const dx of [-0.35, 0.35]) {
      g.lineStyle(1, k.metal).lineBetween(x + dx * t, y - t * 0.72, x + dx * t - t * 0.1, y - t * 0.45).lineBetween(x + dx * t, y - t * 0.72, x + dx * t + t * 0.1, y - t * 0.45);
      g.fillStyle(clair(k.metal, 0.2)).fillEllipse(x + dx * t, y - t * 0.45, t * 0.26, t * 0.08);
    }
  },
  // Au mur : une planche à crochets où pendent des sacs vides et une pelle à grain.
  crochets(g, x, y, t, k) {
    planche(g, x - t * 0.5, y - t * 0.32, t, t * 0.1, k.bois, 2);
    g.fillStyle(k.toile).fillEllipse(x - t * 0.25, y, t * 0.26, t * 0.5);
    g.fillStyle(clair(k.toile, 0.1)).fillEllipse(x + t * 0.05, y - t * 0.02, t * 0.24, t * 0.46);
    g.lineStyle(3, sombre(k.bois, 0.15)).lineBetween(x + t * 0.32, y - t * 0.25, x + t * 0.32, y + t * 0.2);
    g.fillStyle(k.bois).fillEllipse(x + t * 0.32, y + t * 0.28, t * 0.18, t * 0.2);
  },
};
