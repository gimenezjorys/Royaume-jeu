// Production du tycoon, à chaque tic de l'horloge. Deux sortes de bâtiments, selon leur fiche :
// - celui qui produit seul (ferme) remplit sa réserve ;
// - celui qui transforme (magasin : blé → or) prend dans son rayon ce qu'on y a mis en vente.
// Le joueur récolte la réserve (elle entre dans le stock) et remplit le rayon depuis le stock.
// Événements émis : recolte_faite, mise_en_vente, avec leur source : 'main' (le geste fait dans la pièce du bâtiment)
// ou 'reserve' (la bulle de la ville, un gérant : par défaut).

import { emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { ajouter, facteurDuMoment, placeLibre, quantite, retirer } from '../socle/economie/economie.js';
import { consommationDuNiveau, fois, productionDuNiveau, rayonMax, reserveMax } from './batiments.js';
import { ZONE, batiment, ficheActive, ficheDe, fiches, partie } from './etat.js';
import { facteurDEngrais } from './engrais.js';
import { facteurDeBoost } from './gemmesDuTycoon.js';
import { facteurDeTravail } from './travail.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

const SECONDES_PAR_MINUTE = 60;
const PAR_LA_RESERVE = 'reserve';

// La réputation augmente ce que rapporte un bâtiment marqué prixSelonReputation, jusqu'à un maximum.
export function bonusDeReputation(idBatiment) {
  if (!ficheDe(idBatiment).prixSelonReputation) return 1;
  const { bonusDePrixParPoint, bonusDePrixMax } = lireDonnees(ZONE).reputation;
  return 1 + Math.min(bonusDePrixMax, partie().reputation * bonusDePrixParPoint);
}

// Part de la production possible pendant ce tic : limitée par le rayon (ce qu'il faut consommer)
// et par la place qui reste dans la réserve.
function partPossible(idBatiment, consomme, produit) {
  const { rayon, reserve } = batiment(idBatiment);
  const maximum = reserveMax(idBatiment);
  let part = 1;
  for (const [id, besoin] of Object.entries(consomme)) part = Math.min(part, besoin > 0 ? (rayon[id] || 0) / besoin : 1);
  for (const [id, gain] of Object.entries(produit)) part = Math.min(part, gain > 0 ? Math.max(0, maximum[id] - (reserve[id] || 0)) / gain : 1);
  return Math.max(0, part);
}

function produire(idBatiment, secondes) {
  const { niveau, rayon, reserve } = batiment(idBatiment);
  if (niveau <= 0) return;
  const minutes = (secondes / SECONDES_PAR_MINUTE) * facteurDuMoment() * facteurDeTravail(idBatiment) * facteurDEngrais(idBatiment) * facteurDeBoost(idBatiment);
  const consomme = Object.entries(consommationDuNiveau(idBatiment, niveau)).map(([id, n]) => [id, n * minutes]);
  const produit = Object.entries(productionDuNiveau(idBatiment, niveau)).map(([id, n]) => [id, n * minutes * bonusDeReputation(idBatiment)]);
  const part = partPossible(idBatiment, Object.fromEntries(consomme), Object.fromEntries(produit));
  if (part <= 0) return;
  for (const [id, n] of consomme) rayon[id] = Math.max(0, (rayon[id] || 0) - n * part);
  for (const [id, n] of produit) reserve[id] = (reserve[id] || 0) + n * part;
}

export function produireUnTic(secondes) {
  for (const fiche of fiches()) produire(fiche.id, secondes);
}

// Ce qu'on peut récolter tout de suite : la partie entière de la réserve, limitée par la place du stock.
export function recoltePossible(idBatiment) {
  const lot = {};
  for (const [id, nombre] of Object.entries(batiment(idBatiment).reserve)) {
    const possible = Math.min(Math.floor(nombre), placeLibre(id));
    if (possible > 0) lot[id] = possible;
  }
  return lot;
}

// Fait entrer la réserve dans le stock. Renvoie le lot récolté (vide si rien n'est entré).
// source : 'main' quand le joueur le fait dans la pièce du bâtiment, 'reserve' sinon (bulle de la ville, gérant).
function jouerRecolter(idBatiment, source = PAR_LA_RESERVE) {
  const { reserve } = batiment(idBatiment);
  const lot = {};
  for (const [id, possible] of Object.entries(recoltePossible(idBatiment))) {
    lot[id] = ajouter(id, possible);
    reserve[id] -= lot[id];
  }
  if (Object.keys(lot).length) emettre('recolte_faite', { id: idBatiment, lot, source });
  return lot;
}

// Ce qu'on peut mettre en vente tout de suite : ce que le stock contient, limité par la place du rayon.
export function miseEnVentePossible(idBatiment) {
  const { rayon } = batiment(idBatiment);
  const lot = {};
  for (const [id, maximum] of Object.entries(rayonMax(idBatiment))) {
    const possible = Math.min(Math.floor(quantite(id)), Math.floor(maximum - (rayon[id] || 0)));
    if (possible > 0) lot[id] = possible;
  }
  return lot;
}

// Passe du stock au rayon tout ce qui tient. Renvoie le lot mis en vente. source : comme pour recolter.
function jouerMettreEnVente(idBatiment, source = PAR_LA_RESERVE) {
  const { rayon } = batiment(idBatiment);
  const lot = miseEnVentePossible(idBatiment);
  for (const [id, nombre] of Object.entries(lot)) {
    retirer(id, nombre);
    rayon[id] = (rayon[id] || 0) + nombre;
  }
  if (Object.keys(lot).length) emettre('mise_en_vente', { id: idBatiment, lot, source });
  return lot;
}

// Vrai s'il manque au moins une de ses matières dans le rayon : le bâtiment s'arrête.
export function manqueUneMatiere(idBatiment) {
  const { rayon } = batiment(idBatiment);
  return Object.keys(ficheActive(idBatiment).consommationDeBase || {}).some((id) => (rayon[id] || 0) < 1);
}

// Ce que les bâtiments du tycoon font seuls, par minute, pour les gains hors ligne (socle/economie, declarerProducteur) :
// un atelier par bâtiment construit qui produit, [{ id, nom, produit, consomme }]. Phase 7 (mission Paulin 3) : ceux
// qui transforment comptent aussi (le magasin : blé → or) ; pendant l'absence, ils prennent leurs matières au stock
// (consomme), autant qu'il y en a. Le prix du magasin suit la réputation, comme en jeu.
export function productionSeule() {
  const ateliers = [];
  for (const fiche of fiches()) {
    const { niveau } = batiment(fiche.id);
    if (niveau <= 0) continue;
    const produit = fois(productionDuNiveau(fiche.id, niveau), bonusDeReputation(fiche.id));
    if (!Object.values(produit).some((n) => n > 0)) continue;
    ateliers.push({ id: fiche.id, nom: texte(ZONE, `batiment.${fiche.id}.nom`), produit, consomme: consommationDuNiveau(fiche.id, niveau) });
  }
  return ateliers;
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function recolter(...args) {
  return faire('tycoon.recolter', ...args);
}
declarerGeste('tycoon.recolter', jouerRecolter, { unique: true });

export function mettreEnVente(...args) {
  return faire('tycoon.mettreEnVente', ...args);
}
declarerGeste('tycoon.mettreEnVente', jouerMettreEnVente);
