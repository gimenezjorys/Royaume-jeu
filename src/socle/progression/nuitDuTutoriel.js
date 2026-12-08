// La première nuit du tutoriel (V3, mission JB1 : A6, A21 ; décision 6 : écrite d'avance et gagnée). Elle ne suit plus
// le cycle du jour : à l'étape qui l'attend (amenerLaNuit : vrai, tutoriel.json), les attaquants sont choisis d'avance
// (premiereNuit.faction : le mot que dit le mentor est celui de l'alerte et du rapport), puis, après
// premiereNuit.apresSecondes de ville libre (sans fenêtre ni combat : la fenêtre « Chapitre terminé » d'abord), le mentor
// l'annonce et la nuit vient tout de suite (premiereNuit.vitesse : provisoire.js). Une attaque annoncée plus tôt par le
// cycle vient tout de suite aussi : on n'attend jamais l'alerte.

import { ecouter } from '../noyau/noyau.js';
import { panneauOuvert } from '../interface/interface.js';
import { attaqueAnnoncee, combatEnCours, imposerLaProchaineAttaque } from '../../guerre/guerre.js';
import { donneesDuTutoriel } from './donneesDuTutoriel.js';
import { amenerLaNuit, rendreLaVitesse } from './provisoire.js';

let suivie = null; // l'id de l'étape qui attend la nuit, ou null
let attendu = 0; // secondes de ville libre depuis le début de cette étape
let annoncee = false;

// Vrai quand le mentor a annoncé la nuit (condition nuitAnnoncee d'une variante d'étape).
export function nuitAnnoncee() {
  return annoncee;
}

// À chaque relecture de l'étape en cours (tutoriel.js), avec les secondes de jeu écoulées depuis la précédente.
// Renvoie vrai au moment où le mentor doit annoncer la nuit (sa boîte revient).
export function suivreLaNuitDuTutoriel(etape, secondes) {
  if (!etape?.amenerLaNuit) {
    suivie = null;
    return false;
  }
  const reglages = donneesDuTutoriel().premiereNuit;
  if (suivie !== etape.id) {
    suivie = etape.id;
    attendu = 0;
    annoncee = false;
    imposerLaProchaineAttaque({ faction: reglages.faction });
  }
  if (annoncee) return false;
  if (!panneauOuvert() && !combatEnCours() && !document.querySelector('.voile')) attendu += secondes;
  if (attendu < reglages.apresSecondes && !attaqueAnnoncee()) return false;
  annoncee = true;
  amenerLaNuit(reglages.vitesse);
  return true;
}

export function brancherLaNuitDuTutoriel() {
  for (const nom of ['attaque_lancee', 'tutoriel_termine', 'partie_chargee']) ecouter(nom, rendreLaVitesse);
  ecouter('partie_chargee', () => { suivie = null; annoncee = false; });
}
