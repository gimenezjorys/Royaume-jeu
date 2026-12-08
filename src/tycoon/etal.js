// L'étal du butin au magasin (document §4, « vendre au magasin le butin des donjons ») : on y pose des matériaux rares,
// des équipements ou des potions pris dans le stock ; un client en achète un à intervalle régulier, plus vite quand
// le magasin monte, payé valeur × prime × bonus de réputation, en or. On peut reprendre ce qui n'est pas vendu.
// Chiffres : data/tycoon/equilibrage.json, clé etalDuButin. Événement émis : butin_vendu.

import { emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { ajouter, ficheRessource, listeDesRessources, quantite, retirer } from '../socle/economie/economie.js';
import { ZONE, batiment, fiches } from './etat.js';
import { bonusDeReputation } from './production.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

function reglages() {
  return lireDonnees(ZONE).etalDuButin;
}

// Le bâtiment qui a l'étal (le magasin), ou null.
export function magasinDeLEtal() {
  return fiches().find((fiche) => fiche.etalDuButin)?.id ?? null;
}

function etal() {
  return batiment(magasinDeLEtal()).etal;
}

export function objetsALEtal() {
  return Object.values(etal()).reduce((total, n) => total + n, 0);
}

export function placesDeLEtal() {
  return reglages().placesParNiveau * batiment(magasinDeLEtal()).niveau;
}

// Les ressources qu'on peut vendre à l'étal (types de la clé etalDuButin).
export function ressourcesDuButin() {
  return listeDesRessources().filter((fiche) => reglages().types.includes(fiche.type));
}

// Le prix d'un objet du butin à l'étal, en or.
export function prixALEtal(idRessource) {
  return Math.round(ficheRessource(idRessource).valeur * reglages().prime * bonusDeReputation(magasinDeLEtal()));
}

export function peutPoser(idRessource) {
  return quantite(idRessource) >= 1 && objetsALEtal() < placesDeLEtal();
}

// Pose un objet du stock sur l'étal.
function jouerPoser(idRessource) {
  if (!ressourcesDuButin().some((fiche) => fiche.id === idRessource) || !peutPoser(idRessource)) return false;
  retirer(idRessource, 1);
  etal()[idRessource] = (etal()[idRessource] || 0) + 1;
  if (objetsALEtal() === 1) batiment(magasinDeLEtal()).etalAttente = secondesParVente();
  return true;
}

// Pose tout ce qui tient, les objets les plus chers d'abord (C-D16 : un toucher au lieu de trente). Renvoie le nombre posé.
function jouerPoserTout() {
  let poses = 0;
  const parPrix = ressourcesDuButin().map((fiche) => fiche.id).sort((a, b) => prixALEtal(b) - prixALEtal(a));
  for (const id of parPrix) while (peutPoser(id) && jouerPoser(id)) poses += 1;
  return poses;
}

// Reprend un objet de l'étal (il retourne au stock).
function jouerReprendre(idRessource) {
  if (!etal()[idRessource] || ajouter(idRessource, 1) < 1) return false;
  etal()[idRessource] -= 1;
  if (!etal()[idRessource]) delete etal()[idRessource];
  return true;
}

function secondesParVente() {
  return reglages().secondesParObjet / Math.max(1, batiment(magasinDeLEtal()).niveau);
}

// Secondes avant la prochaine vente, ou null si l'étal est vide.
export function prochaineVente() {
  return objetsALEtal() ? batiment(magasinDeLEtal()).etalAttente : null;
}

function vendreUnObjet() {
  const [idRessource] = Object.keys(etal()).sort((a, b) => prixALEtal(b) - prixALEtal(a));
  const or = prixALEtal(idRessource);
  etal()[idRessource] -= 1;
  if (!etal()[idRessource]) delete etal()[idRessource];
  ajouter('or', or);
  emettre('butin_vendu', { id: idRessource, or });
}

// À chaque tic : un client achète l'objet le plus cher quand l'attente est finie.
export function avancerLEtal(secondes) {
  const id = magasinDeLEtal();
  if (!id || batiment(id).niveau <= 0 || !objetsALEtal()) return;
  const magasin = batiment(id);
  magasin.etalAttente -= secondes;
  while (magasin.etalAttente <= 0 && objetsALEtal()) {
    vendreUnObjet();
    magasin.etalAttente += secondesParVente();
  }
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function poser(...args) {
  return faire('tycoon.poserALEtal', ...args);
}
declarerGeste('tycoon.poserALEtal', jouerPoser, { raison: () => texte(ZONE, 'refus.etal') });

export function poserTout(...args) {
  return faire('tycoon.poserToutALEtal', ...args);
}
declarerGeste('tycoon.poserToutALEtal', jouerPoserTout, { refus: (poses) => !(poses > 0), raison: () => texte(ZONE, 'refus.etal') });

export function reprendre(...args) {
  return faire('tycoon.reprendreDeLEtal', ...args);
}
declarerGeste('tycoon.reprendreDeLEtal', jouerReprendre, { raison: () => texte(ZONE, 'refus.etal.reprendre') });
