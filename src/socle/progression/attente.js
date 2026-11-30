// Ce qui attend le joueur à son retour (phase 7, mission Paulin 3, dans la zone de Jorys) : la progression écrit dans la
// partie « Ce qui t'attend » de la fenêtre « Pendant ton absence » les quêtes du jour à réclamer, la récompense du
// calendrier et les paliers de la route du royaume, chacun avec son action vers l'onglet du panneau des quêtes.
// Textes : data/socle/progression/textes.fr.json (absence.*).

import { texte } from '../noyau/noyau.js';
import { declarerSectionDAbsence } from '../interface/interface.js';
import { NOM_DU_PANNEAU } from './panneauQuetes.js';
import { quetesPretes } from './quetes.js';
import { calendrierPret } from './quotidien.js';
import { paliersPrets } from './route.js';

const ZONE = 'socle/progression';

function action(id, onglet) {
  return { id, texte: texte(ZONE, `absence.action.${id}`), cible: { fenetre: NOM_DU_PANNEAU, onglet } };
}

// Lu une fois tout rattrapé : ce que les gérants ou les chantiers ont fait pendant l'absence a pu finir une quête.
function ceQuiAttendDansLesQuetes() {
  const lignes = [];
  const actions = [];
  if (quetesPretes() > 0) {
    lignes.push(texte(ZONE, 'absence.quetes', { n: quetesPretes() }));
    actions.push(action('quetes', 'jour'));
  }
  if (calendrierPret()) {
    lignes.push(texte(ZONE, 'absence.calendrier'));
    actions.push(action('calendrier', 'jour'));
  }
  if (paliersPrets() > 0) {
    lignes.push(texte(ZONE, 'absence.route', { n: paliersPrets() }));
    actions.push(action('route', 'route'));
  }
  return lignes.length ? { lignes, actions } : null;
}

// À appeler une fois (progression.js le fait en se chargeant).
export function brancherLAttente() {
  declarerSectionDAbsence('attente', ceQuiAttendDansLesQuetes);
}
