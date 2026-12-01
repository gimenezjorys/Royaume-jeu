// Le bouton Retour du téléphone hors de la ville (V2 FIN, T3 bug 5) : une pièce ou une visite revient à la ville, la
// carte du monde y rentre ; un combat, un donjon ou la ville gardée ignorent Retour (on en sort par leurs boutons).
// L'entrée d'historique est tenue par socle/interface (panneaux.js), comme celle d'une fenêtre.

import { entrerDansUneScene, sortirDeLaScene } from '../interface/panneaux.js';
import { CLE_COMBAT, CLE_DONJON, CLE_INTERIEUR, CLE_MONDE, CLE_VILLE_GARDEE, CLE_VISITE, CLE_VUE_VILLE } from './jeu.js';

function auRetour(scene) {
  const cle = scene.scene.key;
  if (cle === CLE_INTERIEUR) return () => scene.sortir();
  if (cle === CLE_MONDE) return () => scene.rentrer();
  if (cle === CLE_VISITE) return () => scene.scene.start(CLE_VUE_VILLE);
  const ignorer = () => { if (scene.scene.isActive()) entrerDansUneScene(ignorer); };
  return ignorer;
}

// Branché une fois, quand le jeu est prêt (jeu.js).
export function brancherLeRetour(jeu) {
  for (const scene of jeu.scene.scenes) {
    const cle = scene.scene.key;
    if (cle === CLE_VUE_VILLE) scene.events.on('create', sortirDeLaScene);
    else if ([CLE_INTERIEUR, CLE_MONDE, CLE_VISITE, CLE_COMBAT, CLE_DONJON, CLE_VILLE_GARDEE].includes(cle)) {
      scene.events.on('create', () => entrerDansUneScene(auRetour(scene)));
    }
  }
}
