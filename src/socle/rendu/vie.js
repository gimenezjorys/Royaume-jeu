// La vie dans la ville (deuxième vague du 30 nov. 2026) : la ville ne doit jamais avoir l'air figée.
// - Des passants : des habitants marchent sur les chemins, de carrefour en carrefour, avec la foulée de mouvement.js ;
//   leur nombre suit la population (habitantsParPassant, entre min et max). La nuit, ils rentrent.
// - Des oiseaux, le jour : de temps en temps, un petit vol traverse l'écran.
// - Des lucioles, la nuit : quelques points de lumière qui dérivent, au-dessus du filtre de nuit.
// - La trouvaille (socle/progression, trouvailles.js) : ce qui est tombé sur un chemin brille et se touche.
// Tout est léger : une poignée d'images déjà au registre et des formes simples, rien n'est créé à chaque image.
// La scène n'importe pas la progression (cycle d'imports) : elle écoute ses événements et lui rend le toucher par
// declarerLeRamassage. Réglages : data/socle/rendu/equilibrage.json, clé ville.vie.

import { ecouter, estNuit, partieDe } from '../noyau/noyau.js';
import { preference } from '../noyau/preferences.js';
import { imageDe } from '../effets/images.js';
import { pointsDuChemin } from './chemins.js';
import { chargerUneImage, densite } from './jeu.js';
import { bouger, nouvelleAllure } from './mouvement.js';
import { PALETTE } from './palette.js';

const CLE = 'vie-';
let ramasser = () => {};

// La progression donne ici ce que fait le toucher d'une trouvaille.
export function declarerLeRamassage(fonction) {
  ramasser = fonction;
}

function entre([min, max], hasard = Math.random()) {
  return min + (max - min) * hasard;
}

export class VieDeLaVille {
  // reglages : () => ville.vie ; aretes : () => les chemins dessinés ; estDegage(x, y) ; profondeur(y) ; auDessus : la
  // profondeur de ce qui passe par-dessus le filtre de nuit.
  constructor(scene, { reglages, aretes, estDegage, profondeur, auDessus }) {
    Object.assign(this, { scene, reglages, aretes, estDegage, profondeur, auDessus });
    this.passants = [];
    this.lucioles = [];
    this.oiseaux = [];
    this.trouvaille = null;
    this.prochainVolMs = entre(reglages().oiseaux.intervalleMs);
    this.depuisLeCompteMs = 0;
    this.chargerLesImages();
    this.arrets = [
      ecouter('trouvaille_apparue', (trouvaille) => this.poserLaTrouvaille(trouvaille)),
      ecouter('trouvaille_ramassee', () => this.retirerLaTrouvaille(true)),
      ecouter('trouvaille_partie', () => this.retirerLaTrouvaille(false)),
    ];
    scene.events.once('shutdown', () => this.arrets.forEach((arreter) => arreter()));
    const enCours = partieDe('socle/progression')?.trouvailles?.enCours;
    if (enCours) this.poserLaTrouvaille(enCours);
  }

  // Les images des passants et des trouvailles : chargées une fois, les passants n'arrivent qu'après.
  chargerLesImages() {
    const r = this.reglages();
    const ids = [...this.imagesDesPassants(), ...r.trouvaille.images];
    for (const id of ids) {
      const chemin = imageDe(id);
      if (chemin) chargerUneImage(this.scene, CLE + id, chemin, Math.ceil(r.passants.taillePx * densite() * 2));
    }
    if (this.scene.load.list.size && !this.scene.load.isLoading()) this.scene.load.start();
  }

  // ----- Les passants -----

  nombreVoulu() {
    const { habitantsParPassant, min, max } = this.reglages().passants;
    if (estNuit() || !this.aretes().length) return 0;
    const population = partieDe('ville')?.villageois?.liste?.length ?? 0;
    return Math.max(min, Math.min(max, Math.floor(population / habitantsParPassant)));
  }

  // Qui marche en ville : les habitants, et les premiers héros du royaume (herosMax), qu'on reconnaît à leur image.
  imagesDesPassants() {
    const r = this.reglages().passants;
    const heros = (partieDe('guerre')?.heros ?? []).slice(0, r.herosMax).map((h) => `heros-${h.id}`).filter((id) => imageDe(id));
    return [...r.images, ...heros];
  }

  imagesPretes() {
    return this.imagesDesPassants().map((id) => CLE + id).filter((cle) => this.scene.textures.exists(cle));
  }

  // Un chemin à suivre : une arête tirée au sort (ou une qui part de « depuis »), en points, dans un sens ou l'autre.
  trajet(depuis = null) {
    const aretes = this.aretes();
    if (!aretes.length) return null;
    const pres = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 8;
    const suites = depuis ? aretes.filter((arete) => pres(arete.de, depuis) || pres(arete.a, depuis)) : [];
    const arete = (suites.length ? suites : aretes)[Math.floor(Math.random() * (suites.length || aretes.length))];
    const points = pointsDuChemin(arete, this.reglages().passants.pasDuTrajetPx);
    const aLEnvers = depuis ? pres(arete.a, depuis) : Math.random() < 0.5;
    return aLEnvers ? points.reverse() : points;
  }

  ajouterUnPassant() {
    const cles = this.imagesPretes();
    const points = this.trajet();
    if (!cles.length || !points) return;
    const r = this.reglages().passants;
    // Un héros ne marche qu'une fois ; les habitants peuvent être plusieurs.
    const prises = new Set(this.passants.map((passant) => passant.image.texture.key));
    const libres = cles.filter((cle) => !prises.has(cle) || r.images.includes(cle.slice(CLE.length)));
    const image = this.scene.add.image(points[0].x, points[0].y, libres[Math.floor(Math.random() * libres.length)]).setAlpha(0);
    // Un habitant porte parfois ce que le royaume produit (une icône déjà chargée par la ville : ressource-<id>).
    let charge = null;
    const stock = partieDe('socle/economie')?.stock ?? {};
    const portables = Object.keys(stock).filter((id) => stock[id] > 0 && id !== 'gemme' && this.scene.textures.exists(`ressource-${id}`));
    if (image.texture.key === CLE + r.images[0] && portables.length && Math.random() < r.charge.chancePart) {
      charge = this.scene.add.image(image.x, image.y, `ressource-${portables[Math.floor(Math.random() * portables.length)]}`).setDisplaySize(r.charge.taillePx, r.charge.taillePx).setAlpha(0);
    }
    this.passants.push({ charge, image, points, rang: 0, allure: nouvelleAllure({ phase: Math.random() * 6, origineY: r.origineY }), vitesse: entre(r.vitessePx), part: 1, pause: 0 });
  }

  avancerLesPassants(deltaMs) {
    const r = this.reglages().passants;
    const voulu = this.nombreVoulu();
    for (const passant of this.passants) {
      const { image } = passant;
      const enTrop = this.passants.indexOf(passant) >= voulu;
      // Il s'efface s'il est de trop (la nuit tombe), sinon il apparaît doucement.
      passant.part = Math.max(0, Math.min(1, passant.part + (enTrop ? -1 : 1) * deltaMs / r.fonduMs));
      let reste = passant.pause > 0 ? 0 : passant.vitesse * deltaMs / 1000;
      passant.pause = Math.max(0, passant.pause - deltaMs);
      const parcouru = reste;
      let dx = 0;
      while (reste > 0) {
        const cible = passant.points[passant.rang + 1];
        if (!cible) {
          // Au bout du chemin : une petite pause, puis un chemin voisin.
          const suite = this.trajet(passant.points[passant.rang]);
          if (suite) Object.assign(passant, { points: suite, rang: 0, pause: entre(r.pauseMs) });
          break;
        }
        const d = Math.hypot(cible.x - image.x, cible.y - image.y);
        const pas = Math.min(reste, d);
        if (d > 0) { dx += (cible.x - image.x) * pas / d; image.setPosition(image.x + (cible.x - image.x) * pas / d, image.y + (cible.y - image.y) * pas / d); }
        if (pas >= d) passant.rang += 1;
        reste -= pas;
      }
      if (dx) image.setFlipX(dx < 0);
      bouger(image, passant.allure, { taille: r.taillePx, deltaMs, pas: passant.pause > 0 ? 0 : parcouru / r.pasPx });
      image.setDepth(this.profondeur(image.y)).setAlpha(this.estDegage(image.x, image.y) ? passant.part : 0);
      passant.charge?.setPosition(image.x, image.y - r.taillePx * r.charge.hauteurPart).setDepth(image.depth + 0.0005).setAlpha(image.alpha);
    }
    for (const passant of this.passants.filter((p) => p.part <= 0 && this.passants.indexOf(p) >= voulu)) {
      passant.image.destroy();
      passant.charge?.destroy();
      this.passants.splice(this.passants.indexOf(passant), 1);
    }
    this.depuisLeCompteMs += deltaMs;
    if (this.depuisLeCompteMs > r.arriveeMs && this.passants.length < voulu) {
      this.depuisLeCompteMs = 0;
      this.ajouterUnPassant();
    }
  }

  // ----- Les oiseaux (jour) et les lucioles (nuit) -----

  lancerUnVol() {
    const r = this.reglages().oiseaux;
    const vue = this.scene.cameras.main.worldView;
    const versLaDroite = Math.random() < 0.5;
    const y = vue.y + vue.height * entre([0.1, 0.6]);
    const nombre = Math.round(entre(r.nombre));
    for (let i = 0; i < nombre; i += 1) {
      const oiseau = this.scene.add.graphics().setDepth(this.auDessus - 2).setAlpha(r.opacite);
      oiseau.lineStyle(r.traitPx, PALETTE.encre).beginPath().moveTo(-r.taillePx, -r.taillePx * 0.5).lineTo(0, 0).lineTo(r.taillePx, -r.taillePx * 0.5).strokePath();
      const depart = { x: versLaDroite ? vue.x - 40 - i * 22 : vue.right + 40 + i * 22, y: y + (i % 2 ? 1 : -1) * i * 9 };
      oiseau.setPosition(depart.x, depart.y);
      this.oiseaux.push(oiseau);
      // Il traverse l'écran en montant un peu, et bat des ailes (son dessin s'aplatit et se redresse).
      this.scene.tweens.add({ targets: oiseau, x: depart.x + (versLaDroite ? 1 : -1) * (vue.width + 160), y: depart.y - vue.height * 0.15, duration: r.traverseeMs, onComplete: () => { this.oiseaux.splice(this.oiseaux.indexOf(oiseau), 1); oiseau.destroy(); } });
      this.scene.tweens.add({ targets: oiseau, scaleY: 0.25, duration: r.battementMs, yoyo: true, repeat: -1, delay: i * 70 });
    }
  }

  reglerLesLucioles() {
    const r = this.reglages().lucioles;
    const voulu = estNuit() ? r.nombre : 0;
    const vue = this.scene.cameras.main.worldView;
    while (this.lucioles.length < voulu) {
      const point = this.scene.add.circle(vue.x + Math.random() * vue.width, vue.y + Math.random() * vue.height, entre(r.rayonPx), PALETTE.or, 1).setDepth(this.auDessus + 1).setBlendMode(Phaser.BlendModes.ADD);
      this.lucioles.push({ point, angle: Math.random() * 6.28, phase: Math.random() * 6.28 });
    }
    while (this.lucioles.length > voulu) this.lucioles.pop().point.destroy();
  }

  avancerLesLucioles(temps, deltaMs) {
    const r = this.reglages().lucioles;
    const vue = this.scene.cameras.main.worldView;
    for (const luciole of this.lucioles) {
      const { point } = luciole;
      luciole.angle += (Math.random() - 0.5) * r.virage;
      point.x += Math.cos(luciole.angle) * r.vitessePx * deltaMs / 1000;
      point.y += Math.sin(luciole.angle) * r.vitessePx * deltaMs / 1000;
      point.setAlpha(0.35 + 0.65 * Math.abs(Math.sin(temps / r.clignotementMs + luciole.phase)));
      // Sortie de l'écran (la caméra a bougé) : elle revient ailleurs dans la vue.
      if (point.x < vue.x - 20 || point.x > vue.right + 20 || point.y < vue.y - 20 || point.y > vue.bottom + 20) point.setPosition(vue.x + Math.random() * vue.width, vue.y + Math.random() * vue.height);
    }
  }

  // ----- La pluie (jour) : une averse de temps en temps, des traits qui tombent dans la vue et un voile gris léger -----

  commencerLAverse() {
    const r = this.reglages().pluie;
    this.averse = { resteMs: entre(r.dureeMs), gouttes: [], voile: this.scene.add.rectangle(0, 0, 8000, 8000, PALETTE.encre, 0).setDepth(this.auDessus - 3) };
    for (let i = 0; i < r.gouttes; i += 1) this.averse.gouttes.push(this.scene.add.rectangle(0, 0, 1, 1, 0xdfe9f2, r.opacite).setDepth(this.auDessus - 1).setAngle(r.angle).setData('part', Math.random()));
    this.scene.tweens.add({ targets: this.averse.voile, fillAlpha: r.voile, duration: r.fonduMs });
  }

  finirLAverse() {
    const { gouttes, voile } = this.averse;
    this.averse = null;
    gouttes.forEach((goutte) => goutte.destroy());
    this.scene.tweens.add({ targets: voile, fillAlpha: 0, duration: this.reglages().pluie.fonduMs, onComplete: () => voile.destroy() });
  }

  avancerLaPluie(deltaMs) {
    const r = this.reglages().pluie;
    if (!this.averse) {
      this.prochaineAverseMs = (this.prochaineAverseMs ?? entre(r.intervalleMs)) - deltaMs;
      if (this.prochaineAverseMs <= 0 && !estNuit()) { this.prochaineAverseMs = entre(r.intervalleMs); this.commencerLAverse(); }
      return;
    }
    this.averse.resteMs -= deltaMs;
    if (this.averse.resteMs <= 0 || estNuit()) return this.finirLAverse();
    const camera = this.scene.cameras.main;
    const vue = camera.worldView;
    const echelle = densite() / camera.zoom; // une goutte garde sa taille à l'écran, quel que soit le zoom
    this.averse.voile.setPosition(vue.centerX, vue.centerY);
    for (const goutte of this.averse.gouttes) {
      let part = goutte.getData('part') + deltaMs / r.chuteMs;
      if (part > 1) { part -= 1; goutte.setData('x', Math.random()); }
      goutte.setData('part', part);
      goutte.setSize(r.largeurPx * echelle, r.longueurPx * echelle);
      goutte.setPosition(vue.x + (goutte.getData('x') ?? Math.random()) * vue.width * 1.1, vue.y + part * vue.height * 1.1 - vue.height * 0.05);
    }
  }

  // ----- La trouvaille -----

  // Un point d'un chemin dégagé, loin du bord des chemins : là où la trouvaille tombe. null si la ville n'a pas de chemin.
  placeLibre() {
    for (let essai = 0; essai < 12; essai += 1) {
      const points = this.trajet();
      if (!points) return null;
      const point = points[Math.floor(Math.random() * points.length)];
      if (this.estDegage(point.x, point.y)) return { x: Math.round(point.x), y: Math.round(point.y) };
    }
    return null;
  }

  poserLaTrouvaille({ image: id, x, y }) {
    this.retirerLaTrouvaille(false);
    const r = this.reglages().trouvaille;
    const cle = CLE + id;
    const lueur = this.scene.add.circle(x, y, r.taillePx * 0.75, PALETTE.or, 0.35).setDepth(this.profondeur(y)).setBlendMode(Phaser.BlendModes.ADD);
    const objet = this.scene.textures.exists(cle)
      ? this.scene.add.image(x, y, cle).setDisplaySize(r.taillePx, r.taillePx)
      : this.scene.add.star(x, y, 5, r.taillePx * 0.2, r.taillePx * 0.45, PALETTE.or).setStrokeStyle(2, PALETTE.encre);
    objet.setDepth(this.profondeur(y) + 0.001);
    this.scene.tweens.add({ targets: objet, y: y - r.sautPx, duration: r.battementMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.scene.tweens.add({ targets: lueur, scale: 1.5, alpha: 0.1, duration: r.battementMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.trouvaille = { x, y, objet, lueur };
  }

  retirerLaTrouvaille(ramassee) {
    if (!this.trouvaille) return;
    const { objet, lueur } = this.trouvaille;
    this.trouvaille = null;
    this.scene.tweens.killTweensOf([objet, lueur]);
    lueur.destroy();
    if (!ramassee) { objet.destroy(); return; }
    this.scene.tweens.add({ targets: objet, y: objet.y - 40, alpha: 0, scale: objet.scale * 1.4, duration: 450, ease: 'Quad.easeOut', onComplete: () => objet.destroy() });
  }

  // Un toucher en (x, y) du monde : vrai s'il a ramassé la trouvaille.
  toucher(x, y) {
    if (!this.trouvaille) return false;
    const rayon = Math.max(this.reglages().trouvaille.rayonDeTapPx, this.reglages().trouvaille.rayonDeTapPx / this.scene.cameras.main.zoom * densite());
    if (Math.hypot(x - this.trouvaille.x, y - this.trouvaille.y - this.reglages().trouvaille.sautPx) > rayon) return false;
    ramasser();
    return true;
  }

  // ----- Chaque image -----

  mettreAJour(temps, deltaMs) {
    this.avancerLesPassants(deltaMs);
    if (this.lucioles.length !== (estNuit() ? this.reglages().lucioles.nombre : 0)) this.reglerLesLucioles();
    this.avancerLesLucioles(temps, deltaMs);
    // Le réglage « Effets réduits » (relu de temps en temps, pas à chaque image) : ni pluie ni oiseaux.
    this.imagesVues = (this.imagesVues ?? 0) + 1;
    if (this.imagesVues % 120 === 1) this.effetsReduits = Boolean(preference('effetsReduits', false));
    if (this.effetsReduits) { if (this.averse) this.finirLAverse(); return; }
    this.avancerLaPluie(deltaMs);
    if (estNuit()) return;
    this.prochainVolMs -= deltaMs;
    if (this.prochainVolMs <= 0) {
      this.prochainVolMs = entre(this.reglages().oiseaux.intervalleMs);
      this.lancerUnVol();
    }
  }
}
