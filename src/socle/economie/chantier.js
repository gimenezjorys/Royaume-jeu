// Amélioration d'un bâtiment, la même pour tous les domaines : on paie le coût, un chantier dure un temps de jeu,
// puis le niveau monte. Chaque domaine appelle ces fonctions avec la fiche et l'état de SON bâtiment
// ({ niveau, chantier }) : l'économie ne touche pas à l'état des autres zones d'elle-même.
// Un niveau acquis ne se perd jamais.

import { coutDuNiveau, dureeDuNiveau } from './formules.js';
import { payer, peutPayer } from './stock.js';

// Pourquoi l'amélioration est impossible : 'niveau_max', 'chantier', 'cout', ou null si elle est possible.
export function raisonDuRefus(fiche, batiment) {
  if (batiment.niveau >= fiche.niveauMax) return 'niveau_max';
  if (batiment.chantier) return 'chantier';
  if (!peutPayer(coutDuNiveau(fiche, batiment.niveau + 1))) return 'cout';
  return null;
}

// Paie et ouvre le chantier vers le niveau suivant. Renvoie faux, sans rien changer, si c'est impossible.
export function lancerChantier(fiche, batiment) {
  if (raisonDuRefus(fiche, batiment)) return false;
  const niveau = batiment.niveau + 1;
  payer(coutDuNiveau(fiche, niveau));
  const duree = dureeDuNiveau(fiche, niveau);
  batiment.chantier = { niveau, duree, reste: duree };
  return true;
}

// Fait avancer le chantier de quelques secondes de jeu. Renvoie vrai au moment où le niveau est atteint.
export function avancerChantier(batiment, secondes) {
  if (!batiment.chantier) return false;
  batiment.chantier.reste -= secondes;
  if (batiment.chantier.reste > 0) return false;
  batiment.niveau = batiment.chantier.niveau;
  batiment.chantier = null;
  return true;
}

// Retire des secondes au chantier (accélérateur, gemmes ; phase 8) sans le finir ici : s'il ne reste plus rien, le
// prochain tic du domaine le termine par avancerChantier, avec les mêmes événements qu'un chantier fini normalement.
// Renvoie les secondes vraiment retirées.
export function accelererChantier(batiment, secondes) {
  if (!batiment.chantier || !(secondes > 0)) return 0;
  const retire = Math.min(batiment.chantier.reste, secondes);
  batiment.chantier.reste -= retire;
  return retire;
}
