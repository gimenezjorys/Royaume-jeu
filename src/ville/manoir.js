// Le manoir joue le rôle de mairie : son niveau débloque les bâtiments, et il ne monte que si les autres bâtiments
// ont un niveau minimum (docs/conception.md §3.1). Repris de Fort Boutique, où le niveau du joueur débloquait
// les meubles et plafonnait leur niveau ; chez nous, c'est la grille du manoir qui joue ce rôle.
// La grille est une liste de lignes { niveau, conditions: { idBatiment: niveauMinimum }, quartiers: { idQuartier: niveauMinimum },
// debloque: [idBatiment] } (quartiers : manoir 9 et 10, « tous les quartiers au niveau N »),
// rangée dans data/ville/equilibrage.json (clé manoir.grille). Elle se remplit en phase 1.

import { gesteCommun, lireDonnees, numeroDuJour, partieDe, texte } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { declarerTypeDePoste } from '../socle/rendu/rendu.js';
import { PANNEAU_DE_L_EQUIPE, afficherMessage, ouvrirPanneau } from '../socle/interface/interface.js';
import { imageDe } from '../socle/effets/effets.js';
import { niveauDe } from './batiments.js';
import { domaine } from './domaines.js';

// Les bâtiments débloqués par le manoir jusqu'à ce niveau.
export function batimentsDebloques(grille, niveauDuManoir) {
  return grille.filter((ligne) => ligne.niveau <= niveauDuManoir).flatMap((ligne) => ligne.debloque);
}

// Ce qui manque pour monter le manoir à ce niveau : une liste de { id, niveauRequis, niveauActuel } (avec quartier: id
// pour une condition de quartier). Liste vide : le manoir peut monter. null : ce niveau n'existe pas dans la grille.
// niveaux donne le niveau actuel de chaque bâtiment : { ferme: 2, magasin: 1 } ; quartiers, celui de chaque quartier.
export function conditionsManquantes(grille, niveauVise, niveaux, quartiers = {}) {
  const ligne = grille.find((candidate) => candidate.niveau === niveauVise);
  if (!ligne) return null;
  return toutesLesConditions(ligne, niveaux, quartiers).filter((condition) => condition.niveauActuel < condition.niveauRequis);
}

// Toutes les conditions d'une ligne, remplies ou non : bâtiments puis quartiers.
export function toutesLesConditions(ligne, niveaux, quartiers = {}) {
  const batiments = Object.entries(ligne.conditions || {}).map(([id, niveauRequis]) => ({ id, niveauRequis, niveauActuel: niveaux[id] || 0 }));
  const desQuartiers = Object.entries(ligne.quartiers || {}).map(([quartier, niveauRequis]) => ({ id: `quartier.${quartier}`, quartier, niveauRequis, niveauActuel: quartiers[quartier] || 0 }));
  return [...batiments, ...desQuartiers];
}

// Le niveau d'un quartier : la moyenne, arrondie vers le bas, des niveaux de ses bâtiments déjà débloqués.
// fiches : [{ id, quartier }] ; debloques : les ids que le manoir a débloqués (ou que la grille ne cite pas).
export function niveauDuQuartier(quartier, fiches, niveaux, estDebloque) {
  const ids = fiches.filter((fiche) => fiche.quartier === quartier && estDebloque(fiche.id)).map((fiche) => fiche.id);
  if (!ids.length) return 0;
  return Math.floor(ids.reduce((total, id) => total + (niveaux[id] || 0), 0) / ids.length);
}

// Le titre du joueur (V3-PA4) : celui de la plus haute ligne de la grille qui en donne un (champ titre), jusqu'à ce
// niveau du manoir ; null avant.
export function titreAuNiveau(grille, niveauDuManoir) {
  const lignes = grille.filter((ligne) => ligne.titre && ligne.niveau <= niveauDuManoir);
  return lignes.length ? lignes[lignes.length - 1].titre : null;
}

// ----- La pièce du manoir (V3-PA6, P11) : quatre choses à toucher, posées par les données (interieurs.manoir) -----
// Un toucher sur un poste y mène le personnage, et son geste se fait à l'arrivée (auto). Le mur des portraits ouvre l'équipe, la vitrine ouvre les trophées, le tableau ouvre les gérants (taverne.js), et le
// bureau donne un revenu du jour, à ramasser une fois par jour réel (numeroDuJour du noyau), qui suit le niveau du manoir.
// État : etat.ville.gestes.bureauJour (le dernier jour réel ramassé). Le mobilier suit le niveau (paliers, données).


const ZONE = 'ville';
const MANOIR = 'manoir';
const PANNEAU_DES_TROPHEES = 'trophees';
const REPLI = 'assets/ville/poste-tableau-gerants.svg';

function piece() {
  return lireDonnees(ZONE).interieurs[MANOIR];
}

function gestes() {
  return partieDe(ZONE).gestes;
}

function imageDuRegistre(cle) {
  return imageDe(piece().images[cle], REPLI);
}

// Le portrait du premier héros recruté, sinon celui du régent (registre).
function imageDesPortraits() {
  const guerre = domaine('guerre');
  const premier = guerre?.listeDesHeros?.()[0];
  return (premier && guerre.membre?.(premier.uid)?.portrait) || imageDuRegistre('portraits');
}

// L'or du bureau aujourd'hui : il suit le niveau du manoir.
export function revenuDuBureau() {
  const { orDeBase, orParNiveau } = piece().bureau;
  return orDeBase + orParNiveau * niveauDe(MANOIR);
}

export function bureauPret() {
  return niveauDe(MANOIR) > 0 && gestes().bureauJour !== numeroDuJour();
}

// Ramasser le revenu du jour : une seule fois par jour réel (geste commun : joué chez le meneur).
const ramasserLeBureau = gesteCommun('ville.bureauDuManoir', () => {
  if (!bureauPret()) return false;
  gestes().bureauJour = numeroDuJour();
  const entre = encaisser({ or: revenuDuBureau() });
  afficherMessage(ZONE, 'manoir.bureau.ramasse', { n: entre.or ?? 0 });
  return true;
}, { unique: true, raison: () => texte(ZONE, 'poste.bureau.demain') });

function actionDuBureau() {
  if (!bureauPret()) return { texte: texte(ZONE, 'poste.bureau.demain'), possible: false };
  return { texte: texte(ZONE, 'poste.bureau.ramasser', { n: revenuDuBureau() }), possible: true, auto: true, agir: () => ramasserLeBureau() };
}

// À appeler une fois, au démarrage, quand le rendu est chargé (comme la taverne).
export function brancherLaPieceDuManoir() {
  declarerTypeDePoste('mur_portraits', {
    get images() { return [imageDesPortraits()]; },
    image: imageDesPortraits,
    action: () => ({ texte: texte(ZONE, 'poste.portraits.voir'), possible: true, auto: true, agir: () => ouvrirPanneau(PANNEAU_DE_L_EQUIPE) }),
  });
  declarerTypeDePoste('vitrine_trophees', {
    images: [imageDuRegistre('vitrine')],
    image: () => imageDuRegistre('vitrine'),
    action: () => ({ texte: texte(ZONE, 'poste.vitrine.voir'), possible: true, auto: true, agir: () => ouvrirPanneau(PANNEAU_DES_TROPHEES) }),
  });
  declarerTypeDePoste('bureau_manoir', {
    images: [imageDuRegistre('bureau'), imageDuRegistre('bureauVide')],
    image: () => imageDuRegistre(bureauPret() ? 'bureau' : 'bureauVide'),
    action: actionDuBureau,
  });
}
