// L'entrée dans une pièce et la sortie (V2, mission G2) : au tap sur un bâtiment, la caméra de la ville plonge vers sa
// porte et l'écran passe au noir ; la pièce s'ouvre en fondu (interieur.js). À la sortie, la même chose à l'envers : la
// ville s'ouvre serrée sur la porte et recule jusqu'à la vue d'avant. Moins d'une seconde en tout ; rien avec « Effets
// réduits ». Réglages : data/socle/rendu, clé interieur.perspective.transition.

import { reglagesDeLaPerspective } from './perspective.js';
import { effetsReduits } from './ambiance.js';

let vueDAvant = null; // { idBatiment, x, y } : le centre de la vue de la ville avant la plongée

function reglages() {
  return reglagesDeLaPerspective().transition;
}

// La porte d'un bâtiment de la ville (le bas de son image), en px du monde ; null s'il n'est pas dessiné.
function porteDu(ville, idBatiment) {
  const image = ville.images?.get(idBatiment);
  return image ? { x: image.x, y: image.y + image.displayHeight * (1 - image.originY) } : null;
}

// La caméra de la ville plonge vers la porte du bâtiment, puis suite() ouvre la pièce.
export function plongerVers(ville, idBatiment, suite) {
  const porte = porteDu(ville, idBatiment);
  if (!porte || effetsReduits()) {
    suite();
    return;
  }
  const { plongeeMs, fonduMs, zoomFacteur } = reglages();
  const camera = ville.cameras.main;
  vueDAvant = { idBatiment, x: camera.scrollX + camera.width / 2, y: camera.scrollY + camera.height / 2 };
  camera.pan(porte.x, porte.y, plongeeMs, 'Sine.easeIn');
  camera.zoomTo(camera.zoom * zoomFacteur, plongeeMs, 'Sine.easeIn');
  ville.time.delayedCall(Math.max(0, plongeeMs - fonduMs), () => camera.fadeOut(fonduMs, 0, 0, 0));
  ville.time.delayedCall(plongeeMs, suite);
}

// À la sortie : dès que la ville est recréée, sa caméra part serrée sur la porte et revient à la vue d'avant.
export function ressortirDe(ville, idBatiment) {
  if (effetsReduits()) return;
  ville.events.once('create', () => {
    const porte = porteDu(ville, idBatiment);
    if (!porte) return;
    const { retourMs, fonduMs, zoomFacteur } = reglages();
    const camera = ville.cameras.main;
    const zoom = camera.zoom;
    const retour = vueDAvant?.idBatiment === idBatiment ? vueDAvant : { x: camera.scrollX + camera.width / 2, y: camera.scrollY + camera.height / 2 };
    vueDAvant = null;
    camera.setZoom(zoom * zoomFacteur).centerOn(porte.x, porte.y);
    camera.zoomTo(zoom, retourMs, 'Sine.easeOut');
    camera.pan(retour.x, retour.y, retourMs, 'Sine.easeOut');
    camera.fadeIn(fonduMs, 0, 0, 0);
  });
}
