// La peinture en code des pièces (V3-JB6) : couleurs, ombres brunes, volumes vus de trois quarts et éclairés du haut à
// gauche (la face du dessus claire, la face avant pleine, le flanc droit sombre), reflets. Chaque forme reçoit le
// pinceau (un Graphics) et des couleurs en nombres. Rien ici n'est un chiffre de jeu : ce sont des proportions de dessin.

const OMBRE = 0x2e1a10;
const LUMIERE = 0xfff1d0;

export function enNombre(couleur) {
  return typeof couleur === 'number' ? couleur : Phaser.Display.Color.HexStringToColor(couleur).color;
}

function canaux(c) {
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
}

export function melange(a, b, t) {
  const x = canaux(enNombre(a));
  const y = canaux(enNombre(b));
  return x.map((v, i) => Math.round(v + (y[i] - v) * t)).reduce((s, v) => (s << 8) | v, 0);
}

// Plus sombre vers un brun chaud (jamais vers le noir), plus clair vers une lumière dorée.
export const sombre = (c, t) => melange(c, OMBRE, t);
export const clair = (c, t) => melange(c, LUMIERE, t);

// Un nombre entre 0 et 1, toujours le même pour le même n (les motifs ne bougent pas d'une ouverture à l'autre).
export function hasard(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// L'ombre portée au sol, brune et douce, décalée vers le bas à droite (la lumière vient du haut à gauche).
export function ombrePortee(g, x, y, largeur, hauteur = largeur * 0.4) {
  g.fillStyle(OMBRE, 0.16).fillEllipse(x + largeur * 0.14, y + hauteur * 0.05, largeur * 1.25, hauteur * 1.3);
  g.fillStyle(OMBRE, 0.22).fillEllipse(x + largeur * 0.08, y, largeur * 1.02, hauteur);
}

// Un trait de lumière sur une arête (le reflet du haut à gauche).
export function reflet(g, x1, y1, x2, y2, epaisseur = 2, alpha = 0.55) {
  g.lineStyle(epaisseur, LUMIERE, alpha).lineBetween(x1, y1, x2, y2);
}

function contour(g, c, epaisseur = 1.5) {
  g.lineStyle(epaisseur, sombre(c, 0.7), 0.9);
}

// Une boîte posée au sol : (x, y) le milieu de son arête avant au sol ; l largeur, p profondeur (le dessus), h hauteur.
export function boite(g, { x, y, l, p, h, c, ombre = true }) {
  if (ombre) ombrePortee(g, x, y, l * 1.05, p * 0.9 + 6);
  g.fillStyle(clair(c, 0.22)).fillRect(x - l / 2, y - h - p, l, p);
  g.fillStyle(c).fillRect(x - l / 2, y - h, l, h);
  g.fillStyle(sombre(c, 0.25), 0.7).fillRect(x + l * 0.3, y - h, l * 0.2, h);
  g.fillStyle(sombre(c, 0.3), 0.45).fillRect(x - l / 2, y - h * 0.22, l, h * 0.22);
  contour(g, c);
  g.strokeRect(x - l / 2, y - h - p, l, p + h);
  g.lineBetween(x - l / 2, y - h, x + l / 2, y - h);
  reflet(g, x - l / 2 + 1, y - h - p + 1, x + l * 0.2, y - h - p + 1);
}

// Un cylindre debout (tonneau, meule, chaudron) : (x, y) le milieu de sa base ; r rayon, h hauteur.
export function cylindre(g, { x, y, r, h, c, haut = null, ombre = true }) {
  const e = r * 0.55;
  if (ombre) ombrePortee(g, x, y, r * 2.1, e * 1.6);
  g.fillStyle(sombre(c, 0.2)).fillEllipse(x, y, r * 2, e);
  g.fillStyle(c).fillRect(x - r, y - h, r * 2, h);
  g.fillStyle(clair(c, 0.25), 0.8).fillRect(x - r * 0.75, y - h, r * 0.35, h);
  g.fillStyle(sombre(c, 0.3), 0.75).fillRect(x + r * 0.45, y - h, r * 0.55, h);
  g.fillStyle(haut ?? clair(c, 0.18)).fillEllipse(x, y - h, r * 2, e);
  contour(g, c);
  g.strokeEllipse(x, y - h, r * 2, e);
  g.lineBetween(x - r, y - h, x - r, y).lineBetween(x + r, y - h, x + r, y);
  g.lineStyle(1.5, sombre(c, 0.7), 0.5).strokeEllipse(x, y, r * 2, e);
}

// Un sac de toile assis au sol, noué en haut.
export function sac(g, x, y, t, c, corde) {
  ombrePortee(g, x, y, t * 0.8, t * 0.3);
  g.fillStyle(sombre(c, 0.15)).fillEllipse(x, y - t * 0.3, t * 0.78, t * 0.62);
  g.fillStyle(c).fillEllipse(x - t * 0.03, y - t * 0.36, t * 0.68, t * 0.6);
  g.fillStyle(clair(c, 0.35), 0.8).fillEllipse(x - t * 0.15, y - t * 0.45, t * 0.25, t * 0.2);
  g.fillStyle(c).fillTriangle(x - t * 0.16, y - t * 0.6, x + t * 0.16, y - t * 0.6, x, y - t * 0.78);
  g.fillStyle(enNombre(corde)).fillRect(x - t * 0.13, y - t * 0.64, t * 0.26, t * 0.06);
  contour(g, c);
  g.strokeEllipse(x, y - t * 0.3, t * 0.78, t * 0.62);
}

// Une lueur (braises, flamme, potion) : des ellipses de plus en plus petites et claires.
export function lueur(g, x, y, rayon, c, force = 1) {
  for (let i = 4; i >= 1; i -= 1) g.fillStyle(enNombre(c), 0.09 * force).fillEllipse(x, y, rayon * i * 0.7, rayon * i * 0.5);
  g.fillStyle(clair(c, 0.5), 0.6 * force).fillEllipse(x, y, rayon * 0.6, rayon * 0.4);
}

// Une planche ou une poutre (un rectangle avec du fil de bois).
export function planche(g, x, y, l, h, c, seed = 1) {
  g.fillStyle(c).fillRect(x, y, l, h);
  g.lineStyle(1, sombre(c, 0.35), 0.45);
  for (let i = 1; i < 3; i += 1) g.lineBetween(x + 2, y + (h * i) / 3 + hasard(seed + i) * 2 - 1, x + l - 2, y + (h * i) / 3);
  g.lineStyle(1, sombre(c, 0.6), 0.9).strokeRect(x, y, l, h);
  reflet(g, x + 1, y + 1, x + l - 1, y + 1, 1, 0.4);
}
