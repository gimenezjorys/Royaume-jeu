// Le mobilier du forgeron (V3-JB6) : foyer et ses braises sous la hotte, enclume sur son billot, bac de trempe,
// râtelier de pinces et marteaux, soufflet, armes au mur, tas de charbon. Forme : (g, x, y, t, k), comme dans communs.js.

import { boite, clair, cylindre, hasard, lueur, ombrePortee, planche, reflet, sombre } from './peinture.js';

function braises(g, x, y, l, k, n) {
  for (let i = 0; i < n; i += 1) {
    const px = x + (hasard(i * 3) - 0.5) * l;
    const py = y + (hasard(i * 3 + 1) - 0.5) * l * 0.25;
    g.fillStyle(i % 3 ? 0x2a1d18 : sombre(k.feu, 0.1)).fillEllipse(px, py, l * 0.14, l * 0.08);
  }
}

function epee(g, x, y, t, angle, k) {
  const dx = Math.cos(angle) * t * 0.45;
  const dy = Math.sin(angle) * t * 0.45;
  g.lineStyle(4, clair(k.metal, 0.2)).lineBetween(x - dx, y - dy, x + dx * 0.6, y + dy * 0.6);
  g.lineStyle(3, 0x8a5a2e).lineBetween(x + dx * 0.6, y + dy * 0.6, x + dx, y + dy);
  g.lineStyle(3, 0xc9a040).lineBetween(x + dx * 0.6 - dy * 0.25, y + dy * 0.6 + dx * 0.25, x + dx * 0.6 + dy * 0.25, y + dy * 0.6 - dx * 0.25);
}

export const FORMES = {
  // Le foyer : un socle de pierre, le lit de braises qui rougeoie, la hotte de pierre qui monte dans le mur.
  foyer(g, x, y, t, k) {
    const haut = y - t * 0.35;
    g.fillStyle(sombre(k.pierre, 0.2)).fillPoints([{ x: x - t * 0.55, y: haut - t * 0.45 }, { x: x + t * 0.55, y: haut - t * 0.45 }, { x: x + t * 0.25, y: haut - t * 1.3 }, { x: x - t * 0.25, y: haut - t * 1.3 }], true);
    g.fillStyle(sombre(k.pierre, 0.35), 0.8).fillRect(x - t * 0.55, haut - t * 0.5, t * 1.1, t * 0.08);
    lueur(g, x, haut - t * 0.1, t * 0.7, k.feu, 1.3);
    boite(g, { x, y, l: t * 1.1, p: t * 0.4, h: t * 0.35, c: k.pierre });
    g.fillStyle(0x3a2018).fillRect(x - t * 0.45, haut - t * 0.36, t * 0.9, t * 0.32);
    braises(g, x, haut - t * 0.2, t * 0.85, k, 14);
    g.fillStyle(k.feu, 0.9).fillEllipse(x, haut - t * 0.2, t * 0.5, t * 0.14);
    g.fillStyle(0xffd166).fillEllipse(x - t * 0.05, haut - t * 0.21, t * 0.25, t * 0.06);
    lueur(g, x, haut - t * 0.25, t * 0.3, 0xffd166, 0.8);
  },
  enclume(g, x, y, t, k) {
    cylindre(g, { x, y, r: t * 0.24, h: t * 0.28, c: sombre(k.bois, 0.2), haut: k.bois });
    const top = y - t * 0.36;
    g.fillStyle(sombre(k.metal, 0.45)).fillRect(x - t * 0.1, top, t * 0.2, t * 0.1);
    g.fillStyle(sombre(k.metal, 0.35)).fillPoints([{ x: x - t * 0.3, y: top - t * 0.14 }, { x: x + t * 0.25, y: top - t * 0.14 }, { x: x + t * 0.42, y: top - t * 0.1 }, { x: x + t * 0.25, y: top }, { x: x - t * 0.25, y: top }], true);
    g.fillStyle(clair(k.metal, 0.1)).fillRect(x - t * 0.3, top - t * 0.18, t * 0.55, t * 0.05);
    reflet(g, x - t * 0.28, top - t * 0.17, x + t * 0.15, top - t * 0.17, 2, 0.9);
    g.lineStyle(3, sombre(k.bois, 0.1)).lineBetween(x - t * 0.1, top - t * 0.2, x + t * 0.2, top - t * 0.4);
    g.fillStyle(sombre(k.metal, 0.2)).fillRect(x + t * 0.14, top - t * 0.48, t * 0.14, t * 0.1);
  },
  trempe(g, x, y, t, k) {
    cylindre(g, { x, y, r: t * 0.3, h: t * 0.4, c: k.bois, haut: 0x3d6a8a });
    g.lineStyle(3, k.metal).lineBetween(x - t * 0.3, y - t * 0.12, x + t * 0.3, y - t * 0.12);
    reflet(g, x - t * 0.15, y - t * 0.42, x + t * 0.05, y - t * 0.44, 2, 0.7);
  },
  ratelier(g, x, y, t, k) {
    planche(g, x - t * 0.55, y - t * 0.35, t * 1.1, t * 0.1, sombre(k.bois, 0.1), 1);
    for (let i = 0; i < 4; i += 1) {
      const px = x - t * 0.4 + i * t * 0.27;
      g.lineStyle(3, sombre(k.metal, 0.2)).lineBetween(px, y - t * 0.25, px + (i % 2 ? 4 : -4), y + t * 0.3);
      if (i % 2) g.fillStyle(k.metal).fillRect(px - t * 0.08, y + t * 0.25, t * 0.2, t * 0.1);
      else g.lineStyle(2, k.metal).lineBetween(px - 4, y + t * 0.3, px - 8, y + t * 0.4);
    }
  },
  soufflet(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.9, t * 0.25);
    g.fillStyle(0x6a3e24).fillPoints([{ x: x - t * 0.4, y: y - t * 0.2 }, { x: x + t * 0.2, y: y - t * 0.38 }, { x: x + t * 0.2, y: y - t * 0.05 }], true);
    g.lineStyle(1, 0x3a2018, 0.8);
    for (let i = 1; i < 4; i += 1) g.lineBetween(x - t * 0.4 + i * t * 0.15, y - t * 0.24 - i * 0.03 * t, x - t * 0.4 + i * t * 0.15, y - t * 0.13);
    boite(g, { x: x + t * 0.25, y: y - t * 0.03, l: t * 0.14, p: t * 0.1, h: t * 0.3, c: k.bois, ombre: false });
    g.lineStyle(4, sombre(k.metal, 0.2)).lineBetween(x - t * 0.4, y - t * 0.2, x - t * 0.6, y - t * 0.22);
  },
  armes(g, x, y, t, k) {
    epee(g, x, y, t, -0.85, k);
    epee(g, x, y, t, -2.3, k);
    g.fillStyle(0x7a2a24).fillCircle(x, y, t * 0.2);
    g.lineStyle(3, 0xc9a040).strokeCircle(x, y, t * 0.2);
    g.fillStyle(0xc9a040).fillCircle(x, y, t * 0.05);
  },
  charbon(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.9, t * 0.25);
    g.fillStyle(0x2a1d18).fillEllipse(x, y - t * 0.12, t * 0.85, t * 0.32);
    braises(g, x, y - t * 0.15, t * 0.7, k, 12);
    g.fillStyle(k.feu, 0.6).fillCircle(x + t * 0.15, y - t * 0.18, t * 0.03);
  },
  // Les fers finis, alignés sur un établi (le métier monte en gamme).
  ferronnerie(g, x, y, t, k) {
    boite(g, { x, y, l: t * 1.1, p: t * 0.35, h: t * 0.35, c: k.bois });
    for (let i = 0; i < 4; i += 1) {
      const px = x - t * 0.38 + i * t * 0.25;
      g.lineStyle(3, clair(k.metal, 0.15)).strokeCircle(px, y - t * 0.52, t * 0.07);
      reflet(g, px - t * 0.05, y - t * 0.57, px, y - t * 0.59, 1, 0.8);
    }
  },
};
