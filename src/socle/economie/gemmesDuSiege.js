// Finir un siège plus vite avec des gemmes (phase 6, document §3.7) : pendant un temps de jeu, l'équipe abat les murs
// plus vite. Les règles du siège restent à la guerre : on y ajoute seulement des dégâts aux murs
// (declarerContributionDuSiege, exporté par la guerre en phase 6). Chargé par le tycoon, comme les nuits hors ligne :
// ce fichier lit la guerre.
// Réglages : data/socle/economie, clé gemmes.siege. État : etat.socle.economie.gemmes.siegeJusqua.

import { lireDonnees, partieDe, tempsDeJeu, texte } from '../noyau/noyau.js';
import { declarerContributionDuSiege, degatsAuxMurs, etatDeLaVille, listeDesVilles, nomDeLaVille } from '../../guerre/guerre.js';
import { declarerOffres } from './gemmes.js';

const ZONE = 'socle/economie';
const SECONDES_PAR_MINUTE = 60;

function reglages() {
  return lireDonnees(ZONE).gemmes.siege;
}

function etat() {
  return partieDe(ZONE).gemmes;
}

// Secondes de jeu d'assaut renforcé qui restent.
export function renfortDuSiegeRestant() {
  return Math.max(0, (etat().siegeJusqua || 0) - tempsDeJeu());
}

function villesAssiegees() {
  return listeDesVilles().map((ville) => ville.id).filter((id) => etatDeLaVille(id).siege && etatDeLaVille(id).murs > 0);
}

// Les dégâts en plus : (facteur − 1) fois ce que le siège abat déjà. Le drapeau évite de se compter soi-même.
let enCalcul = false;
function degatsEnPlus(idVille) {
  if (enCalcul || renfortDuSiegeRestant() <= 0) return 0;
  enCalcul = true;
  try {
    return degatsAuxMurs(idVille) * (reglages().facteur - 1);
  } finally {
    enCalcul = false;
  }
}

function offres() {
  const assiegees = villesAssiegees();
  if (!assiegees.length) return [];
  const { cout, facteur, secondes } = reglages();
  return [{
    id: 'siege',
    titre: texte(ZONE, 'gemmes.siege.titre', { ville: assiegees.map(nomDeLaVille).join(', ') }),
    detail: texte(ZONE, 'gemmes.siege.detail', { facteur, minutes: Math.round(secondes / SECONDES_PAR_MINUTE) }),
    cout,
    possible: renfortDuSiegeRestant() <= 0,
    acheter: () => { etat().siegeJusqua = tempsDeJeu() + secondes; },
  }];
}

export function brancherLesGemmesDuSiege() {
  declarerContributionDuSiege('degatsAuxMurs', degatsEnPlus);
  declarerOffres('siege', offres);
}
