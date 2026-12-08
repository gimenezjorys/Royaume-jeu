// Le brouillard de la vue ville (phase 6, document §3.10 ; phase 7, mission Romain 2 : brouillard continu) :
// - un seul calque sur tout le monde et son débord (une texture de rendu à basse résolution), opaque, troué de clairières
//   aux bords doux : autour de chaque emplacement révélé (rayonDeRevelation de la guerre) et le long des chemins ; une
//   clairière nouvelle s'ouvre en ouvertureMs ;
// - des nuages qui dérivent lentement par-dessus et s'effacent près des clairières ;
// - un second calque, plus sombre, sur les emplacements révélés d'un quartier encore gardé par des ennemis (estGarde),
//   avec deux ou trois silhouettes de ses ennemis et un bouton « Libérer » (la vue ville ouvre la fenêtre de libération) ;
//   le même voile, plus petit, sur chaque bâtiment occupé (phase 8, mission Jorys 3 : batimentOccupe), avec les siens ;
// - une tache de brouillard sur chaque emplacement pas encore révélé qui tombe dans une clairière ou sur un chemin (phase 8,
//   mission Romain 1, retour T17) : ce qui n'est pas révélé reste caché ; à sa révélation, elle se dissipe en dissipationMs.
// - phase 8 (mission Romain 5, E12 recommandation A) : une clairière peut être ovale (rayonY) ; la ville en fait une seule,
//   qui grandit doucement à chaque révélation au lieu d'ouvrir un trou, bordée d'une couronne de nuages (clé couronne).
// - corrections du 23 novembre 2026 (demande de Jorys) : la zone claire a son propre bord, plus étroit (zone.douceur), et
//   la vue ville la calcule pour que chaque bâtiment montré soit entièrement dans sa partie nette ; la couronne de nuages
//   se pose sur ce bord et non plus sur les bâtiments ; plus de taches dans la zone ovale (zone.taches).
// Aucune image nouvelle : les pinceaux (disques aux bords doux) sont dessinés en code ; les ennemis sont ceux de la guerre.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.brouillard.

import { ennemisDesZones, imageDuCombattant } from '../../guerre/guerre.js';
import { chargerUneImage, densite } from './jeu.js';
import { styleDuTexte } from './textes.js';

const TAILLE_DU_PINCEAU = 128; // px de la texture d'un pinceau (un disque aux bords doux)
const ETAPES_DU_DEGRADE = 8;
const PINCEAU_DES_CLAIRIERES = 'brouillard-pinceau';
const PINCEAU_DES_GARDES = 'brouillard-pinceau-garde';
const PINCEAU_DES_TACHES = 'brouillard-pinceau-tache';
const PINCEAU_DE_LA_ZONE = 'brouillard-pinceau-zone'; // la zone claire de la ville a son propre bord (zone.douceur)
const PROFONDEURS = { nuages: 1, couronne: 2, gardes: 10, silhouettes: 11, boutons: 12 }; // au-dessus du brouillard
const CLE_DE_LA_VILLE = 'ville'; // la clairière ovale de la ville, que borde la couronne de nuages
const PX2_PAR_MILLION = 1e6;

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

function cleDeLEnnemi(id) {
  return `ennemi-${id}`;
}

// Une courbe douce de 0 à 1.
function lisser(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// Ce qui reste du brouillard à une part t du rayon d'une clairière : rien jusqu'à 1 - douceur, puis il revient en douceur.
function effacement(t, douceur) {
  if (t <= 1 - douceur) return 1;
  return 1 - lisser((t - (1 - douceur)) / douceur);
}

// Un pinceau : un disque d'une couleur, plein au centre, aux bords doux (le même profil que effacement).
function creerUnPinceau(scene, cle, teinte, douceur) {
  if (scene.textures.exists(cle)) return;
  const texture = scene.textures.createCanvas(cle, TAILLE_DU_PINCEAU, TAILLE_DU_PINCEAU);
  const contexte = texture.getContext();
  const demi = TAILLE_DU_PINCEAU / 2;
  const { r, g, b } = Phaser.Display.Color.IntegerToColor(teinte);
  const degrade = contexte.createRadialGradient(demi, demi, 0, demi, demi, demi);
  degrade.addColorStop(0, `rgba(${r},${g},${b},1)`);
  for (let i = 0; i <= ETAPES_DU_DEGRADE; i++) {
    const t = 1 - douceur + (douceur * i) / ETAPES_DU_DEGRADE;
    degrade.addColorStop(t, `rgba(${r},${g},${b},${effacement(t, douceur)})`);
  }
  contexte.fillStyle = degrade;
  contexte.fillRect(0, 0, TAILLE_DU_PINCEAU, TAILLE_DU_PINCEAU);
  texture.refresh();
}

function cleDuNuage(rang) {
  return `brouillard-nuage-${rang}`;
}

// À appeler dans preload : les images des ennemis qui gardent les quartiers et occupent les bâtiments (data/guerre, clé zones).
export function chargerLeBrouillard(scene, reglagesDuBrouillard) {
  const { garde, ennemiPx } = reglagesDuBrouillard;
  const taille = Math.ceil(Math.max(garde.silhouettePx, ennemiPx) * densite() * 1.6);
  for (const id of ennemisDesZones()) chargerUneImage(scene, cleDeLEnnemi(id), imageDuCombattant('ennemi', id), taille);
}

export class Brouillard {
  // reglages() : la clé ville.brouillard ; monde : le rectangle de la ville en px ; casePx : la taille d'une case.
  constructor(scene, { reglages, monde, casePx }) {
    this.scene = scene;
    this.reglages = reglages;
    this.casePx = casePx;
    const r = reglages();
    this.etendue = { x: monde.x - r.debordPx, y: monde.y - r.debordPx, largeur: monde.largeur + 2 * r.debordPx, hauteur: monde.hauteur + 2 * r.debordPx };
    this.clairieres = new Map(); // cle → { x, y, rayon, ouverture (0 à 1 pendant qu'elle s'ouvre) }
    this.gardes = new Map(); // zone → { places, presence (0 à 1), objets, bouton, titre }
    this.taches = new Map(); // cle → { x, y, rayon, presence (1 posée, jusqu'à 0 en se dissipant) }
    this.sale = true; // les calques sont à redessiner
    creerUnPinceau(scene, PINCEAU_DES_CLAIRIERES, 0xffffff, r.douceur);
    if (r.zone?.douceur) creerUnPinceau(scene, PINCEAU_DE_LA_ZONE, 0xffffff, r.zone.douceur);
    creerUnPinceau(scene, PINCEAU_DES_GARDES, couleur(r.garde.couleur), r.douceur);
    // Phase 8 (Romain 5) : une tache peut avoir sa couleur et sa douceur (un petit nuage clair dans la zone claire).
    creerUnPinceau(scene, PINCEAU_DES_TACHES, couleur(r.couleurDesTaches ?? r.couleur), r.douceurDesTaches ?? r.douceur);
    r.nuages.couleurs.forEach((teinte, rang) => creerUnPinceau(scene, cleDuNuage(rang), couleur(teinte), 1));
    this.calque = this.creerUnCalque(r.profondeur);
    this.calqueDesGardes = this.creerUnCalque(r.profondeur + PROFONDEURS.gardes).setAlpha(r.garde.opacite);
    this.poserLesNuages();
    this.poserLaCouronne();
  }

  // Une texture de rendu sur toute l'étendue, à la résolution pasPx (le brouillard est doux : une texture fine ne sert à rien).
  creerUnCalque(profondeur) {
    const { pasPx } = this.reglages();
    const { x, y, largeur, hauteur } = this.etendue;
    return this.scene.add.renderTexture(x, y, Math.ceil(largeur / pasPx), Math.ceil(hauteur / pasPx)).setOrigin(0, 0).setScale(pasPx).setDepth(profondeur);
  }

  // ----- Clairières -----

  // clairieres : [{ cle, x, y, rayon, effet }] en px du monde. Avec effet, une clairière qui n'y était pas s'ouvre en
  // dureeMs (ouvertureMs par défaut ; plus lentement pendant la scène de révélation) ; une clairière qui porte son propre
  // effet (vrai ou faux) en décide elle-même (un lieu du dehors nouveau).
  // Une clairière qui change de forme (la zone ovale de la ville) grandit doucement en dureeMs avec effet.
  poser(clairieres, { effet = false, dureeMs = this.reglages().ouvertureMs } = {}) {
    const voulues = new Map(clairieres.map((c) => [c.cle, c]));
    const nouvelles = [];
    for (const cle of [...this.clairieres.keys()]) if (!voulues.has(cle)) { this.clairieres.delete(cle); this.sale = true; }
    for (const [cle, c] of voulues) {
      const avant = this.clairieres.get(cle);
      const rayonY = c.rayonY ?? c.rayon;
      if (avant && avant.vers.x === c.x && avant.vers.y === c.y && avant.vers.rayon === c.rayon && avant.vers.rayonY === rayonY) continue;
      // douceur : le bord propre à cette clairière (la zone claire de la ville), sinon celui de tout le brouillard.
      const vers = { x: c.x, y: c.y, rayon: c.rayon, rayonY, douceur: c.douceur ?? null };
      if (avant && (c.effet ?? effet)) { this.grandir(avant, vers, dureeMs); continue; }
      const ouvrir = !avant && (c.effet ?? effet);
      const clairiere = { ...vers, vers, ouverture: avant ? avant.ouverture : ouvrir ? 0 : 1 };
      this.clairieres.set(cle, clairiere);
      if (ouvrir) nouvelles.push(clairiere);
      this.sale = true;
    }
    if (nouvelles.length) this.ouvrir(nouvelles, dureeMs);
  }

  // La clairière passe de sa forme actuelle à la nouvelle, en douceur.
  grandir(clairiere, vers, dureeMs) {
    const de = { x: clairiere.x, y: clairiere.y, rayon: clairiere.rayon, rayonY: clairiere.rayonY };
    clairiere.vers = vers;
    this.scene.tweens.addCounter({
      from: 0, to: 1, duration: dureeMs, ease: 'Sine.easeInOut',
      onUpdate: (tween) => {
        if (clairiere.vers !== vers) return;
        const t = tween.getValue();
        clairiere.douceur = vers.douceur;
        for (const cle of ['x', 'y', 'rayon', 'rayonY']) clairiere[cle] = de[cle] + (vers[cle] - de[cle]) * t;
        this.sale = true;
      },
      onComplete: () => { if (clairiere.vers === vers) Object.assign(clairiere, vers); this.sale = true; },
    });
  }

  ouvrir(clairieres, dureeMs) {
    this.scene.tweens.addCounter({
      from: 0, to: 1, duration: dureeMs, ease: 'Sine.easeOut',
      onUpdate: (tween) => { for (const c of clairieres) c.ouverture = tween.getValue(); this.sale = true; },
      onComplete: () => { for (const c of clairieres) c.ouverture = 1; this.sale = true; },
    });
  }

  // Ce qui reste du brouillard en un point du monde (0 : dégagé, jusqu'à son opacité). marge : comme si le point était plus
  // près des clairières. finale : avec les clairières déjà toutes ouvertes.
  densiteEn(x, y, { marge = 0, finale = false, sansTaches = false } = {}) {
    const { douceur, opacite } = this.reglages();
    const tache = sansTaches ? 0 : this.densiteDesTaches(x, y, finale);
    let reste = 1;
    for (const c of this.clairieres.values()) {
      const geometrie = finale ? c.vers : c;
      const ouverture = finale ? 1 : c.ouverture;
      const rx = geometrie.rayon * ouverture;
      const ry = geometrie.rayonY * ouverture;
      if (rx <= 0 || ry <= 0) continue;
      // Une clairière loin du point (la plupart, depuis que le brouillard couvre aussi le dehors) est écartée sans racine.
      if (Math.abs(x - geometrie.x) >= rx + marge || Math.abs(y - geometrie.y) >= ry + marge) continue;
      // La distance au centre en part du rayon (ovale), moins la marge rapportée au rayon moyen.
      const t = Math.hypot((x - geometrie.x) / rx, (y - geometrie.y) / ry) - (2 * marge) / (rx + ry);
      if (t >= 1) continue;
      reste *= 1 - effacement(Math.max(0, t), geometrie.douceur ?? douceur);
      if (reste <= 0) return tache;
    }
    return Math.max(reste * opacite, tache);
  }

  // Le brouillard des taches en un point (finale : les taches qui se dissipent comptent déjà pour rien).
  densiteDesTaches(x, y, finale) {
    const { douceur, opacite } = this.reglages();
    let plus = 0;
    for (const t of this.taches.values()) {
      const presence = finale && t.dissipe ? 0 : t.presence;
      if (presence <= 0 || Math.abs(x - t.x) >= t.rayon || Math.abs(y - t.y) >= t.rayon) continue;
      const distance = Math.hypot(x - t.x, y - t.y);
      if (distance < t.rayon) plus = Math.max(plus, presence * opacite * effacement(distance / t.rayon, douceur));
    }
    return plus;
  }

  // taches : [{ cle, x, y, rayon }] : les emplacements cachés qui tombent dans une clairière. Une tache qui n'est plus
  // voulue (son emplacement vient d'être révélé) se dissipe en dissipationMs ; sans effet, elle part d'un coup.
  poserLesTaches(taches, { effet = false } = {}) {
    const voulues = new Map(taches.map((t) => [t.cle, t]));
    for (const [cle, t] of this.taches) {
      if (voulues.has(cle) || t.dissipe) continue;
      if (!effet) { this.taches.delete(cle); this.sale = true; continue; }
      t.dissipe = true;
      this.scene.tweens.addCounter({
        from: 1, to: 0, duration: this.reglages().dissipationMs, ease: 'Sine.easeInOut',
        onUpdate: (tween) => { t.presence = tween.getValue(); this.sale = true; },
        onComplete: () => { if (this.taches.get(cle) === t) this.taches.delete(cle); this.sale = true; },
      });
    }
    for (const [cle, voulue] of voulues) {
      const avant = this.taches.get(cle);
      if (avant && !avant.dissipe && avant.x === voulue.x && avant.y === voulue.y && avant.rayon === voulue.rayon) continue;
      this.taches.set(cle, { x: voulue.x, y: voulue.y, rayon: voulue.rayon, presence: 1 });
      this.sale = true;
    }
  }

  // Vrai si un point est sorti du brouillard (on y voit, on peut y toucher).
  estDegage(x, y) {
    return this.densiteEn(x, y, { finale: true }) <= this.reglages().seuilDegage;
  }

  // Le rectangle qui contient toutes les clairières (à leur rayon entier), ou null.
  rectangleDegage() {
    let rectangle = null;
    for (const { vers: c } of this.clairieres.values()) {
      const gauche = c.x - c.rayon;
      const haut = c.y - c.rayonY;
      const droite = c.x + c.rayon;
      const bas = c.y + c.rayonY;
      rectangle = rectangle
        ? { gauche: Math.min(rectangle.gauche, gauche), haut: Math.min(rectangle.haut, haut), droite: Math.max(rectangle.droite, droite), bas: Math.max(rectangle.bas, bas) }
        : { gauche, haut, droite, bas };
    }
    return rectangle && { x: rectangle.gauche, y: rectangle.haut, largeur: rectangle.droite - rectangle.gauche, hauteur: rectangle.bas - rectangle.haut };
  }

  // Un coup de pinceau par disque, en une seule passe ; efface le calque (clairières) ou y peint (gardes).
  peindre(calque, cle, disques, effacer) {
    const { pasPx } = this.reglages();
    calque.beginDraw();
    for (const { x, y, rayon, rayonY = rayon, alpha = 1 } of disques) {
      if (rayon <= 0 || rayonY <= 0 || alpha <= 0) continue;
      const scaleX = (2 * rayon) / pasPx / TAILLE_DU_PINCEAU;
      const scaleY = (2 * rayonY) / pasPx / TAILLE_DU_PINCEAU;
      calque.stamp(cle, null, (x - this.etendue.x) / pasPx, (y - this.etendue.y) / pasPx, { scaleX, scaleY, alpha, erase: effacer, skipBatch: true });
    }
    calque.endDraw(effacer);
  }

  dessiner() {
    const r = this.reglages();
    this.sale = false;
    this.calque.clear();
    this.calque.fill(couleur(r.couleur), r.opacite);
    const disque = (c) => ({ x: c.x, y: c.y, rayon: c.rayon * c.ouverture, rayonY: c.rayonY * c.ouverture });
    const toutes = [...this.clairieres.values()];
    const aLaZone = (c) => c.douceur !== null && c.douceur !== undefined && this.scene.textures.exists(PINCEAU_DE_LA_ZONE);
    this.peindre(this.calque, PINCEAU_DES_CLAIRIERES, toutes.filter((c) => !aLaZone(c)).map(disque), true);
    this.peindre(this.calque, PINCEAU_DE_LA_ZONE, toutes.filter(aLaZone).map(disque), true);
    this.placerLaCouronne();
    const taches = [...this.taches.values()].map((t) => ({ x: t.x, y: t.y, rayon: t.rayon, alpha: t.presence }));
    if (taches.length) this.peindre(this.calque, PINCEAU_DES_TACHES, taches, false);
    this.calqueDesGardes.clear();
    const disques = [];
    for (const garde of this.gardes.values()) {
      for (const place of garde.places) {
        const ouverture = this.clairieres.get(place.id)?.ouverture ?? 1;
        disques.push({ x: place.x, y: place.y, rayon: place.rayon * ouverture, rayonY: (place.rayonY ?? place.rayon) * ouverture, alpha: garde.presence });
      }
    }
    if (disques.length) this.peindre(this.calqueDesGardes, PINCEAU_DES_GARDES, disques, false);
  }

  // ----- Nuages -----

  // Des nuages répartis sur l'étendue (toujours aux mêmes places au départ), qui dérivent dans la direction du vent ; leur
  // nombre suit la taille de l'étendue (densite par million de px²).
  poserLesNuages() {
    const { nuages } = this.reglages();
    const angle = Phaser.Math.DegToRad(nuages.directionDegres);
    const nombre = Math.round((nuages.densite * this.etendue.largeur * this.etendue.hauteur) / PX2_PAR_MILLION);
    let graine = 7;
    const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
    this.nuages = Array.from({ length: nombre }, (_, rang) => {
      const taille = nuages.taillePx[0] + hasard() * (nuages.taillePx[1] - nuages.taillePx[0]);
      const vitesse = nuages.vitessePx * (1 - nuages.variation / 2 + hasard() * nuages.variation);
      const image = this.scene.add.image(this.etendue.x + hasard() * this.etendue.largeur, this.etendue.y + hasard() * this.etendue.hauteur, cleDuNuage(rang % nuages.couleurs.length));
      image.setDisplaySize(taille, taille * nuages.aplatissement).setDepth(this.reglages().profondeur + PROFONDEURS.nuages).setAlpha(0);
      return { image, taille, vx: Math.cos(angle) * vitesse, vy: Math.sin(angle) * vitesse };
    });
  }

  // Un nuage ne se voit que sur le brouillard : il s'efface quand il approche d'une clairière.
  deriver(deltaMs) {
    const { nuages } = this.reglages();
    const { x, y, largeur, hauteur } = this.etendue;
    for (const nuage of this.nuages) {
      const { image, taille } = nuage;
      image.x += (nuage.vx * deltaMs) / 1000;
      image.y += (nuage.vy * deltaMs) / 1000;
      if (image.x < x - taille / 2) image.x += largeur + taille;
      else if (image.x > x + largeur + taille / 2) image.x -= largeur + taille;
      if (image.y < y - taille / 2) image.y += hauteur + taille;
      else if (image.y > y + hauteur + taille / 2) image.y -= hauteur + taille;
      image.setAlpha(nuages.opacite * this.densiteEn(image.x, image.y, { marge: taille * nuages.marge }));
    }
  }

  // ----- Couronne de nuages (phase 8, mission Romain 5) -----

  // Des nuages qui se chevauchent tout autour de la zone claire de la ville ; cachés sans elle (scène de la route).
  poserLaCouronne() {
    const { couronne, nuages } = this.reglages();
    this.couronne = [];
    if (!couronne) return;
    let graine = 11;
    const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
    for (let rang = 0; rang < couronne.nombre; rang++) {
      const taille = couronne.taillePx[0] + hasard() * (couronne.taillePx[1] - couronne.taillePx[0]);
      const image = this.scene.add.image(0, 0, cleDuNuage(rang % nuages.couleurs.length)).setVisible(false);
      image.setDisplaySize(taille, taille * nuages.aplatissement).setDepth(this.reglages().profondeur + PROFONDEURS.couronne).setAlpha(couronne.opacite);
      const decalage = (hasard() - 0.5) * couronne.desordre;
      this.couronne.push({ image, taille, angle: ((rang + decalage) / couronne.nombre) * Math.PI * 2, phase: hasard() * Math.PI * 2 });
    }
  }

  // Les nuages de la couronne suivent le bord de la zone claire (ils grandissent avec elle).
  placerLaCouronne() {
    const ville = this.clairieres.get(CLE_DE_LA_VILLE);
    const { couronne, nuages } = this.reglages();
    for (const nuage of this.couronne) {
      nuage.image.setVisible(Boolean(ville));
      if (!ville) continue;
      // Le centre du nuage est au-delà du bord, d'une part de sa taille : il couvre le bord, pas les bâtiments.
      const rx = ville.rayon * ville.ouverture + nuage.taille * couronne.dehorsPart;
      const ry = ville.rayonY * ville.ouverture + nuage.taille * nuages.aplatissement * couronne.dehorsPart;
      nuage.x = ville.x + Math.cos(nuage.angle) * rx;
      nuage.y = ville.y + Math.sin(nuage.angle) * ry;
      nuage.image.setPosition(nuage.x, nuage.y);
    }
  }

  // Les nuages de la couronne respirent un peu.
  bercerLaCouronne(tempsMs) {
    const { couronne } = this.reglages();
    if (!couronne) return;
    for (const nuage of this.couronne) {
      if (!nuage.image.visible) continue;
      nuage.image.setPosition(nuage.x + Math.sin(tempsMs / couronne.bercementMs + nuage.phase) * couronne.bercementPx, nuage.y);
    }
  }

  // ----- Quartiers gardés -----

  // gardes : [{ zone, cible, titre, places: [{ id, x, y, rayon }], ennemis: [id] }] : un quartier gardé (zone : son id) ou
  // un bâtiment occupé (zone : une clé à lui) ; cible : ce que la fenêtre « libérer » libère. Une garde qui n'est plus
  // voulue s'efface ; avec effet, une garde nouvelle apparaît en fondu.
  poserLesGardes(gardes, { effet = false } = {}) {
    const voulues = new Map(gardes.map((garde) => [garde.zone, garde]));
    for (const [zone, garde] of this.gardes) {
      if (!voulues.has(zone) && !garde.part) this.effacerLaGarde(zone, garde);
    }
    for (const [zone, voulue] of voulues) {
      const avant = this.gardes.get(zone);
      const signature = JSON.stringify([voulue.places.map((p) => [p.id, p.x, p.y]), voulue.ennemis, voulue.titre]);
      if (avant && !avant.part && avant.signature === signature) continue;
      if (avant) this.retirerLaGarde(zone);
      this.poserUneGarde({ ...voulue, signature }, effet && !avant);
    }
    this.ecarterLesBoutons();
    this.sale = true;
  }

  // Des gardes voisines (la scierie, la carrière et la mine occupées côte à côte) : un bouton « Libérer » qui toucherait,
  // avec son nom, celui d'un voisin déjà placé monte d'un rang, au premier rang libre (ils se placent de gauche à droite).
  ecarterLesBoutons() {
    const { ecartEntreGardesPx = 0 } = this.reglages().garde;
    const places = [];
    const gardes = [...this.gardes.values()].filter((garde) => !garde.part).sort((a, b) => a.bouton.origine.x - b.bouton.origine.x);
    for (const { bouton } of gardes) {
      const demi = bouton.largeurTotale / 2 + ecartEntreGardesPx / 2;
      const rang = bouton.hauteurTotale + ecartEntreGardesPx;
      const boite = (y) => ({ gauche: bouton.origine.x - demi, droite: bouton.origine.x + demi, haut: y - bouton.dessus - ecartEntreGardesPx / 2, bas: y + bouton.hauteur / 2 + ecartEntreGardesPx / 2 });
      const croise = (a, b) => a.gauche < b.droite && b.gauche < a.droite && a.haut < b.bas && b.haut < a.bas;
      let y = bouton.origine.y;
      while (places.some((autre) => croise(autre, boite(y)))) y -= rang;
      places.push(boite(y));
      bouton.y = y;
      bouton.conteneur.setY(y);
    }
  }

  poserUneGarde(garde, fondu) {
    const r = this.reglages().garde;
    const centre = { x: garde.places.reduce((s, p) => s + p.x, 0) / garde.places.length, y: garde.places.reduce((s, p) => s + p.y, 0) / garde.places.length };
    const haut = Math.min(...garde.places.map((p) => p.y));
    const silhouettes = this.poserLesSilhouettes(garde.ennemis, { x: centre.x, y: Math.max(...garde.places.map((p) => p.y)) + this.casePx * r.avantCases });
    const bouton = this.poserLeBouton(garde.titre, { x: centre.x, y: haut - this.casePx * r.decalageDuBoutonCases });
    const etat = { ...garde, presence: fondu ? 0 : 1, objets: [...silhouettes, bouton.conteneur], bouton };
    this.gardes.set(garde.zone, etat);
    if (!fondu) return;
    for (const objet of etat.objets) objet.setAlpha(0);
    this.scene.tweens.addCounter({
      from: 0, to: 1, duration: this.reglages().ouvertureMs,
      onUpdate: (tween) => { if (etat.part) return; etat.presence = tween.getValue(); etat.objets.forEach((objet) => objet.setAlpha(etat.presence)); this.sale = true; },
    });
  }

  // Les ennemis du quartier ou du bâtiment occupé (au plus garde.silhouettes), en rang devant les emplacements gardés :
  // leurs images peintes (celles du combat, V3 R2), à peine assombries par teinteDesEnnemis, posées sur une ombre.
  poserLesSilhouettes(ennemis, devant) {
    const r = this.reglages().garde;
    const ids = ennemis.filter((id) => this.scene.textures.exists(cleDeLEnnemi(id))).slice(0, r.silhouettes);
    const profondeur = this.reglages().profondeur + PROFONDEURS.silhouettes;
    return ids.flatMap((id, rang) => {
      const x = devant.x + (rang - (ids.length - 1) / 2) * r.silhouettePx * r.espacement;
      const y = devant.y + (rang % 2) * r.quinconcePx;
      const image = this.scene.add.image(x, y, cleDeLEnnemi(id)).setOrigin(0.5, 0.92);
      const cote = Math.max(image.frame.width, image.frame.height);
      image.setScale(r.silhouettePx / cote).setTint(couleur(r.teinteDesEnnemis)).setFlipX(rang % 2 === 1).setDepth(profondeur);
      const ombre = this.scene.add.ellipse(x, y, r.silhouettePx * 0.7, r.silhouettePx * 0.18, 0x000000, 0.35).setDepth(profondeur - 0.5);
      this.scene.tweens.add({ targets: image, angle: { from: -r.balancementDegres, to: r.balancementDegres }, duration: r.balancementMs + rang * r.decalageMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return [ombre, image];
    });
  }

  // Le bouton « Libérer » : un cartouche lisible, et au-dessus le nom du quartier gardé. Il bat doucement.
  poserLeBouton(titre, place) {
    const r = this.reglages().garde;
    const [largeur, hauteur] = r.boutonPx;
    const fond = this.scene.add.graphics();
    fond.fillStyle(couleur(r.couleurDuBouton), 1).fillRoundedRect(-largeur / 2, -hauteur / 2, largeur, hauteur, hauteur / 2);
    fond.lineStyle(r.bordDuBoutonPx, couleur(r.couleurDuBord), 1).strokeRoundedRect(-largeur / 2, -hauteur / 2, largeur, hauteur, hauteur / 2);
    const action = this.scene.add.text(0, 0, titre.action, { ...styleDuTexte('nom', r.tailleDuTextePx, { fond: 'clair' }), align: 'center' }).setOrigin(0.5);
    const nom = this.scene.add.text(0, -hauteur / 2 - r.ecartDuTitrePx, titre.nom, { ...styleDuTexte('nom', r.tailleDuTitrePx), align: 'center' }).setOrigin(0.5, 1);
    const conteneur = this.scene.add.container(place.x, place.y, [fond, action, nom]).setDepth(this.reglages().profondeur + PROFONDEURS.boutons);
    this.scene.tweens.add({ targets: [fond, action], scale: r.battement, duration: r.battementMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // origine : sa place voulue ; dessus : ce qui dépasse au-dessus de son centre (le nom compris), pour ecarterLesBoutons.
    const dessus = hauteur / 2 + r.ecartDuTitrePx + nom.height;
    return {
      conteneur, x: place.x, y: place.y, largeur, hauteur, origine: { x: place.x, y: place.y },
      largeurTotale: Math.max(largeur, nom.width), dessus, hauteurTotale: dessus + hauteur / 2,
    };
  }

  retirerLaGarde(zone) {
    const garde = this.gardes.get(zone);
    if (!garde) return;
    this.scene.tweens.killTweensOf(garde.objets);
    garde.objets.forEach((objet) => objet.destroy());
    this.gardes.delete(zone);
    this.sale = true;
  }

  // Le quartier vient d'être libéré : son calque sombre, ses ennemis et son bouton s'effacent.
  effacerLaGarde(zone, garde) {
    garde.part = true;
    const depart = garde.presence;
    this.scene.tweens.addCounter({
      from: depart, to: 0, duration: this.reglages().ouvertureMs,
      onUpdate: (tween) => { garde.presence = tween.getValue(); garde.objets.forEach((objet) => objet.setAlpha(garde.presence)); this.sale = true; },
      onComplete: () => { if (this.gardes.get(zone) === garde) this.retirerLaGarde(zone); },
    });
  }

  // La garde touchée en (x, y) du monde (son bouton, ou près d'un de ses emplacements) : sa clé, ou null.
  gardeTouchee(x, y) {
    const { douceur } = this.reglages();
    for (const [zone, garde] of this.gardes) {
      if (garde.part) continue;
      const { bouton } = garde;
      if (Math.abs(x - bouton.x) <= bouton.largeur / 2 && Math.abs(y - bouton.y) <= bouton.hauteur / 2) return zone;
      if (garde.places.some((p) => Math.hypot(x - p.x, y - p.y) <= p.rayon * (1 - douceur / 2))) return zone;
    }
    return null;
  }

  // Le bouton « Libérer » d'un quartier gardé, en px du monde, ou null.
  pointDeLaGarde(zone) {
    const garde = this.gardes.get(zone);
    return garde && !garde.part ? { x: garde.bouton.x, y: garde.bouton.y } : null;
  }

  // ----- À chaque image -----

  mettreAJour(deltaMs) {
    if (this.sale) this.dessiner();
    this.deriver(deltaMs);
    this.bercerLaCouronne(this.scene.time.now);
  }
}
