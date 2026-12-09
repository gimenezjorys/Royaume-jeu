// L'atelier du tycoon : ce que font les postes de la pièce toute faite « production » (socle/rendu) pour
// un bâtiment du tycoon. V4-J4 : dans la pièce, plus rien ne se fait au bouton (la boucle de rythme.js : la pile de la
// sortie, le travail à l'établi, l'apport tout seul) ; restent ici l'entrée, le bonus, et les gestes pour qui les appelle. Apporter remplit son rayon depuis le stock, récolter fait entrer sa réserve dans le stock,
// travailler donne le bonus de travail à la main. Un bâtiment n'a qu'à écrire « interieur »: "production" dans sa fiche.
// Ces gestes sont faits à la main : recolte_faite et mise_en_vente le disent (source 'main').

import { declarerAtelier } from '../socle/rendu/rendu.js';
import { ficheActive } from './etat.js';
import { manqueUneMatiere, mettreEnVente, miseEnVentePossible, recoltePossible, recolter } from './production.js';
import { compterUnTravail, partDuBonus, texteDuBonus } from './travail.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

const A_LA_MAIN = 'main';

function aDuContenu(lot) {
  return Object.keys(lot).length > 0;
}

// Chaque geste utile compte comme du travail à la main.
function enTravaillant(idBatiment, geste) {
  const lot = geste(idBatiment);
  if (aDuContenu(lot)) compterUnTravail(idBatiment);
  return lot;
}

// Partie commune (phase 9, mission Romain 9-1) : apporter et récolter à l'atelier sont chacun une action (le travail
// à la main compte dedans).
declarerGeste('tycoon.atelierApporter', (id) => enTravaillant(id, () => mettreEnVente(id, A_LA_MAIN)), { unique: true });
declarerGeste('tycoon.atelierRecolter', (id) => enTravaillant(id, () => recolter(id, A_LA_MAIN)), { unique: true });

declarerAtelier('tycoon', {
  aUneEntree: (id) => Boolean(ficheActive(id).consommationDeBase),
  aApporter: (id) => aDuContenu(miseEnVentePossible(id)),
  apporter: (id) => faire('tycoon.atelierApporter', id),
  manqueDeMatieres: (id) => manqueUneMatiere(id),
  aRecolter: (id) => aDuContenu(recoltePossible(id)),
  recolter: (id) => faire('tycoon.atelierRecolter', id),
  travailler: (id) => compterUnTravail(id),
  bonus: (id) => texteDuBonus(id),
  partDuBonus: (id) => partDuBonus(id),
});
