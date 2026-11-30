// Le personnage du joueur : ses statistiques et la place de son équipement (document §6, « préparer la suite »).
// Fiche : data/guerre/equilibrage.json, clé personnage. État : etat.guerre.personnage = { equipement: { arme, plastron, casque } },
// chaque emplacement contient l'id d'un équipement ou null. Aucun écran ne l'équipe encore : seule la place est prévue,
// et le calcul tient déjà compte de ce qui sera porté.
// Une seule fiche sert partout (phase 7, mission Jorys 3) : vitesse et portage dans les intérieurs ; vie, force, défense,
// agilité et capacité dans les combats où il se bat lui-même (zones à libérer, groupes d'une attaque de nuit).
// Phase 9 (mission Jorys 9-1) : dans une partie commune, les statistiques du personnage restent à chacun. Elles se
// calculent sur le téléphone de son joueur (ses combats s'y jouent) ; la place de son équipement est
// etat.guerre.personnages[<pseudo>] (même forme que personnage), que rien n'écrit encore : en attendant, l'équipement est vide.

import { lireDonnees, partieCommune, partieDe, texte } from '../socle/noyau/noyau.js';
import { imageDuPersonnage, portraitDuPersonnage } from './images.js';

const ZONE = 'guerre';
export const UID_DU_PERSONNAGE = 'personnage';

function fiche() {
  return lireDonnees(ZONE).personnage;
}

// V1 (mission A3) : trois emplacements, arme, plastron et casque. Une ancienne place garde ce qu'elle portait :
// l'armure va au plastron, l'objet au casque. Repasser sur une forme déjà neuve ne change rien.
const ANCIENS_EMPLACEMENTS = { plastron: 'armure', casque: 'objet' };
export function migrerLEquipement(ancien = {}) {
  return Object.fromEntries(fiche().emplacements.map((id) => [id, ancien[id] ?? ancien[ANCIENS_EMPLACEMENTS[id]] ?? null]));
}

export function personnageNeuf() {
  return { equipement: Object.fromEntries(fiche().emplacements.map((emplacement) => [emplacement, null])) };
}

function personnage() {
  const pseudo = partieCommune()?.moi;
  if (!pseudo) return partieDe(ZONE).personnage;
  return partieDe(ZONE).personnages?.[pseudo] ?? personnageNeuf();
}

// Ce qu'un équipement porté ajoute à une statistique (0 si l'emplacement est vide ou la fiche inconnue).
// Une fiche d'équipement écrite avec les anciens noms (attaque, vitesse) compte pour la force et l'agilité, et l'inverse.
const AUTRES_NOMS = { attaque: 'force', vitesse: 'agilite', force: 'attaque', agilite: 'vitesse' };
function bonusDe(idEquipement, nom) {
  const bonus = lireDonnees(ZONE).equipements[idEquipement]?.bonus || {};
  return bonus[nom] ?? bonus[AUTRES_NOMS[nom]] ?? 0;
}

// La valeur d'une statistique : sa base plus les bonus de l'équipement porté.
export function statistique(nom) {
  const base = fiche().statistiquesDeBase[nom];
  if (base === undefined) throw new Error(`statistique inconnue : ${nom}`);
  return Object.values(personnage().equipement).reduce((total, idEquipement) => total + bonusDe(idEquipement, nom), base);
}

// Dans la fiche du personnage, « vitesse » est sa marche dans les intérieurs (son agilité est sa cadence en combat).
const LIBELLES = { vitesse: 'marche' };

// Toutes les statistiques, prêtes à afficher : { id, nom, valeur }.
export function statistiquesDuPersonnage() {
  return Object.keys(fiche().statistiquesDeBase).map((id) => ({ id, nom: texte(ZONE, `statistique.${LIBELLES[id] || id}.nom`), valeur: statistique(id) }));
}

// Les emplacements d'équipement, prêts à afficher : { id, nom, equipement } (equipement : id porté ou null).
export function emplacementsDEquipement() {
  return fiche().emplacements.map((id) => ({ id, nom: texte(ZONE, `emplacement.${id}.nom`), equipement: personnage().equipement[id] ?? null }));
}

// Le personnage comme unité d'un combat auto, aux côtés des héros et des bêtes : il a sa vie, sa force, sa défense,
// son agilité (coups par seconde) et sa capacité, comme eux.
export function uniteDuPersonnage() {
  const vieMax = Math.round(statistique('vie') * lireDonnees(ZONE).combat.vieEnCombat);
  const agilite = statistique('agilite');
  return {
    cote: 'equipe', cle: UID_DU_PERSONNAGE, uid: UID_DU_PERSONNAGE, nom: texte(ZONE, 'zones.personnage'), image: imageDuPersonnage(), portrait: portraitDuPersonnage(),
    vieMax, vie: vieMax, attaque: statistique('force'), defense: statistique('defense'), vitesse: agilite,
    capacite: fiche().capacite, ultime: fiche().ultime, attente: Math.random() / agilite,
  };
}
