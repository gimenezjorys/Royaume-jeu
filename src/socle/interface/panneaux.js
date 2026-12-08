// Fenêtres (phase 7, mission Paulin 1) : tout panneau HTML posé par-dessus le jeu s'ouvre dans une fenêtre au milieu de
// l'écran, sur un voile qui assombrit le jeu et prend ses taps. Repris du gestionnaire d'écrans de Fort Boutique.
// Un panneau se déclare une fois, par son nom et la fonction qui fabrique son contenu ; on l'ouvre et on le ferme à la
// demande. Les fenêtres s'empilent : une fenêtre ouverte depuis une autre se pose dessus, la fermer ramène à celle d'en
// dessous. Le joueur ferme celle du dessus en touchant le voile à côté (sauf fermerDehors faux), par la croix du coin,
// par Échap ou par le bouton Retour du téléphone. Une fenêtre qui attend une réponse (un bouton marqué data-reponse,
// comme « Récupérer ») la donne quand le joueur la ferme ainsi.
// Le titre d'un panneau est son h2 (un seul par panneau, les sous-titres sont des h3) : la feuille de style le pose
// dans le haut de la fenêtre, à côté de la croix, et le reste défile dessous. Réglages : data/socle/interface, clé
// fenetres. Les scènes Phaser ne passent pas par ici.
// Fenêtres vivantes (phase 9, mission Paulin 9-2) : dans une partie commune, l'état change sans geste de ce joueur (l'état
// du meneur arrive chez un suiveur : etat_synchronise ; l'action d'un autre est jouée chez le meneur : action_jouee). Un
// panneau déclaré vivant se remplit alors de nouveau, dans la même fenêtre, sans se fermer ni perdre son défilement ;
// jamais sous un doigt posé (le remplissage attend qu'il se lève), ni pendant qu'on tape dans un champ. En solo, rien
// de tout cela n'arrive. Un panneau qui se relit déjà lui-même (minuterie) n'a pas besoin d'être vivant.

import { ecouter, emettre, lireDonnees, noter, texte } from '../noyau/noyau.js';
import { creer, unDoigtTouche } from './elements.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const fabriques = new Map();
const vivants = new Set();
const pile = []; // { nom, donnees, voile, fenetre, fermeture, montage, contenu, sansEntree }, celle du dessus en dernier

// monter(donnees, signal, { relu }) renvoie l'élément du panneau. Les écouteurs posés avec { signal }, ou par surTap,
// sont retirés tout seuls à la fermeture (et quand une fenêtre vivante se remplit de nouveau). vivant : la fenêtre se
// remplit de nouveau quand l'état change sans geste de ce joueur (monter est rappelé avec relu vrai : le panneau garde
// alors ce que le joueur avait ouvert ou choisi dedans).
export function declarerPanneau(nom, monter, { vivant = false } = {}) {
  fabriques.set(nom, monter);
  if (vivant) vivants.add(nom);
  else vivants.delete(nom);
}

// ----- Retour du téléphone -----
// Chaque fenêtre ouverte pose une entrée dans l'historique du navigateur ; Retour (popstate) ferme celle du dessus.
// Une fenêtre fermée autrement rend son entrée : les entrées rendues d'un même moment partent en un seul pas en
// arrière, dont le popstate est ignoré. Une fenêtre ouverte juste après en reprend une (fermer puis ouvrir à la place).

let entrees = 0; // entrées posées pour les fenêtres ouvertes
let aRendre = 0; // entrées rendues, pas encore retirées de l'historique
let retoursDuJeu = 0; // pas en arrière faits par le jeu : leur popstate ne vient pas du joueur

function poserUneEntree() {
  if (aRendre > 0) {
    aRendre -= 1;
    entrees += 1;
    return;
  }
  try {
    history.pushState({ fenetre: true }, '');
    entrees += 1;
  } catch {
    // Historique indisponible (page sans adresse) : Retour ne fermera pas cette fenêtre, le reste marche.
  }
}

function retirerLesEntreesRendues() {
  if (aRendre === 0) return;
  retoursDuJeu += 1;
  history.go(-aRendre);
  aRendre = 0;
}

function rendreUneEntree() {
  if (entrees === 0) return;
  entrees -= 1;
  aRendre += 1;
  if (aRendre === 1) setTimeout(retirerLesEntreesRendues);
}

// Une scène hors de la ville (pièce, carte, combat : socle/rendu, retour.js) pose elle aussi une entrée : Retour, sans
// fenêtre ouverte, appelle alors son auRetour (T3, bug 5 : Retour dans une pièce quittait le jeu).
let auRetourDeLaScene = null;

export function entrerDansUneScene(auRetour) {
  if (!auRetourDeLaScene) poserUneEntree();
  auRetourDeLaScene = auRetour;
}

export function sortirDeLaScene() {
  if (!auRetourDeLaScene) return;
  auRetourDeLaScene = null;
  rendreUneEntree();
}

// Une entrée de fenêtre sans fenêtre ouverte vient d'avant un rechargement de la page : Retour passe par-dessus.
function surRetour(evenement) {
  if (retoursDuJeu > 0) {
    retoursDuJeu -= 1;
    return;
  }
  const dessus = pile[pile.length - 1];
  if (!dessus && auRetourDeLaScene && entrees > 0) {
    entrees -= 1;
    const auRetour = auRetourDeLaScene;
    auRetourDeLaScene = null;
    auRetour();
    return;
  }
  if (!dessus || entrees === 0) {
    if (!pile.length && evenement.state?.fenetre) history.back();
    return;
  }
  entrees -= 1;
  dessus.sansEntree = true;
  fermerParLeJoueur(dessus);
}

// ----- Ouvrir et fermer -----

// La taille et fermerDehors d'une fenêtre : ce que demande l'appel, sinon ce que les données disent du panneau, sinon
// le réglage commun.
function reglagesDe(nom, options) {
  const fenetres = lireDonnees(ZONE).fenetres;
  const propres = { ...fenetres.panneaux[nom] };
  for (const [cle, valeur] of Object.entries(options)) if (valeur !== undefined) propres[cle] = valeur;
  return {
    taille: fenetres.tailles[propres.taille] ?? fenetres.tailles[fenetres.taille],
    fermerDehors: propres.fermerDehors ?? fenetres.fermerDehors,
  };
}

// Un panneau qui pose encore son propre voile autour d'une carte (ceux d'avant les fenêtres) : la fenêtre prend la carte.
function sansSonVoile(element) {
  return element.classList.contains('voile') && element.childElementCount === 1 ? element.firstElementChild : element;
}

function fermer(entree) {
  pile.splice(pile.indexOf(entree), 1);
  entree.montage.abort();
  entree.fermeture.abort();
  entree.voile.remove();
  if (!entree.sansEntree) rendreUneEntree();
  emettre('fenetre_fermee', { nom: entree.nom });
}

// Le joueur ferme une fenêtre (voile, croix, Échap, Retour) : si elle attend une réponse, c'est comme s'il la donnait.
function fermerParLeJoueur(entree = pile[pile.length - 1]) {
  if (!entree || !pile.includes(entree)) return;
  const reponse = entree.fenetre.querySelector('[data-reponse]');
  if (reponse && !reponse.disabled) reponse.click();
  if (pile.includes(entree)) fermer(entree);
}

// Un tap sur le voile lui-même, commencé et fini à côté de la fenêtre, la ferme (si elle le permet).
function brancherLeVoile(entree, fermerDehors) {
  const { voile, fermeture } = entree;
  let aCote = false;
  voile.addEventListener('pointerdown', (evenement) => { aCote = evenement.target === voile; }, { signal: fermeture.signal });
  voile.addEventListener('click', (evenement) => {
    if (fermerDehors && aCote && evenement.target === voile) fermerParLeJoueur(entree);
  }, { signal: fermeture.signal });
}

// La fenêtre autour du contenu d'un panneau : le corps qui défile, la croix, le voile dessous.
function fabriquer(nom, contenu, { taille }) {
  const croix = creer('button.fenetre-croix', { type: 'button', 'aria-label': texte(ZONE, 'fenetre.fermer') });
  const titre = contenu.querySelector('h2')?.textContent || null;
  const attributs = { 'data-panneau': nom, role: 'dialog', 'aria-modal': 'true', 'aria-label': titre };
  const fenetre = creer('section.fenetre.panneau', attributs, [creer('div.fenetre-corps', {}, [contenu]), croix]);
  fenetre.style.setProperty('--fenetre-largeur', taille.largeur);
  fenetre.style.setProperty('--fenetre-hauteur', taille.hauteur);
  return { croix, fenetre, voile: creer('div.voile', {}, [fenetre]) };
}

// Ouvre un panneau dans une fenêtre, au-dessus de celles déjà ouvertes, et renvoie l'élément du panneau.
// options : taille ('petite', 'moyenne' ou 'grande') et fermerDehors ; sans elles, ce que disent les données.
export function ouvrirPanneau(nom, donnees = {}, options = {}) {
  const monter = fabriques.get(nom);
  if (!monter) throw new Error(`panneau inconnu : ${nom}`);
  const reglages = reglagesDe(nom, options);
  const fermeture = new AbortController();
  const montage = new AbortController();
  const element = monter(donnees, montage.signal, { relu: false });
  if (!element) {
    montage.abort();
    fermeture.abort();
    return null;
  }
  const contenu = sansSonVoile(element);
  const { croix, fenetre, voile } = fabriquer(nom, contenu, reglages);
  const entree = { nom, donnees, voile, fenetre, fermeture, montage, contenu, sansEntree: false };
  surTap(croix, () => fermerParLeJoueur(entree), fermeture.signal);
  brancherLeVoile(entree, reglages.fermerDehors);
  document.getElementById('interface').append(voile);
  pile.push(entree);
  poserUneEntree();
  return contenu;
}

// Ferme la fenêtre du dessus ; avec le nom d'un panneau (un texte), ferme la sienne où qu'elle soit dans la pile, et
// rien si elle n'est pas ouverte. Les écouteurs du panneau partent avec elle ; fenetre_fermee le dit aux autres zones.
export function fermerPanneau(nom) {
  const entree = typeof nom === 'string' ? pile.findLast((candidate) => candidate.nom === nom) : pile[pile.length - 1];
  if (entree) fermer(entree);
}

// Les noms de tous les panneaux déclarés (npm run verifier les ouvre un à un pour mesurer leur largeur).
export function panneauxDeclares() {
  return [...fabriques.keys()];
}

// Le nom du panneau du dessus, ou null si aucun n'est ouvert.
export function panneauOuvert() {
  return pile.length ? pile[pile.length - 1].nom : null;
}

// ----- Fenêtres vivantes (phase 9, mission Paulin 9-2) -----

// Les défilements d'une fenêtre : chaque élément qui a défilé, repéré par son chemin depuis la fenêtre (rangs des enfants).
function defilementsDe(fenetre) {
  const lus = [];
  const parcourir = (element, chemin) => {
    if (element.scrollTop || element.scrollLeft) lus.push({ chemin, haut: element.scrollTop, gauche: element.scrollLeft });
    [...element.children].forEach((enfant, rang) => parcourir(enfant, [...chemin, rang]));
  };
  parcourir(fenetre, []);
  return lus;
}

function remettreLesDefilements(fenetre, lus) {
  for (const { chemin, haut, gauche } of lus) {
    const element = chemin.reduce((parent, rang) => parent?.children[rang] ?? null, fenetre);
    if (!element) continue;
    element.scrollTop = haut;
    element.scrollLeft = gauche;
  }
}

// Vrai quand le joueur tape dans un champ de cette fenêtre (le remplir lui ferait perdre ce qu'il tape).
function champActifDans(fenetre) {
  const actif = document.activeElement;
  return Boolean(actif && fenetre.contains(actif) && actif.matches('input, textarea, select'));
}

// Remplit de nouveau une fenêtre vivante : le panneau est remonté (relu vrai) ; s'il montre la même chose, rien ne
// bouge ; sinon son contenu prend la place de l'ancien, dont les écouteurs partent, et chaque défilement est remis.
function relire(entree) {
  const monter = fabriques.get(entree.nom);
  if (!monter) return;
  const montage = new AbortController();
  let element = null;
  try {
    element = monter(entree.donnees, montage.signal, { relu: true });
  } catch (erreur) {
    noter('fenêtre vivante en erreur', `${entree.nom} : ${erreur?.message ?? String(erreur)}`);
  }
  // Le panneau a pu fermer sa fenêtre en se remontant (ce qu'il montrait n'existe plus).
  if (!element || !pile.includes(entree)) {
    montage.abort();
    return;
  }
  const contenu = sansSonVoile(element);
  if (contenu.outerHTML === entree.contenu.outerHTML) {
    montage.abort();
    return;
  }
  const lus = defilementsDe(entree.fenetre);
  entree.contenu.replaceWith(contenu);
  entree.montage.abort();
  entree.montage = montage;
  entree.contenu = contenu;
  entree.fenetre.setAttribute('aria-label', contenu.querySelector('h2')?.textContent || '');
  remettreLesDefilements(entree.fenetre, lus);
}

let relecture = null; // la relecture prévue au tour suivant (plusieurs changements d'un coup n'en font qu'une)
let auLeverDuDoigt = false; // une relecture attend qu'aucun doigt ne touche plus l'écran

function relireLesFenetres() {
  relecture = null;
  if (unDoigtTouche()) {
    auLeverDuDoigt = true;
    return;
  }
  auLeverDuDoigt = false;
  for (const entree of [...pile]) {
    if (!vivants.has(entree.nom) || !pile.includes(entree)) continue;
    if (entree.fenetre.querySelector('.presse') || champActifDans(entree.fenetre)) continue;
    relire(entree);
  }
}

function demanderLaRelecture() {
  if (!relecture && pile.some((entree) => vivants.has(entree.nom))) relecture = setTimeout(relireLesFenetres);
}

ecouter('etat_synchronise', demanderLaRelecture);
ecouter('action_jouee', demanderLaRelecture);
for (const nom of ['touchend', 'touchcancel']) {
  document.addEventListener(nom, () => { if (auLeverDuDoigt) setTimeout(demanderLaRelecture); }, { capture: true, passive: true });
}

document.addEventListener('keydown', (evenement) => {
  if (evenement.key !== 'Escape' || !pile.length) return;
  evenement.preventDefault();
  fermerParLeJoueur();
});
window.addEventListener('popstate', surRetour);
