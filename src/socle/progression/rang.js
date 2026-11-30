// Le rang du joueur (V1, mission Jorys B1) : Héritier, Seigneur, Baron, Comte, Duc, Roi. Chaque rang demande un nombre de
// contrées libérées (data/socle/progression, clé rangs) ; le passer donne un lot, ouvre une fenêtre de fête (fenetres.js)
// et émet rang_gagne. Le rang ne baisse jamais. Il sert aussi de but au bandeau du haut quand le carnet n'a plus d'objectif.
// État : etat.socle.progression.rang = { numero }. Une ancienne partie (sans rang) reçoit au chargement le rang de ses
// villes déjà prises, avec les lots ; une seule fête, celle du rang le plus haut.
// V1 (mission B5) : les contrées libérées sont celles de la guerre (les 4 places fortes et la capitale : 5 font un Roi). Le
// rang Roi n'a pas de fête : le couronnement (couronnement.js) la remplace par sa scène et sa fenêtre.

import { ecouter, emettre, jeMene, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { celebrer } from '../effets/effets.js';
import { contreesLiberees, listeDesVilles, etatDeLaVille, nomDeLaVille } from '../../guerre/guerre.js';
import { donnerLeLot } from './recompenses.js';

const ZONE = 'socle/progression';

export function rangNeuf() {
  return { numero: 0 };
}

function fiches() {
  return lireDonnees(ZONE).rangs;
}

// Les contrées libérées : celles de la guerre (places fortes tombées, plus la capitale), rendues telles quelles.
export { contreesLiberees };

function etat() {
  return partieDe(ZONE).rang;
}

// Le rang du joueur : { id, numero, nom } (numero de 0 à 5).
export function rangDuJoueur() {
  const numero = Math.min(etat().numero, fiches().length - 1);
  const { id } = fiches()[numero];
  return { id, numero, nom: texte(ZONE, `rang.${id}.nom`) };
}

// Le rang que méritent les contrées libérées.
function numeroMerite() {
  const libres = contreesLiberees();
  return fiches().reduce((meilleur, fiche, numero) => (libres >= fiche.contrees ? numero : meilleur), 0);
}

// Le prochain rang à gagner, ou null pour un Roi.
export function rangSuivant() {
  const fiche = fiches()[etat().numero + 1];
  return fiche ? { id: fiche.id, numero: etat().numero + 1, nom: texte(ZONE, `rang.${fiche.id}.nom`), contrees: fiche.contrees, lot: fiche.lot } : null;
}

// Les fêtes à montrer (la plus haute seulement en cas de rattrapage), prises par fenetres.js.
const fetes = [];

export function prendreUneFete() {
  return fetes.shift() ?? null;
}

export function feteEnAttente() {
  return fetes.length > 0;
}

// Donne les rangs gagnés depuis le dernier. `silence` : rattrapage d'une ancienne partie (une fête pour le plus haut).
function passerLesRangs(silence = false) {
  if (!jeMene()) return; // le rang avance là où la partie avance (partie commune : chez le meneur)
  const merite = numeroMerite();
  let fete = null;
  while (etat().numero < merite) {
    etat().numero += 1;
    const fiche = fiches()[etat().numero];
    const lot = donnerLeLot(fiche.lot);
    emettre('rang_gagne', { rang: { id: fiche.id, numero: etat().numero, nom: texte(ZONE, `rang.${fiche.id}.nom`) }, lot });
    if (fiche.id !== lireDonnees(ZONE).couronnement.rang) fete = { id: fiche.id, numero: etat().numero, nom: texte(ZONE, `rang.${fiche.id}.nom`), lot: fiche.lot };
  }
  if (!fete) return;
  fetes.length = 0;
  fetes.push(fete);
  if (!silence) celebrer('rang');
}

// Le but du bandeau quand le carnet n'a plus d'objectif : le prochain pas vers le rang suivant, de la forme de
// objectifEnCours() de carnets.js.
export function butDuRang() {
  const suivant = rangSuivant();
  const iconeCarnet = lireDonnees(ZONE).carnets.icone;
  if (!suivant) return { id: 'rang', chapitre: null, titreDuChapitre: '', texte: texte(ZONE, 'rang.but.roi'), note: texte(ZONE, 'rang.note.roi'), avancee: 1, cible: 1, recompense: {}, icone: iconeCarnet, montrer: { fenetre: 'carte' } };
  const ville = listeDesVilles().find((v) => !etatDeLaVille(v.id).prise);
  const libres = contreesLiberees();
  return {
    id: 'rang',
    chapitre: null,
    titreDuChapitre: '',
    texte: ville ? texte(ZONE, 'rang.but.ville', { nom: nomDeLaVille(ville.id) }) : texte(ZONE, 'rang.but.carte', { rang: suivant.nom }),
    note: texte(ZONE, 'rang.note', { rang: suivant.nom, n: suivant.contrees }),
    avancee: libres,
    cible: suivant.contrees,
    recompense: suivant.lot,
    icone: iconeCarnet,
    montrer: ville ? { fenetre: 'villes' } : { fenetre: 'carte' },
  };
}

// À appeler une fois (progression.js le fait en se chargeant).
export function brancherLeRang() {
  ecouter('ville_prise', () => passerLesRangs());
  ecouter('partie_chargee', () => passerLesRangs(true));
}
