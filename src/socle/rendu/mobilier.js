// Le mobilier d'une pièce en perspective suit le niveau (V2, mission G2) : à chaque palier (1, 4, 7, 10), des objets en
// plus. La pièce les liste (clé mobilier de la pièce, données de sa zone) : { image (id du registre, meuble-<nom>), forme
// (le dessin en code tant que l'image n'existe pas : caisse, sac, tonneau, plante, outil, foin, pots), case
// ([colonne, ligne], réelles, hors de la grille le long d'un mur : un meuble ne bloque aucune case), palier, taille (en
// cases, 1 par défaut) }. Un bâtiment qui monte d'un palier pendant qu'on est dedans : les objets apparaissent avec le
// rebond des améliorations et un éclat.

import { imageDe } from '../effets/effets.js';
import { depuisLaMaquette, eclater } from '../effets/sensations.js';
import { dessinerObjet } from './decorInterieur.js';
import { palierDuNiveau } from './perspective.js';

// Les images de mobilier qui existent au registre : à charger.
export function imagesDuMobilier(piece) {
  return (piece.mobilier ?? []).map((meuble) => imageDe(meuble.image, null)).filter(Boolean);
}

// Pose le mobilier du niveau. reglages : { casePx, rebondMs }. Renvoie { mettreAJour(niveau) }.
export function creerMobilier(scene, piece, niveau, { casePx, rebondMs }) {
  const poses = new Map(); // rang dans la liste → objet posé

  function poser(meuble, avecRebond) {
    const [colonne, ligne] = meuble.case;
    const pied = scene.depuisLaGrille(colonne, ligne);
    const taille = casePx * (meuble.taille ?? 1) * scene.echelleA(pied.y);
    const chemin = imageDe(meuble.image, null);
    let objet;
    if (chemin && scene.textures.exists(chemin)) {
      objet = scene.add.image(pied.x, pied.y, chemin).setOrigin(0.5, 0.9);
      objet.setDisplaySize(taille, (taille * objet.frame.height) / objet.frame.width);
    } else {
      objet = scene.add.graphics({ x: pied.x, y: pied.y });
      dessinerObjet(objet, meuble.forme ?? 'caisse', 0, -taille * 0.4, taille);
    }
    objet.setDepth(pied.y);
    if (avecRebond) {
      const { scaleX, scaleY } = objet;
      objet.setScale(scaleX * 0.2, scaleY * 0.2);
      scene.tweens.add({ targets: objet, scaleX, scaleY, duration: rebondMs, ease: 'Back.easeOut' });
      eclater(depuisLaMaquette(scene.versLEcran(pied.x, pied.y - taille / 2)));
    }
    return objet;
  }

  function mettreAJour(nouveauNiveau, avecRebond = true) {
    const palier = palierDuNiveau(nouveauNiveau);
    (piece.mobilier ?? []).forEach((meuble, rang) => {
      if (meuble.palier <= palier && !poses.has(rang)) poses.set(rang, poser(meuble, avecRebond));
    });
  }

  mettreAJour(niveau, false);
  return { mettreAJour };
}
