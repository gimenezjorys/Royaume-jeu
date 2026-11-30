// Temple et hôpital (phase 4, document §3.1 : « bonheur, bonus en siège, héros soignés plus vite »).
// Le bonheur passe par bonheur.js (un terme par bâtiment, borné). Ici :
// - le bonus en siège : quand la ville est attaquée la nuit, le temple ajoute sa part à la défense de toutes les branches
//   (déclarée à la guerre par declarerContribution, que le démarrage passe à brancherLeTempleEtLHopital) ;
// - les soins : l'hôpital rend les héros soignés plus vite (facteurDeSoin, à lire par la guerre quand des héros sont blessés).
// Chiffres : data/ville/equilibrage.json, fiches batiments.temple et batiments.hopital.

import { lireDonnees } from '../socle/noyau/noyau.js';
import { niveauDe } from './batiments.js';

function fiche(id) {
  return lireDonnees('ville').batiments[id];
}

// La défense que le temple ajoute pendant une attaque de nuit (le « bonus en siège »).
export function bonusEnSiege() {
  return fiche('temple').defenseEnSiegeParNiveau * niveauDe('temple');
}

// Le facteur de vitesse des soins des héros : 1 sans hôpital, plus avec chaque niveau.
export function facteurDeSoin() {
  return 1 + fiche('hopital').soinParNiveau * niveauDe('hopital');
}

// À appeler une fois, au démarrage, avec declarerContribution de la guerre (pas d'import : la guerre lit déjà la ville).
export function brancherLeTempleEtLHopital({ declarerContribution }) {
  declarerContribution('defense', () => bonusEnSiege());
}
