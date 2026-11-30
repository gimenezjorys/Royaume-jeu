// Le format de l'écran (document §3.13 ; phase 7, mission Romain 1 : plein écran, sans bandes). La maquette a une hauteur
// fixe (390 px) ; sa largeur suit la forme réelle de l'écran, entre largeurMin et largeurMax (clé ecran de data/socle/rendu).
// mesurerLEcran() la calcule au démarrage et à chaque changement de taille (rotation, barre d'adresse, fenêtre) : elle la
// pose dans ecran.largeur et dans la variable CSS --ecran-largeur (#ecran et l'unité var(--u) de l'interface la lisent),
// puis émet ecran_redimensionne : le canevas Phaser prend la nouvelle taille et chaque scène ouverte se recadre (jeu.js).
// Au-delà des limites, le jeu reste centré et le reste de la page prend la couleur du sol (interface.css).
// L'adresse ?paysage=0 garde l'ancien portrait (390 x 844, sans mesure), pour un essai : le portrait n'est plus soigné.
// Chaque scène écrit ses réglages du paysage sous la clé « paysage » de ses réglages : selonLEcran les applique. Une
// position en px de la maquette y est ancrée au bord gauche ; ce qui suit la largeur le dit dans la note de sa clé.
// Le cadre : la place que les scènes laissent à l'interface (barre du haut, boutons du bas, colonne des boutons à droite),
// en px de la maquette, comptée depuis les bords de l'écran.

import { emettre, lireDonnees } from '../noyau/noyau.js';

const ZONE = 'socle/rendu';
const PARAMETRE = 'paysage';

let fenetreSuivie = false;
let derniereMesure = null; // largeur, hauteur et densité de la dernière mesure : on ne prévient que d'un changement

function choixDeLAdresse() {
  const valeur = new URLSearchParams(window.location.search).get(PARAMETRE);
  if (valeur === null) return null;
  return valeur === '0' ? 'portrait' : 'paysage';
}

// Appliqué une fois, au chargement du module (avant que le démarrage ne mesure l'écran).
function appliquerLeChoix() {
  const { ecran, ecrans } = lireDonnees(ZONE);
  const choix = choixDeLAdresse();
  if (choix && ecrans?.[choix]) Object.assign(ecran, ecrans[choix]);
}

// La taille de la maquette en ce moment : { largeur, hauteur, largeurMin, largeurMax }, en px.
export function ecran() {
  return lireDonnees(ZONE).ecran;
}

export function estEnPaysage() {
  return ecran().largeur > ecran().hauteur;
}

function borner(valeur, min, max) {
  return Math.max(min, Math.min(max, valeur));
}

// La largeur de la maquette qui garde la forme de la place (en px de la page), dans les limites des données.
function largeurPourLaPlace(placeLargeur, placeHauteur) {
  const { largeur, hauteur, largeurMin, largeurMax } = ecran();
  if (!(placeLargeur > 0 && placeHauteur > 0)) return largeur;
  return borner((hauteur * placeLargeur) / placeHauteur, largeurMin, largeurMax);
}

// Mesure la place réelle (toute la fenêtre, encoches comprises : le sol passe dessous, l'interface s'en écarte) et en
// tire la largeur de la maquette ; la pose, puis prévient si la taille ou la densité de l'écran a changé.
export function mesurerLEcran() {
  const format = ecran();
  if (estEnPaysage()) format.largeur = largeurPourLaPlace(window.innerWidth, window.innerHeight);
  const style = document.documentElement.style;
  style.setProperty('--ecran-largeur', format.largeur);
  style.setProperty('--ecran-hauteur', format.hauteur);
  if (!fenetreSuivie) window.addEventListener('resize', mesurerLEcran);
  fenetreSuivie = true;
  const mesure = `${format.largeur} ${format.hauteur} ${window.devicePixelRatio}`;
  if (mesure === derniereMesure) return;
  derniereMesure = mesure;
  emettre('ecran_redimensionne', { largeur: format.largeur, hauteur: format.hauteur });
}

function estUnObjet(valeur) {
  return valeur !== null && typeof valeur === 'object' && !Array.isArray(valeur);
}

// Les réglages d'une scène pour le format en cours : en paysage, ce que dit leur clé « paysage » passe devant
// (un sous-objet, comme camera, est complété et non remplacé).
export function selonLEcran(reglages) {
  if (!estEnPaysage() || !reglages.paysage) return reglages;
  const fusion = { ...reglages };
  for (const [cle, valeur] of Object.entries(reglages.paysage)) {
    fusion[cle] = estUnObjet(valeur) && estUnObjet(reglages[cle]) ? { ...reglages[cle], ...valeur } : valeur;
  }
  return fusion;
}

// Les réglages de la vue ville pour le format en cours : en paysage, la disposition de la clé ville.paysage.
export function reglagesDeLaVille() {
  return selonLEcran(lireDonnees(ZONE).ville);
}

// La place laissée à l'interface autour des scènes : { hautPx, basPx, droitePx } (droitePx : la colonne des boutons
// des scènes en paysage, ancrée au bord droit). Les feuilles de style du rendu la lisent dans --cadre-haut,
// --cadre-bas et --cadre-droite.
export function cadre() {
  return selonLEcran(lireDonnees(ZONE).cadre);
}

function poserLeCadre() {
  const { hautPx, basPx, droitePx } = cadre();
  const style = document.documentElement.style;
  style.setProperty('--cadre-haut', hautPx);
  style.setProperty('--cadre-bas', basPx);
  style.setProperty('--cadre-droite', droitePx);
}

appliquerLeChoix();
poserLeCadre();
