// Quêtes du jour, reprises de Fort Boutique : chaque jour réel, N quêtes tirées parmi des fiches, avec le même tirage
// pour tout le monde le même jour (graine = numéro du jour), et un changement gratuit par jour.
// Fiches : data/socle/progression/equilibrage.json, clé quetesDuJour. Une fiche compte un événement du jeu.
// L'état est etat.socle.progression.quetes : { jour, liste: [{ id, cible, fait, reclamee }], changements }.
// Phase 8 (mission Jorys 6, T26) : une quête donne parfois en plus un petit accélérateur (clé accelerateurs.tirages des
// données), tiré d'après le jour et la quête : rien à garder dans l'état, et la carte le montre d'avance.

import { emettre, lireDonnees, partieDe } from '../noyau/noyau.js';
import { donnerLeLot, reunirLesLots } from './recompenses.js';

const ZONE = 'socle/progression';

export function quetesNeuves() {
  return { jour: -1, liste: [], changements: 0 };
}

// Générateur de nombres reproductible : même graine, même suite.
export function creerAleatoire(graine) {
  let etat = graine >>> 0 || 1;
  return () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let x = Math.imul(etat ^ (etat >>> 15), 1 | etat);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function melanger(liste, aleatoire) {
  const copie = liste.slice();
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(aleatoire() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

function reglages() {
  return lireDonnees(ZONE).quetesDuJour;
}

function quetes() {
  return partieDe(ZONE).quetes;
}

export function ficheDeQuete(id) {
  return reglages().fiches.find((fiche) => fiche.id === id) || null;
}

function nouvelleQuete(fiche, palier) {
  return { id: fiche.id, cible: Math.max(1, Math.floor(fiche.base + (fiche.parPalier || 0) * palier)), fait: 0, reclamee: false };
}

// Tire les quêtes d'un jour. palier = avancement du joueur, qui augmente les quantités demandées.
export function tirerQuetesDuJour(numeroDuJour, palier = 0) {
  const aleatoire = creerAleatoire(numeroDuJour * 7919 + 17);
  return melanger(reglages().fiches, aleatoire).slice(0, reglages().parJour).map((fiche) => nouvelleQuete(fiche, palier));
}

// Nouveau jour : nouvelles quêtes et changements remis à zéro.
export function renouvelerLesQuetes(numeroDuJour, palier) {
  Object.assign(quetes(), { jour: numeroDuJour, liste: tirerQuetesDuJour(numeroDuJour, palier), changements: 0 });
}

export function changementsRestants() {
  return Math.max(0, reglages().changementsGratuits - quetes().changements);
}

// Remplace une quête pas encore finie par une autre fiche qui n'est pas déjà dans la liste. Renvoie faux si impossible.
export function changerQuete(rang, palier) {
  const quete = quetes().liste[rang];
  if (!quete || quete.fait >= quete.cible || changementsRestants() <= 0) return false;
  const presentes = new Set(quetes().liste.map((q) => q.id));
  const aleatoire = creerAleatoire(quetes().jour * 104729 + quetes().changements * 31 + rang);
  const fiche = melanger(reglages().fiches.filter((f) => !presentes.has(f.id)), aleatoire)[0];
  if (!fiche) return false;
  quetes().liste[rang] = nouvelleQuete(fiche, palier);
  quetes().changements += 1;
  return true;
}

function correspond(filtre = {}, donnees = {}) {
  return Object.entries(filtre).every(([cle, valeur]) => donnees[cle] === valeur);
}

// Ce qu'un événement apporte à une fiche : 1 par événement, ou la valeur d'un champ (positive) de ses données.
function apport(fiche, donnees) {
  if (!correspond(fiche.filtre, donnees)) return 0;
  return fiche.mesure === 'quantite' ? Math.max(0, Number(donnees[fiche.champ]) || 0) : 1;
}

// Un événement du jeu fait avancer les quêtes du jour qui l'attendent.
export function compterPourLesQuetes(nom, donnees) {
  for (const quete of quetes().liste) {
    const fiche = ficheDeQuete(quete.id);
    if (!fiche || fiche.evenement !== nom || quete.fait >= quete.cible) continue;
    quete.fait = Math.min(quete.cible, quete.fait + apport(fiche, donnees));
    if (quete.fait >= quete.cible) emettre('quete_terminee', { id: quete.id });
  }
}

// Les événements que les fiches de quêtes écoutent.
export function evenementsDesQuetes() {
  return new Set(reglages().fiches.map((fiche) => fiche.evenement));
}

// Un nombre tiré du nom de la quête, pour la graine de son accélérateur.
function graineDuNom(id) {
  return [...id].reduce((somme, lettre, i) => somme + lettre.charCodeAt(0) * (i + 1), 0);
}

// L'accélérateur rare d'une quête de ce jour : un lot (« accelerateur_1 » : 1), vide le plus souvent.
export function accelerateurDeLaQuete(quete) {
  const tirage = creerAleatoire(quetes().jour * 7907 + graineDuNom(quete.id))();
  let cumul = 0;
  for (const { chance, lot } of reglages().accelerateurs?.tirages || []) {
    cumul += chance;
    if (tirage < cumul) return { ...lot };
  }
  return {};
}

// Réclame une quête finie. bonus : facteur de série (0,1 = +10 %), pas sur l'accélérateur. Renvoie le lot reçu, ou null.
export function reclamerQuete(rang, bonus = 0) {
  const quete = quetes().liste[rang];
  if (!quete || quete.reclamee || quete.fait < quete.cible) return null;
  const lot = {};
  for (const [id, nombre] of Object.entries(ficheDeQuete(quete.id).recompense)) lot[id] = Math.round(nombre * (1 + bonus));
  quete.reclamee = true;
  const recompense = donnerLeLot(reunirLesLots(lot, accelerateurDeLaQuete(quete)));
  emettre('quete_reclamee', { id: quete.id, recompense });
  return recompense;
}

// Nombre de quêtes finies et pas encore réclamées (pour une pastille).
export function quetesPretes() {
  return quetes().liste.filter((q) => q.fait >= q.cible && !q.reclamee).length;
}
