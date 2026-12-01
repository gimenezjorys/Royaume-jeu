// La vie du monde (V2, G3+) : des bêtes qui suivent leur trajet (un chariot sur les routes, un cerf, des corbeaux), des
// ombres de nuages, des vols d'oiseaux, une averse qui passe sur une contrée, de la fumée sur les camps et les
// royaumes, une lueur à l'entrée des donjons, le brouillard sur ce qui n'est pas découvert, et la nuit avec ses lueurs.
// « Effets réduits » ou « Économie de batterie » (Paramètres) : ni bêtes, ni nuages, ni oiseaux, ni pluie, ni fumée,
// ni vacillement ; le brouillard et la nuit restent (ils disent quelque chose du jeu).
// Réglages : data/socle/rendu, clés monde.vie, monde.brouillardDuMonde, monde.nuitDuMonde.

import { estNuit, lireDonnees } from '../noyau/noyau.js';
import { imageDe } from '../effets/images.js';
import { effetsReduits } from './ambiance.js';
import { hasardFixe } from './biomes.js';
import { densite } from './jeu.js';
import { PALETTE } from './palette.js';
import { poserDesParticules, textureDeParticule } from './particules.js';
import { cleDuDecor } from './solDuMonde.js';

const ZONE = 'socle/rendu';
let tours = 0; // une clé de brouillard par ouverture de la carte (voir solDuMonde.js)
const AU_DESSUS = 3500; // au-dessus des lieux (leur profondeur est leur y), sous le brouillard

function monde() {
  return lireDonnees(ZONE).monde;
}

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

function entre([min, max]) {
  return min + Math.random() * (max - min);
}

// Les images des bêtes à charger dans preload.
export function imagesDeLaVie() {
  return monde().vie.betes.map((bete) => imageDe(bete.image)).filter(Boolean);
}

// Où est un rôdeur (un monstre du monde) par rapport à sa place : il tourne en huit, chacun à son rythme.
export function decalageDuRodeur(cle, tempsMs) {
  const { rodeurs } = monde().vie;
  if (effetsReduits()) return { x: 0, y: 0 };
  const angle = (tempsMs / rodeurs.tourMs) * Math.PI * 2 + hasardFixe(cle)() * Math.PI * 2;
  return { x: Math.cos(angle) * rodeurs.rayonPx, y: Math.sin(angle * 2) * rodeurs.rayonPx * 0.4 };
}

export function estUnRodeur(lieu) {
  return Boolean(lieu.trajet) || monde().vie.rodeurs.sortes.includes(lieu.sorte);
}

// La longueur d'un tracé et celle de chacun de ses pas.
function mesurer(points) {
  const pas = [];
  let longueur = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    pas.push(d);
    longueur += d;
  }
  return { points, pas, longueur };
}

// Le point d'un tracé mesuré à la distance s de son début, et le sens de la marche (1 : vers la droite).
function pointSur({ points, pas }, s) {
  let reste = s;
  for (let i = 0; i < pas.length; i++) {
    if (reste <= pas[i] || i === pas.length - 1) {
      const part = pas[i] ? Math.min(1, reste / pas[i]) : 0;
      return { x: points[i].x + (points[i + 1].x - points[i].x) * part, y: points[i].y + (points[i + 1].y - points[i].y) * part, sens: points[i + 1].x >= points[i].x ? 1 : -1 };
    }
    reste -= pas[i];
  }
  return { ...points[0], sens: 1 };
}

export class VieDuMonde {
  // routes() : les tracés des routes ([[{ x, y }]]) ; lieux() : [{ cle, x, y, image, connu }] (image : l'id au registre,
  // connu : le lieu n'est pas à l'état ferme), le royaume du joueur compris.
  constructor(scene, { routes, lieux }) {
    this.scene = scene;
    this.routes = routes;
    this.lieux = lieux;
    this.betes = [];
    this.nuages = [];
    this.oiseaux = [];
    this.foyers = [];
    this.lueurs = [];
    this.averse = null;
    this.signature = null;
    this.nuitAffichee = null;
    this.calme = effetsReduits();
    this.cleDuBrouillard = `monde:brouillard:${++tours}`;
    const r = monde();
    this.etendue = { x: -r.marges.gauchePx, y: -r.marges.hautPx, largeur: r.largeurPx + r.marges.gauchePx + r.marges.droitePx, hauteur: r.hauteurPx + r.marges.hautPx + r.marges.basPx };
    textureDeParticule(scene);
    this.poserLeBrouillard();
    this.poserLaNuit();
    if (!this.calme) {
      this.poserLesBetes();
      this.poserLesNuages();
      this.prochainVolMs = entre(r.vie.oiseaux.intervalleMs) / 3;
      this.prochaineAverseMs = entre(r.vie.pluie.intervalleMs) / 3;
    }
    scene.events.once('shutdown', () => this.detruire());
    this.lieuxChanges();
  }

  // ----- Les bêtes -----

  poserLesBetes() {
    const { largeurPx, hauteurPx, vie } = monde();
    for (const fiche of vie.betes) {
      for (let n = 0; n < (fiche.nombre ?? 1); n++) {
        const chemin = imageDe(fiche.image);
        const cle = chemin ? cleDuDecor(chemin) : null;
        let objet;
        if (cle && this.scene.textures.exists(cle)) objet = this.scene.add.image(0, 0, cle).setDisplaySize(fiche.taillePx, fiche.taillePx).setOrigin(0.5, 0.8);
        else if (fiche.enVol) objet = this.dessinerDesOiseaux(fiche.taillePx);
        else continue;
        const bete = { fiche, objet, s: 0, trace: null, phase: Math.random() * 1000 };
        if (Array.isArray(fiche.trajet)) {
          const points = fiche.trajet.map(([x, y]) => ({ x: x * largeurPx, y: y * hauteurPx }));
          bete.trace = mesurer([...points, points[0]]);
          bete.s = Math.random() * bete.trace.longueur;
          bete.boucle = true;
        }
        this.betes.push(bete);
      }
    }
  }

  // Trois oiseaux en traits (les corbeaux tant que leur image n'est pas peinte), dans un conteneur.
  dessinerDesOiseaux(taille) {
    const dessin = this.scene.add.graphics();
    const aile = taille * 0.14;
    dessin.lineStyle(2.4, PALETTE.encre, 0.8);
    for (const [dx, dy] of [[0, 0], [-taille * 0.3, taille * 0.16], [taille * 0.26, taille * 0.2]]) {
      dessin.beginPath().moveTo(dx - aile, dy - aile * 0.5).lineTo(dx, dy).lineTo(dx + aile, dy - aile * 0.5).strokePath();
    }
    return dessin;
  }

  // Une bête qui suit les routes en prend une au hasard, la parcourt, puis en prend une autre.
  prendreUneRoute(bete) {
    const routes = this.routes().filter((route) => route.length > 1);
    if (!routes.length) return false;
    const route = routes[Math.floor(Math.random() * routes.length)];
    bete.trace = mesurer(Math.random() < 0.5 ? route : [...route].reverse());
    bete.s = 0;
    return true;
  }

  avancerLesBetes(tempsMs, deltaMs) {
    const { pasPx } = monde().vie;
    for (const bete of this.betes) {
      const { fiche, objet } = bete;
      if (!bete.trace && !this.prendreUneRoute(bete)) { objet.setVisible(false); continue; }
      bete.s += (fiche.vitessePx * deltaMs) / 1000;
      if (bete.s >= bete.trace.longueur) {
        if (bete.boucle) bete.s -= bete.trace.longueur;
        else if (!this.prendreUneRoute(bete)) continue;
      }
      const { x, y, sens } = pointSur(bete.trace, bete.s);
      // La foulée : un petit saut à chaque pas (les oiseaux, eux, planent en se balançant).
      const saut = fiche.enVol ? Math.sin((tempsMs + bete.phase) / 600) * 6 : -Math.abs(Math.sin((bete.s / pasPx) * Math.PI)) * 2;
      objet.setVisible(true).setPosition(x, y + saut).setDepth(fiche.enVol ? AU_DESSUS : y);
      if (objet.setFlipX) objet.setFlipX(sens < 0);
      // Au bout d'une route, la bête s'efface et revient ailleurs.
      if (!bete.boucle) objet.setAlpha(Math.min(1, bete.s / 40, (bete.trace.longueur - bete.s) / 40));
    }
  }

  // ----- Les ombres des nuages et les oiseaux -----

  poserLesNuages() {
    const { nuages } = monde().vie;
    const { x, y, largeur, hauteur } = this.etendue;
    for (let n = 0; n < nuages.nombre; n++) {
      const taille = entre(nuages.largeurPx);
      this.nuages.push(this.scene.add.ellipse(x + Math.random() * largeur, y + Math.random() * hauteur, taille, taille * nuages.aplatissement, PALETTE.encre, nuages.opacite).setDepth(AU_DESSUS - 1));
    }
  }

  avancerLesNuages(deltaMs) {
    const { nuages } = monde().vie;
    const { x, y, largeur, hauteur } = this.etendue;
    for (const nuage of this.nuages) {
      nuage.x += (nuages.vitessePx * deltaMs) / 1000;
      nuage.y += (nuages.vitessePx * 0.3 * deltaMs) / 1000;
      if (nuage.x - nuage.width / 2 > x + largeur) nuage.setPosition(x - nuage.width / 2, y + Math.random() * hauteur);
    }
  }

  lancerUnVol() {
    const r = monde().vie.oiseaux;
    const camera = this.scene.cameras.main;
    const vue = camera.worldView;
    const echelle = densite() / camera.zoom; // un oiseau garde sa taille à l'écran
    const versLaDroite = Math.random() < 0.5;
    const y = vue.y + vue.height * entre([0.1, 0.6]);
    const nombre = Math.round(entre(r.nombre));
    for (let i = 0; i < nombre; i++) {
      const taille = r.taillePx * echelle;
      const oiseau = this.scene.add.graphics().setDepth(AU_DESSUS + 1).setAlpha(r.opacite);
      oiseau.lineStyle(r.traitPx * echelle, PALETTE.encre).beginPath().moveTo(-taille, -taille * 0.5).lineTo(0, 0).lineTo(taille, -taille * 0.5).strokePath();
      const depart = { x: versLaDroite ? vue.x - (40 + i * 22) * echelle : vue.right + (40 + i * 22) * echelle, y: y + (i % 2 ? 1 : -1) * i * 9 * echelle };
      oiseau.setPosition(depart.x, depart.y);
      this.oiseaux.push(oiseau);
      this.scene.tweens.add({ targets: oiseau, x: depart.x + (versLaDroite ? 1 : -1) * (vue.width + 160 * echelle), y: depart.y - vue.height * 0.15, duration: r.traverseeMs, onComplete: () => { this.oiseaux.splice(this.oiseaux.indexOf(oiseau), 1); oiseau.destroy(); } });
      this.scene.tweens.add({ targets: oiseau, scaleY: 0.25, duration: r.battementMs, yoyo: true, repeat: -1, delay: i * 70 });
    }
  }

  // ----- L'averse : elle naît sur une contrée, y dérive, puis s'efface -----

  commencerLAverse() {
    const { peint, vie: { pluie } } = monde();
    const contree = peint.contrees[Math.floor(Math.random() * peint.contrees.length)];
    const voile = this.scene.add.image(contree.x, contree.y, textureDeParticule(this.scene)).setTint(PALETTE.encre).setDisplaySize(pluie.rayonPx * 2.6, pluie.rayonPx * 2).setAlpha(0).setDepth(AU_DESSUS - 2);
    this.averse = { resteMs: entre(pluie.dureeMs), x: contree.x, y: contree.y, voile, gouttes: [] };
    for (let i = 0; i < pluie.gouttes; i++) {
      this.averse.gouttes.push(this.scene.add.rectangle(0, 0, pluie.largeurPx, pluie.longueurPx, 0xdfe9f2, pluie.opacite).setAngle(pluie.angle).setDepth(AU_DESSUS).setData({ part: Math.random(), dx: Math.random() * 2 - 1, dy: Math.random() * 2 - 1 }));
    }
    this.scene.tweens.add({ targets: voile, alpha: pluie.voile * 3, duration: 2000 });
  }

  finirLAverse() {
    const { voile, gouttes } = this.averse;
    this.averse = null;
    gouttes.forEach((goutte) => goutte.destroy());
    this.scene.tweens.add({ targets: voile, alpha: 0, duration: 2000, onComplete: () => voile.destroy() });
  }

  avancerLaPluie(deltaMs) {
    const { pluie } = monde().vie;
    if (!this.averse) {
      this.prochaineAverseMs -= deltaMs;
      if (this.prochaineAverseMs <= 0 && !estNuit()) { this.prochaineAverseMs = entre(pluie.intervalleMs); this.commencerLAverse(); }
      return;
    }
    const averse = this.averse;
    averse.resteMs -= deltaMs;
    if (averse.resteMs <= 0) return this.finirLAverse();
    averse.x += (pluie.vitessePx * deltaMs) / 1000;
    averse.voile.setPosition(averse.x, averse.y);
    for (const goutte of averse.gouttes) {
      let part = goutte.getData('part') + deltaMs / pluie.chuteMs;
      if (part > 1) { part -= 1; goutte.setData({ dx: Math.random() * 2 - 1, dy: Math.random() * 2 - 1 }); }
      goutte.setData('part', part);
      goutte.setPosition(averse.x + goutte.getData('dx') * pluie.rayonPx, averse.y + goutte.getData('dy') * pluie.rayonPx * 0.7 + (part - 0.5) * 90);
    }
  }

  // ----- Fumées, lueurs des donjons, lueurs de la nuit, brouillard : refaits quand les lieux changent -----

  lieuxChanges() {
    if (this.fini) return;
    const lieux = this.lieux();
    const routes = this.routes();
    const signature = JSON.stringify([lieux.map((l) => [l.cle, Math.round(l.x), Math.round(l.y), l.image, l.connu]), routes.length]);
    if (signature === this.signature) return;
    this.signature = signature;
    const r = monde();
    this.foyers.forEach((foyer) => foyer.destroy());
    this.foyers = [];
    const poser = (sorte, regle) => {
      let reste = regle.maxFoyers;
      for (const lieu of lieux) {
        if (reste <= 0 || !lieu.connu || !regle.images.includes(lieu.image)) continue;
        const foyer = poserDesParticules(this.scene, sorte, lieu.x, lieu.y + regle.hauteurPart * (lieu.taille ?? r.tailleLieuPx), { profondeur: lieu.y + 3, echelle: regle.echelle ?? 2.4 });
        if (foyer) { this.foyers.push(foyer); reste -= 1; }
      }
    };
    poser('fumeeDeCamp', r.vie.fumee);
    poser('lueurDeDonjon', r.vie.lueur);
    this.lueurs.forEach(({ image }) => image.destroy());
    this.lueurs = lieux.filter((lieu) => lieu.connu && r.nuitDuMonde.images.includes(lieu.image)).map((lieu) => ({
      phase: Math.random() * 6.28,
      image: this.scene.add.image(lieu.x, lieu.y, textureDeParticule(this.scene)).setTint(couleur(r.nuitDuMonde.couleur)).setBlendMode(Phaser.BlendModes.ADD)
        .setDisplaySize(r.nuitDuMonde.rayonPx * 2 * (lieu.taille ? lieu.taille / r.tailleLieuPx : 1), r.nuitDuMonde.rayonPx * 2 * (lieu.taille ? lieu.taille / r.tailleLieuPx : 1))
        .setDepth(r.nuitDuMonde.profondeur + 1).setAlpha(this.nuitAffichee ? r.nuitDuMonde.opacite : 0),
    }));
    this.peindreLeBrouillard(lieux, routes);
  }

  poserLeBrouillard() {
    const { brouillardDuMonde: b } = monde();
    const { x, y, largeur, hauteur } = this.etendue;
    this.texture = this.scene.textures.createCanvas(this.cleDuBrouillard, Math.ceil(largeur / b.pasPx), Math.ceil(hauteur / b.pasPx));
    this.brouillard = this.scene.add.image(x, y, this.cleDuBrouillard).setOrigin(0, 0).setScale(b.pasPx).setAlpha(b.opacite).setDepth(b.profondeur);
  }

  // Le calque plein, troué de clairières aux bords doux : le royaume, chaque lieu connu, les routes entre lieux connus.
  peindreLeBrouillard(lieux, routes) {
    const r = monde();
    const b = r.brouillardDuMonde;
    const contexte = this.texture.context;
    const { width, height } = this.texture.canvas;
    contexte.globalCompositeOperation = 'source-over';
    contexte.clearRect(0, 0, width, height);
    contexte.fillStyle = lireDonnees(ZONE).ville.brouillard.couleur;
    contexte.fillRect(0, 0, width, height);
    contexte.globalCompositeOperation = 'destination-out';
    const trouer = (px, py, rayon) => {
      const cx = (px - this.etendue.x) / b.pasPx;
      const cy = (py - this.etendue.y) / b.pasPx;
      const rr = rayon / b.pasPx;
      const degrade = contexte.createRadialGradient(cx, cy, rr * (1 - b.douceur), cx, cy, rr);
      degrade.addColorStop(0, 'rgba(0,0,0,1)');
      degrade.addColorStop(1, 'rgba(0,0,0,0)');
      contexte.fillStyle = degrade;
      contexte.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    };
    trouer(r.centre[0] * r.largeurPx, r.centre[1] * r.hauteurPx, b.rayonDuRoyaumePx);
    const connus = lieux.filter((lieu) => lieu.connu);
    for (const lieu of connus) trouer(lieu.x, lieu.y, b.rayonPx);
    const pres = (point) => connus.some((lieu) => Math.hypot(lieu.x - point.x, lieu.y - point.y) < 30) || Math.hypot(r.centre[0] * r.largeurPx - point.x, r.centre[1] * r.hauteurPx - point.y) < 30;
    for (const route of routes) {
      if (route.length < 2 || !pres(route[0]) || !pres(route[route.length - 1])) continue;
      let depuis = 0;
      for (let i = 1; i < route.length; i++) {
        depuis += Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
        if (depuis < b.pasDesRoutesPx) continue;
        depuis = 0;
        trouer(route[i].x, route[i].y, b.rayonDesRoutesPx);
      }
    }
    contexte.globalCompositeOperation = 'source-over';
    this.texture.refresh();
  }

  poserLaNuit() {
    const { x, y, largeur, hauteur } = this.etendue;
    this.filtre = this.scene.add.rectangle(x + largeur / 2, y + hauteur / 2, largeur + 4000, hauteur + 4000, PALETTE.nuit).setAlpha(0).setDepth(monde().nuitDuMonde.profondeur);
  }

  reglerLaNuit(nuit, fonduMs) {
    this.nuitAffichee = nuit;
    const { opacite } = lireDonnees(ZONE).ville.nuit;
    this.scene.tweens.add({ targets: this.filtre, alpha: nuit ? opacite : 0, duration: fonduMs });
    for (const { image } of this.lueurs) this.scene.tweens.add({ targets: image, alpha: nuit ? monde().nuitDuMonde.opacite : 0, duration: fonduMs });
  }

  mettreAJour(tempsMs, deltaMs) {
    if (this.fini) return;
    if (estNuit() !== this.nuitAffichee) this.reglerLaNuit(estNuit(), this.nuitAffichee === null ? 0 : lireDonnees(ZONE).ville.nuit.fonduMs);
    if (this.calme) return;
    this.avancerLesBetes(tempsMs, deltaMs);
    this.avancerLesNuages(deltaMs);
    this.avancerLaPluie(deltaMs);
    this.prochainVolMs -= deltaMs;
    if (this.prochainVolMs <= 0 && !estNuit()) { this.prochainVolMs = entre(monde().vie.oiseaux.intervalleMs); this.lancerUnVol(); }
    if (this.nuitAffichee) {
      const { opacite, vacillementMs } = monde().nuitDuMonde;
      for (const { image, phase } of this.lueurs) image.setAlpha(opacite * (0.82 + 0.18 * Math.sin(tempsMs / vacillementMs + phase)));
    }
  }

  detruire() {
    if (this.fini) return;
    this.fini = true;
    this.foyers.forEach((foyer) => foyer.destroy());
    this.foyers = [];
    if (this.scene.textures.exists(this.cleDuBrouillard)) this.scene.textures.remove(this.cleDuBrouillard);
  }
}
