// La pièce de la ferme (moule commun de socle/rendu) : des champs qui repoussent et un grenier.
// On récolte un champ mûr à la main, on porte la récolte au grenier : elle entre dans le stock et donne le bonus de travail.
// Récolter et déposer sont des gestes simples : ils se font tout seuls quand le personnage arrive au poste.
// Un champ mûr bat tant qu'on a les mains libres, le grenier tant qu'on porte du blé.
// Forme de la pièce : data/tycoon/equilibrage.json, clé interieurs.ferme. Chiffres : clé champs.

import { emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { ajouter, placeLibre } from '../socle/economie/economie.js';
import { declarerTypeDePoste, declarerVieDInterieur } from '../socle/rendu/rendu.js';
import { ZONE, batiment } from './etat.js';
import { compterUnTravail, partDuBonus, texteDuBonus } from './travail.js';
import { declarerGeste, faireEtAttendre } from '../socle/economie/gestes.js';

const FERME = 'ferme';
const RECOLTE = 'ble';
const CHAMP_QUI_POUSSE = 'assets/tycoon/poste-champ-pousse.svg';
const CHAMP_MUR = 'assets/tycoon/poste-champ-mur.svg';
const GRENIER = 'assets/tycoon/poste-grenier.svg';
const A_LA_MAIN = 'main';

function reglages() {
  return lireDonnees(ZONE).champs;
}

// L'état d'un champ : les secondes de jeu avant qu'il soit mûr. Un champ jamais vu est mûr.
function champ(idPoste) {
  const { postes } = batiment(FERME);
  if (!postes[idPoste]) postes[idPoste] = { reste: 0 };
  return postes[idPoste];
}

function estMur(idPoste) {
  return champ(idPoste).reste <= 0;
}

// À chaque tic : les champs récoltés repoussent.
export function avancerLesChamps(secondes) {
  for (const etat of Object.values(batiment(FERME).postes)) etat.reste = Math.max(0, etat.reste - secondes);
}

// Récolter à la main compte comme une récolte (objectifs du carnet, quêtes du jour), avec ce qui a été récolté.
// Partie commune (phase 9) : le champ est commun (une action), le blé dans les mains est à ce téléphone.
function recolterLeChamp(idPoste, pile) {
  const nombre = Math.min(reglages().recolte, pile.place(), reglages().gerbesPortees - pile.compter(RECOLTE));
  if (nombre <= 0) return;
  faireEtAttendre('tycoon.recolterUnChamp', idPoste, nombre).then((pris) => { if (pris) pile.ajouter(RECOLTE, pris); });
}

function jouerRecolterUnChamp(idPoste, nombre) {
  if (!estMur(idPoste) || !(nombre > 0)) return null;
  champ(idPoste).reste = reglages().secondesDePousse;
  emettre('recolte_faite', { id: FERME, lot: { [RECOLTE]: nombre }, source: A_LA_MAIN });
  return nombre;
}
declarerGeste('tycoon.recolterUnChamp', jouerRecolterUnChamp);

function actionDuChamp({ poste, pile }) {
  if (!estMur(poste.id)) return { texte: texte(ZONE, 'poste.champ.pousse'), possible: false };
  if (pile.place() <= 0 || pile.compter(RECOLTE) >= reglages().gerbesPortees) return { texte: texte(ZONE, 'poste.mains_pleines'), possible: false };
  return { texte: texte(ZONE, 'poste.champ.recolter'), possible: true, auto: true, agir: () => recolterLeChamp(poste.id, pile) };
}

// Ce que le stock accepte part de la pile ; le reste y demeure. Partie commune : le stock est commun (une action).
function deposerAuGrenier(pile) {
  faireEtAttendre('tycoon.deposerAuGrenier', pile.compter(RECOLTE)).then((entre) => { if (entre > 0) pile.retirer(RECOLTE, entre); });
}

function jouerDeposerAuGrenier(nombre) {
  const entre = ajouter(RECOLTE, nombre);
  if (entre > 0) compterUnTravail(FERME);
  return entre;
}
declarerGeste('tycoon.deposerAuGrenier', jouerDeposerAuGrenier);

function actionDuGrenier({ pile }) {
  if (pile.compter(RECOLTE) <= 0) return null;
  if (placeLibre(RECOLTE) < 1) return { texte: texte(ZONE, 'poste.grenier.plein'), possible: false };
  return { texte: texte(ZONE, 'poste.grenier.deposer'), possible: true, auto: true, agir: () => deposerAuGrenier(pile) };
}

// etat : pour l'image peinte du champ (mission Jorys 8, socle/rendu postesPeints.js) : poste-champ-mur-… ou -pousse-….
declarerTypeDePoste('champ', {
  images: [CHAMP_QUI_POUSSE, CHAMP_MUR],
  image: ({ poste }) => (estMur(poste.id) ? CHAMP_MUR : CHAMP_QUI_POUSSE),
  etat: ({ poste }) => (estMur(poste.id) ? 'mur' : 'pousse'),
  action: actionDuChamp,
  signe: ({ poste, pile }) => estMur(poste.id) && pile.place() > 0 && pile.compter(RECOLTE) < reglages().gerbesPortees,
});

declarerTypeDePoste('grenier', { images: [GRENIER], image: () => GRENIER, action: actionDuGrenier, signe: ({ pile }) => pile.compter(RECOLTE) > 0 });

declarerVieDInterieur(FERME, { images: [], bonus: () => texteDuBonus(FERME), partDuBonus: () => partDuBonus(FERME), ouvrir: () => null });
