// La vie des bâtiments (V3-R7 ; audit G : G14, P13, P15), tout en code sur les images actuelles (décision 19) :
// - la montée de niveau en deux temps, sous les yeux du joueur : poussière et étincelles, l'image se tasse, l'ancienne se
//   fond dans la nouvelle, un rebond, puis l'éclat (célébration ameliorationFinie de socle/effets). Hors de l'écran, rien
//   ne se joue : l'image est juste la bonne au retour ;
// - ce qui bouge sur un bâtiment rénové, piloté par les données : ailes du moulin, roue de la scierie, bannières, étincelles
//   de la forge, linge des logements, eau du marché. « produit » : seulement quand sa réserve monte (le mouvement dit
//   l'état : le moulin s'arrête quand il manque de blé) ;
// - un bâtiment touché fait un petit saut.
// Seul ce qui est à l'écran s'anime. « Effets réduits » coupe tout sauf la montée de niveau.
// Réglages : data/socle/rendu, clé ville.vieDesBatiments. Les ailes, la roue et les bannières sont provisoires : l'atelier
// d'images les remplacera (docs/audit/SYNTHESE.md, partie 8).

import { ecouter, lireDonnees, partieDe } from '../noyau/noyau.js';
import { celebrer } from '../effets/effets.js';
import { effetsReduits } from './ambiance.js';
import { ficheDuBatiment, niveauDuBatiment, nomDuVisuel, visuelActuel } from './batiments.js';
import { poserDesParticules, textureDeParticule } from './particules.js';

const ZONE = 'socle/rendu';
const TOUR = Math.PI * 2;
const FINESSE = 2; // les dessins faits en texture le sont au double : nets quand la caméra zoome
const DEVANT = 0.002; // juste devant l'image du bâtiment (un px de hauteur vaut 0.01 de profondeur)

function reglages() {
  return lireDonnees(ZONE).ville.vieDesBatiments;
}

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

// Une valeur donnée telle quelle, ou par visuel ({ "1": …, "10": … }) : celle du dernier visuel donné, null avant le premier.
export function selonLeVisuel(valeur, visuel) {
  if (valeur === null || typeof valeur !== 'object' || Array.isArray(valeur)) return valeur ?? null;
  const paliers = Object.keys(valeur).map(Number).filter((palier) => palier <= Number(visuel)).sort((a, b) => a - b);
  return paliers.length ? valeur[paliers[paliers.length - 1]] : null;
}

// Un point de l'image telle qu'elle est posée, en parts de son cadre depuis son coin haut gauche.
export function pointDeLImage(image, [px, py]) {
  return {
    x: image.x - image.displayWidth * image.originX + px * image.displayWidth,
    y: image.y - image.displayHeight * image.originY + py * image.displayHeight,
  };
}

// La réserve d'un bâtiment, toutes ressources confondues (0 s'il n'en a pas).
function reserveDe(idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  const reserve = fiche ? partieDe(fiche.zone).batiments?.[idBatiment]?.reserve : null;
  return reserve ? Object.values(reserve).reduce((somme, n) => somme + (Number(n) || 0), 0) : 0;
}

// Un dessin qui ne change pas, fait une fois en texture (cle) autour de (0, 0) dans un carré de 2 × rayon : une image
// qui tourne ne coûte rien, un dessin redessiné à chaque image coûtait cher sur téléphone.
function enImage(scene, cle, rayon, dessiner) {
  if (!scene.textures.exists(cle)) {
    const dessin = scene.make.graphics({}, false);
    dessin.scaleCanvas(FINESSE, FINESSE).translateCanvas(rayon, rayon);
    dessiner(dessin);
    dessin.generateTexture(cle, Math.ceil(rayon * 2 * FINESSE), Math.ceil(rayon * 2 * FINESSE));
    dessin.destroy();
  }
  return scene.add.image(0, 0, cle).setScale(1 / FINESSE);
}

// ----- Les sortes : chacune pose ses formes dans un conteneur et rend sa fonction de mise à jour -----

// Quatre ailes de toile sur leurs vergues, posées sur celles de l'image ; elles tournent quand le moulin produit et
// s'arrêtent à leur place de repos (celle des ailes peintes), avec un léger flou pendant qu'elles tournent.
function ailes(scene, conteneur, { fiche, visuel, image }) {
  const s = reglages().sortes.ailes;
  const longueur = selonLeVisuel(fiche.longueurPart, visuel) * image.displayWidth;
  const largeur = longueur * s.largeurPart;
  const flou = scene.add.circle(0, 0, longueur, couleur(s.toile), s.flou).setVisible(false);
  const dessin = enImage(scene, `vie-ailes-${Math.round(longueur)}`, longueur + 3, (g) => {
    for (let k = 0; k < 4; k += 1) {
      const a = (k * TOUR) / 4;
      const point = (le, la) => ({ x: le * Math.cos(a) - la * Math.sin(a), y: le * Math.sin(a) + la * Math.cos(a) });
      const toile = [point(longueur * 0.22, 0), point(longueur, 0), point(longueur, largeur), point(longueur * 0.26, largeur)];
      g.fillStyle(couleur(s.toile), 1).lineStyle(1, couleur(s.bord), s.opaciteDuBord).fillPoints(toile, true).strokePoints(toile, true);
      g.lineStyle(1, couleur(s.bois), 0.8);
      for (const part of [0.4, 0.58, 0.76]) { const a1 = point(longueur * part, 0); const a2 = point(longueur * part, largeur); g.lineBetween(a1.x, a1.y, a2.x, a2.y); }
      const bout = point(longueur, 0);
      g.lineStyle(3, couleur(s.bord), s.opaciteDuBord).lineBetween(0, 0, bout.x, bout.y).lineStyle(2, couleur(s.bois), 1).lineBetween(0, 0, bout.x, bout.y);
    }
    g.fillStyle(couleur(s.bord), 1).fillCircle(0, 0, longueur * 0.08).fillStyle(couleur(s.bois), 1).fillCircle(0, 0, longueur * 0.06);
  });
  const repos = Phaser.Math.DegToRad(s.repos);
  dessin.rotation = repos;
  conteneur.add([flou, dessin]);
  return (temps, delta, produit) => {
    // À l'arrêt, les ailes finissent leur quart de tour jusqu'à la place de repos.
    const quart = TOUR / 4;
    const avance = ((dessin.rotation - repos) % quart + quart) % quart;
    const tourne = produit || avance > 0.02;
    flou.setVisible(produit);
    if (!tourne) { dessin.rotation = repos; return; }
    const pas = (TOUR * delta) / s.tourMs;
    dessin.rotation = !produit && avance + pas >= quart ? repos : dessin.rotation + pas;
  };
}

// Une roue à aubes vue de biais : jante, rayons et moyeu, qui tourne quand la scierie produit.
function roue(scene, conteneur, { fiche, visuel, image }) {
  const s = reglages().sortes.roue;
  const rayon = selonLeVisuel(fiche.rayonPart, visuel) * image.displayHeight;
  const dessin = enImage(scene, `vie-roue-${Math.round(rayon)}`, rayon + 4, (g) => {
    for (const [epaisseur, teinte] of [[5, s.bord], [3, s.bois]]) {
      g.lineStyle(epaisseur, couleur(teinte), 1).strokeCircle(0, 0, rayon).strokeCircle(0, 0, rayon * 0.72);
      for (let k = 0; k < s.rayons; k += 1) {
        const a = (k * TOUR) / s.rayons;
        g.lineBetween(Math.cos(a) * rayon * 0.14, Math.sin(a) * rayon * 0.14, Math.cos(a) * rayon, Math.sin(a) * rayon);
      }
    }
    g.fillStyle(couleur(s.bord), 1).fillCircle(0, 0, rayon * 0.16).fillStyle(couleur(s.bois), 1).fillCircle(0, 0, rayon * 0.11);
  }).setAlpha(s.opacite);
  conteneur.add(scene.add.container(0, 0, [dessin]).setScale(s.aplatissement, 1));
  return (temps, delta, produit) => {
    if (produit) dessin.rotation += (TOUR * delta) / s.tourMs;
  };
}

// Une flamme d'étoffe au bout d'une hampe, qui ondule au vent.
function banniere(scene, conteneur) {
  const s = reglages().sortes.banniere;
  const dessin = scene.add.graphics();
  conteneur.add(dessin);
  const morceaux = 10;
  let dernier = -Infinity;
  return (temps) => {
    if (temps - dernier < s.redessinMs) return;
    dernier = temps;
    const phase = (temps / s.vagueMs) * TOUR;
    const haut = [];
    const bas = [];
    for (let i = 0; i <= morceaux; i += 1) {
      const part = i / morceaux;
      const onde = Math.sin(phase - part * s.vagues * TOUR) * s.amplitudePx * part;
      haut.push({ x: part * s.longueurPx, y: -s.hampePx + onde });
      bas.unshift({ x: part * s.longueurPx, y: -s.hampePx + onde + s.hauteurPx * (1 - part * 0.7) });
    }
    dessin.clear();
    dessin.lineStyle(2, couleur(s.bord), 1).lineBetween(0, 0, 0, -s.hampePx - 1);
    dessin.fillStyle(couleur(s.couleur), 1).lineStyle(1.2, couleur(s.bord), 1).fillPoints([...haut, ...bas], true).strokePoints([...haut, ...bas], true);
    dessin.lineStyle(1.2, couleur(s.lisere), 1).strokePoints(haut, false);
  };
}

// Les étincelles de la forge : l'émetteur ne jette que quand elle produit.
function etincelles(scene, conteneur, { image }) {
  const emetteur = poserDesParticules(scene, 'etincelles', 0, 0, { profondeur: image.depth + DEVANT * 2 });
  if (!emetteur) return () => {};
  emetteur.stop();
  let jette = false;
  conteneur.setData('emetteur', emetteur);
  return (temps, delta, produit) => {
    emetteur.setPosition(conteneur.x, conteneur.y).setVisible(conteneur.visible);
    const voulu = produit && conteneur.visible;
    if (voulu === jette) return;
    jette = voulu;
    if (voulu) emetteur.start(); else emetteur.stop();
  };
}

// Une corde à linge tendue entre deux piquets, et des draps qui se balancent.
function linge(scene, conteneur, { fiche, image }) {
  const s = reglages().sortes.linge;
  const largeur = fiche.largeurPart * image.displayWidth;
  const fleche = largeur * s.fleche;
  const corde = scene.add.graphics().lineStyle(1.5, couleur(s.corde), 1);
  const hauteurDeLaCorde = (part) => 4 * fleche * part * (1 - part);
  corde.lineBetween(0, 0, 0, s.tailleHautPx * 1.6).lineBetween(largeur, 0, largeur, s.tailleHautPx * 1.6);
  for (let i = 0; i < 8; i += 1) corde.lineBetween((largeur * i) / 8, hauteurDeLaCorde(i / 8), (largeur * (i + 1)) / 8, hauteurDeLaCorde((i + 1) / 8));
  const draps = s.couleurs.map((teinte, rang) => {
    const part = (rang + 1) / (s.couleurs.length + 1);
    return scene.add.rectangle(largeur * part, hauteurDeLaCorde(part), s.tailleLargePx, s.tailleHautPx, couleur(teinte)).setOrigin(0.5, 0).setStrokeStyle(1, couleur(s.bord), 0.8);
  });
  conteneur.add([corde, ...draps]);
  return (temps) => draps.forEach((drap, rang) => drap.setAngle(s.angle * Math.sin((temps / s.balancementMs) * TOUR + rang * 1.7)));
}

// Des reflets qui s'allument et s'éteignent sur l'eau (la fontaine du marché).
function eau(scene, conteneur, { fiche, image }) {
  const s = reglages().sortes.eau;
  const [largeur, hauteur] = fiche.zonePart.map((part) => part * image.displayWidth);
  const cle = textureDeParticule(scene);
  const echelle = s.taillePx / scene.textures.get(cle).getSourceImage().width;
  const reflets = Array.from({ length: s.reflets }, (_, rang) => scene.add.image((Math.random() - 0.5) * largeur, (Math.random() - 0.5) * hauteur, cle)
    .setTint(couleur(s.couleur)).setBlendMode(Phaser.BlendModes.ADD).setScale(echelle).setData('phase', (rang / s.reflets) * TOUR));
  conteneur.add(reflets);
  return (temps) => reflets.forEach((reflet) => reflet.setAlpha(Math.max(0, Math.sin((temps / s.clignementMs) * TOUR + reflet.getData('phase'))) ** 6));
}

const SORTES = { ailes, roue, banniere, etincelles, linge, eau };

export class VieDesBatiments {
  // images() : Map idEmplacement → image posée ; habiller(image, visuel) : la pose d'une image à la taille de son visuel ;
  // afficher(id) : le bâtiment prend l'image de son niveau ; estDegage(x, y) : hors du brouillard ; positionALEcran(id) :
  // le point de la maquette où part l'éclat.
  constructor(scene, { images, habiller, afficher, estDegage, positionALEcran }) {
    Object.assign(this, { scene, images, habiller, afficher, estDegage, positionALEcran });
    this.animations = new Map(); // `${id}:${rang}:${visuel}` → { id, place, quand, conteneur, mettreAJour }
    this.reserves = new Map(); // idBatiment → réserve vue au dernier compte
    this.produisent = new Set();
    this.montees = new Map(); // idBatiment → { fantome, compteur }
    this.sauts = new Map(); // idBatiment → { compteur, base }
    this.depuisMs = Infinity;
    const arreter = ecouter('batiment_touche', ({ id }) => this.sauter(id));
    scene.events.once('shutdown', () => { arreter(); this.animations.clear(); this.montees.clear(); this.sauts.clear(); });
  }

  // Vrai si l'image posée touche la vue de la caméra (à margePx près).
  aLEcran(image) {
    const vue = this.scene.cameras.main.worldView;
    const marge = reglages().margePx;
    const gauche = image.x - image.displayWidth * image.originX;
    const haut = image.y - image.displayHeight * image.originY;
    return gauche - marge < vue.right && gauche + image.displayWidth + marge > vue.x && haut - marge < vue.bottom && haut + image.displayHeight + marge > vue.y;
  }

  // ----- La montée de niveau -----

  // Le bâtiment vient de monter de niveau (batiment_ameliore). À l'écran : la transformation, puis l'éclat ; ailleurs,
  // l'image du niveau, sans rien jouer. Une défense (pas d'image ici) a seulement son éclat.
  monterDeNiveau(id) {
    const image = this.images().get(id);
    if (!image?.active || !ficheDuBatiment(id)) { this.eclat(id); return; }
    this.finirLaMontee(id);
    this.finirLeSaut(id);
    if (!this.aLEcran(image)) { this.afficher(id); return; }
    const r = reglages().montee;
    const ancienne = image.texture.key;
    this.scene.tweens.killTweensOf(image);
    // L'ancienne image reste dans un fantôme le temps du fondu (elle n'est rendue qu'après : libererLesAnciensVisuels).
    const fantome = this.habiller(this.scene.add.image(image.x, image.y, ancienne), { ...visuelActuel(id), cle: ancienne, origineY: image.originY });
    this.afficher(id);
    const largeur = image.displayWidth;
    const hauteur = image.displayHeight;
    fantome.setDepth(image.depth + DEVANT / 2);
    // Même image (pas de nouveau visuel à ce niveau, ou pas encore chargée) : seulement le tassement et le rebond.
    if (image.texture.key === ancienne) fantome.setVisible(false);
    else image.setAlpha(0);
    const tasser = (part) => {
      const tx = 1 + r.tasseX * part;
      const ty = 1 - r.tasseY * part;
      if (image.active) image.setDisplaySize(largeur * tx, hauteur * ty);
      fantome.setDisplaySize(largeur * tx, hauteur * ty);
    };
    this.souleverLaPoussiere(image, r);
    const montee = { fantome, compteur: null };
    this.montees.set(id, montee);
    const etape = (duree, ease, surChaque, ensuite) => {
      montee.compteur = this.scene.tweens.addCounter({ from: 0, to: 1, duration: duree, ease, onUpdate: (c) => surChaque(c.getValue()), onComplete: ensuite });
    };
    etape(r.tasseMs, 'Quad.easeOut', tasser, () => etape(r.fonduMs, 'Linear', (part) => {
      if (fantome.visible && image.active) { image.setAlpha(part); fantome.setAlpha(1 - part); }
    }, () => etape(r.rebondMs, 'Back.easeOut', (part) => tasser(1 - part), () => {
      this.finirLaMontee(id);
      this.eclat(id);
    })));
  }

  // La montée s'arrête là où elle en est : l'image reprend son niveau, le fantôme s'en va.
  finirLaMontee(id) {
    const montee = this.montees.get(id);
    if (!montee) return;
    this.montees.delete(id);
    montee.compteur?.stop();
    montee.fantome.destroy();
    const image = this.images().get(id);
    if (image?.active) image.setAlpha(1);
    this.afficher(id);
  }

  // Un nuage de poussière autour du pied, et une gerbe d'étincelles.
  souleverLaPoussiere(image, { poussiere, etincellesMs }) {
    const pied = pointDeLImage(image, [0.5, poussiere.piedPart]);
    for (let n = 0; n < poussiere.nuages; n += 1) {
      const part = (n / Math.max(1, poussiere.nuages - 1) - 0.5) * 2;
      const x = pied.x + part * poussiere.ecartPart * image.displayWidth;
      const nuage = this.scene.add.circle(x, pied.y, poussiere.taillePx * (0.7 + Math.random() * 0.6), couleur(poussiere.couleur), 0.85).setDepth(image.depth + DEVANT * 3);
      this.scene.tweens.add({
        targets: nuage, y: pied.y - poussiere.monteePx * (0.6 + Math.random() * 0.8), x: x + part * poussiere.taillePx, scale: 2.2, alpha: 0,
        duration: poussiere.dureeMs * (0.8 + Math.random() * 0.4), ease: 'Quad.easeOut', onComplete: () => nuage.destroy(),
      });
    }
    const milieu = pointDeLImage(image, [0.5, 0.5]);
    const gerbe = poserDesParticules(this.scene, 'etincelles', milieu.x, milieu.y, { profondeur: image.depth + DEVANT * 4, zone: [image.displayWidth * 0.5, image.displayHeight * 0.3] });
    if (!gerbe) return;
    const vie = lireDonnees(ZONE).particules.etincelles.dureeMs[1];
    this.scene.time.delayedCall(etincellesMs, () => gerbe.stop());
    this.scene.time.delayedCall(etincellesMs + vie, () => gerbe.destroy());
  }

  // L'éclat de l'amélioration, à la fin de la transformation. La rénovation (niveau 1) et le manoir ont eu le leur tout de
  // suite (leur célébration : data/socle/effets, sensations.celebrationsParBatiment).
  eclat(id) {
    const { celebrationsParBatiment } = lireDonnees('socle/effets').sensations;
    if (niveauDuBatiment(id) <= 1 || celebrationsParBatiment?.[id]) return;
    celebrer('ameliorationFinie', this.positionALEcran(id));
  }

  // ----- Le saut d'un bâtiment touché -----

  sauter(id) {
    const image = this.images().get(id);
    if (!image?.active || effetsReduits() || this.montees.has(id) || this.sauts.has(id) || !ficheDuBatiment(id)) return;
    const { hauteurPx, dureeMs } = reglages().saut;
    const base = image.y;
    const fin = () => this.finirLeSaut(id);
    const compteur = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: dureeMs, ease: 'Sine.easeInOut',
      onUpdate: (c) => { if (image.active) image.y = base - Math.sin(Math.PI * c.getValue()) * hauteurPx; },
      onComplete: fin,
    });
    this.sauts.set(id, { compteur, base, image });
  }

  finirLeSaut(id) {
    const saut = this.sauts.get(id);
    if (!saut) return;
    this.sauts.delete(id);
    saut.compteur.stop();
    if (saut.image.active) saut.image.y = saut.base;
  }

  // ----- Ce qui bouge -----

  // Un bâtiment produit si sa réserve a monté depuis le dernier compte ; une réserve qui baisse (une récolte) ne dit rien.
  suivreLaProduction(id) {
    const avant = this.reserves.get(id);
    const actuelle = reserveDe(id);
    this.reserves.set(id, actuelle);
    if (avant === undefined || actuelle < avant) return;
    if (actuelle > avant) this.produisent.add(id);
    else this.produisent.delete(id);
  }

  animationsVoulues() {
    const voulues = new Map();
    if (effetsReduits()) return voulues;
    for (const [id, image] of this.images()) {
      const liste = reglages().batiments[id];
      if (!liste || !image.active || !image.visible || niveauDuBatiment(id) < 1) continue;
      const visuel = nomDuVisuel(id);
      liste.forEach((fiche, rang) => {
        const place = selonLeVisuel(fiche.place, visuel);
        if (!place) return;
        const point = pointDeLImage(image, place);
        if (this.estDegage(point.x, point.y)) voulues.set(`${id}:${rang}:${visuel}`, { id, fiche, place, visuel });
      });
    }
    return voulues;
  }

  reglerLesAnimations() {
    const voulues = this.animationsVoulues();
    for (const [cle, animation] of this.animations) {
      if (voulues.has(cle)) continue;
      animation.conteneur.getData('emetteur')?.destroy();
      animation.conteneur.destroy();
      this.animations.delete(cle);
    }
    for (const [cle, { id, fiche, place, visuel }] of voulues) {
      this.suivreLaProduction(id);
      if (this.animations.has(cle)) continue;
      const image = this.images().get(id);
      const conteneur = this.scene.add.container(0, 0).setDepth(image.depth + DEVANT).setVisible(false);
      const mettreAJour = SORTES[fiche.sorte]?.(this.scene, conteneur, { fiche, visuel, image });
      if (mettreAJour) this.animations.set(cle, { id, place, quand: fiche.quand, conteneur, mettreAJour });
      else conteneur.destroy();
    }
  }

  mettreAJour(temps, delta) {
    this.depuisMs += delta;
    if (this.depuisMs >= reglages().rafraichissementMs) {
      this.depuisMs = 0;
      this.reglerLesAnimations();
    }
    for (const animation of this.animations.values()) {
      const image = this.images().get(animation.id);
      const visible = Boolean(image?.active) && image.visible && !this.montees.has(animation.id) && this.aLEcran(image);
      animation.conteneur.setVisible(visible);
      if (visible) {
        const { x, y } = pointDeLImage(image, animation.place);
        animation.conteneur.setPosition(x, y).setDepth(image.depth + DEVANT);
      }
      if (visible || animation.conteneur.getData('emetteur')) {
        animation.mettreAJour(temps, delta, animation.quand === 'toujours' || this.produisent.has(animation.id));
      }
    }
  }
}
