// Ce qui manque encore pour avoir des héros, les entraîner, les équiper et partir en expédition (phase 7, mission
// Jorys 4). L'écran « Héros » l'affiche à la place d'une liste vide : pour chaque bâtiment qui sert aux héros et qui
// n'est pas encore rénové, ce qu'il faut faire, lu dans la grille du manoir (ville) et dans les zones (zones.js) :
// attendre un niveau du manoir, libérer un quartier, chasser les ennemis d'une ruine, ou rénover.
// Réglages : data/guerre/equilibrage.json, clé cheminDesHeros. Textes : data/guerre/textes.fr.json (manque.*).

import { texte } from '../socle/noyau/noyau.js';
import { ficheDuBatiment, niveauDuBatiment } from '../socle/rendu/rendu.js';
import { estDebloque, niveauQuiDebloque } from '../ville/ville.js';
import { donnees } from './etat.js';
import { ruineOccupee, sousLeBrouillard } from './zones.js';

function reglages() {
  return donnees().cheminDesHeros;
}

// Ce que le manoir doit débloquer pour ce bâtiment : lui-même, et parfois une nouveauté de la grille (les héros).
function verrousDe(idBatiment) {
  return [idBatiment, ...(reglages().verrous[idBatiment] || [])];
}

// Le niveau du manoir qui ouvre ce bâtiment (le plus haut de ses verrous), ou null s'il est déjà ouvert.
function niveauDuManoirAttendu(idBatiment) {
  const fermes = verrousDe(idBatiment).filter((id) => !estDebloque(id));
  return fermes.length ? Math.max(...fermes.map((id) => niveauQuiDebloque(id))) : null;
}

function ligneDe(idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  const batiment = texte(fiche.zone, `batiment.${idBatiment}.nom`);
  const manoir = niveauDuManoirAttendu(idBatiment);
  if (manoir) return { id: idBatiment, cle: 'manque.manoir', variables: { batiment, n: manoir } };
  if (sousLeBrouillard(idBatiment)) return { id: idBatiment, cle: 'manque.brouillard', variables: { batiment, quartier: texte('socle/rendu', `quartier.${fiche.quartier}`) } };
  if (ruineOccupee(idBatiment)) return { id: idBatiment, cle: 'manque.ennemis', variables: { batiment } };
  return { id: idBatiment, cle: `manque.renover.${idBatiment}`, variables: { batiment } };
}

// Pour chaque bâtiment des héros pas encore rénové : { id, cle, variables } (texte de la zone guerre). Vide quand tout est là.
export function ceQuiManqueAuxHeros() {
  return reglages().batiments.filter((id) => ficheDuBatiment(id) && niveauDuBatiment(id) <= 0).map(ligneDe);
}
