// La banque (phase 4, document §3.1 et §3.5) : son coffre met une part de chaque ressource à l'abri du pillage.
// Le tycoon déclare cette protection au coffre de socle/economie ; les attaques de la guerre ne volent que le reste.
// Réglages : data/tycoon/equilibrage.json, fiche batiments.banque, clé coffre.

import { declarerProtection } from '../socle/economie/economie.js';
import { batiment, fiches } from './etat.js';

// Ce que le coffre d'un bâtiment garde de cette ressource à ce niveau ; 0 en ruine ou pour un bâtiment sans coffre.
export function coffreDuNiveau(fiche, niveau, idRessource) {
  if (!fiche.coffre || niveau <= 0) return 0;
  const { base, croissance, facteurs = {} } = fiche.coffre;
  return Math.round(base * Math.pow(croissance, niveau - 1) * (facteurs[idRessource] ?? 1));
}

// Tout ce que les coffres du tycoon protègent de cette ressource.
function protectionDuTycoon(idRessource) {
  return fiches().reduce((total, fiche) => total + coffreDuNiveau(fiche, batiment(fiche.id).niveau, idRessource), 0);
}

export function brancherLaBanque() {
  declarerProtection('tycoon', protectionDuTycoon);
}
