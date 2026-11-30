// Puissance globale du royaume (document §3.5) : la somme des niveaux de tous les bâtiments des trois domaines,
// ceux des quartiers listés dans les données comptés plus (militaires × 1,5). Elle n'est pas gardée dans l'état :
// elle se recalcule à partir des niveaux. Elle fera le rang des ennemis (phase 4) ; elle fait avancer la route du royaume.
// Réglages : data/guerre/equilibrage.json, clé puissance.

import { ecouter, emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { ficheDuBatiment, niveauDuBatiment } from '../socle/rendu/rendu.js';
import { afficherMessage } from '../socle/interface/interface.js';

const ZONE = 'guerre';
const DOMAINES = ['tycoon', 'ville', 'guerre'];

let derniere = null;

function reglages() {
  return lireDonnees(ZONE).puissance;
}

// Tous les bâtiments qui ont une fiche, dans les trois domaines.
export function tousLesBatiments() {
  return DOMAINES.flatMap((zone) => Object.keys(lireDonnees(zone).batiments || {}).filter((id) => !id.startsWith('_')));
}

function poidsDe(idBatiment) {
  return reglages().multiplicateurParQuartier[ficheDuBatiment(idBatiment).quartier] ?? 1;
}

// La puissance actuelle (nombre entier, arrondi vers le bas).
export function puissanceGlobale() {
  const somme = tousLesBatiments().reduce((total, id) => total + niveauDuBatiment(id) * poidsDe(id), 0);
  return Math.floor(somme);
}

// Recalcule et prévient si elle a changé. Au chargement d'une partie, prévient sans message.
function recalculer(avecMessage) {
  const puissance = puissanceGlobale();
  if (puissance === derniere) return;
  const variation = derniere === null ? 0 : puissance - derniere;
  derniere = puissance;
  emettre('puissance_changee', { puissance, variation });
  if (avecMessage && variation > 0 && reglages().messageAChaqueHausse) afficherMessage(ZONE, 'puissance.hausse', { n: puissance, plus: variation });
}

export function brancherPuissance() {
  ecouter('partie_chargee', () => { derniere = null; recalculer(false); });
  ecouter('batiment_ameliore', () => recalculer(true));
  // Partie commune (phase 9) : ce téléphone prend la main en direct ; la puissance qu'il connaissait date de son arrivée.
  ecouter('meneur_change', ({ passation }) => { if (passation) derniere = puissanceGlobale(); });
}

export function nomDeLaPuissance() {
  return texte(ZONE, 'puissance.nom');
}
