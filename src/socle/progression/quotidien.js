// Ce qui change chaque jour réel : les quêtes du jour, le calendrier de connexion sur 7 jours et la série avec bouclier
// (document §4, question B5 : recommandation A). Le jour change à minuit en temps universel (numeroDuJour du noyau).
// Un jour raté ne fait rien perdre : le calendrier reprend où il en était, un bouclier protège la série.
// État : etat.socle.progression.calendrier = { rang, dernierJour, fenetreLe } ; quetes et serie sont dans quetes.js et serie.js.
// fenetreLe (phase 8, mission Jorys 6, P29) : le jour où la fenêtre du calendrier s'est ouverte seule (une fois par jour).

import { ecouter, emettre, jeMene, lireDonnees, numeroDuJour, partieDe, surChaqueTic, texte } from '../noyau/noyau.js';
import { declarerUnGeste, faireUnGeste } from '../effets/gestes.js';
import { encaisser } from '../economie/economie.js';
import { niveauDuBatiment } from '../rendu/rendu.js';
import { changerQuete, compterPourLesQuetes, evenementsDesQuetes, reclamerQuete, renouvelerLesQuetes } from './quetes.js';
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

export function bonusDuJour() {
  return bonusDeSerie(partie().serie);
}

// Au chargement et à chaque tic : si le jour réel a changé, nouvelles quêtes et série mise à jour.
function verifierLeJour() {
  if (!jeMene()) return; // chez un suiveur, le meneur le fait (partie commune)
  const jour = numeroDuJour();
  if (partie().quetes.jour === jour) return;
  renouvelerLesQuetes(jour, palier());
  marquerJourJoue(partie().serie, jour);
  emettre('quotidien_renouvele', { jour, serie: partie().serie.jours });
}

// ----- Calendrier -----

function recompensesDuCalendrier() {
  return lireDonnees(ZONE).calendrier.recompenses;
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
  return recompensesDuCalendrier().map((recompense, i) => {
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
  const lot = {};
  for (const [id, nombre] of Object.entries(recompensesDuCalendrier()[calendrier.rang])) lot[id] = Math.round(nombre * (1 + bonusDuJour()));
  const jour = calendrier.rang + 1;
  calendrier.rang = (calendrier.rang + 1) % recompensesDuCalendrier().length;
  calendrier.dernierJour = numeroDuJour();
  const recompense = encaisser(lot);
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
declarerUnGeste('progression.queteDuJour', (rang) => reclamerQuete(rang, bonusDuJour()), { raison: refus });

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
