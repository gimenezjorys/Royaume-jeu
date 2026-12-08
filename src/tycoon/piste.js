// La piste des livraisons du jour (V3-R4, C-P10) : chaque commande livrée avance une jauge, remise à zéro au jour réel ;
// trois paliers donnent chacun une récompense qui existe déjà (or, accélérateur, gemmes), à réclamer une fois.
// Chiffres : data/tycoon, clé piste. État : etat.tycoon.commandes.piste ({ jour, livraisons, pris: [indices] }).

import { lireDonnees, numeroDuJour, texte } from '../socle/noyau/noyau.js';
import { ajouter, ajouterAccelerateur, crediterDesGemmes } from '../socle/economie/economie.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';
import { ZONE, partie } from './etat.js';

export function paliersDeLaPiste() {
  return lireDonnees(ZONE).piste.paliers;
}

// La piste du jour réel (une piste d'hier repart de zéro).
function piste() {
  const commandes = partie().commandes;
  if (commandes.piste?.jour !== numeroDuJour()) commandes.piste = { jour: numeroDuJour(), livraisons: 0, pris: [] };
  return commandes.piste;
}

export function livraisonsDuJour() {
  return piste().livraisons;
}

export function compterUneLivraison() {
  piste().livraisons += 1;
}

export function palierPris(indice) {
  return piste().pris.includes(indice);
}

export function palierPret(indice) {
  const palier = paliersDeLaPiste()[indice];
  return Boolean(palier) && !palierPris(indice) && piste().livraisons >= palier.livraisons;
}

// Ce que donne un palier : { or } , { accelerateur: { minutes, nombre } } ou { gemmes }.
export function recompenseDuPalier(indice) {
  const { or, orParNiveauDuMagasin, accelerateur, gemmes } = paliersDeLaPiste()[indice];
  if (accelerateur) return { accelerateur };
  if (gemmes) return { gemmes };
  return { or: (or ?? 0) + (orParNiveauDuMagasin ?? 0) * (partie().batiments.magasin?.niveau ?? 1) };
}

function jouerReclamer(indice) {
  if (!palierPret(indice)) return false;
  const { or, accelerateur, gemmes } = recompenseDuPalier(indice);
  if (or) ajouter('or', or);
  if (accelerateur) ajouterAccelerateur(accelerateur.minutes, accelerateur.nombre);
  if (gemmes) crediterDesGemmes(gemmes, 'piste_des_commandes');
  piste().pris.push(indice);
  return true;
}

export function reclamerUnPalier(indice) {
  return faire('tycoon.reclamerPalier', indice);
}
declarerGeste('tycoon.reclamerPalier', jouerReclamer, { unique: true, raison: () => texte(ZONE, 'refus.piste') });
