// Les gemmes dans la ville (phase 8, mission Romain 3 dans la zone de Paulin, T24) : comme au tycoon, le chantier d'un
// bâtiment de la ville (manoir, logements, taverne, temple, hôpital, rénovation comprise) se finit en gemmes ou se
// raccourcit avec des accélérateurs. L'offre « chantiers » est déclarée à l'écran des gemmes de socle/economie, avec la
// même règle de prix (coutPourFinir) ; elle donne aussi reste et accelerer(secondes). Le bouton Finir tout de suite
// paie en un toucher s'il y a assez de gemmes, sinon il ouvre la fenêtre Accélérer (question E11).
// V3-PA4 : l'offre « gérants » donne de nouveaux candidats tout de suite (gerants.gemmesPourNouveauxCandidats).

import { lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { accelererChantier, coutPourFinir, declarerOffres } from '../socle/economie/economie.js';
import { finirOuAccelerer, ouvrirLAcceleration } from '../socle/economie/accelerationVue.js';
import { emplacementsDeGerant, relancerLesCandidatsIci } from './gerants.js';

const ZONE = 'ville';
const SECONDES_PAR_MINUTE = 60;

function batiments() {
  return partieDe(ZONE).batiments;
}

function nom(idBatiment) {
  return texte(ZONE, `batiment.${idBatiment}.nom`);
}

// Le chantier est payé ; il ne reste que le temps : le prochain tic de la ville termine l'amélioration.
function finirLeChantier(idBatiment) {
  const { chantier } = batiments()[idBatiment];
  if (chantier) chantier.reste = 0;
}

function offresDeChantier() {
  return Object.entries(batiments()).filter(([, etat]) => etat.chantier).map(([id, etat]) => ({
    id,
    titre: texte(ZONE, 'gemmes.chantier.titre', { batiment: nom(id), n: etat.chantier.niveau }),
    detail: texte(ZONE, 'gemmes.chantier.detail', { m: Math.ceil(etat.chantier.reste / SECONDES_PAR_MINUTE) }),
    cout: coutPourFinir(etat.chantier.reste),
    reste: etat.chantier.reste,
    acheter: () => finirLeChantier(id),
    accelerer: (secondes) => accelererChantier(batiments()[id], secondes),
  }));
}

// Finir tout de suite (fenêtre Améliorer) : { cout, auTap } pendant un chantier, null sinon.
export function finirEnGemmes(idBatiment) {
  const chantier = batiments()[idBatiment]?.chantier;
  return chantier ? { cout: coutPourFinir(chantier.reste), auTap: () => finirOuAccelerer(idBatiment) } : null;
}

// Accélérer, sous un bâtiment de la ville en chantier : la fenêtre des accélérateurs ; null sinon.
export function actionAccelerer(idBatiment) {
  if (!batiments()[idBatiment]?.chantier) return null;
  return { id: 'accelerer', icone: lireDonnees(ZONE).actions.icones.accelerer, texte: texte(ZONE, 'action.accelerer'), possible: true, raison: null, auTap: () => ouvrirLAcceleration(idBatiment) };
}

// Nouveaux candidats gérants tout de suite (V3-PA4) : seulement quand une place de gérant est ouverte.
function offresDesGerants() {
  if (emplacementsDeGerant() <= 0) return [];
  return [{
    id: 'candidats',
    titre: texte(ZONE, 'gemmes.candidats.titre'),
    detail: texte(ZONE, 'gemmes.candidats.detail'),
    cout: lireDonnees(ZONE).gerants.gemmesPourNouveauxCandidats,
    acheter: relancerLesCandidatsIci,
  }];
}

export function brancherLesGemmesDeLaVille() {
  declarerOffres('chantiers', offresDeChantier, { onglet: 'accelerer' });
  declarerOffres('gerants', offresDesGerants, { onglet: 'booster' });
}
