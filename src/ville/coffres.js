// Les coffres de la taverne (V1, mission Paulin 3 ; conception §12.8) : trois coffres, commun, rare, épique, gagnés en
// jouant (donnerUnCoffre, pour les autres voies). Avec une clé de sa rareté, un coffre s'ouvre tout de suite ; sans clé,
// il part en attente (un seul à la fois), qui se finit en gemmes par l'offre commune (groupe « coffres »). Un coffre donne
// un héros (nouveau, ou une étoile s'il est déjà là : accueillirUnHeros de la guerre), sinon de l'or, des accélérateurs ou des potions, d'après les tables
// des données ; un héros nouveau est garanti au bout de « garantie » ouvertures sans héros nouveau.
// État : etat.ville.coffres = { possedes: { rarete: nombre }, cles: { rarete: nombre },
// attente: { rarete, reste } ou null, depuisNouveau }. Chiffres : data/ville/equilibrage.json, clé coffres.

import { emettre, gesteCommun, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { ajouter, ajouterAccelerateur, coutPourFinir, declarerOffres, quantite, retirer } from '../socle/economie/economie.js';
import { niveauDe } from './batiments.js';
import { domaine } from './domaines.js';

const ZONE = 'ville';
const GUERRE = 'guerre';
const CENT = 100;

function reglages() {
  return lireDonnees(ZONE).coffres;
}

function etat() {
  return partieDe(ZONE).coffres;
}

export function raretesDesCoffres() {
  return reglages().ordre;
}

export function coffresDeDepart() {
  const { depart } = reglages();
  return { possedes: { ...depart.coffres }, cles: { ...depart.cles }, attente: null, depuisNouveau: 0 };
}

// Sauvegarde : une partie d'avant les coffres reçoit ceux du départ ; une rareté ajoutée plus tard arrive à 0.
export function migrerLesCoffres(ancien) {
  const neuf = coffresDeDepart();
  if (!ancien) return neuf;
  return {
    ...neuf,
    ...ancien,
    possedes: { ...Object.fromEntries(raretesDesCoffres().map((r) => [r, 0])), ...ancien.possedes },
    cles: { ...Object.fromEntries(raretesDesCoffres().map((r) => [r, 0])), ...ancien.cles },
  };
}

export function coffresOuverts() {
  return niveauDe('taverne') > 0 && Boolean(domaine(GUERRE));
}

export function coffresPossedes(rarete) {
  return etat().possedes[rarete] ?? 0;
}

// Les clés des coffres (mission R4) : un compteur dans l'état des coffres de la ville (etat.ville.coffres.cles).
function cles() {
  return partieDe('ville').coffres.cles;
}

// Les clés gagnées ailleurs (paliers de saison, offres en gemmes) sont dans le stock (cle_commune, cle_rare,
// cle_epique) : elles comptent avec celles du compteur, et partent les premières.
const CLES_DU_STOCK = { commun: 'cle_commune', rare: 'cle_rare', epique: 'cle_epique' };

export function clesPossedees(rarete) {
  return (cles()[rarete] ?? 0) + (CLES_DU_STOCK[rarete] ? quantite(CLES_DU_STOCK[rarete]) : 0);
}

function utiliserUneCle(rarete) {
  if (clesPossedees(rarete) <= 0) return false;
  if (CLES_DU_STOCK[rarete] && quantite(CLES_DU_STOCK[rarete]) > 0) retirer(CLES_DU_STOCK[rarete], 1);
  else cles()[rarete] -= 1;
  return true;
}

function ajouterDesCles(rarete, nombre = 1) {
  cles()[rarete] = (cles()[rarete] ?? 0) + nombre;
}


export function coffreEnAttente() {
  return etat().attente;
}

export function dureeDAttente(rarete) {
  return reglages()[rarete].attente;
}

// ----- Les chances, lues dans les mêmes tables que le tirage -----

function pourcent(poids, total) {
  return Math.round((poids / total) * CENT * 10) / 10;
}

// [{ sorte, pourcent, lot, raretes: [{ rarete, pourcent }] (héros seulement) }]
export function chancesDuCoffre(rarete) {
  const { lots } = reglages()[rarete];
  const total = lots.reduce((s, l) => s + l.poids, 0);
  return lots.map((lot) => {
    const raretes = lot.raretes ? Object.entries(lot.raretes) : [];
    const sousTotal = raretes.reduce((s, [, p]) => s + p, 0);
    return { sorte: lot.sorte, pourcent: pourcent(lot.poids, total), lot, raretes: raretes.map(([r, p]) => ({ rarete: r, pourcent: pourcent(p, sousTotal) })) };
  });
}

export function ouverturesAvantLaGarantie() {
  return Math.max(1, reglages().garantie - etat().depuisNouveau);
}

// ----- Le tirage -----

function auHasard(entrees, aleatoire) {
  const total = entrees.reduce((s, [, p]) => s + p, 0);
  let seuil = aleatoire() * total;
  for (const [valeur, poids] of entrees) {
    seuil -= poids;
    if (seuil <= 0) return valeur;
  }
  return entrees[entrees.length - 1][0];
}

function fichesDeHeros() {
  return Object.entries(lireDonnees(GUERRE).heros).filter(([id, f]) => !id.startsWith('_') && !f.fixe).map(([, f]) => f);
}

function dejaAuRoyaume(idFiche) {
  return domaine(GUERRE).listeDesHeros().some((h) => h.id === idFiche);
}

// Un héros de la rareté tirée ; nouveau exigé (garantie) : d'abord un nouveau de cette rareté, puis de n'importe laquelle.
function choisirUnHeros(rarete, nouveau, aleatoire) {
  const fiches = fichesDeHeros();
  const parRarete = fiches.filter((f) => f.rarete === rarete);
  const pool = nouveau
    ? [parRarete.filter((f) => !dejaAuRoyaume(f.id)), fiches.filter((f) => !dejaAuRoyaume(f.id))].find((l) => l.length)
    : parRarete.length ? parRarete : fiches;
  const liste = pool && pool.length ? pool : fiches;
  return liste[Math.floor(aleatoire() * liste.length) % liste.length].id;
}

// Le lot tiré, prêt à donner : { sorte, ... }. La garantie force un héros nouveau s'il en reste un à gagner.
function tirer(rarete, aleatoire) {
  const { lots } = reglages()[rarete];
  const garanti = etat().depuisNouveau + 1 >= reglages().garantie && fichesDeHeros().some((f) => !dejaAuRoyaume(f.id));
  const lotsHeros = lots.filter((l) => l.sorte === 'heros');
  const lot = garanti && lotsHeros.length ? lotsHeros[0] : auHasard(lots.map((l) => [l, l.poids]), aleatoire);
  if (lot.sorte !== 'heros') return { ...lot };
  const rareteDuHeros = auHasard(Object.entries(lot.raretes), aleatoire);
  return { sorte: 'heros', id: choisirUnHeros(rareteDuHeros, garanti, aleatoire) };
}

// Donne le lot ; renvoie le résultat à montrer : { sorte, id?, nombre?, minutes?, nouveau? }.
function donner(lot) {
  if (lot.sorte === 'heros') {
    const nouveau = domaine(GUERRE).accueillirUnHeros(lot.id) === 'nouveau';
    etat().depuisNouveau = nouveau ? 0 : etat().depuisNouveau + 1;
    return { sorte: 'heros', id: lot.id, nouveau };
  }
  etat().depuisNouveau += 1;
  if (lot.sorte === 'accelerateur') {
    ajouterAccelerateur(lot.minutes, lot.nombre);
    return { sorte: 'accelerateur', minutes: lot.minutes, nombre: lot.nombre };
  }
  ajouter(lot.id, lot.nombre);
  return { sorte: lot.sorte, id: lot.id, nombre: lot.nombre };
}

function ouvrir(rarete, aleatoire = Math.random) {
  const resultat = donner(tirer(rarete, aleatoire));
  emettre('coffre_taverne_ouvert', { rarete, resultat });
  return resultat;
}

// ----- Ouvrir, attendre -----

// Pourquoi ce coffre ne s'ouvre pas : 'ferme', 'aucun', 'cle', 'attente' (un autre attend déjà), 'pas_pret', ou null.
export function raisonDeNePasOuvrir(rarete, { cle = false } = {}) {
  if (!coffresOuverts()) return 'ferme';
  const attente = etat().attente;
  if (!cle && attente?.rarete === rarete) return attente.reste > 0 ? 'pas_pret' : null;
  if (coffresPossedes(rarete) <= 0) return 'aucun';
  if (cle) return clesPossedees(rarete) > 0 ? null : 'cle';
  return attente ? 'attente' : null;
}

// Avec une clé : le coffre s'ouvre tout de suite. Sans clé : le coffre en attente de cette rareté s'ouvre s'il est prêt.
function ouvrirIci(rarete, { cle = false } = {}) {
  if (raisonDeNePasOuvrir(rarete, { cle }) !== null) return null;
  if (cle) {
    utiliserUneCle(rarete);
    etat().possedes[rarete] -= 1;
  } else if (etat().attente?.rarete === rarete) {
    etat().attente = null;
  } else {
    return null;
  }
  return ouvrir(rarete);
}

// Sans clé : le coffre part en attente (un seul à la fois).
function lancerIci(rarete) {
  if (raisonDeNePasOuvrir(rarete) !== null || coffresPossedes(rarete) <= 0 || etat().attente) return null;
  etat().possedes[rarete] -= 1;
  etat().attente = { rarete, reste: dureeDAttente(rarete) };
  return true;
}

const ouvrirCommun = gesteCommun('ville.ouvrirUnCoffre', ouvrirIci, { raison: (rarete, o) => raisonDeNePasOuvrir(rarete, o) });
const lancerCommun = gesteCommun('ville.lancerUnCoffre', lancerIci, { raison: (rarete) => raisonDeNePasOuvrir(rarete) });

// Renvoie le résultat ({ sorte, ... }), ou null (impossible, ou chez un suiveur : la demande est partie au meneur).
export function ouvrirUnCoffre(rarete, options = {}) {
  return ouvrirCommun(rarete, options);
}

export function lancerLAttente(rarete) {
  return lancerCommun(rarete);
}

// Pour les autres voies (villages, routes, rang, saison) : un coffre de plus de cette rareté.
export function donnerUnCoffre(rarete, nombre = 1) {
  if (!raretesDesCoffres().includes(rarete)) return false;
  etat().possedes[rarete] = coffresPossedes(rarete) + nombre;
  return true;
}

export function avancerLesCoffres(secondes) {
  const attente = etat().attente;
  if (attente && attente.reste > 0) attente.reste = Math.max(0, attente.reste - secondes);
}

// ----- Gemmes et triche -----

function offresDesCoffres() {
  const attente = etat().attente;
  if (!attente || attente.reste <= 0) return [];
  return [{
    id: 'attente',
    titre: texte(ZONE, 'coffres.gemmes.titre', { coffre: texte(ZONE, `coffres.${attente.rarete}`) }),
    detail: texte(ZONE, 'coffres.gemmes.detail', { m: Math.ceil(attente.reste / 60) }),
    cout: coutPourFinir(attente.reste),
    reste: attente.reste,
    acheter: () => { attente.reste = 0; },
    accelerer: (s) => { attente.reste = Math.max(0, attente.reste - s); },
  }];
}

export function brancherLesCoffres(declarerTriche) {
  declarerOffres('coffres', offresDesCoffres, { onglet: 'accelerer' });
  declarerTriche(ZONE, 'triche.coffres', () => {
    for (const rarete of raretesDesCoffres()) {
      donnerUnCoffre(rarete);
      ajouterDesCles(rarete, 1);
    }
  });
}
