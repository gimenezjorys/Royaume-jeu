// Le recrutement des héros à la taverne (document §3.1 : « recrutement des gérants puis des héros »).
// B7, ouverte, faite selon la recommandation C comme la guerre : le recrutement est gratuit, jamais payant ;
// les héros fixes arrivent par l'histoire (guerre). Ici, la taverne propose quelques héros tirés au hasard
// par la guerre (tirerUnHerosAuHasard), et « Recruter » les fait entrer au royaume (recruterHeros).
// Ouvert quand le manoir débloque « heros » (grille) et que la taverne est rénovée.
// L'état est etat.ville.herosALaTaverne : { candidats: [{ id, fiche }], prochainsCandidats, numero }.
// Chiffres : data/ville/equilibrage.json, clé herosALaTaverne.

import { gesteCommun, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { niveauDe } from './batiments.js';
import { domaine } from './domaines.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).herosALaTaverne;
}

function etat() {
  return partieDe(ZONE).herosALaTaverne;
}

export function herosALaTaverneDeDepart() {
  return { candidats: [], prochainsCandidats: 0, numero: 0 };
}

// Le manoir doit débloquer les héros (estDebloque, donné par la ville pour éviter un import circulaire).
let herosDebloques = () => false;

export function declarerLeVerrouDesHeros(fonction) {
  herosDebloques = fonction;
}

export function recrutementOuvert() {
  return herosDebloques() && niveauDe('taverne') > 0 && Boolean(domaine('guerre'));
}

function renouveler() {
  const guerre = domaine('guerre');
  etat().candidats = Array.from({ length: reglages().candidatsVisibles }, () => {
    etat().numero += 1;
    return { id: `candidat${etat().numero}`, fiche: guerre.tirerUnHerosAuHasard() };
  });
  etat().prochainsCandidats = reglages().secondesEntreCandidats;
}

export function herosCandidats() {
  return etat().candidats;
}

export function secondesAvantNouveauxHeros() {
  return etat().prochainsCandidats;
}

function recruterIci(idCandidat) {
  const candidat = etat().candidats.find((c) => c.id === idCandidat);
  if (!candidat || !recrutementOuvert()) return null;
  etat().candidats = etat().candidats.filter((c) => c.id !== idCandidat);
  // Un héros déjà au royaume gagne une étoile au lieu d'arriver en double (accueillirUnHeros de la guerre, A3).
  return domaine('guerre').accueillirUnHeros(candidat.fiche);
}

// Partie commune (phase 9, mission Paulin 9-2) : recruter est un geste (gesteCommun du noyau), joué chez le meneur ; un
// candidat déjà pris par un autre joueur est refusé.
const recruter = gesteCommun('ville.recruterUnHeros', recruterIci, {
  unique: true,
  raison: (idCandidat) => texte(ZONE, etat().candidats.some((c) => c.id === idCandidat) ? 'heros.refus.ferme' : 'heros.refus.parti'),
});

// Recrute le candidat : il rejoint les héros de la guerre, gratuitement. Renvoie l'uid du héros, ou null (vrai chez un
// suiveur : la demande est partie au meneur).
export function recruterALaTaverne(idCandidat) {
  return recruter(idCandidat);
}

// Un tic : tant que le recrutement est ouvert, les candidats se renouvellent.
export function avancerLeRecrutement(secondes) {
  if (!recrutementOuvert()) return;
  etat().prochainsCandidats -= secondes;
  if (etat().prochainsCandidats <= 0) renouveler();
}
