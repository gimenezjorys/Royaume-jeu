// Fenêtre « Pendant ton absence » (phase 7, mission Paulin 3) : au retour, une seule fenêtre raconte tout ce qui s'est
// passé, partie par partie, avec en bas « Tout récupérer » et l'action la plus utile, qui conduit au bon endroit.
// Chaque zone déclare ce qu'elle a à raconter : declarerSectionDAbsence(nom, fonction). Plusieurs zones peuvent écrire
// dans la même partie (les chantiers des trois domaines, ce qui attend). Au retour (joueur_revenu), chaque zone rattrape
// d'abord le temps passé, dans l'ordre du calcul des données (chantiers, expéditions, gérants), puis les nuits sont
// résolues et les gains comptés ; ensuite seulement la fenêtre s'ouvre, ses parties dans l'ordre d'affichage des données.
// Une partie vide n'apparaît pas, chacune se replie. Rien ne s'ouvre pour une absence courte ou quand rien n'est à dire.
// Les gains n'entrent dans le stock que quand le joueur touche « Tout récupérer » (ou ferme la fenêtre), qui émet
// gains_recuperes. Après une longue absence, le mentor accueille le joueur en tête (declarerAccueilDAbsence).
// Réglages : data/socle/interface, clé absence ; titres des parties : textes absence.section.<nom>.
// Ce fichier n'importe que le noyau et l'interface : les zones peuvent y déclarer leur partie en se chargeant.

import {
  absenceARattraper, absenceEnAttente, absenceVue, decouperDuree, ecouter, emettre, lireDonnees, marquerLAbsenceRattrapee,
  mettreEnPause, reprendre, sauvegarder, texte,
} from '../noyau/noyau.js';
import { creer } from './elements.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const NOM = 'absence';
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const MILLISECONDES_PAR_SECONDE = 1000;
const SECONDES_PAR_MINUTE = 60;

function reglages() {
  return lireDonnees(ZONE).absence;
}

// ----- Le registre -----

const sections = []; // { nom, fonction }, dans l'ordre où les zones les déclarent

// Une zone déclare une partie de la fenêtre. Au retour, fonction({ secondes, aRattraper }) reçoit toute l'absence dont
// les gains attendent (secondes) et la part que les zones n'ont pas encore rattrapée (aRattraper : le temps à faire
// avancer, une seule fois) ; elle renvoie null s'il n'y a rien à dire, sinon { lignes, actions, recuperer } :
// lignes : des textes, ou { texte, icone, bouton } (icone : chemin d'une image depuis la racine du dépôt ; bouton :
// { texte, faire() }, un petit bouton dans la ligne, qui récupère tout puis agit, comme la Revanche d'une attaque), ou
// { lot: [{ icone, texte }] } : des pastilles côte à côte, une par ressource (les gains, V3-R1) ;
// actions : ce qu'elle propose de faire, [{ id, texte, cible }] (cible de montrer() : { batiment }, { quartier }
// ou { fenetre, onglet }) ; la fenêtre garde la plus utile, d'après les priorités des données ;
// recuperer : ce que fait « Tout récupérer » pour cette partie (les gains entrent dans le stock).
export function declarerSectionDAbsence(nom, fonction) {
  sections.push({ nom, fonction });
}

// Le rang d'un nom dans une liste des données ; un nom absent de la liste passe après tous les autres.
function rangDans(liste, nom) {
  const rang = liste.indexOf(nom);
  return rang === -1 ? liste.length : rang;
}

function lireLaPartie({ nom, fonction }, absence) {
  try {
    const { lignes = [], actions = [], recuperer = null } = fonction(absence) ?? {};
    return { nom, lignes, actions, recuperer };
  } catch (erreur) {
    console.error(`partie « ${nom} » de l'absence en erreur`, erreur);
    return { nom, lignes: [], actions: [], recuperer: null };
  }
}

// Chaque zone rattrape l'absence et dit ce qu'elle a à raconter, dans l'ordre du calcul des données
// (à rang égal, dans l'ordre des déclarations).
function calculer(absence) {
  const ordre = reglages().calcul;
  const triees = [...sections].sort((a, b) => rangDans(ordre, a.nom) - rangDans(ordre, b.nom));
  return triees.map((section) => lireLaPartie(section, absence));
}

function enLigne(ligne) {
  if (typeof ligne === 'string') return { texte: ligne, icone: null, bouton: null };
  if (ligne.lot) return { texte: ligne.lot.map((piece) => piece.texte).join(' '), lot: ligne.lot };
  return { texte: ligne.texte, icone: ligne.icone ?? null, bouton: ligne.bouton ?? null };
}

// Les parties qui ont quelque chose à dire, dans l'ordre d'affichage des données : [{ id, titre, ouverte, lignes }].
function partiesAMontrer(contributions) {
  const affichage = reglages().sections;
  const ids = affichage.map((partie) => partie.id);
  const noms = [...new Set(contributions.map((c) => c.nom))].sort((a, b) => rangDans(ids, a) - rangDans(ids, b));
  return noms.map((id) => ({
    id,
    titre: texte(ZONE, `absence.section.${id}`),
    ouverte: affichage.find((partie) => partie.id === id)?.ouverte ?? true,
    lignes: contributions.filter((c) => c.nom === id).flatMap((c) => c.lignes).map(enLigne),
  })).filter((partie) => partie.lignes.length > 0);
}

// L'action la plus utile : la première dans les priorités des données ; à rang égal, la première proposée.
function actionProposee(contributions) {
  const priorites = reglages().priorites;
  const actions = contributions.flatMap((c) => c.actions).filter((action) => action?.cible);
  return actions.sort((a, b) => rangDans(priorites, a.id) - rangDans(priorites, b.id))[0] ?? null;
}

// ----- Le résumé -----

let dernierResume = null;

// Ce que la dernière fenêtre « Pendant ton absence » a raconté, pour que le mentor puisse le dire :
// { secondesAbsent, parties: [{ id, titre, lignes: [texte] }], action: { id, texte, cible } ou null }, ou null.
export function resumeDeLAbsence() {
  if (!dernierResume) return null;
  const parties = dernierResume.parties.map(({ id, titre, lignes }) => ({ id, titre, lignes: lignes.map((ligne) => ligne.texte) }));
  return { secondesAbsent: dernierResume.secondesAbsent, parties, action: dernierResume.action };
}

// ----- Récupérer -----

function recupererLaPartie({ nom, recuperer: prendre }) {
  try {
    prendre?.();
  } catch (erreur) {
    console.error(`partie « ${nom} » de l'absence : récupérer en erreur`, erreur);
  }
}

// Les gains entrent, l'absence est soldée, la partie est écrite tout de suite ; gains_recuperes le dit aux zones.
function recuperer(contributions, secondesAbsent) {
  for (const contribution of contributions) recupererLaPartie(contribution);
  fenetre = null;
  fermerPanneau(NOM);
  reprendre(NOM);
  absenceVue();
  emettre('gains_recuperes', { secondesAbsent });
  sauvegarder();
}

// « Tout récupérer », ou la fenêtre fermée par le joueur (toucher à côté, croix, Retour) : une seule fois.
function recupererLaFenetre(donnees) {
  if (donnees.recuperee) return;
  donnees.recuperee = true;
  recuperer(donnees.contributions, donnees.resume.secondesAbsent);
}

// montrer() est celui de la progression, qui importe l'interface : il est lu au moment du tap (le module est déjà
// chargé), pour que ce fichier reste sans import croisé au démarrage.
function conduire(cible) {
  import('../progression/progression.js').then(({ montrer }) => montrer(cible));
}

// ----- La fenêtre -----

// « Absence : 5 h », « Absence : 1 j 3 h », « Absence : 2 h 12 min » : neutre, sans les zéros (V3-R1, A27).
function texteDeLaDuree(secondesAbsent) {
  const { jours, heures, minutes } = decouperDuree(secondesAbsent * MILLISECONDES_PAR_SECONDE);
  const morceaux = [['j', jours], ['h', heures], ['min', jours > 0 ? 0 : minutes]].filter(([, n]) => n > 0);
  const duree = morceaux.map(([unite, n]) => texte(ZONE, `absence.duree.${unite}`, { n })).join(' ') || texte(ZONE, 'absence.duree.min', { n: 0 });
  return texte(ZONE, 'absence.duree', { duree });
}

// L'accueil du mentor après une longue absence (phase 7, mission Jorys 6) : socle/progression donne la fonction qui
// dit, selon la durée, qui parle et ce qu'il dit ({ portrait, nom, texte }), ou null pour ne rien ajouter.
let accueilDuMentor = () => null;

export function declarerAccueilDAbsence(fonction) {
  accueilDuMentor = fonction;
}

function blocDeLAccueil(secondesAbsent) {
  const accueil = accueilDuMentor(secondesAbsent);
  if (!accueil) return null;
  return creer('div.absence-accueil', {}, [
    creer('img.absence-portrait', { src: new URL(accueil.portrait, RACINE_DU_DEPOT).href, alt: accueil.nom }),
    creer('p.absence-mot', { texte: accueil.texte }),
  ]);
}

function boutonDeLaLigne({ texte: libelle, faire }, donnees, signal) {
  const element = creer('button.bouton.secondaire.absence-bouton', { type: 'button', texte: libelle });
  surTap(element, () => {
    recupererLaFenetre(donnees);
    faire?.();
  }, signal);
  return element;
}

function pastille({ icone, texte: nombre }) {
  return creer('span.absence-piece', {}, [creer('img.absence-icone', { src: new URL(icone, RACINE_DU_DEPOT).href, alt: '' }), creer('span', { texte: nombre })]);
}

function ligneDeLaPartie({ texte: phrase, icone, bouton, lot }, donnees, signal) {
  if (lot) return creer('li.absence-ligne.absence-lot', {}, lot.map(pastille));
  const image = icone ? creer('img.absence-icone', { src: new URL(icone, RACINE_DU_DEPOT).href, alt: '' }) : null;
  const action = bouton ? boutonDeLaLigne(bouton, donnees, signal) : null;
  return creer('li.absence-ligne', {}, [image, creer('span', { texte: phrase }), action]);
}

// Une partie repliable : son titre se touche pour la replier ou la déplier.
function blocDeLaPartie(partie, donnees, signal) {
  return creer('details.absence-partie', { open: partie.ouverte, 'data-partie': partie.id }, [
    creer('summary.absence-partie-titre', { texte: partie.titre }),
    creer('ul.absence-lignes', {}, partie.lignes.map((ligne) => ligneDeLaPartie(ligne, donnees, signal))),
  ]);
}

// En bas : le gros bouton « Tout récupérer », puis l'action proposée (elle récupère tout, puis conduit au bon endroit).
function piedDeLaFenetre(donnees, signal) {
  const { action } = donnees.resume;
  const tout = creer('button.bouton.absence-tout', { type: 'button', texte: texte(ZONE, 'absence.recuperer'), 'data-reponse': true });
  surTap(tout, () => recupererLaFenetre(donnees), signal);
  if (!action) return creer('div.absence-pied', {}, [tout]);
  const aller = creer('button.bouton.secondaire.absence-action', { type: 'button', texte: action.texte, 'data-action': action.id });
  surTap(aller, () => {
    recupererLaFenetre(donnees);
    conduire(action.cible);
  }, signal);
  return creer('div.absence-pied', {}, [tout, aller]);
}

// La fenêtre tient sans défiler (V3-R1) : tant qu'elle déborde, la dernière partie encore dépliée se replie (les gains
// restent ouverts) ; son titre reste, on la déplie d'un toucher.
function ancetreQuiDefile(element) {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}

function replierCeQuiDeborde(carte) {
  const defilant = ancetreQuiDefile(carte);
  if (!defilant) return;
  const deborde = () => defilant.scrollHeight > defilant.clientHeight + 1;
  for (const partie of [...carte.querySelectorAll('.absence-partie[open]')].reverse()) {
    if (!deborde()) return;
    if (partie.dataset.partie !== 'gains') partie.open = false;
  }
}

// Une fenêtre qui attend une réponse : la fermer (toucher à côté, croix, Retour) récupère aussi tout.
// Le titre est celui de la fenêtre ; l'accueil du mentor vient en tête de son contenu.
function monter(donnees, signal) {
  const { secondesAbsent, parties } = donnees.resume;
  // La durée n'est dite qu'une fois : par le mentor quand il accueille, sinon sous le titre.
  const accueil = blocDeLAccueil(secondesAbsent);
  const carte = creer('div.absence-carte.absence-retour', {}, [
    accueil,
    creer('h2.absence-titre', { texte: texte(ZONE, 'absence.titre') }),
    secondesAbsent > 0 && !accueil ? creer('p.absence-duree', { texte: texteDeLaDuree(secondesAbsent) }) : null,
    ...parties.map((partie) => blocDeLaPartie(partie, donnees, signal)),
    piedDeLaFenetre(donnees, signal),
  ]);
  requestAnimationFrame(() => replierCeQuiDeborde(carte));
  return carte;
}

// ----- Le retour -----

let fenetre = null; // les données de la fenêtre ouverte

// Toutes les zones rattrapent l'absence, puis une seule fenêtre raconte tout. Le joueur parti et revenu pendant que la
// fenêtre était ouverte : elle est refaite avec toute l'absence (les gains n'étaient pas encore entrés).
function surLeRetour() {
  const absence = { secondes: absenceEnAttente(), aRattraper: absenceARattraper() };
  const contributions = calculer(absence);
  marquerLAbsenceRattrapee();
  const parties = partiesAMontrer(contributions);
  if (fenetre) {
    fenetre.recuperee = true;
    fenetre = null;
    fermerPanneau(NOM);
  }
  if (!parties.length || absence.secondes < reglages().minutesMin * SECONDES_PAR_MINUTE) {
    dernierResume = null;
    return recuperer(contributions, absence.secondes);
  }
  dernierResume = { secondesAbsent: absence.secondes, parties, action: actionProposee(contributions) };
  fenetre = { contributions, resume: dernierResume, recuperee: false };
  mettreEnPause(NOM);
  ouvrirPanneau(NOM, fenetre);
}

// Une partie qui arrive après l'ouverture (lue sur le serveur, comme les attaques subies) : { lignes, recuperer }, comme
// une partie déclarée. Elle s'ajoute à la fenêtre ouverte, qui est remontée ; sans fenêtre ouverte, une fenêtre
// s'ouvre pour elle seule (sans durée d'absence).
export function ajouterALAbsence(nom, partie) {
  const contribution = { nom, lignes: partie.lignes ?? [], actions: [], recuperer: partie.recuperer ?? null };
  if (!partiesAMontrer([contribution]).length) return;
  if (fenetre) fermerPanneau(NOM);
  else mettreEnPause(NOM);
  const contributions = [...(fenetre?.contributions ?? []), contribution];
  const secondesAbsent = fenetre?.resume.secondesAbsent ?? 0;
  dernierResume = { secondesAbsent, parties: partiesAMontrer(contributions), action: actionProposee(contributions) };
  fenetre = { contributions, resume: dernierResume, recuperee: false };
  ouvrirPanneau(NOM, fenetre);
}

// À appeler une fois, au démarrage.
export function brancherLAbsence() {
  declarerPanneau(NOM, monter);
  ecouter('joueur_revenu', surLeRetour);
}
