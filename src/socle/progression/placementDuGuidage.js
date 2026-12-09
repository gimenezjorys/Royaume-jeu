// Le guidage qui ne cache rien (V4-J2, décision V4-2) : à chaque étape, une seule chose éclairée, la boîte du mentor
// toujours à côté de ce qu'elle montre et jamais dessus, le reste de l'écran en retrait.
// - La place de la boîte se calcule : à partir du cadre de la cible (le halo et sa flèche) et des rectangles à ne jamais
//   couvrir (data/socle/progression/equilibrage.json, clé placementDuGuidage.proteges : boutons, inventaire et bouton
//   d'action d'une pièce, titre d'une fenêtre, messages… ; dans une pièce, le personnage au milieu), on prend le coin de
//   l'écran le plus loin de la cible où la boîte ne couvre rien ; sinon elle glisse le long d'un bord, sinon elle se
//   réduit à sa consigne. Sans cible, le premier coin de la liste qui ne couvre rien. Cela vaut pour toute boîte du
//   mentor : tutoriel, « Aide », premières rencontres.
// - La place se revoit toutes les verificationMs : tant que la boîte ne couvre rien, elle ne bouge pas (pas
//   d'aller-retour) ; si la cible vient sous elle (la caméra glisse, l'écran tourne), elle change de coin.
// - Pendant une étape du tutoriel qui attend un toucher (guiderVers), les boutons des barres qui ne servent pas à
//   l'étape passent en retrait (moins opaques, toujours touchables : on cache, on ne retire pas) ; l'ombre du halo
//   (socle/effets, entourer) assombrit le reste, la boîte passe devant (interface.css : z-index 60).
// La caméra (montrer.js, cadrage de socle/rendu) centre la cible dans la place que la boîte laisse libre : la boîte
// est donc posée avant que la caméra ne glisse (placerLaBoite).

import { ecouter, lireDonnees } from '../noyau/noyau.js';
import { poserLeDialogueAuCoin, reduireLeDialogue } from '../interface/dialogue.js';
import { elementDesCibles } from './cibles.js';

const ZONE = 'socle/progression';
const EN_RETRAIT = 'en-retrait';

let guidage = null; // { cibles } : l'étape du tutoriel qui attend un toucher
let dernier = null; // { element, texte, largeur, hauteur } : la boîte posée la dernière fois

function reglages() {
  return lireDonnees(ZONE).placementDuGuidage;
}

function racine() {
  return document.getElementById('interface');
}

// Un px de la maquette, en px de la page (la maquette a la hauteur de l'écran du jeu).
function unite() {
  return racine().getBoundingClientRect().height / lireDonnees('socle/rendu').ecran.hauteur;
}

function seTouchent(a, b) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function elargi(cadre, marge) {
  return { left: cadre.left - marge, top: cadre.top - marge, right: cadre.right + marge, bottom: cadre.bottom + marge };
}

function visible(element) {
  if (!element?.isConnected || !element.getClientRects().length) return false;
  const style = getComputedStyle(element);
  return style.visibility !== 'hidden' && Number(style.opacity) > 0.05;
}

// Le cadre de ce qui se voit de la boîte : son portrait et son carnet (la boîte elle-même peut être plus large), à sa
// place d'arrivée (sans le glissement de son apparition).
function cadreDeLaBoite(boite) {
  const transformation = getComputedStyle(boite).transform;
  const glisse = transformation && transformation !== 'none' ? new DOMMatrixReadOnly(transformation) : { m41: 0, m42: 0 };
  const morceaux = [...boite.querySelectorAll('.dialogue-portrait, .dialogue-corps')].filter(visible).map((e) => e.getBoundingClientRect());
  if (!morceaux.length) morceaux.push(boite.getBoundingClientRect());
  return {
    left: Math.min(...morceaux.map((c) => c.left)) - glisse.m41, top: Math.min(...morceaux.map((c) => c.top)) - glisse.m42,
    right: Math.max(...morceaux.map((c) => c.right)) - glisse.m41, bottom: Math.max(...morceaux.map((c) => c.bottom)) - glisse.m42,
  };
}

// Ce que montre le halo : son anneau et sa flèche, avec leur marge. Vide sans halo.
function cadresDeLaCible() {
  const halo = document.querySelector('.sensation-halo:not([hidden])');
  if (!halo) return [];
  const marge = reglages().margeDeLaCiblePx * unite();
  return [...halo.children].filter(visible).map((e) => elargi(e.getBoundingClientRect(), marge));
}

// Dans une pièce, le personnage se tient vers le milieu de l'écran (la caméra le suit) : on lui garde sa place.
function cadreDuPersonnage() {
  if (!racine().classList.contains('dans-un-interieur')) return [];
  const ecran = racine().getBoundingClientRect();
  const { largeur, hauteur } = reglages().personnage;
  const u = unite();
  const x = ecran.left + ecran.width / 2;
  const y = ecran.top + ecran.height / 2;
  return [{ left: x - (largeur * u) / 2, right: x + (largeur * u) / 2, top: y - (hauteur * u) / 2, bottom: y + (hauteur * u) / 2 }];
}

// Les rectangles à ne pas couvrir : { cible, utiles, enRetrait } (ce qui est en retrait ne sert pas à l'étape).
function obstacles(boite) {
  const utiles = [];
  const enRetrait = [];
  for (const element of document.querySelectorAll(reglages().proteges.join(','))) {
    if (boite.contains(element) || element.closest('.sensations, .pas-devoile') || !visible(element)) continue;
    (element.closest(`.${EN_RETRAIT}`) ? enRetrait : utiles).push(element.getBoundingClientRect());
  }
  return { cible: cadresDeLaCible(), utiles: [...utiles, ...cadreDuPersonnage()], enRetrait };
}

function centre(cadre) {
  return { x: (cadre.left + cadre.right) / 2, y: (cadre.top + cadre.bottom) / 2 };
}

// Essaie un coin : la boîte y est posée à la marge des bords, puis glisse le long d'un bord (axe 'y' : vers le milieu
// de l'écran en hauteur ; 'x' : en largeur) tant qu'elle touche un rectangle à éviter. Renvoie { coin, x, y, cadre }, ou
// null si elle sort de l'écran.
function essayer(boite, coin, axe, aEviter) {
  const ecran = racine().getBoundingClientRect();
  const u = unite();
  const { margePx, ecartPx } = reglages();
  const decalage = { x: margePx, y: margePx };
  const [vertical, cote] = coin.split('-');
  for (let essai = 0; essai < 8; essai++) {
    poserLeDialogueAuCoin(coin, decalage);
    const cadre = cadreDeLaBoite(boite);
    if (cadre.top < ecran.top - 1 || cadre.bottom > ecran.bottom + 1 || cadre.left < ecran.left - 1 || cadre.right > ecran.right + 1) return null;
    const heurts = aEviter.filter((r) => seTouchent(cadre, r));
    if (!heurts.length) return { coin, ...decalage, cadre };
    // De combien glisser pour passer au-delà de tout ce qu'elle touche.
    const depasse = heurts.map((r) => {
      if (axe === 'y') return vertical === 'haut' ? r.bottom - cadre.top : cadre.bottom - r.top;
      return cote === 'gauche' ? r.right - cadre.left : cadre.right - r.left;
    });
    decalage[axe] += Math.max(...depasse) / u + ecartPx;
  }
  return null;
}

// Les places possibles (tous les coins, chacun glissé sur ses deux axes), de la meilleure à la moins bonne : le plus
// loin de la cible, sinon dans l'ordre des coins des données.
function meilleurePlace(boite, aEviter, cible) {
  const places = [];
  reglages().coins.forEach((coin, rang) => {
    for (const axe of ['y', 'x']) {
      const place = essayer(boite, coin, axe, aEviter);
      if (place) places.push({ ...place, rang, axe });
    }
  });
  const loin = (place) => (cible ? Math.hypot(centre(place.cadre).x - cible.x, centre(place.cadre).y - cible.y) : 0);
  // Sans glisser vaut mieux : une boîte collée à son coin se lit mieux qu'une boîte au milieu d'un bord.
  const glissement = (place) => place.x + place.y;
  places.sort((a, b) => loin(b) - loin(a) || a.rang - b.rang || glissement(a) - glissement(b));
  return places[0] ?? null;
}

// La place gardée : celle de la dernière fois, si la boîte ne couvre toujours rien.
function placeGardee(boite, aEviter) {
  const cadre = cadreDeLaBoite(boite);
  return !aEviter.some((r) => seTouchent(cadre, r));
}

// Pose la boîte du mentor ouverte à la meilleure place. nouvelle : la boîte vient d'apparaître (sinon, elle ne bouge
// que si elle couvre quelque chose).
export function placerLaBoite({ nouvelle = false } = {}) {
  const boite = document.querySelector('#interface > .dialogue');
  // La boîte apparaît en fondu : on ne regarde pas son opacité.
  if (!boite || !boite.getClientRects().length || getComputedStyle(boite).visibility === 'hidden') return;
  boite.dataset.reduiteAuDepart ??= boite.classList.contains('dialogue-reduite') ? 'oui' : 'non';
  const { cible, utiles, enRetrait } = obstacles(boite);
  const tout = [...cible, ...utiles, ...enRetrait];
  if (!nouvelle && placeGardee(boite, [...cible, ...utiles])) return;
  const centreDeLaCible = cible.length ? centre(cible[0]) : null;
  // Une boîte qui attend son bouton (« Suite », « Fin » : étape de parole) ne se réduit jamais d'elle-même : réduite,
  // elle cache ce bouton, et l'étape ne peut plus avancer (le joueur ne voit que « Passer le tutoriel »).
  const attendSonBouton = Boolean(boite.querySelector('.dialogue-boutons .dialogue-bouton:not(.dialogue-secondaire)'));
  const ouverteParLeJoueur = boite.dataset.ouverteParLeJoueur === 'oui' || attendSonBouton;
  // De la plus exigeante à la moins : ouverte sans rien couvrir, ouverte sur un bouton en retrait, puis réduite.
  const essais = [[false, tout], [false, [...cible, ...utiles]]];
  if (attendSonBouton) essais.push([false, cible]);
  if (!ouverteParLeJoueur) essais.push([true, tout], [true, [...cible, ...utiles]], [true, cible]);
  for (const [reduite, aEviter] of essais) {
    reduireLeDialogue(reduite || (!ouverteParLeJoueur && boite.dataset.reduiteAuDepart === 'oui'));
    const place = meilleurePlace(boite, aEviter, centreDeLaCible);
    if (place) { poserLeDialogueAuCoin(place.coin, place); return; }
  }
  // Rien ne va : réduite (sauf si le joueur l'a rouverte), dans le coin le plus loin de la cible.
  reduireLeDialogue(!ouverteParLeJoueur);
  const place = meilleurePlace(boite, [], centreDeLaCible);
  if (place) poserLeDialogueAuCoin(place.coin, place);
}

// ----- Une seule chose éclairée -----

// L'étape du tutoriel qui attend un toucher sur ces cibles (ou null : plus rien à éclairer). Les boutons des barres qui
// ne servent pas à l'étape passent en retrait jusqu'à la prochaine étape.
export function guiderVers(cibles = null) {
  guidage = cibles?.length ? { cibles } : null;
  mettreEnRetrait();
}

function mettreEnRetrait() {
  const montre = guidage ? elementDesCibles(guidage.cibles) : null;
  const selecteurs = reglages().enRetrait.join(',');
  racine()?.style.setProperty('--opacite-en-retrait', reglages().opaciteEnRetrait);
  for (const element of document.querySelectorAll(selecteurs)) {
    const sert = montre && (element.contains(montre) || montre.contains(element));
    element.classList.toggle(EN_RETRAIT, Boolean(guidage) && !sert);
  }
  for (const element of document.querySelectorAll(`.${EN_RETRAIT}`)) if (!guidage || !element.matches(selecteurs)) element.classList.remove(EN_RETRAIT);
}

// ----- La place se revoit -----

function verifier() {
  if (!racine()) return;
  if (guidage) mettreEnRetrait();
  const boite = document.querySelector('#interface > .dialogue');
  if (!boite) { dernier = null; return; }
  const ecran = racine().getBoundingClientRect();
  const texte = boite.querySelector('.dialogue-texte')?.textContent;
  const nouvelle = !dernier || dernier.element !== boite || dernier.texte !== texte || dernier.largeur !== ecran.width || dernier.hauteur !== ecran.height;
  dernier = { element: boite, texte, largeur: ecran.width, hauteur: ecran.height };
  placerLaBoite({ nouvelle });
}

// Branché au démarrage : une boîte qui apparaît est posée avant d'être peinte (le halo de l'étape est déjà là), puis
// sa place se revoit régulièrement. L'écran du jeu peut ne pas encore exister : on le surveille dès qu'il est là.
let surveille = null;
function surveiller() {
  if (surveille === racine() || !racine()) return;
  surveille = racine();
  new MutationObserver(verifier).observe(surveille, { childList: true });
}

let branche = false;
export function brancherLePlacementDuGuidage() {
  // Les données sont lues à la première partie chargée.
  ecouter('partie_chargee', () => {
    if (branche) return;
    branche = true;
    setInterval(() => { surveiller(); verifier(); }, reglages().verificationMs);
  });
}
