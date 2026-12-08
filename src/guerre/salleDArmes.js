// La salle d'armes (V3-JA4, décision 11) : les héros les plus hauts du royaume, les meneurs (data/guerre, clé
// salleDArmes.meneurs), fixent le niveau de tous les autres. Le niveau partagé est celui du dernier des meneurs ; un
// héros combat au plus grand de son niveau propre et du niveau partagé. Son niveau propre (heros.niveau, dans l'état)
// n'est jamais changé ici : l'expérience, l'entraînement, les points à placer et le contrôle du serveur le lisent tel quel.
// niveauDeCombat est la seule fonction qui donne le niveau auquel un héros se bat : toute la guerre passe par elle
// (heros.js : statistiquesDuHeros et membre).
// Événement émis : salle_d_armes_montee.

import { emettre, texte } from '../socle/noyau/noyau.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { niveauPartagePur } from './simulation.js';
import { ZONE, donnees, partie } from './etat.js';

function niveauxPropres() {
  return partie().heros.map((h) => h.niveau);
}

// Le niveau partagé : 0 tant que le royaume n'a pas assez de héros pour avoir tous ses meneurs.
export function niveauPartage() {
  return niveauPartagePur(donnees(), niveauxPropres());
}

// Les meneurs, du plus haut au moins haut (à niveau égal, le plus ancien d'abord) : [uid].
export function meneurs() {
  const { meneurs: combien } = donnees().salleDArmes;
  const heros = partie().heros;
  if (heros.length < combien) return [];
  return heros.map((h, rang) => ({ h, rang })).sort((a, b) => b.h.niveau - a.h.niveau || a.rang - b.rang).slice(0, combien).map(({ h }) => h.uid);
}

// Le niveau auquel ce héros de la partie combat.
export function niveauDeCombat(heros) {
  return Math.max(heros.niveau, niveauPartage());
}

// Vrai si la salle d'armes porte ce héros plus haut que son niveau propre.
export function estPorte(heros) {
  return niveauDeCombat(heros) > heros.niveau;
}

export function nombreDePortes() {
  return partie().heros.filter(estPorte).length;
}

// Ce que serait le niveau partagé si ce héros gagnait un niveau : sert à montrer l'effet avant de payer.
export function niveauPartageAvecUnNiveauDePlus(uid) {
  return niveauPartagePur(donnees(), partie().heros.map((h) => h.niveau + (h.uid === uid ? 1 : 0)));
}

// À appeler après un niveau gagné, avec le niveau partagé d'avant : si la salle d'armes est montée, le dit.
export function annoncerLaSalleDArmes(avant) {
  const niveau = niveauPartage();
  const portes = nombreDePortes();
  if (niveau <= avant || !portes) return;
  emettre('salle_d_armes_montee', { niveau, portes });
  afficherMessage(ZONE, 'salle.montee', { n: niveau, portes });
}

// À appeler quand un héros arrive : s'il est porté tout de suite, le dit.
export function annoncerLArrivee(heros) {
  if (estPorte(heros)) afficherMessage(ZONE, 'salle.accueil', { nom: texte(ZONE, `heros.${heros.id}.nom`), n: niveauDeCombat(heros) });
}
