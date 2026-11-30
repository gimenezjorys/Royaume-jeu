// Le bonheur des habitants (document §3.2) : de 0 à 100, il part de 50 et va doucement vers sa cible.
// La cible monte avec la nourriture, les logements et les demandes satisfaites ; elle baisse avec la famine.
// La taverne, le temple et l'hôpital ajoutent chacun un terme par niveau, et une « soirée animée » (tournée servie au comptoir) un bonus pour un temps.
// Les victoires s'y ajouteront dans leur phase (un terme de plus dans termesDeLaCible).
// Effets (question B2, ouverte, faite selon la recommandation, sans punition lourde) :
// - la production, de −20 % à +20 % (facteurDeBonheur, à passer à productionParMinute) ;
// - les arrivées de villageois, seulement si le bonheur est assez haut ;
// - les départs, un par un et jamais sous un minimum, seulement si le bonheur est très bas.
// L'état est etat.ville.bonheur : { valeur, nourris, prochainRepas, prochainDepart }.
// Chiffres : data/ville/equilibrage.json, clé bonheur.

import { dureeDUneJournee, emettre, lireDonnees, partieDe, tempsDeJeu } from '../socle/noyau/noyau.js';
import { retirer } from '../socle/economie/economie.js';
import { ficheDe, niveauDe } from './batiments.js';
import { nombreDeDemandesSatisfaites } from './demandes.js';
import { faireUnDepart, population } from './villageois.js';

const ZONE = 'ville';
const SECONDES_PAR_MINUTE = 60;
const NEUTRE = 50;

function reglages() {
  return lireDonnees(ZONE).bonheur;
}

function etat() {
  return partieDe(ZONE).bonheur;
}

export function bonheurDeDepart() {
  const r = reglages();
  return { valeur: r.depart, nourris: true, prochainRepas: r.secondesEntreRepas, prochainDepart: r.secondesParDepart, soireeJusqua: 0 };
}

export function bonheur() {
  return etat().valeur;
}

// Ce qui compose la cible, terme par terme, pour l'afficher : [{ id, points }].
export function termesDeLaCible() {
  const r = reglages();
  return [
    { id: 'nourriture', points: etat().nourris ? r.nourris : r.famine },
    { id: 'logements', points: Math.min(r.logementsMax, r.logementsParNiveau * niveauDe('logements')) },
    { id: 'demandes', points: Math.min(r.demandesMax, r.parDemandeSatisfaite * nombreDeDemandesSatisfaites()) },
    { id: 'taverne', points: Math.min(r.taverneMax, ficheDe('taverne').bonheurParNiveau * niveauDe('taverne')) },
    { id: 'temple', points: Math.min(r.templeMax, ficheDe('temple').bonheurParNiveau * niveauDe('temple')) },
    { id: 'hopital', points: Math.min(r.hopitalMax, ficheDe('hopital').bonheurParNiveau * niveauDe('hopital')) },
    { id: 'soiree', points: (etat().soireeJusqua ?? 0) > tempsDeJeu() ? r.soiree : 0 },
    { id: 'fete', points: (etat().feteJusqua ?? 0) > tempsDeJeu() ? lireDonnees(ZONE).villagesLiberes.fete : 0 },
  ].filter((terme) => terme.points !== 0);
}

function borner(valeur) {
  return Math.min(reglages().max, Math.max(reglages().min, valeur));
}

export function cibleDuBonheur() {
  return borner(reglages().depart + termesDeLaCible().reduce((total, terme) => total + terme.points, 0));
}

// Le facteur de production : 0,8 à bonheur 0, 1 à bonheur 50, 1,2 à bonheur 100.
export function facteurDeBonheur() {
  return 1 + reglages().effetMax * (bonheur() - NEUTRE) / NEUTRE;
}

export function bonheurPermetLesArrivees() {
  return bonheur() >= reglages().seuilArrivee;
}

// Le bonheur rejoint sa cible petit à petit : un repas manqué ne fait pas tout basculer d'un coup.
function rapprocherDeLaCible(secondes) {
  const pas = reglages().vitesseParMinute * secondes / SECONDES_PAR_MINUTE;
  const ecart = cibleDuBonheur() - bonheur();
  etat().valeur = borner(bonheur() + Math.sign(ecart) * Math.min(Math.abs(ecart), pas));
}

// Les villageois mangent du blé à chaque repas. S'il en manque, ils ne prennent rien : c'est la famine.
function servirLeRepas(secondes) {
  etat().prochainRepas -= secondes;
  if (etat().prochainRepas > 0) return;
  etat().prochainRepas += reglages().secondesEntreRepas;
  const nourris = retirer('ble', reglages().bleParRepas * population());
  if (!nourris && etat().nourris) emettre('famine_commencee', {});
  etat().nourris = nourris;
}

// Très malheureux, un villageois finit par partir ; jamais sous le minimum.
function laisserPartir(secondes) {
  const r = reglages();
  if (bonheur() >= r.seuilDepart || population() <= r.populationMin) {
    etat().prochainDepart = r.secondesParDepart;
    return;
  }
  etat().prochainDepart -= secondes;
  if (etat().prochainDepart > 0) return;
  etat().prochainDepart += r.secondesParDepart;
  faireUnDepart();
}

export function avancerLeBonheur(secondes) {
  servirLeRepas(secondes);
  rapprocherDeLaCible(secondes);
  laisserPartir(secondes);
}

// La ville fête un village libéré (V1, mission Paulin 5) : le bonheur monte tout de suite, et sa cible reste plus
// haute pendant un jour de jeu (terme « fete »). Une deuxième fête repousse la fin, sans s'ajouter.
export function feterLaLiberation() {
  etat().feteJusqua = tempsDeJeu() + dureeDUneJournee();
  decalerLeBonheur(lireDonnees(ZONE).villagesLiberes.fete);
}

// Pour les tests : déplace le bonheur d'un coup (il repartira ensuite vers sa cible).
export function decalerLeBonheur(points) {
  etat().valeur = borner(bonheur() + points);
}
