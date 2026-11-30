// Au-delà des remparts (phase 7, mission Romain 3 : la carte est dans la ville). Il n'y a plus d'écran de carte à part :
// en dézoomant la ville, on voit autour d'elle les lieux de la guerre, les étapes numérotées (ruines, camps, donjons) et
// les villes ennemies, à leur place des données (data/guerre, clé carte.places : en cases depuis le milieu de la ville),
// reliés par des routes de terre qui partent de la porte des remparts ; sur l'herbe de la ville, avec des bosquets
// d'arbres dessinés en code autour d'eux et une tache de sable sous les villes des pillards (biomes.js).
// Rien n'est dessiné dehors avant que la porte des expéditions soit révélée (clé revelePar). Ensuite un lieu sort du
// brouillard quand il devient atteignable : une étape quand la précédente est franchie (la première tout de suite), une
// ville quand son étape est franchie ; le brouillard de la ville (brouillard.js) s'écarte autour de lui et le long de sa
// route. Franchi ou gardé : un drapeau ; ouvert : il bat doucement. Son nom, et l'état d'une ville, se lisent à taille
// fixe à l'écran à partir d'un certain zoom.
// Un tap sur une étape émet etape_touchee et ouvre les expéditions sur elle (une ruine à explorer, un camp à attaquer,
// un donjon où entrer) ; sur une ville ennemie, le panneau des villes ; sur une ville gardée, sa scène.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.dehors. Les règles des lieux sont à la guerre (Jorys).

import { emettre, lireDonnees, texte } from '../noyau/noyau.js';
import { ouvrirPanneau } from '../interface/interface.js';
import {
  PANNEAU_DES_EXPEDITIONS, estRevele, etapesDeLaCarte, etatDeLaVille, ficheDeLaVille, listeDesVilles, nomDeLaVille,
  imageDeLaVille, occupationRestante, ouvrirLesVilles, partDesMurs, villeGardee, villeOuverte,
} from '../../guerre/guerre.js';
import { imageDe } from '../effets/images.js';
import { specialiteDe } from '../../tycoon/tycoon.js';
import { Chemins, pointsDuChemin } from './chemins.js';
import { biomeDeLaVille, chargerLeBiome, dessinerUneTache, hasardFixe, tailleDeLaTacheSurLaCarte } from './biomes.js';
import { CLE_VILLE_GARDEE, chargerUneImage, densite } from './jeu.js';
import { selonLEcran } from './format.js';
import { PALETTE } from './palette.js';
import { poserUnArbre } from './decors.js';

const ZONE = 'socle/rendu';
const TYPES = ['ruine', 'camp', 'donjon'];
const PORTE = 'porte'; // le départ de la route de la première étape
const CLE_DRAPEAU = 'carte-drapeau';
const BLANC = '#F2F6EE';
const ENCRE = '#2B1A33';
const SECONDES_PAR_MINUTE = 60;
const PAS_DE_PROFONDEUR = 0.01; // comme les bâtiments de la ville : ce qui est plus bas passe devant
const PROFONDEUR_DU_SABLE = -8; // sur l'herbe, sous les routes

// Les événements après lesquels les lieux se relisent (la vue ville les écoute et refait son terrain).
export const EVENEMENTS_DU_DEHORS = ['etape_franchie', 'ville_prise', 'ville_gardee', 'ville_reprise', 'siege_commence', 'siege_leve', 'specialite_choisie'];

// Les lieux dessinés à la dernière fermeture de la vue (null avant la première) : ceux révélés entre-temps apparaissent
// avec l'effet au retour.
let montresAvant = null;
// Le lieu où la caméra va quand on revient sur la ville (après un combat, un donjon, une ville gardée), ou null.
let lieuAuRetour = null;

function reglagesDeLaVille() {
  return selonLEcran(lireDonnees(ZONE).ville);
}

function reglages() {
  return reglagesDeLaVille().dehors;
}

export function cleDeLaVille(idVille) {
  return `ville-${idVille}`;
}

export function cheminDeLaVille(idVille) {
  return imageDeLaVille(idVille);
}

function cleDeLEtape(type) {
  return `carte-etape-${TYPES.includes(type) ? type : TYPES[0]}`;
}

// L'état d'une ville en clair, sous son nom.
export function texteDeLEtat(idVille) {
  if (villeGardee(idVille)) {
    const specialite = specialiteDe(idVille);
    return specialite ? texte(ZONE, 'villes.etat.gardee.specialite', { specialite: texte('tycoon', `specialite.${specialite}.nom`) }) : texte(ZONE, 'villes.etat.gardee');
  }
  if (!villeOuverte(idVille)) return texte(ZONE, 'villes.etat.fermee');
  const etat = etatDeLaVille(idVille);
  if (etat.occupation) return texte(ZONE, 'villes.etat.occupee', { m: Math.ceil(occupationRestante(idVille) / SECONDES_PAR_MINUTE) });
  if (etat.siege) return texte(ZONE, 'villes.etat.siege', { p: Math.round(partDesMurs(idVille) * 100) });
  return texte(ZONE, 'villes.etat.ennemie', { p: Math.round(partDesMurs(idVille) * 100) });
}

// Vrai quand le dehors se dessine : l'emplacement qui l'ouvre (la porte des expéditions) est révélé.
export function dehorsOuvert() {
  return !dehorsSurLaCarte() && dehorsRevele();
}

// Depuis le 29 nov. 2026 (retour de Paulin), étapes et villes ennemies ne se dessinent plus sous la ville : elles sont
// sur la carte du monde (src/guerre/lieuxDuMonde.js), d'où tout se lance. La clé surLaCarteDuMonde remet l'ancien dehors.
export function dehorsSurLaCarte() {
  return Boolean(reglages().surLaCarteDuMonde);
}

function dehorsRevele() {
  return estRevele(reglages().revelePar);
}

// ----- Les lieux et leurs places -----

// Une place des données (en cases depuis le milieu de la ville), ou null.
function placeDesDonnees(id) {
  const place = lireDonnees('guerre').carte?.places?.[id];
  return Array.isArray(place) ? { x: place[0], y: place[1] } : null;
}

// Un lieu sans place dans les données : au-delà de celui d'où part sa route, en s'éloignant de la ville.
function auDela(place) {
  const ecart = reglages().ecartParDefautCases;
  if (!place) return { x: 0, y: ecart };
  const longueur = Math.hypot(place.x, place.y) || 1;
  return { x: place.x + (place.x / longueur) * ecart, y: place.y + (place.y / longueur) * ecart };
}

// Tous les lieux de la carte, étapes puis villes : { id, genre, nom, place (en cases), depuis (le lieu d'où part sa route,
// ou la porte), visible (sorti du brouillard), ouvert (il bat), franchi (drapeau) } ; une étape a aussi numero et type.
function lieuxDeLaCarte() {
  const ouvert = dehorsOuvert();
  const places = new Map();
  const etapes = etapesDeLaCarte().map((etape, rang, liste) => {
    const depuis = rang === 0 ? PORTE : liste[rang - 1].id;
    const place = placeDesDonnees(etape.id) || auDela(places.get(depuis));
    places.set(etape.id, place);
    const visible = ouvert && etape.etat !== 'fermee';
    return { id: etape.id, genre: 'etape', numero: etape.numero, type: etape.type, nom: etape.nom, place, depuis, visible, ouvert: etape.etat === 'ouverte', franchi: etape.etat === 'franchie' };
  });
  const parNumero = new Map(etapes.map((etape) => [etape.numero, etape.id]));
  const villes = listeDesVilles().map((ville) => {
    const depuis = parNumero.get(ficheDeLaVille(ville.id).etapeRequise) ?? null;
    const place = placeDesDonnees(ville.id) || auDela(places.get(depuis));
    const gardee = villeGardee(ville.id);
    const visible = ouvert && (gardee || villeOuverte(ville.id));
    return { id: ville.id, genre: 'ville', nom: nomDeLaVille(ville.id), place, depuis, visible, ouvert: visible && !gardee, franchi: gardee };
  });
  return [...etapes, ...villes];
}

// Le lieu à montrer quand on regarde la carte : la prochaine étape (celle qui bat), sinon la dernière franchie ; null si
// le dehors n'est pas encore ouvert.
export function prochaineEtape() {
  if (!dehorsRevele()) return null;
  const etapes = etapesDeLaCarte();
  const ouverte = etapes.find((etape) => etape.etat === 'ouverte');
  return (ouverte || etapes.filter((etape) => etape.etat === 'franchie').pop())?.id ?? null;
}

// La ville ennemie à montrer (blason des villes) : une ville assiégée, sinon une ville ouverte encore à prendre, sinon
// une ville gardée ; null si aucune n'est sortie du brouillard.
export function villeAMontrer() {
  const visibles = lieuxDeLaCarte().filter((lieu) => lieu.genre === 'ville' && lieu.visible);
  const assiegee = visibles.find((lieu) => etatDeLaVille(lieu.id).siege);
  return (assiegee || visibles.find((lieu) => lieu.ouvert) || visibles[0])?.id ?? null;
}

// La première ville encore fermée et l'étape qui l'ouvre (pour le dire au joueur), ou null.
export function premiereVilleFermee() {
  const fermee = lieuxDeLaCarte().find((lieu) => lieu.genre === 'ville' && !villeOuverte(lieu.id) && !villeGardee(lieu.id));
  return fermee ? { nom: fermee.nom, etape: ficheDeLaVille(fermee.id).etapeRequise } : null;
}

// Le rectangle qui contient tous les lieux du dehors et leurs clairières, en px du monde (le brouillard, le sol et le
// filtre de nuit le couvrent aussi) ; null sans lieu. centre : le milieu de la ville en px du monde.
export function rectangleDuDehors(centre, casePx) {
  const lieux = lieuxDeLaCarte();
  if (!lieux.length) return null;
  const marge = reglages().rayonCases * casePx;
  const xs = lieux.map((lieu) => centre.x + lieu.place.x * casePx);
  const ys = lieux.map((lieu) => centre.y + lieu.place.y * casePx);
  const x = Math.min(...xs) - marge;
  const y = Math.min(...ys) - marge;
  return { x, y, largeur: Math.max(...xs) + marge - x, hauteur: Math.max(...ys) + marge - y };
}

// ----- Le retour sur la ville -----

// Après un combat, un donjon ou une ville gardée, la caméra de la ville ira voir ce lieu (son id) ; null : rien à voir.
export function demanderLeLieuAuRetour(idLieu) {
  lieuAuRetour = idLieu || null;
}

// Le lieu demandé pour le retour, une seule fois.
export function lieuDemande() {
  const lieu = lieuAuRetour;
  lieuAuRetour = null;
  return lieu;
}

// ----- Les images -----

function imagesDuDehors() {
  const r = reglages();
  return [
    ...TYPES.map((type) => ({ cle: cleDeLEtape(type), chemin: imageDe(`etape-${type}`, `assets/socle/rendu/etape-${type}.svg`), taille: r.tailleEtapePx })),
    ...listeDesVilles().map((ville) => ({ cle: cleDeLaVille(ville.id), chemin: cheminDeLaVille(ville.id), taille: r.tailleVillePx })),
    { cle: CLE_DRAPEAU, chemin: imageDe('drapeau-etape', 'assets/socle/rendu/drapeau.svg'), taille: r.tailleMarquePx },
  ];
}

// À appeler dans preload (ou avant de dessiner le dehors qui vient de s'ouvrir) : les images des lieux et les décors des
// biomes des villes, s'il est ouvert ; rien sinon.
export function chargerLeDehors(scene) {
  if (!dehorsOuvert()) return;
  for (const { cle, chemin, taille } of imagesDuDehors()) {
    const cote = Math.ceil(taille * densite());
    chargerUneImage(scene, cle, chemin, cote);
  }
  for (const biome of new Set(listeDesVilles().map((ville) => biomeDeLaVille(ville.id)))) chargerLeBiome(scene, biome);
}

function couleur(texteDeLaCouleur) {
  return Phaser.Display.Color.HexStringToColor(texteDeLaCouleur).color;
}

function cleDeLArbre(rang) {
  return `dehors-arbre-${rang}`;
}

// Un arbre en code (le même que ceux à déblayer : ombre, tronc, feuillage cerclé), dans une texture assez grande pour la
// plus grande taille d'arbre, une par couleur de feuillage.
function creerLesArbres(scene) {
  const { taillePx, couleurs } = reglages().foret;
  const t = Math.ceil(taillePx[1] * densite());
  couleurs.forEach((teinte, rang) => {
    if (scene.textures.exists(cleDeLArbre(rang))) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(PALETTE.encre, 0.2).fillEllipse(t / 2, t * 0.92, t * 0.7, t * 0.16);
    g.fillStyle(PALETTE.mur, 1).fillRect(t * 0.43, t * 0.55, t * 0.14, t * 0.35);
    g.fillStyle(couleur(teinte), 1).fillCircle(t / 2, t * 0.42, t * 0.32);
    g.lineStyle(Math.max(2, t * 0.03), PALETTE.encre, 1).strokeCircle(t / 2, t * 0.42, t * 0.32);
    g.generateTexture(cleDeLArbre(rang), t, t);
    g.destroy();
  });
}

// Une valeur au hasard entre les deux bornes d'une paire des réglages.
function entre([de, a], hasard) {
  return de + (a - de) * hasard();
}

export class Dehors {
  // centre : le milieu de la ville en px du monde ; casePx ; ville : le rectangle de la ville ; porte : la porte des
  // remparts en px du monde ; haut : le haut du monde (les profondeurs du dehors partent de là, toujours positives) ;
  // profondeurDesNoms : celle des noms des lieux, au-dessus du brouillard.
  constructor(scene, { centre, casePx, ville, porte, haut, profondeurDesNoms }) {
    this.scene = scene;
    this.centre = centre;
    this.casePx = casePx;
    this.ville = ville;
    this.porte = porte;
    this.haut = haut;
    this.profondeurDesNoms = profondeurDesNoms;
    this.lieux = new Map(); // idLieu → dessin : { lieu, conteneur, image, etiquette, signature, taille, apparition }
    this.visibles = [];
    this.routes = [];
    this.connus = new Set(); // les lieux visibles déjà vus par cette vue (dessinés ou en chargement)
    this.ouvertures = new Set(); // les lieux sortis du brouillard au dernier passage, avec l'effet : leurs clairières s'ouvrent
    this.aApparaitre = new Set(); // ceux qui apparaîtront avec l'effet quand ils seront dessinés
    this.premier = true;
    this.terrain = null; // les arbres et le sable, posés à la première ouverture du dehors
    this.enChargement = false;
    this.ferme = false;
    this.zoomDesNoms = null;
    this.dernierRafraichissement = 0;
    this.chemins = new Chemins(scene, () => ({ ...reglagesDeLaVille().chemins, ...reglages().chemins }));
    scene.events.once('shutdown', () => {
      this.ferme = true;
      montresAvant = new Set(this.lieux.keys());
    });
  }

  enPx(place) {
    return { x: this.centre.x + place.x * this.casePx, y: this.centre.y + place.y * this.casePx };
  }

  profondeur(y) {
    return (y - this.haut) * PAS_DE_PROFONDEUR;
  }

  // ----- Ce qui est sorti du brouillard -----

  // Relit les lieux : ceux qui sortent du brouillard (avec effet : ils apparaissent, leur clairière s'ouvre, leur route
  // se dessine en fondu ; au premier passage, seulement ceux révélés depuis la dernière visite), ceux qui changent d'état,
  // et les routes. Les images se chargent d'abord si le dehors vient de s'ouvrir.
  synchroniser({ effet = false } = {}) {
    const visibles = lieuxDeLaCarte().filter((lieu) => lieu.visible).map((lieu) => ({ ...lieu, ...this.enPx(lieu.place) }));
    this.ouvertures = new Set();
    for (const lieu of visibles) {
      if (this.connus.has(lieu.id)) continue;
      this.connus.add(lieu.id);
      if (this.premier ? montresAvant && !montresAvant.has(lieu.id) : effet) {
        this.ouvertures.add(lieu.id);
        this.aApparaitre.add(lieu.id);
      }
    }
    const ids = new Set(visibles.map((lieu) => lieu.id));
    for (const id of [...this.connus]) if (!ids.has(id)) this.connus.delete(id);
    this.premier = false;
    this.visibles = visibles;
    this.routes = this.routesEntre(visibles, this.ouvertures);
    this.chemins.dessiner(this.routes, { dureeMs: reglagesDeLaVille().brouillard.ouvertureMs });
    if (visibles.length || this.lieux.size) this.dessinerQuandCharge();
  }

  // Les routes entre les lieux donnés : de la porte à la première étape, d'une étape à la suivante, d'une étape à la ville
  // qu'elle ouvre. Chacune s'écarte de la ville (son point de contrôle est poussé vers l'extérieur) ; celle d'un lieu des
  // ouvertures apparaît en fondu.
  routesEntre(lieux, ouvertures = new Set()) {
    const parId = new Map(lieux.map((lieu) => [lieu.id, lieu]));
    return lieux.map((lieu) => {
      const depart = lieu.depuis === PORTE ? this.porte : parId.get(lieu.depuis);
      if (!depart) return null;
      const de = { x: depart.x, y: depart.y };
      const a = { x: lieu.x, y: lieu.y };
      return { cle: `dehors:${lieu.depuis}>${lieu.id}`, de, a, controle: this.controleEntre(de, a), effet: ouvertures.has(lieu.id) };
    }).filter(Boolean);
  }

  controleEntre(de, a) {
    const milieu = { x: (de.x + a.x) / 2, y: (de.y + a.y) / 2 };
    const dx = milieu.x - this.centre.x;
    const dy = milieu.y - this.centre.y;
    const distance = Math.hypot(dx, dy) || 1;
    const poussee = Math.hypot(a.x - de.x, a.y - de.y) * reglages().chemins.bombement;
    return { x: milieu.x + (dx / distance) * poussee, y: milieu.y + (dy / distance) * poussee };
  }

  // Les clairières du dehors : autour de chaque lieu visible et le long des routes. Celles d'un lieu nouveau s'ouvrent.
  clairieres() {
    const r = reglages();
    const rayon = r.rayonCases * this.casePx;
    const leLong = r.chemins.degagementCases * this.casePx;
    const pas = reglagesDeLaVille().chemins.pasDuDegagementPx;
    const autour = this.visibles.map((lieu) => ({ cle: `lieu:${lieu.id}`, x: lieu.x, y: lieu.y, rayon, effet: this.ouvertures.has(lieu.id) }));
    const routes = this.routes.flatMap((route) => pointsDuChemin(route, pas).map((point, rang) => ({ cle: `${route.cle}#${rang}`, ...point, rayon: leLong, effet: route.effet })));
    return [...autour, ...routes];
  }

  // ----- Le dessin -----

  // Les images chargées, dessine le terrain et les lieux ; sinon les charge d'abord (le dehors vient de s'ouvrir).
  dessinerQuandCharge() {
    if (this.enChargement) return;
    chargerLeDehors(this.scene);
    if (!this.scene.load.list.size && !this.scene.load.isLoading()) {
      this.dessiner();
      return;
    }
    this.enChargement = true;
    this.scene.load.once('complete', () => {
      this.enChargement = false;
      if (!this.ferme) this.dessiner();
    });
    this.scene.load.start();
  }

  dessiner() {
    if (!this.terrain && dehorsOuvert()) this.poserLeTerrain();
    const ids = new Set(this.visibles.map((lieu) => lieu.id));
    for (const [id, dessin] of [...this.lieux]) {
      if (ids.has(id)) continue;
      this.retirer(dessin);
      this.lieux.delete(id);
    }
    for (const lieu of this.visibles) {
      const avant = this.lieux.get(lieu.id);
      const signature = JSON.stringify([lieu.nom, lieu.ouvert, lieu.franchi]);
      if (avant && avant.signature === signature) continue;
      if (avant) this.retirer(avant);
      this.lieux.set(lieu.id, this.poser(lieu, signature, !avant && this.aApparaitre.has(lieu.id)));
      this.aApparaitre.delete(lieu.id);
    }
  }

  retirer(dessin) {
    this.scene.tweens.killTweensOf([dessin.conteneur, dessin.image]);
    dessin.fondu?.stop();
    dessin.conteneur.destroy();
    dessin.etiquette.destroy();
  }

  // Un lieu : son image, le numéro d'une étape en haut à gauche, un drapeau en haut à droite s'il est franchi ou gardé ;
  // il bat doucement s'il est ouvert ; son nom (et l'état d'une ville) dessous.
  poser(lieu, signature, effet) {
    const r = reglages();
    const ville = lieu.genre === 'ville';
    const taille = ville ? r.tailleVillePx : r.tailleEtapePx;
    const image = this.scene.add.image(0, 0, ville ? cleDeLaVille(lieu.id) : cleDeLEtape(lieu.type)).setDisplaySize(taille, taille);
    const morceaux = [image];
    if (!ville) {
      const rond = this.scene.add.circle(-taille / 2 + r.rayonDuNumeroPx, -taille / 2 + r.rayonDuNumeroPx, r.rayonDuNumeroPx, PALETTE.seuil).setStrokeStyle(4, PALETTE.encre);
      const chiffre = this.scene.add.text(rond.x, rond.y, String(lieu.numero), { fontFamily: 'sans-serif', fontSize: `${r.tailleDuNumeroPx}px`, fontStyle: 'bold', color: ENCRE }).setOrigin(0.5).setResolution(densite());
      morceaux.push(rond, chiffre);
    }
    if (lieu.franchi) morceaux.push(this.scene.add.image(taille / 2 - r.tailleMarquePx / 2, -taille / 2 + r.tailleMarquePx / 2, CLE_DRAPEAU).setDisplaySize(r.tailleMarquePx, r.tailleMarquePx));
    const conteneur = this.scene.add.container(lieu.x, lieu.y, morceaux).setDepth(this.profondeur(lieu.y));
    const dessin = { lieu, conteneur, image, etiquette: this.poserLEtiquette(lieu, taille), signature, taille, apparition: effet ? 0 : 1 };
    if (lieu.ouvert) {
      const { amplitude, dureeMs } = r.pulsation;
      this.scene.tweens.add({ targets: image, scaleX: image.scaleX * (1 + amplitude), scaleY: image.scaleY * (1 + amplitude), duration: dureeMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    if (effet) this.faireApparaitre(dessin);
    this.placerLEtiquette(dessin);
    return dessin;
  }

  // Le nom du lieu sous son image, et l'état d'une ville sous son nom : une taille fixe à l'écran (placerLEtiquette).
  poserLEtiquette(lieu, taille) {
    const { noms } = reglages();
    const style = { fontFamily: 'sans-serif', fontStyle: 'bold', color: BLANC, stroke: ENCRE, strokeThickness: 4, align: 'center', wordWrap: { width: noms.largeurPx } };
    const nom = this.scene.add.text(0, 0, lieu.nom, { ...style, fontSize: `${noms.taillePx}px` }).setOrigin(0.5, 0).setResolution(densite());
    const lignes = [nom];
    if (lieu.genre === 'ville') lignes.push(this.scene.add.text(0, nom.height, texteDeLEtat(lieu.id), { ...style, fontSize: `${noms.taillePx - 2}px`, strokeThickness: 3 }).setOrigin(0.5, 0).setResolution(densite()));
    return this.scene.add.container(lieu.x, lieu.y + taille / 2 + noms.ecartPx, lignes).setDepth(this.profondeurDesNoms);
  }

  // Un lieu qui sort du brouillard : il monte d'une petite taille à la sienne en apparaissant, avec un rebond.
  faireApparaitre(dessin) {
    const { dureeMs, echelle } = reglagesDeLaVille().apparition;
    dessin.conteneur.setAlpha(0).setScale(echelle);
    this.scene.tweens.add({ targets: dessin.conteneur, alpha: 1, scale: 1, duration: dureeMs, ease: 'Back.easeOut' });
    dessin.fondu = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: dureeMs,
      onUpdate: (tween) => { dessin.apparition = tween.getValue(); this.placerLEtiquette(dessin); },
      onComplete: () => { dessin.fondu = null; },
    });
  }

  // Le nom garde sa taille à l'écran quel que soit le zoom ; il ne se lit qu'à partir de noms.zoomMin (fondu en dessous).
  placerLEtiquette(dessin) {
    const { zoomMin, fonduZoom } = reglages().noms;
    const zoom = this.zoomDesNoms ?? 1;
    const lisible = Phaser.Math.Clamp((zoom - zoomMin + fonduZoom) / fonduZoom, 0, 1);
    dessin.etiquette.setScale(1 / zoom).setAlpha(lisible * dessin.apparition);
  }

  // Le terrain du dehors, posé une fois : le sable sous les villes d'un autre biome, puis les bosquets d'arbres autour des
  // lieux (toujours aux mêmes places), loin des routes, des lieux, du sable et de la ville. Sous le brouillard, il ne se
  // voit que là où il s'écarte.
  poserLeTerrain() {
    const r = reglages();
    const tous = lieuxDeLaCarte().map((lieu) => ({ ...lieu, ...this.enPx(lieu.place) }));
    const sables = tous.filter((lieu) => lieu.genre === 'ville').flatMap((lieu) => {
      const objets = dessinerUneTache(this.scene, lieu.id, { x: lieu.x, y: lieu.y, libre: r.tailleVillePx / 2, profondeurDuSol: PROFONDEUR_DU_SABLE, profondeur: (y) => this.profondeur(y) });
      return objets.length ? [{ x: lieu.x, y: lieu.y }] : [];
    });
    creerLesArbres(this.scene);
    const { foret } = r;
    const [demiLargeur, demiHauteur] = tailleDeLaTacheSurLaCarte().map((cote) => cote / 2);
    const bords = this.routesEntre(tous).flatMap((route) => pointsDuChemin(route, foret.ecartDesCheminsPx / 2));
    const libre = (p) => !this.dansLaVille(p)
      && tous.every((lieu) => Math.hypot(p.x - lieu.x, p.y - lieu.y) >= foret.ecartDesLieuxPx)
      && bords.every((point) => Math.hypot(p.x - point.x, p.y - point.y) >= foret.ecartDesCheminsPx)
      && sables.every((s) => ((p.x - s.x) / demiLargeur) ** 2 + ((p.y - s.y) / demiHauteur) ** 2 >= 1);
    const arbres = [];
    for (const lieu of tous) {
      const hasard = hasardFixe(`dehors-${lieu.id}`);
      const bosquets = Math.round(entre(foret.bosquetsParLieu, hasard));
      for (let b = 0; b < bosquets; b++) {
        const angle = hasard() * Math.PI * 2;
        const distance = entre(foret.distanceCases, hasard) * this.casePx;
        const milieu = { x: lieu.x + Math.cos(angle) * distance, y: lieu.y + Math.sin(angle) * distance };
        const nombre = Math.round(entre(foret.arbresParBosquet, hasard));
        for (let i = 0; i < nombre; i++) {
          const a = hasard() * Math.PI * 2;
          const loin = Math.sqrt(hasard()) * foret.rayonPx;
          const point = { x: milieu.x + Math.cos(a) * loin, y: milieu.y + Math.sin(a) * loin, taille: entre(foret.taillePx, hasard), teinte: arbres.length % foret.couleurs.length };
          if (libre(point)) arbres.push(point);
        }
      }
    }
    // Un arbre peint du décor (decors.js) s'il y en a, sinon l'arbre en code de sa couleur.
    const poser = (arbre) => poserUnArbre(this.scene, arbre.x, arbre.y, arbre.taille)
      ?? this.scene.add.image(arbre.x, arbre.y, cleDeLArbre(arbre.teinte)).setOrigin(0.5, 0.9).setDisplaySize(arbre.taille, arbre.taille);
    this.terrain = arbres.map((arbre) => poser(arbre).setDepth(this.profondeur(arbre.y)));
  }

  // Vrai si un point est dans la ville ou contre ses remparts.
  dansLaVille({ x, y }) {
    const marge = this.casePx / 2;
    const { ville } = this;
    return x > ville.x - marge && x < ville.x + ville.largeur + marge && y > ville.y - marge && y < ville.y + ville.hauteur + marge;
  }

  // ----- Les taps -----

  // Le lieu visible touché en (x, y) du monde (le carré de son image), ou null.
  lieuTouche(x, y) {
    for (const dessin of this.lieux.values()) {
      const demi = dessin.taille / 2;
      if (Math.abs(x - dessin.lieu.x) <= demi && Math.abs(y - dessin.lieu.y) <= demi) return dessin.lieu;
    }
    return null;
  }

  // Une étape : etape_touchee, puis les expéditions sur elle ; une ville gardée : sa scène ; une ville ennemie : le panneau
  // des villes.
  toucher(lieu) {
    if (lieu.genre === 'etape') {
      emettre('etape_touchee', { numero: lieu.numero });
      ouvrirPanneau(PANNEAU_DES_EXPEDITIONS, { numero: lieu.numero });
      return;
    }
    if (villeGardee(lieu.id)) {
      this.scene.scene.start(CLE_VILLE_GARDEE, { id: lieu.id });
      return;
    }
    ouvrirLesVilles();
  }

  // ----- Pour la caméra et le guidage -----

  // Le milieu d'un lieu sorti du brouillard, en px du monde, ou null.
  centreDuLieu(idLieu) {
    const lieu = this.visibles.find((candidat) => candidat.id === idLieu);
    return lieu ? { x: lieu.x, y: lieu.y } : null;
  }

  // ----- À chaque image -----

  // Les noms suivent le zoom ; l'état des villes est relu de temps en temps (murs, occupation).
  mettreAJour(temps, zoom) {
    if (zoom !== this.zoomDesNoms) {
      this.zoomDesNoms = zoom;
      for (const dessin of this.lieux.values()) this.placerLEtiquette(dessin);
    }
    if (temps - this.dernierRafraichissement < reglages().rafraichissementMs) return;
    this.dernierRafraichissement = temps;
    for (const dessin of this.lieux.values()) {
      if (dessin.lieu.genre === 'ville') dessin.etiquette.list[1]?.setText(texteDeLEtat(dessin.lieu.id));
    }
  }
}
