// Tableau des commandes : un panneau dans une fenêtre de l'interface (socle/interface, ouvrirPanneau).
// Chaque commande montre ce qu'elle demande (ce qu'on a / ce qu'il faut), ce qu'elle paie, Livrer et Refuser.
// Textes : data/tycoon/textes.fr.json. Mise en page : tableau.css.

import { ecouter, surChaqueTic, texte } from '../socle/noyau/noyau.js';
import { apresSynchro, ficheRessource, nomDeRessource, quantite } from '../socle/economie/economie.js';
import { commandesVisibles, peutRefuser, peutRemplir, refuserCommande, remplirCommande, reputation, secondesAvantLaProchaine } from './commandes.js';
import { ZONE } from './etat.js';
import { imageDe } from '../socle/effets/images.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from '../socle/interface/interface.js';

const NOM = 'tableau';
const SECONDES_PAR_MINUTE = 60;
const ICONE_REPUTATION = 'assets/tycoon/reputation.svg';
const EVENEMENTS_SUIVIS = ['ressource_changee', 'commande_arrivee', 'commande_remplie', 'commande_refusee'];

let panneau = null;
let signature = '';

// Adresse d'un fichier du dépôt, valable quelle que soit la page qui charge le jeu.
function adresse(chemin) {
  return new URL(`../../${chemin}`, import.meta.url).href;
}

function creer(balise, classe, contenu) {
  const element = document.createElement(balise);
  element.className = classe;
  if (contenu !== undefined) element.textContent = contenu;
  return element;
}

function icone(chemin, nom) {
  const image = creer('img', 'tableau-icone');
  image.src = adresse(chemin);
  image.alt = nom;
  return image;
}

function chargerLeStyle() {
  const feuille = new URL('./tableau.css', import.meta.url).href;
  if (document.querySelector(`link[href="${feuille}"]`)) return;
  const lien = creer('link', '');
  lien.rel = 'stylesheet';
  lien.href = feuille;
  document.head.append(lien);
}

function bouton(classe, cle, actif, auClic) {
  const element = creer('button', `bouton ${classe}`, texte(ZONE, cle));
  element.type = 'button';
  element.disabled = !actif;
  element.addEventListener('click', auClic);
  return element;
}

// Une ligne « icône, ce qu'on a / ce qu'il faut », en rouge tant qu'il en manque.
function ligneDeDemande([idRessource, nombre]) {
  const possede = Math.min(nombre, Math.floor(quantite(idRessource)));
  const ligne = creer('span', possede >= nombre ? 'tableau-demande' : 'tableau-demande tableau-manque');
  ligne.append(icone(ficheRessource(idRessource).icone, nomDeRessource(idRessource)), `${possede}/${nombre}`);
  return ligne;
}

function gain(chemin, nom, nombre) {
  const element = creer('span', 'tableau-gain');
  element.append(icone(chemin, nom), texte(ZONE, 'commandes.gain', { n: nombre }));
  return element;
}

function carteDeCommande(commande) {
  const carte = creer('li', 'tableau-commande');
  carte.dataset.commande = commande.id;
  const demande = creer('div', 'tableau-demandes');
  demande.append(...Object.entries(commande.demande).map(ligneDeDemande));
  const gains = creer('div', 'tableau-gains');
  gains.append(gain(ficheRessource('or').icone, nomDeRessource('or'), commande.or), gain(imageDe('icone-reputation', ICONE_REPUTATION), '', commande.reputation));
  for (const [idRessource, nombre] of Object.entries(commande.bonus ?? {})) gains.append(gain(ficheRessource(idRessource).icone, nomDeRessource(idRessource), nombre));
  const refuser = bouton('tableau-refuser', 'commandes.refuser', peutRefuser(), () => refuserCommande(commande.id));
  if (!peutRefuser()) refuser.title = texte(ZONE, 'commandes.refus.utilise');
  const actions = creer('div', 'tableau-actions');
  actions.append(refuser, bouton('tableau-livrer', 'commandes.livrer', peutRemplir(commande.id), () => remplirCommande(commande.id)));
  carte.append(demande, gains, actions);
  return carte;
}

function texteDeLaProchaine() {
  const secondes = secondesAvantLaProchaine();
  if (secondes === null) return '';
  const minutes = Math.floor(secondes / SECONDES_PAR_MINUTE);
  const reste = String(Math.floor(secondes % SECONDES_PAR_MINUTE)).padStart(2, '0');
  return texte(ZONE, 'commandes.prochaine', { duree: `${minutes}:${reste}` });
}

// Ce que montre le tableau, résumé : il ne se redessine que si cela change (l'état reçu du meneur arrive chaque seconde
// chez un suiveur ; un bouton remplacé sous le doigt perdrait son toucher).
function etatAffiche(commandes) {
  return JSON.stringify([commandes, commandes.map((commande) => peutRemplir(commande.id)), peutRefuser(), reputation()]);
}

function remplir() {
  const commandes = commandesVisibles();
  const voulu = etatAffiche(commandes);
  if (voulu === signature) return;
  signature = voulu;
  const liste = creer('ul', 'tableau-liste');
  liste.append(...commandes.map(carteDeCommande));
  const entete = creer('div', 'tableau-entete');
  entete.append(creer('h2', 'tableau-titre', texte(ZONE, 'commandes.titre')), creer('span', 'tableau-reputation', texte(ZONE, 'commandes.reputation', { n: reputation() })));
  const pied = creer('p', 'tableau-prochaine', texteDeLaProchaine());
  panneau.replaceChildren(entete, liste, pied);
  if (!commandes.length) liste.append(creer('li', 'tableau-vide', texte(ZONE, 'commandes.vide')));
}

// Le compte à rebours ne redessine que sa ligne, et seulement quand son texte change.
function suivreLeTemps() {
  const ligne = panneau.querySelector('.tableau-prochaine');
  const voulu = texteDeLaProchaine();
  if (ligne && ligne.textContent !== voulu) ligne.textContent = voulu;
}

function monter(parametres, signal) {
  chargerLeStyle();
  panneau = creer('div', 'tableau-commandes');
  signature = '';
  remplir();
  for (const arreter of [...EVENEMENTS_SUIVIS.map((nom) => ecouter(nom, remplir)), surChaqueTic(suivreLeTemps), apresSynchro(() => remplir(), ['tycoon', 'socle/economie'])]) signal.addEventListener('abort', arreter);
  signal.addEventListener('abort', () => { panneau = null; });
  return panneau;
}

// Ferme la fenêtre du tableau, où qu'elle soit dans la pile (le tutoriel l'appelle pour revenir à la ville).
export function fermerTableauDesCommandes() {
  fermerPanneau(NOM);
}

export function ouvrirTableauDesCommandes() {
  fermerTableauDesCommandes();
  ouvrirPanneau(NOM);
}

declarerPanneau(NOM, monter);
