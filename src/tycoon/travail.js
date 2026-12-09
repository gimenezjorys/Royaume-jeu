// Travail à la main (document §3.2) : chaque action faite par le personnage dans un bâtiment ajoute quelques secondes
// de bonus sur la production de tout son quartier (V3-R1, C-P5 : un geste dans un bâtiment, 2 minutes partout).
// C'est un coup de pouce, jamais une obligation. V4-J4 : se tenir à un poste de la pièce, c'est y travailler ; le bonus
// tient tant qu'on y reste, et retombe quelques secondes après (secondesAuPoste) : le rythme revient.
// Chiffres : data/tycoon/equilibrage.json, clé travailALaMain.

import { lireDonnees, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { ZONE, batiment, ficheDe, fiches } from './etat.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

function reglages() {
  return lireDonnees(ZONE).travailALaMain;
}

// Secondes de bonus qui restent sur ce bâtiment.
export function bonusDeTravail(idBatiment) {
  return Math.max(0, batiment(idBatiment).bonusJusqua - tempsDeJeu());
}

// Ce qui multiplie la production du bâtiment tant que le bonus dure.
export function facteurDeTravail(idBatiment) {
  return bonusDeTravail(idBatiment) > 0 ? 1 + reglages().bonus : 1;
}

// Le facteur de production quand le joueur travaille lui-même (× 2 avec un bonus de 1), pour la fiche du bâtiment.
export function facteurAvecToi() {
  return 1 + reglages().bonus;
}

// Où en est le bonus, de 0 à 1 (1 : tout juste prolongé), pour la barre de la pastille.
export function partDuBonus(idBatiment) {
  return Math.min(1, bonusDeTravail(idBatiment) / reglages().secondesMax);
}

// Une action à la main : le bonus de chaque bâtiment du même quartier s'allonge, sans dépasser le maximum.
function jouerCompterUnTravail(idBatiment) {
  const { secondesParAction, secondesMax } = reglages();
  const quartier = ficheDe(idBatiment).quartier;
  for (const { id } of fiches().filter((fiche) => fiche.quartier === quartier)) {
    batiment(id).bonusJusqua = tempsDeJeu() + Math.min(secondesMax, bonusDeTravail(id) + secondesParAction);
  }
}

// Le texte du bonus en cours pour l'habillage de l'intérieur (« Tu travailles : +100 % »), ou null s'il n'y en a pas.
export function texteDuBonus(idBatiment) {
  const reste = bonusDeTravail(idBatiment);
  if (reste <= 0) return null;
  return texte(ZONE, 'travail.bonus', { n: Math.round(reglages().bonus * 100) });
}

// Travailler à un poste de la pièce (V4-J4) : le bonus de ce bâtiment tient encore secondesAuPoste, sans rien retirer
// d'un bonus plus long déjà gagné.
function jouerTravaillerAuPoste(idBatiment) {
  const etat = batiment(idBatiment);
  etat.bonusJusqua = Math.max(etat.bonusJusqua || 0, tempsDeJeu() + reglages().secondesAuPoste);
  return true;
}
declarerGeste('tycoon.travaillerAuPoste', jouerTravaillerAuPoste);

export function travaillerAuPoste(idBatiment) {
  return faire('tycoon.travaillerAuPoste', idBatiment);
}

// Partie commune (phase 9, mission Romain 9-1) : le bonus de travail est dans l'état commun, il passe par agir.
export function compterUnTravail(...args) {
  return faire('tycoon.travailler', ...args);
}
declarerGeste('tycoon.travailler', (idBatiment) => { jouerCompterUnTravail(idBatiment); return true; });
