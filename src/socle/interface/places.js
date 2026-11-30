// Les barres qu'on cache et les places réservées de l'écran de jeu (phase 8, mission Paulin 3).
// - masquerLesBarres(raison) et montrerLesBarres(raison) : pendant un combat ou une scène de l'histoire, la barre du bas
//   (Ville, Héros, Carte, Quêtes), le bandeau de l'objectif et les boutons posés à une place réservée s'effacent ; en haut,
//   il ne reste que les ressources et le portrait. Les raisons s'empilent : les barres reviennent quand il n'en reste
//   aucune. Une raison de la liste des données (barres.masquer.tout, la scène de l'histoire) cache aussi le haut.
//   L'écran le sait par deux classes de #interface : barres-masquees et barres-toutes-masquees (interface.css), et par
//   data-barres-masquees, la liste des raisons (pendant un combat, « combat » : l'alerte de nuit se cache aussi).
// - placeDansLaBarre(id, element) : pose un bouton à la place que la barre lui réserve (le bouton Aide, Tout ramasser) ;
//   la place elle-même est dans interface.css, au nom de la place (data-place). Les places permises : barres.places.
// Ce fichier n'importe que le noyau : les autres zones l'utilisent sans cycle d'imports.

import { lireDonnees, noter } from '../noyau/noyau.js';

const ZONE = 'socle/interface';
const raisons = new Set();

function reglages() {
  return lireDonnees(ZONE).barres;
}

function ecran() {
  return document.getElementById('interface');
}

function appliquer() {
  const racine = ecran();
  if (!racine) return;
  const tout = reglages().masquer.tout;
  racine.classList.toggle('barres-masquees', raisons.size > 0);
  racine.classList.toggle('barres-toutes-masquees', [...raisons].some((raison) => tout.includes(raison)));
  if (raisons.size) racine.dataset.barresMasquees = [...raisons].join(' ');
  else delete racine.dataset.barresMasquees;
}

export function masquerLesBarres(raison) {
  raisons.add(raison);
  appliquer();
}

export function montrerLesBarres(raison) {
  raisons.delete(raison);
  appliquer();
}

// Vrai tant qu'une raison cache les barres (un combat, une scène).
export function barresMasquees() {
  return raisons.size > 0;
}

// Pose l'élément à sa place réservée, sur l'écran de jeu, et le renvoie. Un nom de place inconnu est noté au journal :
// l'élément est posé quand même, sans place particulière.
export function placeDansLaBarre(id, element) {
  if (!reglages().places.includes(id)) noter('place inconnue dans la barre', id);
  element.classList.add('place-barre');
  element.dataset.place = id;
  ecran().append(element);
  return element;
}
