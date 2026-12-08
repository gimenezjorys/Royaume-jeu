// Le mobilier de la boulangerie (V3-JB6) : four de brique et sa braise, présentoir de pains, pétrin et sa pâte, pelle à
// enfourner, panier de baguettes, sacs de farine. Forme : (g, x, y, t, k), comme dans communs.js.

import { boite, clair, enNombre, hasard, lueur, ombrePortee, planche, reflet, sombre } from './peinture.js';
import { etagere, table } from './communs.js';

function pain(g, x, y, r, c, n = 0) {
  g.fillStyle(sombre(c, 0.2)).fillEllipse(x + 1, y + 1, r * 2.4, r * 1.4);
  g.fillStyle(enNombre(c)).fillEllipse(x, y, r * 2.3, r * 1.3);
  g.fillStyle(clair(c, 0.35), 0.8).fillEllipse(x - r * 0.4, y - r * 0.3, r, r * 0.4);
  g.lineStyle(1, sombre(c, 0.4), 0.8);
  for (let i = -1; i <= 1; i += 1) g.lineBetween(x + i * r * 0.6 - r * 0.15, y - r * 0.35, x + i * r * 0.6 + r * 0.15, y + r * 0.25 + hasard(n) * 0.5);
}

export const FORMES = {
  // Le four : un dôme de brique sur son socle, la gueule rougeoyante, la cheminée qui monte dans le mur.
  four(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 1.2, t * 0.3);
    boite(g, { x, y, l: t * 1.1, p: t * 0.3, h: t * 0.3, c: sombre(k.brique, 0.1) });
    const base = y - t * 0.3;
    g.fillStyle(sombre(k.brique, 0.25)).fillRect(x - t * 0.12, base - t * 1.6, t * 0.24, t * 0.8);
    g.fillStyle(k.brique).beginPath().arc(x, base, t * 0.5, Math.PI, 0, false).closePath().fillPath();
    g.lineStyle(1, sombre(k.brique, 0.45), 0.6);
    for (let r = 1; r <= 3; r += 1) g.beginPath().arc(x, base, t * 0.5 * (r / 4), Math.PI, 0, false).strokePath();
    for (let i = 1; i < 6; i += 1) {
      const a = Math.PI + (i / 6) * Math.PI;
      g.lineBetween(x + Math.cos(a) * t * 0.25, base + Math.sin(a) * t * 0.25, x + Math.cos(a) * t * 0.5, base + Math.sin(a) * t * 0.5);
    }
    g.fillStyle(clair(k.brique, 0.25), 0.5).beginPath().arc(x - t * 0.1, base - t * 0.05, t * 0.38, Math.PI * 1.1, Math.PI * 1.45, false).lineTo(x - t * 0.1, base - t * 0.05).closePath().fillPath();
    g.fillStyle(0x2e1a10).beginPath().arc(x, base, t * 0.2, Math.PI, 0, false).closePath().fillPath();
    lueur(g, x, base - t * 0.06, t * 0.22, k.feu, 1.2);
    g.fillStyle(0xffd166).fillEllipse(x, base - t * 0.03, t * 0.22, t * 0.07);
    g.lineStyle(2, sombre(k.brique, 0.6)).beginPath().arc(x, base, t * 0.5, Math.PI, 0, false).strokePath();
  },
  presentoir(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 1.1, t * 0.3);
    g.fillStyle(sombre(k.bois, 0.3)).fillRect(x - t * 0.5, y - t * 0.95, t * 0.06, t * 0.95).fillRect(x + t * 0.44, y - t * 0.95, t * 0.06, t * 0.95);
    for (const [i, h] of [[0, 0.15], [1, 0.48], [2, 0.8]].entries()) {
      planche(g, x - t * 0.5, y - t * h[1], t, t * 0.06, k.bois, i);
      for (let j = 0; j < 3; j += 1) pain(g, x - t * 0.3 + j * t * 0.3, y - t * h[1] - t * 0.06, t * 0.1, j % 2 ? k.pain : clair(k.pain, 0.1), i * 3 + j);
    }
  },
  petrin(g, x, y, t, k) {
    const haut = table(g, x, y, t * 1.2, t * 0.42, t * 0.38, k.bois);
    g.fillStyle(k.poussiere, 0.9).fillEllipse(x, haut + t * 0.08, t * 0.9, t * 0.2);
    g.fillStyle(sombre(0xf2e2c4, 0.1)).fillEllipse(x - t * 0.1, haut + t * 0.06, t * 0.42, t * 0.2);
    g.fillStyle(0xf2e2c4).fillEllipse(x - t * 0.12, haut + t * 0.03, t * 0.38, t * 0.16);
    reflet(g, x - t * 0.25, haut, x - t * 0.05, haut - t * 0.03, 2, 0.6);
    g.lineStyle(5, clair(k.bois, 0.25)).lineBetween(x + t * 0.15, haut + t * 0.1, x + t * 0.48, haut);
  },
  pelle(g, x, y, t, k) {
    g.lineStyle(4, sombre(k.bois, 0.1)).lineBetween(x, y - t * 0.6, x, y + t * 0.3);
    g.fillStyle(clair(k.bois, 0.1)).fillRoundedRect(x - t * 0.16, y + t * 0.25, t * 0.32, t * 0.4, 6);
    g.lineStyle(1, sombre(k.bois, 0.5)).strokeRoundedRect(x - t * 0.16, y + t * 0.25, t * 0.32, t * 0.4, 6);
  },
  baguettes(g, x, y, t, k) {
    g.lineStyle(6, k.pain);
    for (let i = 0; i < 5; i += 1) g.lineBetween(x - t * 0.2 + i * t * 0.1, y - t * 0.3, x - t * 0.3 + i * t * 0.12, y - t * 0.85);
    ombrePortee(g, x, y, t * 0.7, t * 0.22);
    g.fillStyle(sombre(0xc9a060, 0.1)).fillEllipse(x, y - t * 0.15, t * 0.6, t * 0.35);
    g.fillStyle(0xc9a060).fillRect(x - t * 0.3, y - t * 0.38, t * 0.6, t * 0.24);
    g.lineStyle(1, sombre(0xc9a060, 0.4), 0.8);
    for (let i = 0; i < 4; i += 1) g.lineBetween(x - t * 0.3, y - t * 0.36 + i * t * 0.06, x + t * 0.3, y - t * 0.36 + i * t * 0.06);
  },
  // Au mur : une étagère de miches.
  'etagere-pains'(g, x, y, t, k) {
    etagere(g, x, y, t, k, [k.pain, clair(k.pain, 0.12), k.pain], (gg, px, py, r, c, n) => pain(gg, px, py - r * 0.6, r * 1.3, c, n));
  },
  'pains-en-tas'(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.8, t * 0.25);
    [[-0.2, 0], [0.18, 0], [0, -0.16]].forEach(([dx, dy], i) => pain(g, x + dx * t, y - t * 0.12 + dy * t, t * 0.15, i % 2 ? k.pain : clair(k.pain, 0.1), i));
  },
};
