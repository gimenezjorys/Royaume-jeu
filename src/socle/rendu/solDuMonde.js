// Le sol du monde (V2, G3+) : une fiche par contrée (et le pré du royaume), posées bord à bord et fondues sur leurs
// coutures. Tant que la peinture d'une contrée n'est pas au registre (imagePeinte), son sol est dessiné en code : des
// tuiles du sol de son biome, teintées du milieu au bord, dont l'opacité tombe à zéro vers l'herbe (un coin de tuile =
// une opacité et une teinte : aucune texture de plus), et des décors semés toujours aux mêmes places. Le jour où la
// peinture arrive, elle remplace tout cela, découpée en morceaux dont le bord s'efface : aucune ligne de code à changer.
// Mémoire (piège 31) : aucune texture de la taille du monde ; les sols sont réduits à texturePx et partagés ; une
// contrée hors de la vue rend ses tuiles, ses décors et sa texture.
// Réglages : data/socle/rendu, clé monde.peint.

import { lireDonnees } from '../noyau/noyau.js';
import { imageDe, imagePeinte } from '../effets/images.js';
import { hasardFixe } from './biomes.js';
import { poserUnArbre, poserUnBuisson } from './decors.js';
import { adresse } from './jeu.js';

const ZONE = 'socle/rendu';
const BLANC = 'monde:blanc';
// Phaser garde la même scène d'une ouverture à l'autre : un chargement lancé avant la fermeture peut finir pendant
// l'ouverture suivante. Chaque ouverture a donc ses propres clés de textures (tour), et ignore ce qui revient d'une autre.
let tours = 0;

function reglages() {
  return lireDonnees(ZONE).monde.peint;
}

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

function melange([de, vers], part) {
  const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.HexStringToColor(de), Phaser.Display.Color.HexStringToColor(vers), 100, Math.round(part * 100));
  return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
}

function borner(valeur) {
  return Math.max(0, Math.min(1, valeur));
}

// La clé d'une image de décor chargée par la carte (monde.js les charge dans preload).
export function cleDuDecor(chemin) {
  return `monde:${chemin}`;
}

// Les chemins des images de décor à charger (les arbres et les buissons sont ceux de la ville, déjà chargés).
export function imagesDesDecorsDuMonde() {
  const chemins = new Set();
  for (const fiche of reglages().contrees) {
    for (const decor of fiche.decors ?? []) {
      if (['arbre', 'buisson'].includes(decor.image)) continue;
      const chemin = decor.image.includes('/') ? decor.image : imageDe(decor.image);
      if (chemin) chemins.add(chemin);
    }
  }
  return [...chemins];
}

export class SolDuMonde {
  // obstacles() : [{ x, y, rayon }] en px du monde, là où aucun décor ne se pose (lieux, routes, eau).
  constructor(scene, { obstacles }) {
    this.scene = scene;
    this.obstacles = obstacles;
    this.tour = ++tours;
    balayerLesAnciensTours(scene.textures, this.tour);
    this.contrees = reglages().contrees.map((fiche, rang) => ({ fiche, rang, objets: null }));
    this.usages = new Map(); // clé de texture → { compte, enCours }
    if (!scene.textures.exists(BLANC)) {
      const blanc = scene.textures.createCanvas(BLANC, 4, 4);
      blanc.context.fillStyle = '#ffffff';
      blanc.context.fillRect(0, 0, 4, 4);
      blanc.refresh();
    }
    this.horloge = scene.time.addEvent({ delay: reglages().verificationMs, loop: true, callback: () => this.mettreAJour() });
    scene.events.once('shutdown', () => this.detruire());
    this.mettreAJour();
  }

  // Vrai si la contrée touche la vue de la caméra (et margeDeVuePx autour).
  enVue({ x, y, largeurPx, hauteurPx }) {
    const camera = this.scene.cameras.main;
    const marge = reglages().margeDeVuePx;
    const centreX = camera.scrollX + camera.width / 2;
    const centreY = camera.scrollY + camera.height / 2;
    return Math.abs(x - centreX) < camera.width / camera.zoom / 2 + marge + largeurPx / 2 && Math.abs(y - centreY) < camera.height / camera.zoom / 2 + marge + hauteurPx / 2;
  }

  mettreAJour() {
    if (this.fini) return;
    for (const contree of this.contrees) {
      const vue = this.enVue(contree.fiche);
      if (vue && !contree.objets) this.montrer(contree);
      else if (!vue && contree.objets) this.cacher(contree);
    }
  }

  // Les décors sont à semer de nouveau (les routes ont changé) : ceux des contrées montrées sont reposés.
  resemer() {
    for (const contree of this.contrees) {
      if (!contree.objets || contree.peinte) continue;
      contree.decors.forEach((objet) => objet.destroy());
      contree.decors = this.semer(contree);
    }
  }

  montrer(contree) {
    const { fiche } = contree;
    contree.peinte = imagePeinte(fiche.image);
    const chemin = contree.peinte ? imageDe(fiche.image) : (fiche.sol ? imageDe(fiche.sol) : null);
    contree.cle = chemin ? `monde:${this.tour}:${contree.peinte ? 'peint' : 'sol'}:${contree.peinte ? fiche.id : fiche.sol}` : null;
    contree.objets = this.poserLesTuiles(contree);
    contree.decors = contree.peinte ? [] : this.semer(contree);
    if (contree.cle) this.prendre(contree.cle, chemin, contree.peinte);
  }

  cacher(contree) {
    contree.objets.forEach(({ image }) => image.destroy());
    contree.decors.forEach((objet) => objet.destroy());
    contree.objets = null;
    contree.decors = [];
    if (contree.cle) this.rendre(contree.cle);
  }

  // ----- Les tuiles : une grille sur la contrée, chaque coin avec son opacité et sa teinte -----

  // L'opacité (0 à 1) et la part du dégradé (0 au milieu, 1 au bord) d'un coin de la grille.
  coin(contree, i, j, colonnes, lignes) {
    const r = reglages();
    const u = (i / colonnes) * 2 - 1;
    const v = (j / lignes) * 2 - 1;
    if (contree.peinte) {
      const bord = borner((1 - Math.max(Math.abs(u), Math.abs(v))) / r.fonduPeint);
      return { opacite: bord, part: 0 };
    }
    const d = Math.hypot(u, v) + (hasardFixe(`${contree.fiche.id}:${i}:${j}`)() - 0.5) * r.ondulation;
    const a = borner((1 - d) / r.fondu);
    return { opacite: a * a * (3 - 2 * a), part: borner(d) };
  }

  poserLesTuiles(contree) {
    const r = reglages();
    const { fiche, rang } = contree;
    const colonnes = contree.peinte ? r.grillePeinte : Math.ceil(fiche.largeurPx / r.tuilePx);
    const lignes = contree.peinte ? r.grillePeinte : Math.ceil(fiche.hauteurPx / r.tuilePx);
    const largeur = fiche.largeurPx / colonnes;
    const hauteur = fiche.hauteurPx / lignes;
    const tuiles = [];
    for (let j = 0; j < lignes; j++) {
      for (let i = 0; i < colonnes; i++) {
        const coins = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].map(([ci, cj]) => this.coin(contree, ci, cj, colonnes, lignes));
        if (coins.every((c) => c.opacite <= 0)) continue;
        const image = this.scene.add.image(fiche.x - fiche.largeurPx / 2 + (i + 0.5) * largeur, fiche.y - fiche.hauteurPx / 2 + (j + 0.5) * hauteur, BLANC)
          .setDisplaySize(largeur + 1, hauteur + 1).setDepth(0.02 * (rang + 1));
        tuiles.push({ image, i, j, coins, largeur, hauteur, colonnes, lignes });
      }
    }
    for (const tuile of tuiles) this.habiller(contree, tuile);
    return tuiles;
  }

  // Donne à une tuile sa texture du moment (le sol du biome, un morceau de la peinture, ou le blanc teinté du dégradé),
  // puis ses quatre opacités et ses quatre teintes. Une tuile de sol sur deux est retournée : le motif ne se répète pas.
  habiller(contree, tuile) {
    const { fiche } = contree;
    const { image, i, j, coins, largeur, hauteur, colonnes, lignes } = tuile;
    const prete = contree.cle && this.scene.textures.exists(contree.cle);
    let ordre = [0, 1, 2, 3];
    if (prete && contree.peinte) {
      const texture = this.scene.textures.get(contree.cle);
      const source = texture.source[0];
      const nom = `${i}:${j}`;
      if (!texture.has(nom)) texture.add(nom, 0, Math.floor((i / colonnes) * source.width), Math.floor((j / lignes) * source.height), Math.ceil(source.width / colonnes), Math.ceil(source.height / lignes));
      image.setTexture(contree.cle, nom);
    } else if (prete) {
      image.setTexture(contree.cle).setFlip(i % 2 === 1, j % 2 === 1);
      // Une image retournée garde ses coins : on échange leurs valeurs pour que le fondu reste à sa place.
      if (i % 2 === 1) ordre = [ordre[1], ordre[0], ordre[3], ordre[2]];
      if (j % 2 === 1) ordre = [ordre[2], ordre[3], ordre[0], ordre[1]];
    }
    image.setDisplaySize(largeur + 1, hauteur + 1);
    const c = ordre.map((rang) => coins[rang]);
    image.setAlpha(c[0].opacite, c[1].opacite, c[2].opacite, c[3].opacite);
    if (contree.peinte && prete) image.clearTint();
    else {
      const teintes = prete ? fiche.teintes : fiche.degrade;
      image.setTint(...c.map((coin) => melange(teintes, coin.part)));
    }
  }

  // ----- Les textures : chargées quand une contrée entre dans la vue, rendues quand la dernière en sort -----

  prendre(cle, chemin, peinte) {
    const usage = this.usages.get(cle) ?? { compte: 0, enCours: false };
    this.usages.set(cle, usage);
    usage.compte += 1;
    if (this.scene.textures.exists(cle)) return this.rhabiller(cle);
    if (usage.enCours) return;
    usage.enCours = true;
    const brute = peinte ? cle : `${cle}:brute`;
    this.scene.load.image(brute, adresse(chemin));
    this.scene.load.once(`filecomplete-image-${brute}`, () => {
      usage.enCours = false;
      if (!peinte && this.scene.textures.exists(brute) && !this.scene.textures.exists(cle)) this.reduire(brute, cle);
      if (this.fini || usage.compte <= 0) this.scene.textures.remove(cle);
      else this.rhabiller(cle);
    });
    if (!this.scene.load.isLoading()) this.scene.load.start();
  }

  // Le sol d'un biome est réduit à texturePx de côté (il est vu de loin), et l'image d'origine est rendue.
  reduire(brute, cle) {
    const cote = reglages().texturePx;
    const source = this.scene.textures.get(brute).getSourceImage();
    const reduite = this.scene.textures.createCanvas(cle, cote, cote);
    reduite.context.drawImage(source, 0, 0, cote, cote);
    reduite.refresh();
    this.scene.textures.remove(brute);
  }

  rhabiller(cle) {
    for (const contree of this.contrees) {
      if (contree.cle !== cle || !contree.objets) continue;
      for (const tuile of contree.objets) this.habiller(contree, tuile);
    }
  }

  rendre(cle) {
    const usage = this.usages.get(cle);
    if (!usage) return;
    usage.compte -= 1;
    if (usage.compte <= 0 && !usage.enCours && this.scene.textures.exists(cle)) this.scene.textures.remove(cle);
  }

  // ----- Les décors semés : touffes, bosquets, rochers, toujours aux mêmes places -----

  semer(contree) {
    const { fiche } = contree;
    const hasard = hasardFixe(`decors:${fiche.id}`);
    const obstacles = this.obstacles();
    const poses = [];
    for (const decor of fiche.decors ?? []) {
      for (let n = 0; n < decor.nombre; n++) {
        // Un point dans l'ovale de la contrée, plus souvent vers le milieu que vers le bord.
        const angle = hasard() * Math.PI * 2;
        const rayon = Math.sqrt(hasard()) * 0.82;
        const x = fiche.x + Math.cos(angle) * rayon * fiche.largeurPx / 2;
        const y = fiche.y + Math.sin(angle) * rayon * fiche.hauteurPx / 2;
        const taille = decor.taillePx[0] + (decor.taillePx[1] - decor.taillePx[0]) * hasard();
        if (obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < o.rayon + taille / 2)) continue;
        const objet = this.poserUnDecor(decor.image, x, y, taille);
        if (!objet) continue;
        poses.push(objet.setDepth(y));
      }
    }
    return poses;
  }

  poserUnDecor(image, x, y, taille) {
    if (image === 'arbre') return poserUnArbre(this.scene, x, y, taille);
    if (image === 'buisson') return poserUnBuisson(this.scene, x, y, taille);
    const chemin = image.includes('/') ? image : imageDe(image);
    const cle = chemin ? cleDuDecor(chemin) : null;
    if (!cle || !this.scene.textures.exists(cle)) return null;
    return this.scene.add.image(x, y, cle).setOrigin(0.5, 0.85).setDisplaySize(taille, taille);
  }

  detruire() {
    if (this.fini) return;
    this.fini = true;
    this.horloge.remove();
    for (const contree of this.contrees) if (contree.objets) this.cacher(contree);
    const textures = this.scene.textures;
    for (const [cle, usage] of this.usages) {
      for (const nom of [cle, `${cle}:brute`]) if (textures.exists(nom)) textures.remove(nom);
      // Une image encore en chargement arrive après la fermeture : le chargeur de la scène n'écoute plus (Phaser retire
      // ses écouteurs), et elle restait pour toujours (24 Mo par visite : V3-PA1). Le gestionnaire de textures, lui, vit
      // avec le jeu : il la rend dès qu'elle arrive.
      if (usage.enCours) for (const nom of [cle, `${cle}:brute`]) textures.once(`addtexture-${nom}`, () => setTimeout(() => { if (textures.exists(nom)) textures.remove(nom); }, 0));
    }
  }
}

// Filet de sécurité : à l'ouverture de la carte, un sol ou une peinture d'une ouverture passée (monde:<tour>:sol|peint:…)
// est rendu. Les autres textures « monde: » (objets de la carte, brouillard) ne sont pas à ce fichier : on n'y touche pas.
function balayerLesAnciensTours(textures, tour) {
  for (const cle of textures.getTextureKeys()) {
    const trouve = /^monde:(\d+):(sol|peint):/.exec(cle);
    if (trouve && Number(trouve[1]) !== tour) textures.remove(cle);
  }
}
