// Stockage dans le navigateur (localStorage), avec repli en mémoire. Repris de Fort Boutique.
// Si le navigateur refuse (navigation privée, stockage plein), le jeu continue : le texte reste en mémoire
// jusqu'à la fermeture de la page. Préfixe des clés : data/socle/noyau/equilibrage.json, clé stockage.

import { lireDonnees } from './donnees.js';
import { noter } from './journal.js';

const memoire = new Map();
const navigateur = ouvrirNavigateur();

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
}

export function effacerStockage(nom) {
  const cle = cleComplete(nom);
  memoire.delete(cle);
  try {
    if (navigateur) navigateur.removeItem(cle);
  } catch {
    // Rien à faire : la clé n'a pas pu être écrite non plus.
  }
}
