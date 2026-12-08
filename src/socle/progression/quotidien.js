// Ce qui change chaque jour réel : les quêtes du jour, le calendrier de connexion sur 7 jours et la série avec bouclier
// (document §4, question B5 : recommandation A). Le jour change à minuit en temps universel (numeroDuJour du noyau).
// Un jour raté ne fait rien perdre : le calendrier reprend où il en était, un bouclier protège la série.
// État : etat.socle.progression.calendrier = { rang, dernierJour, fenetreLe } ; quetes et serie sont dans quetes.js et serie.js.
// fenetreLe (phase 8, mission Jorys 6, P29) : le jour où la fenêtre du calendrier s'est ouverte seule (une fois par jour).

import { ecouter, emettre, jeMene, lireDonnees, numeroDuJour, partieDe, surChaqueTic, texte } from '../noyau/noyau.js';
import { declarerUnGeste, faireUnGeste } from '../effets/gestes.js';
import { afficherMessage } from '../interface/interface.js';
import { niveauDuBatiment } from '../rendu/rendu.js';
import { changerQuete, compterPourLesQuetes, evenementsDesQuetes, ouvrirLeCoffreDuJour, reclamerQuete, recompenseDeLaQuete, renouvelerLesQuetes } from './quetes.js';
import { donnerLeLot, lotALEchelle } from './recompenses.js';
import { bonusDeSerie, marquerJourJoue } from './serie.js';

const ZONE = 'socle/progression';

export function calendrierNeuf() {
  return { rang: 0, dernierJour: -1, fenetreLe: -1 };
}

function partie() {
  return partieDe(ZONE);
}

// Palier des quêtes : le niveau du manoir − 1 (les quêtes grandissent avec le royaume).
function palier() {
  return Math.max(0, niveauDuBatiment('manoir') - 1);
}

// Ce que donnera une quête du jour : à l'échelle du manoir, avec la série (V3-JB2).
export function recompenseDeLaQueteDuJour(quete) {
  return recompenseDeLaQuete(quete, bonusDuJour(), niveauDuBatiment('manoir'));
}

export function bonusDuJour() {
  return bonusDeSerie(partie().serie);
}

// Le jour réel déjà vu pendant cette session (V3-JB2, F12) : s'il change jeu ouvert, les quêtes neuves sont annoncées.
let jourVu = null;

// Ce que la série vient de faire, dit en une ligne chacun (V3-JB2, F7) : jamais une punition.
function annoncerLaSerie({ monte, repart, boucliersUtilises, bouclierGagne }) {
  const { jours, record } = partie().serie;
  if (boucliersUtilises > 0) afficherMessage(ZONE, 'serie.message.bouclier_utilise', { n: jours });
  else if (repart) afficherMessage(ZONE, 'serie.message.repart', { record });
  if (monte) afficherMessage(ZONE, 'serie.message.monte', { n: jours });
  if (bouclierGagne) afficherMessage(ZONE, 'serie.message.bouclier_gagne');
}

// Au chargement et à chaque tic : si le jour réel a changé, nouvelles quêtes et série mise à jour.
function verifierLeJour() {
  if (!jeMene()) return; // chez un suiveur, le meneur le fait (partie commune)
  const jour = numeroDuJour();
  const aMinuit = jourVu !== null && jourVu !== jour;
  jourVu = jour;
  if (partie().quetes.jour === jour) return;
  renouvelerLesQuetes(jour, palier());
  const changements = marquerJourJoue(partie().serie, jour);
  emettre('quotidien_renouvele', { jour, serie: partie().serie.jours });
  if (aMinuit) afficherMessage(ZONE, 'quete.message.neuves');
  annoncerLaSerie(changements);
}

// ----- Calendrier -----

function recompensesDuCalendrier() {
  return lireDonnees(ZONE).calendrier.recompenses;
}

// La récompense d'un jour du calendrier, telle qu'elle sera reçue : à l'échelle du manoir, avec la série (V3-JB2).
function recompenseDuJour(rang) {
  return lotALEchelle(recompensesDuCalendrier()[rang], { parNiveau: lireDonnees(ZONE).calendrier.parNiveauDuManoir, bonus: bonusDuJour(), niveau: niveauDuBatiment('manoir') });
}

export function calendrierPret() {
  return partie().calendrier.dernierJour < numeroDuJour();
}

// Vrai si la fenêtre du calendrier peut encore s'ouvrir seule aujourd'hui : la récompense attend et elle ne l'a pas fait.
export function fenetreDuCalendrierAOuvrir() {
  return calendrierPret() && partie().calendrier.fenetreLe !== numeroDuJour();
}

function noterLaFenetreDuCalendrierIci() {
  partie().calendrier.fenetreLe = numeroDuJour();
}

// Les 7 jours, prêts à afficher : { jour (1 à 7), recompense, etat } avec etat 'recu', 'pret' ou 'a_venir'.
export function joursDuCalendrier() {
  const { rang } = partie().calendrier;
  return recompensesDuCalendrier().map((_, i) => {
    const recompense = recompenseDuJour(i);
    let etat = 'a_venir';
    if (i < rang) etat = 'recu';
    else if (i === rang) etat = calendrierPret() ? 'pret' : 'a_venir';
    return { jour: i + 1, recompense, etat };
  });
}

// Réclame le jour du calendrier, une fois par jour réel. Renvoie le lot reçu, ou null.
function reclamerCalendrierIci() {
  const calendrier = partie().calendrier;
  if (!calendrierPret()) return null;
  const lot = recompenseDuJour(calendrier.rang);
  const jour = calendrier.rang + 1;
  calendrier.rang = (calendrier.rang + 1) % recompensesDuCalendrier().length;
  calendrier.dernierJour = numeroDuJour();
  const recompense = donnerLeLot(lot);
  emettre('calendrier_reclame', { jour, recompense });
  return recompense;
}

// ----- Quêtes, vues depuis l'extérieur -----

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque réclamation passe par agir (une seule fois pour tous) -----

const refus = () => texte(ZONE, 'commune.refus.recompense');

export function reclamerCalendrier(...args) {
  return faireUnGeste('progression.calendrier', ...args);
}
declarerUnGeste('progression.calendrier', reclamerCalendrierIci, { raison: refus });

export function noterLaFenetreDuCalendrier(...args) {
  return faireUnGeste('progression.fenetreDuCalendrier', ...args);
}
declarerUnGeste('progression.fenetreDuCalendrier', () => { noterLaFenetreDuCalendrierIci(); return true; });

export function reclamerQueteDuJour(...args) {
  return faireUnGeste('progression.queteDuJour', ...args);
}
declarerUnGeste('progression.queteDuJour', (rang) => reclamerQuete(rang, bonusDuJour(), niveauDuBatiment('manoir')), { raison: refus });

export function ouvrirCoffreDuJour(...args) {
  return faireUnGeste('progression.coffreDuJour', ...args);
}
declarerUnGeste('progression.coffreDuJour', ouvrirLeCoffreDuJour, { raison: refus });

export function changerQueteDuJour(...args) {
  return faireUnGeste('progression.changerQuete', ...args);
}
declarerUnGeste('progression.changerQuete', (rang) => changerQuete(rang, palier()), { raison: refus });

export function brancherLeQuotidien() {
  ecouter('partie_chargee', verifierLeJour);
  surChaqueTic(verifierLeJour);
  // Les quêtes comptent là où la partie avance (chez un suiveur, les événements ne sont que ceux de ce téléphone).
  for (const nom of evenementsDesQuetes()) ecouter(nom, (donnees) => { if (jeMene()) compterPourLesQuetes(nom, donnees); });
}
