// Les rangs de marchand (V3-R4, C-P11) : la réputation se lit en rangs, chacun avec ce qu'il ouvre (une place de plus au
// tableau des commandes, des clients riches plus fréquents au magasin, un meilleur prix des commandes). Une attaque de
// nuit repoussée donne de la réputation (conception 1, boucle 5). Chiffres : data/tycoon, clés rangs et reputation.
// Événement émis : rang_de_marchand (quand un nouveau rang est atteint).

import { ecouter, emettre, lireDonnees } from '../socle/noyau/noyau.js';
import { ZONE, partie } from './etat.js';

function liste() {
  return lireDonnees(ZONE).rangs.liste;
}

// L'indice du rang pour cette réputation (0 : le premier).
function indiceDuRang(points) {
  let indice = 0;
  liste().forEach((rang, i) => { if (points >= rang.reputation) indice = i; });
  return indice;
}

// Le rang du joueur : { id, reputation (son seuil), commandesEnPlus, clientsRiches, prix, numero (1 = le premier) }.
export function rangActuel() {
  const indice = indiceDuRang(partie()?.reputation ?? 0);
  return { ...liste()[indice], numero: indice + 1 };
}

// Le rang suivant (même forme), ou null au plus haut.
export function rangSuivant() {
  const suivant = liste()[indiceDuRang(partie()?.reputation ?? 0) + 1];
  return suivant ? { ...suivant, numero: indiceDuRang(partie().reputation) + 2 } : null;
}

// La part des clients riches au magasin que donne le rang (0 à 1) : clients.js (V3-R3) la lit.
export function partDesClientsRiches() {
  return rangActuel().clientsRiches;
}

// Ajoute de la réputation, et annonce un nouveau rang s'il est atteint.
export function ajouterDeLaReputation(points) {
  if (!(points > 0)) return;
  const avant = indiceDuRang(partie().reputation);
  partie().reputation += points;
  const apres = indiceDuRang(partie().reputation);
  if (apres > avant) emettre('rang_de_marchand', { rang: liste()[apres].id, numero: apres + 1, reputation: partie().reputation });
}

// Une attaque de nuit repoussée fait parler du marchand : de la réputation.
function attaqueTerminee({ issue }) {
  if (issue === 'victoire') ajouterDeLaReputation(lireDonnees(ZONE).reputation.parAttaqueRepoussee);
}

ecouter('attaque_terminee', attaqueTerminee);
