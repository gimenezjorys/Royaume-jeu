// Les gestes de la guerre et de la progression dans une partie commune (phase 9, mission Jorys 9-1) : chaque geste qui
// change l'état est une action déclarée du noyau (declarerAction) et passe par agir. En solo et chez le meneur, il se joue
// tout de suite et rend son résultat comme avant ; chez un suiveur, il part au meneur (rend ENVOYE) et l'état revient
// avec etat_synchronise (un refus : action_refusee, avec la raison). Le geste se joue en disant son auteur (avecLAuteur) :
// ses effets sont pour lui (relais.js). Même forme que declarerGeste et faire de socle/economie (Romain 9-1).
// Ce fichier n'importe que le noyau et auteurs.js : la guerre et la progression l'importent directement, sans cycle.

import { agir, declarerAction, jeMene } from '../noyau/noyau.js';
import { auteurDuGeste, avecLAuteur } from './auteurs.js';

const ENVOYE = true;

function joues() {
  if (!joues.resultats) joues.resultats = new Map(); // nom → résultat du geste joué ici, à l'instant
  return joues.resultats;
}

// Une valeur simple part avec la réponse du meneur ; un objet (un combat, une liste) reste ici.
function valeurAEnvoyer(valeur) {
  if (valeur === null || ['string', 'number', 'boolean'].includes(typeof valeur)) return valeur;
  try {
    return JSON.parse(JSON.stringify(valeur));
  } catch {
    return true;
  }
}

// Les registres sont rangés sur des fonctions : un module peut déclarer un geste pendant un cycle d'imports.
function jeux() {
  if (!jeux.liste) jeux.liste = new Map(); // nom → jouer
  return jeux.liste;
}

// Déclare un geste : jouer(...args) le fait sur ce téléphone (solo, meneur) et rend son résultat ; faux, null ou rien est
// un refus, dit par raison(...args) (un texte), facultative.
export function declarerUnGeste(nom, jouer, { raison = null } = {}) {
  jeux().set(nom, jouer);
  declarerAction(nom, (donnees, auteur) => {
    const args = Array.isArray(donnees?.args) ? donnees.args : [];
    const valeur = avecLAuteur(auteur, () => jouer(...args));
    joues().set(nom, valeur);
    if (valeur === false || valeur === null || valeur === undefined) return { ok: false, raison: raison ? raison(...args) : null };
    return { ok: true, valeur: valeurAEnvoyer(valeur) };
  });
}

// Fait le geste : rend son résultat quand il s'est joué ici, ENVOYE quand il est parti au meneur. Appelé pendant l'action
// d'un joueur (chez le meneur), il se joue tout de suite et garde l'auteur de cette action.
export function faireUnGeste(nom, ...args) {
  if (jeMene() && auteurDuGeste() !== null && jeux().has(nom)) return jeux().get(nom)(...args);
  joues().delete(nom);
  const promesse = agir(nom, { args });
  if (joues().has(nom)) {
    const valeur = joues().get(nom);
    joues().delete(nom);
    return valeur;
  }
  promesse?.catch?.(() => {});
  return ENVOYE;
}
