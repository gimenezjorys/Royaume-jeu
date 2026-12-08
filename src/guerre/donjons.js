// Donjons jouables (document §3.4, B9 : recommandation A, expéditions puis donjons) : une équipe descend les étages d'un donjon
// de la carte ; chaque étage est un combat auto (combat.js) et la vie restante passe d'un étage à l'autre. Après chaque étage
// gagné, on choisit un bonus parmi trois, valable jusqu'à la sortie. Au bout du dernier étage, le donjon est franchi et rapporte
// son butin final. Sortir ou perdre garde le butin déjà gagné : rien n'est jamais perdu.
// Réglages : data/guerre/equilibrage.json, clés donjons (bonus) et carte (étapes de type donjon : etages, butinFinal).
// La descente est sauvegardée (V3, mission JA1 : etat.guerre.descente) : un rechargement la retrouve à l'étage en cours (le
// combat de l'étage, lui, recommence à son début). En partie commune, elle reste en mémoire sur ce téléphone.
// Le personnage qui marche d'une salle à l'autre est celui de socle/rendu.
// Événements émis : donjon_entre, donjon_etage_gagne, donjon_bonus_choisi, donjon_termine.
// Phase 9 (mission Jorys 9-1, partie commune) : la descente se joue sur le téléphone de celui qui y entre ; ses membres
// sont marqués « en combat » pour tous jusqu'à la sortie (sa clé, commun.js). Le butin des étages arrive au meneur avec
// le résultat de chaque combat ; le butin final et l'étape franchie, par l'action guerre.donjon.fin.

import { agir, declarerAction, ecouter, emettre, jeMene } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { avecLAuteur } from '../socle/effets/auteurs.js';
import { donnees, partie } from './etat.js';
import { membre } from './heros.js';
import { estDebloque } from '../ville/ville.js';
import { etapeNumero, etapes, etapesFranchies, franchir, lotConnu, membresOccupes } from './expeditions.js';
import { combatEnCours, commencerCombatDeDonjon, finirLaMarque, viesRestantes } from './combat.js';
import { enCommune, moi, noterUnCombatLocal, nouvelleCle, oublierUnCombatLocal } from './commun.js';

let descenteLocale = null;

// La descente de ce téléphone : dans la partie, ou en mémoire en partie commune (l'état reçu du meneur l'écraserait).
function lire() {
  return enCommune() ? descenteLocale : partie().descente ?? null;
}

function poser(valeur) {
  if (enCommune()) descenteLocale = valeur;
  else partie().descente = valeur;
}

function reglages() {
  return donnees().donjons;
}

export function descenteEnCours() {
  return lire();
}

export function membresAuDonjon() {
  const descente = lire();
  return new Set(descente && descente.phase !== 'termine' ? descente.uids : []);
}

export function ficheDuBonus(id) {
  return reglages().bonus.find((b) => b.id === id) || null;
}

// Les donjons suivent le manoir (décision du 30 nov. 2026 : verrou « donjons » de la grille de la ville). Une partie
// qui a déjà fini un donjon les garde ouverts (D18 : une ancienne partie ne perd rien).
export function donjonsOuverts() {
  return estDebloque('donjons') || etapes().some((etape) => etape.etages && etape.numero <= etapesFranchies());
}

// Pourquoi on ne peut pas entrer : 'manoir' (les donjons ne sont pas encore débloqués), 'etape' (pas un donjon ouvert), 'equipe', 'occupe' (une descente ou un combat en cours), ou null.
export function raisonDeNePasEntrer(numero, uids) {
  const descente = lire();
  const etape = etapeNumero(numero);
  if ((descente && descente.phase !== 'termine') || (combatEnCours() && !combatEnCours().issue)) return 'occupe';
  if (!etape?.etages || numero > etapesFranchies() + 1) return 'etape';
  if (!donjonsOuverts()) return 'manoir';
  const occupes = membresOccupes();
  if (!uids.length || uids.length > donnees().expeditions.membresMax || uids.some((uid) => occupes.has(uid) || !membre(uid))) return 'equipe';
  return null;
}

export function entrerDansLeDonjon(numero, uids) {
  if (raisonDeNePasEntrer(numero, uids)) return null;
  const descente = { etape: numero, uids: [...uids], etage: 0, bonus: [], vies: Object.fromEntries(uids.map((uid) => [uid, 1])), phase: 'salle', propositions: [], butin: {}, issue: null, cle: nouvelleCle() };
  poser(descente);
  marquerLaDescente(descente);
  emettre('donjon_entre', { etape: numero, uids: [...uids] });
  return descente;
}

// Partie commune : l'équipe de la descente est marquée pour tous ; un refus du meneur (un membre pris par un autre
// joueur) la fait ressortir aussitôt, sans rien gagner ni perdre.
function marquerLaDescente(nouvelle) {
  if (!enCommune()) return;
  noterUnCombatLocal(nouvelle.cle);
  const marque = { cle: nouvelle.cle, sorte: 'donjon', etape: nouvelle.etape, uids: [...nouvelle.uids], potions: [] };
  agir('guerre.combat.commencer', marque).then((reponse) => {
    if (!reponse.ok && lire() === nouvelle && lire().phase !== 'termine' && !(combatEnCours() && !combatEnCours().issue)) {
      lire().phase = 'termine';
      lire().issue = 'sortie';
      oublierUnCombatLocal(nouvelle.cle);
      emettre('donjon_termine', { etape: nouvelle.etape, issue: 'sortie', butin: {} });
    }
  });
}

export function etagesDuDonjon() {
  const descente = lire();
  return etapeNumero(descente.etape).etages;
}

// Ce que les bonus choisis font aux statistiques de l'équipe : { attaque, defense, vitesse } (multiplicateurs).
export function modificateurs() {
  const descente = lire();
  const resultat = { attaque: 1, defense: 1, vitesse: 1 };
  for (const id of descente?.bonus || []) {
    const bonus = ficheDuBonus(id);
    if (bonus.type in resultat) resultat[bonus.type] *= 1 + bonus.valeur;
  }
  return resultat;
}

// Lance le combat de l'étage en cours. Renvoie le combat, ou null.
export function combattreLEtage() {
  const descente = lire();
  if (!descente || descente.phase !== 'salle') return null;
  return commencerCombatDeDonjon(descente.etape, descente.uids, etagesDuDonjon()[descente.etage].ennemis, modificateurs(), descente.vies, descente.cle);
}

function ajouterAuButin(lot) {
  const descente = lire();
  for (const [id, n] of Object.entries(lot)) descente.butin[id] = (descente.butin[id] || 0) + n;
}

function partDuButinFinal() {
  const descente = lire();
  return descente.bonus.map(ficheDuBonus).filter((b) => b.type === 'butin').reduce((total, b) => total + b.valeur, 1);
}

function butinFinal(etape, part) {
  return lotConnu(Object.fromEntries(Object.entries(etapeNumero(etape).butinFinal).map(([id, n]) => [id, n * part])));
}

// La fin de la descente. Là où la partie avance, le butin final entre et l'étape est franchie ; chez un suiveur, la fin
// part au meneur (le butin montré est celui du calcul).
function terminer(issue) {
  const descente = lire();
  const { etape, cle } = descente;
  const part = partDuButinFinal();
  if (jeMene()) {
    if (issue === 'victoire') {
      ajouterAuButin(avecLAuteur(moi(), () => encaisser(butinFinal(etape, part))));
      avecLAuteur(moi(), () => franchir(etape));
    }
    if (enCommune()) finirLaMarque(cle);
  } else {
    if (issue === 'victoire') ajouterAuButin(butinFinal(etape, part));
    agir('guerre.donjon.fin', { cle, etape, issue, part });
  }
  oublierUnCombatLocal(cle);
  descente.phase = 'termine';
  descente.issue = issue;
  emettre('donjon_termine', { etape, issue, butin: { ...descente.butin } });
}

// Chez le meneur : la fin de la descente d'un autre joueur (le butin final, l'étape franchie, sa marque retirée).
function finirLaDescenteDUnAutre({ cle, etape, issue, part }, auteur) {
  avecLAuteur(auteur, () => {
    let butin = {};
    if (issue === 'victoire' && etapeNumero(etape)?.etages) {
      butin = encaisser(butinFinal(etape, Math.max(1, Number(part) || 1)));
      franchir(etape);
    }
    finirLaMarque(cle);
    emettre('donjon_termine', { etape, issue, butin, distant: true });
  });
  return { ok: true };
}

// Tire les bonus proposés après un étage : trois différents (bonusProposes), au hasard.
function proposerDesBonus() {
  const descente = lire();
  const melange = [...reglages().bonus].sort(() => Math.random() - 0.5);
  descente.propositions = melange.slice(0, reglages().bonusProposes).map((b) => b.id);
  descente.phase = 'choix';
}

// Quand le combat de l'étage se termine : vie restante, butin, puis bonus à choisir, fin du donjon, ou échec. Seulement
// pour le combat de ce téléphone (pas celui d'un autre joueur, joué chez le meneur : distant).
function apresLeCombat({ issue, butin, sorte, distant }) {
  const descente = lire();
  if (!descente || descente.phase !== 'salle' || distant || sorte !== 'donjon') return;
  descente.vies = viesRestantes();
  ajouterAuButin(butin);
  if (issue !== 'victoire') { terminer('echec'); return; }
  emettre('donjon_etage_gagne', { etape: descente.etape, etage: descente.etage + 1 });
  if (descente.etage + 1 >= etagesDuDonjon().length) terminer('victoire');
  else proposerDesBonus();
}

export function choisirBonus(id) {
  const descente = lire();
  if (!descente || descente.phase !== 'choix' || !descente.propositions.includes(id)) return false;
  const bonus = ficheDuBonus(id);
  if (bonus.type === 'soin') for (const uid of descente.uids) descente.vies[uid] = Math.min(1, (descente.vies[uid] || 0) + bonus.valeur);
  descente.bonus.push(id);
  descente.etage += 1;
  descente.phase = 'salle';
  descente.propositions = [];
  emettre('donjon_bonus_choisi', { etape: descente.etape, bonus: id });
  return true;
}

// Sortir avant la fin : le butin déjà gagné est gardé.
export function sortirDuDonjon() {
  const descente = lire();
  if (!descente || descente.phase === 'termine' || (combatEnCours() && !combatEnCours().issue)) return false;
  terminer('sortie');
  return true;
}

export function oublierLaDescente() {
  if (lire()?.phase === 'termine') poser(null);
}

export function brancherLesDonjons() {
  ecouter('combat_termine', apresLeCombat);
  declarerAction('guerre.donjon.fin', finirLaDescenteDUnAutre);
}
