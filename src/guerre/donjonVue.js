// Ouvrir un donjon : la guerre fait entrer l'équipe, le moule des donjons de socle/rendu (Romain) la fait marcher de salle
// en salle et ouvre la scène de combat à chaque étage.

import { fermerPanneau } from '../socle/interface/interface.js';
import { ouvrirLeMouleDuDonjon } from '../socle/rendu/rendu.js';
import { descenteEnCours, entrerDansLeDonjon } from './donjons.js';

// Une descente déjà en cours dans ce donjon (retrouvée après un rechargement) reprend à son étage.
export function descenteAReprendre(numero) {
  const descente = descenteEnCours();
  return Boolean(descente && descente.phase !== 'termine' && descente.etape === numero);
}

// La porte de la tour sans fin (V3, mission JA5) : une ligne de la fenêtre des expéditions, à côté des donjons.
export { porteDeLaTour } from './tourVue.js';

export function ouvrirLeDonjon(numero, uids) {
  fermerPanneau();
  if (!descenteAReprendre(numero) && !entrerDansLeDonjon(numero, uids)) return false;
  return ouvrirLeMouleDuDonjon();
}
