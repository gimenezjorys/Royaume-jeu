// Le mobilier commun aux pièces dessinées (V3-JB6) : caisses, tonneaux, sacs, tables, étagères, lanternes, outils.
// Une forme : (g, x, y, t, k) ; (x, y) son pied au sol (ou son milieu pour ce qui pend au mur), t sa taille en px,
// k les couleurs de la famille. Les proportions sont du dessin, pas des chiffres de jeu.

import { boite, clair, cylindre, enNombre, hasard, lueur, ombrePortee, planche, reflet, sac, sombre } from './peinture.js';

// Une table : quatre pieds et un plateau ; renvoie la hauteur du plateau (où poser les objets).
export function table(g, x, y, l, p, h, c) {
  ombrePortee(g, x, y, l * 1.1, p);
  g.fillStyle(sombre(c, 0.35));
  for (const dx of [-l / 2 + 3, l / 2 - 7]) g.fillRect(x + dx, y - h, 4, h);
  boite(g, { x, y: y - h + p * 0.15, l, p, h: Math.max(4, l * 0.08), c, ombre: false });
  return y - h - p * 0.4;
}

// Un petit pot ou une fiole posée : corps rond, col, bouchon, reflet.
export function fiole(g, x, y, r, c, verre = false) {
  g.fillStyle(enNombre(c), verre ? 0.85 : 1).fillCircle(x, y - r, r);
  g.fillStyle(enNombre(c), verre ? 0.85 : 1).fillRect(x - r * 0.35, y - r * 2.6, r * 0.7, r * 1.2);
  g.fillStyle(0x8a5a2e).fillRect(x - r * 0.4, y - r * 2.9, r * 0.8, r * 0.4);
  g.fillStyle(0xffffff, 0.55).fillCircle(x - r * 0.35, y - r * 1.35, r * 0.28);
  g.lineStyle(1, sombre(c, 0.6), 0.8).strokeCircle(x, y - r, r);
}

// Une étagère au mur avec ce qu'on y range (liste de couleurs : des pots, des fioles, des pains…).
export function etagere(g, x, y, t, k, objets, dessiner) {
  for (const rang of [0, 1]) {
    const yy = y - rang * t * 0.45;
    objets.forEach((couleur, i) => dessiner(g, x - t * 0.5 + (i + 0.5) * (t / objets.length), yy - 2, t * 0.09, couleur, rang * 7 + i));
    planche(g, x - t * 0.55, yy, t * 1.1, t * 0.07, k.bois, rang);
    g.fillStyle(sombre(k.bois, 0.4)).fillTriangle(x - t * 0.45, yy + t * 0.07, x - t * 0.35, yy + t * 0.07, x - t * 0.45, yy + t * 0.17);
    g.fillTriangle(x + t * 0.45, yy + t * 0.07, x + t * 0.35, yy + t * 0.07, x + t * 0.45, yy + t * 0.17);
  }
}

export const FORMES = {
  caisse(g, x, y, t, k) {
    const l = t * 0.78;
    const h = t * 0.55;
    boite(g, { x, y, l, p: t * 0.32, h, c: k.bois });
    g.lineStyle(2, sombre(k.bois, 0.45), 0.8);
    g.lineBetween(x - l / 2, y - h, x + l / 2, y).lineBetween(x - l / 2, y - h * 0.5, x + l / 2, y - h * 0.5);
  },
  tonneau(g, x, y, t, k) {
    const r = t * 0.28;
    const h = t * 0.62;
    cylindre(g, { x, y, r, h, c: k.bois, haut: clair(k.bois, 0.1) });
    g.lineStyle(3, k.metal, 0.9).lineBetween(x - r, y - h * 0.22, x + r, y - h * 0.22).lineBetween(x - r, y - h * 0.78, x + r, y - h * 0.78);
    g.lineStyle(1, sombre(k.bois, 0.4), 0.7).lineBetween(x - r * 0.4, y - h - r * 0.2, x + r * 0.5, y - h + r * 0.2);
  },
  sacs(g, x, y, t, k) {
    sac(g, x - t * 0.28, y, t * 0.7, k.toile, k.corde);
    sac(g, x + t * 0.25, y + 2, t * 0.66, clair(k.toile, 0.08), k.corde);
    sac(g, x, y + t * 0.1, t * 0.72, sombre(k.toile, 0.05), k.corde);
  },
  plante(g, x, y, t, k) {
    cylindre(g, { x, y, r: t * 0.18, h: t * 0.28, c: 0xb5643a });
    for (let i = 0; i < 7; i += 1) {
      const a = -Math.PI / 2 + (i - 3) * 0.42;
      g.fillStyle(i % 2 ? 0x5e9150 : 0x7fb069).fillEllipse(x + Math.cos(a) * t * 0.22, y - t * 0.4 + Math.sin(a) * t * 0.22, t * 0.2, t * 0.32);
    }
  },
  foin(g, x, y, t, k) {
    ombrePortee(g, x, y, t, t * 0.35);
    g.fillStyle(sombre(0xe8c860, 0.15)).fillEllipse(x, y - t * 0.25, t * 1.05, t * 0.55);
    g.fillStyle(0xe8c860).fillEllipse(x - t * 0.03, y - t * 0.3, t * 0.95, t * 0.45);
    g.lineStyle(1, 0xb08a30, 0.7);
    for (let i = 0; i < 9; i += 1) g.lineBetween(x - t * 0.4 + i * t * 0.1, y - t * 0.45, x - t * 0.35 + i * t * 0.1 + hasard(i) * 4, y - t * 0.12);
  },
  pots(g, x, y, t, k) {
    ombrePortee(g, x, y, t * 0.9, t * 0.3);
    [[-0.25, 0.2, 0xb5643a], [0.08, 0.24, 0xc9824e], [0.33, 0.17, 0x9a5432]].forEach(([dx, r, c]) => cylindre(g, { x: x + dx * t, y, r: r * t, h: r * t * 1.6, c, ombre: false }));
  },
  outil(g, x, y, t, k) {
    g.lineStyle(4, sombre(k.bois, 0.2)).lineBetween(x - t * 0.3, y + t * 0.45, x + t * 0.25, y - t * 0.4);
    g.lineStyle(4, k.metal).lineBetween(x + t * 0.12, y - t * 0.48, x + t * 0.42, y - t * 0.28);
  },
  // Au mur : une lanterne pendue à sa potence, avec sa lueur.
  lanterne(g, x, y, t, k) {
    lueur(g, x, y, t * 0.5, k.lumiere, 1);
    g.lineStyle(3, sombre(k.metal, 0.3)).lineBetween(x - t * 0.25, y - t * 0.35, x + t * 0.05, y - t * 0.35).lineBetween(x, y - t * 0.35, x, y - t * 0.22);
    g.fillStyle(0xffd98a).fillRect(x - t * 0.1, y - t * 0.2, t * 0.2, t * 0.26);
    g.lineStyle(2, sombre(k.metal, 0.4)).strokeRect(x - t * 0.1, y - t * 0.2, t * 0.2, t * 0.26);
    g.fillStyle(sombre(k.metal, 0.3)).fillTriangle(x - t * 0.13, y - t * 0.2, x + t * 0.13, y - t * 0.2, x, y - t * 0.3);
  },
  // Au mur : une planche à outils (marteau, scie, tenaille).
  outils(g, x, y, t, k) {
    planche(g, x - t * 0.55, y - t * 0.3, t * 1.1, t * 0.6, sombre(k.bois, 0.1), 3);
    g.lineStyle(3, sombre(k.bois, 0.3)).lineBetween(x - t * 0.35, y + t * 0.2, x - t * 0.35, y - t * 0.15);
    g.fillStyle(k.metal).fillRect(x - t * 0.45, y - t * 0.22, t * 0.2, t * 0.1);
    g.fillStyle(k.metal).fillTriangle(x - t * 0.1, y - t * 0.15, x + t * 0.2, y - t * 0.15, x - t * 0.1, y + t * 0.12);
    g.lineStyle(3, k.metal).lineBetween(x + t * 0.3, y - t * 0.2, x + t * 0.4, y + t * 0.2).lineBetween(x + t * 0.42, y - t * 0.2, x + t * 0.32, y + t * 0.2);
    reflet(g, x - t * 0.44, y - t * 0.21, x - t * 0.27, y - t * 0.21, 1);
  },
};
