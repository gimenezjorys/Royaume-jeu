// Recettes au choix (forgeron : outils ou armes ; alchimiste : engrais ou potions). Une fiche avec « recettes » fabrique
// une seule chose à la fois ; on change par son bouton Fabrique, sur la ville : la suivante possible à ce niveau (niveauMin).
// Ce qui restait dans le rayon pour l'ancienne recette retourne au stock ; la réserve déjà produite reste à récolter.
// Événement émis : recette_changee.

import { emettre, texte } from '../socle/noyau/noyau.js';
import { ajouter, ficheRessource, nomDeRessource } from '../socle/economie/economie.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { ZONE, batiment, ficheDe, recetteDe } from './etat.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

// Les recettes que le niveau actuel permet.
export function recettesPossibles(idBatiment) {
  const { niveau } = batiment(idBatiment);
  return (ficheDe(idBatiment).recettes || []).filter((recette) => niveau >= recette.niveauMin);
}

function rendreLeRayon(idBatiment) {
  const { rayon } = batiment(idBatiment);
  for (const [id, n] of Object.entries(rayon)) {
    const rendu = ajouter(id, Math.floor(n));
    rayon[id] = n - rendu;
    if (rayon[id] <= 0) delete rayon[id];
  }
}

// Choisit une recette possible ; renvoie faux sinon.
function jouerChoisirRecette(idBatiment, idRecette) {
  if (!recettesPossibles(idBatiment).some((recette) => recette.id === idRecette)) return false;
  if (recetteDe(idBatiment).id === idRecette) return true;
  rendreLeRayon(idBatiment);
  batiment(idBatiment).recette = idRecette;
  emettre('recette_changee', { id: idBatiment, recette: idRecette });
  return true;
}

// Passe à la recette possible suivante (et revient à la première après la dernière).
export function recetteSuivante(idBatiment) {
  const possibles = recettesPossibles(idBatiment);
  const rang = possibles.findIndex((recette) => recette.id === recetteDe(idBatiment).id);
  return choisirRecette(idBatiment, possibles[(rang + 1) % possibles.length].id);
}

// Ce que le bâtiment fabrique en ce moment : l'id de la ressource.
function produitDe(idBatiment) {
  return Object.keys(recetteDe(idBatiment).productionDeBase)[0];
}

// Passe à la fabrication suivante et le dit (message court).
function changerDeFabrication(idBatiment) {
  if (!recetteSuivante(idBatiment)) return;
  afficherMessage(ZONE, 'action.recette.changee', { batiment: texte(ZONE, `batiment.${idBatiment}.nom`), produit: nomDeRessource(produitDe(idBatiment)).toLowerCase() });
}

// Le bouton Fabrique du bâtiment, sous lui sur la ville (phase 7, mission Paulin 2 : infosDuBatiment(id).actions) :
// l'icône de ce qu'il fabrique ; un tap passe à la fabrication suivante. Impossible tant qu'une seule est possible.
export function actionDeRecette(idBatiment) {
  const produit = produitDe(idBatiment);
  const seule = recettesPossibles(idBatiment).length <= 1;
  return {
    id: 'recette',
    icone: ficheRessource(produit).icone,
    texte: texte(ZONE, 'action.recette'),
    possible: !seule,
    raison: seule ? texte(ZONE, 'action.raison.recette', { batiment: texte(ZONE, `batiment.${idBatiment}.nom`), produit: nomDeRessource(produit).toLowerCase() }) : null,
    auTap: () => changerDeFabrication(idBatiment),
  };
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function choisirRecette(...args) {
  return faire('tycoon.choisirRecette', ...args);
}
declarerGeste('tycoon.choisirRecette', jouerChoisirRecette, { unique: true });
