// Le bouclier (V1, mission A6 ; conception §12.9) : tant qu'il tient, aucune attaque de nuit (attaquesPermises, nuits.js).
// Il se pose tout seul après une défense perdue, se trouve dans les coffres (les autres zones appellent poserUnBouclier) ou
// se paie en gemmes (écran des gemmes, onglet Booster, groupe « boucliers »). Son temps restant s'écoule avec l'horloge du
// noyau ; les nuits tombées hors ligne qu'il couvre sont gagnées sans butin et lui coûtent chacune une journée de jeu.
// Réglages : data/guerre/equilibrage.json, clé bouclier. État : etat.guerre.bouclier = { reste } (secondes de jeu).
// Événement émis : bouclier_pose.

import { dureeDUneJournee, ecouter, emettre, jeMene, texte } from '../socle/noyau/noyau.js';
import { declarerOffres } from '../socle/economie/economie.js';
import { afficherMessage, declarerTriche } from '../socle/interface/interface.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { ZONE, donnees, partie } from './etat.js';
import { annulerLAttaqueAnnoncee, declarerContribution } from './nuits.js';

const GROUPE_DES_BOUCLIERS = 'boucliers';
const SECONDES_PAR_MINUTE = 60;
const SECONDES_PAR_HEURE = 3600;

function reglages() {
  return donnees().bouclier;
}

function etat() {
  return partie().bouclier;
}

// Le temps qu'il reste au bouclier, en secondes de jeu (0 : pas de bouclier).
export function bouclierRestant() {
  return Math.max(0, Math.ceil(etat().reste));
}

// « 12 min », « 1 h 05 min » : le temps d'un bouclier, pour les messages et le panneau des défenses.
export function texteDeLaDuree(secondes) {
  if (secondes < SECONDES_PAR_MINUTE) return texte(ZONE, 'duree.secondes', { n: Math.ceil(secondes) });
  if (secondes < SECONDES_PAR_HEURE) return texte(ZONE, 'duree.minutes', { n: Math.ceil(secondes / SECONDES_PAR_MINUTE) });
  const h = Math.floor(secondes / SECONDES_PAR_HEURE);
  const m = Math.round((secondes % SECONDES_PAR_HEURE) / SECONDES_PAR_MINUTE);
  return m ? texte(ZONE, 'duree.heures', { h, m }) : texte(ZONE, 'duree.heures_pile', { h });
}

// Les boucliers à vendre : [{ id, heures, gemmes }], dans l'ordre des données.
export function offresDuBouclier() {
  return reglages().offres;
}

function plafond() {
  return reglages().plafondHeures * SECONDES_PAR_HEURE;
}

// Pose le bouclier là où la partie avance : le temps s'ajoute à celui qui reste, sans dépasser le plafond. L'attaque
// annoncée est annulée (elle n'aura pas lieu). Renvoie le temps restant, ou faux si heures n'est pas un temps.
function poserLeBouclierIci(heures, origine) {
  if (!(heures > 0)) return false;
  etat().reste = Math.min(plafond(), etat().reste + heures * SECONDES_PAR_HEURE);
  annulerLAttaqueAnnoncee();
  emettre('bouclier_pose', { heures, reste: bouclierRestant(), origine });
  afficherMessage(ZONE, origine === 'defaite' ? 'bouclier.defaite' : 'bouclier.pose', { duree: texteDeLaDuree(heures * SECONDES_PAR_HEURE) });
  return bouclierRestant();
}

// Le nom que les autres voies utilisent (coffres, gemmes) : pose un bouclier de ces heures de jeu. origine : 'coffre' par
// défaut, ou 'defaite', 'gemmes', 'triche'. Partie commune : le geste part au meneur chez un suiveur.
export function poserUnBouclier(heures, origine = 'coffre') {
  return faireUnGeste('guerre.poserUnBouclier', heures, origine);
}
declarerUnGeste('guerre.poserUnBouclier', poserLeBouclierIci);

// Attaquer un voisin casse son propre bouclier (V1, mission A8), là où la partie avance. Renvoie vrai s'il y en avait un.
export function casserLeBouclier() {
  if (etat().reste <= 0) return false;
  etat().reste = 0;
  return true;
}

// Les offres de l'écran des gemmes : un bouclier par offre des données, inutile s'il est déjà au plafond.
function offresEnGemmes() {
  return offresDuBouclier().map(({ id, heures, gemmes }) => {
    const duree = texteDeLaDuree(heures * SECONDES_PAR_HEURE);
    return {
      id,
      titre: texte(ZONE, 'bouclier.offre.titre', { duree }),
      detail: texte(ZONE, 'bouclier.offre.detail'),
      cout: gemmes,
      possible: etat().reste < plafond(),
      acheter: () => poserUnBouclier(heures, 'gemmes'),
    };
  });
}

// Une attaque finie : perdue, elle pose le bouclier (là où la partie avance) ; gagnée d'office hors ligne (nuit
// épargnée, sans butin) pendant qu'il tient, elle lui coûte une journée de jeu.
function apresUneAttaque({ issue, horsLigne, butin }) {
  if (!jeMene()) return;
  if (issue === 'defaite') poserLeBouclierIci(reglages().apresUneDefaiteHeures, 'defaite');
  else if (horsLigne && !Object.keys(butin || {}).length && etat().reste > 0) etat().reste = Math.max(0, etat().reste - dureeDUneJournee());
}

export function brancherLeBouclier(surChaqueTic) {
  declarerContribution('attaquePermise', () => bouclierRestant() <= 0);
  declarerOffres(GROUPE_DES_BOUCLIERS, offresEnGemmes, { onglet: 'booster' });
  ecouter('attaque_terminee', apresUneAttaque);
  surChaqueTic((secondes) => { if (etat().reste > 0) etat().reste = Math.max(0, etat().reste - secondes); });
  const heures = reglages().offres[0].heures;
  declarerTriche(ZONE, 'triche.bouclier', () => poserUnBouclier(heures, 'triche'), { n: Math.round(heures * SECONDES_PAR_HEURE / SECONDES_PAR_MINUTE) });
}
