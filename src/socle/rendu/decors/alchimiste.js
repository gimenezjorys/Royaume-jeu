// Le mobilier de l'alchimiste (V3-JB6) : chaudron vert sur son feu, étagères de fioles colorées, alambic, bibliothèque,
// tapis rond, cristaux, bougies. Forme : (g, x, y, t, k), comme dans communs.js.

import { boite, clair, cylindre, enNombre, hasard, lueur, ombrePortee, reflet, sombre } from './peinture.js';
import { etagere, fiole, table } from './communs.js';

const POTIONS = [0x6ad16a, 0xd14a6a, 0x4a8ad1, 0xe8c860, 0x9a6ad1];

export const FORMES = {
  chaudron(g, x, y, t, k) {
    lueur(g, x, y - t * 0.05, t * 0.45, k.feu, 0.8);
    g.fillStyle(0x2a1d18).fillEllipse(x, y, t * 0.6, t * 0.16);
    g.fillStyle(k.feu).fillTriangle(x - t * 0.15, y, x + t * 0.15, y, x, y - t * 0.2);
    ombrePortee(g, x, y, t * 0.9, t * 0.25);
    g.fillStyle(0x2f2a30).fillEllipse(x, y - t * 0.35, t * 0.8, t * 0.6);
    g.fillStyle(clair(0x2f2a30, 0.3), 0.6).fillEllipse(x - t * 0.18, y - t * 0.42, t * 0.18, t * 0.25);
    g.fillStyle(0x1e1a20).fillEllipse(x, y - t * 0.6, t * 0.7, t * 0.2);
    g.fillStyle(k.potion).fillEllipse(x, y - t * 0.6, t * 0.6, t * 0.15);
    lueur(g, x, y - t * 0.65, t * 0.4, k.potion, 0.9);
    for (let i = 0; i < 4; i += 1) g.fillStyle(clair(k.potion, 0.5), 0.8).fillCircle(x - t * 0.2 + i * t * 0.13, y - t * (0.68 + hasard(i) * 0.25), t * 0.03 + hasard(i + 3) * 3);
  },
  'etagere-fioles'(g, x, y, t, k) {
    etagere(g, x, y, t, k, POTIONS, (gg, px, py, r, c) => fiole(gg, px, py, r, c, true));
  },
  alambic(g, x, y, t, k) {
    const haut = table(g, x, y, t * 1.2, t * 0.4, t * 0.38, k.bois);
    fiole(g, x - t * 0.3, haut + t * 0.05, t * 0.13, POTIONS[2], true);
    g.lineStyle(2, 0xcfe6ee, 0.9).lineBetween(x - t * 0.3, haut - t * 0.3, x + t * 0.15, haut - t * 0.35).lineBetween(x + t * 0.15, haut - t * 0.35, x + t * 0.25, haut - t * 0.1);
    fiole(g, x + t * 0.25, haut + t * 0.05, t * 0.1, POTIONS[0], true);
    lueur(g, x + t * 0.25, haut - t * 0.05, t * 0.15, POTIONS[0], 0.6);
    fiole(g, x + t * 0.45, haut + t * 0.03, t * 0.06, POTIONS[1], true);
  },
  livres(g, x, y, t, k) {
    boite(g, { x, y, l: t * 0.9, p: t * 0.22, h: t * 1.1, c: sombre(k.bois, 0.15) });
    for (let rang = 0; rang < 3; rang += 1) {
      const bas = y - t * 0.1 - rang * t * 0.33;
      for (let i = 0; i < 6; i += 1) {
        const h = t * (0.2 + hasard(rang * 6 + i) * 0.08);
        g.fillStyle(POTIONS[(rang + i) % POTIONS.length]).fillRect(x - t * 0.38 + i * t * 0.125, bas - h, t * 0.1, h);
        g.fillStyle(0xffffff, 0.25).fillRect(x - t * 0.38 + i * t * 0.125, bas - h + 3, t * 0.1, 2);
      }
      g.fillStyle(sombre(k.bois, 0.4)).fillRect(x - t * 0.42, bas, t * 0.84, t * 0.04);
    }
  },
  // À plat sur le sol (sous tout le reste) : un tapis rond à motifs.
  tapis(g, x, y, t, k) {
    g.fillStyle(sombre(k.tapis, 0.25)).fillEllipse(x, y, t * 2.1, t * 1.25);
    g.fillStyle(k.tapis).fillEllipse(x, y, t * 1.95, t * 1.12);
    g.lineStyle(2, 0xe8c860, 0.8).strokeEllipse(x, y, t * 1.6, t * 0.9).strokeEllipse(x, y, t * 0.7, t * 0.38);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.fillStyle(0xe8c860, 0.8).fillCircle(x + Math.cos(a) * t * 0.58, y + Math.sin(a) * t * 0.32, 2.5);
    }
  },
  cristaux(g, x, y, t, k) {
    lueur(g, x, y - t * 0.3, t * 0.5, k.cristal, 0.7);
    ombrePortee(g, x, y, t * 0.6, t * 0.2);
    [[-0.15, 0.55, -0.2], [0.05, 0.8, 0.05], [0.2, 0.45, 0.25]].forEach(([dx, h, pente]) => {
      const bx = x + dx * t;
      g.fillStyle(enNombre(k.cristal)).fillPoints([{ x: bx - t * 0.08, y }, { x: bx + t * 0.08, y }, { x: bx + t * 0.06 + pente * t * 0.3, y: y - h * t * 0.8 }, { x: bx + pente * t * 0.35, y: y - h * t }, { x: bx - t * 0.06 + pente * t * 0.3, y: y - h * t * 0.8 }], true);
      reflet(g, bx - t * 0.04, y - t * 0.05, bx - t * 0.02 + pente * t * 0.3, y - h * t * 0.8, 2, 0.7);
    });
  },
  bougies(g, x, y, t, k) {
    lueur(g, x, y - t * 0.4, t * 0.45, 0xffd166, 0.8);
    [[-0.15, 0.35], [0.05, 0.5], [0.2, 0.28]].forEach(([dx, h]) => {
      cylindre(g, { x: x + dx * t, y, r: t * 0.05, h: h * t, c: 0xf2e6c8, ombre: false });
      g.fillStyle(0xffd166).fillEllipse(x + dx * t, y - h * t - t * 0.06, t * 0.05, t * 0.1);
    });
  },
};
