// Quêtes du jour, reprises de Fort Boutique : chaque jour réel, N quêtes tirées parmi des fiches (graine = numéro du jour),
// et un changement gratuit par jour. V3-JB2 (F5) : une quête de chaque domaine ouvert (boutique, guerre, ville, en ligne),
// jamais une fiche de la veille (hier) ; une fiche dont l'événement n'est pas encore déclaré attend sans erreur.
// Fiches : data/socle/progression/equilibrage.json, clé quetesDuJour. Une fiche compte un événement du jeu.
// L'état est etat.socle.progression.quetes : { jour, liste: [{ id, cible, fait, reclamee }], changements, hier: [ids], coffre }
// (coffre : vrai quand le coffre du jour est ouvert ; V3-JB2, P2).
// Phase 8 (mission Jorys 6, T26) : une quête donne parfois en plus un petit accélérateur (clé accelerateurs.tirages des
// données), tiré d'après le jour et la quête : rien à garder dans l'état, et la carte le montre d'avance.

import { emettre, lireDonnees, maGuilde, partieDe } from '../noyau/noyau.js';
import { EVENEMENTS } from '../noyau/evenements.js';
import { donnerLeLot, lotALEchelle, reunirLesLots } from './recompenses.js';

const ZONE = 'socle/progression';

export function quetesNeuves() {
  return { jour: -1, liste: [], changements: 0, hier: [], coffre: false };
}

const evenementsDeclares = new Set(Object.values(EVENEMENTS).flat().map((evenement) => evenement.nom));

// Générateur de nombres reproductible : même graine, même suite.
export function creerAleatoire(graine) {
  let etat = graine >>> 0 || 1;
  return () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let x = Math.imul(etat ^ (etat >>> 15), 1 | etat);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function melanger(liste, aleatoire) {
  const copie = liste.slice();
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(aleatoire() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

function reglages() {
  return lireDonnees(ZONE).quetesDuJour;
}

function quetes() {
  return partieDe(ZONE).quetes;
}

export function ficheDeQuete(id) {
  return reglages().fiches.find((fiche) => fiche.id === id) || null;
}

// Un domaine est ouvert quand son système est dévoilé (la liste de l'état : importer devoilement.js ici ferait un cycle
// d'imports) et, s'il le demande, quand le joueur a une guilde.
function domaineOuvert(id) {
  const domaine = reglages().domaines[id];
  if (!domaine) return false;
  if (domaine.devoile && !(partieDe(ZONE).devoiles ?? []).includes(domaine.devoile)) return false;
  return !domaine.guilde || Boolean(maGuilde());
}

// Les fiches qu'on peut tirer aujourd'hui : domaine ouvert, événement déclaré.
function fichesOuvertes() {
  return reglages().fiches.filter((fiche) => evenementsDeclares.has(fiche.evenement) && domaineOuvert(fiche.domaine));
}

function nouvelleQuete(fiche, palier) {
  return { id: fiche.id, cible: Math.max(1, Math.floor(fiche.base + (fiche.parPalier || 0) * palier)), fait: 0, reclamee: false };
}

// Tire les quêtes d'un jour : une par domaine ouvert, puis d'autres jusqu'à parJour, sans les fiches de hier (ids).
// palier = avancement du joueur, qui augmente les quantités demandées.
export function tirerQuetesDuJour(numeroDuJour, palier = 0, hier = []) {
  const aleatoire = creerAleatoire(numeroDuJour * 7919 + 17);
  const possibles = melanger(fichesOuvertes().filter((fiche) => !hier.includes(fiche.id)), aleatoire);
  const tirees = [];
  for (const domaine of Object.keys(reglages().domaines)) {
    const fiche = possibles.find((f) => f.domaine === domaine);
    if (fiche) tirees.push(fiche);
  }
  for (const fiche of possibles) if (tirees.length < reglages().parJour && !tirees.includes(fiche)) tirees.push(fiche);
  return tirees.map((fiche) => nouvelleQuete(fiche, palier));
}

// Nouveau jour : nouvelles quêtes (pas celles de la veille) et changements remis à zéro.
export function renouvelerLesQuetes(numeroDuJour, palier) {
  const hier = quetes().liste.map((quete) => quete.id);
  Object.assign(quetes(), { jour: numeroDuJour, liste: tirerQuetesDuJour(numeroDuJour, palier, hier), changements: 0, hier, coffre: false });
}

export function changementsRestants() {
  return Math.max(0, reglages().changementsGratuits - quetes().changements);
}

// Remplace une quête pas encore finie par une autre fiche qui n'est pas déjà dans la liste. Renvoie faux si impossible.
export function changerQuete(rang, palier) {
  const quete = quetes().liste[rang];
  if (!quete || quete.fait >= quete.cible || changementsRestants() <= 0) return false;
  const exclues = new Set([...quetes().liste.map((q) => q.id), ...(quetes().hier || [])]);
  const aleatoire = creerAleatoire(quetes().jour * 104729 + quetes().changements * 31 + rang);
  const autres = melanger(fichesOuvertes().filter((f) => !exclues.has(f.id)), aleatoire);
  // Une quête du même domaine d'abord, pour garder un domaine par jour.
  const fiche = autres.find((f) => f.domaine === ficheDeQuete(quete.id)?.domaine) || autres[0];
  if (!fiche) return false;
  quetes().liste[rang] = nouvelleQuete(fiche, palier);
  quetes().changements += 1;
  return true;
}

function correspond(filtre = {}, donnees = {}) {
  return Object.entries(filtre).every(([cle, valeur]) => donnees[cle] === valeur);
}

// Ce qu'un événement apporte à une fiche : 1 par événement, ou la valeur d'un champ (positive) de ses données.
function apport(fiche, donnees) {
  if (!correspond(fiche.filtre, donnees)) return 0;
  return fiche.mesure === 'quantite' ? Math.max(0, Number(donnees[fiche.champ]) || 0) : 1;
}

// Un événement du jeu fait avancer les quêtes du jour qui l'attendent.
export function compterPourLesQuetes(nom, donnees) {
  for (const quete of quetes().liste) {
    const fiche = ficheDeQuete(quete.id);
    if (!fiche || fiche.evenement !== nom || quete.fait >= quete.cible) continue;
    quete.fait = Math.min(quete.cible, quete.fait + apport(fiche, donnees));
    if (quete.fait >= quete.cible) emettre('quete_terminee', { id: quete.id });
  }
}

// Les événements que les fiches de quêtes écoutent (seulement ceux déjà déclarés).
export function evenementsDesQuetes() {
  return new Set(reglages().fiches.map((fiche) => fiche.evenement).filter((nom) => evenementsDeclares.has(nom)));
}

// Un nombre tiré du nom de la quête, pour la graine de son accélérateur.
function graineDuNom(id) {
  return [...id].reduce((somme, lettre, i) => somme + lettre.charCodeAt(0) * (i + 1), 0);
}

// L'accélérateur rare d'une quête de ce jour : un lot (« accelerateur_1 » : 1), vide le plus souvent.
export function accelerateurDeLaQuete(quete) {
  const tirage = creerAleatoire(quetes().jour * 7907 + graineDuNom(quete.id))();
  let cumul = 0;
  for (const { chance, lot } of reglages().accelerateurs?.tirages || []) {
    cumul += chance;
    if (tirage < cumul) return { ...lot };
  }
  return {};
}

// Ce que la quête donnera (V3-JB2) : sa fiche à l'échelle du manoir, avec la série, plus son accélérateur rare.
export function recompenseDeLaQuete(quete, bonus = 0, niveau = 1) {
  const fiche = ficheDeQuete(quete.id);
  return reunirLesLots(lotALEchelle(fiche.recompense, { parNiveau: reglages().parNiveauDuManoir, bonus, niveau }), accelerateurDeLaQuete(quete));
}

// Réclame une quête finie. bonus : facteur de série (0,1 = +10 %), pas sur l'accélérateur ; niveau : du manoir.
// Renvoie le lot reçu, ou null.
export function reclamerQuete(rang, bonus = 0, niveau = 1) {
  const quete = quetes().liste[rang];
  if (!quete || quete.reclamee || quete.fait < quete.cible) return null;
  quete.reclamee = true;
  const recompense = donnerLeLot(recompenseDeLaQuete(quete, bonus, niveau));
  emettre('quete_reclamee', { id: quete.id, recompense });
  return recompense;
}

// Le coffre du jour (V3-JB2, P2) : { faites (quêtes finies, plafonnées), cible, lot, etat ('en_cours', 'pret', 'ouvert') }.
export function coffreDuJour() {
  const { quetes: cible, lot } = reglages().coffre;
  const faites = Math.min(cible, quetes().liste.filter((q) => q.fait >= q.cible).length);
  const etat = quetes().coffre ? 'ouvert' : faites >= cible ? 'pret' : 'en_cours';
  return { faites, cible, lot, etat };
}

// Ouvre le coffre du jour s'il est prêt. Renvoie le lot reçu, ou null.
export function ouvrirLeCoffreDuJour() {
  const coffre = coffreDuJour();
  if (coffre.etat !== 'pret') return null;
  quetes().coffre = true;
  const recompense = donnerLeLot(coffre.lot);
  emettre('quete_reclamee', { id: 'coffre_du_jour', recompense });
  return recompense;
}

// Nombre de quêtes finies et pas encore réclamées, coffre du jour compris (pour une pastille).
export function quetesPretes() {
  const pretes = quetes().liste.filter((q) => q.fait >= q.cible && !q.reclamee).length;
  return pretes + (coffreDuJour().etat === 'pret' ? 1 : 0);
}
