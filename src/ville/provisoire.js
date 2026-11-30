// Versions provisoires de noms d'autres voies, absents de main (V1, mission Paulin 3). Chacune se retire quand le vrai
// nom est dans main.

import { partieDe } from '../socle/noyau/noyau.js';
import { quantite, retirer } from '../socle/economie/economie.js';

// Les clés des coffres (mission R4) : un compteur dans l'état des coffres de la ville (etat.ville.coffres.cles).
function cles() {
  return partieDe('ville').coffres.cles;
}

// Les clés gagnées ailleurs (paliers de saison, offres en gemmes) sont dans le stock (cle_commune, cle_rare,
// cle_epique) : elles comptent avec celles du compteur, et partent les premières.
const CLES_DU_STOCK = { commun: 'cle_commune', rare: 'cle_rare', epique: 'cle_epique' };

export function clesPossedees(rarete) {
  return (cles()[rarete] ?? 0) + (CLES_DU_STOCK[rarete] ? quantite(CLES_DU_STOCK[rarete]) : 0);
}

export function utiliserUneCle(rarete) {
  if (clesPossedees(rarete) <= 0) return false;
  if (CLES_DU_STOCK[rarete] && quantite(CLES_DU_STOCK[rarete]) > 0) retirer(CLES_DU_STOCK[rarete], 1);
  else cles()[rarete] -= 1;
  return true;
}

export function ajouterDesCles(rarete, nombre = 1) {
  cles()[rarete] = (cles()[rarete] ?? 0) + nombre;
}

// V1, mission P4 : la guerre n'exporte pas encore declarerMembresOccupes depuis guerre.js (DEMANDE à Jorys A dans
// journal/demandes.md). On le prend dans expeditions.js en attendant ; à retirer quand guerre.js l'exporte.
export { declarerMembresOccupes } from '../guerre/expeditions.js';
