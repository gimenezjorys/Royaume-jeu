// Le jeu Phaser, créé une seule fois dans l'élément #jeu de la page (docs/contrats.md, fichiers communs).
// Le canevas a plus de points que la maquette sur un écran dense : les scènes zooment d'autant et gardent
// leurs coordonnées en px de la maquette (390 de haut, la largeur du moment : format.js). Quand l'écran change de
// taille (ecran_redimensionne), le canevas prend la nouvelle taille à la densité du moment (Scale.FIT dans #ecran,
// qui a la même forme) et chaque scène ouverte se recadre par sa méthode redimensionner(), si elle en a une.

import { ecouter, lireDonnees } from '../noyau/noyau.js';
import { preference } from '../noyau/preferences.js';
import { ecran as formatDeLEcran } from './format.js';
import { PALETTE } from './palette.js';
import { brancherLesPointeurs } from './pointeurs.js';
import { brancherLeRetour } from './retour.js';

const ZONE = 'socle/rendu';

// Les clés des scènes, ici pour que chaque scène puisse ouvrir l'autre. La carte du monde et celle des villes ne sont
// plus des scènes : elles sont dans la vue ville, au-delà des remparts (phase 7, mission Romain 3).
export const CLE_VUE_VILLE = 'vue-ville';
export const CLE_INTERIEUR = 'interieur';
export const CLE_DONJON = 'donjon';
export const CLE_COMBAT = 'combat';
export const CLE_VILLE_GARDEE = 'ville-gardee';
export const CLE_MONDE = 'monde'; // la carte du monde, une scène à part depuis la V1 (mission Romain 5)
export const CLE_VISITE = 'visite'; // le village d'un autre joueur, en lecture seule (V2, mission M ; visite.js)

let jeu = null;

// Nombre de points réels du canevas par px de la maquette.
export function densite() {
  return Math.max(1, Math.min(window.devicePixelRatio || 1, lireDonnees(ZONE).affichage.densiteMax));
}

// Adresse d'un fichier du dépôt (assets/…), valable quelle que soit la page qui charge le jeu.
export function adresse(chemin) {
  return new URL(`../../../${chemin}`, import.meta.url).href;
}

// Charge une image dans la scène sous cette clé (phase 8, DEMANDE de Jorys 8) : un SVG à la taille voulue (taille en px
// réels), toute autre image (une adresse data: aussi) (WebP, PNG du registre d'images) telle quelle. Rien si la clé existe déjà.
export function chargerUneImage(scene, cle, chemin, taille) {
  if (scene.textures.exists(cle)) return;
  // Une adresse data: d'image SVG (l'ancien dessin) ou d'une autre image (le corps recoloré en WebP, V2 FIN) : lue comme
  // un SVG, un WebP faisait planter le chargeur de Phaser et arrêtait la boucle du jeu (tutoriel bloqué au combat 2).
  if (chemin.startsWith('data:image/svg')) scene.load.svg(cle, chemin, { width: taille, height: taille });
  else if (chemin.startsWith('data:')) scene.load.image(cle, chemin);
  else if (/\.svg$/i.test(chemin)) scene.load.svg(cle, adresse(chemin), { width: taille, height: taille });
  else scene.load.image(cle, adresse(chemin));
}

// Crée le jeu au premier appel, avec ses scènes ; renvoie toujours le même ensuite.
export function leJeu(scenes) {
  if (jeu) return jeu;
  const ecran = formatDeLEcran();
  jeu = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'jeu',
    width: Math.round(ecran.largeur * densite()),
    height: Math.round(ecran.hauteur * densite()),
    backgroundColor: PALETTE.herbe,
    banner: false,
    input: { activePointers: 2 },
    // Économie de batterie (Paramètres) : le jeu se dessine images.economie fois par seconde au lieu de suivre l'écran.
    ...(preference('economie', false) ? { fps: { limit: lireDonnees(ZONE).affichage.imagesEnEconomie } } : {}),
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: scenes,
  });
  ecouter('ecran_redimensionne', redimensionner);
  jeu.events.once('ready', rendreLesImagesDesScenes);
  jeu.events.once('ready', () => brancherLeRetour(jeu));
  brancherLesPointeurs(jeu);
  return jeu;
}

// La mémoire d'un téléphone est comptée (arrêts du jeu sur iPhone, 29 nov. 2026) : une scène autre que la ville rend,
// en se fermant, les images qu'elle a chargées (fonds de combat, pièces, combattants…). Une seule scène est ouverte à
// la fois : ce qui n'existait pas à son ouverture est à elle. Elles se rechargent depuis le cache du navigateur à la
// prochaine ouverture. Les textures faites en code (textes, canevas) ne sont pas touchées : leur objet les retire.
function rendreLesImagesDesScenes() {
  for (const scene of jeu.scene.scenes) {
    if (scene.scene.key === CLE_VUE_VILLE) continue;
    let avant = null;
    scene.events.on('start', () => { avant = new Set(jeu.textures.getTextureKeys()); });
    scene.events.on('shutdown', () => {
      if (!avant) return;
      for (const cle of jeu.textures.getTextureKeys()) {
        if (avant.has(cle)) continue;
        if (jeu.textures.get(cle).source[0]?.image instanceof HTMLImageElement) jeu.textures.remove(cle);
      }
      avant = null;
    });
  }
}

// Le canevas à la taille de l'écran du moment ; les scènes ouvertes suivent (la caméra d'une scène qui couvre tout
// l'écran est déjà mise à la nouvelle taille par Phaser). #ecran a déjà sa nouvelle taille : Phaser la relit d'abord,
// sinon Scale.FIT ajusterait le canevas à l'ancienne.
function redimensionner({ largeur, hauteur }) {
  if (!jeu.isBooted) return;
  jeu.scale.getParentBounds();
  jeu.scale.setGameSize(Math.round(largeur * densite()), Math.round(hauteur * densite()));
  for (const scene of jeu.scene.getScenes(true)) scene.redimensionner?.();
}
