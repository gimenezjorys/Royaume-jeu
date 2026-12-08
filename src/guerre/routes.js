// Les routes (V1, mission A7 ; conception §12.9) : elles remplacent les expéditions à minuteur. Une route par contrée,
// 10 niveaux joués tout de suite (combat, préparation, étoiles) ; un niveau déjà tenu se repasse avec Passer. Le plus haut
// niveau tenu fixe le revenu quotidien de la route (2 jours de cumul au plus). La nuit, une attaque perdue peut faire
// reprendre une route par les brigands (au plus une par nuit, jamais sous bouclier) : elle retombe d'un niveau tant qu'on
// ne rejoue pas ce niveau.
// Réglages : data/guerre/equilibrage.json, clé routes. État : etat.guerre.routes = { tenus: { id: niveau },
// reprises: { id: true }, nuit (jour de la dernière reprise), secondes et lot (le temps et le revenu cumulés, provisoire), dus (lot d'une ancienne
// expédition à rendre) }. Événements émis : route_montee, route_reprise.

import { ecouter, emettre, jeMene, texte } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { afficherMessage, declarerSectionDAbsence } from '../socle/interface/interface.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { ZONE, donnees, partie } from './etat.js';
import { membre } from './heros.js';
import { lotConnu, membresOccupes, texteDuLot } from './expeditions.js';
import { combatEnCours, commencerCombatDeRoute, declarerSuiteDuCombat, oublierLeCombat, passerLeCombat } from './combat.js';
import { contreeOuverte, listeDesContrees } from './monde.js';
import { refusDuGeste } from './commun.js';
import { bouclierRestant } from './bouclier.js';

function reglages() {
  return donnees().routes;
}

function etat() {
  return partie().routes;
}

function ficheDeLaRoute(id) {
  const fiche = reglages().liste.find((route) => route.id === id);
  if (!fiche) throw new Error(`route inconnue : ${id}`);
  return fiche;
}

export function ficheDuNiveau(id, niveau) {
  return ficheDeLaRoute(id).niveaux[niveau - 1] || null;
}

export function nomDeLaRoute(id) {
  return texte(ZONE, `route.${id}.nom`);
}

// Le niveau tenu, reprise comprise (une route reprise a perdu son dernier niveau).
export function niveauTenu(id) {
  const tenu = etat().tenus[id] || 0;
  return etat().reprises[id] ? tenu - 1 : tenu;
}

// Le nom que les autres voies utilisent : [{ id, contree, niveau, niveauMax, reprise }].
export function routes() {
  return reglages().liste.map(({ id, contree, niveaux }) => ({ id, contree, niveau: niveauTenu(id), niveauMax: niveaux.length, reprise: Boolean(etat().reprises[id]) }));
}

// 'tenu', 'ouvert' (le prochain, dans une contrée ouverte) ou 'ferme'.
export function etatDuNiveau(id, niveau) {
  if (niveau <= niveauTenu(id)) return 'tenu';
  return niveau === niveauTenu(id) + 1 && contreeOuverte(ficheDeLaRoute(id).contree) ? 'ouvert' : 'ferme';
}

function additionner(lots) {
  const total = {};
  for (const lot of lots) for (const [cle, n] of Object.entries(lot)) total[cle] = (total[cle] || 0) + n;
  return total;
}

function fois(lot, facteur) {
  return Object.fromEntries(Object.entries(lot).map(([cle, n]) => [cle, n * facteur]));
}

// Le lot par jour de toutes les routes : le revenu du plus haut niveau tenu de chacune.
export function revenuDesRoutes() {
  return additionner(reglages().liste.map(({ id }) => ficheDuNiveau(id, niveauTenu(id))?.revenu || {}));
}

// Encaisse le revenu cumulé, au prorata de jours jours sur les jours cumulés (0 : rien, le cumul est remis à zéro après
// le revenu du monde) ; renvoie le lot entré au stock. Le cumul repart de 0.
function encaisserLesRoutesIci(jours) {
  const cumules = joursCumules();
  const part = cumules > 0 ? Math.min(1, Math.max(0, jours) / cumules) : 0;
  const lot = lotConnu(fois(etat().lot || {}, part));
  Object.assign(etat(), { secondes: 0, lot: {} });
  if (!Object.keys(lot).length) return null;
  return encaisser(lot);
}

// ----- Provisoire, en attendant R6 (le revenu touché à la connexion) : le temps cumulé et le bouton « Toucher » -----

// Le cumul ne commence qu'avec une route tenue, et chaque seconde cumulée se paie au revenu de ce moment-là (E10) : le lot
// cumulé (etat.lot) grandit à chaque tic, jusqu'à joursMax jours.
function cumuler(secondes) {
  if (secondes <= 0 || !jeMene()) return;
  const revenu = revenuDesRoutes();
  if (!Object.keys(revenu).length) return;
  const { joursMax, secondesParJour } = reglages();
  const ajout = Math.min(secondes, joursMax * secondesParJour - (etat().secondes || 0));
  if (ajout <= 0) return;
  etat().secondes = (etat().secondes || 0) + ajout;
  etat().lot = additionner([etat().lot || {}, fois(revenu, ajout / secondesParJour)]);
}

export function joursCumules() {
  return (etat().secondes || 0) / reglages().secondesParJour;
}

export function revenuAToucher() {
  return lotConnu(etat().lot || {});
}

// ----- Jouer un niveau -----

// Pourquoi on ne peut pas jouer ce niveau : 'ferme', 'combat' (un autre est en cours), 'equipe', ou null.
export function raisonDeNePasJouer(id, niveau, uids) {
  if (etatDuNiveau(id, niveau) === 'ferme') return 'ferme';
  if (combatEnCours() && !combatEnCours().issue) return 'combat';
  const occupes = membresOccupes();
  if (!uids.length || uids.length > donnees().expeditions.membresMax || uids.some((uid) => occupes.has(uid) || !membre(uid))) return 'equipe';
  return null;
}

function etapeDeLaRoute(id) {
  return listeDesContrees().find((contree) => contree.id === ficheDeLaRoute(id).contree)?.etape ?? 1;
}

// Lance le combat du niveau (écran de préparation, puis la scène). Renvoie le combat, ou null.
export function jouerLeNiveau(id, niveau, uids) {
  if (raisonDeNePasJouer(id, niveau, uids)) return null;
  return commencerCombatDeRoute(etapeDeLaRoute(id), uids, ficheDuNiveau(id, niveau).ennemis, `${id}:${niveau}`);
}

// Un niveau déjà tenu : le combat se joue tout de suite (Passer), sans écran. Renvoie le combat (à montrer, si Passer
// n'est pas encore permis), ou { butin, issue } une fois joué.
export function passerLeNiveau(id, niveau, uids) {
  if (etatDuNiveau(id, niveau) !== 'tenu' || raisonDeNePasJouer(id, niveau, uids)) return null;
  const combat = commencerCombatDeRoute(etapeDeLaRoute(id), uids, ficheDuNiveau(id, niveau).ennemis, `${id}:${niveau}`, false);
  if (!combat || !passerLeCombat()) return combat;
  const { issue } = combatEnCours();
  oublierLeCombat();
  return { issue };
}

// Le niveau gagné est tenu : la route monte, ou une route reprise est reprise à son tour.
function apresLeCombat({ route, issue }) {
  if (!route || issue !== 'victoire') return;
  const [id, texteDuNiveau] = route.split(':');
  const niveau = Number(texteDuNiveau);
  if (etat().reprises[id] && niveau === etat().tenus[id]) {
    delete etat().reprises[id];
  } else if (niveau === (etat().tenus[id] || 0) + 1) {
    etat().tenus[id] = niveau;
  } else {
    return;
  }
  emettre('route_montee', { route: id, niveau });
  afficherMessage(ZONE, 'route.montee', { nom: nomDeLaRoute(id), n: niveau, lot: texteDuLot(lotConnu(revenuDesRoutes())) });
}

// ----- La nuit -----

// Une attaque perdue : au plus une route par nuit, jamais sous bouclier, celle qui tient le plus haut niveau.
function apresLaNuit(resultat) {
  if (!jeMene() || resultat.issue !== 'defaite' || bouclierRestant() > 0 || etat().nuit === resultat.jour) return;
  if (Math.random() >= reglages().chanceDeReprise) return;
  const cible = routes().filter((r) => !r.reprise && r.niveau > 0).sort((a, b) => b.niveau - a.niveau)[0];
  if (!cible) return;
  etat().reprises[cible.id] = true;
  etat().nuit = resultat.jour;
  emettre('route_reprise', { route: cible.id, niveau: cible.niveau });
  afficherMessage(ZONE, 'route.reprise', { nom: nomDeLaRoute(cible.id), n: cible.niveau });
}

// Ancienne partie : le butin des expéditions qui étaient en cours (etat.js) est rendu au chargement.
function rendreLesDus() {
  if (!jeMene() || !etat().dus) return;
  const lot = encaisser(lotConnu(etat().dus));
  etat().dus = null;
  if (Object.keys(lot).length) afficherMessage(ZONE, 'route.dus', { lot: texteDuLot(lot) });
}

export function brancherLesRoutes(surChaqueTic) {
  surChaqueTic(cumuler);
  declarerSectionDAbsence('routes', ({ aRattraper }) => { cumuler(aRattraper); return null; });
  declarerSuiteDuCombat('route', apresLeCombat);
  ecouter('attaque_terminee', apresLaNuit);
  ecouter('partie_chargee', rendreLesDus);
}

// ----- Partie commune : les gestes passent par agir (socle/effets/gestes.js) -----

export function encaisserLesRoutes(...args) {
  return faireUnGeste('guerre.encaisserLesRoutes', ...args);
}
declarerUnGeste('guerre.encaisserLesRoutes', encaisserLesRoutesIci, { raison: refusDuGeste });

export function toucherLesRoutes() {
  return encaisserLesRoutes(joursCumules());
}
