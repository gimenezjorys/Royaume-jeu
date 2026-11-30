// Ressources génériques : or, blé, puis bois, épées, matériaux rares… sont toutes le même type d'objet.
// Une ressource = une fiche dans data/socle/economie/equilibrage.json (clé ressources) : en ajouter une ne change pas ce code.

import { lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { imageDe } from '../effets/images.js';

const ZONE = 'socle/economie';
const avecLIconePeinte = new WeakMap();

// L'icône d'une ressource vient du registre général des images quand elle y est (phase 8, mission Paulin 4 : icône
// peinte « icone-<id> », registre de Jorys 7) ; sinon, l'ancienne icône de la fiche. La fiche rendue est une copie.
function avecSonIcone(fiche) {
  if (!avecLIconePeinte.has(fiche)) avecLIconePeinte.set(fiche, { ...fiche, icone: imageDe(`icone-${fiche.id}`, fiche.icone) });
  return avecLIconePeinte.get(fiche);
}

// Les clés qui commencent par « _ » sont des notes dans les données, pas des fiches.
function estUneFiche([cle]) {
  return !cle.startsWith('_');
}

// Toutes les fiches de ressources, dans l'ordre des données.
export function listeDesRessources() {
  return Object.entries(lireDonnees(ZONE).ressources).filter(estUneFiche).map(([, fiche]) => avecSonIcone(fiche));
}

// La fiche d'une ressource. Un id inconnu est une erreur : une faute de frappe se voit tout de suite.
export function ficheRessource(idRessource) {
  const fiche = lireDonnees(ZONE).ressources[idRessource];
  if (!fiche || idRessource.startsWith('_')) throw new Error(`ressource inconnue : ${idRessource}`);
  return avecSonIcone(fiche);
}

// Le nom affiché d'une ressource (data/socle/economie/textes.fr.json).
export function nomDeRessource(idRessource) {
  return texte(ZONE, `ressource.${ficheRessource(idRessource).id}`);
}

// Vrai si la ressource est déjà entrée une fois dans le stock (l'album la montre alors).
export function estDecouverte(idRessource) {
  return Boolean((partieDe(ZONE).vues || {})[ficheRessource(idRessource).id]);
}

// Les fiches des ressources que le joueur a déjà eues, dans l'ordre des données.
export function ressourcesDecouvertes() {
  return listeDesRessources().filter((fiche) => estDecouverte(fiche.id));
}

// Celles à montrer dans la barre du haut : les ressources découvertes, sauf celles dont la fiche dit « barre »: false
// (matériaux rares et équipements, rangés dans l'album).
export function ressourcesVues() {
  return ressourcesDecouvertes().filter((fiche) => fiche.barre !== false);
}
