// Le début en une minute (V3, mission JB7) : ce que le tutoriel (tutoriel.js) demande pour les étapes d'avant la ville
// et pour sa fin. Les étapes elles-mêmes sont des données (tutoriel.json).
// - etapeDAujourdhui(id) : une étape de l'ancienne route (deux combats, le nom du royaume sur la route) n'existe plus ;
//   une partie arrêtée là reprend à l'étape que dit etapesRemplacees, sans rien redonner ni rien perdre.
// - L'étape monde (juste avant la fin) : la carte du monde est montrée fin.carteMs (temps réel), puis on revient sur la
//   ville et monde_montre termine l'étape. Si la carte ne peut pas s'ouvrir, l'étape se termine quand même.
// - variablesDuDebut() : { demain }, la récompense du jour fin.jourDuCalendrier du calendrier, écrite pour l'étape fin.
// Réglages : data/socle/progression/tutoriel.json (etapesRemplacees, fin) ; textes : dialogues.*.json (fin.demain.*).

import { ecouter, emettre, texte } from '../noyau/noyau.js';
import { nomDeRessource } from '../economie/economie.js';
import { fermerCarteDuMonde, mondeOuvert, ouvrirCarteDuMonde } from '../rendu/rendu.js';
import { donneesDuTutoriel, replique } from './donneesDuTutoriel.js';
import { joursDuCalendrier } from './quotidien.js';
import { separerLeLot } from './recompenses.js';

const ETAPE_DU_MONDE = 'monde';
const ESSAI_MS = 300;

export function etapeDAujourdhui(id) {
  return donneesDuTutoriel().etapesRemplacees?.[id] ?? id;
}

// ----- « Demain » : la récompense du calendrier, en mots -----

function minuscule(nom) {
  return nom.toLocaleLowerCase();
}

// « 80 or », « 1 coffre rare » ; ce qui ne se nomme pas simplement (ou un lot vide) : « un cadeau ».
function lotEnMots(lot = {}) {
  const { ressources, accelerateurs, coffres } = separerLeLot(lot);
  if (Object.keys(accelerateurs).length) return replique('fin.demain.defaut');
  const mots = [
    ...Object.entries(ressources).map(([id, n]) => replique('fin.demain.lot', { n: Math.floor(n), nom: minuscule(nomDeRessource(id)) })),
    ...Object.entries(coffres).map(([rarete, n]) => replique('fin.demain.lot', { n: Math.floor(n), nom: minuscule(texte('ville', `coffres.${rarete}`)) })),
  ];
  return mots.length ? mots.join(replique('fin.demain.et')) : replique('fin.demain.defaut');
}

export function variablesDuDebut() {
  try {
    const jour = joursDuCalendrier().find((fiche) => fiche.jour === donneesDuTutoriel().fin.jourDuCalendrier);
    return { demain: lotEnMots(jour?.recompense) };
  } catch {
    // Une récompense d'une forme pas encore connue ici (un héros, plus tard) : « un cadeau ».
    return { demain: replique('fin.demain.defaut') };
  }
}

// ----- L'étape monde : « voilà ce qu'on va reprendre » -----

let minuterie = null; // l'attente en cours (ouverture de la carte, puis le temps où elle est montrée)
let ouverteIci = false; // la carte a été ouverte par l'étape : c'est à elle de revenir sur la ville

function quitterLeMonde() {
  clearTimeout(minuterie);
  minuterie = null;
  if (ouverteIci && mondeOuvert()) fermerCarteDuMonde();
  ouverteIci = false;
}

function finirDeMontrer() {
  quitterLeMonde();
  emettre('monde_montre');
}

// La carte s'ouvre dès que le jeu le peut (après un rechargement, la scène n'est pas tout de suite prête) ; au bout de
// carteMs sans y arriver, l'étape se termine quand même.
function montrerLeMonde(resteMs = donneesDuTutoriel().fin.carteMs) {
  const { carteMs } = donneesDuTutoriel().fin;
  if (mondeOuvert() || ouvrirCarteDuMonde()) {
    ouverteIci = true;
    minuterie = setTimeout(finirDeMontrer, carteMs);
  } else if (resteMs <= 0) finirDeMontrer();
  else minuterie = setTimeout(() => montrerLeMonde(resteMs - ESSAI_MS), ESSAI_MS);
}

export function brancherLeDebut() {
  ecouter('tutoriel_etape', ({ id }) => {
    quitterLeMonde();
    if (id === ETAPE_DU_MONDE) montrerLeMonde();
  });
  // Pas d'écoute de partie_chargee : le tutoriel reprend son étape sur ce même événement, avant qu'elle n'arrive ici.
  ecouter('tutoriel_termine', quitterLeMonde);
}
