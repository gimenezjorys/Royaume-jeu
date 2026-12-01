// Les grands nombres raccourcis (phase 8, mission Jorys 9) : 9 870, puis 12,4 k, puis 1,2 M. Le nombre est tronqué,
// jamais arrondi vers le haut : la barre ne montre pas plus que ce qu'on a.
// Seuils : data/socle/interface/equilibrage.json, clé barres.nombres ; unités : textes nombre.* de la même zone.

import { formatDeLaLangue, lireDonnees, texte } from '../noyau/noyau.js';

const ZONE = 'socle/interface';
const LANGUE = formatDeLaLangue();

function reglages() {
  return lireDonnees(ZONE).barres.nombres;
}

// Écrit en français (espace entre les milliers, virgule), avec au plus `chiffres` chiffres après la virgule, tronqué.
function ecrire(valeur, chiffres) {
  const facteur = 10 ** chiffres;
  return (Math.floor(valeur * facteur) / facteur).toLocaleString(LANGUE, { maximumFractionDigits: chiffres });
}

// Le nombre tel que les compteurs l'affichent : entier en dessous du premier seuil, sinon dans la plus grande unité
// atteinte (« 12,4 k », « 1,2 M »), avec des décimales tant qu'il reste petit dans cette unité.
export function nombreCourt(n) {
  const { unites, decimales, decimalesSous } = reglages();
  const entier = Math.floor(n);
  const unite = unites.find(({ seuil }) => entier >= seuil);
  if (!unite) return ecrire(entier, 0);
  const valeur = entier / unite.unite;
  return texte(ZONE, unite.texte, { n: ecrire(valeur, valeur < decimalesSous ? decimales : 0) });
}
