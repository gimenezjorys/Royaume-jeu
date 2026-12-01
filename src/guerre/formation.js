// Formation et réglages du combat gardés dans la partie (phase 8, mission Jorys 4 ; E5).
// État : etat.guerre.combat = { auto, formation: { uid: { ligne, couloir } }, sortesVues: { sorte: true } }.
// formation : la place choisie par le joueur dans l'écran de préparation (V1, mission A1 : 2 lignes, avant et arrière,
// et 3 couloirs, haut, milieu et bas) ; sans choix, la place par défaut (les plus résistants devant, les tireurs et
// soigneurs derrière : data/guerre, clé combat.formation ; chaque ligne remplie dans l'ordre combat.couloirs.ordre).
// sortesVues : les sortes de combat déjà jouées une fois (Passer n'est proposé qu'à partir du deuxième combat de chaque sorte).

import { donnees, partie } from './etat.js';
import { ARRIERE, AVANT, COULOIRS, LIGNES, ordonnerPure, placerLEquipePure, placerLesEnnemisPurs } from './simulation.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';

export { AVANT, ARRIERE, LIGNES, COULOIRS };

export function combatNeuf() {
  return { auto: false, formation: {}, sortesVues: {} };
}

export function etatDuCombat() {
  const p = partie();
  if (!p.combat) p.combat = combatNeuf();
  return p.combat;
}

function reglages() {
  return donnees().combat;
}

// La place gardée d'un combattant ({ ligne, couloir }), ou null.
function placeGardee(uid) {
  const place = etatDuCombat().formation[uid];
  return place && typeof place === 'object' ? place : null;
}

// Pose la place de chaque combattant (unite.ligne, unite.couloir) : le choix gardé, sinon la place par défaut (au moins
// un devant ; chaque ligne remplit ses couloirs dans l'ordre combat.couloirs.ordre). Le calcul est dans simulation.js.
export function placerLEquipe(equipe) {
  placerLEquipePure(donnees(), equipe, placeGardee);
}

// Les ennemis : dans l'ordre de leurs groupes, parLigne par ligne (l'avant d'abord), un par couloir dans l'ordre
// combat.couloirs.ordre.
export function placerLesEnnemis(ennemis) {
  placerLesEnnemisPurs(donnees(), ennemis);
}

// Ceux de devant d'abord (l'ordre de la scène et des cartes).
export function ordonner(equipe) {
  ordonnerPure(equipe);
}

// Garde la place d'un combattant pour les combats suivants (un bataillon de troupes garde celle de son type).
// Partie commune (phase 9, Jorys 9-1) : la formation et Auto sont dans l'état commun, ces gestes passent par agir.
export function garderLaPlace(unite) {
  if (unite.uid) faireUnGeste('guerre.ligne', unite.uid, unite.ligne, unite.couloir);
}

function garderLaPlaceIci(uid, ligne, couloir = COULOIRS[1]) {
  if (!LIGNES.includes(ligne) || !COULOIRS.includes(couloir)) return false;
  etatDuCombat().formation[uid] = { ligne, couloir };
  return true;
}
declarerUnGeste('guerre.ligne', garderLaPlaceIci);

// Une partie d'avant la V1 (mission A1) : chaque ligne gardée reçoit un couloir, dans l'ordre de la formation.
export function migrerLaFormation(formation = {}) {
  const remplis = {};
  return Object.fromEntries(Object.entries(formation).filter(([, place]) => place).map(([uid, place]) => {
    if (typeof place === 'object') return [uid, place];
    remplis[place] = (remplis[place] ?? -1) + 1;
    return [uid, { ligne: place, couloir: COULOIRS[remplis[place] % COULOIRS.length] }];
  }));
}

export function autoActif() {
  return Boolean(etatDuCombat().auto);
}

// Rend Auto tel qu'il sera (chez un suiveur, le meneur le change et l'état revient).
export function basculerAuto() {
  const voulu = !etatDuCombat().auto;
  faireUnGeste('guerre.auto', voulu);
  return voulu;
}

function choisirAutoIci(voulu) {
  etatDuCombat().auto = Boolean(voulu);
  return true;
}
declarerUnGeste('guerre.auto', choisirAutoIci);

export function sorteDejaVue(sorte) {
  return Boolean(etatDuCombat().sortesVues[sorte]);
}

export function noterLaSorte(sorte) {
  etatDuCombat().sortesVues[sorte] = true;
}
