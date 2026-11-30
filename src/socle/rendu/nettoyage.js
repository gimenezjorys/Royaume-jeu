// Le nettoyage à la main (phase 8, mission Romain 2, question E2 recommandation C) : la pièce d'un bâtiment à nettoyer
// est sale ; poussière, toiles, gravats et taches sont posés sur quelques cases ; on les touche, ou on passe dessus, et un
// coup de balai les fait partir. À 100 %, le domaine finit l'étape « nettoyer » par son chemin habituel (finir).
// Le domaine qui propose le bouton (« Nettoyer à la main ») ouvre la pièce par nettoyerALaMain(id, { points, finir }).
// État : etat.socle.rendu.nettoyage ({ idBatiment: [rangs des points propres] }) ; une partie arrêtée au milieu reprend
// avec ses points propres. Réglages : data/socle/rendu, clé interieur.nettoyage.
// Partie commune (phase 9, mission Romain 9-1) : les points propres sont dans l'état commun ; marquer un point et oublier
// le nettoyage sont des actions (rendu.marquerPropre, rendu.oublierLeNettoyage), jouées chez le meneur.

import { declarerPartieNeuve, lireDonnees, partieDe } from '../noyau/noyau.js';
import { declarerGeste, faire } from '../economie/economie.js';

const ZONE = 'socle/rendu';

declarerPartieNeuve(ZONE, () => ({ nettoyage: {} }));

export function reglagesDuNettoyage() {
  return lireDonnees(ZONE).interieur.nettoyage;
}

function etat() {
  const partie = partieDe(ZONE);
  if (!partie.nettoyage) partie.nettoyage = {};
  return partie.nettoyage;
}

// Un petit nombre stable pour une chaîne : il mélange les cases toujours de la même façon pour un bâtiment.
function empreinte(texte) {
  let h = 2166136261;
  for (const lettre of texte) { h ^= lettre.charCodeAt(0); h = Math.imul(h, 16777619); }
  // Mélange final (avalanche) : deux cases voisines ne se suivent pas dans l'ordre.
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}

// Les points de saleté d'une pièce : ceux de ses données (clé salete), sinon nombre cases libres prises au hasard (toujours
// les mêmes pour ce bâtiment), ni la porte ni la case d'attente ; chacun avec sa sorte.
export function pointsDeSalete(idBatiment, piece, nombre) {
  const { sortes } = reglagesDuNettoyage();
  if (piece.salete?.length) return piece.salete.map((p, i) => ({ ...p, rang: i, sorte: p.sorte ?? sortes[i % sortes.length] }));
  const prises = new Set(piece.postes.map((p) => `${p.colonne},${p.ligne}`));
  for (const c of [piece.entree, piece.attente].filter(Boolean)) prises.add(`${c.colonne},${c.ligne}`);
  const libres = [];
  for (let ligne = 0; ligne < piece.lignes; ligne++) {
    for (let colonne = 0; colonne < piece.colonnes; colonne++) if (!prises.has(`${colonne},${ligne}`)) libres.push({ colonne, ligne });
  }
  libres.sort((a, b) => empreinte(`${idBatiment}:${a.colonne},${a.ligne}`) - empreinte(`${idBatiment}:${b.colonne},${b.ligne}`));
  return libres.slice(0, nombre).map((p, i) => ({ ...p, rang: i, sorte: sortes[i % sortes.length] }));
}

export function pointsPropres(idBatiment) {
  return new Set(etat()[idBatiment] ?? []);
}

function jouerMarquerPropre(idBatiment, rang) {
  const propres = pointsPropres(idBatiment);
  propres.add(rang);
  etat()[idBatiment] = [...propres];
  return true;
}

export function marquerPropre(idBatiment, rang) {
  return faire('rendu.marquerPropre', idBatiment, rang);
}
declarerGeste('rendu.marquerPropre', jouerMarquerPropre);

// Le nettoyage est fini (étape validée) : on oublie ses points.
export function oublierLeNettoyage(idBatiment) {
  return faire('rendu.oublierLeNettoyage', idBatiment);
}
declarerGeste('rendu.oublierLeNettoyage', (idBatiment) => { delete etat()[idBatiment]; return true; });

// Le nombre de points d'un bâtiment : la base, plus quelques-uns par niveau du manoir qui l'a débloqué (rang), au plus
// le maximum des données. Le premier bâtiment se nettoie en 30 s au plus.
export function nombreDePoints(rang = 1) {
  const { pointsDeBase, pointsEnPlusParRang, pointsMax } = reglagesDuNettoyage();
  return Math.min(pointsMax, pointsDeBase + Math.max(0, rang - 1) * pointsEnPlusParRang);
}
