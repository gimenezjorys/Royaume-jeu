// Les blessures (V2, mission S ; décision du 30 nov. 2026) : un héros tombé en combat est blessé un moment : il ne peut
// plus partir se battre, puis il revient tout seul. L'hôpital raccourcit ce repos (facteurDeSoin de la ville). Jamais
// un héros perdu ; le personnage et les bêtes ne sont pas blessés ; rien avant le manoir du réglage, ni pendant un
// combat d'apprentissage. Réglages : data/guerre/equilibrage.json, clé blessure.
// État : etat.guerre.blessures = { uid: heure de jeu de la guérison } (tempsDeJeu du noyau).

import { tempsDeJeu, texte } from '../socle/noyau/noyau.js';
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

// Le repos d'une blessure, raccourci par l'hôpital, en secondes de jeu.
export function dureeDeLaBlessure() {
  return Math.ceil(reglages().secondes / Math.max(1, facteurDeSoin()));
}

// À la fin d'un combat, là où la partie avance : les héros de l'équipe tombés sont blessés.
export function blesserLesTombes(combat) {
  if (combat.options?.apprentissage || niveauDuBatiment(MANOIR) < reglages().aPartirDuManoir) return;
  const tombes = combat.equipe.filter((unite) => unite.vie <= 0 && herosDe(unite.uid));
  if (!tombes.length) return;
  partie().blessures ??= {};
  const duree = dureeDeLaBlessure();
  for (const unite of tombes) partie().blessures[unite.uid] = tempsDeJeu() + duree;
  afficherMessage(ZONE, 'blessure.message', { noms: tombes.map((unite) => unite.nom).join(texte(ZONE, 'blessure.et')), s: duree });
}

// À appeler une fois, quand la guerre se branche (pas au chargement du module : cycle d'imports, piège 38).
export function brancherLesBlessures() {
  declarerMembresOccupes(herosBlesses);
}
