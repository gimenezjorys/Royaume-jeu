// Potions données aux héros et aux bêtes (écrans d'équipe de socle/interface) : une à la fois par membre, prise dans le
// stock. Elle est bue au début du prochain combat du membre (camp, étage de donjon ou assaut) : la potion de soin
// rend de la vie (au-delà du maximum si le membre est déjà en pleine forme), la potion de force augmente l'attaque.
// Réglages : data/guerre/equilibrage.json, clé potions. État : etat.guerre.potions = { uid: idPotion }.
// Événement émis : potion_bue.

import { emettre } from '../socle/noyau/noyau.js';
import { encaisser, retirer } from '../socle/economie/economie.js';
import { donnees, partie } from './etat.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { refusDuGeste } from './commun.js';

function potions() {
  partie().potions ||= {};
  return partie().potions;
}

export function potionDe(uid) {
  return potions()[uid] ?? null;
}

// Rend au stock la potion du membre. Renvoie faux si le stock n'a plus de place.
function reprendrePotionIci(uid) {
  const actuelle = potionDe(uid);
  if (!actuelle) return true;
  if (!encaisser({ [actuelle]: 1 })[actuelle]) return false;
  delete potions()[uid];
  return true;
}

// Donne une potion du stock au membre (l'ancienne retourne au stock). Renvoie faux si ce n'est pas une potion connue.
function donnerPotionIci(uid, idPotion) {
  if (!donnees().potions?.[idPotion] || !reprendrePotionIci(uid) || !retirer(idPotion, 1)) return false;
  potions()[uid] = idPotion;
  return true;
}

// Au début d'un combat : chaque membre de l'équipe qui a une potion la boit.
export function boireLesPotions(equipe) {
  for (const unite of equipe.filter((u) => u.uid && potionDe(u.uid))) {
    const id = potionDe(unite.uid);
    const effet = donnees().potions[id];
    if (effet.vie) {
      const soin = Math.round(unite.vieMax * effet.vie);
      unite.vie += soin;
      unite.vieMax = Math.max(unite.vieMax, unite.vie);
    }
    const force = effet.force ?? effet.attaque;
    if (force) unite.attaque *= 1 + force;
    if (effet.agilite) unite.vitesse *= 1 + effet.agilite;
    if (effet.defense) unite.defense *= 1 + effet.defense;
    delete potions()[unite.uid];
    emettre('potion_bue', { uid: unite.uid, potion: id });
  }
}

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque geste passe par agir (socle/effets/gestes.js) : joué
// ici en solo et chez le meneur, envoyé au meneur chez un suiveur. -----

export function reprendrePotion(...args) {
  return faireUnGeste('guerre.reprendrePotion', ...args);
}
declarerUnGeste('guerre.reprendrePotion', reprendrePotionIci, { raison: refusDuGeste });

export function donnerPotion(...args) {
  return faireUnGeste('guerre.donnerPotion', ...args);
}
declarerUnGeste('guerre.donnerPotion', donnerPotionIci, { raison: refusDuGeste });
