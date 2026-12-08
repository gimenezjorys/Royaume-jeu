// Les récompenses de la progression (phase 8, mission Jorys 6) : un lot { id: nombre } où une clé accelerateur_<minutes>
// est un accélérateur de socle/economie (gagné en jeu, jamais acheté, E4) et toute autre clé une ressource du stock.
// V1 (mission B5) : une clé coffre_<rareté> est un coffre de la taverne (donnerUnCoffre, ville) ; les clés des coffres
// (cle_commune, cle_rare, cle_epique) sont des ressources de socle/economie, comme les autres.
// Un seul lot dans les données, une seule façon de le donner : objectifs et chapitres du carnet, quêtes du jour, route, saison.

import { lireDonnees } from '../noyau/noyau.js';
import { ajouterAccelerateur, encaisser } from '../economie/economie.js';
import { donnerUnCoffre } from '../../ville/ville.js';

const PREFIXE = 'accelerateur_';
const PREFIXE_DU_COFFRE = 'coffre_';

// La rareté d'un coffre (« coffre_rare » → 'rare'), ou null pour toute autre clé.
export function rareteDuCoffre(id) {
  return id.startsWith(PREFIXE_DU_COFFRE) ? id.slice(PREFIXE_DU_COFFRE.length) : null;
}

// Les minutes d'une clé d'accélérateur (« accelerateur_5 » → 5), ou null pour une ressource.
export function minutesDeLAccelerateur(id) {
  return id.startsWith(PREFIXE) ? Number(id.slice(PREFIXE.length)) : null;
}

// Le lot coupé en trois : { ressources, accelerateurs: { minutes: nombre }, coffres: { rareté: nombre } }.
export function separerLeLot(lot = {}) {
  const ressources = {};
  const accelerateurs = {};
  const coffres = {};
  for (const [id, nombre] of Object.entries(lot)) {
    const minutes = minutesDeLAccelerateur(id);
    const rarete = rareteDuCoffre(id);
    if (rarete !== null) coffres[rarete] = (coffres[rarete] || 0) + nombre;
    else if (minutes === null) ressources[id] = nombre;
    else accelerateurs[minutes] = (accelerateurs[minutes] || 0) + nombre;
  }
  return { ressources, accelerateurs, coffres };
}

// Donne tout le lot. Renvoie ce qui est vraiment entré, dans la même forme (ressources limitées par la place du stock).
export function donnerLeLot(lot = {}) {
  const { ressources, accelerateurs, coffres } = separerLeLot(lot);
  const recu = { ...encaisser(ressources) };
  for (const [minutes, nombre] of Object.entries(accelerateurs)) {
    const ajoutes = ajouterAccelerateur(Number(minutes), nombre);
    if (ajoutes > 0) recu[`${PREFIXE}${minutes}`] = ajoutes;
  }
  for (const [rarete, nombre] of Object.entries(coffres)) {
    if (donnerUnCoffre(rarete, nombre)) recu[`${PREFIXE_DU_COFFRE}${rarete}`] = nombre;
  }
  return recu;
}

// Deux lots réunis (les nombres d'une même clé s'additionnent).
export function reunirLesLots(...lots) {
  const somme = {};
  for (const lot of lots) for (const [id, nombre] of Object.entries(lot || {})) somme[id] = (somme[id] || 0) + nombre;
  return somme;
}

// Un montant rond (V3-JB2, F13) : deux chiffres qui comptent (102 → 100, 5 355 → 5 400) ; sous 20, l'entier le plus proche.
export function montantRond(n) {
  if (n < 20) return Math.round(n);
  const pas = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / pas) * pas;
}

// Un lot à l'échelle du royaume (V3-JB2, F4) : multiplié par 1 + parNiveau par niveau du manoir (niveau) au-dessus de 1, puis par
// 1 + bonus (la série), et arrondi. Le niveau est donné par l'appelant (importer le rendu ici ferait un cycle d'imports). Les clés fixes (gemmes, coffres, clés, accélérateurs : clé echelleDesRecompenses) ne bougent pas.
export function lotALEchelle(lot = {}, { parNiveau = 0, bonus = 0, niveau = 1 } = {}) {
  const { fixes } = lireDonnees('socle/progression').echelleDesRecompenses;
  const facteur = (1 + parNiveau * Math.max(0, niveau - 1)) * (1 + bonus);
  const fixe = (id) => fixes.some((debut) => id.startsWith(debut));
  return Object.fromEntries(Object.entries(lot).map(([id, n]) => [id, fixe(id) ? n : montantRond(n * facteur)]));
}
