// Composition d'une nuit d'attaque, reprise de Fort Boutique : un budget de menace par nuit, qui grandit
// avec les nuits, réparti en vagues, dépensé en groupes d'ennemis pris dans les fiches.
// Fiches d'ennemis dans data/guerre/equilibrage.json (ennemis) : { id, faction, rang, vie, armure, vitesse, vol, butin, menace, groupe, boss }.
// Vraie logique (branche du jeu la plus faible, rang par puissance globale) en phase 4.

import { lireDonnees } from '../socle/noyau/noyau.js';
import { creerAleatoire } from '../socle/progression/quetes.js';

// Budget de menace d'une nuit donnée (la première nuit est la nuit 1).
export function budgetDeNuit(numeroDeNuit) {
  const reglages = lireDonnees('guerre').vagues;
  // V2 Corrections (T1, bug 2) : la croissance s'arrête à nuitPlafond, sinon le nombre d'ennemis (et le butin) explosait.
  const nuit = Math.min(numeroDeNuit, reglages.nuitPlafond ?? numeroDeNuit);
  return reglages.budgetBase * Math.pow(reglages.croissanceParNuit, nuit - 1);
}

// Répartit le budget entre les vagues : la première est la plus grosse, les suivantes montent par paliers.
export function budgetsDesVagues(budgetTotal) {
  const reglages = lireDonnees('guerre').vagues;
  const parts = [];
  for (let i = 0; i < reglages.vaguesParNuit; i++) {
    parts.push(i === 0 ? reglages.partPremiereVague : reglages.partParVagueSuivante * i);
  }
  const somme = parts.reduce((a, b) => a + b, 0);
  return parts.map((part) => (budgetTotal * part) / somme);
}

export function estNuitDeBoss(numeroDeNuit) {
  return numeroDeNuit % lireDonnees('guerre').vagues.bossToutesLesNuits === 0;
}

// Compose une nuit : liste de vagues, chaque vague = liste de groupes { id, nombre }.
// Même graine et même nuit donnent toujours la même composition (utile pour tester).
export function composerNuit(numeroDeNuit, graine, ennemisDisponibles) {
  const aleatoire = creerAleatoire(graine * 31 + numeroDeNuit);
  const candidats = ennemisDisponibles.filter((fiche) => !fiche.boss);
  return budgetsDesVagues(budgetDeNuit(numeroDeNuit)).map((budget) => composerVague(budget, candidats, aleatoire));
}

function composerVague(budget, candidats, aleatoire) {
  const groupes = [];
  let reste = budget;
  while (candidats.length && reste > 0) {
    const fiche = candidats[Math.floor(aleatoire() * candidats.length)];
    const [minimum, maximum] = fiche.groupe;
    const nombre = Math.min(minimum + Math.floor(aleatoire() * (maximum - minimum + 1)), Math.max(1, Math.floor(reste / fiche.menace)));
    groupes.push({ id: fiche.id, nombre });
    reste -= nombre * fiche.menace;
    if (nombre * fiche.menace <= 0) break;
  }
  return groupes;
}
