// Les gestes du joueur dans une partie commune (phase 9, mission Romain 9-1) : chaque geste du tycoon et de l'économie
// qui change l'état devient une action déclarée (declarerAction) et passe par agir. En solo et chez le meneur, l'action
// se joue tout de suite et son résultat est rendu tout de suite (les appels d'aujourd'hui ne changent pas) ; chez un
// suiveur, elle part au meneur, qui la joue et renvoie le nouvel état (etat_synchronise) ou la refuse (action_refusee,
// avec le texte de la raison). Les arguments d'un geste sont des données simples (textes, nombres, lots).
// Les registres sont rangés sur des fonctions : un domaine peut déclarer un geste pendant un cycle d'imports.

import { agir, declarerAction, ecouter, jeMene } from '../noyau/noyau.js';

const ENVOYE = true; // ce que rend un geste parti au meneur : il est en route (le refus arrive par action_refusee)

function joues() {
  if (!joues.resultats) joues.resultats = new Map(); // nom → résultat du geste joué ici, à l'instant
  return joues.resultats;
}

// Les gestes déclarés « unique » : chez un suiveur, le même geste (mêmes arguments) n'est pas renvoyé tant que le
// meneur n'a pas répondu au premier (deux touchers rapides sur Améliorer ne font pas un refus « Travaux en cours »).
function uniques() {
  if (!uniques.noms) uniques.noms = new Set();
  return uniques.noms;
}

// Les gestes partis au meneur qui attendent sa réponse (chez un suiveur) : leurs clés.
function enRoute() {
  if (!enRoute.cles) enRoute.cles = new Set();
  return enRoute.cles;
}

// Un geste qui rend faux, null ou rien n'a pas eu lieu.
function rien(valeur) {
  return valeur === false || valeur === null || valeur === undefined;
}

// Déclare un geste : jouer(...args) fait le geste sur ce téléphone (chez le meneur) et rend son résultat ; un geste qui n'a
// pas eu lieu (rien, ou refus(valeur) vrai : une vente de 0) est refusé, avec raison(...args) (texte, lue avant de jouer,
// facultative) ; unique : voir uniques().
export function declarerGeste(nom, jouer, { raison = null, unique = false, refus = rien } = {}) {
  if (unique) uniques().add(nom);
  else uniques().delete(nom);
  declarerAction(nom, (donnees) => {
    const args = donnees?.args ?? [];
    const pourquoi = raison ? raison(...args) : null;
    const valeur = jouer(...args);
    joues().set(nom, valeur);
    return refus(valeur) ? { ok: false, raison: pourquoi || null } : { ok: true, valeur };
  });
}

// Envoie le geste ; s'il s'est joué ici (solo, meneur), rend { ici: true, valeur } ; sinon { ici: false, promesse }, et
// la clé reste « en route » jusqu'à la réponse.
function envoyer(nom, args, cle) {
  joues().delete(nom);
  const promesse = agir(nom, { args });
  if (joues().has(nom)) {
    const valeur = joues().get(nom);
    joues().delete(nom);
    return { ici: true, valeur };
  }
  enRoute().add(cle);
  const fin = Promise.resolve(promesse).catch(() => ({ ok: false })).finally(() => enRoute().delete(cle));
  return { ici: false, promesse: fin };
}

// Fait le geste : rend son résultat quand il s'est joué ici (solo, meneur), ENVOYE quand il est parti au meneur (ou
// qu'un geste unique identique y est déjà en route).
export function faire(nom, ...args) {
  const cle = `${nom}|${JSON.stringify(args)}`;
  if (!jeMene() && uniques().has(nom) && enRoute().has(cle)) return ENVOYE;
  const envoi = envoyer(nom, args, cle);
  return envoi.ici ? envoi.valeur : ENVOYE;
}

// Fait le geste et rend une promesse de son résultat (la valeur, ou null s'il est refusé) : pour ce qui ne se décide
// qu'avec la réponse (le blé déposé au grenier quitte les mains une fois entré dans le stock commun). Tant que le même
// geste (même poste, premier argument texte) attend sa réponse, il n'est pas refait : la promesse rend null (sinon, le blé
// encore dans les mains serait déposé deux fois).
export function faireEtAttendre(nom, ...args) {
  const cle = typeof args[0] === 'string' ? `${nom}|${args[0]}` : nom;
  if (!jeMene() && enRoute().has(cle)) return Promise.resolve(null);
  const envoi = envoyer(nom, args, cle);
  if (envoi.ici) return Promise.resolve(envoi.valeur === false ? null : envoi.valeur ?? null);
  return envoi.promesse.then((r) => (r?.ok ? r.valeur ?? true : null));
}

// Vrai sur le téléphone qui fait avancer la partie (solo, meneur).
export { jeMene };

// Appelle fonction({ complet, zones }) chaque fois que l'état du meneur arrive (etat_synchronise) : chez un suiveur,
// l'horloge ne tourne pas, ce qui se redessinait à chaque tic se redessine alors. zones (facultatif) : seulement quand
// l'une d'elles a changé (ou que l'état est complet). Renvoie de quoi arrêter.
export function apresSynchro(fonction, zones = null) {
  return ecouter('etat_synchronise', (donnees = {}) => {
    if (zones && !donnees.complet && !donnees.zones?.some((zone) => zones.includes(zone))) return;
    fonction(donnees);
  });
}
