// Plusieurs parties sur un téléphone (phase 8, mission Paulin 2) : chaque emplacement (1 à n, nombre dans
// data/socle/noyau/equilibrage.json, clé parties) a sa sauvegarde et ses copies de secours (sauvegarde.<n>, coffre.js).
// L'index des emplacements (clé parties du stockage) se lit sans charger de partie : { dernier, resumes: { <n>: résumé } },
// avec le dernier emplacement joué (Continuer le reprend) et le résumé de chaque partie (resumeDe), mis à jour à chaque
// écriture de la partie. Une seule partie se joue à la fois : celle de l'emplacement en cours.
// Phase 9 (mission Paulin 9-1) : un emplacement peut tenir une partie commune ; l'index le marque alors
// (communes: { <n>: { code, revision } }, la révision de la sauvegarde du serveur que ce téléphone connaît).

import { deballer, nomsDe } from './coffre.js';
import { lireDonnees } from './donnees.js';
import { moiDansLaCommune } from './meneur.js';
import { ecrireStockage, lireStockage } from './stockage.js';

const ZONE = 'socle/noyau';
const CLE_INDEX = 'parties';
const ANCIENNE_BASE = 'sauvegarde';
let enCours = null;

export function nombreDEmplacements() {
  return lireDonnees(ZONE).parties.emplacements;
}

export function emplacementPermis(n) {
  return Number.isInteger(n) && n >= 1 && n <= nombreDEmplacements();
}

// Le nom de la sauvegarde d'un emplacement dans le stockage.
export function baseDe(n) {
  return `${ANCIENNE_BASE}.${n}`;
}

function indexVide() {
  return { dernier: 1, resumes: {} };
}

export function lireLIndex() {
  try {
    const lu = JSON.parse(lireStockage(CLE_INDEX) ?? 'null');
    return lu && typeof lu === 'object' ? { ...indexVide(), ...lu } : indexVide();
  } catch {
    return indexVide();
  }
}

function ecrireLIndex(index) {
  ecrireStockage(CLE_INDEX, JSON.stringify(index));
}

// L'emplacement en cours : celui choisi, sinon le dernier joué.
export function emplacementEnCours() {
  if (enCours === null) enCours = emplacementPermis(lireLIndex().dernier) ? lireLIndex().dernier : 1;
  return enCours;
}

export function choisirLEmplacement(n) {
  if (!emplacementPermis(n)) throw new Error(`emplacement inconnu : ${n}`);
  enCours = n;
}

// Cet emplacement (celui en cours par défaut) devient le dernier joué : au lancement du jeu sur sa partie, ou quand la
// partie du dernier joué est supprimée.
export function noterLeDernierJoue(n = emplacementEnCours()) {
  ecrireLIndex({ ...lireLIndex(), dernier: n });
}

export function noterLeResume(n, resume) {
  const index = lireLIndex();
  ecrireLIndex({ ...index, resumes: { ...index.resumes, [n]: resume } });
}

// L'emplacement se vide (Nouvelle partie, Supprimer) : son résumé et sa marque de partie commune s'en vont.
export function oublierLeResume(n) {
  const index = lireLIndex();
  const resumes = { ...index.resumes };
  delete resumes[n];
  const communes = { ...(index.communes ?? {}) };
  delete communes[n];
  ecrireLIndex({ ...index, resumes, ...(index.communes ? { communes } : {}) });
}

// Les résumés des emplacements, du premier au dernier : { emplacement, resume, commune } (resume null : emplacement vide ;
// commune : le code de la partie commune qu'il tient, ou null).
export function resumesDesEmplacements() {
  const { resumes } = lireLIndex();
  return Array.from({ length: nombreDEmplacements() }, (_, i) => ({ emplacement: i + 1, resume: resumes[i + 1] ?? null, commune: codeDeLEmplacement(i + 1) }));
}

// ----- Parties communes (phase 9, mission Paulin 9-1) -----

function marqueDe(n) {
  const marque = lireLIndex().communes?.[n];
  return marque && typeof marque.code === 'string' ? marque : null;
}

// Le code de la partie commune que tient l'emplacement, ou null (partie solo, ou vide).
export function codeDeLEmplacement(n) {
  return marqueDe(n)?.code ?? null;
}

// La révision de la sauvegarde commune que ce téléphone connaît (0 : aucune).
export function revisionDeLaCommune(n) {
  const revision = marqueDe(n)?.revision;
  return Number.isInteger(revision) ? revision : 0;
}

function changerLaMarque(n, marque) {
  const index = lireLIndex();
  ecrireLIndex({ ...index, communes: { ...(index.communes ?? {}), [n]: marque } });
}

// L'emplacement ne tient plus de partie commune (renvoi : sa copie y reste, en solo ; Paulin 9-2). Le résumé reste.
export function oublierLaMarqueCommune(n) {
  const index = lireLIndex();
  if (!index.communes?.[n]) return;
  const communes = { ...index.communes };
  delete communes[n];
  ecrireLIndex({ ...index, communes });
}

export function garderLaRevisionDeLaCommune(n, revision) {
  const marque = marqueDe(n);
  if (marque && Number.isInteger(revision)) changerLaMarque(n, { ...marque, revision });
}

// L'emplacement tient désormais cette partie commune. Sans partie encore, il reçoit un résumé d'attente : il compte comme
// pris.
export function marquerLEmplacementCommun(n, code) {
  changerLaMarque(n, { code, revision: 0 });
  if (!lireLIndex().resumes[n]) noterLeResume(n, { royaume: '', personnage: '', manoir: 0, jour: 1, date: null });
}

// Le résumé d'un état de partie (celui en cours, ou un état relu) : nom du royaume, nom du personnage, niveau du manoir,
// jour de jeu et date de la dernière partie (heure réelle de la dernière écriture, en millisecondes). Dans une partie
// commune, le personnage est celui de ce téléphone (etat.socle.noyau.joueurs, joueur.js).
export function resumeDe(etatDeLaPartie) {
  const noyau = etatDeLaPartie?.socle?.noyau ?? {};
  const { jourSecondes, nuitSecondes } = lireDonnees(ZONE).cycle;
  const moi = moiDansLaCommune();
  const sien = moi && noyau.joueurs && Object.hasOwn(noyau.joueurs, moi) ? noyau.joueurs[moi] : null;
  return {
    royaume: noyau.joueur?.royaume || etatDeLaPartie?.socle?.progression?.royaume?.nom || '',
    personnage: (moi ? sien?.nom : noyau.joueur?.nom) || '',
    manoir: etatDeLaPartie?.ville?.batiments?.manoir?.niveau ?? 0,
    jour: 1 + Math.floor((noyau.tempsDeJeu ?? 0) / (jourSecondes + nuitSecondes)),
    date: noyau.vueLe ?? null,
  };
}

// Le résumé de la partie rangée dans un emplacement (sans la charger dans le jeu), ou null.
function resumeDuStockage(n) {
  for (const nom of nomsDe(baseDe(n))) {
    const partie = deballer(lireStockage(nom));
    if (partie?.etat) return resumeDe(partie.etat);
  }
  return null;
}

// Migration (une fois, avant tout) : la partie unique d'avant les emplacements (sauvegarde, et ses deux copies) est
// recopiée dans l'emplacement 1, sans rien perdre. Les anciennes clés ne sont pas effacées : elles restent en copie de
// sûreté (et une version d'avant du jeu les relirait). L'index existe ensuite : la migration ne se refait jamais.
export function migrerLesEmplacements() {
  if (lireStockage(CLE_INDEX) !== null) return;
  const anciens = nomsDe(ANCIENNE_BASE);
  const nouveaux = nomsDe(baseDe(1));
  for (const [rang, nom] of anciens.entries()) {
    const texte = lireStockage(nom);
    if (texte !== null && lireStockage(nouveaux[rang]) === null) ecrireStockage(nouveaux[rang], texte);
  }
  const resume = resumeDuStockage(1);
  ecrireLIndex({ dernier: 1, resumes: resume ? { 1: resume } : {} });
}
