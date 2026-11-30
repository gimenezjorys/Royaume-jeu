// Les trouvailles (deuxième vague du 30 nov. 2026) : de temps en temps, de jour, quelque chose tombe sur un chemin de la
// ville (une bourse, un coffre, une gemme, rarement un trésor) et brille un moment ; le toucher donne son lot. Une raison
// de garder l'œil sur la ville, sans jamais rien retirer à qui ne regarde pas.
// L'état est etat.socle.progression.trouvailles : { prochaine (secondes de jeu), enCours: { sorte, image, x, y, jusqua } ou
// null, ramassees }. Le dessin et le toucher sont au rendu (vie.js). Réglages : clé trouvailles ; textes : trouvaille.*.
// Partie commune : le meneur fait apparaître, le ramassage passe par un geste (une fois pour tous).

import { emettre, estNuit, jeMene, lireDonnees, partieDe, surChaqueTic, tempsDeJeu, texte } from '../noyau/noyau.js';
import { nomDeRessource } from '../economie/economie.js';
import { declarerUnGeste, faireUnGeste } from '../effets/gestes.js';
import { afficherMessage } from '../interface/interface.js';
import { declarerLeRamassage, niveauDuBatiment, placeDUneTrouvaille } from '../rendu/rendu.js';
import { attaqueAnnoncee, attaqueEnCours, combatEnCours } from '../../guerre/guerre.js';
import { donnerLeLot } from './recompenses.js';

const ZONE = 'socle/progression';

export function trouvaillesNeuves() {
  return { prochaine: 0, enCours: null, ramassees: 0 };
}

function reglages() {
  return lireDonnees(ZONE).trouvailles;
}

function etat() {
  const partie = partieDe(ZONE);
  if (!partie.trouvailles) partie.trouvailles = trouvaillesNeuves();
  return partie.trouvailles;
}

function attendre() {
  const [min, max] = reglages().attenteSecondes;
  etat().prochaine = tempsDeJeu() + min + Math.random() * (max - min);
}

function tirerUneSorte() {
  // De jour, ce qui tombe d'une charrette ; de nuit, une étoile filante (sortes marquées nuit).
  const sortes = reglages().sortes.filter((sorte) => Boolean(sorte.nuit) === estNuit());
  let tirage = Math.random() * sortes.reduce((somme, sorte) => somme + sorte.poids, 0);
  return sortes.find((sorte) => (tirage -= sorte.poids) < 0) ?? sortes[0];
}

// Le lot d'une sorte : plus gros quand le manoir est haut, sauf les sortes fixes (gemmes, coffres).
function lotDe(sorte) {
  if (sorte.fixe) return { ...sorte.lot };
  const facteur = 1 + reglages().parNiveauDuManoir * Math.max(0, niveauDuBatiment('manoir') - 1);
  return Object.fromEntries(Object.entries(sorte.lot).map(([id, n]) => [id, Math.round(n * facteur)]));
}

function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => (id.startsWith('coffre_') ? texte(ZONE, 'trouvaille.un_coffre') : `${n} ${nomDeRessource(id).toLowerCase()}`)).join(', ');
}

function tutorielPasse() {
  const { tutoriel } = partieDe(ZONE);
  return Boolean(tutoriel?.fini || tutoriel?.passe);
}

function avancer() {
  if (!jeMene() || !tutorielPasse()) return;
  const t = etat();
  if (t.enCours) {
    if (tempsDeJeu() < t.enCours.jusqua) return;
    const { sorte } = t.enCours;
    t.enCours = null;
    attendre();
    emettre('trouvaille_partie', { sorte });
    return;
  }
  if (!t.prochaine) return attendre();
  if (tempsDeJeu() < t.prochaine || attaqueEnCours() || attaqueAnnoncee() || combatEnCours()) return;
  const place = placeDUneTrouvaille();
  if (!place) return; // la ville n'est pas à l'écran : elle tombera au retour
  const sorte = tirerUneSorte();
  t.enCours = { sorte: sorte.id, image: sorte.image, ...place, jusqua: tempsDeJeu() + reglages().dureeSecondes };
  emettre('trouvaille_apparue', { ...t.enCours });
  afficherMessage(ZONE, estNuit() ? 'trouvaille.apparue.nuit' : 'trouvaille.apparue');
}

function ramasserIci() {
  const t = etat();
  if (!t.enCours) return null;
  const sorte = reglages().sortes.find((autre) => autre.id === t.enCours.sorte) ?? reglages().sortes[0];
  const lot = donnerLeLot(lotDe(sorte));
  t.enCours = null;
  t.ramassees += 1;
  attendre();
  emettre('trouvaille_ramassee', { sorte: sorte.id, lot, fete: 0 });
  afficherMessage(ZONE, `trouvaille.${sorte.id}`, { lot: texteDuLot(lot) });
  return lot;
}

export function ramasserLaTrouvaille(...args) {
  return faireUnGeste('progression.trouvaille', ...args);
}
declarerUnGeste('progression.trouvaille', ramasserIci);

export function brancherLesTrouvailles() {
  declarerLeRamassage(ramasserLaTrouvaille);
  surChaqueTic(avancer);
}
