// Série de jours joués (la « flamme » de Fort Boutique), avec bouclier : un jour raté ne fait rien perdre
// tant qu'il reste un bouclier (question B5, PEGI 7). Chiffres dans data/socle/progression/equilibrage.json.
// L'état est etat.socle.progression.serie : { jours, dernierJour, boucliers, record }. Vraie mise en place en phase 2.

import { lireDonnees } from '../noyau/noyau.js';

export function serieVide() {
  return { jours: 0, dernierJour: -1, boucliers: 0, record: 0 };
}

// À appeler une fois par jour joué. numeroDuJour = nombre de jours depuis une date fixe.
// V3-JB2 (F7) : renvoie ce qui a changé, pour le dire au joueur : { monte, repart, boucliersUtilises, bouclierGagne }.
export function marquerJourJoue(serie, numeroDuJour) {
  const changements = { monte: false, repart: false, boucliersUtilises: 0, bouclierGagne: false };
  if (serie.dernierJour >= numeroDuJour) return changements;
  const reglages = lireDonnees('socle/progression').serie;
  const avant = serie.jours;
  changements.boucliersUtilises = consommerBoucliers(serie, numeroDuJour);
  serie.jours = serie.dernierJour === numeroDuJour - 1 ? serie.jours + 1 : 1;
  serie.dernierJour = numeroDuJour;
  serie.record = Math.max(serie.record, serie.jours);
  const boucliers = serie.boucliers;
  if (serie.jours % reglages.bouclierTousLesJours === 0 && serie.boucliers < reglages.bouclierMax) serie.boucliers++;
  changements.bouclierGagne = serie.boucliers > boucliers;
  changements.monte = serie.jours > 1 && serie.jours > avant;
  changements.repart = avant > 0 && serie.jours === 1;
  return changements;
}

// Les jours ratés sont couverts par les boucliers ; sinon la série repart de zéro. Renvoie le nombre de boucliers utilisés.
function consommerBoucliers(serie, numeroDuJour) {
  const joursRates = numeroDuJour - serie.dernierJour - 1;
  if (serie.jours <= 0 || serie.dernierJour < 0 || joursRates <= 0) return 0;
  if (serie.boucliers >= joursRates) {
    serie.boucliers -= joursRates;
    serie.dernierJour = numeroDuJour - 1;
    return joursRates;
  }
  serie.jours = 0;
  serie.boucliers = 0;
  return 0;
}

// Bonus de pièces donné par la série, entre 0 et bonusMax.
export function bonusDeSerie(serie) {
  const reglages = lireDonnees('socle/progression').serie;
  return Math.min(reglages.bonusMax, reglages.bonusParJour * serie.jours);
}
