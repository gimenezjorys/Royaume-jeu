// Panneau de test, visible seulement quand l'adresse du jeu se termine par ?debug=1. Repris de Fort Boutique.
// Chaque zone y ajoute ses triches : declarerTriche(zone, cle, fonction, variables) pose un bouton,
// dont le texte vient de data/<zone>/textes.fr.json. La ligne d'état montre où en est l'horloge.

import { estNuit, jeuEnLocal, jourDeJeu, pseudoConnecte, secondesAvantChangement, texte, vitesseDuTemps } from '../noyau/noyau.js';
import { afficherMessage } from './messages.js';
import { creer } from './elements.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const RAFRAICHISSEMENT_MS = 250;
const triches = [];
let liste = null;

// V2, mission M : avec un compte, sur le jeu en ligne, le serveur tient ce qui a de la valeur ; une triche du panneau
// (temps accéléré, ressources, absence simulée) y est refusée. Elle reste permise sans compte, et sur un jeu ouvert en
// local contre le serveur d'essai (npm run serveur), où le serveur notera simplement le compte suspect.
function trichesRefusees() {
  return Boolean(pseudoConnecte()) && !jeuEnLocal();
}

// V2, mission C : le panneau n'existe que sur un jeu ouvert en local (cet ordinateur, réseau de la maison). Sur le jeu en
// ligne, ?debug=1 est sans effet, avec ou sans compte.
export function trichesPermises() {
  return jeuEnLocal() && /[?&]debug=1(?:&|$)/.test(window.location.search);
}

function poserBouton({ zone, cle, fonction, variables }) {
  const bouton = creer('button.triche', { type: 'button', texte: texte(zone, cle, variables) });
  surTap(bouton, () => (trichesRefusees() ? afficherMessage(ZONE, 'triches.refus_en_ligne') : fonction()));
  liste.append(bouton);
}

export function declarerTriche(zone, cle, fonction, variables) {
  const triche = { zone, cle, fonction, variables };
  triches.push(triche);
  if (liste) poserBouton(triche);
}

function texteDeLEtat() {
  return texte(ZONE, estNuit() ? 'triches.etat.nuit' : 'triches.etat.jour', {
    jour: jourDeJeu(),
    reste: Math.ceil(secondesAvantChangement()),
    vitesse: vitesseDuTemps(),
  });
}

// Pose le panneau, replié. Sans ?debug=1 dans l'adresse, rien n'est affiché.
export function afficherTriches() {
  if (!trichesPermises() || liste) return;
  const etat = creer('div.triches-etat');
  liste = creer('div.triches-liste', { hidden: true }, [etat]);
  const ouvrir = creer('button.triche', { type: 'button', texte: texte(ZONE, 'triches.titre') });
  surTap(ouvrir, () => { liste.hidden = !liste.hidden; });
  document.getElementById('interface').append(creer('div.triches', {}, [ouvrir, liste]));
  for (const triche of triches) poserBouton(triche);
  setInterval(() => { etat.textContent = texteDeLEtat(); }, RAFRAICHISSEMENT_MS);
}
