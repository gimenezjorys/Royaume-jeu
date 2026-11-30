// La guerre dans une partie commune (phase 9, mission Jorys 9-1 ; contrat commun : docs/missions/phase9/README.md).
// Héros, équipe, expéditions, villes et nuits sont dans l'état commun : le meneur les fait avancer, comme en solo.
// Un combat se joue sur le téléphone de celui qui le lance (il vit en mémoire, combat.js) : l'action guerre.combat.commencer
// marque ses membres « en combat » pour tous (etat.guerre.enCombat), guerre.combat.resultat apporte son issue au meneur,
// qui la joue (appliquerLeResultat). Un combat sans fin (téléphone fermé) libère ses membres après
// communes.combatPerduApresSecondes (data/socle/noyau). Chez un suiveur, l'horloge ne tourne pas : son combat avance ici,
// au temps réel (battement) ; les nuits arrivent avec l'état reçu, et leurs événements sont redits ici (alerte, rapport).
// Rien de tout cela ne tourne en solo : enCombat n'existe que dans une partie commune.
// État : etat.guerre.enCombat = { cle: { pseudo, uids, sorte, etape, groupe, depuis } } et combatsFinis (les dernières
// clés jouées, pour ne jamais jouer deux fois un même résultat).

import {
  emettre, ecouter, estEnPause, jeMene, lireDonnees, maintenant, modeDeLaPartie, partieCommune, partieDe, personnageDe, secondesAvantChangement, tempsDeJeu, texte,
  vitesseDuTemps,
} from '../socle/noyau/noyau.js';
import { avecLAuteur } from '../socle/effets/auteurs.js';
import { ZONE, partie } from './etat.js';

const MS = 1000;
const FINIS_GARDES = 30;
const locaux = new Set(); // les clés des combats (et descentes) qui se jouent sur ce téléphone
let numero = 0;

export function enCommune() {
  return modeDeLaPartie() === 'commune';
}

export function moi() {
  return partieCommune()?.moi ?? null;
}

// Le texte d'un geste refusé par le meneur (l'état a changé entre-temps : un autre joueur l'a peut-être déjà fait).
export function refusDuGeste() {
  return texte(ZONE, 'commune.refus.geste');
}

// ----- Les combats en cours chez les joueurs -----

export function combatsEnCours() {
  return partie().enCombat ?? {};
}

export function combatsAEcrire() {
  partie().enCombat ??= {};
  return partie().enCombat;
}

// Une clé neuve pour un combat lancé ici.
export function nouvelleCle() {
  numero += 1;
  return `${moi() ?? 'ici'}-${maintenant()}-${numero}`;
}

// Les membres engagés dans le combat d'un joueur : occupés pour tous.
export function membresEnCombat() {
  return Object.values(combatsEnCours()).flatMap((c) => c.uids || []);
}

// Le pseudo de celui dont le combat engage ce membre, ou null.
export function quiCombatAvec(uid) {
  return Object.values(combatsEnCours()).find((c) => (c.uids || []).includes(uid))?.pseudo ?? null;
}

export function noterUnCombatLocal(cle) {
  if (cle) locaux.add(cle);
}

export function oublierUnCombatLocal(cle) {
  locaux.delete(cle);
}

// Un résultat déjà joué (sa clé est dans combatsFinis) ne se rejoue pas.
export function dejaJoue(cle) {
  return Boolean(cle) && (partie().combatsFinis ?? []).includes(cle);
}

export function noterCommeJoue(cle) {
  if (!cle || !enCommune()) return;
  partie().combatsFinis = [...(partie().combatsFinis ?? []).filter((c) => c !== cle), cle].slice(-FINIS_GARDES);
}

// ----- Chez un suiveur : le combat avance au temps réel -----

let battementLance = false;
let derniereImage = null;
let enAttente = 0;
let combatEnCours = () => null;
let avancerLeCombat = () => {};

// combat.js donne de quoi faire avancer son combat sans l'horloge (pas de cycle d'imports).
export function brancherLeCombatSansHorloge(lire, avancer) {
  combatEnCours = lire;
  avancerLeCombat = avancer;
}

function battre(instant) {
  requestAnimationFrame(battre);
  const ecoule = derniereImage === null ? 0 : (instant - derniereImage) / MS;
  derniereImage = instant;
  const combat = combatEnCours();
  if (jeMene() || estEnPause() || !combat || combat.issue) {
    enAttente = 0;
    return;
  }
  const { pasSecondes, imageMaxSecondes, ticsMaxParImage } = lireDonnees('socle/noyau').horloge;
  enAttente += Math.min(imageMaxSecondes, ecoule) * vitesseDuTemps();
  for (let tics = 0; enAttente >= pasSecondes && tics < ticsMaxParImage; tics += 1) {
    enAttente -= pasSecondes;
    avancerLeCombat(pasSecondes);
  }
}

// Le battement part au premier combat d'un suiveur, et ne s'arrête plus (il ne fait rien quand ce téléphone mène).
export function assurerLeBattement() {
  if (battementLance || jeMene()) return;
  battementLance = true;
  requestAnimationFrame(battre);
}

// ----- Chez le meneur : les combats sans fin libèrent leurs membres -----

const horsLigneDepuis = new Map(); // clé → quand son joueur a été vu hors ligne
let liberer = () => {};

// combat.js donne la libération d'un combat (marque retirée, groupe de la nuit relâché).
export function brancherLaLiberation(fonction) {
  liberer = fonction;
}

function veiller() {
  if (!enCommune() || !jeMene()) {
    horsLigneDepuis.clear();
    return;
  }
  const commune = partieCommune();
  const enLigne = new Set(commune.membres.filter((m) => m.enLigne).map((m) => m.pseudo));
  const delai = lireDonnees('socle/noyau').communes.combatPerduApresSecondes * MS;
  for (const [cle, combat] of Object.entries(combatsEnCours())) {
    // Un combat de ce téléphone qui n'y vit plus (page rechargée) : il est fini.
    if (combat.pseudo === commune.moi) {
      if (!locaux.has(cle)) liberer(cle, false);
      continue;
    }
    if (enLigne.has(combat.pseudo)) {
      horsLigneDepuis.delete(cle);
      continue;
    }
    if (!horsLigneDepuis.has(cle)) horsLigneDepuis.set(cle, maintenant());
    if (maintenant() - horsLigneDepuis.get(cle) >= delai) {
      horsLigneDepuis.delete(cle);
      liberer(cle, true);
    }
  }
}

// ----- Chez un suiveur : les nuits redites depuis l'état reçu -----

let vuDesNuits = null;
let messagesDeLaNuit = { annonce: () => {}, lancement: () => {}, fin: () => {} };

// nuits.js donne ses messages (annonce, lancement, fin), dits aussi chez les suiveurs.
export function brancherLesMessagesDeLaNuit(messages) {
  messagesDeLaNuit = messages;
}

function photo(nuits) {
  const groupes = nuits.enCours?.plan.groupes ?? [];
  return {
    annoncee: nuits.annoncee?.jour ?? null,
    enCours: nuits.enCours ? nuits.enCours.plan.jour : null,
    groupes: Object.fromEntries(groupes.map((g) => [g.id, { etat: g.etat, pris: g.pris ?? null }])),
  };
}

function rediresLesGroupes(groupes, avant) {
  for (const groupe of groupes) {
    const ancien = avant.groupes[groupe.id];
    if (!ancien) continue;
    if ((groupe.pris ?? null) !== ancien.pris) emettre('groupe_pris', { id: groupe.id, pseudo: groupe.pris ?? ancien.pris, pris: Boolean(groupe.pris) });
    if (ancien.etat === 'marche' && groupe.etat === 'arrete') {
      avecLAuteur(groupe.parQui ?? null, () => emettre('groupe_arrete', { id: groupe.id, par: groupe.par, qui: groupe.parQui ?? null }));
    }
    if (ancien.etat === 'marche' && groupe.etat === 'arrive') emettre('groupe_arrive', { id: groupe.id });
  }
}

// Ce qui a changé dans les nuits depuis le dernier état : les mêmes événements que chez le meneur.
function suivreLesNuits(nuits) {
  const avant = vuDesNuits;
  vuDesNuits = photo(nuits);
  if (!avant) return;
  if (nuits.annoncee && avant.annoncee !== nuits.annoncee.jour) {
    emettre('attaque_annoncee', { ...nuits.annoncee, secondes: Math.round(secondesAvantChangement()) });
    messagesDeLaNuit.annonce(nuits.annoncee);
  }
  if (nuits.enCours && avant.enCours === null) {
    emettre('attaque_lancee', { ...nuits.enCours.plan, duree: nuits.enCours.duree });
    messagesDeLaNuit.lancement(nuits.enCours.plan);
  }
  const finie = avant.enCours !== null && !nuits.enCours && nuits.derniere?.jour === avant.enCours ? nuits.derniere : null;
  rediresLesGroupes(nuits.enCours?.plan.groupes ?? finie?.groupes ?? [], avant);
  if (finie) {
    emettre('attaque_terminee', finie);
    messagesDeLaNuit.fin(finie);
  }
}

// ----- Les vues -----

// Ce qui change à chaque seconde sans rien changer à ce que montrent les panneaux (leurs minuteurs le relisent seuls).
const VOLATILES = new Set(['reste', 'secondes', 'murs', 'depuis']);

// Ce que montre un panneau de la guerre, en un texte : la guerre sans ce qui défile, et le stock en nombres entiers.
function signature(avecLeStock) {
  const guerre = JSON.stringify(partie(), (cle, valeur) => (VOLATILES.has(cle) ? undefined : valeur));
  if (!avecLeStock) return guerre;
  const stock = partieDe('socle/economie')?.stock ?? {};
  return `${guerre}|${Object.entries(stock).map(([id, n]) => `${id}:${Math.floor(Number(n) || 0)}`).join(',')}`;
}

// Chez un suiveur, ni horloge ni événements du jeu : une vue se redessine aussi quand l'état reçu change ce qu'elle
// montre (l'état arrive chaque seconde : un panneau redessiné sans raison retirerait un bouton sous le doigt).
// avecLeStock : le panneau montre des prix. Renvoie de quoi arrêter.
export function suivreLEtatRecu(fonction, { avecLeStock = true } = {}) {
  let derniere = signature(avecLeStock);
  return ecouter('etat_synchronise', () => {
    const nouvelle = signature(avecLeStock);
    if (nouvelle !== derniere) fonction();
    derniere = nouvelle;
  });
}

// Ce qu'un membre occupé fait : « En combat (Bertrand) » dans une partie commune, sinon l'expédition.
export function texteDeLOccupation(uid) {
  const repos = Math.ceil((partie().blessures?.[uid] ?? 0) - tempsDeJeu());
  if (repos > 0) return texte(ZONE, 'blessure.repos', { s: repos });
  const pseudo = quiCombatAvec(uid);
  return pseudo ? texte(ZONE, 'expe.en_combat', { qui: personnageDe(pseudo)?.nom || pseudo }) : texte(ZONE, 'expe.occupe');
}

// ----- Chez un suiveur : l'état reçu -----

let finirMesCombats = () => {};
let premierEtat = true;

// combat.js donne de quoi finir les combats de ce joueur qui ne vivent plus ici (page rechargée en plein combat).
export function brancherLaFinDeMesCombats(fonction) {
  finirMesCombats = fonction;
}

function apresLEtat({ complet, zones = [] }) {
  if (!enCommune() || jeMene()) return;
  if (!complet && !zones.includes('guerre')) return;
  if (premierEtat && complet) {
    premierEtat = false;
    for (const [cle, combat] of Object.entries(combatsEnCours())) if (combat.pseudo === moi() && !locaux.has(cle)) finirMesCombats(cle);
  }
  suivreLesNuits(partie().nuits);
}

export function brancherLaGuerreCommune() {
  ecouter('etat_synchronise', apresLEtat);
  // Ce téléphone prend ou perd la main : la photo des nuits repart de l'état tel qu'il est.
  ecouter('meneur_change', () => { vuDesNuits = jeMene() ? null : photo(partie().nuits); });
  setInterval(veiller, MS);
}
