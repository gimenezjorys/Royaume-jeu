// Commandes de clients (document §3.3, question A7 ; V3-R4, C-P9) : 5 à 6 commandes visibles, chacune demande 1 à 3
// produits parmi ceux dont le bâtiment est rénové, en quantité qui suit le niveau de ce bâtiment, et paie en or et en
// réputation. Toujours une commande faisable tout de suite et une plus ambitieuse ; chacune échoit après des heures de
// jeu ; une remplaçante arrive dès qu'une part. On peut en refuser une par période du marché (heure réelle).
// Chiffres : data/tycoon/equilibrage.json, clé commandes. Rangs et piste du jour : rangs.js, piste.js.
// Événements émis : commande_arrivee, commande_remplie, commande_refusee, commande_echue.

import { emettre, lireDonnees, montrerUnePub, numeroDuJour, pubPossible, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { ajouter, ficheRessource, payer, peutPayer, plafond, quantite } from '../socle/economie/economie.js';
import { ZONE, partie } from './etat.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';
import { compterUneLivraison } from './piste.js';
import { ajouterDeLaReputation, rangActuel } from './rangs.js';
import { periodeDuMarche } from './marche.js';

function reglages() {
  return lireDonnees(ZONE).commandes;
}

function etat() {
  return partie().commandes;
}

function entierEntre(min, max, aleatoire) {
  return min + Math.floor(aleatoire() * (max - min + 1));
}

// La réputation fait grossir la commande spéciale du marché (marche.js), jusqu'à un maximum ; plus celles du tableau.
export function facteurDeTaille() {
  const { tailleDesCommandesParPoint, tailleDesCommandesMax } = lireDonnees(ZONE).reputation;
  return Math.min(tailleDesCommandesMax, 1 + partie().reputation * tailleDesCommandesParPoint);
}

function niveauDe(idBatiment) {
  return partie().batiments[idBatiment]?.niveau ?? 0;
}

function fichesDesProduits() {
  return Object.entries(reglages().produits).filter(([id]) => !id.startsWith('_'));
}

// Les produits que les clients peuvent commander : ceux dont le bâtiment est rénové (au niveau de la fabrication).
export function produitsCommandables() {
  return fichesDesProduits().filter(([, fiche]) => niveauDe(fiche.batiment) >= (fiche.niveauMin ?? 1)).map(([id]) => id);
}

function melanger(liste, aleatoire) {
  return [...liste].sort(() => aleatoire() - 0.5);
}

// Combien d'un produit, selon le niveau du bâtiment qui le fait, au plus une part du stock maximum.
// La commande spéciale du marché (marche.js) : fois × le plus gros lot du produit, grossi par le niveau de son bâtiment
// comme une commande du tableau et par la réputation ; jamais plus que l'entrepôt ne peut contenir.
export function quantiteDeLaSpeciale(idRessource, fois) {
  const { max, parNiveau, batiment } = reglages().produits[idRessource];
  const brut = max * fois * (1 + parNiveau * Math.max(0, niveauDe(batiment) - 1)) * facteurDeTaille();
  return Math.max(1, Math.min(Math.round(brut), Math.floor(plafond(idRessource))));
}

function quantiteDe(idRessource, facteur, aleatoire) {
  const { min, max, parNiveau, batiment } = reglages().produits[idRessource];
  const brut = entierEntre(min, max, aleatoire) * (1 + parNiveau * Math.max(0, niveauDe(batiment) - 1)) * facteur;
  return Math.max(1, Math.min(Math.round(brut), Math.floor(plafond(idRessource) * reglages().partDuPlafond)));
}

// Une demande faisable tout de suite : un produit qu'on a, au plus ce qu'on a ; null si le stock n'a aucun produit.
function demandeFacile(aleatoire) {
  const enStock = melanger(produitsCommandables(), aleatoire).find((id) => quantite(id) >= 1);
  if (!enStock) return null;
  return { [enStock]: Math.min(quantiteDe(enStock, 1, aleatoire), Math.floor(quantite(enStock))) };
}

// 1 à 3 produits différents (au moins produitsMin pour une ambitieuse, s'il y en a assez).
function demandeTiree(facteur, minimum, aleatoire) {
  const produits = produitsCommandables();
  const maximum = Math.min(reglages().produitsMaxParCommande, produits.length);
  const nombre = entierEntre(Math.min(minimum, maximum), maximum, aleatoire);
  return Object.fromEntries(melanger(produits, aleatoire).slice(0, nombre).map((id) => [id, quantiteDe(id, facteur, aleatoire)]));
}

// Le bois et la pierre en plus d'une des premières commandes de la partie (son numéro), ou null.
function bonusDeLaCommande(numero) {
  return reglages().bonusDesPremieres?.lots[numero - 1] ?? null;
}

// La sorte de la prochaine commande : facile si aucune au tableau n'est faisable (et que le stock a de quoi), ambitieuse si aucune ne l'est
// (dès deux commandes au tableau : jamais pour la première d'une partie), normale sinon.
function sorteVoulue(liste) {
  const rienDeFaisable = !liste.some((commande) => peutPayer(commande.demande));
  if (rienDeFaisable && produitsCommandables().some((id) => quantite(id) >= 1)) return 'facile';
  if (liste.length >= 2 && !liste.some((commande) => commande.sorte === 'ambitieuse')) return 'ambitieuse';
  return 'normale';
}

// Fabrique une commande : { id, sorte, demande: { idRessource: nombre }, or, reputation, bonus (un lot ou null), echeance }.
export function fabriquerCommande(aleatoire = Math.random, sorte = 'normale') {
  const { primeDePrix, reputationParProduit, ambitieuse, echeanceSecondes } = reglages();
  const grande = sorte === 'ambitieuse';
  const facile = sorte === 'facile' ? demandeFacile(aleatoire) : null;
  const demande = facile ?? demandeTiree(grande ? ambitieuse.facteur : 1, grande ? ambitieuse.produitsMin : 1, aleatoire);
  const valeur = Object.entries(demande).reduce((somme, [id, n]) => somme + n * ficheRessource(id).valeur, 0);
  const prime = primeDePrix * (grande ? ambitieuse.primeEnPlus : 1) * (1 + rangActuel().prix);
  etat().numero += 1;
  const numero = etat().numero;
  const reputation = Object.keys(demande).length * reputationParProduit * (grande ? ambitieuse.reputationFois : 1);
  return { id: numero, sorte: facile ? 'facile' : sorte === 'facile' ? 'normale' : sorte, demande, or: Math.round(valeur * prime), reputation, bonus: bonusDeLaCommande(numero), echeance: tempsDeJeu() + echeanceSecondes, doublee: false };
}

// Secondes de jeu avant la commande qui suit celle-ci (son numéro) : plus court pour les premières de la partie.
export function intervalleApres(numero) {
  const { intervalleSecondes, auDebut } = reglages();
  return auDebut && numero < auDebut.commandes ? auDebut.intervalleSecondes : intervalleSecondes;
}

// Le nombre de commandes au tableau quand il est plein : celui des données, plus ce que le rang ouvre.
export function placesDuTableau() {
  return reglages().visiblesMax + rangActuel().commandesEnPlus;
}

function ajouterUneCommande() {
  if (!produitsCommandables().length) return;
  const commande = fabriquerCommande(Math.random, sorteVoulue(etat().liste));
  etat().liste.push(commande);
  emettre('commande_arrivee', { id: commande.id });
}

// Les premières commandes d'une partie neuve.
export function poserLesCommandesDeDepart() {
  while (etat().liste.length < reglages().visiblesAuDepart) ajouterUneCommande();
}

// Les commandes échues quittent le tableau (une commande d'avant V3-R4 reçoit son échéance à son premier tic).
function retirerLesEchues() {
  const maintenant = tempsDeJeu();
  for (const commande of [...etat().liste]) {
    commande.echeance ??= maintenant + reglages().echeanceSecondes;
    if (commande.echeance > maintenant) continue;
    retirerDuTableau(commande.id);
    emettre('commande_echue', { id: commande.id });
    ajouterUneCommande();
  }
}

// À chaque tic : les échues partent, puis une nouvelle commande à intervalle fixe, tant que le tableau n'est pas plein.
export function avancerLesCommandes(secondes) {
  retirerLesEchues();
  if (etat().liste.length >= placesDuTableau()) return;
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
  return etat().liste.length >= placesDuTableau() ? null : Math.max(0, etat().prochaineDans);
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

// L'or que paie la commande : doublé par une pub regardée (portail).
export function orDeLaCommande(commande) {
  return commande.doublee ? commande.or * reglages().pub.fois : commande.or;
}

// Livre la commande : les produits quittent le stock, l'or, la réputation et le bonus éventuel arrivent, la piste du
// jour avance, et une remplaçante arrive.
function jouerRemplirCommande(idCommande) {
  const commande = trouver(idCommande);
  if (!commande || !payer(commande.demande)) return false;
  retirerDuTableau(idCommande);
  const or = orDeLaCommande(commande);
  ajouter('or', or);
  for (const [idRessource, nombre] of Object.entries(commande.bonus ?? {})) ajouter(idRessource, nombre);
  ajouterDeLaReputation(commande.reputation);
  compterUneLivraison();
  emettre('commande_remplie', { id: commande.id, or, reputation: commande.reputation });
  ajouterUneCommande();
  return true;
}

// Les refus se comptent par période du marché (heure réelle, V3-R1 : C-D9), comme ses prix et sa commande spéciale.
function refusFaitsAujourdhui() {
  return etat().jourDuRefus === periodeDuMarche() ? etat().refusDuJour : 0;
}

export function peutRefuser() {
  return refusFaitsAujourdhui() < reglages().refusGratuitsParJour;
}

// Refuse une commande : elle quitte le tableau sans rien coûter, dans la limite des refus gratuits du jour.
function jouerRefuserCommande(idCommande) {
  if (!trouver(idCommande) || !peutRefuser()) return false;
  etat().refusDuJour = refusFaitsAujourdhui() + 1;
  etat().jourDuRefus = periodeDuMarche();
  retirerDuTableau(idCommande);
  emettre('commande_refusee', { id: idCommande });
  ajouterUneCommande();
  return true;
}

// ----- La pub choisie (décision 17) : sur un portail, doubler l'or d'une commande contre une pub récompensée -----

function pubsDuJour() {
  if (etat().pubs?.jour !== numeroDuJour()) etat().pubs = { jour: numeroDuJour(), vues: 0 };
  return etat().pubs;
}

// Vrai si le bouton « Doubler » se montre pour cette commande : jamais hors portail.
export function peutDoubler(idCommande) {
  const commande = trouver(idCommande);
  return pubPossible() && Boolean(commande) && !commande.doublee && pubsDuJour().vues < reglages().pub.parJour;
}

function jouerDoublerCommande(idCommande) {
  const commande = trouver(idCommande);
  if (!commande || commande.doublee) return false;
  commande.doublee = true;
  pubsDuJour().vues += 1;
  return true;
}

// Montre la pub ; vue jusqu'au bout, la commande paiera son or doublé. Renvoie vrai si c'est fait.
export async function doublerAvecUnePub(idCommande) {
  if (!peutDoubler(idCommande)) return false;
  if (!(await montrerUnePub('rewarded'))) return false;
  return Boolean(faire('tycoon.doublerCommande', idCommande));
}
declarerGeste('tycoon.doublerCommande', jouerDoublerCommande, { unique: true, raison: () => texte(ZONE, 'refus.commande') });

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
