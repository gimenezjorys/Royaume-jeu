// L'arrivée dans une partie commune (phase 9, mission Jorys 9-1 ; décision F3). Celui qui rejoint avec la version courte
// entend le mentor présenter la partie là où elle en est (le royaume, le jour, le manoir), ce qui y est commun et ce qu'il
// peut faire, puis le halo montre le bouton Aide. Après la partie d'entraînement, une phrase d'accueil suffit.
// Rejouer le tutoriel, dans une partie commune ailleurs que chez son créateur qui la mène, redit cette présentation.
// Phrases : data/socle/progression/dialogues.fr.json ; listes et durée du halo : tutoriel.json, clé commune.

import { ecouter, jourDeJeu, joueur, modeDeLaPartie, nomDuRoyaume, partieCommune } from '../noyau/noyau.js';
import { afficherDialogue, fermerDialogue } from '../interface/interface.js';
import { entourer } from '../effets/effets.js';
import { niveauDuBatiment } from '../rendu/rendu.js';
import { pointDesCibles } from './cibles.js';
import { donneesDuTutoriel, replique } from './donneesDuTutoriel.js';
import { declarerLaPresentation, mentor } from './tutoriel.js';

const AIDE = [{ bouton: '.aide-bouton' }];
const PAS_MS = 250;

function reglages() {
  return donneesDuTutoriel().commune;
}

function dire(cle) {
  const nom = joueur().nom || partieCommune()?.moi || '';
  const royaume = nomDuRoyaume() || replique('commune.royaume_sans_nom');
  return replique(cle, { mentor: mentor().nom, royaume, nom, jour: jourDeJeu(), manoir: niveauDuBatiment('manoir') });
}

// Le personnage de celui qui arrive entre dans l'état commun par une action du meneur : la présentation l'attend un peu
// (au plus attenteMs), pour l'appeler par son nom.
function quandLePersonnageEstLa(fonction, reste = reglages().attenteMs) {
  if (joueur().nom || reste <= 0) return fonction();
  setTimeout(() => quandLePersonnageEstLa(fonction, reste - PAS_MS), PAS_MS);
}

function montrerLAide() {
  entourer(() => pointDesCibles(AIDE), { dureeMs: reglages().haloMs, fleche: true });
}

// Le mentor dit ces phrases l'une après l'autre (Suite, puis D'accord), puis montre le bouton Aide.
function presenter(cles = reglages().court) {
  let rang = 0;
  const suivante = () => {
    if (rang >= cles.length) {
      fermerDialogue();
      montrerLAide();
      return;
    }
    const cle = cles[rang];
    rang += 1;
    const derniere = rang >= cles.length;
    afficherDialogue({ ...mentor(), texte: dire(cle), boutons: [{ texte: dire(derniere ? 'bouton.daccord' : 'bouton.suite'), action: suivante }] });
  };
  suivante();
}

export function brancherLArrivee() {
  declarerLaPresentation(() => presenter());
  ecouter('partie_chargee', ({ arrivee }) => {
    if (modeDeLaPartie() !== 'commune' || !arrivee) return;
    quandLePersonnageEstLa(() => presenter(arrivee === 'complet' ? reglages().complet : reglages().court));
  });
}
