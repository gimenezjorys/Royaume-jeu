// L'horloge unique du jeu : tout le temps de jeu passe par ici, ce qui permet de l'accélérer en test.
// Le temps avance par petits pas de durée fixe (les tics). Le temps écoulé est rangé dans l'état, pour être sauvegardé.
// Une journée de jeu = un jour puis une nuit ; l'horloge prévient quand l'un ou l'autre commence.
// Chiffres : data/socle/noyau/equilibrage.json, clés horloge et cycle.
// Phase 9 (mission Paulin 9-1) : dans une partie commune, seul le meneur fait avancer le temps (jeMene) ; chez un
// suiveur, l'heure arrive avec l'état du meneur (etat_synchronise), et les images du navigateur battent quand même.

import { maintenant } from './calendrier.js';
import { ecouter, emettre } from './diffusion.js';
import { lireDonnees } from './donnees.js';
import { declarerPartieNeuve, partieDe } from './etat.js';
import { joueurNeuf } from './joueur.js';
import { livreNeuf } from './livreNeuf.js';
import { noter } from './journal.js';
import { jeMene } from './meneur.js';

const ZONE = 'socle/noyau';
const MILLISECONDES_PAR_SECONDE = 1000;

const abonnes = new Set();
const raisonsDePause = new Set();
let facteur = 1;
let enAttente = 0; // temps de jeu pas encore écoulé, plus court qu'un tic
let derniereImage = null;
let enMarche = false;
let nuitConnue = null; // jour ou nuit au tic précédent ; null tant qu'on ne sait pas (partie tout juste chargée)

// La partie du noyau : le temps de jeu écoulé, et ce dont la sauvegarde a besoin (sauvegarde.js) :
// la date de création, la date de la dernière écriture, l'absence dont les gains n'ont pas encore été récupérés, et la
// part de cette absence que les zones ont déjà rattrapée (phase 7, mission Paulin 3) ; le personnage du joueur et le nom
// du royaume (phase 8, mission Paulin 2 : joueur.js).
declarerPartieNeuve(ZONE, () => ({ tempsDeJeu: 0, creeLe: maintenant(), vueLe: maintenant(), absenceSecondes: 0, absenceRattrapee: 0, joueur: joueurNeuf(), livre: livreNeuf() }));

// Secondes de jeu écoulées depuis le début de la partie.
export function tempsDeJeu() {
  return partieDe(ZONE).tempsDeJeu;
}

function cycle() {
  return lireDonnees(ZONE).cycle;
}

// Durée d'une journée de jeu (jour puis nuit), en secondes de jeu.
export function dureeDUneJournee() {
  return cycle().jourSecondes + cycle().nuitSecondes;
}

// Secondes de jeu écoulées depuis le matin de la journée en cours.
function secondesDepuisLeMatin() {
  return tempsDeJeu() % dureeDUneJournee();
}

// La journée commence par le jour et finit par la nuit.
export function estNuit() {
  return secondesDepuisLeMatin() >= cycle().jourSecondes;
}

// Numéro du jour de jeu, à partir de 1. Il augmente à chaque matin.
export function jourDeJeu() {
  return 1 + Math.floor(tempsDeJeu() / dureeDUneJournee());
}

// Secondes de jeu avant la nuit (pendant le jour) ou avant le matin (pendant la nuit).
export function secondesAvantChangement() {
  return (estNuit() ? dureeDUneJournee() : cycle().jourSecondes) - secondesDepuisLeMatin();
}

// Appelle la fonction à chaque tic, avec la durée du tic en secondes de jeu. Renvoie une fonction qui l'arrête.
export function surChaqueTic(fonction) {
  abonnes.add(fonction);
  return () => abonnes.delete(fonction);
}

// Change la vitesse du temps (1 = normale, 10 = dix fois plus vite, 0 = arrêté) et renvoie la vitesse en cours.
export function vitesseDuTemps(nouveauFacteur) {
  if (nouveauFacteur === undefined) return facteur;
  if (!Number.isFinite(nouveauFacteur) || nouveauFacteur < 0) throw new Error(`vitesse du temps refusée : ${nouveauFacteur}`);
  facteur = nouveauFacteur;
  return facteur;
}

// Arrête le temps pour une raison donnée ('menu', 'reglages'…). Repris de Fort Boutique : le temps ne repart
// que quand toutes les raisons sont levées, donc un menu ne relance pas le temps qu'un autre a arrêté.
export function mettreEnPause(raison) {
  raisonsDePause.add(raison);
}

export function reprendre(raison) {
  raisonsDePause.delete(raison);
}

export function estEnPause() {
  return raisonsDePause.size > 0;
}

function appeler(fonction, pasSecondes) {
  try {
    fonction(pasSecondes);
  } catch (erreur) {
    console.error('fonction de tic en erreur', erreur);
    noter('fonction de tic en erreur', erreur?.message ?? String(erreur));
  }
}

// Prévient les zones quand la nuit tombe ou que le jour se lève.
function annoncerJourOuNuit() {
  const nuit = estNuit();
  if (nuitConnue !== null && nuit !== nuitConnue) emettre(nuit ? 'nuit_commencee' : 'jour_commence', { jour: jourDeJeu() });
  nuitConnue = nuit;
}

function faireUnTic(pasSecondes) {
  partieDe(ZONE).tempsDeJeu += pasSecondes;
  annoncerJourOuNuit();
  for (const fonction of [...abonnes]) appeler(fonction, pasSecondes);
}

// Fait avancer le jeu du temps réel écoulé, multiplié par la vitesse.
function avancer(secondesReelles) {
  const { pasSecondes, ticsMaxParImage } = lireDonnees(ZONE).horloge;
  enAttente += secondesReelles * facteur;
  let tics = 0;
  while (enAttente >= pasSecondes && tics < ticsMaxParImage) {
    enAttente -= pasSecondes;
    tics++;
    faireUnTic(pasSecondes);
  }
  // Trop de retard : on l'abandonne plutôt que de figer l'écran.
  if (tics === ticsMaxParImage) enAttente = 0;
}

// Le battement de l'horloge (phase 8, mission Paulin 5) : l'heure de sa dernière image (performance.now()), lue par la
// boîte noire ; figee : une triche qui arrête les images, pour essayer la fenêtre « Le jeu ne répond plus ».
let figee = false;

export function dernierBattement() {
  return derniereImage;
}

export function horlogeEnMarche() {
  return enMarche;
}

export function figerLHorlogePourEssai() {
  figee = true;
}

// Une image du navigateur. Une image très longue (onglet caché, téléphone qui rame) ne compte que pour un maximum.
function image(maintenant) {
  if (!enMarche || figee) return;
  const { imageMaxSecondes } = lireDonnees(ZONE).horloge;
  const ecoule = derniereImage === null ? 0 : (maintenant - derniereImage) / MILLISECONDES_PAR_SECONDE;
  derniereImage = maintenant;
  if (!estEnPause() && jeMene()) avancer(Math.min(imageMaxSecondes, ecoule));
  requestAnimationFrame(image);
}

// Une partie qui vient d'être chargée peut reprendre en pleine nuit : ce n'est pas une nuit qui commence. De même pour
// l'état reçu du meneur (un suiveur qui prend la main ne rejoue pas la nuit commencée chez l'ancien meneur).
for (const nom of ['partie_chargee', 'etat_synchronise']) {
  ecouter(nom, () => {
    nuitConnue = null;
  });
}

export function demarrerHorloge() {
  if (enMarche) return;
  enMarche = true;
  derniereImage = null;
  requestAnimationFrame(image);
}
