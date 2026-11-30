// Villes spécialisées (phase 5, document §3.6) : une ville gardée de la guerre (villesGardees) reçoit une spécialité.
// Minière et commerciale : chaque nouveau jour, un revenu en plus de celui de la ville, tant qu'elle rapporte
// (garnison suffisante, villeRapporte). Militaire : elle ajoute sa part à la défense de toutes les branches du jeu.
// Une ville reprise par l'ennemi perd sa spécialité. Réglages : data/tycoon/equilibrage.json, clé villesSpecialisees.
// État : etat.tycoon.villes ({ idVille: idSpecialite }). Événements émis : specialite_choisie, revenu_specialise.

import { ecouter, emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { encaisser, nomDeRessource } from '../socle/economie/economie.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { declarerContribution, nomDeLaVille, villeGardee, villeRapporte, villesGardees } from '../guerre/guerre.js';
import { ZONE, partie } from './etat.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

function reglages() {
  return lireDonnees(ZONE).villesSpecialisees;
}

// Les spécialités possibles, dans l'ordre des données : [{ id, ... }].
export function specialites() {
  return Object.entries(reglages().specialites).filter(([id]) => !id.startsWith('_')).map(([id, fiche]) => ({ id, ...fiche }));
}

function ficheDeLaSpecialite(id) {
  return reglages().specialites[id] || null;
}

export function nomDeLaSpecialite(id) {
  return texte(ZONE, `specialite.${id}.nom`);
}

// La spécialité d'une ville gardée, ou null.
export function specialiteDe(idVille) {
  return villeGardee(idVille) ? partie().villes?.[idVille] || null : null;
}

// Pourquoi on ne peut pas donner cette spécialité : 'ville' (pas gardée), 'specialite' (inconnue), 'deja', ou null.
export function raisonDeNePasSpecialiser(idVille, idSpecialite) {
  if (!villeGardee(idVille)) return 'ville';
  if (!ficheDeLaSpecialite(idSpecialite)) return 'specialite';
  if (specialiteDe(idVille) === idSpecialite) return 'deja';
  return null;
}

// Donne une spécialité à une ville gardée (on peut en changer : la nouvelle compte dès le prochain jour). Renvoie vrai si c'est fait.
function jouerSpecialiser(idVille, idSpecialite) {
  if (raisonDeNePasSpecialiser(idVille, idSpecialite)) return false;
  partie().villes[idVille] = idSpecialite;
  emettre('specialite_choisie', { ville: idVille, specialite: idSpecialite });
  return true;
}

// Ce que la spécialité rapporte chaque jour : { idRessource: nombre } (vide pour la militaire).
export function revenuDeLaSpecialite(idSpecialite) {
  return { ...(ficheDeLaSpecialite(idSpecialite)?.revenuParJour || {}) };
}

// La défense qu'ajoutent les villes militaires qui rapportent (toutes les branches, toutes les factions).
export function defenseDesVillesMilitaires() {
  return villesGardees().filter((id) => villeRapporte(id)).reduce((total, id) => total + (ficheDeLaSpecialite(specialiteDe(id))?.defense || 0), 0);
}

function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => `${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Chaque nouveau jour : les villes minières et commerciales qui rapportent livrent leur revenu.
function encaisserLesRevenus() {
  for (const idVille of villesGardees()) {
    const idSpecialite = specialiteDe(idVille);
    if (!idSpecialite || !villeRapporte(idVille)) continue;
    const revenu = revenuDeLaSpecialite(idSpecialite);
    if (!Object.keys(revenu).length) continue;
    const lot = encaisser(revenu);
    emettre('revenu_specialise', { ville: idVille, specialite: idSpecialite, lot });
    afficherMessage(ZONE, 'specialite.revenu', { ville: nomDeLaVille(idVille), specialite: nomDeLaSpecialite(idSpecialite).toLowerCase(), lot: texteDuLot(lot) });
  }
}

function oublier({ ville }) {
  if (partie().villes) delete partie().villes[ville];
}

export function brancherLesSpecialites() {
  ecouter('jour_commence', encaisserLesRevenus);
  ecouter('ville_reprise', oublier);
  declarerContribution('defense', () => defenseDesVillesMilitaires());
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function specialiser(...args) {
  return faire('tycoon.specialiser', ...args);
}
declarerGeste('tycoon.specialiser', jouerSpecialiser, { unique: true, raison: () => texte(ZONE, 'refus.specialite') });
