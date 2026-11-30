// Le coffre du royaume (phase 4, document §3.5) : la part du stock que le pillage ne peut pas prendre.
// Chaque bâtiment qui protège (la banque du tycoon) déclare une protection ; l'économie additionne.
// Une attaque perdue ne vole qu'une part limitée de ce qui dépasse (B12 : 10 % en ligne, 5 % hors ligne, réglé par la guerre).
// Événement émis : stock_pille.

import { emettre } from '../noyau/noyau.js';
import { ficheRessource, listeDesRessources } from './ressources.js';
import { quantite, retirer } from './stock.js';

const protections = new Map();

// Une zone déclare ce qu'elle met à l'abri : la fonction reçoit l'id d'une ressource et renvoie le nombre protégé.
// À appeler une fois, au chargement du module. Renvoie une fonction qui retire la protection.
export function declarerProtection(nom, fonction) {
  protections.set(nom, fonction);
  return () => protections.delete(nom);
}

// Ce que le coffre garde de cette ressource, quoi qu'il arrive (il peut dépasser le stock : rien n'est alors exposé).
export function partProtegee(idRessource) {
  let total = 0;
  for (const fonction of protections.values()) total += Math.max(0, fonction(idRessource) || 0);
  return Math.floor(total);
}

// Ce que le pillage peut atteindre : le stock au-delà de la part protégée.
export function stockExpose(idRessource) {
  return Math.max(0, quantite(idRessource) - partProtegee(idRessource));
}

// Ce que volerait le pillage d'une part (0 à 1) du stock exposé, sans rien changer : { idRessource: nombre }.
// Une ressource marquée « volable »: false (les gemmes) n'est jamais prise.
export function volPossible(part) {
  const lot = {};
  const limitee = Math.min(1, Math.max(0, part));
  for (const { id } of listeDesRessources()) {
    if (ficheRessource(id).volable === false) continue;
    const nombre = Math.floor(stockExpose(id) * limitee);
    if (nombre > 0) lot[id] = nombre;
  }
  return lot;
}

// Vole une part du stock exposé ; la part protégée ne bouge pas. Renvoie ce qui est vraiment parti.
export function piller(part, cause = null) {
  const vol = {};
  for (const [id, nombre] of Object.entries(volPossible(part))) if (retirer(id, nombre)) vol[id] = nombre;
  if (Object.keys(vol).length) emettre('stock_pille', { vol, cause });
  return vol;
}
