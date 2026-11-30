// Ouvrir un combat : la guerre le commence, la scène de combat de socle/rendu (Romain) le dessine et revient d'où l'on vient.

import { fermerPanneau } from '../socle/interface/interface.js';
import { ouvrirSceneDeCombat } from '../socle/rendu/rendu.js';
import { commencerCombat, fuir, oublierLeCombat } from './combat.js';

export function ouvrirLeCombat(numero, uids) {
  fermerPanneau();
  if (!commencerCombat(numero, uids, { preparer: true })) return false;
  if (ouvrirSceneDeCombat()) return true;
  // La scène n'a pas pu s'ouvrir : le combat commencé ne doit pas bloquer les suivants.
  fuir();
  oublierLeCombat();
  return false;
}
