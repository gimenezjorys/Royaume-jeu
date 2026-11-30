// Le panneau des villes gardées et de leur spécialité, dans une fenêtre de l'interface (socle/interface, ouvrirPanneau ;
// mise en page du marché : marche.css).
// Pour chaque ville gardée : son image, son nom, sa spécialité, et un bouton par spécialité.
// Il s'ouvre par le blason des villes, un objet de la carte près du manoir. Textes : data/tycoon/textes.fr.json.

import { ecouter, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { apresSynchro, nomDeRessource } from '../socle/economie/economie.js';
import { imageDeLaVille, nomDeLaVille, villeRapporte, villesGardees } from '../guerre/guerre.js';
import { ZONE } from './etat.js';
import { nomDeLaSpecialite, raisonDeNePasSpecialiser, revenuDeLaSpecialite, specialiser, specialiteDe, specialites } from './specialites.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from '../socle/interface/interface.js';

const NOM = 'specialites';
const FEUILLE_DE_STYLE = new URL('./marche.css', import.meta.url).href;
const EVENEMENTS_SUIVIS = ['specialite_choisie', 'ville_gardee', 'ville_reprise', 'garnison_changee'];

let panneau = null;
let signature = '';

function adresse(chemin) {
  return new URL(`../../${chemin}`, import.meta.url).href;
}

function creer(balise, classe, contenu) {
  const element = document.createElement(balise);
  element.className = classe;
  if (contenu !== undefined) element.textContent = contenu;
  return element;
}

function bouton(classe, contenu, actif, auClic) {
  const element = creer('button', `bouton ${classe}`, contenu);
  element.type = 'button';
  element.disabled = !actif;
  element.addEventListener('click', auClic);
  return element;
}

// Ce que fait une spécialité, en clair : « +60 pierre, +20 fer par jour » ou « Défense +40 ».
export function effetDeLaSpecialite(idSpecialite) {
  const revenu = revenuDeLaSpecialite(idSpecialite);
  if (Object.keys(revenu).length) {
    return texte(ZONE, 'specialite.effet.revenu', { lot: Object.entries(revenu).map(([id, n]) => `+${n} ${nomDeRessource(id).toLowerCase()}`).join(', ') });
  }
  return texte(ZONE, 'specialite.effet.defense', { n: lireDonnees(ZONE).villesSpecialisees.specialites[idSpecialite].defense });
}

function carteDeLaVille(idVille) {
  const actuelle = specialiteDe(idVille);
  const image = creer('img', 'specialite-image');
  image.src = adresse(imageDeLaVille(idVille));
  image.alt = '';
  const etat = actuelle ? `${nomDeLaSpecialite(actuelle)} · ${effetDeLaSpecialite(actuelle)}` : texte(ZONE, 'specialite.aucune');
  const lignes = creer('div', 'specialite-lignes');
  lignes.append(creer('strong', '', nomDeLaVille(idVille)), creer('span', 'marche-note', etat));
  if (!villeRapporte(idVille)) lignes.append(creer('span', 'marche-baisse', texte(ZONE, 'specialite.garnison')));
  const choix = creer('div', 'specialite-choix');
  choix.append(...specialites().map(({ id }) => bouton(id === actuelle ? 'specialite-active' : '', nomDeLaSpecialite(id), !raisonDeNePasSpecialiser(idVille, id), () => specialiser(idVille, id))));
  const carte = creer('div', 'marche-carte specialite-carte');
  carte.append(image, lignes, choix);
  return carte;
}

function remplir() {
  const villes = villesGardees();
  // Rien ne change à l'écran : rien n'est redessiné (l'état du meneur arrive souvent chez un suiveur).
  const voulu = JSON.stringify(villes.map((idVille) => [idVille, specialiteDe(idVille), villeRapporte(idVille), specialites().map(({ id }) => raisonDeNePasSpecialiser(idVille, id))]));
  if (voulu === signature) return;
  signature = voulu;
  const contenu = creer('div', 'marche-contenu');
  contenu.append(creer('p', 'marche-note', texte(ZONE, 'specialite.aide')));
  contenu.append(...villes.map(carteDeLaVille));
  if (!villes.length) contenu.append(creer('p', 'marche-note', texte(ZONE, 'specialite.vide')));
  panneau.replaceChildren(creer('h2', 'marche-titre', texte(ZONE, 'specialite.titre')), contenu);
}

function chargerLeStyle() {
  if (document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) return;
  const lien = creer('link', '');
  lien.rel = 'stylesheet';
  lien.href = FEUILLE_DE_STYLE;
  document.head.append(lien);
}

function monter(parametres, signal) {
  chargerLeStyle();
  panneau = creer('div', 'marche-panneau');
  signature = '';
  remplir();
  // Partie commune (phase 9) : chez un suiveur, la spécialité choisie arrive avec l'état du meneur.
  const arrets = [...EVENEMENTS_SUIVIS.map((nomEvenement) => ecouter(nomEvenement, remplir)), apresSynchro(remplir, ['tycoon', 'guerre'])];
  for (const arreter of arrets) signal.addEventListener('abort', arreter);
  signal.addEventListener('abort', () => { panneau = null; });
  return panneau;
}

// Ferme la fenêtre des villes gardées, où qu'elle soit dans la pile.
export function fermerLesVillesSpecialisees() {
  fermerPanneau(NOM);
}

export function ouvrirLesVillesSpecialisees() {
  fermerLesVillesSpecialisees();
  ouvrirPanneau(NOM);
}

declarerPanneau(NOM, monter);
