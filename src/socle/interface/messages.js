// Messages courts en haut de l'écran, qui s'effacent seuls. Repris de Fort Boutique.
// Nombre de messages à la fois et durée : data/socle/interface/equilibrage.json, clé messages.

import { lireDonnees, texte } from '../noyau/noyau.js';
import { creer } from './elements.js';

const MILLISECONDES_PAR_SECONDE = 1000;
let liste = null;

function conteneur() {
  if (!liste) {
    liste = creer('div.messages');
    document.getElementById('interface').append(liste);
  }
  return liste;
}

// Affiche le texte data/<zone>/textes.fr.json de cette clé. Au-delà du maximum, le plus ancien s'en va.
export function afficherMessage(zone, cle, variables) {
  const { maximum, dureeSecondes } = lireDonnees('socle/interface').messages;
  const message = creer('div.message', { texte: texte(zone, cle, variables) });
  message.style.animationDuration = `${dureeSecondes}s`;
  conteneur().append(message);
  while (liste.children.length > maximum) liste.firstChild.remove();
  setTimeout(() => message.remove(), dureeSecondes * MILLISECONDES_PAR_SECONDE);
}
