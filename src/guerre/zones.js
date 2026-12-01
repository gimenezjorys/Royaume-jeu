// Zones libérées du brouillard et bâtiments occupés (phase 6, document §3.10 ; mission 4 de Romain, zone de Jorys ;
// phase 8, mission Jorys 3 : libérer chaque bâtiment, retours T14, T15, T17, T19).
// La ville est découpée en zones, une par quartier (data/socle/rendu, clé ville.quartiers). Certaines sont libres dès
// le départ ; les autres sont sous le brouillard jusqu'à un combat gagné contre leurs ennemis.
// Chaque bâtiment de la carte révélé après le départ est occupé par des ennemis (sauf ceux que les données disent libres) :
// un combat le libère, puis il se nettoie et se retape (rénovation en étapes, data/ville). Ses ennemis viennent d'une
// table par ordre de révélation (le niveau du manoir qui le révèle) : faciles au début, ils montent doucement. Un quartier
// libéré libère aussi ses bâtiments déjà révélés.
// Ces combats se jouent avec le personnage du joueur (personnage.js) et jusqu'à trois héros ou bêtes au repos ; la première
// fois, un héros proposé (premiereEquipe) rejoint l'équipe en un toucher. Une défaite ne fait rien perdre ; on recommence.
// Ancienne partie (D18) : une zone qui contient un bâtiment déjà rénové est libérée ; tout ce qui a un niveau (ou dont la
// rénovation a commencé) est libéré, au premier chargement (completerUneAnciennePartie).
// Phase 8 (mission Jorys 5) : dans une partie qui commence par l'histoire, les bâtiments de occupesParLHistoire (le
// manoir) sont occupés jusqu'à leur combat, même avec un niveau (le niveau n'est jamais retiré).
// Réglages : data/guerre/equilibrage.json, clé zones. État : etat.guerre.zones = { liberees: { idZone: true },
// nettoyees: { id: true } (ancien nom, encore lu), liberes: { idBatiment: true }, aCompleter (une ancienne partie, une fois) }.
// Événements émis : zone_liberee (zone), batiment_libere (id), ruine_nettoyee (batiment, son ancien nom) et
// liberation_demandee (batiment : la fenêtre « libérer » à ouvrir).

import { ecouter, emettre, jeMene, lireDonnees, partieDe } from '../socle/noyau/noyau.js';
import { ficheDuBatiment, niveauDuBatiment } from '../socle/rendu/rendu.js';
import { niveauQuiDebloque } from '../ville/ville.js';
import { donnees, partie } from './etat.js';
import { combatEnCours, commencerCombatDeZone, declarerSuiteDuCombat } from './combat.js';
import { forceDuMembre, membresLibres } from './expeditions.js';
import { offrirLeHeros } from './heros.js';
import { tousLesBatiments } from './puissance.js';
import { uniteDuPersonnage } from './personnage.js';
import { estRevele } from './revelation.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { refusDuGeste } from './commun.js';

function reglages() {
  return donnees().zones;
}

function etat() {
  const p = partie();
  if (!p.zones) p.zones = { liberees: {}, nettoyees: {}, liberes: {} };
  if (!p.zones.liberes) p.zones.liberes = {};
  return p.zones;
}

// Les zones de la ville : les quartiers dessinés par socle/rendu.
export function listeDesZones() {
  return Object.keys(lireDonnees('socle/rendu').ville.quartiers).filter((id) => !id.startsWith('_'));
}

function batimentsDeLaZone(idZone) {
  return tousLesBatiments().filter((id) => ficheDuBatiment(id)?.quartier === idZone);
}

export function zoneLiberee(idZone) {
  if (reglages().libresAuDepart.includes(idZone) || etat().liberees[idZone]) return true;
  return batimentsDeLaZone(idZone).some((id) => niveauDuBatiment(id) > 0);
}

export function zonesLiberees() {
  return listeDesZones().filter(zoneLiberee);
}

// La zone d'un bâtiment (son quartier), ou null.
export function zoneDuBatiment(idBatiment) {
  return ficheDuBatiment(idBatiment)?.quartier ?? null;
}

// Vrai si le bâtiment a une place sur la carte (les défenses de la bordure n'en ont pas : jamais sous le brouillard).
function aUnePlace(idBatiment) {
  return lireDonnees('socle/rendu').ville.emplacements.some((e) => e.id === idBatiment && !e.objet);
}

// Vrai si le bâtiment est sous le brouillard (sa zone n'est pas libérée).
export function sousLeBrouillard(idBatiment) {
  const zone = zoneDuBatiment(idBatiment);
  return Boolean(zone) && aUnePlace(idBatiment) && listeDesZones().includes(zone) && !zoneLiberee(zone);
}

// Pourquoi un bâtiment de la carte ne peut pas encore être rénové à cause d'une zone : 'brouillard', 'ennemis', ou null.
export function raisonDeLaZone(idBatiment) {
  if (sousLeBrouillard(idBatiment)) return 'brouillard';
  if (batimentOccupe(idBatiment)) return 'ennemis';
  return null;
}

// Vrai si le bâtiment est libre dès sa révélation : révélé au départ, ou marqué libre dans les données.
function libreDesSaRevelation(idBatiment) {
  return reglages().libres.includes(idBatiment) || donnees().revelation.revelesAuDepart.includes(idBatiment);
}

// Vrai si ce bâtiment de la carte, révélé et encore en ruine, est occupé par des ennemis : un combat le libère (liberer).
// Un bâtiment d'un quartier encore sous le brouillard n'est pas occupé à lui seul : c'est le quartier qu'on libère.
export function batimentOccupe(idBatiment) {
  if (partie().histoire === true && (reglages().occupesParLHistoire || []).includes(idBatiment)) return !etat().liberes[idBatiment];
  if (!ficheDuBatiment(idBatiment) || !aUnePlace(idBatiment) || libreDesSaRevelation(idBatiment)) return false;
  if (etat().liberes[idBatiment] || etat().nettoyees[idBatiment]) return false;
  return niveauDuBatiment(idBatiment) <= 0 && estRevele(idBatiment) && !sousLeBrouillard(idBatiment);
}

// Ancien nom (phase 6) : une ruine occupée est un bâtiment occupé.
export const ruineOccupee = batimentOccupe;

export function ruinesOccupees() {
  return tousLesBatiments().filter(batimentOccupe);
}

// Les ennemis d'un bâtiment : les siens (ruines.batiments), sinon ceux de son rang dans l'ordre de révélation (la ligne de
// ruines.parOrdre du niveau du manoir qui le révèle ; la première pour un bâtiment que la grille ne cite pas).
function ennemisDuBatiment(idBatiment) {
  const { batiments, parOrdre } = reglages().ruines;
  if (batiments[idBatiment]) return batiments[idBatiment].ennemis;
  const niveau = niveauQuiDebloque(idBatiment) ?? 0;
  const lignes = parOrdre.filter((ligne) => ligne.manoir <= niveau);
  return (lignes[lignes.length - 1] ?? parOrdre[0]).ennemis;
}

// Les ennemis à battre : ceux d'une zone (cible { zone }) ou d'un bâtiment (cible { batiment }).
export function ennemisDe(cible) {
  if (cible.zone) return reglages().zones[cible.zone]?.ennemis || [];
  return ficheDuBatiment(cible.batiment) ? ennemisDuBatiment(cible.batiment) : [];
}

// Tous les ennemis qui peuvent garder un quartier ou occuper un bâtiment (ids) : le dessin charge leurs images.
export function ennemisDesZones() {
  const { zones, ruines } = reglages();
  const listes = [...Object.values(zones), ...ruines.parOrdre, ...Object.values(ruines.batiments)];
  return [...new Set(listes.flatMap((liste) => (liste.ennemis || []).map((ennemi) => ennemi.id)))];
}

// Combien de héros ou de bêtes peuvent accompagner le personnage dans un combat de zone (data/guerre, zones.membresEnPlus).
export function placesDeLiberation() {
  return reglages().membresEnPlus;
}

// L'équipe d'un combat de zone par défaut : le personnage, puis les membres libres les plus forts.
export function equipeDeLiberation() {
  const libres = [...membresLibres()].sort((a, b) => forceDuMembre(b) - forceDuMembre(a));
  return libres.slice(0, placesDeLiberation());
}

// Vrai si ces membres peuvent partir avec le personnage : tous au repos, différents, pas plus que les places.
function equipeValable(uids) {
  const libres = new Set(membresLibres());
  return uids.length <= placesDeLiberation() && new Set(uids).size === uids.length && uids.every((uid) => libres.has(uid));
}

// Le héros que la fenêtre de libération propose (premiereEquipe), tant qu'il n'a pas rejoint l'équipe ; sinon null.
export function herosPropose() {
  const id = reglages().premiereEquipe;
  return id && !partie().offerts.includes(id) ? id : null;
}

// Le héros proposé rejoint l'équipe (un toucher dans la fenêtre de libération). Renvoie son uid, ou null.
function accueillirLeHerosProposeIci() {
  const id = herosPropose();
  return id ? offrirLeHeros(id) : null;
}

// Pourquoi on ne peut pas lancer ce combat : 'deja' (zone libre ou bâtiment libre), 'inconnue', 'combat', 'equipe' (un
// membre choisi n'est pas au repos, ou trop de membres), ou null. uids : les membres qui accompagnent le personnage.
export function raisonDeNePasLiberer(cible, uids = equipeDeLiberation()) {
  if (cible.zone && !reglages().zones[cible.zone]) return 'inconnue';
  if (cible.batiment && !ficheDuBatiment(cible.batiment)) return 'inconnue';
  if (cible.zone ? zoneLiberee(cible.zone) : !batimentOccupe(cible.batiment)) return 'deja';
  if (combatEnCours() && !combatEnCours().issue) return 'combat';
  if (!equipeValable(uids)) return 'equipe';
  return null;
}

// Lance le combat de la zone ou du bâtiment : le personnage et uids (par défaut, les plus forts au repos). Renvoie le
// combat, ou null.
export function libererLaZone(cible, uids = equipeDeLiberation()) {
  if (raisonDeNePasLiberer(cible, uids)) return null;
  return commencerCombatDeZone(reglages().etapeDuButin, uids, ennemisDe(cible), [uniteDuPersonnage()], cible);
}

// La mission de libération d'un bâtiment occupé (contrat pour l'histoire et les actions des bâtiments) : la fenêtre
// « libérer » s'ouvre (socle/rendu écoute liberation_demandee). Renvoie faux si le bâtiment n'est pas occupé.
export function liberer(idBatiment) {
  if (!batimentOccupe(idBatiment)) return false;
  emettre('liberation_demandee', { batiment: idBatiment });
  return true;
}

function marquerLibre(idBatiment) {
  if (etat().liberes[idBatiment]) return;
  etat().liberes[idBatiment] = true;
  emettre('batiment_libere', { id: idBatiment });
  emettre('ruine_nettoyee', { batiment: idBatiment });
}

// À la fin d'un combat de zone gagné : la zone se libère (avec ses bâtiments déjà révélés), ou le bâtiment est libéré.
// Joué là où la partie avance, avec le résultat du combat (phase 9 : il a pu se jouer sur le téléphone d'un autre).
function apresLeCombat({ issue, zone: cible }) {
  if (!cible || issue !== 'victoire') return;
  if (cible.batiment) { marquerLibre(cible.batiment); return; }
  for (const id of batimentsDeLaZone(cible.zone).filter((id) => estRevele(id))) etat().liberes[id] = true;
  etat().liberees[cible.zone] = true;
  emettre('zone_liberee', { zone: cible.zone });
}

// Ancienne partie (avant la phase 8) : tout ce qui a un niveau est libéré, et ce dont la rénovation a commencé (étapes
// payées, data/ville) ; les ruines nettoyées et les bâtiments révélés d'un quartier déjà libéré aussi. Une seule fois.
function completerUneAnciennePartie() {
  const zones = etat();
  if (!zones.aCompleter || !jeMene()) return;
  const etapesPayees = partieDe('ville')?.renovation || {};
  for (const id of tousLesBatiments()) {
    const zone = zoneDuBatiment(id);
    const quartierLibere = Boolean(zone) && !reglages().libresAuDepart.includes(zone) && zoneLiberee(zone) && estRevele(id);
    if (niveauDuBatiment(id) > 0 || etapesPayees[id] > 0 || zones.nettoyees[id] || quartierLibere) zones.liberes[id] = true;
  }
  delete zones.aCompleter;
}

// Un tutoriel passé (« Passer ») ne joue jamais le combat du manoir : ce que l'histoire occupait est libéré (T1, bug 6 :
// « Manoir · occupé » restait jusqu'au manoir 5). Lu aussi au chargement, pour les parties déjà passées.
function libererLHistoireSiPassee() {
  if (!jeMene() || partie().histoire !== true || !partieDe('socle/progression')?.tutoriel?.passe) return;
  for (const id of reglages().occupesParLHistoire || []) etat().liberes[id] = true;
}

export function brancherLesZones() {
  declarerSuiteDuCombat('zone', apresLeCombat);
  ecouter('partie_chargee', completerUneAnciennePartie);
  ecouter('partie_chargee', libererLHistoireSiPassee);
  ecouter('tutoriel_termine', ({ passe }) => { if (passe) libererLHistoireSiPassee(); });
}

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque geste passe par agir (socle/effets/gestes.js) : joué
// ici en solo et chez le meneur, envoyé au meneur chez un suiveur. -----

// Rend l'uid du héros ; chez un suiveur, null (il arrive avec l'état du meneur : la fenêtre ne l'ajoute pas à l'équipe).
export function accueillirLeHerosPropose(...args) {
  const uid = faireUnGeste('guerre.accueillirLeHerosPropose', ...args);
  return typeof uid === 'string' ? uid : null;
}
declarerUnGeste('guerre.accueillirLeHerosPropose', accueillirLeHerosProposeIci, { raison: refusDuGeste });
