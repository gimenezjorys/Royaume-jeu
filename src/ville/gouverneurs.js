// Gouverneurs (document §3.6, phase 5) : une ville gardée de la guerre est confiée à un gérant gouverneur (embauché à la
// taverne, un par ville, sans prendre de place de gérant) ou à un joueur du village partagé. Chaque nouveau jour, une ville
// gouvernée qui rapporte donne en plus une part de son revenu : selon l'efficacité du gérant, ou une part fixe pour un joueur.
// Le manoir 10 débloque les gouverneurs (grille, debloque « gouverneurs »). La ville passe par la guerre (villesGardees,
// villeRapporte, ficheDeLaVille) au travers du domaine déclaré, pour ne pas importer la guerre, qui importe la ville.
// État : etat.ville.gouverneurs = { idVille: { gerant: idDuGerant } ou { joueur: pseudo } }. Réglages : data/ville, clé gouverneurs.
// Événements émis : gouverneur_nomme, gouverneur_rapporte.

import { auteurDeLAction, ecouter, emettre, gesteCommun, lireDonnees, partieDe, pseudoConnecte, texte } from '../socle/noyau/noyau.js';
import { encaisser, nomDeRessource } from '../socle/economie/economie.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { niveauDe } from './batiments.js';
import { batimentsDebloques } from './manoir.js';
import { domaine } from './domaines.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).gouverneurs;
}

function etat() {
  const ville = partieDe(ZONE);
  ville.gouverneurs ||= {};
  return ville.gouverneurs;
}

export function gouverneursDeDepart() {
  return {};
}

function guerre() {
  return domaine('guerre');
}

// Vrai quand le manoir a débloqué les gouverneurs.
export function gouverneursOuverts() {
  return Boolean(guerre()) && batimentsDebloques(lireDonnees(ZONE).manoir.grille, niveauDe('manoir')).includes('gouverneurs');
}

export function villesAGouverner() {
  return guerre()?.villesGardees() || [];
}

// Le gouverneur d'une ville gardée : { gerant } ou { joueur }, ou null.
export function gouverneurDe(idVille) {
  return villesAGouverner().includes(idVille) ? etat()[idVille] || null : null;
}

export function villesSansGouverneur() {
  return villesAGouverner().filter((id) => !gouverneurDe(id));
}

function nommer(idVille, gouverneur) {
  etat()[idVille] = gouverneur;
  emettre('gouverneur_nomme', { ville: idVille, ...gouverneur });
}

// Un gérant gouverneur vient d'être embauché : il prend la première ville sans gouverneur.
export function confierAuGerant(idGerant) {
  const idVille = villesSansGouverneur()[0];
  if (!idVille) return null;
  nommer(idVille, { gerant: idGerant });
  return idVille;
}

// Le gérant est renvoyé : sa ville n'a plus de gouverneur.
export function oublierLeGerant(idGerant) {
  for (const [idVille, gouverneur] of Object.entries(etat())) if (gouverneur.gerant === idGerant) delete etat()[idVille];
}

// Le joueur qui fait le geste : dans une partie commune, celui dont l'action se joue (chez le meneur, l'action peut venir
// d'un autre téléphone) ; sinon le compte connecté.
function joueurDuGeste() {
  return auteurDeLAction() ?? pseudoConnecte();
}

// Pourquoi le joueur connecté ne peut pas gouverner cette ville : 'ferme', 'village' (pas connecté), 'pris', ou null.
export function raisonDeNePasGouverner(idVille) {
  if (!gouverneursOuverts()) return 'ferme';
  if (!joueurDuGeste()) return 'village';
  if (gouverneurDe(idVille)) return 'pris';
  return null;
}

function gouvernerIci(idVille) {
  if (raisonDeNePasGouverner(idVille)) return false;
  nommer(idVille, { joueur: joueurDuGeste() });
  return true;
}

// Le joueur rend la ville qu'il gouverne ; un gérant gouverneur sans ville la reprend.
function rendreIci(idVille) {
  if (!joueurDuGeste() || gouverneurDe(idVille)?.joueur !== joueurDuGeste()) return false;
  delete etat()[idVille];
  replacerLesGerants();
  return true;
}

// Partie commune (phase 9, mission Paulin 9-2) : gouverner et rendre sont des gestes (gesteCommun du noyau), joués chez
// le meneur au nom de leur auteur.
const gouverner = gesteCommun('ville.gouverner', gouvernerIci, {
  unique: true,
  raison: (idVille) => texte('socle/interface', `gouverneurs.refus.${raisonDeNePasGouverner(idVille) ?? 'pris'}`),
});
const rendre = gesteCommun('ville.rendreLaVille', rendreIci, { unique: true });

export function gouvernerSoiMeme(idVille) {
  return gouverner(idVille);
}

export function rendreLaVille(idVille) {
  return rendre(idVille);
}

function gerantsGouverneurs() {
  return partieDe(ZONE).gerants.embauches.filter((g) => g.type === 'gouverneur');
}

// Les gérants gouverneurs sans ville (la leur a été reprise, ou rendue) en reprennent une.
function replacerLesGerants() {
  const occupes = new Set(Object.values(etat()).map((g) => g.gerant).filter(Boolean));
  for (const gerant of gerantsGouverneurs().filter((g) => !occupes.has(g.id))) if (!confierAuGerant(gerant.id)) break;
}

// La part du revenu qu'un gouverneur ajoute : efficacite (gérants.js) est passée pour éviter d'importer les gérants.
export function partDuGouverneur(idVille, efficacite) {
  const gouverneur = gouverneurDe(idVille);
  if (!gouverneur) return 0;
  if (gouverneur.joueur) return reglages().partDuJoueur;
  const gerant = gerantsGouverneurs().find((g) => g.id === gouverneur.gerant);
  return gerant ? reglages().partParEfficacite * efficacite(gerant) : 0;
}

function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Chaque nouveau jour : chaque ville gouvernée qui rapporte donne sa part en plus.
function encaisserLesGouverneurs(efficacite) {
  for (const idVille of villesAGouverner().filter((id) => gouverneurDe(id) && guerre().villeRapporte(id))) {
    const part = partDuGouverneur(idVille, efficacite);
    const lot = Object.fromEntries(Object.entries(guerre().ficheDeLaVille(idVille).revenuParJour || {}).map(([r, n]) => [r, Math.floor(n * part)]).filter(([, n]) => n > 0));
    if (!Object.keys(lot).length) continue;
    const entre = encaisser(lot);
    emettre('gouverneur_rapporte', { ville: idVille, butin: entre });
    afficherMessage(ZONE, 'gouverneur.rapporte', { ville: guerre().nomDeLaVille(idVille), lot: texteDuLot(entre) });
  }
}

export function texteDuGouverneur(idVille) {
  const gouverneur = gouverneurDe(idVille);
  if (!gouverneur) return texte(ZONE, 'gouverneur.aucun');
  if (gouverneur.joueur) return texte(ZONE, 'gouverneur.joueur', { pseudo: gouverneur.joueur });
  const gerant = gerantsGouverneurs().find((g) => g.id === gouverneur.gerant);
  return gerant ? texte(ZONE, 'gouverneur.gerant', { nom: gerant.nom }) : texte(ZONE, 'gouverneur.aucun');
}

export function brancherLesGouverneurs(efficacite) {
  ecouter('jour_commence', () => encaisserLesGouverneurs(efficacite));
  ecouter('ville_reprise', ({ ville }) => { delete etat()[ville]; replacerLesGerants(); });
  ecouter('ville_gardee', replacerLesGerants);
}
