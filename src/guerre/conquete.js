// Conquête : prendre et garder une ville (document §3.6, B15 : recommandation B, garnison seulement). Une ville tombée passe
// par une occupation : à chaque tombée de la nuit, sa faction tente de la reprendre ; la garnison laissée par le joueur
// (des troupes de l'armée) la défend. Au bout de l'occupation, la ville est gardée pour de bon et rapporte chaque jour,
// tant qu'il lui reste une garnison. Une ville reprise fait perdre des soldats, jamais un bâtiment ni un niveau.
// Réglages : data/guerre/equilibrage.json, clés conquete, villes (revenuParJour) et force.
// État : dans etat.guerre.villes[id] : occupation ({ reste } ou null), gardee, garnisonDuJoueur ({ type: nombre }).
// Événements émis : ville_tenue, ville_reprise, ville_gardee, revenu_des_villes.

import { ecouter, emettre } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { ZONE, donnees, partie } from './etat.js';
import { lotConnu, texteDuLot } from './expeditions.js';
import { nomDeLaFaction } from './factions.js';
import { declarerContributionDuSiege, etatDeLaVille, ficheDeLaVille, listeDesVilles, nomDeLaVille } from './villes.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { refusDuGeste } from './commun.js';

function reglages() {
  return donnees().conquete;
}

function armee() {
  return partie().armee;
}

function forceDeStatistiques({ vie, attaque, defense, vitesse }) {
  const poids = donnees().force;
  return vie * poids.vie + attaque * poids.attaque * vitesse + defense * poids.defense;
}

// ----- Garnison du joueur -----

export function garnisonDuJoueur(id) {
  return { ...(etatDeLaVille(id).garnisonDuJoueur || {}) };
}

export function soldatsEnGarnison(id) {
  return Object.values(garnisonDuJoueur(id)).reduce((total, n) => total + n, 0);
}

export function forceDeLaGarnison(id) {
  const types = donnees().troupes.types;
  return Math.round(Object.entries(garnisonDuJoueur(id)).reduce((total, [type, n]) => total + n * forceDeStatistiques(types[type]), 0));
}

// La force avec laquelle la faction tente de reprendre la ville : une part de la force de sa garnison d'origine.
export function forceDeReprise(id) {
  const ennemis = donnees().ennemis;
  const force = ficheDeLaVille(id).garnison.reduce((total, { id: idEnnemi, nombre }) => total + nombre * forceDeStatistiques(ennemis[idEnnemi]), 0);
  return Math.round(force * reglages().forceDeReprise);
}

// Envoie (nombre > 0) ou rappelle (nombre < 0) des soldats d'un type ; renvoie le nombre vraiment déplacé.
function deplacerGarnisonIci(id, type, nombre) {
  const v = etatDeLaVille(id);
  if (!v.prise) return 0;
  v.garnisonDuJoueur ||= {};
  const disponibles = nombre > 0 ? armee().troupes[type] || 0 : v.garnisonDuJoueur[type] || 0;
  const n = Math.min(Math.abs(nombre), disponibles);
  if (n <= 0) return 0;
  const signe = Math.sign(nombre);
  armee().troupes[type] = (armee().troupes[type] || 0) - signe * n;
  v.garnisonDuJoueur[type] = (v.garnisonDuJoueur[type] || 0) + signe * n;
  emettre('garnison_changee', { ville: id, garnison: garnisonDuJoueur(id) });
  return n;
}

function perdreUnePart(id, part) {
  const v = etatDeLaVille(id);
  for (const [type, n] of Object.entries(v.garnisonDuJoueur || {})) v.garnisonDuJoueur[type] = n - Math.floor(n * part);
}

// ----- Occupation, reprise, ville gardée -----

export function occupationRestante(id) {
  return etatDeLaVille(id).occupation?.reste ?? 0;
}

export function villeGardee(id) {
  return Boolean(etatDeLaVille(id).gardee);
}

export function villeRapporte(id) {
  return villeGardee(id) && soldatsEnGarnison(id) >= reglages().garnisonMin;
}

export function villesGardees() {
  return listeDesVilles().filter((ville) => villeGardee(ville.id)).map((ville) => ville.id);
}

function commencerLOccupation(id) {
  const v = etatDeLaVille(id);
  v.occupation = { reste: reglages().occupationSecondes };
  v.gardee = false;
  afficherMessage(ZONE, 'conquete.occupation', { nom: nomDeLaVille(id) });
}

function reprendre(id) {
  const v = etatDeLaVille(id);
  perdreUnePart(id, 1 - reglages().partQuiRentre);
  for (const [type, n] of Object.entries(v.garnisonDuJoueur || {})) armee().troupes[type] = (armee().troupes[type] || 0) + n;
  Object.assign(v, { prise: false, occupation: null, gardee: false, garnisonDuJoueur: {}, murs: ficheDeLaVille(id).murs * reglages().mursApresReprise });
  emettre('ville_reprise', { ville: id, faction: ficheDeLaVille(id).faction });
  afficherMessage(ZONE, 'conquete.reprise', { nom: nomDeLaVille(id), faction: nomDeLaFaction(ficheDeLaVille(id).faction) });
}

// À la tombée de la nuit : chaque ville occupée subit une tentative de reprise.
function tenterLesReprises() {
  for (const ville of listeDesVilles()) {
    const v = etatDeLaVille(ville.id);
    if (!v.occupation) continue;
    const force = forceDeReprise(ville.id);
    const defense = forceDeLaGarnison(ville.id);
    if (defense < force) { reprendre(ville.id); continue; }
    perdreUnePart(ville.id, reglages().partDesPertesRepoussee);
    emettre('ville_tenue', { ville: ville.id, force, defense });
    afficherMessage(ZONE, 'conquete.tenue', { nom: nomDeLaVille(ville.id), defense, force });
  }
}

function avancerLesOccupations(secondes) {
  for (const ville of listeDesVilles()) {
    const v = partie().villes[ville.id];
    if (!v?.occupation) continue;
    v.occupation.reste -= secondes;
    if (v.occupation.reste > 0) continue;
    v.occupation = null;
    v.gardee = true;
    emettre('ville_gardee', { ville: ville.id });
    afficherMessage(ZONE, 'conquete.gardee', { nom: nomDeLaVille(ville.id) });
  }
}

// Chaque nouveau jour : les villes gardées avec une garnison suffisante rapportent leur revenu.
function encaisserLesRevenus() {
  const total = {};
  for (const id of villesGardees().filter(villeRapporte)) {
    for (const [r, n] of Object.entries(ficheDeLaVille(id).revenuParJour || {})) total[r] = (total[r] || 0) + n;
  }
  if (!Object.keys(total).length) return;
  const entre = encaisser(lotConnu(total));
  emettre('revenu_des_villes', { butin: entre });
  afficherMessage(ZONE, 'conquete.revenu', { lot: texteDuLot(entre) });
}

export function brancherLaConquete(surChaqueTic) {
  declarerContributionDuSiege('apresLaPrise', commencerLOccupation);
  surChaqueTic(avancerLesOccupations);
  ecouter('nuit_commencee', tenterLesReprises);
  ecouter('jour_commence', encaisserLesRevenus);
}

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque geste passe par agir (socle/effets/gestes.js) : joué
// ici en solo et chez le meneur, envoyé au meneur chez un suiveur. -----

export function deplacerGarnison(...args) {
  return faireUnGeste('guerre.deplacerGarnison', ...args);
}
declarerUnGeste('guerre.deplacerGarnison', deplacerGarnisonIci, { raison: refusDuGeste });
