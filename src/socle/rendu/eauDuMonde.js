// L'eau du monde (V2, G3+) : des rivières (tracés des données, lissés), des lacs et un pont là où une route croise une
// rivière. Tout est peint en code, en trois couches (rive, eau, clair), avec des éclats clairs qui glissent le long de
// l'eau (immobiles en « Effets réduits »). La peinture d'un lac (son id au registre) le remplace quand elle arrive.
// Réglages : data/socle/rendu, clé monde.eau.

import { lireDonnees } from '../noyau/noyau.js';
import { imageDe, imagePeinte } from '../effets/images.js';
import { effetsReduits } from './ambiance.js';
import { PALETTE } from './palette.js';
import { cleDuDecor } from './solDuMonde.js';

const ZONE = 'socle/rendu';

function monde() {
  return lireDonnees(ZONE).monde;
}

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

// Les images de l'eau à charger dans preload : le pont, et la peinture des lacs quand elle existe.
export function imagesDeLEau() {
  const { pont, lacs } = monde().eau;
  return [imageDe(pont.image), ...lacs.filter((lac) => imagePeinte(lac.image)).map((lac) => imageDe(lac.image))].filter(Boolean);
}

// Le point où deux segments se croisent, ou null.
function croisement(a, b, c, d) {
  const det = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (!det) return null;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / det;
  const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / det;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } : null;
}

export class EauDuMonde {
  constructor(scene) {
    this.scene = scene;
    const { largeurPx, hauteurPx, eau } = monde();
    this.rivieres = eau.rivieres.map((fiche) => {
      const courbe = new Phaser.Curves.Spline(fiche.points.map(([x, y]) => new Phaser.Math.Vector2(x * largeurPx, y * hauteurPx)));
      const longueur = courbe.getLength();
      return { fiche, longueur, points: courbe.getSpacedPoints(Math.max(2, Math.ceil(longueur / eau.pasPx))) };
    });
    this.lacs = eau.lacs.map((fiche) => ({ fiche, x: fiche.x * largeurPx, y: fiche.y * hauteurPx }));
    this.ponts = [];
    this.signatureDesPonts = '';
    this.dessin = scene.add.graphics().setDepth(eau.profondeur);
    this.reflets = scene.add.graphics().setDepth(eau.profondeur + 0.01);
    this.peindre();
    this.peindreLesReflets(0);
  }

  peindre() {
    const { eau } = monde();
    for (const couche of eau.couches) {
      const teinte = couleur(couche.couleur);
      for (const { fiche, points } of this.rivieres) this.dessin.lineStyle(fiche.largeurPx * couche.part, teinte, couche.opacite).strokePoints(points);
      this.dessin.fillStyle(teinte, couche.opacite);
      for (const { fiche, x, y } of this.lacs) {
        const cle = imagePeinte(fiche.image) ? cleDuDecor(imageDe(fiche.image)) : null;
        if (cle && this.scene.textures.exists(cle)) continue;
        // La rive déborde du même nombre de px tout autour ; le clair est un ovale plus petit, décalé vers la lumière.
        const marge = (couche.part - 1) * 26;
        if (couche.part >= 1) this.dessin.fillEllipse(x, y, (fiche.rayonXPx + marge) * 2, (fiche.rayonYPx + marge) * 2);
        else this.dessin.fillEllipse(x - fiche.rayonXPx * 0.12, y - fiche.rayonYPx * 0.14, fiche.rayonXPx * 2 * couche.part, fiche.rayonYPx * 2 * couche.part);
      }
    }
    for (const { fiche, x, y } of this.lacs) {
      const cle = imagePeinte(fiche.image) ? cleDuDecor(imageDe(fiche.image)) : null;
      if (cle && this.scene.textures.exists(cle)) this.scene.add.image(x, y, cle).setDisplaySize(fiche.rayonXPx * 2.6, fiche.rayonXPx * 2.6).setDepth(eau.profondeur + 0.02);
    }
  }

  // Les éclats : un trait clair tous les ecartPx le long de chaque rivière, qui avance à vitessePx ; sur un lac, deux ou
  // trois traits qui dérivent.
  peindreLesReflets(tempsMs) {
    const { reflet } = monde().eau;
    const avance = (tempsMs / 1000) * reflet.vitessePx;
    this.reflets.clear().lineStyle(reflet.epaisseurPx, couleur(reflet.couleur), reflet.opacite);
    for (const { points, longueur } of this.rivieres) {
      const pas = longueur / (points.length - 1);
      for (let s = avance % reflet.ecartPx; s < longueur - reflet.longueurPx; s += reflet.ecartPx) {
        const rang = Math.floor(s / pas);
        const de = points[rang];
        const vers = points[Math.min(points.length - 1, rang + 1)];
        const sens = Math.atan2(vers.y - de.y, vers.x - de.x);
        const part = (s - rang * pas) / pas;
        const x = de.x + (vers.x - de.x) * part;
        const y = de.y + (vers.y - de.y) * part;
        this.reflets.lineBetween(x, y, x + Math.cos(sens) * reflet.longueurPx, y + Math.sin(sens) * reflet.longueurPx);
      }
    }
    for (const { fiche, x, y } of this.lacs) {
      for (let n = 0; n < 3; n++) {
        const glisse = ((avance * 0.4 + n * fiche.rayonXPx * 0.6) % (fiche.rayonXPx * 1.2)) - fiche.rayonXPx * 0.6;
        this.reflets.lineBetween(x + glisse, y + (n - 1) * fiche.rayonYPx * 0.35, x + glisse + reflet.longueurPx, y + (n - 1) * fiche.rayonYPx * 0.35);
      }
    }
  }

  mettreAJour(tempsMs) {
    if (!effetsReduits()) this.peindreLesReflets(tempsMs);
  }

  // Là où aucun décor ne se pose : le long des rivières et sur les lacs.
  obstacles() {
    const points = [];
    for (const { fiche, points: trace } of this.rivieres) for (let i = 0; i < trace.length; i += 3) points.push({ x: trace[i].x, y: trace[i].y, rayon: fiche.largeurPx + 30 });
    for (const { fiche, x, y } of this.lacs) points.push({ x, y, rayon: fiche.rayonXPx + 30 });
    return points;
  }

  // routes : les tracés des routes ([[{ x, y }]]). Un pont est posé à chaque croisement avec une rivière.
  poserLesPonts(routes) {
    const { pont, profondeur } = monde().eau;
    const croisements = [];
    for (const route of routes) {
      for (const { points } of this.rivieres) {
        for (let i = 1; i < route.length; i++) {
          for (let j = 1; j < points.length; j++) {
            const point = croisement(route[i - 1], route[i], points[j - 1], points[j]);
            if (point && !croisements.some((autre) => Math.hypot(autre.x - point.x, autre.y - point.y) < pont.taillePx)) croisements.push(point);
          }
        }
      }
    }
    const signature = croisements.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';');
    if (signature === this.signatureDesPonts) return;
    this.signatureDesPonts = signature;
    this.ponts.forEach((objet) => objet.destroy());
    const chemin = imageDe(pont.image);
    const cle = chemin ? cleDuDecor(chemin) : null;
    this.ponts = croisements.map(({ x, y }) => (cle && this.scene.textures.exists(cle)
      ? this.scene.add.image(x, y, cle).setDisplaySize(pont.taillePx, pont.taillePx).setDepth(profondeur + 1)
      : this.scene.add.rectangle(x, y, pont.taillePx * 0.6, pont.taillePx * 0.3, PALETTE.bois).setStrokeStyle(3, PALETTE.encre).setDepth(profondeur + 1)));
  }
}
