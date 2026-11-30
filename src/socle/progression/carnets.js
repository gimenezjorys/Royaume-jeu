// Les carnets du grand-père : des chapitres d'objectifs guidés, faits dans l'ordre. Tutoriel d'abord, fil rouge ensuite
// (document §4). Les chapitres sont des données : data/socle/progression/equilibrage.json, clé carnets.
// L'état est etat.socle.progression.carnet : { forme, chapitre, objectif, avancee, vus, aMontrer } : rangs dans les données,
// compte de l'objectif en cours quand il a un filtre, et vus = { nomDEvenement: nombre } depuis le début de la partie. Grâce
// à vus, ce que le joueur a déjà fait en avance compte quand l'objectif arrive (une commande livrée trop tôt n'est pas perdue).
// Phase 7 (mission Jorys 5) : chaque objectif a une cible à montrer (clé montrer, ou son bâtiment pour un objectif de
// niveau) et une icône (montrer.js) ; sa récompense part du bandeau de l'objectif vers les compteurs.
// Phase 8 (mission Jorys 6) : un chapitre par niveau du manoir (clé manoir : le niveau qui le termine). Ce qu'il débloque
// est lu dans la grille du manoir (data/ville) : les emplacements de la carte que la révélation fait sortir du brouillard à
// ce niveau, et le reste (défenses, héros, place de gérant) qui s'ouvre. La fin d'un chapitre donne sa récompense
// (accélérateurs compris, recompenses.js) et note le chapitre dans aMontrer, pour l'écran de fin (fenetres.js).
// forme : celle des chapitres des données. Une partie d'une autre forme (les trois chapitres d'avant) reprend au début des
// nouveaux, avec ses vus, et repasse sans récompense ni écran tout ce qu'elle a déjà fait (rattrapage, au chargement).

import { ecouter, emettre, jeMene, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { chantierAAccelerer } from '../economie/economie.js';
import { envolerDepuis } from '../effets/effets.js';
import { ficheDuBatiment, niveauDuBatiment } from '../rendu/rendu.js';
import { cibleAMontrer, emplacementDeLaCarte, iconeDe } from './montrer.js';
import { donnerLeLot } from './recompenses.js';

const ZONE = 'socle/progression';

function reglages() {
  return lireDonnees(ZONE).carnets;
}

export function carnetNeuf() {
  return { forme: reglages().forme, chapitre: 0, objectif: 0, avancee: 0, vus: {}, aMontrer: [] };
}

// Sauvegarde : une ancienne partie garde ses vus ; d'une autre forme, elle reprend au premier chapitre et rattrape.
export function migrerLeCarnet(ancien) {
  const neuf = carnetNeuf();
  if (!ancien) return { ...neuf, rattrapage: true };
  if (ancien.forme === neuf.forme) return { ...neuf, ...ancien, vus: { ...ancien.vus }, aMontrer: [...(ancien.aMontrer || [])] };
  return { ...neuf, vus: { ...ancien.vus }, rattrapage: true };
}

function carnet() {
  return partieDe(ZONE).carnet;
}

function chapitres() {
  return reglages().chapitres;
}

function ficheDuChapitre() {
  return chapitres()[carnet().chapitre] || null;
}

function ficheDeLObjectif() {
  return ficheDuChapitre()?.objectifs[carnet().objectif] || null;
}

function cibleDe(fiche) {
  return fiche.type === 'niveau' ? fiche.niveau : fiche.cible;
}

// Où en est un objectif : le niveau du bâtiment pour un objectif de niveau, le compte d'événements sinon (le compte
// filtré ne vaut que pour l'objectif en cours).
function avanceeDe(fiche, enCours = true) {
  let brute = carnet().vus[fiche.evenement] || 0;
  if (fiche.type === 'niveau') brute = niveauDuBatiment(fiche.batiment);
  else if (fiche.filtre) brute = enCours ? carnet().avancee : 0;
  return Math.min(brute, cibleDe(fiche));
}

// Le bâtiment dont le chantier fait avancer un objectif de niveau, s'il y en a un en cours (pour Accélérer), sinon null.
function chantierDe(fiche) {
  return fiche.type === 'niveau' && chantierAAccelerer(fiche.batiment) ? fiche.batiment : null;
}

function texteDeLObjectif(fiche) {
  return texte(ZONE, `carnet.${fiche.id}.objectif`, { n: cibleDe(fiche) });
}

// L'objectif à afficher sous la barre du haut, ou null quand tous les chapitres écrits sont finis.
export function objectifEnCours() {
  const fiche = ficheDeLObjectif();
  if (!fiche) return null;
  return {
    id: fiche.id,
    chapitre: ficheDuChapitre().id,
    titreDuChapitre: texte(ZONE, `carnet.${ficheDuChapitre().id}.titre`),
    texte: texteDeLObjectif(fiche),
    note: texte(ZONE, `carnet.${fiche.id}.note`),
    avancee: avanceeDe(fiche),
    cible: cibleDe(fiche),
    recompense: fiche.recompense || {},
    icone: iconeDe(fiche) ?? reglages().icone,
    montrer: cibleAMontrer(fiche),
  };
}

// ----- Ce que débloque un chapitre (lu dans la grille du manoir, jamais écrit ici) -----

function nomDe(id) {
  const fiche = ficheDuBatiment(id);
  if (fiche) return texte(fiche.zone, `batiment.${id}.nom`);
  const cle = `debloque.${id}`;
  const libelle = texte('ville', cle);
  return libelle === cle ? null : libelle;
}

// { niveau, brouillard: [noms], ouvre: [noms] } : ce que le niveau du manoir qui termine ce chapitre débloque. brouillard :
// les emplacements de la carte qui sortent du brouillard à ce niveau (révélation de la guerre) ; ouvre : le reste
// (défenses de la bordure, héros, donjons…) et la place de gérant que ce niveau ajoute.
export function deblocagesDuChapitre(ficheDuChapitreVoulu) {
  const niveau = ficheDuChapitreVoulu.manoir;
  const ville = lireDonnees('ville');
  const ligne = ville.manoir.grille.find((candidate) => candidate.niveau === niveau);
  const brouillard = [];
  const ouvre = [];
  for (const id of ligne?.debloque || []) {
    const nom = nomDe(id);
    if (!nom) continue;
    if (ficheDuBatiment(id) && emplacementDeLaCarte(id)) brouillard.push(nom);
    else ouvre.push(nom);
  }
  if (ville.gerants?.emplacements?.includes(niveau)) ouvre.push(texte('ville', 'manoir.effet.gerant', { n: 1 }));
  return { niveau, brouillard, ouvre };
}

// ----- Le livre : tous les chapitres, prêts à afficher (onglet Histoire) -----

function etatDuRang(rang, rangEnCours) {
  if (rang < rangEnCours) return 'fait';
  return rang === rangEnCours ? 'en_cours' : 'a_venir';
}

function objectifAffiche(fiche, etat) {
  return {
    id: fiche.id,
    texte: texteDeLObjectif(fiche),
    note: texte(ZONE, `carnet.${fiche.id}.note`),
    fait: etat === 'fait' ? cibleDe(fiche) : avanceeDe(fiche, etat === 'en_cours'),
    cible: cibleDe(fiche),
    recompense: fiche.recompense || {},
    icone: iconeDe(fiche) ?? reglages().icone,
    montrer: etat === 'fait' ? null : cibleAMontrer(fiche),
    chantier: etat === 'fait' ? null : chantierDe(fiche),
    etat,
  };
}

// [{ id, rang, titre, intro, etat ('fait', 'en_cours', 'a_venir'), recompense, deblocages, faits, objectifs }].
export function chapitresDuCarnet() {
  const { chapitre: enCours, objectif } = carnet();
  return chapitres().map((fiche, rang) => {
    const etat = etatDuRang(rang, enCours);
    const objectifs = fiche.objectifs.map((o, i) => objectifAffiche(o, etat === 'en_cours' ? etatDuRang(i, objectif) : etat));
    return {
      id: fiche.id,
      rang,
      titre: texte(ZONE, `carnet.${fiche.id}.titre`),
      intro: texte(ZONE, `carnet.${fiche.id}.intro`),
      etat,
      recompense: fiche.recompense || {},
      deblocages: deblocagesDuChapitre(fiche),
      faits: objectifs.filter((o) => o.etat === 'fait').length,
      objectifs,
    };
  });
}

// Le prochain chapitre terminé dont l'écran de fin n'a pas encore été montré, retiré de la liste (ou null).
export function prendreUnChapitreAMontrer() {
  const id = carnet().aMontrer?.shift();
  return id ? chapitresDuCarnet().find((chapitre) => chapitre.id === id) || null : null;
}

export function chapitresAMontrer() {
  return carnet().aMontrer?.length || 0;
}

// ----- Avancer -----

// D'où part la récompense d'un objectif atteint : un point de la page, donné par le bandeau de l'objectif (interface).
let origineDeLaRecompense = () => null;

export function declarerOrigineDeLaRecompense(fonction) {
  origineDeLaRecompense = fonction;
}

// Le chapitre est fini : sa récompense (sauf en rattrapage) et son écran de fin à montrer.
function finirLeChapitre(chapitre, rattrapage) {
  const recompense = rattrapage ? {} : donnerLeLot(chapitre.recompense || {});
  if (!rattrapage) carnet().aMontrer.push(chapitre.id);
  emettre('chapitre_termine', { id: chapitre.id, recompense });
}

// Passe à l'objectif suivant, ou au chapitre suivant à la fin du chapitre.
function tournerLaPage(rattrapage) {
  const chapitre = ficheDuChapitre();
  carnet().avancee = 0;
  carnet().objectif += 1;
  if (carnet().objectif < chapitre.objectifs.length) return;
  carnet().chapitre += 1;
  carnet().objectif = 0;
  finirLeChapitre(chapitre, rattrapage);
}

function atteint(fiche) {
  return fiche && avanceeDe(fiche) >= cibleDe(fiche);
}

// Donne la récompense et tourne la page tant que l'objectif en cours est atteint (un objectif de niveau peut l'être déjà
// quand il arrive). En rattrapage (ancienne partie), les pages se tournent sans rien donner.
function verifier() {
  const rattrapage = Boolean(carnet().rattrapage);
  for (let fiche = ficheDeLObjectif(); atteint(fiche); fiche = ficheDeLObjectif()) {
    const recompense = rattrapage ? {} : envolerDepuis(origineDeLaRecompense(), () => donnerLeLot(fiche.recompense || {}));
    tournerLaPage(rattrapage);
    if (!rattrapage) emettre('objectif_atteint', { id: fiche.id, recompense });
  }
  delete carnet().rattrapage;
}

function correspond(filtre = {}, donnees = {}) {
  return Object.entries(filtre).every(([cle, valeur]) => donnees[cle] === valeur);
}

// Un événement du jeu fait avancer l'objectif en cours s'il l'attend.
function compter(nom, donnees) {
  if (!jeMene()) return; // le carnet avance là où la partie avance (partie commune : chez le meneur)
  const fiche = ficheDeLObjectif();
  if (attendus().has(nom)) carnet().vus[nom] = (carnet().vus[nom] || 0) + 1;
  if (fiche?.type === 'evenement' && fiche.filtre && fiche.evenement === nom && correspond(fiche.filtre, donnees)) carnet().avancee += 1;
  verifier();
}

// Les événements que comptent les objectifs des carnets.
function attendus() {
  return new Set(chapitres().flatMap((chapitre) => chapitre.objectifs).filter((fiche) => fiche.type === 'evenement').map((fiche) => fiche.evenement));
}

function evenementsAEcouter() {
  return new Set([...attendus(), 'batiment_ameliore', 'partie_chargee']);
}

// Les événements après lesquels l'objectif affiché a pu changer (pour le bandeau de l'objectif).
export function evenementsDuCarnet() {
  // Après le carnet, le bandeau suit le rang, le défi de roi et le règne (V2, mission S) : leurs événements comptent aussi.
  const apresLeCarnet = ['ville_prise', 'rang_gagne', 'couronnement', 'defi_de_roi_reclame', 'saison_commencee', 'saison_palier_reclame', 'dynastie_fondee', 'jour_commence'];
  return [...new Set([...evenementsAEcouter(), 'objectif_atteint', 'chapitre_termine', ...apresLeCarnet])];
}

// Branche les carnets sur les événements que leurs objectifs attendent.
export function brancherCarnets() {
  for (const nom of evenementsAEcouter()) ecouter(nom, (donnees) => compter(nom, donnees));
}
