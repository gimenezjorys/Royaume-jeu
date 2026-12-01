// Formules de l'économie (document §3.3), chiffres dans data/socle/economie/equilibrage.json.
// Contrat (docs/contrats.md) : coutDuNiveau, productionParMinute. Une fiche est celle d'un bâtiment ou d'un poste.

import { estNuit, lireDonnees } from '../noyau/noyau.js';
import { coutDuNiveauPur, dureeDuNiveauPure, multiplicateurDePalierPur, productionParMinutePure } from '../noyau/formulesPures.js';

const ZONE = 'socle/economie';

// Une seule source pour les calculs (V2, G3+) : src/socle/noyau/formulesPures.js, sans import ni accès au jeu, que le
// serveur lit aussi pour borner une sauvegarde. Les fonctions d'ici gardent leurs noms et leur donnent les réglages.

// Coût du niveau N = coût de base × croissance^(N−1), pour chaque ressource du coût.
// La fiche peut donner sa propre croissance (croissanceDuCout), sinon c'est celle du document.
export function coutDuNiveau(fiche, niveau) {
  return coutDuNiveauPur(lireDonnees(ZONE), fiche, niveau);
}

// Durée de l'amélioration vers le niveau N, en secondes de jeu (le détail du calcul est dans formulesPures.js).
export function dureeDuNiveau(fiche, niveau) {
  return dureeDuNiveauPure(lireDonnees(ZONE), fiche, niveau);
}

// Paliers : la production d'un poste est multipliée à chaque niveau de la liste atteint (10, 25, 50).
export function multiplicateurDePalier(niveau) {
  return multiplicateurDePalierPur(lireDonnees(ZONE), niveau);
}

// Le prochain niveau de palier à atteindre, ou null après le dernier.
export function prochainPalier(niveau) {
  return lireDonnees(ZONE).paliers.niveaux.find((palier) => palier > niveau) ?? null;
}

// Production = base × niveau × (1 + bonus × villageois) × bonus de bonheur, par minute, pour chaque ressource produite.
// bonheur est un facteur entre 0,8 et 1,2 (fourni par la ville). Une fiche marquée « paliers » y ajoute ses paliers.
export function productionParMinute(fiche, niveau, villageois = 0, bonheur = 1) {
  return productionParMinutePure(lireDonnees(ZONE), fiche, niveau, villageois, bonheur);
}

// Ce qui multiplie la production en ce moment : réduite la nuit, entière le jour.
export function facteurDuMoment() {
  let facteur = estNuit() ? lireDonnees(ZONE).formules.facteurDeNuit : 1;
  for (const fonction of facteursDeProduction) facteur *= fonction();
  return facteur;
}

// Une autre zone multiplie toute la production (la dynastie de socle/progression : l'héritage d'une génération).
// fonction() renvoie le facteur du moment (1 : rien ne change).
const facteursDeProduction = [];
export function declarerFacteurDeProduction(fonction) {
  facteursDeProduction.push(fonction);
}
