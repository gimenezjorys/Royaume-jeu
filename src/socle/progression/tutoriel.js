// Le tutoriel et son mentor (phase 7, mission Jorys 1 ; document §3.9).
// Une partie neuve commence par une courte scène d'arrivée (écran noir, phrases du grand-père, remparts en flammes), puis
// le mentor guide le joueur, une étape à la fois : il dit quoi faire dans sa boîte de dialogue, la caméra glisse vers
// l'endroit, un halo et une flèche montrent ce qu'il faut toucher, le reste s'assombrit un peu. L'étape se termine
// d'elle-même quand le joueur l'a faite ; rien n'est bloqué : il peut toujours faire autre chose.
// Les étapes sont des données (data/socle/progression/tutoriel.json), les phrases aussi (dialogues.fr.json).
// On peut passer le tutoriel (avec confirmation), il reprend à la même étape après fermeture du jeu, et on peut le
// rejouer depuis le bouton Aide : rejouer ne redonne rien, et « Suite » passe alors chaque étape.
// Une partie d'avant le tutoriel l'a « fini » : le mentor le propose une seule fois, sans l'imposer (D18).
// Pendant les étapes guidées, aucune attaque de nuit : la première est celle que le mentor accompagne.
// État : etat.socle.progression.tutoriel = { etape (id, ou null), arrivee (scène vue), fini, passe, propose (déjà proposé
// à une ancienne partie), rejoue, donnes (étapes dont le don est fait), faits (étapes faites en avance) }.
// Événements émis : tutoriel_commence, tutoriel_etape, tutoriel_termine.
// Phase 8 (mission Jorys 1, T4, T5, T18 à T22) : le tutoriel laisse respirer.
// - Le toucher de ce que montre le halo fait avancer : toute étape qui a une cible a un valide (un événement, ou
//   « touche » : un toucher sur un élément de l'interface). Une étape de parole (suite) n'a ni flèche ni halo « touche
//   ici » (option fleche, fausse par défaut pour elle), seulement la boîte et Suite.
// - Mode objectif : à partir de l'étape modeObjectif.aPartirDe (après le manoir 2), la boîte se ferme par « D'accord »
//   (le halo reste), le bandeau de l'objectif revient, pas d'ombre, et les fenêtres du joueur ne sont plus refermées.
// - Une étape peut montrer le bandeau (bandeau : vrai) même quand elle guide (l'étape du carnet).
// - Les bulles des premières rencontres (premieresFois.js) prennent la parole hors des étapes guidées : la boîte et le
//   halo de l'étape se retirent le temps de la bulle (cederLaParole, reprendreLaParole).
// - La forme des étapes a changé (formeDesEtapes) : une partie arrêtée sur une étape qui a changé reprend à la suivante,
//   sans rien redonner (migrerLeTutoriel).
// Phase 8 (mission Jorys 5, le début de l'histoire) : les premières étapes sont des « plans » joués sur la ville.
// - scene : { joueur, aubin, bandes, degage, marcher } ; le personnage, Aubin et les bandes sur la route du manoir
//   (socle/rendu, jouerLePlanDeLHistoire) ; avec marcher, l'étape se termine quand le personnage est arrivé. Les barres
//   sont cachées tant qu'une étape a une scène (masquerLesBarres, raison « histoire »).
// - combat : l'id d'une bande d'apprentissage (guerre) : le combat se lance à l'étape, et se relance après une défaite.
// - nommer : la carte du nom du royaume (nomDuRoyaume.js) ; l'étape se termine quand le nom est rangé.
// - une étape sans dialogue n'ouvre pas la boîte du mentor (la marche).
// - une réaction (quand) peut mettre le combat en pause (pause), se fermer par « D'accord » (daccord) et ne venir qu'une
//   fois par étape (uneFois) ; elle s'efface quand le combat d'apprentissage est relancé.
// - donne.revele peut être une liste ; passer le tutoriel révèle ce que l'histoire cache encore.
// Phase 9 (mission Jorys 9-1, partie commune ; décision F3) : le tutoriel est celui du créateur de la partie, joué sur son
// téléphone quand il la mène (tutorielIci) ; ailleurs, rien ne se montre ni n'avance, et il ne retient pas les nuits.
// Celui qui rejoint a la présentation courte (arrivee.js) ou la partie d'entraînement (modeDeLaPartie 'entrainement') :
// le tutoriel y est normal, et à l'étape communes.tutorielJusqua (data/socle/noyau) le mentor dit qu'il sait l'essentiel
// (entrainement.phrase de tutoriel.json) ; la fenêtre pour entrer dans la partie commune est celle de socle/interface.

import { ecouter, emettre, jeMene, lireDonnees, mettreEnPause, modeDeLaPartie, partieCommune, partieDe, reprendre, surChaqueTic, texte } from '../noyau/noyau.js';
import { ajouterAccelerateur, encaisser } from '../economie/economie.js';
import { entourer, pointDeLaPage } from '../effets/effets.js';
import { actionsOuvertes, afficherDialogue, fermerDialogue, fermerLesActions, fermerPanneau, jouerLArrivee, ouvrirLesActions, panneauOuvert } from '../interface/interface.js';
import {
  allumerLesRemparts, centrerSur, eteindreLesRemparts, finirLePlanDeLHistoire, formatDeLEcran, interieurOuvert, jouerLePlanDeLHistoire, niveauDuBatiment,
  ouvrirSceneDeCombat, positionALEcran, positionDuQuartier, revelationEnCours, scenePrete,
} from '../rendu/rendu.js';
import {
  attaqueAnnoncee, attaqueEnCours, batimentOccupe, combatEnCours, combattreLaBande, declarerContribution, masquerLesBarres, mettreEnPause as mettreLeCombatEnPause,
  montrerLesBarres, offrirLeHeros, revelerCeQueCacheLHistoire, revelerParLHistoire, zoneLiberee,
} from '../../guerre/guerre.js';
import { facteurAvecToi, fermerTableauDesCommandes } from '../../tycoon/tycoon.js';
import { pointDesCibles } from './cibles.js';
import { donneesDuTutoriel, replique } from './donneesDuTutoriel.js';
import { brancherLeDebut, etapeDAujourdhui, variablesDuDebut } from './debut.js';
import { demanderLeNomDuRoyaume, fermerLeNomDuRoyaume } from './nomDuRoyaume.js';
import { brancherLaNuitDuTutoriel, nuitAnnoncee, suivreLaNuitDuTutoriel } from './nuitDuTutoriel.js';
import { nomDuRoyaume } from '../noyau/noyau.js';


const ZONE = 'socle/progression';
const PAUSE = 'arrivee';
const BARRES = 'histoire'; // la raison des barres cachées pendant les scènes de l'histoire

export function tutorielNeuf() {
  return { etape: null, arrivee: false, fini: false, passe: false, propose: true, rejoue: false, donnes: [], faits: {}, forme: donneesDuTutoriel().formeDesEtapes };
}

// Sauvegarde (phase 8) : une partie arrêtée sur une étape dont la forme a changé (etapesChangees) reprend à l'étape
// suivante, sans rien redonner (ce que donne l'étape suivante n'était pas encore donné : il le sera normalement).
// Le don de l'étape sautée, s'il n'était pas encore fait, attend dans donsEnAttente et vient avec le prochain don.
// Une étape retirée ou déplacée reprend à l'étape que donne reprises (V3, JB1 : la première du nouvel ordre que l'ancien
// n'avait pas encore faite) ; une autre étape qui n'existe plus reprend à la première étape de la liste.
export function migrerLeTutoriel(ancien) {
  const tutoriel = { ...ancien, etape: etapeDAujourdhui(ancien.etape) }; // V3-JB7 : l'ancienne route (debut.js)
  const { formeDesEtapes, formeDesEtapesChangees = formeDesEtapes, etapesChangees = [], reprises = {}, etapes: liste } = donneesDuTutoriel();
  if ((tutoriel.forme ?? 1) >= formeDesEtapes) return tutoriel;
  const ids = liste.map((etape) => etape.id);
  let etape = tutoriel.etape;
  if (etape && reprises[etape]) etape = reprises[etape];
  else if (etape && !ids.includes(etape)) etape = ids[0];
  else if (etape && (tutoriel.forme ?? 1) < formeDesEtapesChangees && etapesChangees.includes(etape)) etape = ids[ids.indexOf(etape) + 1] ?? etape;
  const sautee = etape !== tutoriel.etape ? liste.find((fiche) => fiche.id === tutoriel.etape) : null;
  const dejaDonnes = tutoriel.donnes ?? [];
  const enAttente = sautee?.donne && !dejaDonnes.includes(sautee.id) ? [sautee.id] : [];
  return { ...tutoriel, etape, forme: formeDesEtapes, donsEnAttente: [...(tutoriel.donsEnAttente ?? []), ...enAttente] };
}

// Une partie d'avant le tutoriel : il est fini, rien n'est imposé ; le mentor le proposera une fois.
export function tutorielDUneAnciennePartie() {
  return { ...tutorielNeuf(), arrivee: true, fini: true, propose: false };
}

function etat() {
  return partieDe(ZONE).tutoriel;
}

function etapes() {
  return donneesDuTutoriel().etapes;
}

function etapeCourante() {
  return etapes().find((etape) => etape.id === etat().etape) || null;
}

// ----- Le mentor -----

// Qui guide : { heros (id de sa fiche), nom, portrait }. Son nom est celui du héros (data/guerre).
export function mentor() {
  const { heros, portrait } = donneesDuTutoriel().mentor;
  return { heros, nom: texte('guerre', `heros.${heros}.nom`), portrait };
}

function dire(cle, variables = {}) {
  return replique(cle, { mentor: mentor().nom, royaume: nomDuRoyaume(), ...variables });
}

// ----- Où en est le tutoriel -----

// Vrai quand le tutoriel se joue sur ce téléphone : en solo, dans la partie d'entraînement, et dans une partie commune
// chez son créateur quand il la mène (phase 9, décision F3).
export function tutorielIci() {
  if (modeDeLaPartie() !== 'commune') return true;
  const commune = partieCommune();
  return jeMene() && Boolean(commune) && commune.moi === commune.createur;
}

// Vrai tant que le tutoriel n'est pas fini, sur le téléphone où il se joue.
export function tutorielEnCours() {
  return !etat().fini && tutorielIci();
}

// Mode objectif (phase 8) : les étapes à partir de modeObjectif.aPartirDe, et les étapes d'attente.
function enModeObjectif(etape) {
  if (!etape) return false;
  const debut = etapes().findIndex((e) => e.id === donneesDuTutoriel().modeObjectif.aPartirDe);
  return Boolean(etape.attente) || (debut >= 0 && etapes().indexOf(etape) >= debut);
}

// Vrai tant que le mentor guide le joueur pas à pas : la scène d'arrivée, puis les étapes avant le mode objectif.
// Faux en mode objectif (le joueur continue à jouer) et une fois le tutoriel fini.
export function guidageEnCours() {
  if (!tutorielEnCours()) return false;
  if (finirLArrivee) return true;
  return !enModeObjectif(etapeCourante());
}

// Vrai quand le bandeau de l'objectif attend (classe tutoriel-en-cours de l'interface) : pendant le guidage, sauf aux
// étapes qui le montrent (bandeau : vrai, l'étape du carnet).
export function tutorielGuide() {
  return guidageEnCours() && !etapeCourante()?.bandeau;
}

// Vrai quand le tutoriel a atteint cette étape (ou l'a dépassée), ou ne se joue pas ici, ou est fini (V1, mission B2 :
// ce que l'interface montre se dévoile à son étape, devoilement.js).
export function etapeAtteinte(id) {
  if (!tutorielEnCours() || etat().rejoue) return true;
  const liste = etapes();
  const la = liste.findIndex((etape) => etape.id === id);
  const ici = liste.indexOf(etapeCourante());
  return la < 0 || (ici >= 0 && ici >= la);
}

// L'id de l'étape en cours, ou null.
export function etapeDuTutoriel() {
  return tutorielEnCours() ? etat().etape : null;
}

// Les attaques de nuit sont permises une fois le tutoriel fini (ou quand on le rejoue), et à partir de l'étape de la
// première nuit.
function attaquesPermises() {
  return etat().fini || etat().rejoue || Boolean(etapeCourante()?.nuit) || !tutorielIci();
}

// ----- Conditions des étapes -----

const CONDITIONS = {
  niveau: ({ batiment, min }) => niveauDuBatiment(batiment) >= min,
  interieur: (voulu) => (typeof voulu === 'string' ? interieurOuvert(voulu) : interieurOuvert() === voulu),
  zoneLiberee: (zone) => zoneLiberee(zone),
  combat: (voulu) => Boolean(combatEnCours()) === voulu,
  attaque: (voulu) => {
    if (voulu === 'aucune') return !attaqueAnnoncee() && !attaqueEnCours();
    return voulu === 'enCours' ? Boolean(attaqueEnCours()) : Boolean(attaqueAnnoncee() || attaqueEnCours());
  },
  // Vrai quand cette fenêtre n'est pas celle du dessus (fermée, ou jamais ouverte) ; fenetre : quand elle l'est.
  sansFenetre: (nom) => panneauOuvert() !== nom,
  fenetre: (nom) => panneauOuvert() === nom,
  // Phase 8 (mission Jorys 5) : ce bâtiment n'est pas (ou plus) occupé ; le royaume a (ou n'a pas) de nom.
  libre: (id) => !batimentOccupe(id),
  royaumeNomme: (voulu) => Boolean(nomDuRoyaume()) === voulu,
  nuitAnnoncee: (voulu) => nuitAnnoncee() === voulu, // V3 (JB1) : la nuit du tutoriel est annoncée (nuitDuTutoriel.js)
};

function remplie(condition) {
  return Boolean(condition) && Object.entries(condition).every(([nom, valeur]) => CONDITIONS[nom](valeur));
}

function correspond(filtre = {}, donnees = {}) {
  return Object.entries(filtre).every(([cle, valeur]) => donnees?.[cle] === valeur);
}

// Vrai si cet événement est l'un de ceux que la règle attend (valide d'une étape).
function attendu(regles = [], nom, donnees) {
  return regles.some((regle) => regle.evenement === nom && correspond(regle.filtre, donnees));
}

// Vrai si ce toucher est sur l'un des éléments que la règle attend ({ touche: sélecteur }).
function touchePrevue(regles = [], cible) {
  return regles.some((regle) => regle.touche && cible?.closest?.(regle.touche));
}

// Une étape qu'il n'y a pas lieu de montrer : rien à faire maintenant (sansObjet), ou déjà faite dans cette partie
// (dejaFait, ou son événement est arrivé en avance). Quand on rejoue, seul « rien à faire maintenant » compte.
function aPasser(etape) {
  if (remplie(etape.sansObjet)) return true;
  if (etat().rejoue) return false;
  return remplie(etape.dejaFait) || Boolean(etape.enAvance && etat().faits[etape.id]);
}

// ----- La boîte du mentor et le guidage -----

let retirerLeGuidage = null;
let finirLArrivee = null; // termine tout de suite la scène d'arrivée en cours
let reaction = null; // { dialogue, cibles } : ce que dit le mentor après un événement de l'étape (quand)
let phraseAffichee = null;
let boiteFermee = false; // étape d'attente : le joueur a touché « D'accord »
let place = 'bas'; // où est la boîte du mentor : 'bas', ou 'haut' quand elle couvrirait la cible
let placeChangee = false; // la boîte a déjà changé de place pour ce que l'étape montre en ce moment
let cacheParUneFenetre = false; // le joueur a ouvert une fenêtre sans rapport avec le tutoriel (village, compte…)
let effaceeDevantLaFenetre = false; // la boîte couvrait un bouton d'une fenêtre guidée : elle attend sa fermeture
let paroleCedee = false; // une bulle des premières rencontres parle : la boîte et le halo de l'étape attendent
let reactionsJouees = new Set(); // les réactions uneFois déjà jouées dans l'étape en cours (phase 8, Jorys 5)
let ouverteDepuis = 0; // quand la phrase affichée est apparue (ms de la page) : en mode objectif, la boîte se ferme seule
let aCadrer = null; // l'étape dont la caméra attend que la ville soit libre pour glisser vers sa cible

// Le mentor se retire devant toute fenêtre (V3, mission JB1 : B1) : il ne reste que devant une fenêtre guidée
// (data/socle/progression/tutoriel.json, fenetresGuidees) où l'étape en cours montre quelque chose (un bouton de la
// fenêtre, ou une offre de l'écran des gemmes). Devant toute autre fenêtre (absence, rapport, infos, village…), la
// boîte du mentor et le halo se retirent pour ne rien couvrir, et reviennent à sa fermeture.
function fenetreSansMentor() {
  const nom = panneauOuvert();
  if (!nom) return false;
  if (!(donneesDuTutoriel().fenetresGuidees || []).includes(nom)) return true;
  const fenetre = [...document.querySelectorAll(`#interface .fenetre[data-panneau="${nom}"]`)].pop();
  return !fenetre || !montreDans(fenetre, nom, etapeCourante());
}

// Vrai si l'étape (ou sa réaction) montre quelque chose dans cette fenêtre.
function montreDans(fenetre, nom, etape) {
  return ciblesDe(etape || {}).some((cible) => (cible.bouton && fenetre.querySelector(cible.bouton)) || (cible.offre && nom === 'gemmes'));
}

function nettoyerLEcran() {
  retirerLeGuidage?.();
  retirerLeGuidage = null;
  fermerDialogue();
  phraseAffichee = null;
}

// Dans la partie d'entraînement (phase 9, décision F3), l'étape où l'essentiel est vu : communes.tutorielJusqua.
function etapeDeLEssentiel(etape) {
  return modeDeLaPartie() === 'entrainement' && etape?.id === lireDonnees('socle/noyau').communes.tutorielJusqua;
}

// La phrase de l'étape : celle d'une réaction, sinon la première variante dont la condition est vraie, sinon la sienne.
// Quand on rejoue, la première étape dit comment passer ce qu'on connaît déjà. Dans l'entraînement, à l'étape de
// l'essentiel, le mentor dit que le joueur sait l'essentiel.
function phraseDe(etape) {
  if (reaction) return reaction.dialogue;
  if (etapeDeLEssentiel(etape)) return donneesDuTutoriel().entrainement.phrase;
  if (etat().rejoue && etape === etapes()[0]) return donneesDuTutoriel().phraseDeReprise;
  return (etape.variantes || []).find((variante) => remplie(variante.si))?.dialogue ?? etape.dialogue;
}

function ciblesDe(etape) {
  return reaction?.cibles ?? etape.cibles ?? [];
}

function demanderDePasser() {
  retirerLeGuidage?.();
  retirerLeGuidage = null;
  phraseAffichee = null;
  afficherDialogue({
    ...mentor(), texte: dire('passer.question'),
    boutons: [{ texte: dire('passer.non'), action: () => montrerLEtape() }, { texte: dire('passer.oui'), action: () => terminer(true), secondaire: true }],
  });
}

// « D'accord » d'une réaction (une bulle du combat d'apprentissage) : elle se ferme, le combat reprend.
function fermerLaReaction() {
  if (reaction?.pause) mettreLeCombatEnPause(false);
  reaction = null;
  montrerLEtape();
}

// « D'accord » : la boîte se ferme ; le halo, s'il y en a un, reste.
function fermerLaBoite() {
  boiteFermee = true;
  montrerLEtape();
}

// « Montre-moi » (mode objectif) : la boîte se ferme et la caméra glisse vers l'endroit de la ville que l'étape montre.
function montrerLaCible(etape) {
  fermerLaBoite();
  aCadrer = etape;
  cadrerSiPossible();
}

// Les boutons de la boîte : « Suite » pour une étape de parole (et pour toute étape quand on rejoue), « D'accord » en
// mode objectif. « Passer » n'est plus à côté (V3, JB1 : A4) : il est en retrait, dans la boîte réduite (passerDe).
function boutonsDe(etape) {
  if (reaction?.daccord) return [{ texte: dire('bouton.daccord'), action: fermerLaReaction }];
  if (reaction && etape.combat) return []; // une bulle d'un combat d'apprentissage : pas de « Passer » par-dessus
  const boutons = [];
  const derniere = etape === etapes()[etapes().length - 1];
  if (etape.suite || etat().rejoue) boutons.push({ texte: dire(derniere ? 'bouton.fin' : 'bouton.suite'), action: () => avancer() });
  else if (enModeObjectif(etape)) {
    if (!reaction && cibleDeLaVille(etape)) boutons.push({ texte: dire('aide.montrer'), action: () => montrerLaCible(etape) });
    boutons.push({ texte: dire('bouton.daccord'), action: fermerLaBoite });
  }
  return boutons;
}

// « Passer le tutoriel », derrière « – » : sauf à la dernière étape et dans une bulle d'un combat d'apprentissage.
function passerDe(etape) {
  if (etape === etapes()[etapes().length - 1] || (reaction && (reaction.daccord || etape.combat))) return [];
  return [{ texte: dire('bouton.passer_tutoriel'), action: demanderDePasser }];
}

// Les variables d'une phrase : ce que l'étape donne (« {gemme} gemmes »), et le facteur du travail à la main (« × 2 »).
function variablesDe(etape) {
  const facteur = String(Math.round(facteurAvecToi() * 10) / 10).replace('.', texte(ZONE, 'nombre.virgule'));
  return { ...(etape.donne || {}), facteur, ...variablesDuDebut() };
}

// La flèche : par défaut, oui pour une étape qui attend un geste, non pour une étape de parole ; une réaction (quand)
// montre ce qu'il faut toucher, sauf une bulle d'explication qui se ferme par « D'accord » (le halo seul montre ce
// dont elle parle : la toucher ne ferait rien).
function avecFleche(etape) {
  if (reaction) return !reaction.daccord;
  return etape.fleche ?? !etape.suite;
}

// L'ombre : jamais en mode objectif ; sinon, sauf si l'étape dit ombre : faux.
function avecOmbre(etape) {
  return !enModeObjectif(etape) && etape.ombre !== false;
}

// Le chapitre d'une étape, pour le carnet du mentor (phase 8, mission Jorys 9) : { chapitre, chapitres, nom, rang, total },
// le rang de l'étape dans son chapitre. Le tutoriel se lit en petits morceaux plutôt qu'en une longue liste.
function chapitreDe(etape) {
  const liste = etapes();
  const debuts = (donneesDuTutoriel().chapitres ?? []).map((c) => ({ ...c, rang: liste.findIndex((e) => e.id === c.debut) })).filter((c) => c.rang >= 0);
  const ici = liste.indexOf(etape);
  const n = debuts.findLastIndex((c) => c.rang <= ici);
  if (n < 0) return null;
  const fin = debuts[n + 1]?.rang ?? liste.length;
  return { chapitre: n + 1, chapitres: debuts.length, nom: dire(`chapitre.${debuts[n].id}`), rang: ici - debuts[n].rang + 1, total: fin - debuts[n].rang };
}

// Affiche l'étape en cours : la boîte du mentor (sauf si le joueur l'a fermée), puis le halo et la flèche sur sa cible.
function montrerLEtape() {
  const etape = etapeCourante();
  if (!etape || paroleCedee) return;
  if (fenetreSansMentor()) {
    nettoyerLEcran();
    cacheParUneFenetre = true;
    return;
  }
  cacheParUneFenetre = false;
  effaceeDevantLaFenetre = false;
  // Devant une fenêtre guidée, la boîte est réduite à sa consigne (V3, JB1).
  const devantUneFenetre = Boolean(panneauOuvert());
  if (boiteFermee || !phraseDe(etape)) {
    // Seulement la boîte du tutoriel : une autre (l'aide, une première rencontre) reste ouverte.
    if (phraseAffichee !== null) fermerDialogue();
    phraseAffichee = null;
  } else {
    if (phraseDe(etape) !== phraseAffichee) ouverteDepuis = performance.now();
    phraseAffichee = phraseDe(etape);
    afficherDialogue({ ...mentor(), texte: dire(phraseAffichee, variablesDe(etape)), boutons: boutonsDe(etape), enRetrait: passerDe(etape), place, etape: chapitreDe(etape), reduite: placeChangee || devantUneFenetre });
    if (devantUneFenetre) requestAnimationFrame(() => requestAnimationFrame(degagerLaFenetre));
  }
  retirerLeGuidage?.();
  const cibles = ciblesDe(etape);
  retirerLeGuidage = cibles.length ? entourer(() => pointDesCibles(cibles), { dureeMs: Infinity, fleche: avecFleche(etape), ombre: avecOmbre(etape) }) : null;
  // Dès que le halo est posé (deux images), la boîte s'écarte s'il le faut, sans attendre la relecture de l'étape.
  if (cibles.length && !boiteFermee) requestAnimationFrame(() => requestAnimationFrame(eviterLaCible));
}

// ----- La parole aux bulles des premières rencontres -----

// Une bulle va parler : la boîte et le halo de l'étape se retirent.
export function cederLaParole() {
  paroleCedee = true;
  nettoyerLEcran();
}

// La bulle est fermée : l'étape en cours revient (sa boîte, si le joueur ne l'a pas fermée, et son halo).
export function reprendreLaParole() {
  if (!paroleCedee) return;
  paroleCedee = false;
  if (tutorielEnCours() && etat().arrivee) montrerLEtape();
}

// Le halo bat : on le compte à sa plus grande taille (marge des données), pour que la boîte change de place tout de
// suite, et non au hasard d'un battement.
function seTouchent(a, b, marge = 0) {
  return a.left < b.right + marge && b.left - marge < a.right && a.top < b.bottom + marge && b.top - marge < a.bottom;
}

function sousLePortrait(boite, halo) {
  const portrait = boite.querySelector('.dialogue-portrait')?.getBoundingClientRect();
  const cadre = halo.getBoundingClientRect();
  const x = cadre.left + cadre.width / 2;
  const y = cadre.top + cadre.height / 2;
  return Boolean(portrait) && x >= portrait.left && x <= portrait.right && y >= portrait.top && y <= portrait.bottom;
}

// La boîte du mentor ne doit pas couvrir ce qu'elle montre : si elle touche le halo, elle monte en haut à droite (la
// place du bandeau de l'objectif, caché pendant le tutoriel), une seule fois pour ce que l'étape montre (jamais
// d'aller-retour). Dans une pièce, sa place est fixe (au-dessus de l'inventaire).
function eviterLaCible() {
  if (placeChangee || place !== 'bas' || interieurOuvert() || paroleCedee || boiteFermee) return;
  const boite = document.querySelector('#interface > .dialogue');
  const halo = document.querySelector('.sensation-halo:not([hidden]) .sensation-halo-anneau');
  // Elle ne couvre pas non plus le titre d'une fenêtre ouverte (la fenêtre Libérer pendant l'histoire) : réduite aussi.
  const titre = boite && [...document.querySelectorAll('#interface .fenetre h2')].find((h2) => h2.offsetParent && seTouchent(boite.getBoundingClientRect(), h2.getBoundingClientRect(), 0));
  if (titre) { placeChangee = true; boite.classList.add('dialogue-reduite'); return; }
  if (!boite || !halo) return;
  // px de la maquette → px de la page : la maquette a la hauteur de l'écran du jeu.
  const echelle = document.getElementById('ecran').clientHeight / formatDeLEcran().hauteur;
  if (!seTouchent(boite.getBoundingClientRect(), halo.getBoundingClientRect(), donneesDuTutoriel().margeDuHaloPx * echelle)) return;
  // La cible est sous le portrait du mentor (le bouton Aide, à la dernière étape) : réduite, la boîte la couvrirait
  // encore ; elle reste ouverte, et toucher le portrait compte (valide de l'étape).
  if (sousLePortrait(boite, halo)) return;
  // Phase 8, mission Jorys 9 : la boîte reste en bas à gauche ; elle se réduit à une ligne pour laisser voir la cible.
  placeChangee = true;
  boite.classList.add('dialogue-reduite');
}

// Devant une fenêtre guidée, la boîte réduite ne couvre aucun de ses boutons (V3, JB1 : B1) : sinon elle s'efface (le
// halo reste, il montre quoi toucher) et revient quand la fenêtre se ferme (verifier).
function degagerLaFenetre() {
  const boite = document.querySelector('#interface > .dialogue');
  if (!boite || phraseAffichee === null) return;
  const cadre = boite.getBoundingClientRect();
  const boutons = boutonsDesFenetres();
  if (!boutons.some((bouton) => seTouchent(cadre, bouton.getBoundingClientRect()))) return;
  fermerDialogue();
  phraseAffichee = null;
  effaceeDevantLaFenetre = true;
}

// Les boutons visibles d'une fenêtre ou d'une carte posée sur la ville (libération, interception, rapport).
function boutonsDesFenetres() {
  return [...document.querySelectorAll(':is(#interface .fenetre, .absence-carte) button')].filter((bouton) => bouton.offsetParent);
}

// L'endroit de la ville que l'étape montre (un bâtiment ou un quartier), ou null.
function cibleDeLaVille(etape) {
  return (etape.cibles || []).find((c) => c.batiment || c.quartier) || null;
}

// La caméra glisse vers la cible de l'étape, si c'est un endroit de la ville. Si la ville n'est pas libre (une pièce, un
// combat, une fenêtre par-dessus, une scène de révélation qui tient la caméra), elle attend ce moment (verifier la
// relance) : le joueur trouve toujours l'endroit, même hors de l'écran (le quartier Vie, à droite du manoir).
function cadrer(etape) {
  aCadrer = cibleDeLaVille(etape) ? etape : null;
  cadrerSiPossible();
}

function cadrerSiPossible() {
  const cible = aCadrer && cibleDeLaVille(aCadrer);
  if (!cible || panneauOuvert() || document.querySelector('.voile') || combatEnCours() || paroleCedee || revelationEnCours()) return;
  const visible = cible.batiment ? positionALEcran(cible.batiment) : positionDuQuartier(cible.quartier);
  if (!visible) return;
  aCadrer = null;
  centrerSur(cible.batiment || cible.quartier, { duree: lireDonnees(ZONE).montrer.glissementMs });
}

// ----- Avancer d'étape en étape -----

// Ce que le mentor donne en arrivant à l'étape : une seule fois, jamais quand on rejoue. Des ressources, un héros qui
// rejoint l'équipe (heros), un emplacement que l'histoire révèle avant le manoir (revele), des accélérateurs
// (accelerateurs : { minutes: nombre }, par le provisoire de Romain 3).
function donner(etape) {
  donnerCeQuiAttend();
  if (!etape.donne || etat().rejoue || etat().donnes.includes(etape.id)) return;
  etat().donnes.push(etape.id);
  const { heros, revele, accelerateurs = {}, ...lot } = etape.donne;
  if (heros) offrirLeHeros(heros);
  for (const id of [].concat(revele || [])) revelerParLHistoire(id);
  for (const [minutes, nombre] of Object.entries(accelerateurs)) ajouterAccelerateur(Number(minutes), nombre);
  if (Object.keys(lot).length) encaisser(lot);
}

// Les dons d'étapes sautées par la migration (donsEnAttente) : donnés une fois, au prochain don.
function donnerCeQuiAttend() {
  const enAttente = etat().donsEnAttente ?? [];
  if (!enAttente.length) return;
  etat().donsEnAttente = [];
  for (const id of enAttente) {
    const fiche = donneesDuTutoriel().etapes.find((etape) => etape.id === id);
    if (fiche) donner(fiche);
  }
}

// Referme les panneaux que l'étape demande de refermer (la fiche, l'écran des gemmes, le tableau des commandes) : la
// ville redevient visible. En mode objectif, le moteur ne referme plus rien : les fenêtres du joueur restent ouvertes,
// sauf pour une étape fermeToujours (celle qui révèle l'entrepôt : sa scène se joue sur la ville).
function refermer(etape) {
  const noms = enModeObjectif(etape) && !etape.fermeToujours ? [] : etape.ferme || [];
  while (noms.includes(panneauOuvert())) fermerPanneau();
  if (noms.includes('tableau')) fermerTableauDesCommandes();
}

// Commence une étape (ou la reprend après un rechargement). Les étapes qu'il n'y a pas lieu de montrer sont passées.
function commencer(etape) {
  let suivante = etape;
  while (suivante && aPasser(suivante)) suivante = etapes()[etapes().indexOf(suivante) + 1];
  if (!suivante) return terminer(false);
  etat().etape = suivante.id;
  if (reaction?.pause) mettreLeCombatEnPause(false);
  reaction = null;
  reactionsJouees = new Set();
  boiteFermee = false;
  place = 'bas';
  placeChangee = false;
  donner(suivante);
  refermer(suivante);
  if (suivante.eteint) eteindreLesRemparts();
  emettre('tutoriel_etape', { id: suivante.id, rang: etapes().indexOf(suivante) });
  // V1 (mission B2) : les boutons du bâtiment touché à l'étape d'avant (ouvre : son id) restent sous lui.
  if (suivante.ouvre) ouvrirLesActions(suivante.ouvre);
  jouerLaScene(suivante);
  cadrer(suivante);
  montrerLEtape();
  lancerLeCombat(suivante);
  if (suivante.nommer) nommer(suivante);
}

// ----- Les plans de l'histoire (phase 8, mission Jorys 5) -----

// Après un geste qui termine l'étape (arrivée, nom rangé) : l'étape suivante, si celle-ci est toujours en cours.
function avancerApres(etape) {
  queueMicrotask(() => { if (tutorielEnCours() && etapeCourante() === etape) avancer(); });
}

// La scène de l'étape sur la ville (et les barres cachées), ou la fin des scènes.
function jouerLaScene(etape) {
  if (!etape.scene) {
    finirLaScene();
    return;
  }
  masquerLesBarres(BARRES);
  jouerLePlanDeLHistoire({ ...etape.scene, imageDAubin: mentor().portrait, heros: mentor().heros }, etape.scene.marcher ? () => avancerApres(etape) : null);
}

function finirLaScene() {
  finirLePlanDeLHistoire();
  montrerLesBarres(BARRES);
}

// Le combat d'apprentissage de l'étape : lancé s'il n'y a aucun combat (au début de l'étape, puis après une défaite).
// Après un rechargement, il attend qu'une scène Phaser soit prête (sinon le combat commencerait sans sa scène).
function lancerLeCombat(etape) {
  if (!etape.combat || combatEnCours() || interieurOuvert() || !scenePrete()) return;
  // La bulle d'avant (« on n'a rien perdu ») s'efface : le combat relancé peut avoir la sienne (combat_commence).
  const avant = reaction;
  if (avant?.pause) mettreLeCombatEnPause(false);
  reaction = null;
  if (combattreLaBande(etape.combat)) ouvrirSceneDeCombat();
  if (avant && !reaction) montrerLEtape();
}

function nommer(etape) {
  demanderLeNomDuRoyaume({ mentor: mentor().nom, auBout: () => avancerApres(etape) });
}

function avancer() {
  const etape = etapeCourante();
  commencer(etape ? etapes()[etapes().indexOf(etape) + 1] : etapes()[0]);
}

// Passer le tutoriel donne quand même les dons promis à tous les joueurs (donsSiPasse : les 10 gemmes de l'accueil du
// mentor, D8), s'ils ne sont pas déjà donnés ; jamais quand on rejoue.
function donnerCeQuiEstPromis() {
  for (const id of donneesDuTutoriel().donsSiPasse ?? []) {
    const fiche = etapes().find((etape) => etape.id === id);
    if (fiche) donner(fiche);
  }
}

// La fin : le tutoriel est fini (passe : le joueur l'a passé) ; le carnet prend le relais.
function terminer(passe) {
  const rejoue = etat().rejoue;
  if (passe) donnerCeQuiEstPromis();
  Object.assign(etat(), { etape: null, arrivee: true, fini: true, passe: Boolean(passe) && !rejoue, propose: true, rejoue: false });
  if (reaction?.pause) mettreLeCombatEnPause(false);
  reaction = null;
  aCadrer = null;
  nettoyerLEcran();
  fermerLeNomDuRoyaume();
  finirLaScene();
  revelerCeQueCacheLHistoire();
  finirLArrivee?.();
  finirLArrivee = null;
  eteindreLesRemparts();
  reprendre(PAUSE);
  emettre('tutoriel_termine', { passe: Boolean(passe), rejoue });
}

export function passerLeTutoriel() {
  if (tutorielEnCours()) terminer(true);
}

// Rejoue le tutoriel depuis sa première étape, sans la scène d'arrivée et sans rien redonner. Dans une partie commune,
// ailleurs que chez son créateur qui la mène, le mentor redit la présentation courte (arrivee.js).
let presenter = () => {};
export function declarerLaPresentation(fonction) {
  presenter = fonction;
}

export function rejouerLeTutoriel() {
  if (!tutorielIci()) return presenter();
  nettoyerLEcran();
  Object.assign(etat(), { etape: null, fini: false, rejoue: true, faits: {} });
  emettre('tutoriel_commence', { rejoue: true });
  commencer(etapes()[0]);
}

// Rappelle l'étape en cours (le joueur touche le portrait du mentor pendant le tutoriel).
export function rappelerLEtape() {
  boiteFermee = false;
  montrerLEtape();
}

// ----- Les événements du jeu -----

function surUnEvenement(nom, donnees) {
  if (!tutorielEnCours()) return; // ailleurs que là où il se joue, rien n'avance (partie commune)
  // enAvance : vrai (tout son valide compte d'avance) ou la liste des règles qui comptent d'avance.
  for (const etape of etapes()) if (etape.enAvance && attendu(Array.isArray(etape.enAvance) ? etape.enAvance : etape.valide, nom, donnees)) etat().faits[etape.id] = true;
  const etape = etapeCourante();
  if (!etape) return;
  if (attendu(etape.valide, nom, donnees)) return queueMicrotask(() => { if (tutorielEnCours() && etapeCourante() === etape) avancer(); });
  const suite = (etape.quand || []).find((regle) => regle.evenement === nom && correspond(regle.filtre, donnees));
  if (!suite || reactionsJouees.has(suite)) return;
  if (suite.uneFois) reactionsJouees.add(suite);
  if (reaction?.pause && !suite.pause) mettreLeCombatEnPause(false);
  reaction = { dialogue: suite.dialogue, cibles: suite.cibles, pause: Boolean(suite.pause), daccord: Boolean(suite.daccord) };
  if (reaction.pause) mettreLeCombatEnPause(true);
  boiteFermee = false;
  place = 'bas';
  placeChangee = false;
  montrerLEtape();
}

// Un toucher sur l'interface (vu avant l'action du bouton touché) : l'étape qui l'attend avance, une fois cette action
// faite.
function surUnToucher(evenement) {
  if (!tutorielIci()) return;
  const etape = etapeCourante();
  if (!tutorielEnCours() || !etape || !touchePrevue(etape.valide, evenement.target)) return;
  setTimeout(() => { if (tutorielEnCours() && etapeCourante() === etape) avancer(); }, 0);
}

function evenementsSuivis() {
  const regles = etapes().flatMap((etape) => [...(etape.valide || []), ...(etape.quand || [])]);
  return new Set(regles.map((regle) => regle.evenement).filter(Boolean));
}

// En mode objectif, la boîte d'une étape qui attend un geste se ferme d'elle-même une fois lue (le halo reste ; le
// portrait du mentor la rappelle) : le bandeau de l'objectif reste visible.
function luAssezLongtemps(etape) {
  if (!phraseAffichee || boiteFermee || etape.suite || etat().rejoue || !enModeObjectif(etape)) return false;
  return performance.now() - ouverteDepuis >= donneesDuTutoriel().modeObjectif.lectureMs;
}

// De temps en temps : l'étape en cours n'a peut-être plus lieu d'être (le joueur est sorti de la pièce, le combat est
// refermé…), ou sa phrase doit changer (variantes).
let depuisLaVerification = 0;
function verifier(secondes) {
  if (!tutorielIci()) return;
  depuisLaVerification += secondes;
  if (depuisLaVerification < donneesDuTutoriel().verificationSecondes) return;
  const ecoule = depuisLaVerification;
  depuisLaVerification = 0;
  const etape = etapeCourante();
  if (suivreLaNuitDuTutoriel(tutorielEnCours() ? etape : null, ecoule)) rappelerLEtape();
  if (!etape) return;
  if (aPasser(etape)) return avancer();
  lancerLeCombat(etape);
  cadrerSiPossible();
  // Pendant une scène de l'histoire, les boutons d'un bâtiment (le manoir libéré) ne couvrent pas le personnage.
  if (etape.scene && actionsOuvertes()) fermerLesActions();
  // Une fenêtre sans rapport vient de s'ouvrir (le mentor se retire) ou de se fermer (il revient).
  if (paroleCedee) return;
  if (phraseAffichee) degagerLaFenetre();
  if (effaceeDevantLaFenetre) return boutonsDesFenetres().length ? undefined : montrerLEtape();
  if (fenetreSansMentor() !== cacheParUneFenetre && (phraseAffichee || retirerLeGuidage || cacheParUneFenetre)) return montrerLEtape();
  if (phraseAffichee && phraseDe(etape) !== phraseAffichee) montrerLEtape();
  else if (luAssezLongtemps(etape)) fermerLaBoite();
  else if (phraseAffichee) eviterLaCible();
}

// ----- Le verrou (V1, mission B2 ; V3, mission JB1 : A1) -----
// Une étape verrou : tant qu'elle guide, rien d'autre ne répond au doigt que ses cibles, la boîte du mentor, ce que ses
// boutons ouvrent (l'écran des gemmes) et le panneau Test. Sur la carte, seul le bâtiment visé répond (dans un rayon de
// la maquette). Le lâcher suit le toucher : un doigt posé sur la ferme peut se lever ailleurs.
// Règle générale (V3, JB1) : la scène d'arrivée (fondu compris) et toute étape à scène verrouillent aussi, réactions
// comprises : la ville est un décor, seul ce que l'histoire ouvre répond (la scène d'arrivée, le combat, la carte du nom,
// la fenêtre du manoir quand l'étape la montre). Un toucher pendant le fondu ne traverse plus jusqu'à la ville.
const TOUCHERS = new Set(['pointerdown', 'mousedown', 'touchstart']);
const LACHERS = new Set(['pointerup', 'mouseup', 'touchend']);
const PERMIS = '#interface > .dialogue, .triche, .triches';
const PERMIS_EN_SCENE = '.arrivee:not(.arrivee-finie), .combat-html, .voile';
let dernierToucherBloque = false;

// Vrai pendant la scène d'arrivée et les étapes à scène (le décor de l'histoire).
function enScene(etape) {
  return Boolean(finirLArrivee) || Boolean(etape?.scene);
}

// Avant que la partie ne soit ouverte (page d'accueil du jeu), rien n'est verrouillé : sinon une partie quittée pendant
// une étape à verrou rendait « Continuer » sourd au toucher.
let partieOuverte = false;

function verrouEnCours() {
  if (!partieOuverte || !guidageEnCours() || etat().rejoue) return false;
  const etape = etapeCourante();
  return enScene(etape) || (Boolean(etape?.verrou) && !reaction);
}

function surLaCarte(evenement, cibles) {
  const doigt = evenement.changedTouches?.[0] ?? evenement;
  const point = pointDeLaPage(doigt.clientX, doigt.clientY);
  const rayon = lireDonnees(ZONE).devoilement.verrouRayonPx;
  return cibles.some((cible) => {
    const ou = cible.batiment && positionALEcran(cible.batiment);
    return ou && Math.hypot(ou.x - point.x, ou.y - point.y) <= rayon;
  });
}

function gestePermis(evenement, etape) {
  const element = evenement.target;
  const cibles = etape ? ciblesDe(etape) : [];
  if (element?.closest?.(PERMIS)) return true;
  if (cibles.some((cible) => cible.bouton && element?.closest?.(cible.bouton))) return true;
  if (cibles.some((cible) => cible.offre) && element?.closest?.('.gemmes-bouton')) return true;
  if (enScene(etape) && (element?.closest?.(PERMIS_EN_SCENE) || (element?.tagName === 'CANVAS' && combatEnCours()))) return true;
  return element?.tagName === 'CANVAS' && surLaCarte(evenement, cibles);
}

function surUnGeste(evenement) {
  if (!verrouEnCours()) return;
  let bloque;
  if (LACHERS.has(evenement.type)) bloque = dernierToucherBloque;
  else bloque = !gestePermis(evenement, etapeCourante());
  if (TOUCHERS.has(evenement.type)) dernierToucherBloque = bloque;
  if (!bloque) return;
  evenement.stopImmediatePropagation();
  if (evenement.cancelable) evenement.preventDefault();
}

function brancherLeVerrou() {
  for (const nom of [...TOUCHERS, ...LACHERS, 'click']) window.addEventListener(nom, surUnGeste, { capture: true, passive: false });
}

// ----- Le début -----

// La scène d'arrivée : le jeu attend, les remparts brûlent, le grand-père parle ; puis le mentor accueille le joueur.
function jouerLArriveeDuTutoriel() {
  mettreEnPause(PAUSE);
  allumerLesRemparts();
  emettre('tutoriel_commence', { rejoue: false });
  finirLArrivee = jouerLArrivee({
    ...donneesDuTutoriel().arrivee,
    lignes: donneesDuTutoriel().arrivee.lignes.map((cle) => dire(cle)),
    passer: dire('arrivee.passer'),
    continuer: dire('arrivee.continuer'),
    auBout: () => {
      finirLArrivee = null;
      reprendre(PAUSE);
      // Le tutoriel a pu être passé pendant la scène : il n'y a alors plus rien à commencer.
      if (etat().fini) return;
      etat().arrivee = true;
      commencer(etapes()[0]);
    },
  });
}

// Une ancienne partie : le mentor propose le tutoriel, une seule fois.
function proposer() {
  etat().propose = true;
  afficherDialogue({
    ...mentor(), texte: dire('propose.question'),
    boutons: [{ texte: dire('propose.oui'), action: rejouerLeTutoriel }, { texte: dire('propose.non'), action: fermerDialogue, secondaire: true }],
  });
}

// Les remparts brûlent encore tant que l'étape qui les éteint n'est pas atteinte (première partie seulement).
function rempartsEncoreEnFlammes() {
  const extinction = etapes().findIndex((etape) => etape.eteint);
  return !etat().rejoue && extinction >= 0 && etapes().indexOf(etapeCourante()) < extinction;
}

// Au chargement d'une partie : la scène d'arrivée pour une partie neuve, la reprise à l'étape gardée pour une partie
// en plein tutoriel, la proposition pour une ancienne partie. Dans une partie commune, rien ailleurs que chez son
// créateur qui la mène.
function demarrer() {
  nettoyerLEcran();
  fermerLeNomDuRoyaume();
  finirLaScene();
  reaction = null;
  aCadrer = null;
  paroleCedee = false;
  reprendre(PAUSE);
  if (!tutorielIci()) return;
  const t = etat();
  if (t.fini) {
    eteindreLesRemparts();
    if (!t.propose) proposer();
    return;
  }
  if (!t.arrivee && !t.rejoue) return jouerLArriveeDuTutoriel();
  if (rempartsEncoreEnFlammes()) allumerLesRemparts();
  commencer(etapeCourante() || etapes()[0]);
}

// Les accélérateurs donnés quand ils n'existaient pas encore (provisoire de la mission Jorys 1, avant Romain 3) :
// versés une fois au chargement, puis la note est vidée (là où la partie avance).
function verserLesAccelerateursPromis() {
  if (!jeMene()) return;
  const promis = partieDe(ZONE).accelerateursPromis || {};
  for (const [minutes, nombre] of Object.entries(promis)) ajouterAccelerateur(Number(minutes), nombre);
  partieDe(ZONE).accelerateursPromis = {};
}

// Partie commune : le créateur reprend la main (son tutoriel reprend là où il en était) ou la perd (il se range).
let tutorielMontre = null;
function suivreLeMeneur() {
  if (modeDeLaPartie() !== 'commune' || !etat()) return;
  const ici = tutorielIci();
  if (ici === tutorielMontre) return;
  tutorielMontre = ici;
  if (ici) demarrer();
  else {
    nettoyerLEcran();
    fermerLeNomDuRoyaume();
    finirLaScene();
    reprendre(PAUSE);
  }
}

export function brancherLeTutoriel() {
  ecouter('meneur_change', suivreLeMeneur);
  ecouter('partie_chargee', () => { partieOuverte = true; tutorielMontre = tutorielIci(); });
  for (const nom of evenementsSuivis()) ecouter(nom, (donnees) => surUnEvenement(nom, donnees));
  // En capture : le toucher est vu avant que le bouton touché n'arrête sa propagation (surTap de l'interface).
  document.addEventListener('click', surUnToucher, true);
  ecouter('partie_chargee', verserLesAccelerateursPromis);
  ecouter('partie_chargee', demarrer);
  surChaqueTic(verifier);
  declarerContribution('attaquePermise', attaquesPermises);
  brancherLeVerrou();
  brancherLaNuitDuTutoriel();
  brancherLeDebut();
}
