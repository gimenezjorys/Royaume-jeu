// Écrire un nombre, une durée, une liste de ressources : une seule façon pour tout le jeu (V3-PA2, B14 et B15).
// - nombre(n, chiffres) : comme la barre du haut, dans la langue du jeu (« 9 870 », « 12,4 k », « 1,2 M ») ; sous le
//   premier seuil, `chiffres` chiffres après la virgule au plus (0 par défaut ; 1 pour une statistique : « 1,4 ») ;
//   tronqué, jamais arrondi vers le haut : on ne montre pas plus que ce qu'on a. nombreCourt est son ancien nom.
// - texteDeDuree(secondes) : « 23 s », « 4 min 10 s », « 5 h », « 2 h 15 min », « 3 j », « 3 j 4 h » (duree.js).
// - listeDeRessources(lot) : les icônes et leurs nombres ; au-delà de six, les trois plus grosses puis « et N autres ».
//   texteDeRessources(lot) : la même chose en texte (« 1 200 or, 35 bois et 4 autres »), pour un message.
// Seuils : data/socle/interface/equilibrage.json, clé barres.nombres (et nombres pour les listes) ; textes nombre.*.

import { formatDeLaLangue, lireDonnees, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource } from '../economie/economie.js';
import { imageDe } from '../effets/effets.js';
import { creer } from './elements.js';

export { texteDeDuree } from './duree.js';

const ZONE = 'socle/interface';
const LANGUE = formatDeLaLangue();
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

function reglages() {
  return lireDonnees(ZONE).barres.nombres;
}

// Écrit dans la langue du jeu (séparateur des milliers, virgule ou point), avec au plus `chiffres` chiffres après la
// virgule, tronqué vers zéro.
function ecrire(valeur, chiffres) {
  const facteur = 10 ** chiffres;
  return (Math.trunc(valeur * facteur) / facteur).toLocaleString(LANGUE, { maximumFractionDigits: chiffres });
}

// Le nombre tel que les compteurs l'affichent : sous le premier seuil, en entier (ou avec `chiffres` décimales), sinon
// dans la plus grande unité atteinte (« 12,4 k », « 1,2 M »), avec des décimales tant qu'il reste petit dans cette unité.
export function nombre(n, chiffres = 0) {
  const { unites, decimales, decimalesSous } = reglages();
  const valeur = Number(n) || 0;
  const signe = valeur < 0 ? '-' : '';
  const absolu = Math.abs(valeur);
  const unite = unites.find(({ seuil }) => absolu >= seuil);
  if (!unite) return signe + ecrire(absolu, chiffres);
  const dans = Math.trunc(absolu) / unite.unite;
  return signe + texte(ZONE, unite.texte, { n: ecrire(dans, dans < decimalesSous ? decimales : 0) });
}

export const nombreCourt = nombre;

// Les ressources d'un lot à montrer : celles qui comptent, de la plus grosse à la plus petite ; au-delà du maximum, les
// premières seulement, et combien il en reste.
function trier(lot) {
  const { maximum, montrees } = lireDonnees(ZONE).nombres.liste;
  const toutes = Object.entries(lot || {}).filter(([, n]) => Math.trunc(Math.abs(n)) > 0).sort(([, a], [, b]) => b - a);
  if (toutes.length <= maximum) return { gardees: toutes, autres: 0 };
  return { gardees: toutes.slice(0, montrees), autres: toutes.length - montrees };
}

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

// Un lot de ressources ({ or: 1200, bois: 35 }) en icônes et nombres : un ul.ressources-liste, à poser où l'on veut.
export function listeDeRessources(lot) {
  const { gardees, autres } = trier(lot);
  const articles = gardees.map(([id, n]) => creer('li', { 'data-ressource': id, title: nomDeRessource(id) }, [
    creer('img', { src: adresse(imageDe(`icone-${id}`, ficheRessource(id)?.icone)), alt: nomDeRessource(id) }),
    creer('span', { texte: nombre(n) }),
  ]));
  if (autres) articles.push(creer('li.ressources-autres', { texte: texte(ZONE, autres > 1 ? 'nombre.autres' : 'nombre.autre', { n: autres }) }));
  return creer('ul.ressources-liste', {}, articles);
}

// Le même lot en texte, dans la langue du jeu : « 1 200 or, 35 bois et 4 autres ».
export function texteDeRessources(lot) {
  const { gardees, autres } = trier(lot);
  const morceaux = gardees.map(([id, n]) => texte(ZONE, 'nombre.ressource', { n: nombre(n), nom: nomDeRessource(id).toLocaleLowerCase(LANGUE) }));
  if (autres) morceaux.push(texte(ZONE, autres > 1 ? 'nombre.autres' : 'nombre.autre', { n: autres }));
  if (morceaux.length < 2) return morceaux.join('');
  return texte(ZONE, 'nombre.et', { debut: morceaux.slice(0, -1).join(', '), fin: morceaux[morceaux.length - 1] });
}
