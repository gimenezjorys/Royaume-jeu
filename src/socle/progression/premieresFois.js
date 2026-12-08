// Les premières rencontres (phase 8, mission Jorys 1 ; T18 à T20, P30, P33, P38, P39, P40, P41 ; document §3.9).
// La première fois que le joueur rencontre une chose, le mentor l'explique en une bulle courte : sa boîte, une phrase,
// « D'accord », et un halo sur la chose expliquée (sans ombre). Toucher la chose expliquée ferme la bulle.
// Les bulles sont des données (data/socle/progression/tutoriel.json, clé premieresFois) ; leurs phrases sont dans
// dialogues.fr.json (premiere.<id>, et premiere.ressource.<id> pour chaque ressource de la barre du haut).
// Une bulle :
//   - ne vient qu'une fois par partie (etat.socle.progression.premieres.vues), et n'est jamais redonnée en rejouant ;
//   - ne vient jamais pendant une étape guidée du tutoriel : son déclencheur attend alors sa prochaine occasion ; si
//     l'étape en cours dit déjà la même chose (clé etapes), la bulle compte comme dite ;
//   - attend son tour : une seule à la fois, ecartSecondes de jeu entre deux, pas pendant un combat, pas sur une
//     fenêtre (sauf la fenêtre qui la déclenche), pas par-dessus une autre boîte (l'aide), mais à la place de la boîte
//     d'une étape du mode objectif, qui revient ensuite.
// Déclencheurs : quand (des événements, avec un filtre facultatif ; hausse : seulement une variation positive) ou si
// (une condition relue de temps en temps : CONDITIONS ci-dessous). parRessource : une bulle par ressource de la barre
// (l'id de la ressource remplace {id} dans la cible). Fermeture : valide (événements ou touche : un toucher sur un
// élément), et, pour une cible bouton, le toucher de ce bouton. montrer : un bouton « Montre-moi » (montrer.js).
// enCombat (phase 8, mission Jorys 4) : une bulle qui parle pendant un combat (première compétence prête, premier
// ultime prêt) ; le combat attend qu'elle se ferme.
// V3 (mission JB1 : A6, A23, A26) : les bulles font la queue. Une par minute au plus (ecartSecondes, en temps réel),
// jamais pendant une attaque (annoncée ou en cours ; sauf enAttaque : la bulle parle de l'attaque, ou enCombat), jamais
// sur la carte du monde (sauf surLaCarte : la bulle parle de la carte), jamais quand une fenêtre est ouverte.

import { ecouter, estNuit, jeMene, jourDeJeu, partieDe, surChaqueTic } from '../noyau/noyau.js';
import { estDUnAutre } from '../effets/effets.js';
import { ressourcesVues } from '../economie/economie.js';
import { entourer } from '../effets/effets.js';
import { afficherDialogue, dialogueOuvert, fermerDialogue, panneauOuvert } from '../interface/interface.js';
import { carteDesVillesOuverte, carteDuMondeOuverte, mondeOuvert, niveauDuBatiment, positionDeLaBulle, positionDuGroupe, revelationEnCours } from '../rendu/rendu.js';
import { attaqueAnnoncee, attaqueEnCours, combatEnCours, mettreEnPause } from '../../guerre/guerre.js';
import { estDebloque } from '../../ville/ville.js';
import { pointDesCibles } from './cibles.js';
import { donneesDuTutoriel, repliqueExiste, replique } from './donneesDuTutoriel.js';
import { montrer } from './montrer.js';
import { partDuPillage } from '../../guerre/guerre.js';
import { cederLaParole, etapeDuTutoriel, guidageEnCours, mentor, reprendreLaParole, tutorielEnCours } from './tutoriel.js';

const ZONE = 'socle/progression';

export function premieresNeuves() {
  return { vues: {}, recolteDeLaVille: false };
}

function etat() {
  return partieDe(ZONE).premieres;
}

function reglages() {
  return donneesDuTutoriel().premieresFois;
}

// ----- Conditions (clé si) -----

const CONDITIONS = {
  bulle: (id) => Boolean(positionDeLaBulle(id)),
  groupe: () => Boolean(positionDuGroupe()),
  fenetre: (nom) => panneauOuvert() === nom,
  jourMin: (n) => jourDeJeu() >= n,
  nuit: (voulu) => estNuit() === voulu,
  debloque: (id) => estDebloque(id),
  niveauMax: ({ batiment, max }) => niveauDuBatiment(batiment) <= max,
  // Un élément de l'interface affiché (le bouton Tout ramasser, posé caché tant qu'il n'y a qu'une récolte).
  affiche: (selecteur) => Boolean(document.querySelector(selecteur)?.getClientRects().length),
};

function remplie(condition) {
  return Object.entries(condition).every(([nom, valeur]) => CONDITIONS[nom](valeur));
}

function correspond(filtre = {}, donnees = {}) {
  return Object.entries(filtre).every(([cle, valeur]) => donnees?.[cle] === valeur);
}

// ----- Ce que dit une bulle -----

// L'id sous lequel la bulle est notée vue : « ressource.ble » pour une bulle par ressource.
function cleDe(bulle, idRessource) {
  return bulle.parRessource ? `${bulle.id}.${idRessource}` : bulle.id;
}

function phraseDe(cle) {
  return `premiere.${cle}`;
}

// Les trous des phrases : le nom du mentor, la part du pillage (en %).
function variables() {
  return { mentor: mentor().nom, part: Math.round(partDuPillage() * 100) };
}

function cibleDe(bulle, idRessource) {
  if (!bulle.cible) return null;
  return bulle.cible.bouton ? { bouton: bulle.cible.bouton.replace('{id}', idRessource) } : bulle.cible;
}

// ----- Le tour de parole -----

let enCours = null; // { bulle, cle, cible, element, retirer, touchee (le doigt s'est posé sur ce qu'elle montre) }
let attente = []; // [{ bulle, idRessource }] : déclenchées quand une autre bulle ou une boîte parlait
let derniere = -Infinity; // heure de la page (ms) à la fermeture de la dernière bulle : une par minute au plus

// Une bulle ordinaire ne parle jamais pendant un combat ; une bulle du combat (enCombat, phase 8, mission Jorys 4) ne
// parle que pendant la bataille (pas dans Préparer ni sur le résultat), et le combat l'attend.
function momentDuCombat(bulle) {
  const combat = combatEnCours();
  if (!bulle.enCombat) return !combat;
  return Boolean(combat && !combat.issue && !combat.enPreparation);
}

// Vrai quand le joueur regarde la carte du monde (le dehors, la vue d'ensemble ou la carte des villes).
function surLaCarteDuMonde() {
  return mondeOuvert() || carteDuMondeOuverte() || carteDesVillesOuverte();
}

function boutonALEcran(bulle) {
  if (!bulle.cible?.bouton || bulle.parRessource) return true;
  const cadre = document.querySelector(bulle.cible.bouton)?.getBoundingClientRect();
  return Boolean(cadre && cadre.width && cadre.right > 0 && cadre.bottom > 0 && cadre.left < window.innerWidth && cadre.top < window.innerHeight);
}

function libre(bulle) {
  if (enCours || !momentDuCombat(bulle)) return false;
  if (!bulle.enAttaque && !bulle.enCombat && (attaqueAnnoncee() || attaqueEnCours())) return false;
  if (!bulle.surLaCarte && surLaCarteDuMonde()) return false;
  // Une scène de révélation se joue sur la ville (l'entrepôt sort du brouillard) : la bulle attend qu'elle finisse.
  if (revelationEnCours()) return false;
  if (performance.now() - derniere < reglages().ecartSecondes * 1000) return false;
  if (panneauOuvert() && panneauOuvert() !== bulle.si?.fenetre) return false;
  // Une fenêtre à voile qui n'est pas un panneau de l'interface (libérer, intercepter : socle/rendu) : la bulle attend.
  if (!bulle.si?.fenetre && document.querySelector('.voile')) return false;
  // Le bouton qu'elle montre doit être à l'écran : sinon son halo serait dehors et la bulle attend (V3, JB1).
  if (!boutonALEcran(bulle)) return false;
  // Une boîte ouverte hors du tutoriel (l'aide) n'est jamais remplacée ; celle d'une étape du mode objectif, si.
  return tutorielEnCours() || !dialogueOuvert();
}

function marquer(cle) {
  etat().vues[cle] = true;
}

// Une bulle est déclenchée. Hors du guidage : retenue (un événement : elle parle à la relecture suivante, quand elle
// le peut, par exemple une fois la fenêtre « Pendant ton absence » fermée), ou affichée tout de suite si elle peut
// (une condition relue). Pendant le guidage, elle attend sa prochaine occasion.
function proposer(bulle, idRessource = null, retenir = false) {
  const cle = cleDe(bulle, idRessource);
  if (etat().vues[cle] || !repliqueExiste(phraseDe(cle))) return;
  if (bulle.parRessource && !ressourcesVues().some((r) => r.id === idRessource)) return;
  if ((bulle.etapes || []).includes(etapeDuTutoriel())) return marquer(cle);
  if (guidageEnCours()) return;
  if (retenir) {
    if (!attente.some((a) => cleDe(a.bulle, a.idRessource) === cle)) attente.push({ bulle, idRessource });
    return;
  }
  if (libre(bulle)) afficher(bulle, cle, idRessource);
}

// Les bulles retenues, dans l'ordre : la première qui peut parler parle, les autres attendent encore.
function parlerSiPossible() {
  const prete = attente.find(({ bulle, idRessource }) => !etat().vues[cleDe(bulle, idRessource)] && libre(bulle));
  attente = attente.filter((a) => a !== prete && !etat().vues[cleDe(a.bulle, a.idRessource)]);
  if (prete && !guidageEnCours()) afficher(prete.bulle, cleDe(prete.bulle, prete.idRessource), prete.idRessource);
}

function afficher(bulle, cle, idRessource) {
  marquer(cle);
  cederLaParole();
  const boutons = [{ texte: replique('bouton.daccord'), action: fermer }];
  if (bulle.montrer) boutons.unshift({ texte: replique('aide.montrer'), action: () => { fermer(); montrer(bulle.montrer); } });
  const element = afficherDialogue({ ...mentor(), texte: replique(phraseDe(cle), variables()), boutons });
  const cible = cibleDe(bulle, idRessource);
  const retirer = cible ? entourer(() => pointDesCibles([cible]), { dureeMs: Infinity, fleche: true, ombre: false }) : null;
  enCours = { bulle, cle, cible, element, retirer, idRessource };
  if (bulle.enCombat) mettreEnPause(true);
}

// La bulle se ferme : son halo s'en va, la boîte aussi si c'est encore la sienne, et l'étape du tutoriel revient.
function fermer() {
  if (!enCours) return;
  const { element, retirer, bulle } = enCours;
  if (bulle.enCombat) mettreEnPause(false);
  enCours = null;
  retirer?.();
  if (element.isConnected) fermerDialogue();
  derniere = performance.now();
  reprendreLaParole();
}

// ----- Ce qui ferme la bulle -----

function fermeSurEvenement(nom, donnees) {
  if (enCours && (enCours.bulle.valide || []).some((r) => r.evenement === nom && correspond(r.filtre, donnees))) fermer();
}

// Vrai si ce toucher est sur ce que montre la bulle en cours (sa cible bouton, ou un toucher de son valide).
function toucheLaBulle(evenement) {
  if (!enCours) return false;
  const selecteurs = (enCours.bulle.valide || []).filter((r) => r.touche).map((r) => r.touche);
  if (enCours.cible?.bouton) selecteurs.push(enCours.cible.bouton);
  return selecteurs.some((s) => evenement.target?.closest?.(s));
}

function fermeSurToucher(evenement) {
  if (toucheLaBulle(evenement)) setTimeout(fermer, 0);
}

// Le doigt se pose sur ce que montre la bulle : si ce toucher ouvre une fenêtre (l'écran des gemmes, les Quêtes), la
// bulle est finie, elle ne revient pas (cederAUneFenetre).
function noterLeDoigt(evenement) {
  if (enCours) enCours.touchee = toucheLaBulle(evenement);
}

// ----- Les déclencheurs -----

// Partie commune (phase 9) : les bulles parlent là où la partie avance (leur « déjà vue » est dans l'état commun), et
// jamais pour le geste d'un autre joueur.
function surUnDeclencheur(bulle, regle, donnees) {
  if (!jeMene() || estDUnAutre(regle.evenement, donnees)) return;
  if (!correspond(regle.filtre, donnees) || (regle.hausse && !(donnees?.variation > 0))) return;
  proposer(bulle, bulle.parRessource ? donnees?.id : null, true);
}

let depuisLaVerification = 0;
// Une fenêtre à voile s'ouvre pendant qu'une bulle parle (intercepter, libérer, un panneau) : la bulle s'efface tout de
// suite pour ne rien cacher, et reviendra à sa prochaine occasion (elle n'est pas comptée comme vue). Sauf si le joueur
// a ouvert cette fenêtre en touchant ce qu'elle montre : elle est finie.
function cederAUneFenetre() {
  if (!enCours || enCours.bulle.si?.fenetre || !document.querySelector('.voile')) return;
  const { bulle, cle, idRessource, touchee } = enCours;
  fermer();
  if (touchee) return;
  delete etat().vues[cle];
  attente.unshift({ bulle, idRessource });
}

function verifier(secondes) {
  if (!jeMene()) return;
  depuisLaVerification += secondes;
  if (depuisLaVerification < reglages().verificationSecondes) return;
  depuisLaVerification = 0;
  // Une autre boîte a pris la place (l'aide, une étape qui recommence) : la bulle est finie. Une boîte cachée en attendant
  // qu'un doigt se lève (retirerApresLeDoigt) l'est aussi : sinon, doigt jamais relevé, le tutoriel restait muet (T3, bug 3).
  // Une boîte que l'écran ne montre plus (cachée par une règle de l'interface) aussi (V3, JB1).
  if (enCours && (!enCours.element.isConnected || enCours.element.hidden || !enCours.element.getClientRects().length)) fermer();
  if (enCours) return;
  parlerSiPossible();
  if (enCours) return;
  for (const bulle of reglages().bulles) if (bulle.si && !enCours && !etat().vues[bulle.id] && remplie(bulle.si)) proposer(bulle);
}

// Une partie d'avant cette mission : les ressources qu'elle connaît déjà n'ont pas de bulle.
function completerUneAnciennePartie() {
  if (!etat().aCompleter || !jeMene()) return;
  for (const { id } of ressourcesVues()) marquer(`ressource.${id}`);
  delete etat().aCompleter;
}

// Le joueur a déjà ramassé une récolte depuis la ville (le bouton Aide ne le propose plus).
export function recolteDeLaVilleFaite() {
  return Boolean(etat().recolteDeLaVille);
}

export function brancherLesPremieresFois() {
  for (const bulle of reglages().bulles) {
    for (const regle of bulle.quand || []) ecouter(regle.evenement, (donnees) => surUnDeclencheur(bulle, regle, donnees));
  }
  const fermetures = new Set(reglages().bulles.flatMap((b) => (b.valide || []).map((r) => r.evenement)).filter(Boolean));
  for (const nom of fermetures) ecouter(nom, (donnees) => fermeSurEvenement(nom, donnees));
  document.addEventListener('click', fermeSurToucher, true);
  document.addEventListener('pointerdown', noterLeDoigt, true);
  ecouter('recolte_faite', ({ source }) => { if (jeMene() && source === reglages().sourceDeLaVille) etat().recolteDeLaVille = true; });
  ecouter('partie_chargee', () => { enCours?.retirer?.(); enCours = null; attente = []; derniere = -Infinity; completerUneAnciennePartie(); });
  ecouter('tutoriel_commence', fermer);
  surChaqueTic(verifier);
  new MutationObserver(cederAUneFenetre).observe(document.body, { childList: true, subtree: true });
}
