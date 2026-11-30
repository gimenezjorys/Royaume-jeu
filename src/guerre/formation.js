// Formation et réglages du combat gardés dans la partie (phase 8, mission Jorys 4 ; E5).
// État : etat.guerre.combat = { auto, formation: { uid: { ligne, couloir } }, sortesVues: { sorte: true } }.
// formation : la place choisie par le joueur dans l'écran de préparation (V1, mission A1 : 2 lignes, avant et arrière,
// et 3 couloirs, haut, milieu et bas) ; sans choix, la place par défaut (les plus résistants devant, les tireurs et
// soigneurs derrière : data/guerre, clé combat.formation ; chaque ligne remplie dans l'ordre combat.couloirs.ordre).
// sortesVues : les sortes de combat déjà jouées une fois (Passer n'est proposé qu'à partir du deuxième combat de chaque sorte).

import { donnees, partie } from './etat.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';

export const AVANT = 'avant';
export const ARRIERE = 'arriere';
export const LIGNES = [AVANT, ARRIERE];
export const COULOIRS = ['haut', 'milieu', 'bas'];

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

// La solidité d'un combattant : sa vie, augmentée par sa défense (même atténuation que les dégâts).
function resistance(unite) {
  const { attenuation, formation } = reglages();
  const type = donnees().capacites[unite.capacite]?.type;
  const poids = formation.typesDerriere.includes(type) ? formation.poidsDerriere : 1;
  return (unite.vieMax * (attenuation + unite.defense) / attenuation) * poids;
}

// La place gardée d'un combattant ({ ligne, couloir }), ou null.
function placeGardee(uid) {
  const place = etatDuCombat().formation[uid];
  return place && typeof place === 'object' ? place : null;
}

// Pose la place de chaque combattant (unite.ligne, unite.couloir) : le choix gardé, sinon la place par défaut (au moins
// un devant ; chaque ligne remplit ses couloirs dans l'ordre combat.couloirs.ordre).
export function placerLEquipe(equipe) {
  const triee = [...equipe].sort((a, b) => resistance(b) - resistance(a));
  const devant = Math.max(1, Math.ceil(equipe.length * reglages().formation.partDevant));
  const { ordre } = reglages().couloirs;
  const remplis = { [AVANT]: 0, [ARRIERE]: 0 };
  triee.forEach((unite, rang) => {
    const gardee = placeGardee(unite.uid);
    unite.ligne = gardee?.ligne || (rang < devant ? AVANT : ARRIERE);
    unite.couloir = gardee?.couloir || ordre[remplis[unite.ligne]++ % ordre.length];
  });
  if (equipe.length && !equipe.some((u) => u.ligne === AVANT)) triee[0].ligne = AVANT;
  ordonner(equipe);
}

// Les ennemis : dans l'ordre de leurs groupes, parLigne par ligne (l'avant d'abord), un par couloir dans l'ordre
// combat.couloirs.ordre.
export function placerLesEnnemis(ennemis) {
  const { ordre, ennemisParLigne } = reglages().couloirs;
  ennemis.forEach((unite, rang) => {
    unite.ligne = rang < ennemisParLigne ? AVANT : ARRIERE;
    unite.couloir = ordre[rang % ordre.length];
  });
}

// Ceux de devant d'abord (l'ordre de la scène et des cartes).
export function ordonner(equipe) {
  equipe.sort((a, b) => Number(a.ligne === ARRIERE) - Number(b.ligne === ARRIERE));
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
