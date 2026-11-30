// Formules de l'économie (document §3.3), chiffres dans data/socle/economie/equilibrage.json.
// Contrat (docs/contrats.md) : coutDuNiveau, productionParMinute. Une fiche est celle d'un bâtiment ou d'un poste.

import { estNuit, lireDonnees } from '../noyau/noyau.js';

const ZONE = 'socle/economie';

// Coût du niveau N = coût de base × croissance^(N−1), pour chaque ressource du coût.
// La fiche peut donner sa propre croissance (croissanceDuCout), sinon c'est celle du document.
export function coutDuNiveau(fiche, niveau) {
  const croissance = fiche.croissanceDuCout ?? lireDonnees(ZONE).formules.croissanceDuCout;
  const facteur = Math.pow(croissance, niveau - 1);
  const cout = {};
  for (const [id, base] of Object.entries(fiche.coutDeBase)) cout[id] = Math.round(base * facteur);
  return cout;
}

// La durée « d'aujourd'hui » vers le niveau N (base × croissance^(N−1)), jamais plus que le plafond.
function dureeDeLaFormule(base, niveau) {
  const { croissance, plafondSecondes } = lireDonnees(ZONE).duree;
  return Math.min(plafondSecondes, base * Math.pow(croissance, niveau - 1));
}

// Durée de l'amélioration vers le niveau N, en secondes de jeu (phase 8, mission Romain 4 : un début rapide).
// - Les premiers niveaux suivent la table premiersNiveaux (niveau 1 = la rénovation, niveau 2 = 30 s pour la gemme du tutoriel, 5 s…) ;
// - au-delà, la durée monte en pente douce jusqu'à rejoindre, au niveau rejoindreAuNiveau, la formule d'aujourd'hui,
//   qui vaut ensuite pour les hauts niveaux ;
// - une fiche peut être un cran plus lente (decalageDuRythme, le manoir), avoir sa propre durée de rénovation
//   (dureeDeRenovation, plus longue pour les bâtiments débloqués plus tard), ou garder sa propre base (dureeDeBase,
//   l'ancienne formule ; 0 = toujours immédiat). 0 seconde : le chantier finit au tic suivant.
export function dureeDuNiveau(fiche, niveau) {
  const { baseSecondes, premiersNiveaux, rejoindreAuNiveau } = lireDonnees(ZONE).duree;
  if (fiche.dureeDeBase !== undefined) return Math.round(dureeDeLaFormule(fiche.dureeDeBase, niveau));
  if (niveau <= 1 && fiche.dureeDeRenovation !== undefined) return fiche.dureeDeRenovation;
  const rang = niveau + (fiche.decalageDuRythme ?? 0);
  const longueur = premiersNiveaux.length;
  if (rang <= longueur) return premiersNiveaux[Math.max(0, rang - 1)];
  const derniere = premiersNiveaux[longueur - 1];
  const cible = dureeDeLaFormule(baseSecondes, rejoindreAuNiveau);
  if (rang >= rejoindreAuNiveau || derniere <= 0) return Math.round(dureeDeLaFormule(baseSecondes, rang));
  return Math.round(derniere * Math.pow(cible / derniere, (rang - longueur) / (rejoindreAuNiveau - longueur)));
}

// Paliers : la production d'un poste est multipliée à chaque niveau de la liste atteint (10, 25, 50).
export function multiplicateurDePalier(niveau) {
  const { niveaux, multiplicateur } = lireDonnees(ZONE).paliers;
  return Math.pow(multiplicateur, niveaux.filter((palier) => niveau >= palier).length);
}

// Le prochain niveau de palier à atteindre, ou null après le dernier.
export function prochainPalier(niveau) {
  return lireDonnees(ZONE).paliers.niveaux.find((palier) => palier > niveau) ?? null;
}

// Production = base × niveau × (1 + bonus × villageois) × bonus de bonheur, par minute, pour chaque ressource produite.
// bonheur est un facteur entre 0,8 et 1,2 (fourni par la ville). Une fiche marquée « paliers » y ajoute ses paliers.
export function productionParMinute(fiche, niveau, villageois = 0, bonheur = 1) {
  const { bonusParVillageois } = lireDonnees(ZONE).formules;
  const palier = fiche.paliers ? multiplicateurDePalier(niveau) : 1;
  const facteur = niveau * (1 + bonusParVillageois * villageois) * bonheur * palier;
  const production = {};
  for (const [id, base] of Object.entries(fiche.productionDeBase ?? {})) production[id] = base * facteur; // sans production : rien
  return production;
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
