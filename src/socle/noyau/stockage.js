// Stockage dans le navigateur (localStorage), avec repli en mémoire. Repris de Fort Boutique.
// Si le navigateur refuse (navigation privée, stockage plein), le jeu continue : le texte reste en mémoire
// jusqu'à la fermeture de la page. Préfixe des clés : data/socle/noyau/equilibrage.json, clé stockage.

import { lireDonnees } from './donnees.js';
import { noter } from './journal.js';

const memoire = new Map();
const navigateur = ouvrirNavigateur();
// Le second rangement (V3-PA1, audit F1) : sur un portail, le module de données de son SDK, qui suit le joueur d'un
// appareil à l'autre. Le navigateur reste le rangement qu'on lit ; le second reçoit en plus, sous les mêmes clés, les
// noms que garder(nom) accepte. La sauvegarde les accorde au lancement (sauvegarde.js, accorderAvecLePortail).
let second = null;
let garder = () => false;
const refusNotes = new Set();

function cleComplete(nom) {
  return lireDonnees('socle/noyau').stockage.prefixe + nom;
}

// Essaie d'écrire puis d'effacer une clé : c'est la seule façon sûre de savoir si le stockage marche.
function ouvrirNavigateur() {
  try {
    const cle = cleComplete('essai');
    window.localStorage.setItem(cle, '1');
    window.localStorage.removeItem(cle);
    return window.localStorage;
  } catch (erreur) {
    noter('stockage du navigateur indisponible', erreur.name);
    return null;
  }
}

// Vrai si ce qu'on écrit survit à la fermeture de la page.
export function stockageDurable() {
  return navigateur !== null;
}

// Renvoie le texte rangé sous ce nom, ou null.
export function lireStockage(nom) {
  const cle = cleComplete(nom);
  if (memoire.has(cle)) return memoire.get(cle);
  try {
    return navigateur ? navigateur.getItem(cle) : null;
  } catch {
    return null;
  }
}

export function ecrireStockage(nom, texte) {
  const cle = cleComplete(nom);
  try {
    if (!navigateur) throw new Error('indisponible');
    navigateur.setItem(cle, texte);
    memoire.delete(cle);
  } catch (erreur) {
    if (navigateur) noter('écriture refusée, gardée en mémoire', erreur.name);
    memoire.set(cle, texte);
  }
  ecrireAuSecondRangement(nom, texte);
}

export function effacerStockage(nom) {
  const cle = cleComplete(nom);
  memoire.delete(cle);
  try {
    if (navigateur) navigateur.removeItem(cle);
  } catch {
    // Rien à faire : la clé n'a pas pu être écrite non plus.
  }
  auSecond(nom, (cle) => second.effacer(cle));
}

// ----- Le second rangement -----

// rangement : { lire(cle), ecrire(cle, texte), effacer(cle) }, chacun pouvant échouer ; aGarder(nom) : vrai pour un nom
// qu'il reçoit (les copies de secours et ce qui ne regarde que cet appareil restent dans le navigateur).
export function brancherLeSecondRangement(rangement, aGarder) {
  second = rangement;
  garder = aGarder;
}

export function debrancherLeSecondRangement() {
  second = null;
}

export function secondRangementBranche() {
  return second !== null;
}

// Un refus du second rangement ne casse jamais le jeu : il est noté une fois par raison, et la partie reste dans le
// navigateur comme avant. Un module de données coupé par le portail ne sera plus appelé.
function refusDuSecond(erreur) {
  const raison = String(erreur?.code ?? erreur?.name ?? erreur);
  if (!refusNotes.has(raison)) noter('second rangement : refus', raison);
  refusNotes.add(raison);
  if (raison === 'dataModuleDisabled') second = null;
}

function auSecond(nom, geste) {
  if (!second || !garder(nom)) return undefined;
  try {
    const rendu = geste(cleComplete(nom));
    if (typeof rendu?.catch === 'function') rendu.catch(refusDuSecond);
    return rendu;
  } catch (erreur) {
    refusDuSecond(erreur);
    return undefined;
  }
}

// Le texte que le second rangement tient sous ce nom, ou null (pas de second rangement, rien, ou un refus).
export function lireLeSecondRangement(nom) {
  const texte = auSecond(nom, (cle) => second.lire(cle));
  return typeof texte === 'string' ? texte : null;
}

export function ecrireAuSecondRangement(nom, texte) {
  auSecond(nom, (cle) => second.ecrire(cle, texte));
}
