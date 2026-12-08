// Les rayons du magasin (V3, mission Romain R3) : un rayon par produit (blé, farine, pain, outils, potions).
// Un rayon est ouvert quand son bâtiment de production est rénové et qu'une de ses étagères est posée dans la pièce
// (achetée sur sa dalle). Le prix d'un article au magasin est au-dessus du marché : valeur × prime, plus un peu par
// niveau du magasin. La vente seule garde son débit en or (productionDeBase de la fiche) : elle vend un rayon garni à
// la fois, chacun son tour, et prend d'autant moins d'articles qu'ils sont chers.
// Réglages : data/tycoon/equilibrage.json, fiche magasin, clé rayons. Ce fichier ne lit que l'état (etat.js le charge).

import { lireDonnees, partieDe, tempsDeJeu } from '../socle/noyau/noyau.js';
import { ficheRessource, quantite } from '../socle/economie/economie.js';

const ZONE = 'tycoon';
const MAGASIN = 'magasin';

function reglages() {
  return lireDonnees(ZONE).batiments[MAGASIN].rayons;
}

function etatDe(idBatiment) {
  return partieDe(ZONE)?.batiments?.[idBatiment] || null;
}

function niveauDuMagasin() {
  return Math.max(1, etatDe(MAGASIN)?.niveau || 1);
}

// Vrai si une étagère de ce type est posée dans la pièce (une étagère à dalle doit être achetée).
function aUneEtagere(type) {
  const piece = lireDonnees(ZONE).interieurs[MAGASIN];
  const achetes = etatDe(MAGASIN)?.achetes || {};
  const aPayer = new Set((piece.aAcheter || []).map((achat) => achat.poste));
  return piece.postes.some((poste) => poste.type === type && (!aPayer.has(poste.id) || achetes[poste.id]));
}

function batimentRenove(rayon) {
  return (etatDe(rayon.batiment)?.niveau || 0) >= 1;
}

// Tous les rayons des données : [{ type, batiment, produits: { idRessource: place au niveau 1 } }].
export function tousLesRayons() {
  return reglages().liste;
}

export function rayonDuType(type) {
  return tousLesRayons().find((rayon) => rayon.type === type) || null;
}

// Pourquoi un rayon est fermé : 'batiment' (à rénover), 'etagere' (à acheter), ou null s'il est ouvert.
export function raisonDeLaFermeture(rayon) {
  if (!batimentRenove(rayon)) return 'batiment';
  return aUneEtagere(rayon.type) ? null : 'etagere';
}

export function rayonsOuverts() {
  return tousLesRayons().filter((rayon) => !raisonDeLaFermeture(rayon));
}

// Les produits des rayons ouverts, dans l'ordre des rayons (le blé d'abord).
export function produitsOuverts() {
  return rayonsOuverts().flatMap((rayon) => Object.keys(rayon.produits));
}

// La place de chaque produit ouvert, au niveau 1 (le rayonDeBase de la fiche active).
function placeDesRayons() {
  return Object.assign({}, ...rayonsOuverts().map((rayon) => rayon.produits));
}

// Ce qu'il y a dans le rayon d'un produit (nombre entier).
export function enRayon(idRessource) {
  return Math.floor(etatDe(MAGASIN)?.rayon?.[idRessource] || 0);
}

// La place d'un produit dans son rayon, au niveau du magasin.
export function placeEnRayon(idRessource) {
  const rayon = tousLesRayons().find((r) => idRessource in r.produits);
  return (rayon?.produits[idRessource] || 0) * niveauDuMagasin();
}

// Le prix d'un article au magasin, sans la réputation.
export function prixAuMagasin(idRessource, niveau = niveauDuMagasin()) {
  const { prime, primeParNiveau } = reglages();
  return ficheRessource(idRessource).valeur * prime * (1 + primeParNiveau * (niveau - 1));
}

// Le produit que la vente seule vend en ce moment : les rayons garnis passent chacun leur tour ; aucun garni : le premier.
export function produitEnVente() {
  const ouverts = produitsOuverts();
  const rayon = etatDe(MAGASIN)?.rayon || {};
  const garnis = ouverts.filter((id) => (rayon[id] || 0) > 0);
  if (!garnis.length) return ouverts[0] ?? Object.keys(tousLesRayons()[0].produits)[0];
  return garnis[Math.floor(tempsDeJeu() / reglages().secondesParRayon) % garnis.length];
}

// La fiche du magasin telle qu'il vend en ce moment : il prend le produit en vente au rythme qui donne son débit en or,
// et son rayon a une place par produit ouvert.
export function ficheDuMagasin(fiche) {
  const produit = produitEnVente();
  return { ...fiche, consommationDeBase: { [produit]: fiche.productionDeBase.or / prixAuMagasin(produit) }, rayonDeBase: placeDesRayons() };
}

// Pendant l'absence (gains hors ligne) : l'atelier du magasin devient un atelier par produit ouvert que le stock
// contient, qui se partagent son débit. Sans rien en stock, l'atelier reste tel quel (il ne vendra rien).
function ateliersDuMagasin(atelier) {
  const produits = produitsOuverts().filter((id) => quantite(id) >= 1);
  const [[actuel, parMinute]] = Object.entries(atelier.consomme);
  if (!produits.length) return [atelier];
  const valeurParMinute = (parMinute * prixAuMagasin(actuel)) / produits.length;
  const produit = Object.fromEntries(Object.entries(atelier.produit).map(([id, n]) => [id, n / produits.length]));
  return produits.map((id) => ({ ...atelier, produit, consomme: { [id]: valeurParMinute / prixAuMagasin(id) } }));
}

// Les ateliers du tycoon pour les gains hors ligne, le magasin compté rayon par rayon.
export function avecLesRayons(ateliers) {
  return ateliers.flatMap((atelier) => (atelier.id === MAGASIN && Object.keys(atelier.consomme || {}).length ? ateliersDuMagasin(atelier) : [atelier]));
}
