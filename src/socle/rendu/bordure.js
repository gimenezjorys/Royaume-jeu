// Les défenses dans la bordure de la vue ville (phase 4, document §3.5 et §5) : remparts tout autour de la ville,
// une porte laissée ouverte, des tours aux quatre coins, des pièges devant les murs. Ces bâtiments de la guerre
// n'ont pas d'emplacement sur la carte : leur image suit leur niveau (charte : ruine, 1, 4, 7, 10), rien tant
// qu'ils sont à 0. Un tap sur l'un d'eux ouvre sa fiche (batiment_touche), comme pour un bâtiment de la carte.
// Images peintes (mission Jorys 8) : comme tout bâtiment, une défense prend l'image de son visuel dans le registre des
// bâtiments (data/socle/rendu, clé ville.images : remparts, tours, pieges), à son echelle et son origineY ; les pans de
// rempart des côtés gauche et droit prennent la variante <visuel>-cote si elle y est, les tours des coins de gauche
// la variante <visuel>-gauche. Sans image peinte, le SVG.
// Positions en cases (la case 0,0 est le coin en haut à gauche de la carte). Réglages : data/socle/rendu, clé ville.defenses.

import { lireDonnees } from '../noyau/noyau.js';
import { selonLEcran } from './format.js';
import { ficheDuBatiment, libererLesAnciensVisuels, niveauDuBatiment, visuelActuel, visuelPret, visuelsActuels } from './batiments.js';

const ZONE = 'socle/rendu';
const DEPARTAGE = 1e-7; // à hauteur égale, le pan de droite passe devant : son pilier couvre celui du voisin

function reglages() {
  return selonLEcran(lireDonnees(ZONE).ville);
}

function defenses() {
  return reglages().defenses;
}

// Les défenses qui ont une fiche (dans la guerre) : elles seules sont dessinées.
export function idsDesDefenses() {
  return defenses().ordre.filter((id) => ficheDuBatiment(id));
}

// Le tour de la bordure : un rectangle au milieu de la bande de cases libres.
function contour() {
  const { colonnes, lignes, bordureCases } = reglages();
  const m = bordureCases / 2;
  return { gauche: m, haut: m, droite: colonnes - m, bas: lignes - m };
}

function memePlace(a, b) {
  return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
}

// Un pan de mur au milieu de chaque case du haut et du bas du tour, sauf aux coins (les tours) et à la porte : deux pans
// voisins partagent leur pilier (l'echelle du registre fait tomber un pilier sur chaque bord de case). Sur les côtés
// gauche et droit, la variante cote (le mur vu qui s'éloigne) : une image par case, d'une tour d'angle à l'autre, sans
// trou (V2, mission G1). La lumière vient de la gauche : son ombre tombe à droite des deux côtés, la même image sert
// donc à gauche et à droite, jamais en miroir.
function placesDesRemparts() {
  const { gauche, haut, droite, bas } = contour();
  const porte = { x: defenses().porte.colonne, y: defenses().porte.ligne };
  const places = [];
  for (let x = gauche + 1; x < droite - 0.5; x++) places.push({ x, y: haut }, { x, y: bas });
  for (let y = haut + 0.5; y < bas; y++) places.push({ x: gauche, y, variante: 'cote' }, { x: droite, y, variante: 'cote' });
  return places.filter((place) => !memePlace(place, porte));
}

// Les tours des coins de gauche ont la variante gauche (tour à gauche, bout de mur à droite) : leur bout de mur
// prolonge le rempart du haut ou du bas, comme celui des tours de droite (bout de mur à gauche).
function placesDesTours() {
  const { gauche, haut, droite, bas } = contour();
  return [{ x: gauche, y: haut, variante: 'gauche' }, { x: droite, y: haut }, { x: gauche, y: bas, variante: 'gauche' }, { x: droite, y: bas }];
}

// Les pièges : les places des données (en cases), devant les murs.
function placesDesPieges() {
  return defenses().pieges.places.map(([x, y]) => ({ x, y }));
}

const PLACES = { remparts: placesDesRemparts, tours: placesDesTours, pieges: placesDesPieges };

// Toutes les places d'une défense, en px du monde (variante : celle de son image, ou null).
export function placesDe(idDefense) {
  const { casePx } = reglages();
  return (PLACES[idDefense]?.() || []).map(({ x, y, variante = null }) => ({ x: x * casePx, y: y * casePx, variante }));
}

// Vrai si le point (x, y) du monde tombe dans l'image telle qu'elle est posée (sa taille et son origine).
function contient(image, x, y) {
  const gauche = image.x - image.displayWidth * image.originX;
  const haut = image.y - image.displayHeight * image.originY;
  return x >= gauche && x <= gauche + image.displayWidth && y >= haut && y <= haut + image.displayHeight;
}

// La porte, en px du monde : là où entrent les attaques (mission 4).
export function placeDeLaPorte() {
  const { casePx } = reglages();
  return { x: defenses().porte.colonne * casePx, y: defenses().porte.ligne * casePx };
}

// À appeler dans preload : toutes les images des défenses.
export function chargerLesDefenses(charger) {
  for (const id of idsDesDefenses()) visuelsActuels(id).forEach(charger);
}

// Les images posées sur la carte, par défense ; à remettre à jour après une amélioration.
export class DefensesDeLaBordure {
  // profondeur(y) : la profondeur d'une image posée en y, la même règle que les bâtiments (le mur du haut passe derrière
  // eux, celui du bas devant).
  constructor(scene, { profondeur }) {
    this.scene = scene;
    this.profondeur = profondeur;
    this.images = new Map(); // idDefense → [images]
    for (const id of idsDesDefenses()) this.images.set(id, placesDe(id).map(({ x, y, variante }) => this.poser(id, x, y, variante)));
    this.afficherToutes();
  }

  poser(id, x, y, variante) {
    const image = this.scene.add.image(x, y, visuelActuel(id, variante).cle).setData('variante', variante).setDepth(this.profondeur(y) + x * DEPARTAGE);
    return this.habiller(id, image);
  }

  // L'image d'une défense à son niveau : la taille des données fois l'echelle de son visuel, posée à son origineY (1 et
  // 0.5 pour un SVG : comme avant).
  habiller(idDefense, image) {
    const visuel = visuelActuel(idDefense, image.getData('variante'));
    // L'image d'un nouveau niveau se charge à la demande : la défense garde la sienne jusqu'à son arrivée.
    const pret = visuelPret(this.scene, visuel, (v) => this.scene.charger(v), () => {
      if (!image.active) return;
      this.scene.tweens.killTweensOf(image);
      this.habiller(idDefense, image);
      libererLesAnciensVisuels(this.scene, idDefense);
    });
    if (!pret) return image;
    const taille = defenses()[idDefense].taillePx * visuel.echelle;
    return image.setTexture(visuel.cle).setOrigin(0.5, visuel.origineY).setDisplaySize(taille, taille);
  }

  // Rien tant que la défense est à 0 ; ensuite l'image de son niveau.
  afficher(idDefense) {
    const images = this.images.get(idDefense);
    if (!images) return false;
    const niveau = niveauDuBatiment(idDefense);
    for (const image of images) this.habiller(idDefense, image).setVisible(niveau > 0);
    return true;
  }

  afficherToutes() {
    for (const id of this.images.keys()) this.afficher(id);
  }

  // Les images visibles d'une défense (les tours qui tirent, les pièges qui claquent pendant une attaque).
  imagesVisibles(idDefense) {
    return (this.images.get(idDefense) || []).filter((image) => image.visible);
  }

  // L'image visible d'une défense la plus proche d'un point du monde (là où l'on vient de toucher), parmi celles que
  // garde(image) accepte ; null s'il n'y en a pas (phase 7, mission Romain 2 : positionDuPied).
  imageLaPlusProche(idDefense, point, garde = () => true) {
    let proche = null;
    for (const image of this.imagesVisibles(idDefense).filter(garde)) {
      const distance = Math.hypot(image.x - point.x, image.y - point.y);
      if (!proche || distance < proche.distance) proche = { image, distance };
    }
    return proche?.image || null;
  }

  // La défense visible touchée en (x, y) du monde, ou null.
  touchee(x, y) {
    for (const [id, images] of this.images) {
      if (images.some((image) => image.visible && contient(image, x, y))) return id;
    }
    return null;
  }

  // Les places des torches de la nuit (V3-R7, G15 ; flammes.js) : en parts de l'image de chaque tour visible, et d'un pan
  // de rempart du haut ou du bas sur unPanSur (data/socle/rendu, clé ville.nuit.torches).
  pointsDesTorches() {
    const { unPanSur, places } = lireDonnees(ZONE).ville.nuit.torches;
    const { casePx } = reglages();
    const points = [];
    for (const [id, parts] of Object.entries(places)) {
      const images = this.imagesVisibles(id).filter((image) => id !== 'remparts' || (!image.getData('variante') && Math.round(image.x / casePx - 0.5) % unPanSur === 0));
      for (const image of images) {
        const gauche = image.x - image.displayWidth * image.originX;
        const haut = image.y - image.displayHeight * image.originY;
        for (const [px, py] of parts) points.push({ x: gauche + px * image.displayWidth, y: haut + py * image.displayHeight });
      }
    }
    return points;
  }

  // Petit rebond de toutes les images d'une défense améliorée.
  rebondir(idDefense, amplitude, dureeMs) {
    for (const image of this.images.get(idDefense) || []) {
      this.scene.tweens.killTweensOf(image);
      this.habiller(idDefense, image);
      this.scene.tweens.add({ targets: image, scaleX: image.scaleX * (1 + amplitude), scaleY: image.scaleY * (1 + amplitude), duration: dureeMs / 2, yoyo: true, ease: 'Quad.easeOut' });
    }
  }
}
