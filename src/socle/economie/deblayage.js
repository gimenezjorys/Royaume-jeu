// Le déblayage (phase 6, document §3.10) : arbres, rochers et forêts, dans la ville et autour, se déblaient d'un tap,
// contre un peu d'or et de temps de jeu ; à la fin ils rapportent des ressources et parfois des gemmes, puis repoussent
// lentement. Les objets et leurs types sont ici ; leur place sur la carte est dans data/socle/rendu (clé ville.deblayage).
// Réglages : data/socle/economie/equilibrage.json, clé deblayage. État : etat.socle.economie.deblayage =
// { idObjet: { reste } pendant le déblayage, ou { repousse } (temps de jeu où il revient) une fois déblayé }.
// Événements émis : deblayage_lance, deblayage_fini.

import { emettre, lireDonnees, partieDe, tempsDeJeu, texte } from '../noyau/noyau.js';
import { GEMME } from './gemmes.js';
import { encaisser, payer, peutPayer } from './stock.js';
import { declarerGeste, faire } from './gestes.js';

const ZONE = 'socle/economie';

function reglages() {
  return lireDonnees(ZONE).deblayage;
}

function etat() {
  const economie = partieDe(ZONE);
  if (!economie.deblayage) economie.deblayage = {};
  return economie.deblayage;
}

export function objetsADeblayer() {
  return Object.entries(reglages().objets).filter(([id]) => !id.startsWith('_')).map(([id, type]) => ({ id, type }));
}

function typeDe(idObjet) {
  const type = reglages().objets[idObjet];
  if (!type) throw new Error(`objet à déblayer inconnu : ${idObjet}`);
  return reglages().types[type];
}

// 'present' (on peut le déblayer), 'en_cours' (le déblayage avance), 'deblaye' (il repoussera plus tard).
export function etatDeLObjet(idObjet) {
  const e = etat()[idObjet];
  if (!e) return 'present';
  if (e.reste !== undefined) return 'en_cours';
  return e.repousse > tempsDeJeu() ? 'deblaye' : 'present';
}

export function resteDuDeblayage(idObjet) {
  return etat()[idObjet]?.reste ?? 0;
}

export function coutDuDeblayage(idObjet) {
  return { ...typeDe(idObjet).cout };
}

// Pourquoi on ne peut pas déblayer : 'occupe' (déjà en cours ou déblayé), 'cout', ou null.
export function raisonDeNePasDeblayer(idObjet) {
  if (etatDeLObjet(idObjet) !== 'present') return 'occupe';
  if (!peutPayer(coutDuDeblayage(idObjet))) return 'cout';
  return null;
}

// Paie et lance le déblayage. Renvoie faux, sans rien changer, si c'est impossible.
function jouerDeblayer(idObjet) {
  if (raisonDeNePasDeblayer(idObjet) || !payer(coutDuDeblayage(idObjet))) return false;
  const { secondes } = typeDe(idObjet);
  etat()[idObjet] = { reste: secondes };
  emettre('deblayage_lance', { id: idObjet, secondes });
  return true;
}

// Ce que rapporte un objet déblayé : son gain, plus parfois des gemmes (hasard donné pour les tests).
export function gainDuDeblayage(idObjet, aleatoire = Math.random) {
  const { gain, chanceDeGemmes, gemmes } = typeDe(idObjet);
  const lot = { ...gain };
  if (aleatoire() < chanceDeGemmes) lot[GEMME] = gemmes;
  return lot;
}

function finir(idObjet) {
  const lot = encaisser(gainDuDeblayage(idObjet));
  etat()[idObjet] = { repousse: tempsDeJeu() + typeDe(idObjet).repousseSecondes };
  emettre('deblayage_fini', { id: idObjet, lot });
}

// À chaque tic : les déblayages avancent ; un objet repoussé redevient présent (on oublie son état).
export function avancerLeDeblayage(secondes) {
  for (const [idObjet, e] of Object.entries(etat())) {
    if (!reglages().objets[idObjet]) { delete etat()[idObjet]; continue; }
    if (e.reste !== undefined) {
      e.reste -= secondes;
      if (e.reste <= 0) finir(idObjet);
    } else if (e.repousse <= tempsDeJeu()) delete etat()[idObjet];
  }
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function deblayer(...args) {
  return faire('economie.deblayer', ...args);
}
declarerGeste('economie.deblayer', jouerDeblayer, {
  unique: true, raison: (idObjet) => { const raison = raisonDeNePasDeblayer(idObjet); return raison ? texte(ZONE, `refus.deblayage.${raison}`) : null; },
});
