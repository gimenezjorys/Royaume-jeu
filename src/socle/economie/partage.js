// Économie partagée du village à plusieurs (phase 5, document §3.6 ; B16 : recommandation A, village partagé en
// coopération). Tous les joueurs d'un village utilisent le même stock : chaque changement du stock fait ici
// (ressource_changee) devient une opération { joueur, id, variation, numero }, envoyée par paquets aux autres joueurs ;
// les opérations reçues sont appliquées au stock local (sans être renvoyées). On compte aussi ce que chaque joueur
// a fait entrer et sortir du stock (contributions), pour l'écran du village et les votes de la ville.
// Le transport (serveur et comptes, socle/noyau de Paulin) n'existe pas encore : sans transport, rien ne part et le
// jeu reste en solo. Réglages : data/socle/economie/equilibrage.json, clé partage.
// État : etat.socle.economie.partage ({ numero, contributions: { idJoueur: { gagne: {}, depense: {} } } }).
// Événements émis : operations_recues.

import { ecouter, emettre, lireDonnees, partieDe, pseudoConnecte, surChaqueTic } from '../noyau/noyau.js';
import { ajouter, quantite, retirer } from './stock.js';

const ZONE = 'socle/economie';

let transport = null;
let enAttente = [];
let depuisLEnvoi = 0;
let appliquant = false; // vrai pendant qu'on applique une opération reçue : elle n'est ni comptée deux fois ni renvoyée

function reglages() {
  return lireDonnees(ZONE).partage;
}

export function partageNeuf() {
  return { numero: 0, contributions: {} };
}

function partage() {
  const economie = partieDe(ZONE);
  if (!economie.partage) economie.partage = partageNeuf();
  return economie.partage;
}

// Le joueur de ce téléphone : son pseudo s'il est connecté au serveur du village, sinon le joueur par défaut (solo).
export function joueurLocal() {
  return pseudoConnecte() || lireDonnees(ZONE).partage.joueurParDefaut;
}

function noter(joueur, id, variation) {
  if (!variation) return;
  const contributions = partage().contributions;
  const fiche = contributions[joueur] || (contributions[joueur] = { gagne: {}, depense: {} });
  const sens = variation > 0 ? fiche.gagne : fiche.depense;
  sens[id] = (sens[id] || 0) + Math.abs(variation);
}

// Un changement du stock fait sur ce téléphone : compté, et mis en attente d'envoi s'il y a un transport.
function surUnChangement({ id, variation }) {
  if (appliquant || !variation) return;
  noter(joueurLocal(), id, variation);
  if (!transport) return;
  partage().numero += 1;
  enAttente.push({ joueur: joueurLocal(), id, variation, numero: partage().numero });
}

// Envoie les opérations en attente, par paquets, toutes les secondesEntreEnvois de jeu.
function envoyer(secondes) {
  depuisLEnvoi += secondes;
  if (!transport || !enAttente.length || depuisLEnvoi < reglages().secondesEntreEnvois) return;
  depuisLEnvoi = 0;
  const paquet = enAttente.splice(0, reglages().operationsParPaquet);
  transport.envoyer(paquet);
}

// Applique une opération d'un autre joueur au stock local. Une sortie plus grande que le stock ne prend que ce qui reste.
// Renvoie la variation vraiment appliquée.
function appliquer({ joueur, id, variation }) {
  appliquant = true;
  try {
    if (variation > 0) return ajouter(id, variation);
    const possible = Math.min(-variation, quantite(id));
    return possible > 0 && retirer(id, possible) ? -possible : 0;
  } finally {
    appliquant = false;
  }
}

// Une opération reçue qu'on peut appliquer : une ressource connue du jeu, un changement entier et raisonnable
// (variationMax, data/socle/economie). Le serveur filtre déjà ; le téléphone ne fait confiance à personne.
function operationAcceptable(operation) {
  if (!operation || typeof operation.id !== 'string' || operation.joueur === joueurLocal()) return false;
  const fiche = lireDonnees(ZONE).ressources[operation.id];
  if (!fiche || operation.id.startsWith('_')) return false;
  const { variation } = operation;
  return Number.isFinite(variation) && variation !== 0 && Math.abs(variation) <= reglages().variationMax;
}

// Les opérations reçues des autres joueurs (celles de ce téléphone sont ignorées). Renvoie ce qui a changé { id: variation }.
// Une opération refusée est sautée, les suivantes s'appliquent quand même.
export function appliquerLesOperations(operations) {
  const total = {};
  for (const operation of Array.isArray(operations) ? operations : []) {
    if (!operationAcceptable(operation)) continue;
    const appliquee = appliquer(operation);
    noter(operation.joueur, operation.id, appliquee);
    if (appliquee) total[operation.id] = (total[operation.id] || 0) + appliquee;
  }
  if (Object.keys(total).length) emettre('operations_recues', { total });
  return total;
}

// Le serveur (socle/noyau) déclare comment envoyer un paquet d'opérations et comment recevoir ceux des autres :
// { envoyer(operations), recevoir(fonction) } ; recevoir renvoie une fonction qui arrête l'écoute.
// Renvoie une fonction qui retire le transport (retour au solo). Un seul transport à la fois.
export function declarerTransport(nouveau) {
  retirerLeTransport();
  transport = nouveau;
  const arreter = nouveau.recevoir?.(appliquerLesOperations);
  transport.arreter = typeof arreter === 'function' ? arreter : null;
  return retirerLeTransport;
}

function retirerLeTransport() {
  transport?.arreter?.();
  transport = null;
  enAttente = [];
}

export function villagePartage() {
  return transport !== null;
}

// Ce que chaque joueur a fait entrer et sortir du stock : [{ joueur, gagne, depense }], le joueur local en premier.
export function contributions() {
  const toutes = Object.entries(partage().contributions).map(([joueur, { gagne, depense }]) => ({ joueur, gagne: { ...gagne }, depense: { ...depense } }));
  return toutes.sort((a, b) => (b.joueur === joueurLocal()) - (a.joueur === joueurLocal()));
}

export function operationsEnAttente() {
  return enAttente.length;
}

export function brancherLePartage() {
  ecouter('ressource_changee', surUnChangement);
  surChaqueTic(envoyer);
}
