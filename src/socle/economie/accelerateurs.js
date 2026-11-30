// Les accélérateurs (phase 8, mission Romain 3 ; document §3.7) : des objets de 1, 5, 15, 30 et 60 minutes, gagnés en
// jeu (quêtes, tutoriel, par ajouterAccelerateur), jamais achetés. Un accélérateur retire ses minutes à un chantier ;
// plus long que le temps qui reste, il le finit sans rendre la différence (la combinaison proposée évite ce gâchis).
// Les chantiers viennent des offres « chantiers » de l'écran des gemmes, que chaque domaine déclare avec reste et
// accelerer(secondes). État : etat.socle.economie.accelerateurs ({ minutes: nombre }). Réglages : data/socle/economie,
// clé accelerateurs. Événements émis : accelerateur_gagne, accelerateurs_utilises.

import { emettre, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { offreEnGemmes } from './gemmes.js';
import { declarerGeste, faire } from './gestes.js';

const ZONE = 'socle/economie';
const GROUPE_DES_CHANTIERS = 'chantiers';
const SECONDES_PAR_MINUTE = 60;

function reglages() {
  return lireDonnees(ZONE).accelerateurs;
}

// Les durées existantes, en minutes, de la plus petite à la plus grande.
export function dureesDesAccelerateurs() {
  return [...reglages().minutes].sort((a, b) => a - b);
}

export function accelerateursNeufs() {
  return Object.fromEntries(reglages().minutes.map((m) => [m, 0]));
}

function etat() {
  const economie = partieDe(ZONE);
  if (!economie.accelerateurs) economie.accelerateurs = accelerateursNeufs();
  return economie.accelerateurs;
}

// { minutes: nombre } pour chaque durée (0 compris).
export function accelerateursPossedes() {
  return { ...accelerateursNeufs(), ...etat() };
}

// Donne des accélérateurs d'une durée des données. Renvoie le nombre vraiment ajouté (0 pour une durée inconnue).
export function ajouterAccelerateur(minutes, nombre = 1) {
  const n = Math.floor(nombre);
  if (!reglages().minutes.includes(Number(minutes)) || !(n > 0)) return 0;
  etat()[minutes] = (etat()[minutes] || 0) + n;
  emettre('accelerateur_gagne', { minutes: Number(minutes), nombre: n });
  return n;
}

// Le chantier d'un bâtiment, tel que son domaine le déclare : { id, titre, reste, accelerer, cout } ou null.
export function chantierAAccelerer(idBatiment) {
  const offre = offreEnGemmes(GROUPE_DES_CHANTIERS, idBatiment);
  return offre && typeof offre.accelerer === 'function' && offre.reste > 0 ? offre : null;
}

// Ce que vaut un choix d'accélérateurs ({ minutes: nombre }) sur secondes restantes : le temps qui restera et le temps
// gâché. La meilleure combinaison rend leur somme la plus petite, puis prend le moins d'objets.
function bilan(choix, secondes) {
  const total = Object.entries(choix).reduce((somme, [m, n]) => somme + m * SECONDES_PAR_MINUTE * n, 0);
  return { restera: Math.max(0, secondes - total), gache: Math.max(0, total - secondes), objets: Object.values(choix).reduce((a, n) => a + n, 0) };
}

function meilleur(a, b) {
  const sa = a.restera + a.gache;
  const sb = b.restera + b.gache;
  if (sa !== sb) return sa < sb ? a : b;
  return a.objets <= b.objets ? a : b;
}

// La combinaison la plus économe pour ce temps, parmi ce qu'on a (possedes : { minutes: nombre }) : { minutes: nombre }
// (vide si aucun accélérateur ne vaut mieux que rien, par exemple 1 heure pour 10 secondes).
export function meilleureCombinaison(secondes, possedes = accelerateursPossedes()) {
  const durees = Object.keys(possedes).map(Number).filter((m) => possedes[m] > 0).sort((a, b) => b - a);
  let retenu = { choix: {}, ...bilan({}, secondes) };
  const essayer = (rang, choix) => {
    if (rang === durees.length) { retenu = meilleur(retenu, { choix: { ...choix }, ...bilan(choix, secondes) }); return; }
    const m = durees[rang];
    const deja = bilan(choix, secondes).restera;
    const utile = Math.min(possedes[m], Math.ceil(deja / (m * SECONDES_PAR_MINUTE)));
    for (let n = utile; n >= 0; n -= 1) {
      if (n) choix[m] = n; else delete choix[m];
      essayer(rang + 1, choix);
    }
    delete choix[m];
  };
  essayer(0, {});
  return retenu.choix;
}

// Pourquoi ce choix ne peut pas servir sur ce chantier : 'chantier' (aucun chantier en cours), 'vide', 'manque' (on n'a
// pas ces accélérateurs), ou null.
export function raisonDeNePasAccelerer(idBatiment, choix) {
  if (!chantierAAccelerer(idBatiment)) return 'chantier';
  const entrees = Object.entries(choix).filter(([, n]) => n > 0);
  if (!entrees.length) return 'vide';
  const possedes = accelerateursPossedes();
  return entrees.some(([m, n]) => (possedes[m] || 0) < n) ? 'manque' : null;
}

// Utilise ces accélérateurs sur le chantier : ils sont retirés de l'inventaire, le chantier perd leurs minutes (le
// domaine le finit au tic suivant s'il ne reste rien). Renvoie faux, sans rien changer, si c'est impossible.
function jouerUtiliserAccelerateurs(idBatiment, choix) {
  if (raisonDeNePasAccelerer(idBatiment, choix)) return false;
  const chantier = chantierAAccelerer(idBatiment);
  let secondes = 0;
  for (const [m, n] of Object.entries(choix)) {
    if (!(n > 0)) continue;
    etat()[m] -= n;
    secondes += m * SECONDES_PAR_MINUTE * n;
  }
  const retire = chantier.accelerer(secondes) ?? secondes;
  emettre('accelerateurs_utilises', { id: idBatiment, choix: { ...choix }, secondes: retire });
  return true;
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function utiliserAccelerateurs(...args) {
  return faire('economie.utiliserAccelerateurs', ...args);
}
declarerGeste('economie.utiliserAccelerateurs', jouerUtiliserAccelerateurs, {
  unique: true, raison: (idBatiment, choix) => (raisonDeNePasAccelerer(idBatiment, choix) ? texte(ZONE, 'refus.accelerateurs') : null),
});
