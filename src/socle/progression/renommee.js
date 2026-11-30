// La renommée du joueur (V1, mission Jorys B5) : son score. Elle monte quand il libère un village, gagne une étoile, repousse
// une nuit, monte une route ou passe un rang (barème : data/socle/progression, clé renommee). Chaque point gagné compte aussi
// en point de saison : c'est elle qui fait avancer les paliers. Le classement en ligne arrive en V1.4 : ici, elle est gardée
// et affichée (onglet Saison, fiche du joueur).
// État : etat.socle.progression.renommee = { points, rattrapee }. Une ancienne partie reçoit au chargement la renommée de
// ce qu'elle a déjà fait (villages libérés, étoiles, rang), une seule fois ; jamais une récompense : seulement le score.
// Événement émis : renommee_gagnee. La guerre peut aussi appeler gagnerDeLaRenommee (progression.js l'exporte).

import { ecouter, emettre, jeMene, lireDonnees, partieDe } from '../noyau/noyau.js';
import { etoilesDuLieu, listeDesVilles, villagesDuMonde } from '../../guerre/guerre.js';
import { gagnerDesPointsDeSaison } from './saisons.js';

const ZONE = 'socle/progression';

export function renommeeNeuve() {
  return { points: 0, rattrapee: false };
}

function bareme() {
  return lireDonnees(ZONE).renommee.bareme;
}

function etat() {
  return partieDe(ZONE).renommee;
}

// La renommée du joueur, un nombre entier.
export function renommee() {
  return Math.floor(etat().points);
}

// Donne n points de renommée (et autant de points de saison). `raison` : village, etoile, nuit, route, rang, defi, couronnement,
// rupture. Un nombre négatif (V1, mission B6 : rompre une trêve ou une alliance) en retire : jamais sous 0, et le rang ne
// baisse pas (il suit les contrées libérées). Renvoie la renommée totale. Rien ne se compte chez un suiveur : la partie
// avance chez le meneur (partie commune).
export function gagnerDeLaRenommee(n, raison = 'autre') {
  const demande = Math.floor(n);
  const points = Math.max(demande, -renommee());
  if (!jeMene() || !points) return renommee();
  etat().points += points;
  gagnerDesPointsDeSaison(points);
  emettre('renommee_gagnee', { n: points, raison, total: renommee() });
  return renommee();
}

// Ce que rapporte le village libéré : le barème de sa contrée.
function renommeeDuVillage(contree) {
  return bareme().village[contree] ?? bareme().villageParDefaut;
}

// Une ancienne partie : le score de ce qu'elle a déjà fait. Jamais plus que ce que la partie a déjà compté (max).
function rattraper() {
  if (!jeMene() || etat().rattrapee) return;
  etat().rattrapee = true;
  const villages = villagesDuMonde().filter((v) => v.etat === 'libere');
  const deVillages = villages.reduce((somme, v) => somme + renommeeDuVillage(v.contree) + v.etoiles * bareme().etoile, 0);
  const deVilles = listeDesVilles().reduce((somme, v) => somme + etoilesDuLieu(`ville:${v.id}`) * bareme().etoile, 0);
  const deRang = partieDe(ZONE).rang.numero * bareme().rang;
  etat().points = Math.max(etat().points, deVillages + deVilles + deRang);
}

// Une étoile de plus compte, quel que soit le lieu (étoiles_gagnees : etoiles = la nouvelle note, avant = l'ancienne).
function etoilesGagnees({ etoiles = 0, avant = 0 } = {}) {
  gagnerDeLaRenommee((etoiles - avant) * bareme().etoile, 'etoile');
}

// route_montee est émis par la mission A7 : tant qu'il n'est pas déclaré dans evenements.js, on n'écoute pas (sans erreur).
function ecouterSiDeclare(nom, fonction) {
  try {
    ecouter(nom, fonction);
  } catch {
    // pas encore dans main : le branchement se refera quand A7 aura déclaré l'événement
  }
}

// À appeler une fois (progression.js le fait en se chargeant).
export function brancherLaRenommee() {
  ecouter('partie_chargee', rattraper);
  ecouter('village_libere', ({ contree } = {}) => gagnerDeLaRenommee(renommeeDuVillage(contree), 'village'));
  ecouter('etoiles_gagnees', etoilesGagnees);
  ecouter('attaque_terminee', ({ issue } = {}) => issue === 'victoire' && gagnerDeLaRenommee(bareme().nuit, 'nuit'));
  ecouterSiDeclare('route_montee', () => gagnerDeLaRenommee(bareme().route, 'route'));
  ecouter('rang_gagne', () => gagnerDeLaRenommee(bareme().rang, 'rang'));
}
