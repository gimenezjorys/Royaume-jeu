// Le panneau du marché, dans une fenêtre de l'interface (socle/interface, ouvrirPanneau) : les prix du jour (vendre un
// lot), la commande spéciale et la caravane ; en bas, Gemmes (l'écran des gemmes de socle/economie, qui se pose sur
// celle-ci). Il s'ouvre par la bulle du marché. Textes : data/tycoon/textes.fr.json. Mise en page : marche.css.

import { ecouter, formatDeLaLangue, lireDonnees, surChaqueTic, texte } from '../socle/noyau/noyau.js';
import { apresSynchro, ficheRessource, nomDeRessource, quantite } from '../socle/economie/economie.js';
import { ZONE } from './etat.js';
import {
  accepterUneOffre, caravane, caravaneRevenue, commandeSpeciale, envoyerLaCaravane, offresDesVoisins, peutAccepterUneOffre, livrerLaSpeciale, lotDeCaravane, peutLivrerLaSpeciale,
  prixDAvant, prixDuJour, prixEnHausse, recupererLaCaravane, ressourcesDuMarche, secondesAvantLesPrixSuivants, vendre,
} from './marche.js';
import { ouvrirLesGemmes } from '../socle/economie/gemmesVue.js';
import { declarerPanneau, fermerPanneau, nombreCourt, ouvrirPanneau } from '../socle/interface/interface.js';

const SECONDES_PAR_MINUTE = 60;
const EVENEMENTS_SUIVIS = ['ressource_changee', 'vente_au_marche', 'commande_speciale_remplie', 'caravane_partie', 'caravane_revenue', 'jour_commence'];
const FEUILLE_DE_STYLE = new URL('./marche.css', import.meta.url).href;
const UN_CHIFFRE_APRES_LA_VIRGULE = { maximumFractionDigits: 1 };

const NOM = 'marche';

let panneau = null;
let signature = '';
let onglet = 'prix'; // 'prix' ou 'voisins'

function adresse(chemin) {
  return new URL(`../../${chemin}`, import.meta.url).href;
}

function creer(balise, classe, contenu) {
  const element = document.createElement(balise);
  element.className = classe;
  if (contenu !== undefined) element.textContent = contenu;
  return element;
}

function icone(idRessource) {
  const image = creer('img', 'marche-icone');
  image.src = adresse(ficheRessource(idRessource).icone);
  image.alt = nomDeRessource(idRessource);
  return image;
}

function bouton(classe, contenu, actif, auClic) {
  const element = creer('button', `bouton ${classe}`, contenu);
  element.type = 'button';
  element.disabled = !actif;
  element.addEventListener('click', auClic);
  return element;
}

function minutesSecondes(secondes) {
  const s = Math.ceil(secondes);
  return `${Math.floor(s / SECONDES_PAR_MINUTE)}:${String(s % SECONDES_PAR_MINUTE).padStart(2, '0')}`;
}

function nom(idRessource) {
  return nomDeRessource(idRessource).toLowerCase();
}

// Une ligne de prix : icône, nom et stock, le prix d'avant et celui de l'heure avec la tendance (C-D9), puis Vendre 10,
// 100 ou Tout (C-D7 : 5 000 unités en un toucher).
function ligneDePrix({ id }) {
  const stock = Math.floor(quantite(id));
  const { lot, grosLot } = lireDonnees(ZONE).marche.prix;
  const enOr = (n) => n.toLocaleString(formatDeLaLangue(), UN_CHIFFRE_APRES_LA_VIRGULE);
  const prix = texte(ZONE, 'marche.prix.avant', { prix: enOr(prixDuJour(id)), avant: enOr(prixDAvant(id)) });
  const tendance = creer('span', prixEnHausse(id) ? 'marche-hausse' : 'marche-baisse', texte(ZONE, prixEnHausse(id) ? 'marche.hausse' : 'marche.baisse'));
  const infos = creer('div', 'marche-infos');
  const detail = creer('span', 'marche-detail', `${prix} `);
  detail.append(tendance);
  infos.append(creer('span', 'marche-nom', `${nomDeRessource(id)} · ${nombreCourt(stock)}`), detail);
  const ventes = creer('div', 'marche-ventes');
  ventes.append(
    bouton('marche-vendre', String(lot), stock > 0, () => vendre(id, lot)),
    bouton('marche-vendre', String(grosLot), stock > lot, () => vendre(id, grosLot)),
    bouton('marche-vendre marche-tout', texte(ZONE, 'marche.vendre.tout'), stock > 0, () => vendre(id, stock)),
  );
  const ligne = creer('li', 'marche-ligne');
  ligne.append(icone(id), infos, ventes);
  return ligne;
}

function minutesAvantLesPrixSuivants() {
  return Math.ceil(secondesAvantLesPrixSuivants() / SECONDES_PAR_MINUTE);
}

function sectionDesPrix() {
  const ressources = ressourcesDuMarche();
  const liste = creer('ul', 'marche-liste');
  liste.append(...ressources.map(ligneDePrix));
  if (!ressources.length) liste.append(creer('li', 'marche-vide', texte(ZONE, 'marche.rien')));
  return [creer('h3', 'marche-sous-titre', texte(ZONE, 'marche.jour', { m: minutesAvantLesPrixSuivants() })), liste];
}

function sectionSpeciale() {
  const speciale = commandeSpeciale();
  if (!speciale) return [];
  const [[id, nombre]] = Object.entries(speciale.demande);
  const demande = creer('span', 'marche-demande');
  demande.append(icone(id), speciale.livree ? String(nombre) : `${Math.min(nombre, Math.floor(quantite(id)))}/${nombre}`);
  const gain = creer('span', 'marche-gain', `+${speciale.or} ${nom('or')}`);
  const action = speciale.livree
    ? creer('span', 'marche-note', texte(ZONE, 'marche.speciale.faite'))
    : bouton('marche-livrer', texte(ZONE, 'marche.speciale.livrer'), peutLivrerLaSpeciale(), livrerLaSpeciale);
  const carte = creer('div', 'marche-carte');
  carte.append(demande, gain, action);
  return [creer('h3', 'marche-sous-titre', `${texte(ZONE, 'marche.speciale.titre')} · ${texte(ZONE, 'marche.speciale.fin', { m: minutesAvantLesPrixSuivants() })}`), carte];
}

function sectionCaravane() {
  const enRoute = caravane();
  const titre = creer('h3', 'marche-sous-titre', texte(ZONE, 'marche.caravane.titre'));
  if (caravaneRevenue()) return [titre, bouton('marche-recuperer', enRoute.recoit ? texte(ZONE, 'marche.caravane.retour.lot', { n: enRoute.recoit.nombre, ressource: nom(enRoute.recoit.id) }) : texte(ZONE, 'marche.caravane.retour', { n: enRoute.or }), true, recupererLaCaravane)];
  if (enRoute?.recoit) return [titre, creer('p', 'marche-note', texte(ZONE, 'marche.caravane.route.lot', { n: enRoute.recoit.nombre, ressource: nom(enRoute.recoit.id), duree: minutesSecondes(enRoute.reste) }))];
  if (enRoute) return [titre, creer('p', 'marche-note', texte(ZONE, 'marche.caravane.route', { n: enRoute.nombre, ressource: nom(enRoute.id), duree: minutesSecondes(enRoute.reste) }))];
  const choix = ressourcesDuMarche().filter(({ id }) => lotDeCaravane(id) > 0);
  const liste = creer('div', 'marche-choix');
  liste.append(...choix.map(({ id }) => bouton('marche-envoyer', texte(ZONE, 'marche.caravane.envoyer', { n: lotDeCaravane(id), ressource: nom(id) }), true, () => envoyerLaCaravane(id))));
  if (!choix.length) liste.append(creer('p', 'marche-note', texte(ZONE, 'marche.caravane.vide')));
  return [titre, liste];
}

// Une offre d'un voisin : qui, ce qu'il propose, et Accepter.
function carteDOffre(offre) {
  const carte = creer('div', 'marche-carte marche-offre');
  const quand = creer('span', 'marche-note', `${offre.voisin} · ${texte(ZONE, `marche.voisins.${offre.relation}`)}`);
  const phrase = creer('span', 'marche-demande', texte(ZONE, `marche.voisins.${offre.sorte}`, { n: offre.nombre, ressource: nom(offre.ressource), or: offre.or }));
  const action = offre.prise
    ? creer('span', 'marche-note', texte(ZONE, 'marche.voisins.prise'))
    : bouton('marche-accepter', texte(ZONE, 'marche.voisins.accepter'), peutAccepterUneOffre(offre), () => accepterUneOffre(offre.cle));
  carte.append(quand, phrase, action);
  return carte;
}

function sectionDesVoisins() {
  const offres = offresDesVoisins();
  if (!offres.length) return [creer('p', 'marche-note marche-guerre', texte(ZONE, 'marche.voisins.guerre'))];
  return [creer('h3', 'marche-sous-titre', texte(ZONE, 'marche.voisins.titre')), ...offres.map(carteDOffre), ...sectionCaravane()];
}

function ongletsDuMarche() {
  const barre = creer('div', 'marche-onglets');
  for (const id of ['prix', 'voisins']) {
    const element = bouton(`marche-onglet${id === onglet ? ' marche-onglet-actif' : ''}`, texte(ZONE, `marche.onglet.${id}`), true, () => { onglet = id; remplir(); });
    barre.append(element);
  }
  return barre;
}

// Ce qui est affiché, résumé : on ne redessine que si ça change (le compte à rebours de la caravane compris).
function etatAffiche() {
  return JSON.stringify([onglet, Math.floor(quantite('or')), offresDesVoisins(), minutesAvantLesPrixSuivants(), ressourcesDuMarche().map(({ id }) => Math.floor(quantite(id))), commandeSpeciale(), caravane() && { ...caravane(), reste: Math.ceil(caravane().reste) }]);
}

function remplir() {
  const voulu = etatAffiche();
  if (voulu === signature) return;
  signature = voulu;
  const contenu = creer('div', 'marche-contenu');
  contenu.append(...(onglet === 'voisins' ? sectionDesVoisins() : [...sectionDesPrix(), ...sectionSpeciale(), ...sectionCaravane()]));
  const pied = creer('div', 'marche-pied');
  pied.append(bouton('marche-gemmes', texte(ZONE, 'marche.gemmes'), true, ouvrirLesGemmes));
  panneau.replaceChildren(creer('h2', 'marche-titre', texte(ZONE, 'marche.titre')), ongletsDuMarche(), contenu, pied);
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
  for (const arreter of [...EVENEMENTS_SUIVIS.map((nomEvenement) => ecouter(nomEvenement, remplir)), surChaqueTic(remplir), apresSynchro(() => remplir())]) signal.addEventListener('abort', arreter);
  signal.addEventListener('abort', () => { panneau = null; });
  return panneau;
}

// Ferme la fenêtre du marché, où qu'elle soit dans la pile.
export function fermerLeMarche() {
  fermerPanneau(NOM);
}

export function ouvrirLeMarche() {
  fermerLeMarche();
  ouvrirPanneau(NOM);
}

declarerPanneau(NOM, monter);
