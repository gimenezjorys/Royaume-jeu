// Le revenu du monde (V1, mission Romain 6 ; conception §12.9) : libérer le monde nourrit le royaume. Une zone déclare
// une source (declarerRevenuDuMonde : les routes, les villages libres) qui rend son lot par jour. Le revenu se cumule
// pendant que le jeu tourne et pendant l'absence, jusqu'à joursMax jours ; la fenêtre « Pendant ton absence » ou « Tout
// ramasser » de la carte du monde l'encaisse d'un coup (le cumul repart de 0).
// Réglages : data/socle/economie, clé revenuDuMonde. État : etat.socle.economie.monde = { secondes } (cumul de jeu).

import { lireDonnees, partieDe, surChaqueTic } from '../noyau/noyau.js';
import { encaisser } from './stock.js';
import { jeMene } from './gestes.js';

const ZONE = 'socle/economie';
const sources = new Map(); // nom → { fournisseur, apres }

function reglages() {
  return lireDonnees(ZONE).revenuDuMonde;
}

function etat() {
  const economie = partieDe(ZONE);
  if (!economie.monde) economie.monde = { secondes: 0 };
  return economie.monde;
}

// Une source de revenu. fournisseur() renvoie le lot par jour { idRessource: n } ; apres(jours, lot) (facultatif) est
// appelé une fois le revenu encaissé (la source remet ses propres compteurs à zéro). Renvoie une fonction qui la retire.
// cumule : la source tient elle-même son cumul (les routes de la guerre, payées au tarif de chaque jour passé : E10) ;
// fournisseur() rend alors le lot déjà gagné, pas le lot par jour.
export function declarerRevenuDuMonde(nom, fournisseur, apres = null, cumule = false) {
  sources.set(nom, { fournisseur, apres, cumule });
  return () => sources.delete(nom);
}

// Fait avancer le cumul (le tic, et l'absence rattrapée) ; seul le joueur qui mène la partie le fait.
export function cumulerLeRevenuDuMonde(secondes) {
  if (!(secondes > 0) || !jeMene()) return;
  const { joursMax, secondesParJour } = reglages();
  etat().secondes = Math.min(joursMax * secondesParJour, etat().secondes + secondes);
}

export function joursDuMonde() {
  return etat().secondes / reglages().secondesParJour;
}

// Ce qui attend : [{ nom, lot }], un lot en nombres entiers par source, sans les sources vides.
export function revenusDuMonde() {
  const jours = joursDuMonde();
  const liste = [];
  for (const [nom, { fournisseur, cumule }] of sources) {
    const lot = {};
    const fois = cumule ? 1 : jours;
    for (const [id, n] of Object.entries(fournisseur() || {})) if (Math.floor(n * fois) > 0) lot[id] = Math.floor(n * fois);
    if (Object.keys(lot).length) liste.push({ nom, lot });
  }
  return liste;
}

// Fait entrer les revenus donnés (ceux de revenusDuMonde) et remet le cumul à zéro. Renvoie ce qui est vraiment entré.
export function encaisserLeRevenuDuMonde(revenus = revenusDuMonde()) {
  const jours = joursDuMonde();
  const total = {};
  for (const { lot } of revenus) for (const [id, n] of Object.entries(lot)) total[id] = (total[id] || 0) + n;
  const entre = encaisser(total);
  etat().secondes = 0;
  for (const { apres } of sources.values()) apres?.(jours, entre);
  return entre;
}

surChaqueTic(cumulerLeRevenuDuMonde);
