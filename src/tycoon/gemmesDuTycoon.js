// Les gemmes dans le tycoon (phase 6, document §3.7) : deux offres déclarées à l'écran des gemmes de socle/economie.
// - Finir tout de suite le chantier d'un bâtiment du tycoon : le prix suit le temps qui reste (coutPourFinir) ; l'offre
//   donne aussi reste et accelerer(secondes), pour les accélérateurs (phase 8, mission Romain 3).
// - Booster la production d'un bâtiment rénové : production multipliée pendant un temps de jeu, sans rallonge
//   tant que le boost agit. Il s'ajoute à l'engrais et au travail à la main.
// Réglages : data/tycoon/equilibrage.json, clé boost. État : batiments.<id>.boostJusqua (temps de jeu où finit le boost).
// Événement émis : production_boostee.

import { emettre, lireDonnees, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { accelererChantier, coutPourFinir, declarerOffres, gemmes } from '../socle/economie/economie.js';
import { ouvrirLesGemmes } from '../socle/economie/gemmesVue.js';
import { ZONE, batiment, ficheActive, ficheDe, fiches } from './etat.js';

const SECONDES_PAR_MINUTE = 60;

function reglages() {
  return lireDonnees(ZONE).boost;
}

function nom(idBatiment) {
  return texte(ZONE, `batiment.${idBatiment}.nom`);
}

// ----- Boost de production -----

export function boostRestant(idBatiment) {
  return Math.max(0, (batiment(idBatiment).boostJusqua || 0) - tempsDeJeu());
}

// Ce qui multiplie la production tant que le boost agit.
export function facteurDeBoost(idBatiment) {
  return boostRestant(idBatiment) > 0 ? reglages().facteur : 1;
}

// Un bâtiment qui produit quelque chose (pas l'entrepôt, la banque ni le marché).
function produit(idBatiment) {
  return Object.keys(ficheActive(idBatiment).productionDeBase || {}).length > 0;
}

function coutDuBoost(idBatiment) {
  const { coutDeBase, coutParNiveau } = reglages();
  return coutDeBase + coutParNiveau * batiment(idBatiment).niveau;
}

function booster(idBatiment) {
  batiment(idBatiment).boostJusqua = tempsDeJeu() + reglages().secondes;
  emettre('production_boostee', { id: idBatiment, secondes: reglages().secondes });
}

// Le bouton Booster d'un bâtiment rénové qui produit, sous lui sur la ville (phase 7, mission Paulin 2 :
// infosDuBatiment(id).actions) : il ouvre l'écran des gemmes, où l'offre se confirme ; null pour un autre bâtiment.
// Impossible tant que le boost agit, ou sans assez de gemmes.
export function actionDeBoost(idBatiment) {
  if (batiment(idBatiment).niveau <= 0 || !produit(idBatiment)) return null;
  const reste = Math.ceil(boostRestant(idBatiment) / SECONDES_PAR_MINUTE);
  const cout = coutDuBoost(idBatiment);
  let raison = null;
  if (reste > 0) raison = texte(ZONE, 'action.raison.boost.actif', { m: reste });
  else if (gemmes() < cout) raison = texte(ZONE, 'action.raison.boost.gemmes', { n: cout });
  return { id: 'boost', icone: lireDonnees(ZONE).actions.icones.boost, texte: texte(ZONE, 'action.boost'), possible: !raison, raison, auTap: () => ouvrirLesGemmes({ onglet: 'booster' }) };
}

function offresDeBoost() {
  const { facteur, secondes } = reglages();
  return fiches().filter((fiche) => batiment(fiche.id).niveau > 0 && produit(fiche.id)).map((fiche) => {
    const reste = Math.ceil(boostRestant(fiche.id) / SECONDES_PAR_MINUTE);
    return {
      id: fiche.id,
      titre: texte(ZONE, 'gemmes.boost.titre', { batiment: nom(fiche.id) }),
      detail: reste > 0 ? texte(ZONE, 'gemmes.boost.actif', { m: reste }) : texte(ZONE, 'gemmes.boost.detail', { facteur, minutes: Math.round(secondes / SECONDES_PAR_MINUTE) }),
      cout: coutDuBoost(fiche.id),
      possible: reste <= 0,
      acheter: () => booster(fiche.id),
    };
  });
}

// ----- Finir un chantier -----

// Le chantier est payé ; il ne reste que le temps : le prochain tic de l'horloge termine l'amélioration.
function finirLeChantier(idBatiment) {
  const { chantier } = batiment(idBatiment);
  if (chantier) chantier.reste = 0;
}

export function coutPourFinirLeChantier(idBatiment) {
  const { chantier } = batiment(idBatiment);
  return chantier ? coutPourFinir(chantier.reste) : null;
}

function offresDeChantier() {
  return fiches().filter((fiche) => batiment(fiche.id).chantier).map((fiche) => {
    const { chantier } = batiment(fiche.id);
    return {
      id: fiche.id,
      titre: texte(ZONE, 'gemmes.chantier.titre', { batiment: nom(fiche.id), n: chantier.niveau }),
      detail: texte(ZONE, 'gemmes.chantier.detail', { m: Math.ceil(chantier.reste / SECONDES_PAR_MINUTE) }),
      cout: coutPourFinir(chantier.reste),
      reste: chantier.reste,
      acheter: () => finirLeChantier(fiche.id),
      accelerer: (secondes) => accelererChantier(batiment(fiche.id), secondes),
    };
  });
}

export function brancherLesGemmesDuTycoon() {
  declarerOffres('chantiers', offresDeChantier, { onglet: 'accelerer' });
  declarerOffres('boosts', offresDeBoost, { onglet: 'booster' });
}

// Pour la fiche : vrai si ce bâtiment peut être fini ou boosté en gemmes.
export function offreEnGemmesPour(idBatiment) {
  if (!ficheDe(idBatiment)) return false;
  return Boolean(batiment(idBatiment).chantier) || (batiment(idBatiment).niveau > 0 && produit(idBatiment));
}
