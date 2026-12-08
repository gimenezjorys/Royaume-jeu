// Les notifications sur le téléphone, jeu fermé, côté joueur (phase 7, mission Paulin 4) :
// - la question, posée une fois par téléphone par le mentor, au bon moment (V3-PA7) : après une première expédition
//   (une étape de la carte franchie ou une route tenue), ou au lancement d'une partie qui en a déjà fait, quand rien
//   n'est ouvert et que le serveur répond ;
// - le réglage pour les couper ou les remettre (écran du manoir et Paramètres : boutonDesNotifications) ;
// - les moments à venir, que le noyau envoie au serveur en quittant le jeu (declarerLesMoments) : fin d'un chantier
//   (« Ta ferme a fini son amélioration. »), retour des éclaireurs (le coffre d'exploration plein), quêtes du jour
//   neuves (minuit en temps universel), le colporteur de passage, entrepôt plein (d'après les gains hors ligne de
//   l'économie), prochaine attaque (son annonce, avant la nuit). Que des envies de revenir : jamais une perte.
// Le temps d'un chantier ou d'une expédition est compté en secondes de jeu, qui valent des secondes réelles au rythme
// normal. Réglages : data/socle/interface clé notifications ; limites et heures calmes : data/socle/noyau.

import {
  activerLesRappels, choixDesRappels, couperLesRappels, declarerLesMoments, ecouter, estNuit, lireDonnees, partieDe,
  rappelsActifs, rappelsDisponibles, rappelsPossibles, secondesAvantChangement, tempsAvantJourSuivant, texte,
} from '../noyau/noyau.js';
import { gainsHorsLigne, placeLibre, plafond, productionTotaleParMinute } from '../economie/economie.js';
import { attaqueAnnoncee, attaquesPermises, etapesFranchies, preavisSecondes, secondesDuCoffre } from '../../guerre/guerre.js';
import { mentor, tutorielEnCours } from '../progression/progression.js';
import { afficherDialogue, dialogueOuvert, fermerDialogue } from './dialogue.js';
import { creer } from './elements.js';
import { afficherMessage } from './messages.js';
import { panneauOuvert } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const DOMAINES = ['tycoon', 'ville', 'guerre'];
const SECONDES_PAR_HEURE = 3600;
const MS_PAR_SECONDE = 1000;
const PRECISION_SECONDES = 30; // précision de la recherche du moment où l'entrepôt sera plein

let questionPrevue = false;

function reglages() {
  return lireDonnees(ZONE).notifications;
}

function reglesDuNoyau() {
  return lireDonnees('socle/noyau').notifications;
}

// ----- Les moments à venir -----

function enMinuscule(nom) {
  return nom.charAt(0).toLowerCase() + nom.slice(1);
}

// « Ta ferme… », « Ton magasin… », « Tes remparts… » (data : feminins et pluriels).
function texteDuChantier(zone, id) {
  const { feminins, pluriels } = reglages();
  const forme = pluriels.includes(id) ? 'pluriel' : feminins.includes(id) ? 'feminin' : 'masculin';
  return texte(ZONE, `notification.chantier.${forme}`, { nom: enMinuscule(texte(zone, `batiment.${id}.nom`)) });
}

// Chaque chantier en cours, dans les trois domaines (état { niveau, chantier: { reste } } de leurs bâtiments).
function chantiers() {
  const moments = [];
  for (const zone of DOMAINES) {
    for (const [id, batiment] of Object.entries(partieDe(zone)?.batiments ?? {})) {
      if (batiment?.chantier?.reste > 0) moments.push({ type: 'chantier', dans: batiment.chantier.reste, texte: texteDuChantier(zone, id) });
    }
  }
  return moments;
}

// Dans combien de secondes d'absence une ressource de l'entrepôt atteint son plafond, d'après les gains hors ligne
// (la même règle que l'écran « Pendant ton absence ») ; null si ce n'est pas avant l'horizon.
function secondesAvantLEntrepotPlein(horizon) {
  const rythmes = productionTotaleParMinute();
  const ressources = Object.keys(rythmes).filter((id) => rythmes[id] > 0 && Number.isFinite(plafond(id)) && placeLibre(id) > 0);
  const plein = (secondes) => {
    const gains = gainsHorsLigne(secondes, rythmes);
    return ressources.some((id) => (gains[id] ?? 0) >= placeLibre(id));
  };
  if (!ressources.length || !plein(horizon)) return null;
  let avant = 0;
  let apres = horizon;
  while (apres - avant > PRECISION_SECONDES) {
    const milieu = (avant + apres) / 2;
    if (plein(milieu)) apres = milieu;
    else avant = milieu;
  }
  return apres;
}

function entrepotPlein(horizon) {
  const dans = secondesAvantLEntrepotPlein(horizon);
  return dans === null ? [] : [{ type: 'entrepot', dans, texte: texte(ZONE, 'notification.entrepot') }];
}

// La prochaine attaque : son annonce, un préavis avant la nuit. Celle de ce soir, déjà annoncée, le joueur l'a vue.
function prochaineAttaque() {
  if (!attaquesPermises()) return [];
  const { jourSecondes, nuitSecondes } = lireDonnees('socle/noyau').cycle;
  const avantLaNuit = estNuit() ? secondesAvantChangement() + jourSecondes : secondesAvantChangement();
  let dans = avantLaNuit - preavisSecondes();
  if (!estNuit() && (dans <= 0 || attaqueAnnoncee())) dans += jourSecondes + nuitSecondes;
  return [{ type: 'attaque', dans: Math.max(0, dans), texte: texte(ZONE, 'notification.attaque') }];
}

// Le retour des éclaireurs : le coffre d'exploration atteint son plafond (data/guerre, clé coffre), s'il se remplit.
function retourDesEclaireurs() {
  if (etapesFranchies() <= 0) return [];
  const plafond = lireDonnees('guerre').coffre.plafondHeures * SECONDES_PAR_HEURE;
  const dans = plafond - secondesDuCoffre();
  return dans > 0 ? [{ type: 'expedition', dans, texte: texte(ZONE, 'notification.expedition') }] : [];
}

// Les quêtes du jour neuves : minuit en temps universel (quotidien.js). Les heures calmes du serveur les gardent au matin.
function quetesDuJour() {
  const dans = tempsAvantJourSuivant() / MS_PAR_SECONDE;
  return [{ type: 'quetes', dans, texte: texte(ZONE, 'notification.quetes') }];
}

// Le colporteur s'arrête chaque matin du jeu, une fois la partie rouverte : on le dit un peu après le départ du joueur.
function colporteurDePassage() {
  if (tutorielEnCours()) return [];
  return [{ type: 'colporteur', dans: reglesDuNoyau().colporteurHeures * SECONDES_PAR_HEURE, texte: texte(ZONE, 'notification.colporteur') }];
}

// Tous les moments à venir, du plus proche au plus lointain, dans l'horizon et la limite des données du noyau :
// [{ type, dans (secondes), texte }]. C'est ce que le téléphone envoie au serveur en quittant le jeu.
export function momentsAVenir() {
  const { types, momentsMax, horizonHeures } = reglesDuNoyau();
  const horizon = horizonHeures * SECONDES_PAR_HEURE;
  const moments = [...chantiers(), ...retourDesEclaireurs(), ...quetesDuJour(), ...colporteurDePassage(), ...entrepotPlein(horizon), ...prochaineAttaque()];
  return moments.filter((moment) => types.includes(moment.type) && moment.dans <= horizon)
    .sort((a, b) => a.dans - b.dans)
    .slice(0, momentsMax)
    .map((moment) => ({ ...moment, dans: Math.round(moment.dans) }));
}

// ----- La question du mentor -----

function occupe() {
  return document.hidden || panneauOuvert() || dialogueOuvert() || tutorielEnCours();
}

// Depuis un tap : le navigateur demande alors l'autorisation au joueur.
async function activer() {
  const { ok, raison } = await activerLesRappels();
  if (ok) afficherMessage(ZONE, 'notifications.activees');
  else afficherMessage(ZONE, raison === 'refuse' ? 'notifications.refusees' : 'notifications.panne');
}

function accepter() {
  fermerDialogue();
  return activer();
}

function refuser() {
  fermerDialogue();
  couperLesRappels();
  afficherMessage(ZONE, 'notifications.plus_tard');
}

function poserLaQuestion() {
  afficherDialogue({
    ...mentor(),
    texte: texte(ZONE, 'notifications.question', { n: reglesDuNoyau().parJour }),
    boutons: [
      { texte: texte(ZONE, 'notifications.oui'), action: accepter },
      { texte: texte(ZONE, 'notifications.non'), action: refuser, secondaire: true },
    ],
  });
}

// Le mentor attend que rien ne soit ouvert ; sans serveur qui répond, il ne demande rien (au prochain lancement).
async function essayerDeDemander() {
  if (choixDesRappels() !== null) {
    questionPrevue = false;
    return;
  }
  if (occupe()) {
    setTimeout(essayerDeDemander, reglages().questionSecondes * MS_PAR_SECONDE);
    return;
  }
  const disponibles = await rappelsDisponibles();
  questionPrevue = false;
  if (disponibles && choixDesRappels() === null && !occupe()) poserLaQuestion();
}

// Seulement après une première expédition : le joueur sait alors ce qu'on lui rappellera.
function prevoirLaQuestion() {
  if (etapesFranchies() <= 0) return;
  if (questionPrevue || choixDesRappels() !== null || tutorielEnCours() || !rappelsPossibles()) return;
  questionPrevue = true;
  setTimeout(essayerDeDemander, reglages().questionSecondes * MS_PAR_SECONDE);
}

// ----- Le réglage (écran du manoir) -----

function texteDuReglage() {
  return texte(ZONE, rappelsActifs() ? 'notifications.reglage.oui' : 'notifications.reglage.non');
}

async function basculer(bouton) {
  if (rappelsActifs()) {
    await couperLesRappels();
    afficherMessage(ZONE, 'notifications.coupees');
  } else if (!rappelsPossibles()) {
    afficherMessage(ZONE, 'notifications.impossibles');
  } else if (Notification.permission === 'denied') {
    afficherMessage(ZONE, 'notifications.refusees');
  } else {
    await activer();
  }
  bouton.textContent = texteDuReglage();
}

// Le bouton « Notifications : oui / non » de l'écran du manoir.
export function boutonDesNotifications(signal) {
  const bouton = creer('button.bouton.manoir-village.manoir-notifications', { type: 'button', texte: texteDuReglage() });
  surTap(bouton, () => basculer(bouton), signal);
  return bouton;
}

// Le réglage de la fenêtre Paramètres : rien là où les notifications ne peuvent pas exister (portail, navigateur ancien).
export function reglageDesNotifications(signal) {
  if (!rappelsPossibles()) return [];
  const bouton = boutonDesNotifications(signal);
  bouton.className = 'bouton secondaire parametres-notifications';
  return [bouton];
}

// À appeler une fois, au démarrage.
export function brancherLesNotifications() {
  declarerLesMoments(momentsAVenir);
  for (const nom of ['etape_franchie', 'route_montee', 'partie_chargee']) ecouter(nom, prevoirLaQuestion);
}
