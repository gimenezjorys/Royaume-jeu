// Flammes et fumée sur les remparts (phase 7, mission Jorys 1 : la scène d'arrivée ; document §3.9). La ville vient
// d'être pillée : quelques foyers brûlent le long de la bordure, tant que l'histoire le demande (allumerLesRemparts,
// eteindreLesRemparts dans rendu.js). Aucune image : des formes simples dessinées en code, qui bougent toutes seules.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.flammes.

import { lireDonnees } from '../noyau/noyau.js';
import { selonLEcran } from './format.js';
import { PALETTE } from './palette.js';

const ZONE = 'socle/rendu';

function ville() {
  return selonLEcran(lireDonnees(ZONE).ville);
}

// Les foyers, répartis sur le tour de la bordure : la part du tour (0 à 1) devient un point du monde.
function pointDuTour(part) {
  const { casePx, bordureCases, colonnes, lignes } = ville();
  const retrait = (casePx * bordureCases) / 2;
  const largeur = colonnes * casePx - 2 * retrait;
  const hauteur = lignes * casePx - 2 * retrait;
  const tour = 2 * (largeur + hauteur);
  let reste = (((part % 1) + 1) % 1) * tour;
  if (reste < largeur) return { x: retrait + reste, y: retrait };
  reste -= largeur;
  if (reste < hauteur) return { x: retrait + largeur, y: retrait + reste };
  reste -= hauteur;
  if (reste < largeur) return { x: retrait + largeur - reste, y: retrait + hauteur };
  return { x: retrait, y: retrait + hauteur - (reste - largeur) };
}

// Ce que l'histoire demande : les remparts brûlent, ou plus. La ville le relit chaque fois qu'elle s'ouvre.
let demandees = false;

export function demanderLesFlammes(oui) {
  demandees = Boolean(oui);
}

export function flammesDemandees() {
  return demandees;
}

export class FlammesDesRemparts {
  constructor(scene) {
    this.scene = scene;
    this.objets = [];
    scene.events.once('shutdown', () => this.eteindre(0));
  }

  // À l'ouverture de la ville : les flammes reviennent si l'histoire les demande encore.
  reprendre() {
    if (demandees) this.allumer();
  }

  allumees() {
    return this.objets.length > 0;
  }

  allumer() {
    if (this.allumees()) return;
    const r = ville().flammes;
    r.foyers.forEach((part, rang) => this.poserUnFoyer(pointDuTour(part), rang, r));
  }

  // Un foyer : une flamme orange et son cœur clair qui dansent, et des bouffées de fumée qui montent et s'effacent.
  poserUnFoyer(point, rang, r) {
    const flamme = this.scene.add.ellipse(point.x, point.y, r.largeurPx, r.hauteurPx, PALETTE.flamme).setOrigin(0.5, 1).setDepth(r.profondeur);
    const coeur = this.scene.add.ellipse(point.x, point.y, r.largeurPx / 2, r.hauteurPx / 2, PALETTE.tir).setOrigin(0.5, 1).setDepth(r.profondeur + 1);
    for (const forme of [flamme, coeur]) {
      this.scene.tweens.add({ targets: forme, scaleY: { from: 1, to: r.danse }, scaleX: { from: 1, to: 1 / r.danse }, duration: r.danseMs + rang * r.decalageMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.objets.push(flamme, coeur);
    for (let i = 0; i < r.bouffees; i++) {
      const fumee = this.scene.add.circle(point.x, point.y - r.hauteurPx, r.fumeePx / 2, PALETTE.fumee, r.opaciteDeLaFumee).setDepth(r.profondeur - 1);
      this.scene.tweens.add({
        targets: fumee, y: point.y - r.hauteurPx - r.monteePx, x: point.x + r.derivePx, scale: r.grossissement, alpha: 0,
        duration: r.fumeeMs, delay: (i * r.fumeeMs) / r.bouffees + rang * r.decalageMs, repeat: -1, ease: 'Sine.easeOut',
      });
      this.objets.push(fumee);
    }
  }

  // Les flammes s'éteignent en fonduMs (0 : tout de suite).
  eteindre(fonduMs = ville().flammes.fonduMs) {
    const objets = this.objets;
    this.objets = [];
    if (!objets.length) return;
    this.scene.tweens.killTweensOf(objets);
    if (!fonduMs || !this.scene.sys.isActive()) { objets.forEach((objet) => objet.destroy()); return; }
    this.scene.tweens.add({ targets: objets, alpha: 0, duration: fonduMs, onComplete: () => objets.forEach((objet) => objet.destroy()) });
  }
}
