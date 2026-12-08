// Le bonheur des habitants (document §3.2) : de 0 à 100, il part de 50 et va doucement vers sa cible.
// La cible monte avec la nourriture, les logements et les demandes satisfaites ; elle baisse avec la famine.
// La taverne, le temple et l'hôpital ajoutent chacun un terme par niveau, et une « soirée animée » (tournée servie au comptoir) un bonus pour un temps.
// Chaque terme a son plafond et leur somme dépasse à peine 100 : 100 demande tout (V3-PA4, D4).
// Effets (décision 9 du 8 déc. 2026 : la famine baisse la production, personne ne part) :
// - la production, de −20 % à +20 % (facteurDeBonheur, à passer à productionParMinute) ;
// - les arrivées de villageois, seulement si le bonheur est assez haut.
// L'âge d'or (D-P9) : le bonheur tenu au plus haut un jour de jeu donne une fête, une fois par jour réel au plus.
// L'état est etat.ville.bonheur : { valeur, nourris, prochainRepas, soireeJusqua, feteJusqua, ageDor: { depuis, jour } }
// (prochainDepart, d'avant la V3, ne sert plus ; gardé pour ne pas changer la forme de la sauvegarde).
// Chiffres : data/ville/equilibrage.json, clé bonheur.

import { dureeDUneJournee, emettre, lireDonnees, numeroDuJour, partieDe, tempsDeJeu } from '../socle/noyau/noyau.js';
import { encaisser, retirer } from '../socle/economie/economie.js';
import { ficheDe, niveauDe } from './batiments.js';
import { nombreDeDemandesSatisfaites } from './demandes.js';
import { population } from './villageois.js';
import { bonheurDesDecorations } from './decorations.js';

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
  return { valeur: r.depart, nourris: true, prochainRepas: r.secondesEntreRepas, soireeJusqua: 0, ageDor: { depuis: null, jour: null } };
}

export function bonheur() {
  return etat().valeur;
}

// Les termes qui grandissent avec la ville : [{ id, points, max }].
function termesQuiGrandissent() {
  const r = reglages();
  const parNiveau = (id, max) => ({ id, points: Math.min(max, ficheDe(id).bonheurParNiveau * niveauDe(id)), max });
  return [
    { id: 'nourriture', points: etat().nourris ? r.nourris : r.famine, max: r.nourris },
    { id: 'logements', points: Math.min(r.logementsMax, r.logementsParNiveau * niveauDe('logements')), max: r.logementsMax },
    { id: 'demandes', points: Math.min(r.demandesMax, r.parDemandeSatisfaite * nombreDeDemandesSatisfaites()), max: r.demandesMax },
    parNiveau('taverne', r.taverneMax),
    parNiveau('temple', r.templeMax),
    parNiveau('hopital', r.hopitalMax),
    { id: 'decorations', points: bonheurDesDecorations(), max: lireDonnees(ZONE).decorations.bonheurMax },
  ];
}

// Ce qui manque pour monter, le plus gros d'abord : [{ id, points }] (points à gagner sur ce terme). Vide au plus haut.
export function ceQuiManqueAuBonheur() {
  if (cibleDuBonheur() >= reglages().max) return [];
  return termesQuiGrandissent().map(({ id, points, max }) => ({ id, points: max - points }))
    .filter((terme) => terme.points > 0).sort((a, b) => b.points - a.points);
}

// Ce qui compose la cible, terme par terme, pour l'afficher : [{ id, points }].
export function termesDeLaCible() {
  const r = reglages();
  return [
    ...termesQuiGrandissent().map(({ id, points }) => ({ id, points })),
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

// L'âge d'or : le bonheur tenu au plus haut pendant ageDor.joursDeJeu donne une fête (récompense, terme « fete » pendant
// un jour de jeu, événement age_d_or pour l'effet à l'écran). Une fois par jour réel au plus ; le compte repart ensuite.
function veillerALAgeDOr() {
  const age = etat().ageDor ?? (etat().ageDor = { depuis: null, jour: null });
  if (bonheur() < reglages().max) {
    age.depuis = null;
    return;
  }
  if (age.depuis === null) age.depuis = tempsDeJeu();
  const tenu = tempsDeJeu() - age.depuis >= reglages().ageDor.joursDeJeu * dureeDUneJournee();
  if (!tenu || age.jour === numeroDuJour()) return;
  age.jour = numeroDuJour();
  age.depuis = tempsDeJeu();
  etat().feteJusqua = tempsDeJeu() + dureeDUneJournee();
  const recompense = encaisser(reglages().ageDor.recompense);
  emettre('age_d_or', { recompense });
}

export function avancerLeBonheur(secondes) {
  servirLeRepas(secondes);
  rapprocherDeLaCible(secondes);
  veillerALAgeDOr();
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
