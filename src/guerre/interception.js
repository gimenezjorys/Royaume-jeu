// Intercepter un groupe d'ennemis pendant une attaque de nuit (phase 7, mission Jorys 3 ; document §3.5).
// Le joueur touche un groupe en marche sur la ville : son personnage et ses héros ou bêtes au repos partent le combattre
// (combat auto, cinquième entrée de combat.js). Phase 8 (mission Jorys 2) : ils y vont à pied depuis le manoir (la marche
// est dessinée par socle/rendu, attaque.js), et le combat commence à la rencontre ; un groupe qui a atteint sa cible ne
// s'intercepte plus. Pendant ce combat, l'attaque attend (nuits.js). Une victoire arrête le
// groupe, qui laisse son butin ; une défaite ou une fuite ne fait rien perdre : le groupe reprend simplement sa marche.
// Réglages : data/guerre/equilibrage.json, clé attaques.interception.

import { auteurDuGeste } from '../socle/effets/auteurs.js';
import { donnees } from './etat.js';
import { combatEnCours, commencerCombatDeNuit, declarerLeCommencement, declarerLeRelachement, declarerSuiteDuCombat } from './combat.js';
import { forceDuMembre, membresLibres } from './expeditions.js';
import { uniteDuPersonnage } from './personnage.js';
import { arreterLeGroupe, attaqueEnCours, avancementDuGroupe, groupesDeLAttaque, lacherLeGroupe, prendreLeGroupe } from './nuits.js';
import { moi } from './commun.js';

function reglages() {
  return donnees().attaques.interception;
}

function groupeEnMarche(idGroupe) {
  return groupesDeLAttaque().find((groupe) => groupe.id === idGroupe && groupe.etat === 'marche') ?? null;
}

// Ceux qui accompagnent le personnage : les héros et bêtes au repos les plus forts (membresEnPlus au plus).
export function equipeDInterception() {
  const libres = [...membresLibres()].sort((a, b) => forceDuMembre(b) - forceDuMembre(a));
  return libres.slice(0, reglages().membresEnPlus);
}

// Pourquoi on ne peut pas intercepter ce groupe : 'attaque' (aucune attaque en cours), 'groupe' (il ne marche plus),
// 'arrive' (il a déjà atteint sa cible : trop tard, phase 8), 'combat' (un autre combat est en cours, ici ou, dans une
// partie commune, celui d'un autre joueur contre ce groupe : décision F4), ou null.
export function raisonDeNePasIntercepter(idGroupe) {
  if (!attaqueEnCours()) return 'attaque';
  if (!groupeEnMarche(idGroupe)) return 'groupe';
  if (avancementDuGroupe(idGroupe) >= 1) return 'arrive';
  if (combatEnCours() && !combatEnCours().issue) return 'combat';
  if (interceptePar(idGroupe) && interceptePar(idGroupe) !== moi()) return 'combat';
  return null;
}

// Partie commune (décision F4) : le pseudo du joueur qui intercepte ce groupe en ce moment, ou null. Il est marqué pour
// tous ; un autre joueur ne peut pas le prendre.
export function interceptePar(idGroupe) {
  return groupeEnMarche(idGroupe)?.pris ?? null;
}

// Lance le combat contre ce groupe : le personnage du joueur, avec uids (par défaut, l'équipe d'interception). Renvoie le
// combat, ou null si c'est impossible.
export function intercepter(idGroupe, uids = equipeDInterception()) {
  if (raisonDeNePasIntercepter(idGroupe)) return null;
  const groupe = groupeEnMarche(idGroupe);
  return commencerCombatDeNuit(reglages().etapeDuButin, uids, groupe.ennemis, [uniteDuPersonnage()], { groupe: idGroupe });
}

// À la fin d'une interception gagnée, le groupe est arrêté (par ce joueur, dans une partie commune). Perdue, il reprend sa
// marche (la marque de l'interception est retirée avec celle du combat).
function apresLeCombat({ issue, groupe }) {
  if (groupe && issue === 'victoire') arreterLeGroupe(groupe, 'joueur', auteurDuGeste() ?? moi());
}

export function brancherLInterception() {
  declarerSuiteDuCombat('nuit', apresLeCombat);
  // Chez le meneur, le groupe est pris par celui qui l'intercepte, puis relâché à la fin de son combat.
  declarerLeCommencement((marque, auteur) => (marque.sorte === 'nuit' && marque.groupe ? prendreLeGroupe(marque.groupe, auteur) : null));
  declarerLeRelachement((marque) => { if (marque.groupe) lacherLeGroupe(marque.groupe, marque.pseudo); });
}
