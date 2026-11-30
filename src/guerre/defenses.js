// Défenses générales en action (document §3.5) : remparts, tours et pièges ajoutent leur part à la défense de toutes les branches
// du jeu, plus ou moins selon la faction (contres) ; les monstres cassent les défenses mais craignent les armes du forgeron
// portées par les héros au repos ; la tour de guet allonge le préavis. Elles se branchent sur les attaques de nuits.js.
// Réglages : data/guerre/equilibrage.json, clé defenses.

import { texte } from '../socle/noyau/noyau.js';
import { ZONE, donnees } from './etat.js';
import { niveauDe, valeurDuNiveau } from './batiments.js';
import { herosDe } from './heros.js';
import { membresLibres } from './expeditions.js';
import { declarerContribution } from './nuits.js';

export const DEFENSES = ['remparts', 'tours', 'pieges'];

function reglages() {
  return donnees().defenses;
}

function herosAuRepos() {
  return membresLibres().map(herosDe).filter(Boolean);
}

// Ce que chaque défense apporte contre une faction : [{ id, nom, valeur }], armes des héros comprises (contre les monstres).
export function detailDeLaDefense(faction) {
  const detail = DEFENSES.filter((id) => niveauDe(id) > 0).map((id) => ({
    id, nom: texte(ZONE, `batiment.${id}.nom`), valeur: Math.round(valeurDuNiveau(id, niveauDe(id)) * (reglages()[id].contre[faction] ?? 1)),
  }));
  if (faction === 'monstres') {
    const armes = herosAuRepos().filter((h) => h.equipement.arme).length;
    if (armes) detail.push({ id: 'armes', nom: texte(ZONE, 'equipement.epee.nom'), valeur: armes * reglages().armesContreMonstres });
  }
  return detail;
}

export function defenseGenerale(faction) {
  return detailDeLaDefense(faction).reduce((total, d) => total + d.valeur, 0);
}

export function brancherLesDefenses() {
  declarerContribution('defense', (branche, faction) => defenseGenerale(faction));
  declarerContribution('preavis', () => valeurDuNiveau('tour_de_guet', niveauDe('tour_de_guet')));
}
