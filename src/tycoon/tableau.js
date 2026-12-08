// Tableau des commandes : un panneau dans une fenêtre de l'interface (socle/interface, ouvrirPanneau).
// En tête, le rang de marchand et ce qu'ouvre le suivant, puis la piste des livraisons du jour (V3-R4).
// Chaque commande montre ce qu'elle demande (ce qu'on a / ce qu'il faut), ce qu'elle paie, son échéance, Livrer et
// Refuser, et sur un portail seulement « Doubler » contre une pub choisie.
// Textes : data/tycoon/textes.fr.json. Mise en page : tableau.css.

import { ecouter, lireDonnees, surChaqueTic, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { apresSynchro, ficheRessource, nomDeRessource, quantite } from '../socle/economie/economie.js';
import { commandesVisibles, doublerAvecUnePub, orDeLaCommande, peutDoubler, peutRefuser, peutRemplir, refuserCommande, remplirCommande, reputation, secondesAvantLaProchaine } from './commandes.js';
import { rangActuel, rangSuivant } from './rangs.js';
import { livraisonsDuJour, paliersDeLaPiste, palierPret, palierPris, reclamerUnPalier, recompenseDuPalier } from './piste.js';
import { ZONE } from './etat.js';
import { imageDe } from '../socle/effets/images.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from '../socle/interface/interface.js';

const NOM = 'tableau';
const SECONDES_PAR_MINUTE = 60;
const ICONE_REPUTATION = 'assets/tycoon/reputation.svg';
const SECONDES_PAR_HEURE = 3600;
const POURCENT = 100;
const EVENEMENTS_SUIVIS = ['ressource_changee', 'commande_arrivee', 'commande_remplie', 'commande_refusee', 'commande_echue', 'rang_de_marchand', 'accelerateur_gagne'];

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

// « 3 h 20 » ou « 45 min » : le temps de jeu avant l'échéance de la commande.
function texteDeLEcheance(commande) {
  const reste = commande.echeance == null ? lireDonnees(ZONE).commandes.echeanceSecondes : Math.max(0, commande.echeance - tempsDeJeu());
  const enMinutes = Math.ceil(reste / SECONDES_PAR_MINUTE);
  const heures = Math.floor(enMinutes / SECONDES_PAR_MINUTE);
  const minutes = enMinutes % SECONDES_PAR_MINUTE;
  return heures ? texte(ZONE, 'commandes.echeance.heures', { h: heures, m: String(minutes).padStart(2, '0') }) : texte(ZONE, 'commandes.echeance.minutes', { m: minutes });
}

// La pub est demandée seulement quand le joueur touche « Doubler » ; la carte se redessine à la fin.
function doubler(idCommande, element) {
  element.disabled = true;
  doublerAvecUnePub(idCommande).finally(() => remplir(true));
}

function carteDeCommande(commande) {
  const carte = creer('li', `tableau-commande tableau-${commande.sorte ?? 'normale'}`);
  carte.dataset.commande = commande.id;
  const haut = creer('div', 'tableau-haut');
  if (commande.sorte === 'ambitieuse') haut.append(creer('span', 'tableau-grande', texte(ZONE, 'commandes.ambitieuse')));
  const echeance = creer('span', 'tableau-echeance', texteDeLEcheance(commande));
  echeance.dataset.commande = commande.id;
  haut.append(echeance);
  const demande = creer('div', 'tableau-demandes');
  demande.append(...Object.entries(commande.demande).map(ligneDeDemande));
  const gains = creer('div', 'tableau-gains');
  gains.append(gain(ficheRessource('or').icone, nomDeRessource('or'), orDeLaCommande(commande)), gain(imageDe('icone-reputation', ICONE_REPUTATION), '', commande.reputation));
  for (const [idRessource, nombre] of Object.entries(commande.bonus ?? {})) gains.append(gain(ficheRessource(idRessource).icone, nomDeRessource(idRessource), nombre));
  const refuser = bouton('tableau-refuser', 'commandes.refuser', peutRefuser(), () => refuserCommande(commande.id));
  if (!peutRefuser()) refuser.title = texte(ZONE, 'commandes.refus.utilise');
  const actions = creer('div', 'tableau-actions');
  actions.append(refuser, bouton('tableau-livrer', 'commandes.livrer', peutRemplir(commande.id), () => remplirCommande(commande.id)));
  if (peutDoubler(commande.id)) {
    const double = bouton('tableau-doubler', 'commandes.doubler', true, () => doubler(commande.id, double));
    actions.append(double);
  }
  carte.append(haut, demande, gains, actions);
  return carte;
}

// Ce qu'ouvre un rang par rapport au précédent : « +1 commande · clients riches 10 % · prix +10 % ».
function ceQuOuvre(rang, avant) {
  const morceaux = [];
  if (rang.commandesEnPlus > avant.commandesEnPlus) morceaux.push(texte(ZONE, 'rang.ouvre.commande', { n: rang.commandesEnPlus - avant.commandesEnPlus }));
  if (rang.clientsRiches > avant.clientsRiches) morceaux.push(texte(ZONE, 'rang.ouvre.riches', { n: Math.round(rang.clientsRiches * POURCENT) }));
  if (rang.prix > avant.prix) morceaux.push(texte(ZONE, 'rang.ouvre.prix', { n: Math.round(rang.prix * POURCENT) }));
  return morceaux.join(' · ');
}

// Le rang de marchand : son nom, la réputation vers le suivant (jauge) et ce que le suivant ouvre.
function blocDuRang() {
  const rang = rangActuel();
  const suivant = rangSuivant();
  const bloc = creer('div', 'tableau-rang');
  bloc.append(creer('span', 'tableau-rang-nom', texte(ZONE, 'rang.titre', { rang: texte(ZONE, `rang.${rang.id}`), n: rang.numero, total: lireDonnees(ZONE).rangs.liste.length })));
  if (!suivant) {
    bloc.append(creer('span', 'tableau-rang-suite', texte(ZONE, 'rang.dernier', { n: reputation() })));
    return bloc;
  }
  const jauge = creer('span', 'tableau-jauge');
  const plein = creer('span', 'tableau-jauge-plein');
  plein.style.width = `${Math.min(POURCENT, ((reputation() - rang.reputation) / (suivant.reputation - rang.reputation)) * POURCENT)}%`;
  jauge.append(plein);
  bloc.append(jauge, creer('span', 'tableau-rang-suite', texte(ZONE, 'rang.suivant', { n: reputation(), seuil: suivant.reputation, rang: texte(ZONE, `rang.${suivant.id}`), ouvre: ceQuOuvre(suivant, rang) })));
  return bloc;
}

function iconeDuPalier(recompense) {
  if (recompense.accelerateur) return icone(lireDonnees('socle/economie').accelerateurs.icone, '');
  if (recompense.gemmes) return icone(ficheRessource('gemme').icone, nomDeRessource('gemme'));
  return icone(ficheRessource('or').icone, nomDeRessource('or'));
}

function texteDuPalier(recompense) {
  if (recompense.accelerateur) return texte(ZONE, 'piste.accelerateur', { minutes: recompense.accelerateur.minutes, n: recompense.accelerateur.nombre });
  return texte(ZONE, 'commandes.gain', { n: recompense.gemmes ?? recompense.or });
}

// Un palier de la piste : sa récompense, et selon le cas « Prendre », pris, ou le nombre de livraisons à atteindre.
function palierDeLaPiste(palier, indice) {
  const recompense = recompenseDuPalier(indice);
  const element = creer('div', `tableau-palier${palierPris(indice) ? ' tableau-palier-pris' : ''}`);
  element.append(iconeDuPalier(recompense), creer('span', 'tableau-palier-gain', texteDuPalier(recompense)));
  if (palierPret(indice)) element.append(bouton('tableau-prendre', 'piste.prendre', true, () => reclamerUnPalier(indice)));
  else element.append(creer('span', 'tableau-palier-etat', texte(ZONE, palierPris(indice) ? 'piste.pris' : 'piste.seuil', { n: palier.livraisons })));
  return element;
}

function blocDeLaPiste() {
  const bloc = creer('div', 'tableau-piste');
  bloc.append(creer('span', 'tableau-piste-titre', texte(ZONE, 'piste.titre', { n: livraisonsDuJour() })), ...paliersDeLaPiste().map(palierDeLaPiste));
  return bloc;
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
  const piste = paliersDeLaPiste().map((_, i) => [palierPret(i), palierPris(i)]);
  return JSON.stringify([commandes, commandes.map((commande) => [peutRemplir(commande.id), peutDoubler(commande.id)]), peutRefuser(), reputation(), livraisonsDuJour(), piste]);
}

function remplir(force = false) {
  if (!panneau) return;
  const commandes = commandesVisibles();
  const voulu = etatAffiche(commandes);
  if (voulu === signature && force !== true) return;
  signature = voulu;
  const liste = creer('ul', 'tableau-liste');
  liste.append(...commandes.map(carteDeCommande));
  const entete = creer('div', 'tableau-entete');
  entete.append(creer('h2', 'tableau-titre', texte(ZONE, 'commandes.titre')), blocDuRang());
  const pied = creer('p', 'tableau-prochaine', texteDeLaProchaine());
  panneau.replaceChildren(entete, blocDeLaPiste(), liste, pied);
  if (!commandes.length) liste.append(creer('li', 'tableau-vide', texte(ZONE, 'commandes.vide')));
}

function changerLeTexte(element, voulu) {
  if (element && element.textContent !== voulu) element.textContent = voulu;
}

// Le compte à rebours et les échéances ne redessinent que leur ligne, et seulement quand leur texte change.
function suivreLeTemps() {
  if (!panneau) return;
  changerLeTexte(panneau.querySelector('.tableau-prochaine'), texteDeLaProchaine());
  for (const commande of commandesVisibles()) changerLeTexte(panneau.querySelector(`.tableau-echeance[data-commande="${commande.id}"]`), texteDeLEcheance(commande));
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
