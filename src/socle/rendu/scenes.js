// Passer d'une scène Phaser à l'autre depuis celle qui est ouverte (ville, donjon, combat, intérieur, ville gardée).
// Une scène ouverte « par-dessus » une autre (combat, donjon) se souvient de celle où revenir.

import { CLE_COMBAT, CLE_DONJON, CLE_INTERIEUR, CLE_MONDE, CLE_VILLE_GARDEE, CLE_VISITE, CLE_VUE_VILLE } from './jeu.js';

const SCENES = [CLE_VUE_VILLE, CLE_DONJON, CLE_COMBAT, CLE_INTERIEUR, CLE_VILLE_GARDEE, CLE_MONDE, CLE_VISITE];

// La clé de la scène ouverte, ou null.
export function sceneOuverte(jeu) {
  if (!jeu.isBooted) return null;
  return SCENES.find((cle) => jeu.scene.isActive(cle)) || null;
}

// Ouvre une scène à la place de celle qui est ouverte (la ville si aucune). Renvoie faux si le jeu n'est pas prêt.
export function allerVers(jeu, cle, donnees = {}) {
  if (!jeu.isBooted) return false;
  const ouverte = sceneOuverte(jeu);
  // Juste après un rechargement, aucune scène n'est encore créée : on attend (l'appelant réessaie plus tard).
  const depuis = jeu.scene.getScene(ouverte || CLE_VUE_VILLE);
  if (!depuis) return false;
  depuis.scene.start(cle, donnees);
  return true;
}
