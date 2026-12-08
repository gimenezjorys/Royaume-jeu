// Engrais de l'alchimiste (document §3.1) : une dose mise dans un bâtiment marqué « engrais » (la ferme) multiplie
// sa production pendant un temps de jeu ; une autre dose rallonge ce temps, jusqu'à un maximum.
// Chiffres : data/tycoon/equilibrage.json, clé engrais. Événement émis : engrais_mis.

import { emettre, lireDonnees, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { ficheRessource, quantite, retirer } from '../socle/economie/economie.js';
import { ZONE, batiment, ficheDe } from './etat.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

const SECONDES_PAR_MINUTE = 60;

function reglages() {
  return lireDonnees(ZONE).engrais;
}

// Secondes d'engrais qui restent sur ce bâtiment.
export function engraisRestant(idBatiment) {
  return Math.max(0, (batiment(idBatiment).engraisJusqua || 0) - tempsDeJeu());
}

// Ce qui multiplie la production tant que l'engrais agit.
export function facteurDEngrais(idBatiment) {
  return engraisRestant(idBatiment) > 0 ? reglages().facteur : 1;
}

// Pourquoi on ne peut pas mettre d'engrais : 'batiment', 'stock', 'plein', ou null.
export function raisonDeNePasMettreDEngrais(idBatiment) {
  const { ressource, secondes, secondesMax } = reglages();
  if (!ficheDe(idBatiment).engrais || batiment(idBatiment).niveau <= 0) return 'batiment';
  if (quantite(ressource) < 1) return 'stock';
  if (engraisRestant(idBatiment) + secondes > secondesMax) return 'plein';
  return null;
}

// Les doses qu'un toucher pose : au plus dosesParToucher, autant qu'il y en a et qu'il en tient avant le maximum.
function dosesAPoser(idBatiment) {
  const { ressource, secondes, secondesMax, dosesParToucher } = reglages();
  const place = Math.floor((secondesMax - engraisRestant(idBatiment)) / secondes);
  return Math.max(0, Math.min(dosesParToucher, Math.floor(quantite(ressource)), place));
}

// Met les doses d'un toucher (C-D17 : jusqu'à six d'un coup) : les paie dans le stock et rallonge la durée.
function jouerMettreDeLEngrais(idBatiment) {
  if (raisonDeNePasMettreDEngrais(idBatiment)) return false;
  const { ressource, secondes } = reglages();
  const doses = dosesAPoser(idBatiment);
  retirer(ressource, doses);
  batiment(idBatiment).engraisJusqua = tempsDeJeu() + engraisRestant(idBatiment) + secondes * doses;
  emettre('engrais_mis', { id: idBatiment, secondes: engraisRestant(idBatiment) });
  return true;
}

// Le bouton Engrais du bâtiment, sous lui sur la ville (phase 7, mission Paulin 2 : infosDuBatiment(id).actions) :
// l'icône de la ressource ; impossible sans engrais en stock, ou quand une dose de plus dépasserait le maximum.
export function actionDEngrais(idBatiment) {
  const { ressource } = reglages();
  const raison = raisonDeNePasMettreDEngrais(idBatiment);
  const m = Math.ceil(engraisRestant(idBatiment) / SECONDES_PAR_MINUTE);
  return {
    id: 'engrais',
    icone: ficheRessource(ressource).icone,
    texte: texte(ZONE, 'action.engrais'),
    possible: !raison,
    raison: raison ? texte(ZONE, `action.raison.engrais.${raison}`, { m }) : null,
    auTap: () => mettreDeLEngrais(idBatiment),
  };
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function mettreDeLEngrais(...args) {
  return faire('tycoon.mettreDeLEngrais', ...args);
}
declarerGeste('tycoon.mettreDeLEngrais', jouerMettreDeLEngrais, {
  raison: (idBatiment) => (['stock', 'plein'].includes(raisonDeNePasMettreDEngrais(idBatiment)) ? actionDEngrais(idBatiment).raison : null),
});
