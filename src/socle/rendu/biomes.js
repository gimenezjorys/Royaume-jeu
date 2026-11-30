// Les biomes (document §6 et question C2) : le sol et les décors d'une ville vue de près. Le royaume est en prairie ;
// une ville gardée prend le biome que les données lui donnent (clé biomes.parVille), sinon celui par défaut.
// Un biome = une fiche dans les données : couleur du sol, couleur des taches, décors (images posées au hasard,
// toujours aux mêmes places pour une même ville). Réglages : data/socle/rendu/equilibrage.json, clé biomes.

import { lireDonnees } from '../noyau/noyau.js';
import { chargerUneImage, densite } from './jeu.js';
import { selonLEcran } from './format.js';
import { PALETTE } from './palette.js';

const ZONE = 'socle/rendu';

function reglages() {
  return selonLEcran(lireDonnees(ZONE).biomes);
}

// Les biomes connus, dans l'ordre des données.
export function listeDesBiomes() {
  return Object.keys(reglages().fiches).filter((id) => !id.startsWith('_'));
}

export function biomeDeLaVille(idVille) {
  const biome = reglages().parVille[idVille];
  return biome && reglages().fiches[biome] ? biome : reglages().parDefaut;
}

function ficheDuBiome(id) {
  return reglages().fiches[id] || reglages().fiches[reglages().parDefaut];
}

// La couleur du sol d'une ville ennemie au-delà des remparts de la ville ; null pour le biome par défaut (l'herbe suffit).
export function solSurLaCarte(idVille) {
  const biome = biomeDeLaVille(idVille);
  return biome === reglages().parDefaut ? null : PALETTE[ficheDuBiome(biome).sol];
}

export function tailleDeLaTacheSurLaCarte() {
  return reglages().tacheSurLaCartePx;
}

function cleDuDecor(chemin) {
  return `decor-${chemin}`;
}

// À appeler dans preload : les images des décors du biome.
export function chargerLeBiome(scene, idBiome) {
  const taille = Math.ceil(reglages().tailleDecorPx * densite() * 1.5);
  for (const { image } of ficheDuBiome(idBiome).decors) {
    chargerUneImage(scene, cleDuDecor(image), image, taille);
  }
}

// Un hasard toujours le même pour une même graine (les décors ne bougent pas d'une visite à l'autre).
export function hasardFixe(graine) {
  let etat = [...String(graine)].reduce((total, lettre) => (total * 31 + lettre.charCodeAt(0)) % 2147483647, 7) || 1;
  return () => {
    etat = (etat * 16807) % 2147483647;
    return etat / 2147483647;
  };
}

// Le sol du biome sur tout l'écran (largeur, hauteur : l'écran du moment) : sa couleur, des taches, puis les décors
// loin de la ville (zoneLibre : ses demi-côtés autour de centreX, le milieu de la ville, et de centreY ; droite : la
// colonne des boutons en paysage, laissée sans décor).
export function dessinerLeSol(scene, idBiome, { largeur, hauteur, centreX = largeur / 2 }, graine = idBiome) {
  const fiche = ficheDuBiome(idBiome);
  const { taches, tailleDecorPx, zoneLibre } = reglages();
  scene.cameras.main.setBackgroundColor(PALETTE[fiche.sol]);
  const hasard = hasardFixe(graine);
  const sol = scene.add.graphics();
  sol.fillStyle(PALETTE[fiche.taches], taches.opacite);
  for (let i = 0; i < taches.nombre; i++) sol.fillEllipse(hasard() * largeur, hasard() * hauteur, taches.largeurPx * (0.6 + hasard()), taches.hauteurPx * (0.6 + hasard()));
  for (const { image, nombre } of fiche.decors) {
    for (let i = 0; i < nombre; i++) {
      const x = hasard() * (largeur - (zoneLibre.droite ?? 0));
      const y = zoneLibre.haut + hasard() * (hauteur - zoneLibre.haut - zoneLibre.bas);
      if (Math.abs(x - centreX) < zoneLibre.demiLargeur && Math.abs(y - zoneLibre.centreY) < zoneLibre.demiHauteur) continue;
      const taille = tailleDecorPx * (0.7 + 0.5 * hasard());
      scene.add.image(x, y, cleDuDecor(image)).setDisplaySize(taille, taille).setDepth(y / 10000);
    }
  }
  return sol;
}

// Au-delà des remparts de la ville (phase 7, mission Romain 3) : la tache du sol d'une ville ennemie d'un autre biome que
// celui par défaut, autour de (x, y) en px du monde : une ellipse de sa couleur (tacheSurLaCartePx), quelques taches plus
// foncées, et decorsSurLaTache décors du biome, toujours aux mêmes places, hors du carré libre (demi-côté) où la ville
// est posée. profondeurDuSol : sous les routes ; profondeur(y) : celle d'un décor posé en y. Rien pour le biome par défaut.
// Les images des décors sont chargées par chargerLeBiome.
export function dessinerUneTache(scene, idVille, { x, y, libre, profondeurDuSol, profondeur }) {
  const biome = biomeDeLaVille(idVille);
  if (biome === reglages().parDefaut) return [];
  const fiche = ficheDuBiome(biome);
  const [largeur, hauteur] = reglages().tacheSurLaCartePx;
  const hasard = hasardFixe(idVille);
  const sol = scene.add.graphics().setDepth(profondeurDuSol);
  sol.fillStyle(PALETTE[fiche.sol], 1).fillEllipse(x, y, largeur, hauteur);
  sol.fillStyle(PALETTE[fiche.taches], reglages().taches.opacite);
  const { largeurPx, hauteurPx } = reglages().taches;
  for (let i = 0; i < reglages().decorsSurLaTache; i++) {
    const angle = hasard() * Math.PI * 2;
    const part = 0.25 + 0.55 * hasard();
    sol.fillEllipse(x + Math.cos(angle) * part * largeur / 2, y + Math.sin(angle) * part * hauteur / 2, largeurPx * (0.5 + hasard() / 2), hauteurPx * (0.5 + hasard() / 2));
  }
  const objets = [sol];
  const images = fiche.decors.map((decor) => decor.image);
  for (let i = 0; images.length && i < reglages().decorsSurLaTache; i++) {
    const angle = hasard() * Math.PI * 2;
    const part = 0.35 + 0.55 * hasard();
    const px = x + Math.cos(angle) * part * largeur / 2;
    const py = y + Math.sin(angle) * part * hauteur / 2;
    if (Math.abs(px - x) < libre && Math.abs(py - y) < libre) continue;
    const taille = reglages().tailleDecorPx * (0.7 + 0.5 * hasard());
    objets.push(scene.add.image(px, py, cleDuDecor(images[i % images.length])).setDisplaySize(taille, taille).setDepth(profondeur(py)));
  }
  return objets;
}
