// Commandes de clients (document §3.3, question A7) : quelques commandes visibles, chacune demande 1 à 3 produits
// parmi ceux que le joueur sait déjà faire (blé, puis farine, pain, outils)
// et paie en or et en réputation. Une nouvelle arrive à intervalle fixe tant qu'il reste une place.
// On peut en refuser une par jour de jeu. Chiffres : data/tycoon/equilibrage.json, clé commandes.
// Événements émis : commande_arrivee, commande_remplie, commande_refusee.

import { emettre, jourDeJeu, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { ajouter, ficheRessource, payer, peutPayer, ressourcesVues } from '../socle/economie/economie.js';
import { ZONE, partie } from './etat.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

function reglages() {
  return lireDonnees(ZONE).commandes;
}

function etat() {
  return partie().commandes;
}

function entierEntre(min, max, aleatoire) {
  return min + Math.floor(aleatoire() * (max - min + 1));
}

// La réputation fait grossir les commandes, jusqu'à un maximum.
export function facteurDeTaille() {
  const { tailleDesCommandesParPoint, tailleDesCommandesMax } = lireDonnees(ZONE).reputation;
  return Math.min(tailleDesCommandesMax, 1 + partie().reputation * tailleDesCommandesParPoint);
}

// Les produits que les clients peuvent commander : ceux des données que le joueur a déjà eus.
export function produitsCommandables() {
  const { produits } = reglages();
  return ressourcesVues().map((fiche) => fiche.id).filter((id) => produits[id]);
}

// Tire 1 à 3 produits différents parmi ceux que les clients commandent.
function tirerLesProduits(aleatoire) {
  const { produitsMaxParCommande } = reglages();
  const produits = produitsCommandables();
  const melange = [...produits].sort(() => aleatoire() - 0.5);
  return melange.slice(0, entierEntre(1, Math.min(produitsMaxParCommande, produits.length), aleatoire));
}

// Le bois et la pierre en plus d'une des premières commandes de la partie (son numéro), ou null.
function bonusDeLaCommande(numero) {
  return reglages().bonusDesPremieres?.lots[numero - 1] ?? null;
}

// Fabrique une commande : { id, demande: { idRessource: nombre }, or, reputation, bonus (un lot ou null) }.
export function fabriquerCommande(aleatoire = Math.random) {
  const { produits, primeDePrix, reputationParProduit } = reglages();
  const demande = {};
  let valeur = 0;
  for (const idRessource of tirerLesProduits(aleatoire)) {
    const { min, max } = produits[idRessource];
    demande[idRessource] = Math.round(entierEntre(min, max, aleatoire) * facteurDeTaille());
    valeur += demande[idRessource] * ficheRessource(idRessource).valeur;
  }
  etat().numero += 1;
  const numero = etat().numero;
  return { id: numero, demande, or: Math.round(valeur * primeDePrix), reputation: Object.keys(demande).length * reputationParProduit, bonus: bonusDeLaCommande(numero) };
}

// Secondes de jeu avant la commande qui suit celle-ci (son numéro) : plus court pour les premières de la partie.
export function intervalleApres(numero) {
  const { intervalleSecondes, auDebut } = reglages();
  return auDebut && numero < auDebut.commandes ? auDebut.intervalleSecondes : intervalleSecondes;
}

function ajouterUneCommande() {
  const commande = fabriquerCommande();
  etat().liste.push(commande);
  emettre('commande_arrivee', { id: commande.id });
}

// Les premières commandes d'une partie neuve.
export function poserLesCommandesDeDepart() {
  while (etat().liste.length < reglages().visiblesAuDepart) ajouterUneCommande();
}

// À chaque tic : une nouvelle commande à intervalle fixe, tant que le tableau n'est pas plein.
export function avancerLesCommandes(secondes) {
  if (etat().liste.length >= reglages().visiblesMax) return;
  etat().prochaineDans -= secondes;
  if (etat().prochaineDans > 0) return;
  etat().prochaineDans = intervalleApres(etat().numero + 1);
  ajouterUneCommande();
}

export function commandesVisibles() {
  return etat().liste;
}

// Secondes de jeu avant la prochaine commande, ou null si le tableau est plein.
export function secondesAvantLaProchaine() {
  return etat().liste.length >= reglages().visiblesMax ? null : Math.max(0, etat().prochaineDans);
}

function trouver(idCommande) {
  return etat().liste.find((commande) => commande.id === idCommande);
}

function retirerDuTableau(idCommande) {
  etat().liste = etat().liste.filter((commande) => commande.id !== idCommande);
}

export function peutRemplir(idCommande) {
  const commande = trouver(idCommande);
  return Boolean(commande) && peutPayer(commande.demande);
}

// Livre la commande : les produits quittent le stock, l'or, la réputation et le bonus éventuel arrivent.
function jouerRemplirCommande(idCommande) {
  const commande = trouver(idCommande);
  if (!commande || !payer(commande.demande)) return false;
  retirerDuTableau(idCommande);
  ajouter('or', commande.or);
  for (const [idRessource, nombre] of Object.entries(commande.bonus ?? {})) ajouter(idRessource, nombre);
  partie().reputation += commande.reputation;
  emettre('commande_remplie', { id: commande.id, or: commande.or, reputation: commande.reputation });
  return true;
}

function refusFaitsAujourdhui() {
  return etat().jourDuRefus === jourDeJeu() ? etat().refusDuJour : 0;
}

export function peutRefuser() {
  return refusFaitsAujourdhui() < reglages().refusGratuitsParJour;
}

// Refuse une commande : elle quitte le tableau sans rien coûter, dans la limite des refus gratuits du jour.
function jouerRefuserCommande(idCommande) {
  if (!trouver(idCommande) || !peutRefuser()) return false;
  etat().refusDuJour = refusFaitsAujourdhui() + 1;
  etat().jourDuRefus = jourDeJeu();
  retirerDuTableau(idCommande);
  emettre('commande_refusee', { id: idCommande });
  return true;
}

export function reputation() {
  return partie().reputation;
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function remplirCommande(...args) {
  return faire('tycoon.remplirCommande', ...args);
}
declarerGeste('tycoon.remplirCommande', jouerRemplirCommande, { unique: true, raison: () => texte(ZONE, 'refus.commande') });

export function refuserCommande(...args) {
  return faire('tycoon.refuserCommande', ...args);
}
declarerGeste('tycoon.refuserCommande', jouerRefuserCommande, { unique: true, raison: () => texte(ZONE, 'refus.commande.refus') });
