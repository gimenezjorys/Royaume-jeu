// Le bouton Aide : le mentor reste là (phase 7, mission Jorys 6 ; document §3.9).
// Un tap sur son portrait : il dit la chose la plus utile à faire maintenant (conseils.js), avec « Montre-moi » qui amène
// la caméra et le halo au bon endroit (montrer.js). Un tap dans la boîte, ou « Autre conseil » : le conseil suivant
// (jusqu'à trois). La boîte permet aussi de rejouer le tutoriel.
// Pendant le tutoriel, le portrait rappelle simplement l'étape en cours.
// Phase 8 (mission Jorys 1, P4) : la boîte de l'aide se ferme aussi en touchant à côté (la ville, les barres), pas
// seulement par « Fermer ».
// Après une longue absence (data, clé conseils.longueAbsenceSecondes), le mentor accueille le joueur dans la fenêtre
// « Pendant ton absence » (et y dit l'action qu'elle propose : phase 7, mission Paulin 3), puis redonne l'objectif en
// cours une fois les gains récupérés.

import { ecouter, lireDonnees } from '../noyau/noyau.js';
import { afficherDialogue, declarerAccueilDAbsence, fermerDialogue, resumeDeLAbsence } from '../interface/interface.js';
import { objectifEnCours } from './carnets.js';
import { brancherLesConseils, conseilsDuMoment, dureeEnClair } from './conseils.js';
import { replique } from './donneesDuTutoriel.js';
import { montrer } from './montrer.js';
import { mentor, rappelerLEtape, rejouerLeTutoriel, tutorielEnCours } from './tutoriel.js';

const ZONE = 'socle/progression';

// Les conseils affichés et celui qu'on lit : un nouveau tap sur le portrait passe au suivant.
let lecture = null;
let boiteDeLAide = null; // l'élément de la boîte ouverte par l'aide, et l'écoute du toucher à côté
let ecouteDuDehors = null;

function oublierLaBoite() {
  ecouteDuDehors?.abort();
  ecouteDuDehors = null;
  boiteDeLAide = null;
}

function fermerLAide() {
  lecture = null;
  // Une autre boîte a pu remplacer celle de l'aide : on ne la ferme pas.
  if (!boiteDeLAide || boiteDeLAide.isConnected) fermerDialogue();
  oublierLaBoite();
}

// Un toucher hors de la boîte (et hors du portrait, qui passe au conseil suivant) la ferme. Le toucher qui vient de
// l'ouvrir est déjà passé : l'écoute commence à l'image suivante.
function fermerEnTouchantACote(element) {
  oublierLaBoite();
  boiteDeLAide = element;
  ecouteDuDehors = new AbortController();
  const { signal } = ecouteDuDehors;
  const surLeToucher = (evenement) => {
    if (!element.isConnected) return oublierLaBoite();
    if (!evenement.target.closest?.('.dialogue, .aide-bouton')) fermerLAide();
  };
  requestAnimationFrame(() => { if (!signal.aborted) document.addEventListener('pointerdown', surLeToucher, { capture: true, signal }); });
}

function afficherLAide(options) {
  fermerEnTouchantACote(afficherDialogue({ ...mentor(), ...options }));
}

function boutonsDuConseil(conseil, suivant) {
  const boutons = [];
  if (conseil.montrer) boutons.push({ texte: replique('aide.montrer'), action: () => { fermerLAide(); montrer(conseil.montrer); } });
  if (suivant) boutons.push({ texte: replique('aide.suivant'), action: suivant, secondaire: Boolean(conseil.montrer) });
  boutons.push({ texte: replique('aide.rejouer'), action: () => { lecture = null; oublierLaBoite(); rejouerLeTutoriel(); }, secondaire: true });
  boutons.push({ texte: replique('aide.fermer'), action: fermerLAide, secondaire: true });
  return boutons;
}

function lireLeConseil(conseils, rang) {
  lecture = { conseils, rang };
  const suivant = rang + 1 < conseils.length ? () => lireLeConseil(conseils, rang + 1) : null;
  afficherLAide({ texte: conseils[rang].texte, boutons: boutonsDuConseil(conseils[rang], suivant), auTap: suivant });
}

// Le portrait du mentor est touché : le conseil le plus utile, ou le suivant si la boîte est déjà ouverte.
export function ouvrirLAide() {
  if (tutorielEnCours()) return rappelerLEtape();
  if (lecture && lecture.rang + 1 < lecture.conseils.length) return lireLeConseil(lecture.conseils, lecture.rang + 1);
  lireLeConseil(conseilsDuMoment(), 0);
}

// ----- Accueil après une longue absence -----

function longueAbsence(secondesAbsent) {
  return !tutorielEnCours() && secondesAbsent >= lireDonnees(ZONE).conseils.longueAbsenceSecondes;
}

// La phrase d'accueil, montrée en tête de la fenêtre « Pendant ton absence » ; null pour une absence courte.
// Quand la fenêtre propose une action (resumeDeLAbsence), le mentor la dit aussi.
function accueil(secondesAbsent) {
  if (!longueAbsence(secondesAbsent)) return null;
  const duree = dureeEnClair(secondesAbsent);
  const action = resumeDeLAbsence()?.action;
  return { ...mentor(), texte: action ? replique('aide.accueil.action', { duree, action: action.texte }) : replique('aide.accueil', { duree }) };
}

// Les gains sont récupérés (ou il n'y avait rien à récupérer) : le mentor redonne l'objectif en cours.
function redonnerLObjectif({ secondesAbsent }) {
  if (!longueAbsence(secondesAbsent)) return;
  const objectif = objectifEnCours();
  const phrase = objectif ? replique('aide.accueil.objectif', { objectif: objectif.texte.charAt(0).toLowerCase() + objectif.texte.slice(1) }) : replique('aide.accueil.sans_objectif');
  const boutons = [{ texte: replique('aide.fermer'), action: fermerLAide, secondaire: Boolean(objectif?.montrer) }];
  if (objectif?.montrer) boutons.unshift({ texte: replique('aide.montrer'), action: () => { fermerLAide(); montrer(objectif.montrer); } });
  lecture = null;
  afficherLAide({ texte: phrase, boutons });
}

export function brancherLAide() {
  brancherLesConseils();
  declarerAccueilDAbsence(accueil);
  ecouter('gains_recuperes', redonnerLObjectif);
  ecouter('partie_chargee', () => { lecture = null; });
  ecouter('tutoriel_commence', () => { lecture = null; });
}
