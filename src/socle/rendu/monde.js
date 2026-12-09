// La carte du monde (V1, mission Romain 5 ; conception §12.9) : une scène à part, ouverte par ouvrirLeMonde() (rendu.js).
// Le royaume au centre est un seul grand bâtiment, plus beau à chaque palier du manoir ; autour, un sol par contrée, des
// chemins et les lieux que les autres zones déclarent (declarerLieuDuMonde). On glisse et on pince (camera.js) ; toucher
// le royaume y fait rentrer, toucher un lieu émet lieu_du_monde_touche ({ sorte, id }) : sa fenêtre est faite ailleurs.
// La scène n'importe rien des autres zones : sans fournisseur, villages et places fortes se lisent dans data/guerre.
// V2, G3+ : le monde est vivant et entièrement dessiné en code tant que ses peintures ne sont pas au registre : un sol
// par contrée fondu sur ses coutures (solDuMonde.js), des routes au pinceau des chemins de la ville, des rivières, des
// lacs et des ponts (eauDuMonde.js), des bêtes, des nuages, la pluie, les fumées, le brouillard et la nuit
// (vieDuMonde.js), les royaumes voisins à leur niveau avec leurs bannières, les lieux à ressource, l'état d'un lieu
// lisible sans texte, les noms qui apparaissent en zoomant et, de loin, un jeton à la forme de chaque sorte de lieu.
// V4-J8 : seuls les lieux du découvert sont dessinés (decouverteDuMonde.js : un disque autour du royaume, en anneaux).
// Réglages : data/socle/rendu/equilibrage.json, clé monde.

import { emettre, lireDonnees, texte } from '../noyau/noyau.js';
import { imageDe, imagePeinte } from '../effets/images.js';
import { declarerBlocDeLieu } from '../interface/lieu.js';
import { effetsReduits } from './ambiance.js';
import { brancherCamera } from './camera.js';
import { Chemins, pointsDuChemin } from './chemins.js';
import { chargerLesDecors } from './decors.js';
import { EauDuMonde, imagesDeLEau } from './eauDuMonde.js';
import { SolDuMonde, imagesDesDecorsDuMonde } from './solDuMonde.js';
import { VieDuMonde, decalageDuRodeur, estUnRodeur, imagesDeLaVie } from './vieDuMonde.js';
import { DecouverteDuMonde } from './decouverteDuMonde.js';
import { chargerLeSol, poserLeSolQuiSuit } from './sol.js';
import { hasardFixe } from './biomes.js';
import { imagePeinteDuBatiment, niveauDuBatiment, visuelActuel } from './batiments.js';
import { CLE_MONDE, CLE_VUE_VILLE, chargerUneImage, densite } from './jeu.js';
import { PALETTE } from './palette.js';
import { styleDuTexte } from './textes.js';
import { placerLesNoms } from './nomsDuMonde.js';
import { bullesDuMondeActuelles } from './bulles.js';
import { poserToutRamasser } from './toutRamasser.js';

const ZONE = 'socle/rendu';
const PROFONDEUR_DES_JETONS = 3400; // au-dessus des lieux (leur profondeur est leur y), sous le brouillard
const fournisseurs = new Map(); // sorte → fonction qui rend [{ id, x, y, image, etat, texte }]

function reglages() {
  return lireDonnees(ZONE).monde;
}

// Une sorte de lieu (village, route, monstre…) et la fonction qui rend ses lieux, relue à chaque mise à jour de la carte.
// Le lieu que la carte doit montrer à sa prochaine ouverture (« sorte:id »), ou tout de suite si elle est ouverte.
let lieuAVoir = null;
export function demanderLeLieuDuMonde(cle) {
  lieuAVoir = cle;
}

export function declarerLieuDuMonde(sorte, fournisseur) {
  fournisseurs.set(sorte, fournisseur);
}

// ----- Les lieux par défaut, lus dans data/guerre (clé monde), tant que la guerre ne les déclare pas -----

function mondeDeLaGuerre() {
  return lireDonnees('guerre').monde || { contrees: [], villages: {} };
}

function villagesParDefaut() {
  const { image } = reglages().village;
  return Object.values(mondeDeLaGuerre().villages).filter((v) => v?.id).map((v) => ({ id: v.id, x: v.x, y: v.y, image, etat: 'pris', texte: '' }));
}

// Le milieu des villages de chaque contrée (de 0 à 1), dans l'ordre des contrées.
function milieuxDesContrees() {
  const villages = Object.values(mondeDeLaGuerre().villages).filter((v) => v?.id);
  return mondeDeLaGuerre().contrees.map((contree) => {
    const siens = villages.filter((v) => v.contree === contree.id);
    if (!siens.length) return null;
    return { contree, x: siens.reduce((s, v) => s + v.x, 0) / siens.length, y: siens.reduce((s, v) => s + v.y, 0) / siens.length };
  }).filter(Boolean);
}

// La place forte d'une contrée, plus loin du centre que le milieu de ses villages.
function placesFortesParDefaut() {
  const { centre, placeForte } = reglages();
  return milieuxDesContrees().map(({ contree, x, y }) => ({
    id: contree.placeForte,
    x: centre[0] + (x - centre[0]) * placeForte.recul,
    y: centre[1] + (y - centre[1]) * placeForte.recul,
    image: placeForte.image,
    etat: 'pris',
    texte: '',
  }));
}

// Les lieux à ressource (bosquet, filon, champ sauvage) : déclarés par la carte elle-même, depuis ses données.
function ressourcesDuMonde() {
  return reglages().ressources.liste.map(({ id, sorte, x, y, contree }) => ({ id, x, y, image: `ressource-${sorte}`, etat: 'pris', texte: texte(ZONE, `monde.ressource.${sorte}`), contree }));
}

function blocDeLaRessource(id) {
  const fiche = reglages().ressources.liste.find((autre) => autre.id === id);
  if (!fiche) return null;
  const ferme = lieuxDuMonde().find((lieu) => lieu.sorte === 'ressource' && lieu.id === id)?.etat === 'ferme';
  return { nom: texte(ZONE, `monde.ressource.${fiche.sorte}`), image: imageDe(`ressource-${fiche.sorte}`), etat: texte(ZONE, ferme ? 'monde.ressource.fermee' : `monde.ressource.${fiche.sorte}.etat`) };
}

const PAR_DEFAUT = { village: villagesParDefaut, placeForte: placesFortesParDefaut, ressource: ressourcesDuMonde };

// Tous les lieux du moment : { sorte, id, x, y, image, etat, texte }, x et y de 0 à 1.
function lieuxDuMonde() {
  const sortes = new Set([...Object.keys(PAR_DEFAUT), ...fournisseurs.keys()]);
  const lieux = [];
  for (const sorte of sortes) {
    const fournir = fournisseurs.get(sorte) || PAR_DEFAUT[sorte];
    // Un lieu déclaré sans x ni y garde la place par défaut de son id (les places fortes).
    const places = fournisseurs.has(sorte) && PAR_DEFAUT[sorte] ? PAR_DEFAUT[sorte]() : [];
    let liste = [];
    try { liste = fournir() || []; } catch (erreur) { console.warn(`Monde : lieux « ${sorte} » illisibles`, erreur); }
    for (const lieu of liste) {
      if (!lieu || lieu.id == null) continue;
      const place = lieu.x == null ? places.find((autre) => autre.id === lieu.id) : null;
      lieux.push({ ...lieu, ...(place ? { x: place.x, y: place.y } : {}), sorte });
    }
  }
  // Une ressource est fermée tant que sa contrée l'est (aucun de ses villages n'est ouvert) ; le pré est toujours ouvert.
  const fiches = mondeDeLaGuerre().villages;
  const ouvertes = new Set(lieux.filter((lieu) => lieu.sorte === 'village' && lieu.etat !== 'ferme').map((lieu) => fiches[lieu.id]?.contree));
  for (const lieu of lieux) if (lieu.sorte === 'ressource' && lieu.contree !== 'pre' && !ouvertes.has(lieu.contree)) lieu.etat = 'ferme';
  return lieux.map((lieu) => ({ ...lieu, image: imageSelonLEtat(lieu) }));
}

// L'image d'un lieu selon son état (un donjon ouvert ou fermé) et, pour un royaume voisin, selon son rang.
function imageSelonLEtat(lieu) {
  const r = reglages();
  if (lieu.sorte === 'voisin' && lieu.rang != null) return r.voisin.imagesParRang[Math.min(lieu.rang, r.voisin.imagesParRang.length - 1)];
  return r.etats.images[lieu.image]?.[lieu.etat] ?? lieu.image;
}

function tailleDuLieu(lieu) {
  const r = reglages();
  return r.taillesParSorte[lieu.sorte] ?? r.tailleLieuPx;
}

function hex(texteDeCouleur) {
  return Phaser.Display.Color.HexStringToColor(texteDeCouleur).color;
}

// ----- Les images -----

// Le chemin d'une image de lieu : un chemin du dépôt tel quel, sinon un id du registre général.
// Les images des bannières d'un lieu (V2, mission M) : le blason de sa guilde (lieu.guilde : un id du registre d'images)
// et le signe de l'alliance (lieu.alliance : vrai). Une image absente du registre n'est pas dessinée.
function bannieresDuLieu(lieu) {
  return [lieu.guilde ? imageDe(lieu.guilde) : null, lieu.alliance ? imageDe('icone-alliance') : null, lieu.guilde && imagePeinte('banniere-de-guilde') ? imageDe('banniere-de-guilde') : null].filter(Boolean);
}

function cheminDeLImage(image) {
  if (!image) return null;
  return image.includes('/') ? image : imageDe(image);
}

function cleDeLImage(chemin) {
  return `monde:${chemin}`;
}

function palierDuRoyaume() {
  const niveau = niveauDuBatiment('manoir');
  const paliers = reglages().paliers.filter((palier) => niveau >= palier.niveau);
  return (paliers[paliers.length - 1] || reglages().paliers[0]).image;
}

// L'image du royaume selon le niveau du manoir ; sans image au registre, celle du manoir agrandie.
function imageDuRoyaume() {
  return imageDe(palierDuRoyaume()) || imagePeinteDuBatiment('manoir') || visuelActuel('manoir').chemin;
}

function couleur(nom, parDefaut = PALETTE.herbe) {
  return PALETTE[nom] ?? parDefaut;
}

export class Monde extends Phaser.Scene {
  constructor() {
    super(CLE_MONDE);
  }

  preload() {
    const r = reglages();
    this.cheminDuRoyaume = imageDuRoyaume();
    this.palierDuRoyaume = palierDuRoyaume();
    chargerUneImage(this, cleDeLImage(this.cheminDuRoyaume), this.cheminDuRoyaume, Math.ceil(r.tailleRoyaumePx * densite()));
    this.lieux = lieuxDuMonde();
    chargerLeSol(this, lireDonnees('socle/rendu').ville.sol?.image);
    chargerLesDecors(this);
    const taille = Math.ceil(r.tailleLieuPx * densite());
    for (const chemin of [...imagesDesDecorsDuMonde(), ...imagesDeLEau(), ...imagesDeLaVie()]) chargerUneImage(this, cleDeLImage(chemin), chemin, taille);
    for (const lieu of this.lieux) {
      for (const chemin of [cheminDeLImage(lieu.image), ...bannieresDuLieu(lieu)]) if (chemin) chargerUneImage(this, cleDeLImage(chemin), chemin, taille);
    }
  }

  create() {
    const r = reglages();
    this.centre = { x: r.centre[0] * r.largeurPx, y: r.centre[1] * r.hauteurPx };
    this.cameras.main.setBackgroundColor(couleur(r.sols.parDefaut));
    declarerBlocDeLieu('ressource', blocDeLaRessource);
    this.tour = (this.tour ?? 0) + 1; // la scène est réutilisée : un chargement d'une ouverture passée est ignoré
    this.enSortie = false;
    this.dessinerLeSol();
    this.eau = new EauDuMonde(this);
    this.chemins = new Chemins(this, () => ({ ...lireDonnees(ZONE).ville.chemins, ...reglages().cheminsPeints }));
    this.noeuds = new Map(); // les bouts des routes, gardés d'une mise à jour à l'autre
    this.routes = [];
    this.jetons = this.add.graphics().setDepth(PROFONDEUR_DES_JETONS);
    this.dessines = new Map(); // `${sorte}:${id}` → { lieu, morceaux, nom, bases }
    this.decouverte = new DecouverteDuMonde(this, { cle: (image) => cheminDeLImage(image) && cleDeLImage(cheminDeLImage(image)), taille: tailleDuLieu });
    this.dessinerLeRoyaume();
    // La caméra d'abord : le sol ne pose que les contrées qui sont dans la vue.
    const m = r.marges;
    const limites = { x: -m.gauchePx, y: -m.hautPx, largeur: r.largeurPx + m.gauchePx + m.droitePx, hauteur: r.hauteurPx + m.hautPx + m.basPx };
    this.camera = brancherCamera(this, { ...r.camera, zoomDepart: r.camera.zoomArrivee }, limites, (x, y) => this.taper(x, y));
    this.camera.centrerSur(this.centre.x, this.centre.y);
    this.poserLesLieux(this.lieux);
    this.sol = new SolDuMonde(this, { obstacles: () => this.obstacles() });
    this.vie = new VieDuMonde(this, { routes: () => this.routes, lieux: () => this.lieuxPourLaVie(), decouvert: () => this.decouverte.rayonAffiche });
    const voulu = lieuAVoir ? this.dessines.get(lieuAVoir) : null;
    lieuAVoir = null;
    // Le passage ville → monde : la vue s'ouvre serrée sur le royaume et recule (un simple fondu en « Effets réduits »).
    this.camera.voyager({ ...(voulu ? this.enPx(voulu.lieu) : this.centre), zoom: r.camera.zoomDepart }, effetsReduits() ? 0 : r.camera.reculMs);
    this.decouverte.ouvrirALArrivee({ camera: !voulu });
    this.cameras.main.fadeIn(r.camera.fonduMs);
    // Les lieux changent (un village libéré, une route qui monte) : la carte relit ses fournisseurs chaque seconde.
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.mettreAJour() });
    // Le bouton « Tout ramasser » du monde et les bulles « il y a quelque chose à prendre » (bulles.js).
    this.bullesPosees = new Map();
    this.toutRamasser = poserToutRamasser('monde');
    this.events.once('shutdown', () => this.toutRamasser.retirer());
    this.mettreAJourLesBulles();
  }

  redimensionner() {
    this.camera?.redimensionner();
  }

  // À chaque image : l'eau, la vie, les monstres qui rôdent, et ce qui dépend du zoom (noms, jetons).
  update(tempsMs, deltaMs) {
    if (!this.dessines || !this.vie) return;
    this.eau.mettreAJour(tempsMs);
    this.vie.mettreAJour(tempsMs, deltaMs);
    for (const [cle, dessine] of this.dessines) {
      if (!dessine.rode) continue;
      dessine.decalage = decalageDuRodeur(cle, tempsMs);
      dessine.morceaux.forEach((morceau, rang) => morceau.setPosition(dessine.bases[rang].x + dessine.decalage.x, dessine.bases[rang].y + dessine.decalage.y));
      const bulle = this.bullesPosees?.get(cle);
      bulle?.morceaux.forEach((morceau, rang) => morceau.setPosition(bulle.bases[rang].x + dessine.decalage.x, bulle.bases[rang].y + dessine.decalage.y));
    }
    const zoom = this.camera.zoom();
    if (zoom !== this.zoomVu) {
      this.zoomVu = zoom;
      this.reglerSelonLeZoom();
    }
    this.placerLesNoms(zoom);
  }

  // Les noms des lieux, à leur place à chaque image (nomsDuMonde.js). Un nom se lit à partir de zooms.nomsDes, sauf
  // « Ton royaume » ; un lieu encore sous le brouillard (état ferme) ne montre pas son nom (V2 FIN, décision de Jorys).
  placerLesNoms(zoom) {
    const { zooms, etiquette } = reglages();
    const lisible = zoom >= zooms.nomsDes;
    const noms = [...this.dessines.values()].filter((d) => d.nom).map((d) => {
      const base = d.bases[d.morceaux.indexOf(d.nom)];
      return { texte: d.nom, x: base.x + (d.decalage?.x ?? 0), y: base.y + (d.decalage?.y ?? 0), voulu: lisible && d.lieu?.etat !== 'ferme' };
    });
    if (this.nomDuRoyaume) noms.push(this.nomDuRoyaume);
    placerLesNoms(this, noms, { zoom, zoomNet: zooms.nomsDes, r: etiquette });
  }

  // Les noms se lisent à partir de zooms.nomsDes ; plus loin que zooms.silhouettes.zoomMax, chaque lieu porte un jeton à
  // la forme de sa sorte, de la même taille à l'écran quel que soit le zoom.
  reglerSelonLeZoom() {
    const { zooms } = reglages();
    const zoom = this.camera.zoom();
    this.jetons.clear();
    const s = zooms.silhouettes;
    if (zoom >= s.zoomMax) return;
    const taille = s.taillePx / zoom;
    for (const dessine of this.dessines.values()) {
      const forme = s.formes[dessine.lieu.sorte];
      if (!forme) continue;
      const { x, y } = this.placeDe(dessine);
      this.dessinerUnJeton(forme, x, y - tailleDuLieu(dessine.lieu) * s.hauteurPart - taille, taille, s.bord);
    }
  }

  dessinerUnJeton({ forme, couleur: teinte }, x, y, t, bord) {
    const g = this.jetons;
    g.fillStyle(hex(teinte), 1).lineStyle(t * 0.28, hex(bord), 1);
    const formes = {
      rond: () => [g.fillCircle(x, y, t), g.strokeCircle(x, y, t)],
      carre: () => [g.fillRect(x - t, y - t, t * 2, t * 2), g.strokeRect(x - t, y - t, t * 2, t * 2)],
      losange: () => [[x, y - t * 1.3], [x + t * 1.1, y], [x, y + t * 1.3], [x - t * 1.1, y]],
      triangle: () => [[x, y - t * 1.2], [x + t * 1.2, y + t], [x - t * 1.2, y + t]],
      ecu: () => [[x - t, y - t], [x + t, y - t], [x + t, y + t * 0.3], [x, y + t * 1.3], [x - t, y + t * 0.3]],
      drapeau: () => [[x - t, y - t * 1.2], [x + t * 1.2, y - t * 0.5], [x - t * 0.6, y + t * 0.2], [x - t * 0.6, y + t * 1.3], [x - t, y + t * 1.3]],
    };
    const points = (formes[forme] ?? formes.rond)();
    if (Array.isArray(points[0])) {
      const sommets = points.map(([px, py]) => ({ x: px, y: py }));
      g.fillPoints(sommets, true).strokePoints(sommets, true, true);
    }
  }

  // Où est un lieu dessiné en ce moment (un monstre qui rôde s'écarte de sa place).
  placeDe(dessine) {
    const { x, y } = this.enPx(dessine.lieu);
    return { x: x + (dessine.decalage?.x ?? 0), y: y + (dessine.decalage?.y ?? 0) };
  }

  // Là où aucun décor ne se sème : le pré du royaume, les lieux, les routes, l'eau.
  obstacles() {
    const { peint, rayonDuPreRoyaumePx } = reglages();
    const points = [{ ...this.centre, rayon: rayonDuPreRoyaumePx * 0.8 }, ...this.eau.obstacles()];
    for (const { lieu } of this.dessines.values()) points.push({ ...this.enPx(lieu), rayon: peint.ecartDesLieuxPx });
    for (const route of this.routes) for (let i = 0; i < route.length; i += 2) points.push({ x: route[i].x, y: route[i].y, rayon: peint.ecartDesDecorsPx / 2 });
    return points;
  }

  // Ce que la vie du monde doit savoir des lieux : leur place, leur image (l'id du registre) et s'ils sont connus.
  lieuxPourLaVie() {
    const r = reglages();
    const royaume = { cle: 'royaume', ...this.centre, image: this.palierDuRoyaume, connu: true, taille: r.tailleRoyaumePx };
    return [royaume, ...[...this.dessines.entries()].map(([cle, { lieu }]) => ({ cle, ...this.enPx(lieu), image: lieu.image, connu: lieu.etat !== 'ferme' }))];
  }

  // Où est un lieu dessiné (« sorte:id ») à l'écran, en px de la maquette (guidage) ; null s'il n'est pas sur la carte.
  positionDuLieu(cle) {
    const dessine = this.dessines?.get(cle);
    if (!dessine) return null;
    const camera = this.cameras.main;
    const { x, y } = this.enPx(dessine.lieu);
    const echelle = camera.zoom / densite();
    return { x: (x - camera.scrollX - camera.width / 2 + camera.width / camera.zoom / 2) * echelle, y: (y - camera.scrollY - camera.height / 2 + camera.height / camera.zoom / 2) * echelle };
  }

  // ----- Le sol : l'herbe de la ville qui suit la caméra, et des taches ; les contrées sont posées par solDuMonde.js -----

  dessinerLeSol() {
    const r = reglages();
    const herbe = lireDonnees('socle/rendu').ville.sol;
    if (herbe?.image) poserLeSolQuiSuit(this, herbe.tuilePx * r.sols.tuileAgrandie, -1);
    const sol = this.add.graphics().setDepth(0.5);
    const { taches } = r;
    const hasard = hasardFixe('monde');
    sol.fillStyle(couleur(taches.couleur), taches.opacite);
    for (let i = 0; i < taches.nombre; i++) {
      const largeur = taches.largeurPx[0] + (taches.largeurPx[1] - taches.largeurPx[0]) * hasard();
      const hauteur = taches.hauteurPx[0] + (taches.hauteurPx[1] - taches.hauteurPx[0]) * hasard();
      sol.fillEllipse(hasard() * r.largeurPx, hasard() * r.hauteurPx, largeur, hauteur);
    }
  }

  // ----- Le royaume -----

  dessinerLeRoyaume() {
    const r = reglages();
    const { x, y } = this.centre;
    this.add.ellipse(x, y + r.tailleRoyaumePx * 0.26, r.tailleRoyaumePx * 0.85, r.tailleRoyaumePx * 0.2, PALETTE.encre, 0.18).setDepth(y - 1);
    const cle = cleDeLImage(this.cheminDuRoyaume);
    if (this.textures.exists(cle)) this.add.image(x, y, cle).setDisplaySize(r.tailleRoyaumePx, r.tailleRoyaumePx).setDepth(y);
    const haut = y + r.tailleRoyaumePx * 0.36;
    this.nomDuRoyaume = { texte: this.etiquette(x, haut, texte(ZONE, 'monde.royaume')).setDepth(y + 1), x, y: haut, voulu: true, premier: true };
  }

  // Un nom de lieu, écrit à sa taille d'écran au zoom zooms.nomsDes (nomsDuMonde.js le réduit au-delà) ; taillePx : une
  // autre taille, en px du monde (le nombre d'une bulle).
  etiquette(x, y, mots, taillePx = reglages().etiquette.taillePx / reglages().zooms.nomsDes) {
    return this.add.text(x, y, mots, styleDuTexte('nom', taillePx)).setOrigin(0.5, 0);
  }

  // ----- Les lieux -----

  enPx(lieu) {
    const r = reglages();
    return { x: lieu.x * r.largeurPx, y: lieu.y * r.hauteurPx };
  }

  // Pose les lieux donnés qui sont dans le découvert (ceux déjà posés et inchangés restent), retire ceux qui ont disparu,
  // retrace les chemins.
  poserLesLieux(tous) {
    const lieux = this.decouverte.filtrer(tous);
    const vus = new Set();
    const aCharger = [];
    for (const lieu of lieux) {
      const cle = `${lieu.sorte}:${lieu.id}`;
      vus.add(cle);
      const signature = JSON.stringify([lieu.x, lieu.y, lieu.image, lieu.etat, lieu.texte, lieu.guilde ?? null, lieu.alliance ?? null, lieu.rang ?? null]);
      const deja = this.dessines.get(cle);
      if (deja?.signature === signature) continue;
      const chemin = cheminDeLImage(lieu.image);
      const manquantes = [chemin, ...bannieresDuLieu(lieu)].filter((c) => c && !this.textures.exists(cleDeLImage(c)));
      if (manquantes.length) {
        aCharger.push(...manquantes);
        continue;
      }
      if (deja) this.retirer(deja.morceaux);
      const { morceaux, nom } = this.dessinerUnLieu(lieu, chemin);
      this.dessines.set(cle, { lieu, signature, morceaux, nom, rode: estUnRodeur(lieu), bases: morceaux.map((morceau) => ({ x: morceau.x, y: morceau.y })) });
    }
    for (const [cle, dessine] of this.dessines) {
      if (vus.has(cle)) continue;
      this.retirer(dessine.morceaux);
      this.dessines.delete(cle);
    }
    this.tracerLesChemins();
    this.vie?.lieuxChanges();
    this.zoomVu = null; // les noms et les jetons sont à régler de nouveau
    if (aCharger.length) this.chargerPuisPoser(aCharger);
  }

  retirer(morceaux) {
    for (const morceau of morceaux) {
      this.tweens.killTweensOf(morceau);
      morceau.destroy();
    }
  }

  // Une image de lieu qui n'est pas encore chargée : on la charge, puis on repose les lieux.
  chargerPuisPoser(chemins) {
    const taille = Math.ceil(reglages().tailleLieuPx * densite());
    for (const chemin of new Set(chemins)) chargerUneImage(this, cleDeLImage(chemin), chemin, taille);
    const tour = this.tour;
    this.load.once('complete', () => { if (tour === this.tour && this.sys.isActive()) this.poserLesLieux(lieuxDuMonde()); });
    this.load.start();
  }

  dessinerUnLieu(lieu, chemin) {
    const r = reglages();
    const taille = tailleDuLieu(lieu);
    const { x, y } = this.enPx(lieu);
    const opacite = lieu.etat === 'ferme' ? r.opaciteFerme : 1;
    const morceaux = [this.add.ellipse(x, y + taille * 0.32, taille * 0.7, taille * 0.16, PALETTE.encre, 0.18 * opacite).setDepth(y - 1)];
    if (chemin) {
      const image = this.add.image(x, y, cleDeLImage(chemin)).setDisplaySize(taille, taille).setAlpha(opacite).setDepth(y);
      // L'état se lit sans texte : un lieu fermé est gris et pâle, un lieu épuisé est terni.
      if (lieu.etat === 'ferme') image.setTint(0x9a9a9a);
      if (lieu.etat === 'epuise') image.setTint(hex(r.etats.teinteEpuise));
      morceaux.push(image);
    } else {
      morceaux.push(this.add.circle(x, y, taille * 0.25, PALETTE.seuil, opacite).setStrokeStyle(4, PALETTE.encre).setDepth(y));
    }
    const marque = this.dessinerLaMarque(lieu.etat, x, y - taille * 0.34, y + 2);
    if (marque) morceaux.push(marque);
    const nom = lieu.texte ? this.etiquette(x, y + taille * 0.38 + r.etiquette.ecartPx, lieu.texte).setAlpha(opacite).setDepth(y + 1) : null;
    if (nom) morceaux.push(nom);
    // Les bannières, au point d'ancrage « banniere » du lieu : celle de la guilde (à la couleur de son blason, le blason
    // dessus), puis celle de l'alliance, côte à côte.
    const b = r.banniere;
    const bannieres = [
      lieu.guilde ? { teinte: hex(b.couleurs[lieu.guilde] ?? b.parDefaut), signe: imageDe(lieu.guilde) } : null,
      lieu.alliance ? { teinte: hex(b.alliance), signe: imageDe('icone-alliance') } : null,
    ].filter(Boolean);
    bannieres.forEach((banniere, rang) => {
      const pied = { x: x + taille * b.ancre[0] + rang * (b.largeurPx + b.ecartPx), y: y + taille * b.ancre[1] };
      for (const morceau of this.dessinerUneBanniere(pied, banniere)) morceaux.push(morceau.setAlpha(opacite).setDepth(y + 2));
    });
    return { morceaux, nom };
  }

  // Le signe d'un état, dessiné en code : allié (un cœur d'or), en guerre (deux lames croisées), sous bouclier (un dôme).
  dessinerLaMarque(etat, x, y, profondeur) {
    const { marquePx: t, couleurs } = reglages().etats;
    if (!couleurs[etat]) return null;
    const g = this.add.graphics({ x, y }).setDepth(profondeur);
    const teinte = hex(couleurs[etat]);
    if (etat === 'bouclier') {
      g.fillStyle(teinte, 0.28).fillEllipse(0, t * 1.1, t * 4.4, t * 3.2).lineStyle(3, teinte, 0.9).strokeEllipse(0, t * 1.1, t * 4.4, t * 3.2);
    } else if (etat === 'guerre') {
      g.lineStyle(7, PALETTE.encre, 0.7).lineBetween(-t * 0.5, -t * 0.5, t * 0.5, t * 0.5).lineBetween(t * 0.5, -t * 0.5, -t * 0.5, t * 0.5);
      g.lineStyle(4, teinte, 1).lineBetween(-t * 0.5, -t * 0.5, t * 0.5, t * 0.5).lineBetween(t * 0.5, -t * 0.5, -t * 0.5, t * 0.5);
    } else {
      const coeur = [{ x: 0, y: t * 0.5 }, { x: -t * 0.5, y: -t * 0.05 }, { x: -t * 0.28, y: -t * 0.4 }, { x: 0, y: -t * 0.18 }, { x: t * 0.28, y: -t * 0.4 }, { x: t * 0.5, y: -t * 0.05 }];
      g.fillStyle(teinte, 1).lineStyle(3, PALETTE.encre, 0.7).fillPoints(coeur, true).strokePoints(coeur, true, true);
    }
    return g;
  }

  // Une bannière en code : un mât, un drapeau à deux pointes qui ondule, le signe dessus. La peinture banniere-de-guilde
  // (registre) remplace le drapeau en code le jour où elle arrive.
  dessinerUneBanniere({ x, y }, { teinte, signe }) {
    const b = reglages().banniere;
    const haut = y - b.matPx;
    const morceaux = [this.add.rectangle(x, y, 3, b.matPx, hex(b.mat)).setOrigin(0.5, 1)];
    const peinte = imagePeinte('banniere-de-guilde') ? cleDeLImage(imageDe('banniere-de-guilde')) : null;
    let drapeau;
    if (peinte && this.textures.exists(peinte)) drapeau = this.add.image(x + 1.5, haut, peinte).setOrigin(0, 0).setDisplaySize(b.largeurPx, b.hauteurPx).setTint(teinte);
    else {
      drapeau = this.add.graphics({ x: x + 1.5, y: haut });
      const points = [{ x: 0, y: 0 }, { x: b.largeurPx, y: b.hauteurPx * 0.1 }, { x: b.largeurPx * 0.8, y: b.hauteurPx * 0.5 }, { x: b.largeurPx, y: b.hauteurPx * 0.9 }, { x: 0, y: b.hauteurPx }];
      drapeau.fillStyle(teinte, 1).lineStyle(2, hex(b.bord), 0.85).fillPoints(points, true).strokePoints(points, true, true);
    }
    morceaux.push(drapeau);
    const cle = signe ? cleDeLImage(signe) : null;
    if (cle && this.textures.exists(cle)) {
      const image = this.add.image(x + 1.5 + b.largeurPx * 0.4, haut + b.hauteurPx / 2, cle);
      image.setDisplaySize(b.hauteurPx * 0.72, b.hauteurPx * 0.72 * (image.height / image.width));
      morceaux.push(image);
    }
    if (!effetsReduits()) this.tweens.add({ targets: drapeau, scaleX: 0.86, duration: b.ondulationMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return morceaux;
  }

  // Les routes : un réseau qui relie le royaume et les lieux des sortes choisies, chacun à son plus proche voisin déjà
  // relié (arbre couvrant minimal), un peu courbées (toujours de la même façon), peintes au pinceau des chemins de la
  // ville (chemins.js : herbe foulée, bord, terre, milieu clair, cailloux et touffes). Un pont là où une route croise
  // une rivière.
  tracerLesChemins() {
    const { chemins, cheminsPeints } = reglages();
    const noeud = (cle, point) => {
      const avant = this.noeuds.get(cle);
      if (avant && avant.x === point.x && avant.y === point.y) return avant;
      const neuf = { id: cle, x: point.x, y: point.y };
      this.noeuds.set(cle, neuf);
      return neuf;
    };
    const relies = [noeud('royaume', this.centre)];
    const reste = [...this.dessines.entries()].filter(([, { lieu }]) => chemins.sortes.includes(lieu.sorte)).map(([cle, { lieu }]) => noeud(cle, this.enPx(lieu)));
    const aretes = [];
    while (reste.length) {
      let meilleur = null;
      for (const [rang, point] of reste.entries()) {
        for (const depart of relies) {
          const d = Math.hypot(point.x - depart.x, point.y - depart.y);
          if (!meilleur || d < meilleur.d) meilleur = { d, rang, depart };
        }
      }
      const [arrivee] = reste.splice(meilleur.rang, 1);
      const { depart } = meilleur;
      const courbure = (hasardFixe(`${depart.id}>${arrivee.id}`)() - 0.5) * cheminsPeints.courbureDesRoutes;
      const controle = { x: (depart.x + arrivee.x) / 2 - (arrivee.y - depart.y) * courbure, y: (depart.y + arrivee.y) / 2 + (arrivee.x - depart.x) * courbure };
      aretes.push({ cle: `${depart.id}>${arrivee.id}`, de: depart, a: arrivee, controle });
      relies.push(arrivee);
    }
    this.chemins.dessiner(aretes);
    this.routes = aretes.map((arete) => pointsDuChemin(arete, 24));
    this.eau.poserLesPonts(this.routes);
    const signature = aretes.map((arete) => arete.cle).join('|');
    if (signature !== this.signatureDesRoutes) {
      this.signatureDesRoutes = signature;
      this.sol?.resemer();
    }
  }

  mettreAJour() {
    if (!this.dessines) return;
    this.poserLesLieux(lieuxDuMonde());
    this.mettreAJourLesBulles();
  }

  // Une bulle au-dessus de chaque lieu qui a quelque chose à prendre : un rond doré et le nombre (formes simples en code).
  mettreAJourLesBulles() {
    this.toutRamasser?.mettreAJour();
    const voulues = bullesDuMondeActuelles();
    const r = reglages();
    for (const [cle, bulle] of voulues) {
      const dessine = this.dessines.get(cle);
      if (!dessine) continue;
      const signature = `${bulle.idRessource}:${bulle.nombre}:${dessine.signature}`;
      if (this.bullesPosees.get(cle)?.signature === signature) continue;
      this.bullesPosees.get(cle)?.morceaux.forEach((morceau) => morceau.destroy());
      const { x, y } = this.enPx(dessine.lieu);
      const haut = y - r.tailleLieuPx * 0.55;
      const rond = this.add.circle(x, haut, r.tailleLieuPx * 0.2, PALETTE.seuil).setStrokeStyle(4, PALETTE.encre).setDepth(y + 5);
      const nombre = this.etiquette(x, haut, `+${bulle.nombre}`, r.etiquette.nombrePx).setOrigin(0.5, 0.5).setDepth(y + 6);
      this.bullesPosees.set(cle, { signature, morceaux: [rond, nombre], bases: [{ x, y: haut }, { x, y: haut }] });
    }
    for (const [cle, posee] of this.bullesPosees) {
      if (voulues.has(cle) && this.dessines.has(cle)) continue;
      posee.morceaux.forEach((morceau) => morceau.destroy());
      this.bullesPosees.delete(cle);
    }
  }

  // ----- Le toucher -----

  // Le royaume fait rentrer dans la ville ; un lieu (le plus proche du doigt) émet lieu_du_monde_touche.
  taper(x, y) {
    const r = reglages();
    const rayon = (r.rayonDuTapPx * densite()) / this.cameras.main.zoom;
    // Une bulle prend le toucher avant le lieu qu'elle surmonte.
    for (const [cle, bulle] of bullesDuMondeActuelles()) {
      const dessine = this.dessines.get(cle);
      if (!dessine) continue;
      const point = this.placeDe(dessine);
      if (Math.hypot(point.x - x, point.y - r.tailleLieuPx * 0.55 - y) < Math.max(rayon, r.tailleLieuPx * 0.3)) { bulle.auTap(); return; }
    }
    let proche = null;
    let distance = Infinity;
    for (const dessine of this.dessines.values()) {
      const { lieu } = dessine;
      const point = this.placeDe(dessine);
      const d = Math.hypot(point.x - x, point.y - y);
      if (d < Math.max(rayon, tailleDuLieu(lieu) * 0.4) && d < distance) { proche = lieu; distance = d; }
    }
    if (proche) {
      emettre('lieu_du_monde_touche', { sorte: proche.sorte, id: proche.id });
      return;
    }
    if (Math.hypot(this.centre.x - x, this.centre.y - y) <= r.tailleRoyaumePx * 0.45) this.rentrer();
  }

  // Rentre dans la ville : la vue plonge sur le royaume pendant le fondu (un simple fondu en « Effets réduits »), puis
  // la vue ville.
  rentrer() {
    if (this.enSortie) return;
    this.enSortie = true;
    const r = reglages();
    const dureeMs = effetsReduits() ? r.camera.fonduMs : r.transition.retourMs;
    if (!effetsReduits()) this.camera.voyager({ ...this.centre, zoom: r.camera.zoomArrivee }, dureeMs);
    this.cameras.main.fadeOut(dureeMs);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(CLE_VUE_VILLE));
  }
}
