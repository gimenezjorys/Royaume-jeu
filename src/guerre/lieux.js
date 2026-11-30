// Les lieux attaqués (V1, mission A4 ; conception §12.6). Un lieu est un camp, une zone, une ville ou un donjon, nommé comme
// dans lieuDeLAttaque (combat.js) : camp:3, zone:<id>, ville:<id>, donjon:<étape>. Pour chacun, la partie garde sa meilleure
// note de victoire (0 à 3 étoiles), si les gemmes des 3 étoiles sont déjà données, et le couloir que l'ennemi a retenu de la
// dernière attaque (il le renforce la fois suivante, l'écran de préparation le dit).
// État : etat.guerre.lieux = { id: { etoiles, gemmes, appris } }. Réglages : data/guerre/equilibrage.json, clé combat
// (etoiles, apprend, renfortAppris, partEnCasDeDefaite). Événement émis : etoiles_gagnees.

import { emettre } from '../socle/noyau/noyau.js';
import { GEMME, encaisser } from '../socle/economie/economie.js';
import { donnees, partie } from './etat.js';

function reglages() {
  return donnees().combat;
}

function ficheDuLieu(id) {
  return partie().lieux[id];
}

// La meilleure note du lieu, de 0 (jamais gagné) à 3 : le nom que les autres voies utilisent.
export function etoilesDuLieu(id) {
  return ficheDuLieu(id)?.etoiles ?? 0;
}

// Le couloir que l'ennemi a retenu de la dernière attaque de ce lieu, ou null.
export function couloirAppris(id) {
  return ficheDuLieu(id)?.appris ?? null;
}

// Les étoiles d'une victoire : 1, plus 1 si elle est rapide, plus 1 si l'équipe a perdu peu de combattants.
export function etoilesDeLaVictoire(temps, pertes) {
  const { tempsMax, pertesMax } = reglages().etoiles;
  return 1 + Number(temps <= tempsMax) + Number(pertes <= pertesMax);
}

// Joue ce qu'une attaque laisse au lieu (là où la partie avance) : le couloir retenu par l'ennemi, la note si elle
// s'améliore, les gemmes de la première fois à 3 étoiles. resultat : celui du combat (lieu, sorte, issue, etoiles, charge).
// Renvoie { gemmes } : ce qui est entré.
export function noterLAttaque({ lieu, sorte, issue, etoiles, charge }) {
  if (!lieu) return { gemmes: 0 };
  const lieux = partie().lieux;
  const fiche = lieux[lieu] || (lieux[lieu] = { etoiles: 0, gemmes: false, appris: null });
  if (reglages().apprend.includes(sorte) && charge) fiche.appris = charge;
  if (issue !== 'victoire' || etoiles <= fiche.etoiles) return { gemmes: 0 };
  const avant = fiche.etoiles;
  fiche.etoiles = etoiles;
  emettre('etoiles_gagnees', { lieu, etoiles, avant });
  if (etoiles < 3 || fiche.gemmes) return { gemmes: 0 };
  fiche.gemmes = true;
  return { gemmes: encaisser({ [GEMME]: reglages().etoiles.gemmes })[GEMME] || 0 };
}

// Migration : un lieu déjà gagné reçoit 1 étoile (les camps et donjons franchis, les zones et ruines libérées, les villes
// prises). Un lieu qui a déjà sa fiche n'est pas touché : repasser ne change rien.
export function migrerLesLieux(ancienne = {}) {
  const lieux = { ...ancienne.lieux };
  const gagne = (id) => { if (!lieux[id]) lieux[id] = { etoiles: 1, gemmes: false, appris: null }; };
  const franchies = ancienne.carte?.franchies ?? 0;
  for (const etape of donnees().carte.etapes.filter((e) => e.numero <= franchies)) {
    if (etape.etages) gagne(`donjon:${etape.numero}`);
    else if (etape.ennemis) gagne(`camp:${etape.numero}`);
  }
  for (const id of Object.keys(ancienne.zones?.liberees || {}).filter((cle) => ancienne.zones.liberees[cle])) gagne(`zone:${id}`);
  for (const id of Object.keys(ancienne.zones?.nettoyees || {}).filter((cle) => ancienne.zones.nettoyees[cle])) gagne(`zone:${id}`);
  for (const [id, ville] of Object.entries(ancienne.villes || {})) if (ville?.prise) gagne(`ville:${id}`);
  return lieux;
}
