// Carte du monde en étapes et coffre d'exploration (document §3.4 et §4). Les expéditions à minuteur sont remplacées par
// les routes (V1, mission A7 : routes.js) ; une ruine se fouille maintenant tout de suite, si l'équipe est assez forte.
// Données : data/guerre/equilibrage.json, clés carte, coffre, force. L'affichage de la carte est celui de socle/rendu.
// État : etat.guerre.carte = { franchies } (nombre d'étapes franchies), coffre = { secondes } (temps de remplissage).
// Le coffre se remplit avec l'horloge du jeu et, au retour du joueur, de l'absence réelle (fenêtre « Pendant ton absence »).
// Événements émis : etape_franchie, coffre_ouvert.

import { forcePure } from './simulation.js';
import { emettre, texte } from '../socle/noyau/noyau.js';
import { encaisser, listeDesRessources, nomDeRessource } from '../socle/economie/economie.js';
import { poserBulle, retirerBulle } from '../socle/rendu/rendu.js';
import { afficherMessage, declarerSectionDAbsence } from '../socle/interface/interface.js';
import { ZONE, donnees, partie } from './etat.js';
import { niveauDe } from './batiments.js';
import { membre } from './heros.js';
import { membresAuDonjon } from './donjons.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { membresEnCombat, refusDuGeste } from './commun.js';

const PORTE = 'porte_des_expeditions';
const SECONDES_PAR_HEURE = 3600;

// « +40 or, +12 bois ».
export function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => `+${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Un lot à lire d'un coup d'œil (V3, mission JA1 : pillage et pertes) : les plus grosses quantités (expeditions.lotCourt),
// puis « et N autres ».
export function texteCourtDuLot(lot) {
  const max = donnees().expeditions.lotCourt;
  const tries = Object.entries(lot).filter(([, n]) => Math.floor(n) > 0).sort((a, b) => b[1] - a[1]);
  const texteDe = tries.slice(0, max).map(([id, n]) => `${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
  return tries.length > max ? texte(ZONE, 'lot.et_autres', { lot: texteDe, n: tries.length - max }) : texteDe;
}

// ----- Carte -----

export function etapes() {
  return donnees().carte.etapes;
}

export function etapeNumero(numero) {
  return etapes().find((e) => e.numero === numero) || null;
}

export function etapesFranchies() {
  return partie().carte.franchies;
}

// Les étapes, prêtes à afficher : { numero, id, type, force, nom, etat } avec etat 'franchie', 'ouverte' (la prochaine) ou 'fermee'.
export function etapesDeLaCarte() {
  const franchies = etapesFranchies();
  return etapes().map((e) => ({ ...e, nom: texte(ZONE, `etape.${e.id}.nom`), etat: e.numero <= franchies ? 'franchie' : e.numero === franchies + 1 ? 'ouverte' : 'fermee' }));
}

// Franchit la prochaine étape (expédition réussie sur une ruine, combat gagné sur un camp, donjon terminé).
export function franchir(numero) {
  if (numero !== etapesFranchies() + 1) return;
  partie().carte.franchies = numero;
  emettre('etape_franchie', { numero });
  afficherMessage(ZONE, 'expe.franchie', { n: numero, nom: texte(ZONE, `etape.${etapeNumero(numero).id}.nom`) });
}

// ----- Force et butin -----

export function forceDuMembre(uid) {
  const { statistiques } = membre(uid);
  return forcePure(donnees(), { vie: statistiques.vie, force: statistiques.attaque, agilite: statistiques.vitesse, defense: statistiques.defense });
}

export function forceDeLEquipe(uids) {
  return uids.reduce((total, uid) => total + forceDuMembre(uid), 0);
}

export function reussitePrevue(uids, numero) {
  return Math.min(1, forceDeLEquipe(uids) / etapeNumero(numero).force);
}

// Ne garde que les ressources qui existent déjà (les autres arriveront dans leur phase), en nombres entiers.
export function lotConnu(lot) {
  const connues = new Set(listeDesRessources().map((r) => r.id));
  return Object.fromEntries(Object.entries(lot).filter(([id]) => connues.has(id)).map(([id, n]) => [id, Math.floor(n)]).filter(([, n]) => n > 0));
}

function fois(lot, facteur) {
  return Object.fromEntries(Object.entries(lot).map(([id, n]) => [id, n * facteur]));
}

// ----- Membres -----

// Ceux que d'autres activités occupent (sièges des villes) : des fonctions qui renvoient une liste d'uids.
const autresOccupations = [];
export function declarerMembresOccupes(fonction) {
  autresOccupations.push(fonction);
}

// Occupés : dans un donjon (donjons.js), dans le combat d'un joueur de la partie commune (commun.js), ou ailleurs
// (declarerMembresOccupes).
export function membresOccupes() {
  return new Set([...membresAuDonjon(), ...membresEnCombat(), ...autresOccupations.flatMap((fonction) => fonction())]);
}

export function membresLibres() {
  const occupes = membresOccupes();
  return [...partie().heros, ...partie().betes].map((m) => m.uid).filter((uid) => !occupes.has(uid));
}

// Pourquoi on ne peut pas fouiller cette ruine : 'porte', 'etape' (pas la prochaine ruine), 'equipe', 'force', ou null.
export function raisonDeNePasFouiller(numero, uids) {
  if (niveauDe(PORTE) <= 0) return 'porte';
  const etape = etapeNumero(numero);
  if (etape?.type !== 'ruine' || numero !== etapesFranchies() + 1) return 'etape';
  const libres = new Set(membresLibres());
  if (!uids.length || uids.length > donnees().expeditions.membresMax || uids.some((uid) => !libres.has(uid))) return 'equipe';
  return forceDeLEquipe(uids) >= etape.force ? null : 'force';
}

// La ruine est fouillée tout de suite (plus de minuteur) : une heure de son butin, et elle est franchie. Renvoie le butin, ou null.
function fouillerLaRuineIci(numero, uids) {
  if (raisonDeNePasFouiller(numero, uids)) return null;
  const butin = encaisser(lotConnu(etapeNumero(numero).butinParHeure));
  franchir(numero);
  return butin;
}

// ----- Coffre d'exploration -----

function butinDuCoffreParHeure() {
  const etape = etapeNumero(etapesFranchies());
  return etape ? fois(etape.butinParHeure, donnees().coffre.partDuButin) : null;
}

export function contenuDuCoffre() {
  const parHeure = butinDuCoffreParHeure();
  return parHeure ? lotConnu(fois(parHeure, partie().coffre.secondes / SECONDES_PAR_HEURE)) : {};
}

export function secondesDuCoffre() {
  return partie().coffre.secondes;
}

function ouvrirLeCoffreIci() {
  const lot = contenuDuCoffre();
  if (!Object.keys(lot).length) return null;
  const butin = encaisser(lot);
  partie().coffre.secondes = 0;
  emettre('coffre_ouvert', { butin });
  mettreAJourLaBulle();
  return butin;
}

// ----- Temps -----

// Fait avancer le coffre.
function faireAvancer(secondes) {
  if (secondes <= 0 || etapesFranchies() <= 0) return;
  partie().coffre.secondes = Math.min(plafondDuCoffre(), partie().coffre.secondes + secondes);
}

function plafondDuCoffre() {
  return donnees().coffre.plafondHeures * SECONDES_PAR_HEURE;
}

// Une bulle sur la porte quand le coffre s'est assez rempli ; un tap l'ouvre.
function mettreAJourLaBulle() {
  if (secondesDuCoffre() < donnees().coffre.minimumAvantBulleSecondes || niveauDe(PORTE) <= 0) { retirerBulle(PORTE); return; }
  poserBulle(PORTE, 'or', () => {
    // Chez un suiveur, le geste rend ENVOYE (pas de lot) : le message vient alors des effets (relais).
    const lot = ouvrirLeCoffre();
    if (lot && typeof lot === 'object') afficherMessage(ZONE, 'expe.coffre.message', { lot: texteDuLot(lot) });
  });
}

function unTic(secondes) {
  faireAvancer(secondes);
  mettreAJourLaBulle();
}

// ----- Pendant l'absence (phase 7, mission Paulin 3) -----

// Le coffre rattrape le temps de l'absence pas encore rattrapé.
function partieDuCoffre({ aRattraper }) {
  faireAvancer(aRattraper);
  mettreAJourLaBulle();
  return null;
}

// Ce qui attend à la porte des expéditions, une fois tout rattrapé : un coffre plein.
function ceQuiAttendALaPorte() {
  if (niveauDe(PORTE) <= 0) return null;
  const lignes = [];
  const actions = [];
  if (etapesFranchies() > 0 && secondesDuCoffre() >= plafondDuCoffre()) {
    lignes.push(texte(ZONE, 'absence.attente.coffre'));
    actions.push({ id: 'coffre', texte: texte(ZONE, 'absence.action.coffre'), cible: { batiment: PORTE } });
  }
  return lignes.length ? { lignes, actions } : null;
}

export function brancherLesExpeditions(surChaqueTic) {
  surChaqueTic(unTic);
  declarerSectionDAbsence('expeditions', partieDuCoffre);
  declarerSectionDAbsence('attente', ceQuiAttendALaPorte);
}

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque geste passe par agir (socle/effets/gestes.js) : joué
// ici en solo et chez le meneur, envoyé au meneur chez un suiveur. -----

export function fouillerLaRuine(...args) {
  return faireUnGeste('guerre.fouillerLaRuine', ...args);
}
declarerUnGeste('guerre.fouillerLaRuine', fouillerLaRuineIci, { raison: refusDuGeste });

export function ouvrirLeCoffre(...args) {
  return faireUnGeste('guerre.ouvrirLeCoffre', ...args);
}
declarerUnGeste('guerre.ouvrirLeCoffre', ouvrirLeCoffreIci, { raison: refusDuGeste });
