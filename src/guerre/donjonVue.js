// Ouvrir un donjon : la guerre fait entrer l'équipe, le moule des donjons de socle/rendu (Romain) la fait marcher de salle
// en salle et ouvre la scène de combat à chaque étage.

import { fermerPanneau } from '../socle/interface/interface.js';
import { ouvrirLeMouleDuDonjon } from '../socle/rendu/rendu.js';
import { entrerDansLeDonjon } from './donjons.js';

export function ouvrirLeDonjon(numero, uids) {
  fermerPanneau();
  if (!entrerDansLeDonjon(numero, uids)) return false;
  return ouvrirLeMouleDuDonjon();
}
