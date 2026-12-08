// Les blessures (V2, mission S ; décision du 30 nov. 2026) : un héros tombé en combat est blessé un moment : il ne peut
// plus partir se battre, puis il revient tout seul. L'hôpital raccourcit ce repos (facteurDeSoin de la ville). Jamais
// un héros perdu ; le personnage et les bêtes ne sont pas blessés ; rien avant le manoir du réglage, ni pendant un
// combat d'apprentissage. Réglages : data/guerre/equilibrage.json, clé blessure.
// État : etat.guerre.blessures = { uid: heure de jeu de la guérison } (tempsDeJeu du noyau).

import { ecouter, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { niveauDuBatiment } from '../socle/rendu/rendu.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { facteurDeSoin } from '../ville/ville.js';
import { ZONE, donnees, partie } from './etat.js';
import { declarerMembresOccupes } from './expeditions.js';
import { herosDe } from './heros.js';

const MANOIR = 'manoir';

function reglages() {
  return donnees().blessure;
}

// Le repos qu'il reste à ce héros, en secondes de jeu (0 : il n'est pas blessé).
export function blessureDe(uid) {
  return Math.max(0, Math.ceil((partie().blessures?.[uid] ?? 0) - tempsDeJeu()));
}

// Les héros encore blessés ; ceux qui sont guéris sortent de la liste.
export function herosBlesses() {
  const blessures = partie().blessures ?? {};
  for (const uid of Object.keys(blessures)) if (blessureDe(uid) <= 0 || !herosDe(uid)) delete blessures[uid];
  return Object.keys(blessures);
}

// Soigner ce héros tout de suite (V3-PA6 : le geste de l'hôpital, src/ville/hopital.js) : il repart au combat. Faux s'il
// n'était pas blessé.
export function soignerLeHeros(uid) {
  if (blessureDe(uid) <= 0) return false;
  delete partie().blessures[uid];
  return true;
}

// Le repos d'une blessure, raccourci par l'hôpital, en secondes de jeu.
export function dureeDeLaBlessure() {
  return Math.ceil(reglages().secondes / Math.max(1, facteurDeSoin()));
}

// À la fin d'un combat, là où la partie avance : les héros de l'équipe tombés sont blessés.
export function blesserLesTombes(combat) {
  // La tour sans fin (V3, mission JA5) : une défaite n'y coûte rien (options.sansBlessure).
  if (combat.options?.apprentissage || combat.options?.sansBlessure || niveauDuBatiment(MANOIR) < reglages().aPartirDuManoir) return;
  const tombes = combat.equipe.filter((unite) => unite.vie <= 0 && herosDe(unite.uid));
  if (!tombes.length) return;
  partie().blessures ??= {};
  const duree = dureeDeLaBlessure();
  for (const unite of tombes) partie().blessures[unite.uid] = tempsDeJeu() + duree;
  const message = { noms: tombes.map((unite) => unite.nom).join(texte(ZONE, 'blessure.et')), s: duree };
  // Le résultat d'un combat montré occupe le haut de l'écran (E13) : le message attend qu'il se ferme.
  if (combat.aLEcran) enAttente = message;
  else afficherMessage(ZONE, 'blessure.message', message);
}

let enAttente = null;
function direLesBlessures() {
  if (enAttente) afficherMessage(ZONE, 'blessure.message', enAttente);
  enAttente = null;
}

// À appeler une fois, quand la guerre se branche (pas au chargement du module : cycle d'imports, piège 43).
export function brancherLesBlessures() {
  declarerMembresOccupes(herosBlesses);
  ecouter('combat_oublie', direLesBlessures);
  ecouter('combat_prepare', direLesBlessures);
}
