// Les particules en code (V2, G3+) : fumée des cheminées, de la forge et des camps, étincelles du forgeron et des
// chantiers, lueur des donjons, neige, feuilles et pétales des saisons. Une seule petite texture ronde et douce, faite
// en code, teintée par chaque émetteur. « Effets réduits » ou « Économie de batterie » (Paramètres) : aucune particule.
// Réglages : data/socle/rendu, clé particules (une fiche par sorte : teintes, dureeMs, vitesseX, vitesseY, graviteY,
// echelle [début, fin], opacite [début, fin], frequenceMs, quantite, melange NORMAL ou ADD, zone [largeur, hauteur]).

import { lireDonnees } from '../noyau/noyau.js';
import { effetsReduits } from './ambiance.js';

const ZONE = 'socle/rendu';
export const CLE_DE_LA_PARTICULE = 'particule-douce';

function reglages() {
  return lireDonnees(ZONE).particules;
}

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

// La texture ronde aux bords doux, créée une fois pour tout le jeu (quelques px : elle ne se rend pas).
export function textureDeParticule(scene) {
  if (scene.textures.exists(CLE_DE_LA_PARTICULE)) return CLE_DE_LA_PARTICULE;
  const cote = reglages().texturePx;
  const texture = scene.textures.createCanvas(CLE_DE_LA_PARTICULE, cote, cote);
  const degrade = texture.context.createRadialGradient(cote / 2, cote / 2, 0, cote / 2, cote / 2, cote / 2);
  degrade.addColorStop(0, 'rgba(255,255,255,1)');
  degrade.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  degrade.addColorStop(1, 'rgba(255,255,255,0)');
  texture.context.fillStyle = degrade;
  texture.context.fillRect(0, 0, cote, cote);
  texture.refresh();
  return CLE_DE_LA_PARTICULE;
}

// Pose un émetteur de la sorte donnée en (x, y). echelle : pour grossir toute la sorte (la carte du monde est vue de
// loin). suitLaCamera : l'émetteur reste collé à l'écran (neige, feuilles). Renvoie l'émetteur, ou null en « Effets
// réduits » ou si la sorte n'existe pas : l'appelant n'a rien à tester d'autre.
export function poserDesParticules(scene, sorte, x, y, { profondeur = 0, echelle = 1, suitLaCamera = false, zone = null } = {}) {
  const fiche = reglages()[sorte];
  if (!fiche || effetsReduits()) return null;
  const etendue = zone ?? fiche.zone;
  const emetteur = scene.add.particles(x, y, textureDeParticule(scene), {
    lifespan: { min: fiche.dureeMs[0], max: fiche.dureeMs[1] },
    speedX: { min: fiche.vitesseX[0] * echelle, max: fiche.vitesseX[1] * echelle },
    speedY: { min: fiche.vitesseY[0] * echelle, max: fiche.vitesseY[1] * echelle },
    gravityY: (fiche.graviteY ?? 0) * echelle,
    scale: { start: fiche.echelle[0] * echelle, end: fiche.echelle[1] * echelle },
    alpha: { start: fiche.opacite[0], end: fiche.opacite[1] },
    tint: fiche.teintes.map(couleur),
    frequency: fiche.frequenceMs,
    quantity: fiche.quantite ?? 1,
    blendMode: fiche.melange === 'ADD' ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL,
    ...(etendue ? { emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(-etendue[0] / 2, -etendue[1] / 2, etendue[0], etendue[1]) } } : {}),
  });
  emetteur.setDepth(profondeur);
  if (suitLaCamera) emetteur.setScrollFactor(0);
  return emetteur;
}
