// Flammes et fumée sur les remparts (phase 7, mission Jorys 1 : la scène d'arrivée ; document §3.9). La ville vient
// d'être pillée : quelques foyers brûlent le long de la bordure, tant que l'histoire le demande (allumerLesRemparts,
// eteindreLesRemparts dans rendu.js). Aucune image : des formes simples dessinées en code, qui bougent toutes seules.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.flammes.

import { lireDonnees } from '../noyau/noyau.js';
import { effetsReduits } from './ambiance.js';
import { selonLEcran } from './format.js';
import { textureDeParticule } from './particules.js';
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

// Les torches des remparts, la nuit (V3-R7, G15) : une petite flamme qui danse dans une lueur chaude, sur les tours et un
// pan de rempart sur deux (leurs places : DefensesDeLaBordure.pointsDesTorches, bordure.js). Elles s'allument à la tombée
// de la nuit et s'éteignent au jour ; seules celles à l'écran dansent. « Effets réduits » : aucune torche.
// Réglages : data/socle/rendu, clé ville.nuit.torches.
export class TorchesDesRemparts {
  // points() : les places des torches, en px du monde ; auDessus : la profondeur du voile de nuit (elles luisent par-dessus).
  constructor(scene, { points, auDessus }) {
    Object.assign(this, { scene, points, auDessus });
    this.torches = [];
    this.signature = '';
    this.nuit = false;
    this.depuisMs = 0;
  }

  reglerLaNuit(nuit) {
    this.nuit = nuit;
    this.reposer();
  }

  // Les torches suivent les défenses visibles (une défense construite ou améliorée la nuit a vite la sienne).
  reposer() {
    const voulus = this.nuit && !effetsReduits() ? this.points() : [];
    const signature = voulus.map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`).join(';');
    if (signature === this.signature) return;
    this.signature = signature;
    const { nuit } = lireDonnees(ZONE).ville;
    const r = nuit.torches;
    for (const torche of this.torches) {
      this.scene.tweens.killTweensOf(torche.objets);
      this.scene.tweens.add({ targets: torche.objets, alpha: 0, duration: nuit.fenetres.fonduMs, onComplete: () => torche.objets.forEach((objet) => objet.destroy()) });
    }
    const cle = textureDeParticule(this.scene);
    const cote = lireDonnees(ZONE).particules.texturePx;
    this.torches = voulus.map(({ x, y }, rang) => {
      const lueur = this.scene.add.image(x, y - r.hauteurPx / 2, cle).setTint(Phaser.Display.Color.HexStringToColor(r.couleurDuHalo).color)
        .setBlendMode(Phaser.BlendModes.ADD).setScale(r.haloPx / cote).setDepth(this.auDessus + 0.4);
      const flamme = this.scene.add.ellipse(x, y, r.largeurPx, r.hauteurPx, PALETTE.flamme).setOrigin(0.5, 1).setDepth(this.auDessus + 0.6);
      const coeur = this.scene.add.ellipse(x, y, r.largeurPx / 2, r.hauteurPx / 2, PALETTE.tir).setOrigin(0.5, 1).setDepth(this.auDessus + 0.7);
      const objets = [lueur, flamme, coeur];
      objets.forEach((objet) => objet.setAlpha(0));
      this.scene.tweens.add({ targets: [flamme, coeur], alpha: 1, duration: nuit.fenetres.fonduMs, delay: (rang / Math.max(1, voulus.length)) * nuit.fenetres.allumageMs });
      this.scene.tweens.add({ targets: lueur, alpha: r.opaciteDuHalo, duration: nuit.fenetres.fonduMs, delay: (rang / Math.max(1, voulus.length)) * nuit.fenetres.allumageMs });
      return { x, y, objets, lueur, flamme, coeur, phase: Math.random() * Math.PI * 2 };
    });
  }

  mettreAJour(temps, delta) {
    const { nuit } = lireDonnees(ZONE).ville;
    this.depuisMs += delta;
    if (this.depuisMs > nuit.rafraichissementMs) {
      this.depuisMs = 0;
      this.reposer();
    }
    if (!this.torches.length) return;
    const r = nuit.torches;
    const vue = this.scene.cameras.main.worldView;
    for (const torche of this.torches) {
      const visible = torche.x > vue.x - r.haloPx && torche.x < vue.right + r.haloPx && torche.y > vue.y - r.haloPx && torche.y < vue.bottom + r.haloPx;
      torche.objets.forEach((objet) => objet.setVisible(visible));
      if (!visible) continue;
      const danse = 1 + (r.danse - 1) * (0.5 + 0.5 * Math.sin((temps / r.danseMs) * Math.PI * 2 + torche.phase));
      torche.flamme.setScale(1 / danse, danse);
      torche.coeur.setScale(1 / danse, danse);
      torche.lueur.setScale((r.haloPx / lireDonnees(ZONE).particules.texturePx) * (0.95 + 0.05 * danse));
    }
  }
}
