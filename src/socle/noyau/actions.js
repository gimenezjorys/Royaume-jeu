// Les actions du joueur (phase 9, mission Paulin 9-1 ; contrat commun, docs/missions/phase9/README.md). Une zone déclare
// chaque geste qui change l'état (declarerAction) et le fait par agir. En solo, en entraînement et chez le meneur,
// l'action se joue tout de suite, avant qu'agir ne rende la main ; chez un suiveur, elle part au meneur (commune.js),
// qui la joue dans l'ordre d'arrivée et répond. Tout échec chez un suiveur émet action_refusee (le geste a déjà rendu
// la main) ; un refus joué sur place n'émet rien (la zone le montre déjà, comme en solo).
// Les registres sont rangés sur des fonctions (déclarées avant tout) : une zone peut déclarer une action pendant un cycle
// d'imports, avant que ce fichier ait fini de s'évaluer.
// Phase 9, mission Paulin 9-2 : gesteCommun (une fonction de zone rendue jouable par agir, son résultat tout de suite en
// solo) et auteurDeLAction (qui fait l'action en train de se jouer).

import { emettre } from './diffusion.js';
import { texte } from './donnees.js';
import { noter } from './journal.js';
import { jeMene, moiDansLaCommune } from './meneur.js';

const ZONE = 'socle/noyau';

function registre() {
  if (!registre.actions) registre.actions = new Map();
  return registre.actions;
}

// Les actions qui peuvent se jouer chez un meneur dont la partie n'a pas encore démarré (création de son personnage).
function avantLeDemarrage() {
  if (!avantLeDemarrage.noms) avantLeDemarrage.noms = new Set();
  return avantLeDemarrage.noms;
}

// Ce que commune.js branche ici : l'envoi d'une action au meneur (chez un suiveur).
function branchements() {
  if (!branchements.liste) branchements.liste = { envoi: null };
  return branchements.liste;
}

// Une zone déclare une action du joueur : jouer(donnees, auteur) change l'état et renvoie { ok } ou { ok: false, raison }
// (raison : texte prêt à montrer). auteur : null en solo et en entraînement, le pseudo du joueur dans une partie commune.
// options.avantLeDemarrage : l'action ne touche que l'état de sa zone, sans rien attendre du jeu démarré ; chez un meneur
// qui crée encore son personnage, elle se joue quand même (les autres sont refusées tant qu'il n'a pas commencé).
export function declarerAction(nom, jouer, { avantLeDemarrage: avant = false } = {}) {
  registre().set(nom, jouer);
  if (avant) avantLeDemarrage().add(nom);
  else avantLeDemarrage().delete(nom);
}

// Vrai si l'action peut se jouer avant que la partie ait démarré chez le meneur (commune.js).
export function jouableAvantLeDemarrage(nom) {
  return avantLeDemarrage().has(nom);
}

// Le refus d'une action inconnue (un meneur d'une version plus ancienne ne la connaît pas : risque 13 de la conception).
function inconnue(nom) {
  return { ok: false, raison: texte(ZONE, 'commune.raison.inconnue', { nom }) };
}

// Qui fait l'action en train de se jouer sur ce téléphone (rangé sur une fonction, comme les registres).
function enCours() {
  if (!enCours.pile) enCours.pile = [];
  return enCours.pile;
}

// Le pseudo du joueur dont l'action se joue en ce moment sur ce téléphone : le sien chez le meneur pour ses propres gestes,
// celui d'un autre pour une action reçue ; null hors d'une action, et en solo (phase 9, Paulin 9-2 ; demandé par Jorys 9-1).
export function auteurDeLAction() {
  const pile = enCours();
  return pile.length ? pile[pile.length - 1] : null;
}

// Joue l'action sur ce téléphone. Rend { ok, raison, valeur } ; une erreur de la zone devient un refus (et est notée).
export function jouerIci(nom, donnees, auteur) {
  const jouer = registre().get(nom);
  if (!jouer) return inconnue(nom);
  enCours().push(auteur ?? null);
  try {
    const resultat = jouer(donnees ?? {}, auteur ?? null);
    if (!resultat || typeof resultat !== 'object') return { ok: resultat !== false, raison: null };
    return { ...resultat, ok: resultat.ok !== false, raison: resultat.raison ?? null };
  } catch (erreur) {
    noter('action en erreur', `${nom} : ${erreur?.message ?? String(erreur)}`);
    return { ok: false, raison: texte(ZONE, 'commune.raison.erreur') };
  } finally {
    enCours().pop();
  }
}

// Le joueur fait une action. Renvoie une promesse { ok, raison, valeur }. Synchrone en solo et chez le meneur : jouer est
// appelé avant qu'agir ne rende la main (socle/economie/gestes.js en dépend). Chez le meneur, l'état changé part aux
// autres au tour suivant de communes.etatMs (commune.js compare les zones).
export function agir(nom, donnees = {}) {
  if (jeMene()) return Promise.resolve(registre().has(nom) ? jouerIci(nom, donnees, moiDansLaCommune()) : inconnue(nom));
  if (!registre().has(nom)) return Promise.resolve(refuser(nom, inconnue(nom)));
  const envoi = branchements().envoi;
  if (!envoi) return Promise.resolve(refuser(nom, { ok: false, raison: texte(ZONE, 'commune.raison.hors_ligne') }));
  return envoi(nom, donnees);
}

// Un échec chez un suiveur : la zone a déjà rendu la main, l'interface le dit au joueur.
export function refuser(nom, reponse) {
  emettre('action_refusee', { nom, raison: reponse.raison ?? null });
  return reponse;
}

// commune.js : comment une action part au meneur (envoi(nom, donnees) rend la promesse de la réponse).
export function brancherLEnvoiAuMeneur(envoi) {
  branchements().envoi = envoi;
}

// ----- Les gestes (phase 9, mission Paulin 9-2) : une fonction de zone qui change l'état, jouable par agir -----
// Les arguments d'un geste sont des données simples (textes, nombres). En solo et chez le meneur, le geste se joue tout
// de suite et rend ce que rend la fonction, comme avant ; chez un suiveur, il part au meneur et rend vrai (il est en
// route : un refus arrive par action_refusee, le nouvel état par etat_synchronise).

// Ce que rend un geste parti au meneur : il est en route. (Une fonction, pas une constante : un geste peut être déclaré
// pendant un cycle d'imports, avant que ce fichier ait fini de s'évaluer.)
function envoye() {
  return true;
}

function resultats() {
  if (!resultats.liste) resultats.liste = new Map(); // nom → ce que le geste vient de rendre, joué ici
  return resultats.liste;
}

// Les gestes « uniques » partis au meneur qui attendent sa réponse (chez un suiveur) : leurs clés (nom et arguments).
function enRoute() {
  if (!enRoute.cles) enRoute.cles = new Set();
  return enRoute.cles;
}

function rien(valeur) {
  return valeur === false || valeur === null || valeur === undefined;
}

// Une valeur simple repart avec la réponse du meneur ; un objet est recopié (sans ce qui ne s'écrit pas en JSON).
function valeurAEnvoyer(valeur) {
  if (['string', 'number', 'boolean'].includes(typeof valeur)) return valeur;
  try {
    return JSON.parse(JSON.stringify(valeur));
  } catch {
    return true;
  }
}

// Envoie le geste ; rend { ici: true, valeur } s'il s'est joué sur ce téléphone, sinon { ici: false, promesse }.
function lancer(nom, args, cle) {
  resultats().delete(nom);
  const promesse = agir(nom, { args });
  if (resultats().has(nom)) {
    const valeur = resultats().get(nom);
    resultats().delete(nom);
    return { ici: true, valeur };
  }
  if (cle) enRoute().add(cle);
  const fin = Promise.resolve(promesse).catch(() => ({ ok: false })).finally(() => { if (cle) enRoute().delete(cle); });
  return { ici: false, promesse: fin };
}

// Déclare le geste nom et rend la fonction qui le fait. jouer(...args) le fait sur ce téléphone (solo, meneur) ; faux,
// null ou rien : il n'a pas eu lieu, et raison(...args) (lue avant de jouer, facultative) dit pourquoi en texte.
// unique : chez un suiveur, le même geste avec les mêmes arguments n'est pas renvoyé tant que le meneur n'a pas répondu
// (deux touchers rapides sur Améliorer ne font pas un refus « travaux en cours »). La fonction rendue a aussi
// .attendre(...args) : une promesse de ce que rend le geste (null s'il est refusé), ou la valeur tout de suite s'il s'est
// joué ici (une pièce qui attend la fin d'un nettoyage).
export function gesteCommun(nom, jouer, { raison = null, unique = false } = {}) {
  declarerAction(nom, (donnees) => {
    const args = Array.isArray(donnees?.args) ? donnees.args : [];
    const pourquoi = raison ? raison(...args) : null;
    const valeur = jouer(...args);
    resultats().set(nom, valeur);
    return rien(valeur) ? { ok: false, raison: pourquoi || null } : { ok: true, valeur: valeurAEnvoyer(valeur) };
  });
  const cleDe = (args) => (unique ? `${nom}|${JSON.stringify(args)}` : null);
  const faire = (...args) => {
    const cle = cleDe(args);
    if (cle && !jeMene() && enRoute().has(cle)) return envoye();
    const envoi = lancer(nom, args, cle);
    return envoi.ici ? envoi.valeur : envoye();
  };
  faire.attendre = (...args) => {
    const cle = cleDe(args);
    if (cle && !jeMene() && enRoute().has(cle)) return Promise.resolve(null);
    const envoi = lancer(nom, args, cle);
    if (envoi.ici) return envoi.valeur;
    return envoi.promesse.then((r) => (r?.ok ? r.valeur ?? true : null));
  };
  return faire;
}
