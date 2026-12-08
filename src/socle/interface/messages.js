// Messages courts en haut de l'écran, qui s'effacent seuls (V3-PA2, B4 et G12) : un seul à la fois, les suivants
// attendent leur tour dans une file. Une fenêtre ouverte les retient : aucun message ne passe sur une fenêtre ; ils
// reprennent quand la dernière fenêtre se ferme. Taille de la file et durée : data/socle/interface/equilibrage.json,
// clé messages (maximum : au-delà, le plus ancien en attente s'en va).

import { ecouter, lireDonnees, texte } from '../noyau/noyau.js';
import { creer } from './elements.js';

const MILLISECONDES_PAR_SECONDE = 1000;
const file = [];
let liste = null;
let enCours = false;

function conteneur() {
  if (!liste) {
    liste = creer('div.messages');
    document.getElementById('interface').append(liste);
    ecouter('fenetre_fermee', () => setTimeout(suivant, 0));
  }
  return liste;
}

// Une fenêtre est ouverte (son voile est posé dans #interface) : les messages attendent.
function uneFenetreEstOuverte() {
  return Boolean(document.querySelector('#interface > .voile'));
}

// Montre le premier message de la file, s'il n'y en a aucun à l'écran et qu'aucune fenêtre ne le retient.
function suivant() {
  if (enCours || !file.length || uneFenetreEstOuverte()) return;
  const { dureeSecondes } = lireDonnees('socle/interface').messages;
  const message = creer('div.message', { texte: file.shift() });
  message.style.animationDuration = `${dureeSecondes}s`;
  enCours = true;
  conteneur().replaceChildren(message);
  setTimeout(() => {
    message.remove();
    enCours = false;
    suivant();
  }, dureeSecondes * MILLISECONDES_PAR_SECONDE);
}

// Affiche le texte data/<zone>/textes.fr.json de cette clé, à son tour.
export function afficherMessage(zone, cle, variables) {
  const { maximum } = lireDonnees('socle/interface').messages;
  conteneur();
  file.push(texte(zone, cle, variables));
  while (file.length > maximum) file.shift();
  suivant();
}
