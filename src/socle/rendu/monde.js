// La carte du monde (V1, mission Romain 5 ; conception §12.9) : une scène à part, ouverte par ouvrirLeMonde() (rendu.js).
// Le royaume au centre est un seul grand bâtiment, plus beau à chaque palier du manoir ; autour, un sol par contrée, des
// chemins et les lieux que les autres zones déclarent (declarerLieuDuMonde). On glisse et on pince (camera.js) ; toucher
// le royaume y fait rentrer, toucher un lieu émet lieu_du_monde_touche ({ sorte, id }) : sa fenêtre est faite ailleurs.
// La scène n'importe rien des autres zones : sans fournisseur, villages et places fortes se lisent dans data/guerre.
// Réglages : data/socle/rendu/equilibrage.json, clé monde.

import { emettre, lireDonnees, texte } from '../noyau/noyau.js';
import { imageDe } from '../effets/images.js';
import { brancherCamera } from './camera.js';
import { chargerLeSol, poserLeSolQuiSuit } from './sol.js';
import { hasardFixe } from './biomes.js';
import { imagePeinteDuBatiment, niveauDuBatiment, visuelActuel } from './batiments.js';
import { CLE_MONDE, CLE_VUE_VILLE, chargerUneImage, densite } from './jeu.js';
import { PALETTE } from './palette.js';
import { bullesDuMondeActuelles } from './bulles.js';
import { poserToutRamasser } from './toutRamasser.js';

const ZONE = 'socle/rendu';
const ENCRE = '#2b1a33';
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

const PAR_DEFAUT = { village: villagesParDefaut, placeForte: placesFortesParDefaut };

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
  return lieux;
}

// ----- Les images -----

// Le chemin d'une image de lieu : un chemin du dépôt tel quel, sinon un id du registre général.
function cheminDeLImage(image) {
  if (!image) return null;
  return image.includes('/') ? image : imageDe(image);
}

function cleDeLImage(chemin) {
  return `monde:${chemin}`;
}

// L'image du royaume selon le niveau du manoir ; sans image au registre, celle du manoir agrandie.
function imageDuRoyaume() {
  const niveau = niveauDuBatiment('manoir');
  const paliers = reglages().paliers.filter((palier) => niveau >= palier.niveau);
  const palier = paliers[paliers.length - 1] || reglages().paliers[0];
  return imageDe(palier.image) || imagePeinteDuBatiment('manoir') || visuelActuel('manoir').chemin;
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
    chargerUneImage(this, cleDeLImage(this.cheminDuRoyaume), this.cheminDuRoyaume, Math.ceil(r.tailleRoyaumePx * densite()));
    this.lieux = lieuxDuMonde();
    chargerLeSol(this, lireDonnees('socle/rendu').ville.sol?.image);
    for (const lieu of this.lieux) {
      const chemin = cheminDeLImage(lieu.image);
      if (chemin) chargerUneImage(this, cleDeLImage(chemin), chemin, Math.ceil(r.tailleLieuPx * densite()));
    }
  }

  create() {
    const r = reglages();
    this.centre = { x: r.centre[0] * r.largeurPx, y: r.centre[1] * r.hauteurPx };
    this.cameras.main.setBackgroundColor(couleur(r.sols.parDefaut));
    this.dessinerLeSol();
    this.traces = this.add.graphics().setDepth(1);
    this.dessines = new Map(); // `${sorte}:${id}` → { lieu, morceaux }
    this.dessinerLeRoyaume();
    this.poserLesLieux(this.lieux);
    const limites = { x: 0, y: 0, largeur: r.largeurPx, hauteur: r.hauteurPx };
    this.camera = brancherCamera(this, { ...r.camera, zoomDepart: r.camera.zoomArrivee }, limites, (x, y) => this.taper(x, y));
    this.camera.centrerSur(this.centre.x, this.centre.y);
    const voulu = lieuAVoir ? this.dessines.get(lieuAVoir) : null;
    lieuAVoir = null;
    this.camera.voyager({ ...(voulu ? this.enPx(voulu.lieu) : this.centre), zoom: r.camera.zoomDepart }, r.camera.reculMs);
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

  // Où est un lieu dessiné (« sorte:id ») à l'écran, en px de la maquette (guidage) ; null s'il n'est pas sur la carte.
  positionDuLieu(cle) {
    const dessine = this.dessines?.get(cle);
    if (!dessine) return null;
    const camera = this.cameras.main;
    const { x, y } = this.enPx(dessine.lieu);
    const echelle = camera.zoom / densite();
    return { x: (x - camera.scrollX - camera.width / 2 + camera.width / camera.zoom / 2) * echelle, y: (y - camera.scrollY - camera.height / 2 + camera.height / camera.zoom / 2) * echelle };
  }

  // ----- Le sol : un secteur par contrée autour du pré du royaume, des taches, un bord doux -----

  dessinerLeSol() {
    const r = reglages();
    // Sous les couleurs des contrées, l'herbe peinte de la ville : le fond n'est plus un aplat (retour de Paulin).
    const herbe = lireDonnees('socle/rendu').ville.sol;
    const peint = herbe?.image ? poserLeSolQuiSuit(this, herbe.tuilePx * r.sols.tuileAgrandie, -1) : null;
    const voile = peint ? r.sols.opaciteSurLHerbe : 1;
    const sol = this.add.graphics().setDepth(0);
    const rayon = Math.hypot(r.largeurPx, r.hauteurPx);
    const secteurs = milieuxDesContrees().map((m) => ({ ...m, angle: Math.atan2(m.y * r.hauteurPx - this.centre.y, m.x * r.largeurPx - this.centre.x) }))
      .sort((a, b) => a.angle - b.angle);
    secteurs.forEach((secteur, rang) => {
      const avant = secteurs[(rang + secteurs.length - 1) % secteurs.length];
      const apres = secteurs[(rang + 1) % secteurs.length];
      const ecart = (a, b) => ((b - a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const debut = secteurs.length > 1 ? secteur.angle - ecart(avant.angle, secteur.angle) / 2 : 0;
      const fin = secteurs.length > 1 ? secteur.angle + ecart(secteur.angle, apres.angle) / 2 : 2 * Math.PI;
      const points = [this.centre];
      for (let pas = 0; pas <= 24; pas++) {
        const angle = debut + (fin - debut) * (pas / 24);
        points.push({ x: this.centre.x + Math.cos(angle) * rayon, y: this.centre.y + Math.sin(angle) * rayon });
      }
      sol.fillStyle(couleur(r.sols.couleurs[secteur.contree.id] || r.sols.parDefaut), voile).fillPoints(points, true);
    });
    const { taches } = r;
    const hasard = hasardFixe('monde');
    sol.fillStyle(couleur(taches.couleur), taches.opacite);
    for (let i = 0; i < taches.nombre; i++) {
      const largeur = taches.largeurPx[0] + (taches.largeurPx[1] - taches.largeurPx[0]) * hasard();
      const hauteur = taches.hauteurPx[0] + (taches.hauteurPx[1] - taches.hauteurPx[0]) * hasard();
      sol.fillEllipse(hasard() * r.largeurPx, hasard() * r.hauteurPx, largeur, hauteur);
    }
    // Le pré du royaume, au bord adouci par quelques anneaux transparents.
    for (let pas = 4; pas >= 1; pas--) sol.fillStyle(couleur(r.sols.pre), 0.25 * voile).fillCircle(this.centre.x, this.centre.y, r.rayonDuPreRoyaumePx * (1 + pas * 0.08));
    sol.fillStyle(couleur(r.sols.pre), voile).fillCircle(this.centre.x, this.centre.y, r.rayonDuPreRoyaumePx);
    sol.lineStyle(6, couleur(r.sols.bord), r.sols.opaciteDuBord).strokeRect(0, 0, r.largeurPx, r.hauteurPx);
  }

  // ----- Le royaume -----

  dessinerLeRoyaume() {
    const r = reglages();
    const { x, y } = this.centre;
    this.add.ellipse(x, y + r.tailleRoyaumePx * 0.26, r.tailleRoyaumePx * 0.85, r.tailleRoyaumePx * 0.2, PALETTE.encre, 0.18).setDepth(y - 1);
    const cle = cleDeLImage(this.cheminDuRoyaume);
    if (this.textures.exists(cle)) this.add.image(x, y, cle).setDisplaySize(r.tailleRoyaumePx, r.tailleRoyaumePx).setDepth(y);
    this.etiquette(x, y + r.tailleRoyaumePx * 0.36, texte(ZONE, 'monde.royaume')).setDepth(y + 1);
  }

  etiquette(x, y, mots) {
    const { taillePx } = reglages().etiquette;
    return this.add.text(x, y, mots, { fontFamily: 'sans-serif', fontSize: `${taillePx}px`, fontStyle: 'bold', color: '#ffffff', stroke: ENCRE, strokeThickness: 5 })
      .setOrigin(0.5, 0).setResolution(densite());
  }

  // ----- Les lieux -----

  enPx(lieu) {
    const r = reglages();
    return { x: lieu.x * r.largeurPx, y: lieu.y * r.hauteurPx };
  }

  // Pose les lieux donnés (ceux déjà posés et inchangés restent), retire ceux qui ont disparu, retrace les chemins.
  poserLesLieux(lieux) {
    const vus = new Set();
    const aCharger = [];
    for (const lieu of lieux) {
      const cle = `${lieu.sorte}:${lieu.id}`;
      vus.add(cle);
      const signature = JSON.stringify([lieu.x, lieu.y, lieu.image, lieu.etat, lieu.texte]);
      const deja = this.dessines.get(cle);
      if (deja?.signature === signature) continue;
      const chemin = cheminDeLImage(lieu.image);
      if (chemin && !this.textures.exists(cleDeLImage(chemin))) {
        aCharger.push(chemin);
        continue;
      }
      deja?.morceaux.forEach((morceau) => morceau.destroy());
      this.dessines.set(cle, { lieu, signature, morceaux: this.dessinerUnLieu(lieu, chemin) });
    }
    for (const [cle, dessine] of this.dessines) {
      if (vus.has(cle)) continue;
      dessine.morceaux.forEach((morceau) => morceau.destroy());
      this.dessines.delete(cle);
    }
    this.tracerLesChemins();
    if (aCharger.length) this.chargerPuisPoser(aCharger);
  }

  // Une image de lieu qui n'est pas encore chargée : on la charge, puis on repose les lieux.
  chargerPuisPoser(chemins) {
    const taille = Math.ceil(reglages().tailleLieuPx * densite());
    for (const chemin of new Set(chemins)) chargerUneImage(this, cleDeLImage(chemin), chemin, taille);
    this.load.once('complete', () => this.poserLesLieux(lieuxDuMonde()));
    this.load.start();
  }

  dessinerUnLieu(lieu, chemin) {
    const r = reglages();
    const { x, y } = this.enPx(lieu);
    const opacite = lieu.etat === 'ferme' ? r.opaciteFerme : 1;
    const morceaux = [this.add.ellipse(x, y + r.tailleLieuPx * 0.32, r.tailleLieuPx * 0.7, r.tailleLieuPx * 0.16, PALETTE.encre, 0.18 * opacite).setDepth(y - 1)];
    if (chemin) {
      const image = this.add.image(x, y, cleDeLImage(chemin)).setDisplaySize(r.tailleLieuPx, r.tailleLieuPx).setAlpha(opacite).setDepth(y);
      if (lieu.etat === 'ferme') image.setTint(0x9a9a9a);
      morceaux.push(image);
    } else {
      morceaux.push(this.add.circle(x, y, r.tailleLieuPx * 0.25, PALETTE.seuil, opacite).setStrokeStyle(4, PALETTE.encre).setDepth(y));
    }
    if (lieu.texte) morceaux.push(this.etiquette(x, y + r.tailleLieuPx * 0.38 + r.etiquette.ecartPx, lieu.texte).setAlpha(opacite).setDepth(y + 1));
    return morceaux;
  }

  // Les chemins de terre : un réseau qui relie le royaume et les lieux des sortes choisies, chacun à son plus proche
  // voisin déjà relié (arbre couvrant minimal), un peu courbés (toujours de la même façon).
  tracerLesChemins() {
    const { chemins } = reglages();
    this.traces.clear();
    this.courbes = [];
    const relies = [{ cle: 'royaume', ...this.centre }];
    const reste = [...this.dessines.entries()].filter(([, { lieu }]) => chemins.sortes.includes(lieu.sorte)).map(([cle, { lieu }]) => ({ cle, ...this.enPx(lieu) }));
    while (reste.length) {
      let meilleur = null;
      for (const [rang, point] of reste.entries()) {
        for (const depart of relies) {
          const d = Math.hypot(point.x - depart.x, point.y - depart.y);
          if (!meilleur || d < meilleur.d) meilleur = { d, rang, depart };
        }
      }
      const [arrivee] = reste.splice(meilleur.rang, 1);
      this.tracerUnChemin(meilleur.depart, arrivee);
      relies.push(arrivee);
    }
    // Un vrai chemin de terre : son bord sombre, sa terre, puis un filet clair au milieu (trois passes sur tout le réseau).
    const passes = [[chemins.largeurPx + chemins.bordPx, couleur(chemins.couleurDuBord), chemins.opaciteDuBord], [chemins.largeurPx, couleur(chemins.couleur), 1], [chemins.largeurPx * chemins.partDuFilet, couleur(chemins.couleurDuFilet), chemins.opaciteDuFilet]];
    for (const [largeur, teinte, opacite] of passes) {
      this.traces.lineStyle(largeur, teinte, opacite);
      for (const points of this.courbes) this.traces.strokePoints(points);
    }
  }

  tracerUnChemin(depart, arrivee) {
    const hasard = hasardFixe(`${depart.cle}>${arrivee.cle}`);
    const dx = arrivee.x - depart.x;
    const dy = arrivee.y - depart.y;
    const courbure = (hasard() - 0.5) * 0.4;
    const appui = new Phaser.Math.Vector2(depart.x + dx / 2 - dy * courbure, depart.y + dy / 2 + dx * courbure);
    const courbe = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(depart.x, depart.y), appui, new Phaser.Math.Vector2(arrivee.x, arrivee.y));
    this.courbes.push(courbe.getPoints(32));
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
      const nombre = this.etiquette(x, haut, `+${bulle.nombre}`).setOrigin(0.5, 0.5).setDepth(y + 6);
      this.bullesPosees.set(cle, { signature, morceaux: [rond, nombre] });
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
      const point = this.enPx(dessine.lieu);
      if (Math.hypot(point.x - x, point.y - r.tailleLieuPx * 0.55 - y) < Math.max(rayon, r.tailleLieuPx * 0.3)) { bulle.auTap(); return; }
    }
    let proche = null;
    let distance = Infinity;
    for (const { lieu } of this.dessines.values()) {
      const point = this.enPx(lieu);
      const d = Math.hypot(point.x - x, point.y - y);
      if (d < Math.max(rayon, r.tailleLieuPx * 0.4) && d < distance) { proche = lieu; distance = d; }
    }
    if (proche) {
      emettre('lieu_du_monde_touche', { sorte: proche.sorte, id: proche.id });
      return;
    }
    if (Math.hypot(this.centre.x - x, this.centre.y - y) <= r.tailleRoyaumePx * 0.45) this.rentrer();
  }

  // Rentre dans la ville : fondu, puis la vue ville.
  rentrer() {
    if (this.enSortie) return;
    this.enSortie = true;
    this.cameras.main.fadeOut(reglages().camera.fonduMs);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(CLE_VUE_VILLE));
  }
}
