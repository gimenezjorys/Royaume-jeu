// Les matières des pièces dessinées (V3-JB6) : sols et murs à la matière du métier, fenêtre et rai de lumière chaude
// venant du haut à gauche, ombre de la plinthe, poussière du métier, pénombre brune vers les bords de l'écran.
// Une zone est { x, y, l, h } en px du monde ; t : les couleurs de la famille (en nombres) ; c : la taille d'une case.

import { clair, hasard, planche, reflet, sombre } from './peinture.js';

// Une variante de la couleur, un peu plus claire ou plus sombre selon n (les planches et les pierres ne sont pas pareilles).
function variante(couleur, n, ecart = 0.12) {
  const v = hasard(n) * 2 - 1;
  return v > 0 ? clair(couleur, v * ecart) : sombre(couleur, -v * ecart);
}

// Des rangées de pièces décalées (planches, briques, pierres taillées) : hauteur de rangée, longueur des pièces.
function rangees(g, z, { rang, long, base, joint, ecart, seed, relief = true }) {
  let n = seed;
  for (let y = z.y, r = 0; y < z.y + z.h; y += rang, r += 1) {
    const decale = (r % 2) * long * 0.5 + hasard(seed + r) * long * 0.3;
    for (let x = z.x - decale; x < z.x + z.l; x += long, n += 1) {
      const l = long * (0.7 + hasard(n) * 0.3);
      g.fillStyle(variante(base, n, ecart)).fillRect(x, y, long, rang);
      if (relief) g.fillStyle(clair(base, 0.2), 0.35).fillRect(x + 1, y + 1, l - 2, Math.max(1, rang * 0.15));
      g.lineStyle(1.5, joint, 0.55).lineBetween(x, y, x, y + rang);
    }
    g.lineStyle(1.5, joint, 0.6).lineBetween(z.x, y, z.x + z.l, y);
  }
}

// Le fil du bois sur des planches posées en rangées.
function filDuBois(g, z, rang, couleur, seed) {
  g.lineStyle(1, sombre(couleur, 0.3), 0.25);
  for (let y = z.y, r = 0; y < z.y + z.h; y += rang, r += 1) {
    for (let k = 1; k < 3; k += 1) {
      const yy = y + (rang * k) / 3 + hasard(seed + r * 7 + k) * 2;
      g.lineBetween(z.x, yy, z.x + z.l, yy);
    }
  }
}

// Le sol de la pièce et de l'atelier autour.
export function dessinerSol(g, z, matiere, t, c) {
  if (matiere === 'planches') {
    rangees(g, z, { rang: c * 0.33, long: c * 1.6, base: t.sol, joint: t.solJoint, ecart: 0.1, seed: 11 });
    filDuBois(g, z, c * 0.33, t.sol, 3);
  } else if (matiere === 'dalles') {
    rangees(g, z, { rang: c * 0.66, long: c * 0.8, base: t.sol, joint: t.solJoint, ecart: 0.1, seed: 23 });
  } else if (matiere === 'tomettes') {
    rangees(g, z, { rang: c * 0.33, long: c * 0.33, base: t.sol, joint: t.solJoint, ecart: 0.14, seed: 31, relief: false });
  } else if (matiere === 'roche') {
    rangees(g, z, { rang: c * 0.75, long: c * 1.1, base: t.sol, joint: t.solJoint, ecart: 0.16, seed: 41 });
    g.lineStyle(1, t.solJoint, 0.4);
    for (let i = 0; i < (z.l * z.h) / (c * c); i += 1) {
      const x = z.x + hasard(i * 3) * z.l;
      const y = z.y + hasard(i * 3 + 1) * z.h;
      g.lineBetween(x, y, x + c * 0.25, y + c * (hasard(i) - 0.5) * 0.3);
    }
  } else {
    g.fillStyle(t.sol).fillRect(z.x, z.y, z.l, z.h);
    for (let i = 0; i < (z.l * z.h) / (c * c) * 4; i += 1) {
      g.fillStyle(variante(t.sol, i, 0.25), 0.8).fillEllipse(z.x + hasard(i * 5) * z.l, z.y + hasard(i * 5 + 2) * z.h, 3 + hasard(i) * 7, 2 + hasard(i) * 4);
    }
  }
}

// La poussière du métier au sol : sciure, farine, suie, gravier ; plus dense près des postes de travail.
export function dessinerPoussiere(g, z, t, c) {
  if (!t.poussiere) return;
  const nombre = Math.round((z.l * z.h) / (c * c) * 2.5);
  for (let i = 0; i < nombre; i += 1) {
    const x = z.x + hasard(i * 7 + 1) * z.l;
    const y = z.y + hasard(i * 7 + 4) * z.h;
    const r = 1 + hasard(i * 7 + 5) * 2.5;
    g.fillStyle(t.poussiere, 0.25 + hasard(i) * 0.35).fillEllipse(x, y, r * 2, r * 1.3);
  }
  for (let i = 0; i < 6; i += 1) {
    g.fillStyle(t.poussiere, 0.12).fillEllipse(z.x + hasard(i * 13) * z.l, z.y + hasard(i * 13 + 6) * z.h, c * (1 + hasard(i)), c * 0.5);
  }
}

// Le mur du fond, à sa matière ; sa plinthe en bas.
export function dessinerMur(g, z, matiere, t, c) {
  if (matiere === 'planches') {
    for (let x = z.x, n = 0; x < z.x + z.l; x += c * 0.45, n += 1) planche(g, x, z.y, c * 0.45, z.h, variante(t.mur, n, 0.1), n);
  } else if (matiere === 'brique') {
    rangees(g, z, { rang: c * 0.2, long: c * 0.45, base: t.mur, joint: t.murJoint, ecart: 0.14, seed: 51 });
  } else if (matiere === 'pierre') {
    rangees(g, z, { rang: c * 0.42, long: c * 0.7, base: t.mur, joint: t.murJoint, ecart: 0.13, seed: 61 });
  } else if (matiere === 'roche') {
    g.fillStyle(t.mur).fillRect(z.x, z.y, z.l, z.h);
    for (let i = 0; i < (z.l * z.h) / (c * c) * 3; i += 1) {
      const x = z.x + hasard(i * 3 + 7) * z.l;
      const y = z.y + hasard(i * 3 + 8) * z.h;
      const r = c * (0.15 + hasard(i * 3 + 9) * 0.3);
      g.fillStyle(variante(t.mur, i, 0.22)).fillEllipse(x, y, r * 2.2, r * 1.5);
      g.fillStyle(clair(t.mur, 0.25), 0.4).fillEllipse(x - r * 0.3, y - r * 0.3, r, r * 0.5);
    }
  } else if (matiere === 'colombage') {
    g.fillStyle(t.mur).fillRect(z.x, z.y, z.l, z.h);
    for (let i = 0; i < (z.l * z.h) / (c * c) * 2; i += 1) g.fillStyle(variante(t.mur, i, 0.08), 0.6).fillEllipse(z.x + hasard(i * 9) * z.l, z.y + hasard(i * 9 + 1) * z.h, c * 0.5, c * 0.25);
    const pas = c * 1.75;
    for (let x = z.x - (z.x % pas), n = 0; x < z.x + z.l; x += pas, n += 1) {
      planche(g, x, z.y, c * 0.2, z.h, t.accent, n);
      g.lineStyle(c * 0.14, t.accent).lineBetween(x + c * 0.2, n % 2 ? z.y : z.y + z.h, x + pas, n % 2 ? z.y + z.h : z.y);
    }
    planche(g, z.x, z.y + z.h * 0.42, z.l, c * 0.16, t.accent, 5);
  } else {
    g.fillStyle(t.mur).fillRect(z.x, z.y, z.l, z.h);
    for (let x = z.x, n = 0; x < z.x + z.l; x += c * 0.8, n += 1) planche(g, x, z.y + z.h * 0.45, c * 0.8, z.h * 0.55, variante(t.accent, n, 0.08), n);
    g.fillStyle(sombre(t.mur, 0.2), 0.35);
    for (let x = z.x; x < z.x + z.l; x += c * 0.5) g.fillRect(x, z.y, c * 0.08, z.h * 0.45);
  }
  // La plinthe et la poutre du haut.
  planche(g, z.x, z.y + z.h - c * 0.16, z.l, c * 0.16, sombre(t.accent, 0.2), 9);
  planche(g, z.x, z.y, z.l, c * 0.18, t.accent, 7);
}

// L'ombre que le mur du fond jette au pied (bande brune qui s'éteint vers la pièce).
export function ombreDeLaPlinthe(g, x, y, l, c) {
  for (let i = 0; i < 5; i += 1) g.fillStyle(0x2e1a10, 0.07).fillRect(x, y, l, c * (0.1 + i * 0.12));
}

// Une fenêtre dans le mur du fond : embrasure, carreaux de ciel, croisillons, appui ; (x, y) son milieu.
export function dessinerFenetre(g, x, y, l, h, t) {
  g.fillStyle(sombre(t.mur, 0.45)).fillRect(x - l / 2 - 5, y - h / 2 - 5, l + 10, h + 10);
  g.fillStyle(0xbfe3f2).fillRect(x - l / 2, y - h / 2, l, h);
  g.fillStyle(0xfff1c4, 0.65).fillRect(x - l / 2, y, l, h / 2);
  g.fillStyle(0xffffff, 0.35).fillTriangle(x - l / 2, y - h / 2, x - l / 2 + l * 0.45, y - h / 2, x - l / 2, y + h * 0.2);
  g.lineStyle(3, t.accent).strokeRect(x - l / 2, y - h / 2, l, h);
  g.lineStyle(2, t.accent).lineBetween(x, y - h / 2, x, y + h / 2).lineBetween(x - l / 2, y, x + l / 2, y);
  planche(g, x - l / 2 - 7, y + h / 2 + 2, l + 14, 5, clair(t.accent, 0.1), 4);
  reflet(g, x - l / 2 + 3, y - h / 2 + 3, x - l / 2 + 3, y - 3, 1.5, 0.8);
}

// Le rai de lumière : de la fenêtre vers le sol, en biais vers la droite, et la tache chaude qu'il pose au sol.
export function dessinerRai(g, fenetre, sol, t) {
  const { x, y, l, h } = fenetre;
  const bas = y + h / 2;
  const portee = sol.y + sol.h * 0.55;
  const glisse = (portee - bas) * 0.55;
  for (let i = 0; i < 3; i += 1) {
    const e = l * (0.15 * i);
    g.fillStyle(t.lumiere, 0.07);
    g.fillPoints([
      { x: x - l / 2 + e, y: y - h / 2 }, { x: x + l / 2 - e, y: y - h / 2 },
      { x: x + l / 2 + glisse + l * 0.6 - e, y: portee }, { x: x - l / 2 + glisse + e, y: portee },
    ], true);
  }
  for (let i = 1; i <= 3; i += 1) g.fillStyle(t.lumiere, 0.08).fillEllipse(x + glisse + l * 0.3, portee - l * 0.3, l * (1 + i * 0.5), l * (0.4 + i * 0.25));
}

// La pénombre brune vers les bords : chaque bande autour de la pièce assombrit un peu plus ce qui est au-delà.
export function dessinerPenombre(g, vue, piece, c) {
  const pas = c * 0.55;
  for (let i = 0; i < 9; i += 1) {
    const d = c * 0.2 + i * pas;
    const r = { x: piece.x - d, y: piece.y - d * 0.6, l: piece.l + 2 * d, h: piece.h + d * 1.2 };
    g.fillStyle(0x24140c, 0.11);
    g.fillRect(vue.x, vue.y, vue.l, r.y - vue.y);
    g.fillRect(vue.x, r.y + r.h, vue.l, vue.y + vue.h - r.y - r.h);
    g.fillRect(vue.x, r.y, r.x - vue.x, r.h);
    g.fillRect(r.x + r.l, r.y, vue.x + vue.l - r.x - r.l, r.h);
  }
}

// La lumière chaude au milieu de la pièce (plus forte en haut à gauche, d'où vient le jour).
export function dessinerClarte(g, piece, t) {
  for (let i = 1; i <= 4; i += 1) {
    g.fillStyle(t.lumiere, 0.05).fillEllipse(piece.x + piece.l * 0.42, piece.y + piece.h * 0.4, piece.l * (0.5 + i * 0.25), piece.h * (0.4 + i * 0.2));
  }
}
