// Villes ennemies et sièges (document §3.6, phase 5). Une ville s'ouvre quand son étape de la carte est franchie.
// Le siège : l'équipe encercle la ville et abat ses murs, seconde après seconde (en ligne). À tout moment, l'assaut :
// un combat contre la garnison, plus solide tant que les murs tiennent. Victoire : la ville tombe et rapporte son pillage.
// Défaite ou retraite : le siège est levé, rien n'est perdu ; les murs se relèvent un peu chaque jour.
// V3 (mission JA1, décision 10) : les murs tombent aussi pendant l'absence, au même rythme, au plus absenceMaxHeures.
// V1 (mission A5) : les places fortes et la capitale s'ouvrent par les verrous du monde (monde.js), plus par leur étape.
// Réglages : data/guerre/equilibrage.json, clés villes et sieges. État : etat.guerre.villes = { id: { murs, siege: { uids, engins }, prise } }.
// Au village partagé (phase 5), les joueurs prennent une ville ensemble : les murs abattus par chacun sont envoyés aux
// autres (et s'additionnent), et une ville prise par l'un tombe pour tous (le pillage, déjà entré dans le stock partagé,
// n'est compté qu'une fois). Événements émis : siege_commence, siege_leve, ville_prise.

import { auVillage, ecouter, emettre, envoyerAuVillage, jeMene, texte } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { afficherMessage, declarerSectionDAbsence } from '../socle/interface/interface.js';
import { ZONE, donnees, entrees, partie } from './etat.js';
import { membre } from './heros.js';
import { declarerMembresOccupes, etapesFranchies, forceDeLEquipe, lotConnu, membresOccupes, texteDuLot } from './expeditions.js';
import { combatEnCours, commencerCombatDeSiege, declarerSuiteDuCombat } from './combat.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { refusDuGeste } from './commun.js';

// Ce que d'autres missions ajoutent : les dégâts des engins aux murs, les troupes de l'assaut, ce qui suit une ville prise.
// enginsDuSiege : (id) → engins qui partent avec le siège ; debutDeLAssaut : (id, combat) ; finDeLAssaut : (id, { equipe })
// où equipe est la liste des bataillons des troupes à la fin de l'assaut ({ troupe, nombre, vie, vieMax }).
const contributions = { degatsAuxMurs: [], unitesDeLAssaut: [], apresLaPrise: [], enginsDuSiege: [], debutDeLAssaut: [], finDeLAssaut: [] };

export function declarerContributionDuSiege(genre, fonction) {
  contributions[genre].push(fonction);
}

function reglages() {
  return donnees().sieges;
}

export function listeDesVilles() {
  return entrees(donnees().villes);
}

export function ficheDeLaVille(id) {
  const fiche = donnees().villes?.[id];
  if (!fiche || id.startsWith('_')) throw new Error(`ville inconnue : ${id}`);
  return fiche;
}

export function nomDeLaVille(id) {
  return texte(ZONE, `ville.${id}.nom`);
}

// L'état d'une ville, créé à la première lecture (murs intacts).
export function etatDeLaVille(id) {
  const villes = partie().villes;
  if (!villes[id]) villes[id] = { murs: ficheDeLaVille(id).murs, siege: null, prise: false };
  return villes[id];
}

// Le verrou du monde (monde.js) : (id) → null (ouverte), { cle, variables } (fermée : le texte qui dit pourquoi), ou
// undefined (la ville n'est pas du monde : son étape de la carte décide).
let verrou = null;
export function declarerVerrouDeVille(fonction) {
  verrou = fonction;
}

// Pourquoi une ville est fermée : null si elle est ouverte, sinon { cle, variables } du texte à afficher. Une ville
// assiégée ou déjà prise reste ouverte (une ancienne partie ne perd pas son siège).
export function fermetureDeLaVille(id) {
  const v = etatDeLaVille(id);
  if (v.siege || v.prise) return null;
  const duMonde = verrou?.(id);
  if (duMonde !== undefined) return duMonde;
  const n = ficheDeLaVille(id).etapeRequise;
  return etapesFranchies() >= n ? null : { cle: 'ville.fermee', variables: { n } };
}

export function villeOuverte(id) {
  return !fermetureDeLaVille(id);
}

export function partDesMurs(id) {
  return etatDeLaVille(id).murs / ficheDeLaVille(id).murs;
}

// La garnison d'une ville : [{ id, nombre }] (la conquête peut la changer quand une ville est reprise).
export function garnisonDeLaVille(id) {
  return etatDeLaVille(id).garnison || ficheDeLaVille(id).garnison;
}

function assiegeants() {
  return Object.values(partie().villes).flatMap((v) => v.siege?.uids || []);
}

// Pourquoi on ne peut pas assiéger : 'fermee', 'prise', 'siege' (déjà assiégée), 'equipe', ou null.
export function raisonDeNePasAssieger(id, uids) {
  const v = etatDeLaVille(id);
  if (!villeOuverte(id)) return 'fermee';
  if (v.prise) return 'prise';
  if (v.siege) return 'siege';
  const occupes = membresOccupes();
  if (!uids.length || uids.length > donnees().expeditions.membresMax || uids.some((uid) => occupes.has(uid) || !membre(uid))) return 'equipe';
  return null;
}

function assiegerIci(id, uids) {
  if (raisonDeNePasAssieger(id, uids)) return false;
  const engins = {};
  for (const fonction of contributions.enginsDuSiege) {
    for (const [idEngin, n] of Object.entries(fonction(id))) if (n > 0) engins[idEngin] = (engins[idEngin] || 0) + n;
  }
  etatDeLaVille(id).siege = { uids: [...uids], engins };
  emettre('siege_commence', { ville: id, uids: [...uids] });
  afficherMessage(ZONE, 'ville.siege.commence', { nom: nomDeLaVille(id) });
  return true;
}

// Les murs abattus chaque seconde : l'équipe, plus les engins de siège (mission 3).
export function degatsAuxMurs(id) {
  const siege = etatDeLaVille(id).siege;
  if (!siege) return 0;
  const { degatsDeBase, degatsParForce } = reglages();
  const enPlus = contributions.degatsAuxMurs.reduce((total, fonction) => total + fonction(id), 0);
  return degatsDeBase + degatsParForce * forceDeLEquipe(siege.uids) + enPlus;
}

function leverLeSiege(id, raison) {
  const v = etatDeLaVille(id);
  if (!v.siege) return;
  v.siege = null;
  emettre('siege_leve', { ville: id, raison });
}

function abandonnerLeSiegeIci(id) {
  if (!etatDeLaVille(id).siege || assautEnCours === id) return false;
  leverLeSiege(id, 'abandon');
  return true;
}

// ----- L'assaut -----

let assautEnCours = null;

export function villeDeLAssaut() {
  return assautEnCours;
}

export function renfortDesMurs(id) {
  return 1 + reglages().bonusDesMurs * partDesMurs(id);
}

// Lance le combat contre la garnison ; renvoie faux si un autre combat est en cours ou s'il n'y a pas de siège.
export function donnerLAssaut(id) {
  const v = etatDeLaVille(id);
  if (!v.siege || (combatEnCours() && !combatEnCours().issue)) return false;
  const troupes = contributions.unitesDeLAssaut.flatMap((fonction) => fonction(id));
  const renfort = { defense: renfortDesMurs(id), attaque: 1 };
  const combat = commencerCombatDeSiege(ficheDeLaVille(id).etapeRequise, v.siege.uids, garnisonDeLaVille(id), renfort, troupes, id);
  if (!combat) return false;
  assautEnCours = id;
  for (const fonction of contributions.debutDeLAssaut) fonction(id, combat);
  return true;
}

// pillage : faux quand la ville est prise par un autre joueur du village (le stock partagé a déjà reçu le pillage).
function prendre(id, pillage = true) {
  const v = etatDeLaVille(id);
  v.prise = true;
  leverLeSiege(id, 'prise');
  const lot = pillage ? encaisser(lotConnu(ficheDeLaVille(id).pillage)) : {};
  emettre('ville_prise', { ville: id, faction: ficheDeLaVille(id).faction, pillage: lot });
  afficherMessage(ZONE, pillage ? 'ville.prise' : 'ville.prise.village', { nom: nomDeLaVille(id), lot: texteDuLot(lot) });
  if (pillage) envoyerAuVillage({ type: 'guerre', sujet: 'ville_prise', ville: id, valeur: 0 });
  for (const fonction of contributions.apresLaPrise) fonction(id);
}

// La fin de l'assaut, avec le résultat du combat (phase 9 : joué là où la partie avance ; il a pu se jouer sur le
// téléphone d'un autre joueur) : les pertes des troupes (leurs bataillons : resultat.troupes), puis la ville prise ou le
// siège levé.
function apresLAssaut(resultat) {
  const { ville: id, issue } = resultat;
  if (!id || !etatDeLaVille(id).siege) return;
  for (const fonction of contributions.finDeLAssaut) fonction(id, { equipe: resultat.troupes || [] });
  if (issue === 'victoire') prendre(id);
  else {
    leverLeSiege(id, issue);
    afficherMessage(ZONE, 'ville.assaut.rate', { nom: nomDeLaVille(id) });
  }
}

// Les murs abattus ici et pas encore envoyés au village : { idVille: nombre }.
const mursAEnvoyer = {};
const SECONDES_PAR_HEURE = 3600;
let attenteDEnvoi = 0;

// Les murs des villes assiégées tombent pendant secondes ; ce qui est tombé attend de partir au village.
// Renvoie [{ id, abattus }] pour les villes dont les murs ont bougé.
function abattreLesMurs(secondes) {
  const abattus = [];
  for (const [id, v] of Object.entries(partie().villes)) {
    if (!v.siege || v.murs <= 0) continue;
    const avant = v.murs;
    v.murs = Math.max(0, v.murs - degatsAuxMurs(id) * secondes);
    mursAEnvoyer[id] = (mursAEnvoyer[id] || 0) + (avant - v.murs);
    abattus.push({ id, abattus: avant - v.murs });
  }
  return abattus;
}

// À chaque tic : les murs des villes assiégées tombent ; au village, ce qui est tombé part chez les autres régulièrement.
function unTic(secondes) {
  abattreLesMurs(secondes);
  attenteDEnvoi -= secondes;
  if (attenteDEnvoi > 0) return;
  attenteDEnvoi = reglages().envoiDesMursSecondes;
  for (const [id, nombre] of Object.entries(mursAEnvoyer)) {
    if (nombre > 0 && auVillage()) envoyerAuVillage({ type: 'guerre', sujet: 'murs', ville: id, valeur: Math.round(nombre) });
    delete mursAEnvoyer[id];
  }
}

// Un autre joueur du village a abattu des murs, ou pris une ville.
function recevoirDuVillage({ sujet, ville, valeur }) {
  if (!donnees().villes?.[ville] || ville.startsWith('_')) return;
  const v = etatDeLaVille(ville);
  if (v.prise) return;
  if (sujet === 'murs') v.murs = Math.max(0, v.murs - valeur);
  if (sujet === 'ville_prise') prendre(ville, false);
}

// L'absence (décision 10) : le siège avance au même rythme, au plus absenceMaxHeures ; une ligne par ville assiégée.
function siegesPendantLAbsence({ aRattraper }) {
  const secondes = Math.min(aRattraper, reglages().absenceMaxHeures * SECONDES_PAR_HEURE);
  if (!(secondes > 0) || !jeMene()) return null;
  const lignes = abattreLesMurs(secondes).filter(({ abattus }) => abattus >= 1).map(({ id, abattus }) => texte(ZONE, 'absence.siege', {
    nom: nomDeLaVille(id), n: Math.round(abattus), part: Math.round(100 * partDesMurs(id)),
  }));
  return lignes.length ? { lignes } : null;
}

// Chaque nouveau jour : les villes qui ne sont ni assiégées ni prises relèvent une part de leurs murs.
function releverLesMurs() {
  for (const ville of listeDesVilles()) {
    const v = etatDeLaVille(ville.id);
    if (!v.siege && !v.prise) v.murs = Math.min(ville.murs, v.murs + ville.murs * reglages().reparationParJour);
  }
}

export function brancherLesVilles(surChaqueTic) {
  declarerMembresOccupes(assiegeants);
  surChaqueTic(unTic);
  declarerSectionDAbsence('sieges', siegesPendantLAbsence);
  declarerSuiteDuCombat('siege', apresLAssaut);
  // L'assaut de ce téléphone est fini (son résultat est parti, ou joué ici).
  ecouter('combat_termine', ({ sorte, distant }) => { if (sorte === 'siege' && !distant) assautEnCours = null; });
  ecouter('jour_commence', releverLesMurs);
  ecouter('guerre_village', recevoirDuVillage);
}

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque geste passe par agir (socle/effets/gestes.js) : joué
// ici en solo et chez le meneur, envoyé au meneur chez un suiveur. -----

export function assieger(...args) {
  return faireUnGeste('guerre.assieger', ...args);
}
declarerUnGeste('guerre.assieger', assiegerIci, { raison: refusDuGeste });

export function abandonnerLeSiege(...args) {
  return faireUnGeste('guerre.abandonnerLeSiege', ...args);
}
declarerUnGeste('guerre.abandonnerLeSiege', abandonnerLeSiegeIci, { raison: refusDuGeste });
