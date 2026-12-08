// Temple et hôpital (phase 4, document §3.1 : « bonheur, bonus en siège, héros soignés plus vite »).
// Le bonheur passe par bonheur.js (un terme par bâtiment, borné). Ici :
// - le bonus en siège : quand la ville est attaquée la nuit, le temple ajoute sa part à la défense de toutes les branches
//   (déclarée à la guerre par declarerContribution, que le démarrage passe à brancherLeTempleEtLHopital) ;
// - la bénédiction (V3-PA6, P12) : un geste à la main, une fois par jour de jeu, pendant le jour, qui ajoute à la défense
//   de la nuit qui suit ; le rapport de cette nuit la montre (ligneDeLaBenediction). État : etat.ville.gestes.benediction
//   = { jour, valeur } (le jour de jeu béni et ce qu'il apporte) ;
// - les soins : l'hôpital rend les héros soignés plus vite (facteurDeSoin, à lire par la guerre quand des héros sont blessés),
//   et soigne un héros tout de suite (hopital.js).
// Chiffres : data/ville/equilibrage.json, fiches batiments.temple et batiments.hopital.

import { afficherMessage } from '../socle/interface/interface.js';
import { estNuit, gesteCommun, jourDeJeu, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { niveauDe } from './batiments.js';
import { brancherLHopital } from './hopital.js';
import { brancherLaPieceDuManoir } from './manoir.js';

const ZONE = 'ville';
const TEMPLE = 'temple';

function fiche(id) {
  return lireDonnees(ZONE).batiments[id];
}

// La défense que le temple ajoute pendant une attaque de nuit (le « bonus en siège »).
export function bonusEnSiege() {
  return fiche(TEMPLE).defenseEnSiegeParNiveau * niveauDe(TEMPLE);
}

// Le facteur de vitesse des soins des héros : 1 sans hôpital, plus avec chaque niveau.
export function facteurDeSoin() {
  return 1 + fiche('hopital').soinParNiveau * niveauDe('hopital');
}

// ----- La bénédiction -----

function gestes() {
  return partieDe(ZONE).gestes;
}

// Ce qu'une bénédiction donnée maintenant ajouterait à la défense de la nuit.
export function valeurDeLaBenediction() {
  const { defenseDeBase, defenseParNiveau } = fiche(TEMPLE).benediction;
  return defenseDeBase + defenseParNiveau * niveauDe(TEMPLE);
}

// Pourquoi on ne peut pas bénir maintenant (texte), ou null.
export function raisonDeNePasBenir() {
  if (niveauDe(TEMPLE) <= 0) return texte(ZONE, 'temple.benir.ruine');
  if (gestes().benediction?.jour === jourDeJeu()) return texte(ZONE, 'temple.benir.deja');
  if (estNuit()) return texte(ZONE, 'temple.benir.nuit');
  return null;
}

// La défense que la bénédiction ajoute à la nuit de ce jour de jeu (0 si ce jour n'a pas été béni).
export function benedictionDeLaNuit(jour = jourDeJeu()) {
  const benediction = gestes()?.benediction;
  return benediction?.jour === jour ? benediction.valeur : 0;
}

// La ligne du rapport de nuit qui dit ce que la bénédiction a apporté, ou null (lue par socle/interface, alerte.js).
export function ligneDeLaBenediction(jour) {
  const n = benedictionDeLaNuit(jour);
  return n > 0 ? texte(ZONE, 'temple.benediction.rapport', { n }) : null;
}

// Bénir : un geste commun (joué chez le meneur d'une partie commune).
export const benir = gesteCommun('ville.benir', () => {
  if (raisonDeNePasBenir()) return false;
  const valeur = valeurDeLaBenediction();
  gestes().benediction = { jour: jourDeJeu(), valeur };
  afficherMessage(ZONE, 'temple.benediction.faite', { n: valeur });
  return true;
}, { unique: true, raison: raisonDeNePasBenir });

// À appeler une fois, au démarrage, avec le module de la guerre (pas d'import : la guerre lit déjà la ville). Branche aussi
// la pièce du manoir et l'hôpital (V3-PA6), au même moment que la taverne : le rendu est alors chargé.
export function brancherLeTempleEtLHopital(guerre) {
  guerre.declarerContribution('defense', () => bonusEnSiege() + benedictionDeLaNuit());
  brancherLHopital(guerre);
  brancherLaPieceDuManoir();
}
