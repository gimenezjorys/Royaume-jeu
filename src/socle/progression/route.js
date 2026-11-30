// La route du royaume (document §4) : une longue piste de récompenses qui avance avec la puissance globale.
// Les paliers sont des données (data/socle/progression/equilibrage.json, clé route) ; ils se réclament dans l'ordre,
// quand la puissance atteint leur seuil. L'état est etat.socle.progression.route : { reclames } (nombre de paliers reçus).
// Phase 8 (mission Jorys 6) : une récompense peut donner des accélérateurs (recompenses.js) ; prochainPalier() pour la piste.

import { emettre, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { declarerUnGeste, faireUnGeste } from '../effets/gestes.js';
import { puissanceGlobale } from '../../guerre/guerre.js';
import { donnerLeLot } from './recompenses.js';

const ZONE = 'socle/progression';

export function routeNeuve() {
  return { reclames: 0 };
}

function paliers() {
  return lireDonnees(ZONE).route.paliers;
}

// Les paliers, prêts à afficher : { rang, puissance, recompense, etat } avec etat 'recu', 'pret' ou 'verrouille'.
export function paliersDeLaRoute() {
  const { reclames } = partieDe(ZONE).route;
  const puissance = puissanceGlobale();
  return paliers().map((palier, rang) => {
    let etat = 'verrouille';
    if (rang < reclames) etat = 'recu';
    else if (rang === reclames && puissance >= palier.puissance) etat = 'pret';
    return { rang, puissance: palier.puissance, recompense: palier.recompense, etat };
  });
}

// Le prochain palier à atteindre (seuil au-dessus de la puissance) : { rang, puissance, recompense, etat }, ou null.
export function prochainPalier() {
  const puissance = puissanceGlobale();
  return paliersDeLaRoute().find((palier) => palier.puissance > puissance) || null;
}

// Nombre de paliers prêts à réclamer (pour une pastille).
export function paliersPrets() {
  const puissance = puissanceGlobale();
  return paliers().slice(partieDe(ZONE).route.reclames).filter((palier) => puissance >= palier.puissance).length;
}

// Réclame le prochain palier s'il est atteint. Renvoie le lot reçu, ou null.
function reclamerPalierIci() {
  const route = partieDe(ZONE).route;
  const palier = paliers()[route.reclames];
  if (!palier || puissanceGlobale() < palier.puissance) return null;
  const recompense = donnerLeLot(palier.recompense);
  route.reclames += 1;
  emettre('route_palier_reclame', { rang: route.reclames - 1, recompense });
  return recompense;
}

// Partie commune (phase 9, mission Jorys 9-1) : la réclamation passe par agir (une seule fois pour tous).
export function reclamerPalier(...args) {
  return faireUnGeste('progression.palier', ...args);
}
declarerUnGeste('progression.palier', reclamerPalierIci, { raison: () => texte('socle/progression', 'commune.refus.recompense') });
