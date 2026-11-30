// Les combats d'apprentissage du début de l'histoire (phase 8, mission Jorys 5 ; docs/archives/missions/phase8/jorys-5-histoire.md).
// Deux bandes barrent la route du manoir : à la première, Aubin (le héros compagnon) se bat seul, en démonstration
// (compétence et ultime partent tout seuls) ; à la seconde, le joueur se bat à ses côtés et lance lui-même son ultime.
// Aubin rejoint l'équipe dès la démonstration. Pas d'écran Préparer, pas de Passer, pas de butin ; une défaite ne fait
// rien perdre (le tutoriel relance le combat). Le tutoriel (socle/progression) les lance ; la scène de combat est celle
// de socle/rendu.
// Réglages : data/guerre/equilibrage.json, clé apprentissage (et combat.vieDesEnnemis.apprentissage, qu'une bande peut
// remplacer par sa vieDesEnnemis).

import { donnees, partie } from './etat.js';
import { commencerCombatDApprentissage } from './combat.js';
import { offrirLeHeros } from './heros.js';
import { uniteDuPersonnage } from './personnage.js';

function reglages() {
  return donnees().apprentissage;
}

function bande(idBande) {
  const fiche = reglages().bandes[idBande];
  if (!fiche || idBande.startsWith('_')) throw new Error(`bande d'apprentissage inconnue : ${idBande}`);
  return fiche;
}

// Les ennemis d'une bande : [{ id, nombre }] (la vue ville les dessine sur la route).
export function ennemisDeLaBande(idBande) {
  return bande(idBande).ennemis;
}

// L'uid d'Aubin dans l'équipe ; il la rejoint s'il n'y est pas encore.
function uidDAubin() {
  const id = reglages().heros;
  const present = partie().heros.find((heros) => heros.id === id);
  return present ? present.uid : offrirLeHeros(id);
}

// Lance le combat de cette bande. Renvoie le combat, ou null (un autre combat est en cours).
export function combattreLaBande(idBande) {
  const fiche = bande(idBande);
  const uid = uidDAubin();
  const unitesEnPlus = fiche.avecLeJoueur ? [uniteDuPersonnage()] : [];
  return commencerCombatDApprentissage(reglages().etapeDuButin, uid ? [uid] : [], fiche.ennemis, unitesEnPlus, {
    auto: fiche.auto, jauges: { personnage: fiche.jaugeDuPersonnage, heros: fiche.jaugeDesHeros }, vieDesEnnemis: fiche.vieDesEnnemis,
  });
}
