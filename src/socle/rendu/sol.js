// Le sol en herbe : une tuile répétée, dessinée seulement sur l'écran et qui suit la caméra (ville et carte du monde).
// Une image grande comme le monde (5 700 x 4 300 points pour la ville) dépassait ce qu'un téléphone accepte et arrêtait
// le jeu sur iPhone (29 nov. 2026). Réglages : data/socle/rendu/equilibrage.json, clé ville.sol (image, tuilePx).

import { adresse } from './jeu.js';

export const CLE_SOL = 'sol-de-la-ville';

// À appeler dans preload.
export function chargerLeSol(scene, chemin) {
  if (chemin && !scene.textures.exists(CLE_SOL)) scene.load.image(CLE_SOL, adresse(chemin));
}

// Pose le sol sous tout le reste ; tuilePx : le côté d'une tuile dans le monde. Renvoie l'image (ou null sans tuile).
export function poserLeSolQuiSuit(scene, tuilePx, profondeur) {
  if (!scene.textures.exists(CLE_SOL)) return null;
  const camera = scene.cameras.main;
  const tuile = scene.add.tileSprite(0, 0, camera.width, camera.height, CLE_SOL).setDepth(profondeur);
  const pas = tuilePx / scene.textures.get(CLE_SOL).getSourceImage().width; // px du monde par point de l'image
  const suivre = () => {
    const zoom = camera.zoom;
    if (tuile.width !== camera.width || tuile.height !== camera.height) tuile.setSize(camera.width, camera.height);
    const x = (camera.useBounds ? camera.clampX(camera.scrollX) : camera.scrollX) + camera.width / 2;
    const y = (camera.useBounds ? camera.clampY(camera.scrollY) : camera.scrollY) + camera.height / 2;
    tuile.setPosition(x, y).setScale(1 / zoom).setTileScale(pas * zoom);
    tuile.setTilePosition((x - camera.width / (2 * zoom)) / pas, (y - camera.height / (2 * zoom)) / pas);
  };
  suivre();
  scene.events.on('prerender', suivre);
  scene.events.once('shutdown', () => scene.events.off('prerender', suivre));
  return tuile;
}
