// Vue intérieure : la pièce d'un bâtiment vue de dessus, la même scène pour tous (le moule commun).
// Phase 8 (mission Romain 2) : le personnage marche librement, au joystick (pouce posé à gauche de l'écran) ou au clavier,
// en glissant le long des murs et des postes ; toucher un poste ou une case l'y emmène encore (le raccourci d'avant, par
// les cases). Près d'un poste, un gros bouton d'action en bas à droite dit le geste ; loin de tout, il dit le prochain
// geste utile (« Va au grenier ») et y emmène ; une petite flèche autour du personnage montre où aller. L'action simple
// d'un poste (récolter, prendre, poser) se fait toute seule quand on arrive près de lui. Chaque poste porte son nom, et
// un signe bat quand il y a à y faire. Des visiteurs (clients, villageois) marchent dans la pièce, avec une bulle s'ils
// demandent quelque chose. La pièce a son décor (decorInterieur.js) ; une pièce à nettoyer est sale (nettoyage.js).
// V4-J4 (décision V4-3) : la pièce se joue en tycoon simple (boucle.js) : chaque poste produit seul et dit son rythme,
// on ramasse les piles en passant, on achète sur les cases qui disent leur gain, on travaille en se tenant à un poste.
// On ne porte plus rien : les mains (pile.js) n'ont plus de case.
// Réglages : data/socle/rendu/equilibrage.json, clés interieur et visiteurs. La vitesse du personnage et ce qu'il porte
// sont ses statistiques (src/guerre, Jorys).

import { ecouter, emettre, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { apresSynchro, jeMene, nomDeRessource, rendreAuStock } from '../economie/economie.js';
import { imagesDuPersonnage, statistique } from '../../guerre/guerre.js';
import { directionsDuPersonnage } from './personnage.js';
import { bouger, directionsChargees, nouvelleAllure, orienter, imagesDesDirections } from './mouvement.js';
import { ficheDuBatiment, niveauDuBatiment } from './batiments.js';
import { bloquer, creerGrille, estLibre, trouverChemin } from './grille.js';
import { afficherResume, ouvrirHabillage } from './habillage.js';
import { domaineDuBatiment } from '../interface/domaines.js';
import { CLE_INTERIEUR, CLE_VUE_VILLE, adresse, chargerUneImage, densite } from './jeu.js';
import { ecran as formatDeLEcran, selonLEcran } from './format.js';
import { PALETTE } from './palette.js';
import { atelierDe, consigneDeLaPiece, imagesDeLaPiece, pieceDuBatiment, postesPoses, texteDeLaPiece, typeDePoste, vieDInterieur } from './pieces.js';
import { CLE_DE_LA_DALLE, creerDalles, imageDeLaDalle } from './dalles.js';
import { imagePeinteDuPoste, imagesPeintesDeLaPiece } from './postesPeints.js';
import './production.js';
import { creerPile } from './pile.js';
import { creerMarque, dessinerLAttente, poserEtiquette, poserSigne, refuser } from './reperes.js';
import { creerJoystick } from './joystick.js';
import { creerBoucle, imagesDeLaBoucle } from './boucle.js';
import { dessinerLaPieceDecoree, familleDeLaPiece, imageDeLaPiece } from './decorInterieur.js';
import { marquerPropre, oublierLeNettoyage, pointsDeSalete, pointsPropres, reglagesDuNettoyage } from './nettoyage.js';
import { AutresJoueurs } from './autresJoueurs.js';
import { creerAmbiance, effetsReduits } from './ambiance.js';
import { creerMobilier, imagesDuMobilier } from './mobilier.js';
import { creerTravailleurs, imagesDesTravailleurs } from './travailleurs.js';
import { ressortirDe } from './transitions.js';
import { imageDe } from '../effets/effets.js';
import { creerProjection, ficheEnPerspective, reglagesDeLaPerspective, rectDeLImage } from './perspective.js';
import { cadrerSurLeSol } from './cadrageDeLaPiece.js';

const ZONE = 'socle/rendu';
const CLE_DU_PERSONNAGE = 'personnage-de-l-interieur';
const CLE_DE_LA_PIECE = 'piece-peinte';
const CLE_DU_DEVANT = 'piece-devant';
const VOISINES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const MILLISECONDES_PAR_SECONDE = 1000;

function reglages() {
  return selonLEcran(lireDonnees(ZONE).interieur);
}

function couleur(texteCouleur) {
  return Phaser.Display.Color.HexStringToColor(texteCouleur).color;
}

function memeCase(a, b) {
  return a.colonne === b.colonne && a.ligne === b.ligne;
}

function sontVoisines(a, b) {
  return Math.abs(a.colonne - b.colonne) + Math.abs(a.ligne - b.ligne) === 1;
}

// Un marcheur (le personnage ou un visiteur) : une image qui suit un chemin de cases à sa vitesse. directions : ses
// images par direction ({ face, dos, gauche, droite }, mission Jorys 8) ; un visiteur n'a que la face. allure : son
// mouvement doux (mouvement.js).
function creerMarcheur(scene, directions, depart, taille, vitesse) {
  const centre = scene.centreDeCase(depart.colonne, depart.ligne);
  const e = scene.echelleA(centre.y);
  const image = scene.add.image(centre.x, centre.y, directions.face.cle).setDisplaySize(taille * e, taille * e).setDepth(centre.y);
  return { image, directions, taille: taille * e, tailleDeBase: taille, allure: nouvelleAllure(), position: { ...depart }, chemin: [], vitesse, auBout: null };
}

// La marche se voit (mouvement.js) : l'image regarde où elle va (sa direction, ou la face retournée), se balance à
// chaque pas, rebondit un peu et penche vers où elle va ; à l'arrêt, elle se redresse en douceur et respire.
// dx, dy : son déplacement pendant l'image ; parcouru : sa longueur ; deltaMs : la durée de l'image.
function animerLaMarche(marcheur, dx, dy, parcouru, deltaMs) {
  const { casePx, reperes } = reglages();
  orienter(marcheur.image, marcheur.directions, marcheur.allure, { dx, dy, deltaMs });
  bouger(marcheur.image, marcheur.allure, { taille: marcheur.taille, deltaMs, pas: (parcouru / casePx) * reperes.marche.pasParCase, marche: reperes.marche });
}

export class Interieur extends Phaser.Scene {
  constructor() {
    super(CLE_INTERIEUR);
  }

  // nettoyage (facultatif) : { points, finir } quand on entre pour nettoyer à la main (nettoyerALaMain).
  init({ idBatiment, nettoyage = null }) {
    this.idBatiment = idBatiment;
    this.piece = pieceDuBatiment(idBatiment);
    this.nettoyage = nettoyage;
    this.famille = familleDeLaPiece(this.piece, idBatiment);
    // V2, mission G2 : la pièce peinte en perspective de sa famille (pas pendant un nettoyage : la pièce sale reste).
    this.vue = nettoyage ? null : ficheEnPerspective(this.famille, niveauDuBatiment(idBatiment));
    this.projection = null;
  }

  // Les images sont chargées une seule fois, à la taille de l'écran ; leur chemin sert de clé. L'image peinte de la pièce
  // (registre, Jorys 8) est rechargée à chaque entrée : propre ou sale selon la visite.
  preload() {
    const taille = Math.ceil(reglages().casePx * densite());
    this.directions = directionsDuPersonnage(CLE_DU_PERSONNAGE, imagesDuPersonnage());
    for (const [cle, chemin] of Object.entries(imagesDesDirections(this.directions))) chargerUneImage(this, cle, chemin, taille);
    for (const chemin of [...imagesDeLaPiece(this.idBatiment), ...imagesPeintesDeLaPiece(this.idBatiment), ...imagesDeLaBoucle(this.idBatiment)]) chargerUneImage(this, chemin, chemin, taille);
    if (imageDeLaDalle()) chargerUneImage(this, CLE_DE_LA_DALLE, imageDeLaDalle(), taille);
    if (this.vue) for (const chemin of [...imagesDuMobilier(this.piece), ...imagesDesTravailleurs(this.listeDesTravailleurs())]) chargerUneImage(this, chemin, chemin, taille);
    this.cheminDeLaPiece = this.vue ? this.vue.chemin : imageDeLaPiece(this.famille, Boolean(this.nettoyage));
    if (this.textures.exists(CLE_DE_LA_PIECE)) this.textures.remove(CLE_DE_LA_PIECE);
    if (this.cheminDeLaPiece) this.load.image(CLE_DE_LA_PIECE, adresse(this.cheminDeLaPiece));
    if (this.textures.exists(CLE_DU_DEVANT)) this.textures.remove(CLE_DU_DEVANT);
    const devant = this.vue?.devant ? imageDe(this.vue.devant, null) : null;
    if (devant) this.load.image(CLE_DU_DEVANT, adresse(devant));
  }

  create() {
    this.cameras.main.setBackgroundColor(PALETTE.encre);
    this.placerLaPiece(formatDeLEcran());
    this.cadrerLaPiece(formatDeLEcran());
    this.dessinerLaPiece();
    this.ambiance = this.projection ? creerAmbiance(this, { rect: this.projection.rect, fiche: this.vue, cleDevant: CLE_DU_DEVANT }) : null;
    this.marquerLAttente();
    this.postes = postesPoses(this.idBatiment).map((poste) => this.poserPoste(poste));
    this.visiteurs = new Set();
    this.posteVise = null;
    this.dernierProche = null;
    this.dejaFaits = new Set();
    this.pile = creerPile(0); // V4-J4 : on ne porte plus rien, on ramasse en passant
    this.joueur = creerMarcheur(this, directionsChargees(this, this.directions), this.piece.entree, reglages().taillePersonnagePx, statistique('vitesse') * reglages().deplacement.facteurDeVitesse);
    if (this.projection) this.cadrerLaPiece(formatDeLEcran());
    this.marque = creerMarque(this, reglages().reperes.marque);
    this.dalles = creerDalles(this, this.idBatiment, (poste) => this.poserLAchat(poste));
    this.boucle = creerBoucle(this);
    this.ouvrirLaVieEnPerspective();
    this.fleche = this.add.graphics().setDepth(Number.MAX_SAFE_INTEGER - 1);
    this.depuisLeRafraichissement = 0;
    this.ouvrirLaVisite();
    this.joystick = creerJoystick(this, reglages().joystick, (p) => ({ x: p.x / densite(), y: p.y / densite() }), () => formatDeLEcran().largeur);
    this.events.once('shutdown', () => this.joystick.fermer());
    this.poserLaSalete();
    this.brancherLesTaps();
    // Phase 9 (mission Romain 9-1) : les autres joueurs dans la même pièce, ma position envoyée, l'état reçu redessiné.
    this.autres = new AutresJoueurs(this, {
      lieu: `interieur:${this.idBatiment}`, profondeur: (y) => y,
      versLeMonde: ({ x, y }) => this.depuisLaGrille(x, y),
    });
    this.events.once('shutdown', apresSynchro(() => this.rafraichir()));
    this.envoyerMaPosition(0, true);
    this.rafraichir();
  }

  // Ma position dans la pièce, en cases depuis son coin (la même chez tous, quel que soit l'écran).
  envoyerMaPosition(deltaMs, forcer = false) {
    const { colonne, ligne } = this.versLaGrille(this.joueur.image.x, this.joueur.image.y);
    this.autres.envoyer({ x: colonne, y: ligne }, deltaMs, forcer);
  }

  // La place laissée par l'habillage, en px de la maquette : { x, y, largeur, hauteur }.
  placeLibre(ecran) {
    const { margeHautPx, margeBasPx, margeGauchePx, margeDroitePx } = reglages();
    return { x: margeGauchePx, y: margeHautPx, largeur: ecran.largeur - margeGauchePx - margeDroitePx, hauteur: ecran.hauteur - margeHautPx - margeBasPx };
  }

  // La caméra montre la pièce (murs compris) au milieu de la place libre de l'écran du moment ; une pièce trop grande est
  // réduite, jamais agrandie. La pièce garde sa place dans le monde : quand l'écran change de taille, seule la caméra bouge.
  cadrerLaPiece(ecran) {
    if (this.projection) {
      this.cadrerEnPerspective(ecran);
      return;
    }
    const { casePx, bordPx, decors } = reglages();
    const { colonnes, lignes } = this.piece;
    const place = this.placeLibre(ecran);
    const largeur = colonnes * casePx + 2 * decors.murPx;
    const hauteur = lignes * casePx + decors.murHautPx + decors.murPx;
    const echelle = Math.min(1, place.largeur / (largeur + 2 * bordPx), place.hauteur / (hauteur + 2 * bordPx));
    const milieu = { x: place.x + place.largeur / 2, y: place.y + place.hauteur / 2 };
    const centre = { x: this.origine.x + (colonnes * casePx) / 2, y: this.origine.y + (lignes * casePx + decors.murPx - decors.murHautPx) / 2 };
    const ecart = { x: (milieu.x - ecran.largeur / 2) / echelle, y: (milieu.y - ecran.hauteur / 2) / echelle };
    this.cameras.main.setZoom(densite() * echelle).centerOn(centre.x - ecart.x, centre.y - ecart.y);
  }

  // En perspective, le sol entier est cadré au milieu de la place libre (V4-J3, cadrageDeLaPiece.js).
  cadrerEnPerspective(ecran) {
    cadrerSurLeSol(this, ecran, CLE_DE_LA_PIECE);
  }

  // L'écran a changé de taille : la pièce revient au milieu de la nouvelle place libre.
  redimensionner() {
    this.cadrerLaPiece(formatDeLEcran());
  }

  // La pièce est centrée dans la place laissée par l'habillage ; la grille bloque les cases des postes.
  placerLaPiece(ecran) {
    const { casePx } = reglages();
    const { colonnes, lignes } = this.piece;
    const place = this.placeLibre(ecran);
    this.origine = {
      x: place.x + (place.largeur - colonnes * casePx) / 2,
      y: place.y + (place.hauteur - lignes * casePx) / 2,
    };
    this.grille = creerGrille(colonnes, lignes);
    for (const poste of postesPoses(this.idBatiment)) bloquer(this.grille, poste.colonne, poste.ligne);
    this.projection = null;
    if (!this.vue || !this.textures.exists(CLE_DE_LA_PIECE)) return;
    const source = this.textures.get(CLE_DE_LA_PIECE).getSourceImage();
    this.origine = { x: 0, y: 0 };
    this.projection = creerProjection(this.vue, rectDeLImage(this.vue, colonnes, casePx, source.width / source.height), colonnes, lignes);
  }

  centreDeCase(colonne, ligne) {
    return this.depuisLaGrille(colonne + 0.5, ligne + 0.5);
  }

  // Un point de la grille (en cases, réelles : 0.5 est le milieu de la première case) dans le monde, et l'inverse. En
  // perspective, par le quadrilatère du sol (perspective.js) ; sinon, la pièce carrée.
  depuisLaGrille(colonne, ligne) {
    if (this.projection) return this.projection.versLeMonde(colonne, ligne);
    const { casePx } = reglages();
    return { x: this.origine.x + colonne * casePx, y: this.origine.y + ligne * casePx };
  }

  versLaGrille(x, y) {
    if (this.projection) return this.projection.versLaGrille(x, y);
    const { casePx } = reglages();
    return { colonne: (x - this.origine.x) / casePx, ligne: (y - this.origine.y) / casePx };
  }

  // La taille d'une image posée à cette hauteur du monde : plus petite au fond (perspective), 1 dans la pièce carrée.
  echelleA(y) {
    return this.projection ? this.projection.echelle(y) : 1;
  }

  creerUnMarcheur(directions, depart, taille, vitesse) {
    return creerMarcheur(this, directions, depart, taille, vitesse);
  }

  // Les travailleurs de la pièce : ceux de ses données, sinon ceux de sa vie (declarerVieDInterieur).
  listeDesTravailleurs() {
    return this.piece.travailleurs ?? vieDInterieur(this.idBatiment)?.travailleurs ?? [];
  }

  // En perspective (V2, mission G2) : le personnage entre par la porte du bas en fondu, le mobilier du palier se pose,
  // les travailleurs se mettent au travail ; une amélioration pendant la visite fait apparaître les meubles du palier.
  ouvrirLaVieEnPerspective() {
    this.mobilier = null;
    this.travailleurs = null;
    if (!this.projection) return;
    const { casePx, taillePersonnagePx, dalles } = reglages();
    const niveau = niveauDuBatiment(this.idBatiment);
    this.mobilier = creerMobilier(this, this.piece, niveau, { casePx, rebondMs: dalles.rebondMs });
    this.travailleurs = creerTravailleurs(this, { liste: this.listeDesTravailleurs(), niveau, idBatiment: this.idBatiment, taillePx: taillePersonnagePx });
    const arreter = ecouter('batiment_ameliore', ({ id, niveau: nouveau }) => { if (id === this.idBatiment) this.mobilier?.mettreAJour(nouveau); });
    this.events.once('shutdown', () => { arreter(); this.travailleurs?.fermer(); });
    if (effetsReduits()) return;
    const { entree, lignes } = this.piece;
    const dehors = this.depuisLaGrille(entree.colonne + 0.5, lignes + 0.9);
    this.joueur.image.setPosition(dehors.x, dehors.y);
    this.joueur.chemin = [{ ...entree }];
    this.cameras.main.fadeIn(reglagesDeLaPerspective().transition.fonduMs, 0, 0, 0);
  }

  // Le sol, les murs, les fenêtres et le décor de la famille de la pièce (ou son image peinte), et le seuil de la porte.
  dessinerLaPiece() {
    if (this.projection) {
      const { rect } = this.projection;
      this.add.image(rect.x, rect.y, CLE_DE_LA_PIECE).setOrigin(0, 0).setDisplaySize(rect.largeur, rect.hauteur).setDepth(-Number.MAX_SAFE_INTEGER);
      return;
    }
    const { casePx } = reglages();
    const { entree } = this.piece;
    dessinerLaPieceDecoree(this, {
      piece: this.piece, origine: this.origine, casePx, famille: this.famille,
      cleImage: this.cheminDeLaPiece ? CLE_DE_LA_PIECE : null, seuil: this.centreDeCase(entree.colonne, entree.ligne),
    });
  }

  contexte(poste) {
    return { idBatiment: this.idBatiment, poste, pile: this.pile };
  }

  // La case où les visiteurs attendent (clé attente de la pièce) : marquée au sol, avec son nom.
  marquerLAttente() {
    const { attente } = this.piece;
    this.nomDeLAttente = null;
    if (!attente) return;
    const nom = texteDeLaPiece(this.idBatiment, `interieur.${this.idBatiment}.attente`, 'interieur.attente');
    this.nomDeLAttente = dessinerLAttente(this, this.centreDeCase(attente.colonne, attente.ligne), reglages().casePx, nom);
  }

  // Vrai si un visiteur se tient sur la case d'attente.
  quelquUnAttend() {
    const { attente } = this.piece;
    return Boolean(attente) && [...this.visiteurs].some((visiteur) => !visiteur.chemin.length && memeCase(visiteur.position, attente));
  }

  // Un poste : son image, son nom sur le bas de sa case et, au-dessus, son signe « à faire » (caché s'il n'y a rien).
  poserPoste(poste) {
    const comportement = typeDePoste(poste.type);
    const { x, y } = this.centreDeCase(poste.colonne, poste.ligne);
    const { reperes } = reglages();
    const echelle = this.echelleA(y);
    const taillePostePx = reglages().taillePostePx * echelle;
    const image = this.add.image(x, y, comportement.image(this.contexte(poste))).setDisplaySize(taillePostePx, taillePostePx).setDepth(y);
    const nom = texteDeLaPiece(this.idBatiment, `poste.${poste.type}.nom`);
    if (nom) poserEtiquette(this, x, y + taillePostePx / 2, nom);
    const signe = poserSigne(this, x, y - taillePostePx / 2 - reperes.signe.ecartPx, reperes.signe);
    const pose = { ...poste, comportement, image, signe, nom, centre: { x, y }, echelle, point: this.poserLePoint(x, y, taillePostePx) };
    this.habillerLePoste(pose, this.contexte(pose));
    return pose;
  }

  // Le point lumineux d'un poste où il y a quelque chose à faire (V2, mission G2) : une lueur au sol, à son pied, qui bat.
  poserLePoint(x, y, taillePostePx) {
    const { points } = reglagesDeLaPerspective();
    const rayon = taillePostePx * points.rayonPart * 2;
    const point = this.add.ellipse(x, y + taillePostePx * 0.3, rayon * 2, rayon * 0.8, couleur(points.couleur), points.opacite).setBlendMode(Phaser.BlendModes.ADD).setDepth(y - 1).setVisible(false);
    if (!effetsReduits()) this.tweens.add({ targets: point, scale: 1.25, alpha: points.opacite * 0.4, duration: points.pulsationMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return point;
  }

  // Le poste sous le doigt : son image ou son point lumineux (le plus devant), sinon celui de la case touchée.
  posteSous(x, y, touchee) {
    const dessous = this.postes.filter((p) => p.image.getBounds().contains(x, y) || (p.point.visible && p.point.getBounds().contains(x, y)));
    dessous.sort((a, b) => b.image.depth - a.image.depth);
    return dessous[0] ?? this.postes.find((p) => memeCase(p, touchee)) ?? null;
  }

  // Un poste acheté sur sa dalle (V1, Romain R2) : il se pose avec un rebond et sert tout de suite ; sa case se bloque, et
  // le personnage qui s'y tenait passe sur la case libre voisine.
  poserLAchat(poste) {
    if (this.postes.some((p) => p.id === poste.id)) return;
    const pose = this.poserPoste(poste);
    this.postes.push(pose);
    this.boucle?.ajouter(pose);
    bloquer(this.grille, poste.colonne, poste.ligne);
    this.dejaFaits.add(pose);
    const { rebondMs } = reglages().dalles;
    const { scaleX, scaleY } = pose.image;
    pose.image.setScale(scaleX * 0.2, scaleY * 0.2);
    this.tweens.add({ targets: pose.image, scaleX, scaleY, duration: rebondMs, ease: 'Back.easeOut' });
    this.ecarterLePersonnage(poste);
    this.rafraichir();
  }

  ecarterLePersonnage(poste) {
    const j = this.joueur;
    const sous = this.caseTouchee(j.image.x, j.image.y);
    if (!memeCase(sous, poste) && this.placeLibrePour(j.image.x, j.image.y)) return;
    const libre = VOISINES.map(([dc, dl]) => ({ colonne: poste.colonne + dc, ligne: poste.ligne + dl })).find((c) => estLibre(this.grille, c.colonne, c.ligne));
    if (!libre) return;
    const centre = this.centreDeCase(libre.colonne, libre.ligne);
    j.chemin = []; j.auBout = null;
    j.position = libre;
    j.image.setPosition(centre.x, centre.y).setDepth(centre.y);
  }

  // L'image d'un poste suit son état : l'image peinte du registre quand il l'a (mission Jorys 8 : propre, ou sale pendant
  // un nettoyage ; à la taille et à la place des données, teintée s'il n'est pas prêt), sinon le dessin de son domaine,
  // comme avant.
  habillerLePoste(poste, contexte) {
    const taillePostePx = reglages().taillePostePx * (poste.echelle ?? 1);
    const casePx = reglages().casePx * (poste.echelle ?? 1);
    const peinte = imagePeinteDuPoste(poste, contexte, Boolean(this.nettoyage));
    const avecPeinte = peinte && this.textures.exists(peinte.chemin);
    const cle = avecPeinte ? peinte.chemin : poste.comportement.image(contexte);
    const signature = avecPeinte ? `${cle}|${peinte.teinte}` : cle;
    if (poste.signature === signature) return;
    poste.signature = signature;
    poste.image.setTexture(cle).clearTint();
    if (!avecPeinte) {
      poste.image.setDisplaySize(taillePostePx, taillePostePx).setY(poste.centre.y);
      return;
    }
    const largeur = taillePostePx * peinte.echelle;
    poste.image.setDisplaySize(largeur, (largeur * poste.image.frame.height) / poste.image.frame.width).setY(poste.centre.y + peinte.decalageYPart * casePx);
    if (peinte.teinte) poste.image.setTint(couleur(peinte.teinte));
  }

  // L'habillage HTML (nom, consigne, Améliorer et le résumé du bâtiment), ce qui vit dans la pièce (clients…), et le
  // bilan de la visite pour le résumé. Une visite de nettoyage n'ouvre pas la vie de la pièce.
  ouvrirLaVisite() {
    const fiche = ficheDuBatiment(this.idBatiment);
    this.bilan = {};
    const titre = texte(fiche.zone, `batiment.${this.idBatiment}.nom`);
    const consigne = this.nettoyage ? texte(ZONE, 'interieur.nettoyage.consigne') : consigneDeLaPiece(this.idBatiment);
    this.habillage = ouvrirHabillage({ titre, consigne, idBatiment: niveauDuBatiment(this.idBatiment) > 0 ? this.idBatiment : null }, () => this.sortir());
    const arreterLeBilan = ecouter('ressource_changee', ({ id, variation }) => { this.bilan[id] = (this.bilan[id] || 0) + variation; });
    const vie = this.nettoyage ? null : vieDInterieur(this.idBatiment);
    const fermerLaVie = vie?.ouvrir({ idBatiment: this.idBatiment, entree: this.piece.entree, ajouterVisiteur: (chemin) => this.ajouterVisiteur(chemin) });
    emettre('interieur_ouvert', { id: this.idBatiment });
    this.events.once('shutdown', () => {
      emettre('interieur_ferme', { id: this.idBatiment });
      fermerLaVie?.();
      arreterLeBilan();
      this.habillage.fermer();
    });
  }

  // Un visiteur entre par la porte. Le domaine le fait marcher (allerVers), lui met une bulle (bulle({ icone, texte }) :
  // ce qu'il demande, au-dessus de lui ; null l'efface) puis le retire.
  ajouterVisiteur(chemin) {
    const marcheur = creerMarcheur(this, { face: { cle: chemin } }, this.piece.entree, reglages().taillePersonnagePx, lireDonnees(ZONE).visiteurs.vitesseCasesParSeconde);
    this.visiteurs.add(marcheur);
    return {
      // Marche jusqu'à la case, depuis celle où il est vraiment ; auBout est appelé à l'arrivée.
      allerVers: (colonne, ligne, auBout) => {
        const trajet = this.trajetVers(marcheur, { colonne, ligne });
        marcheur.chemin = trajet ? this.cheminDu(marcheur, trajet) : [];
        marcheur.auBout = auBout || null;
        if (!marcheur.chemin.length) auBout?.();
      },
      bulle: (contenu) => {
        marcheur.bulle?.remove();
        marcheur.bulle = contenu ? this.habillage.ajouterBulle({ icone: contenu.icone ? adresse(contenu.icone) : null, texte: contenu.texte }) : null;
      },
      retirer: () => {
        this.visiteurs.delete(marcheur);
        marcheur.bulle?.remove();
        marcheur.image.destroy();
      },
    };
  }

  caseTouchee(x, y) {
    const { colonne, ligne } = this.versLaGrille(x, y);
    return { colonne: Math.floor(colonne), ligne: Math.floor(ligne) };
  }

  // L'écart entre un marcheur et le milieu d'une case, en cases.
  ecartEnCases(marcheur, case_) {
    const ici = this.versLaGrille(marcheur.image.x, marcheur.image.y);
    return Math.hypot(ici.colonne - case_.colonne - 0.5, ici.ligne - case_.ligne - 0.5);
  }

  // Les cases d'où un marcheur peut partir, avec l'écart qui l'en sépare (en cases) : la sienne à l'arrêt ; en marche,
  // celle qu'il quitte et celle où il entre (il est entre les deux, sur la même ligne ou la même colonne).
  departs(marcheur) {
    const cases = marcheur.chemin.length ? [marcheur.position, marcheur.chemin[0]] : [marcheur.position];
    return cases.map((depart) => ({ depart, ecart: this.ecartEnCases(marcheur, depart) }));
  }

  // Le plus court trajet d'un marcheur jusqu'à une case, depuis la case où il est vraiment : { depart, chemin, longueur }
  // (chemin sans la case de départ, longueur en cases), ou null si la case est hors d'atteinte.
  trajetVers(marcheur, arrivee) {
    let meilleur = null;
    for (const { depart, ecart } of this.departs(marcheur)) {
      const chemin = memeCase(depart, arrivee) ? [] : trouverChemin(this.grille, depart, arrivee);
      if (!chemin.length && !memeCase(depart, arrivee)) continue;
      if (!meilleur || ecart + chemin.length < meilleur.longueur) meilleur = { depart, chemin, longueur: ecart + chemin.length };
    }
    return meilleur;
  }

  // Les cases à suivre : le marcheur rejoint d'abord le milieu de sa case de départ, en ligne droite (en marche, ou
  // quand le joystick l'a laissé entre deux cases).
  cheminDu(marcheur, trajet) {
    const centre = this.centreDeCase(trajet.depart.colonne, trajet.depart.ligne);
    const decale = Phaser.Math.Distance.Between(marcheur.image.x, marcheur.image.y, centre.x, centre.y) > 1;
    return marcheur.chemin.length || decale ? [trajet.depart, ...trajet.chemin] : trajet.chemin;
  }

  // La case libre voisine d'un poste la plus proche du personnage, avec le trajet pour y aller ; null si on ne peut pas.
  // La case d'attente des visiteurs ne sert qu'en dernier recours : le personnage ne se met pas à la place du client.
  caseVoisine(poste) {
    const { attente } = this.piece;
    const dernierRecours = this.grille.colonnes * this.grille.lignes;
    let meilleure = null;
    for (const [dc, dl] of VOISINES) {
      const arrivee = { colonne: poste.colonne + dc, ligne: poste.ligne + dl };
      if (!estLibre(this.grille, arrivee.colonne, arrivee.ligne)) continue;
      const trajet = this.trajetVers(this.joueur, arrivee);
      if (!trajet) continue;
      const cout = trajet.longueur + (attente && memeCase(arrivee, attente) ? dernierRecours : 0);
      if (!meilleure || cout < meilleure.cout) meilleure = { arrivee, trajet, cout };
    }
    return meilleure;
  }

  // Une case libre qu'on peut atteindre, avec le trajet pour y aller ; null sinon.
  caseLibre(arrivee) {
    const trajet = estLibre(this.grille, arrivee.colonne, arrivee.ligne) ? this.trajetVers(this.joueur, arrivee) : null;
    return trajet ? { arrivee, trajet } : null;
  }

  // Un doigt qui n'a presque pas bougé est un tap, comme sur la ville : un glissement (le joystick) ne fait rien.
  brancherLesTaps() {
    this.input.on('pointerdown', () => this.ambiance?.toucher());
    this.input.on('pointerup', (pointeur) => {
      if (pointeur.getDistance() <= reglages().reperes.seuilDeTapPx * densite()) this.taper(pointeur.worldX, pointeur.worldY);
    });
  }

  // Un tap sur une saleté la nettoie. Un tap sur un poste : on va à côté de lui, et c'est lui qu'on vise. Un tap sur une
  // case libre : on y va. Ailleurs (un mur, hors de la pièce, une case qu'on ne peut pas atteindre) : un petit « non ».
  taper(x, y) {
    if (this.nettoyerPres(x, y, reglagesDuNettoyage().rayonDuToucherCases)) return;
    if (this.travailleurs?.touche(x, y)) return;
    const touchee = this.caseTouchee(x, y);
    const poste = this.posteSous(x, y, touchee);
    this.allerA(poste, touchee, x, y);
  }

  allerA(poste, touchee, x, y) {
    const but = poste ? this.caseVoisine(poste) : this.caseLibre(touchee);
    if (!but) {
      if (x !== undefined) refuser(this, x, y, reglages().reperes.refus);
      return;
    }
    this.posteVise = poste;
    this.marcher(but.arrivee, but.trajet);
  }

  // Le personnage part vers une case, marquée au sol jusqu'à son arrivée. S'il y est déjà, il est arrivé.
  marcher(arrivee, trajet) {
    this.joueur.chemin = this.cheminDu(this.joueur, trajet);
    this.joueur.auBout = () => this.arriver();
    this.rafraichir();
    if (!this.joueur.chemin.length) {
      this.joueur.auBout = null;
      this.arriver();
      return;
    }
    this.marque.poser(this.centreDeCase(arrivee.colonne, arrivee.ligne));
  }

  // Au bout du chemin, la marque s'efface ; près du poste visé, son action simple se fait toute seule.
  arriver() {
    this.marque.effacer();
    this.essayerLAuto(this.posteVise && sontVoisines(this.posteVise, this.joueur.position) ? this.posteVise : null);
    this.rafraichir();
  }

  // L'action simple d'un poste se fait toute seule, une fois par approche.
  essayerLAuto(poste) {
    if (!poste || this.nettoyage) return;
    const action = poste.comportement.action(this.contexte(poste));
    if (action?.auto && action.possible) this.agirAuPoste(poste, 'auto');
  }

  // Fait avancer un marcheur vers la prochaine case de son chemin, en se balançant.
  // La marche se compte en cases (en perspective, une case du fond est plus petite à l'écran).
  avancer(marcheur, secondes) {
    const avant = { x: marcheur.image.x, y: marcheur.image.y };
    let reste = marcheur.vitesse * secondes;
    let ici = marcheur.chemin.length ? this.versLaGrille(marcheur.image.x, marcheur.image.y) : null;
    while (reste > 0 && marcheur.chemin.length) {
      const cible = { colonne: marcheur.chemin[0].colonne + 0.5, ligne: marcheur.chemin[0].ligne + 0.5 };
      const distance = Math.hypot(cible.colonne - ici.colonne, cible.ligne - ici.ligne);
      const pas = Math.min(reste, distance);
      ici = pas >= distance ? cible : { colonne: ici.colonne + ((cible.colonne - ici.colonne) / distance) * pas, ligne: ici.ligne + ((cible.ligne - ici.ligne) / distance) * pas };
      const point = this.depuisLaGrille(ici.colonne, ici.ligne);
      marcheur.image.setPosition(point.x, point.y);
      reste -= pas;
      if (pas >= distance) this.arriverSurLaCase(marcheur);
    }
    this.finirLePas(marcheur, avant, secondes);
  }

  finirLePas(marcheur, avant, secondes) {
    if (!marcheur.image.active) return;
    const parcouru = Phaser.Math.Distance.Between(avant.x, avant.y, marcheur.image.x, marcheur.image.y);
    if (marcheur.tailleDeBase) marcheur.taille = marcheur.tailleDeBase * this.echelleA(marcheur.image.y);
    animerLaMarche(marcheur, marcheur.image.x - avant.x, marcheur.image.y - avant.y, parcouru / this.echelleA(marcheur.image.y), secondes * MILLISECONDES_PAR_SECONDE);
    marcheur.image.setDepth(marcheur.image.y);
  }

  arriverSurLaCase(marcheur) {
    marcheur.position = marcheur.chemin.shift();
    if (marcheur.chemin.length || !marcheur.auBout) return;
    const auBout = marcheur.auBout;
    marcheur.auBout = null;
    auBout();
  }

  // ----- Marche libre (joystick, clavier) -----

  // Vrai si le personnage, centré en (x, y), tient dans la pièce sans toucher un poste ni un mur.
  placeLibrePour(x, y) {
    const { colonne, ligne } = this.versLaGrille(x, y);
    return this.libreEnCases(colonne, ligne);
  }

  libreEnCases(colonne, ligne) {
    const r = reglages().deplacement.rayonPart;
    for (const [dc, dl] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
      if (!estLibre(this.grille, Math.floor(colonne + dc), Math.floor(ligne + dl))) return false;
    }
    return true;
  }

  // Le joystick ou le clavier font marcher le personnage dans la direction voulue, à vitesse continue ; un mur ou un
  // poste l'arrêtent sur un axe et il glisse le long sur l'autre. Ils annulent la marche vers un poste touché.
  marcherLibrement(direction, secondes) {
    const j = this.joueur;
    if (j.chemin.length) { j.chemin = []; j.auBout = null; this.marque.effacer(); }
    this.posteVise = null;
    const avant = { x: j.image.x, y: j.image.y };
    const pas = j.vitesse * secondes;
    const ici = this.versLaGrille(j.image.x, j.image.y);
    const colonne = this.libreEnCases(ici.colonne + direction.x * pas, ici.ligne) ? ici.colonne + direction.x * pas : ici.colonne;
    const ligne = this.libreEnCases(colonne, ici.ligne + direction.y * pas) ? ici.ligne + direction.y * pas : ici.ligne;
    if (colonne !== ici.colonne || ligne !== ici.ligne) {
      const point = this.depuisLaGrille(colonne, ligne);
      j.image.setPosition(point.x, point.y);
    }
    const sous = this.caseTouchee(j.image.x, j.image.y);
    if (estLibre(this.grille, sous.colonne, sous.ligne)) j.position = sous;
    this.finirLePas(j, avant, secondes);
  }

  // ----- Ce qu'on propose : le poste tout proche, sinon le prochain poste utile -----

  // Les postes à portée de main (porteeCases), du plus proche au plus loin ; aucun pendant une marche vers ailleurs.
  postesAPortee() {
    if (this.joueur.chemin.length) return [];
    return this.postesAutour();
  }

  // Les postes à portée de main, même en marchant (on ramasse les piles en passant, V4-J4).
  postesAutour() {
    const { deplacement } = reglages();
    const distance = (poste) => this.ecartEnCases(this.joueur, poste);
    return this.postes.map((poste) => ({ poste, d: distance(poste) })).filter(({ d }) => d <= deplacement.porteeCases).sort((a, b) => a.d - b.d).map(({ poste }) => poste);
  }

  // Le poste proposé parmi ceux à portée : celui où il y a quelque chose à faire et qu'on peut faire, sinon celui qu'on
  // peut faire, sinon le plus proche.
  posteProche(attend) {
    const aPortee = this.postesAPortee();
    const possible = (poste) => poste.comportement.action(this.contexte(poste))?.possible;
    return aPortee.find((p) => possible(p) && this.aFaire(p, this.contexte(p), attend)) || aPortee.find(possible) || aPortee[0] || null;
  }

  // En passant à portée d'un poste où il y a quelque chose à faire, son geste simple se fait tout seul, une fois par
  // approche (on s'éloigne et on revient pour le refaire).
  gestesEnPassant(attend) {
    const aPortee = new Set(this.postesAPortee());
    for (const poste of [...this.dejaFaits]) if (!aPortee.has(poste)) this.dejaFaits.delete(poste);
    for (const poste of aPortee) {
      if (this.dejaFaits.has(poste) || !this.aFaire(poste, this.contexte(poste), attend)) continue;
      const action = poste.comportement.action(this.contexte(poste));
      if (!action?.auto || !action.possible) continue;
      if (!action.repete) this.dejaFaits.add(poste); // repete : refait tant qu'on reste (servir le client suivant)
      this.agirAuPoste(poste, 'auto');
    }
  }

  // Le prochain poste utile : le plus proche de ceux dont le signe bat (il y a quelque chose à y faire), sauf celui où
  // l'on est déjà (sauf : le poste proche).
  posteSuivant(attend, sauf = null) {
    let meilleur = null;
    for (const poste of this.postes) {
      if (poste === sauf || !this.aFaire(poste, this.contexte(poste), attend)) continue;
      const centre = this.centreDeCase(poste.colonne, poste.ligne);
      const d = Phaser.Math.Distance.Between(this.joueur.image.x, this.joueur.image.y, centre.x, centre.y);
      if (!meilleur || d < meilleur.d) meilleur = { poste, d };
    }
    return meilleur?.poste ?? null;
  }

  // Un point de la pièce à l'écran, en px de la maquette.
  versLEcran(x, y) {
    const camera = this.cameras.main;
    const echelle = camera.zoom / densite();
    return { x: (x - camera.worldView.x) * echelle, y: (y - camera.worldView.y) * echelle };
  }

  // Où se trouve un poste de la pièce à l'écran, en px de la maquette (guidage du tutoriel). idOuType : l'id d'un poste,
  // ou un type de poste : le plus proche du personnage dont l'action est possible (un champ mûr). null s'il n'y en a pas.
  positionDuPoste(idOuType) {
    const postes = this.postes || [];
    const { colonne, ligne } = this.joueur?.position ?? this.piece.entree;
    const distance = (p) => Math.abs(p.colonne - colonne) + Math.abs(p.ligne - ligne);
    const duType = postes.filter((p) => p.type === idOuType).sort((a, b) => distance(a) - distance(b));
    const aAcheter = (p) => p.id === idOuType || p.type === idOuType; // une dalle qui attend son achat (V4-J4)
    const poste = postes.find((p) => p.id === idOuType) || duType.find((p) => p.comportement.action(this.contexte(p))?.possible) || duType[0] || this.dalles?.cases().find(aAcheter);
    if (!poste) return null;
    const centre = this.centreDeCase(poste.colonne, poste.ligne);
    return this.versLEcran(centre.x, centre.y);
  }

  // Fait l'action du poste, telle qu'elle est maintenant : poste_utilise le dit (le tutoriel la suit), avec la façon
  // (auto : toute seule à l'arrivée ; bouton : le bouton d'action). Une action simple faite, le poste n'est plus visé.
  agirAuPoste(poste, facon) {
    const action = poste.comportement.action(this.contexte(poste));
    if (!action?.possible || !action.agir) return;
    action.agir();
    emettre('poste_utilise', { id: this.idBatiment, poste: poste.id, type: poste.type, action: facon });
    if (action.auto) this.posteVise = null;
    this.rafraichir();
  }

  // Le signe d'un poste : la règle de son type (signe), sinon un visiteur qui attend sur la case d'attente voisine.
  aFaire(poste, contexte, attend) {
    if (this.nettoyage) return false;
    if (poste.comportement.signe) return Boolean(poste.comportement.signe(contexte));
    return attend && sontVoisines(poste, this.piece.attente);
  }

  // Le texte qui emmène vers un poste : poste.<type>.aller des textes du domaine, sinon « Aller : <nom> ».
  texteDAller(poste) {
    return texteDeLaPiece(this.idBatiment, `poste.${poste.type}.aller`) ?? texte(ZONE, 'interieur.aller', { poste: poste.nom ?? poste.type });
  }

  // Le bouton d'action dit toujours le prochain geste utile : le geste du poste tout proche s'il est possible ; sinon,
  // aller au prochain poste utile ; sinon le geste impossible du poste proche (il dit pourquoi) ; rien s'il n'y a rien.
  // Pendant un nettoyage, il n'y en a pas : on nettoie en touchant ou en passant.
  actionProposee(proche, suivant) {
    if (this.nettoyage) return null;
    const action = proche?.comportement.action(this.contexte(proche));
    const ici = action && { texte: action.texte, possible: action.possible, poste: proche.id, type: proche.type, agir: () => this.agirAuPoste(proche, 'bouton') };
    if (ici?.possible || !suivant) return ici || null;
    return { texte: this.texteDAller(suivant), possible: true, poste: suivant.id, type: suivant.type, aller: true, agir: () => this.allerA(suivant, suivant) };
  }

  // Les images et les signes des postes suivent leur état ; le nom de la case d'attente se cache sous le visiteur qui
  // y attend ; l'habillage suit le poste proposé, la pile, le bonus et le nettoyage.
  rafraichir() {
    this.dalles?.rafraichir();
    const attend = this.quelquUnAttend();
    if (!this.nettoyage) this.gestesEnPassant(attend);
    this.boucle?.rafraichir(this.postesAutour(), !this.joueur.chemin.length && !this.joystick?.direction());
    const proche = this.posteProche(attend);
    this.dernierProche = proche;
    for (const poste of this.postes) {
      const contexte = this.contexte(poste);
      this.habillerLePoste(poste, contexte);
      const aFaire = this.aFaire(poste, contexte, attend);
      poste.signe.setVisible(poste !== proche && aFaire && !this.boucle?.etiquette(poste));
      poste.point.setVisible(aFaire);
    }
    this.nomDeLAttente?.setVisible(!attend);
    this.suivant = this.posteSuivant(attend, proche);
    this.habillage.mettreAJour({
      bonus: this.nettoyage ? null : this.texteDuBonus(),
      partDuBonus: this.nettoyage ? null : this.partDuBonus(),
      pile: this.pile.contenu(),
      cases: this.pile.cases,
      action: this.actionProposee(proche, this.suivant),
      resume: this.resumeDuBatiment(),
      nettoyage: this.avanceeDuNettoyage(),
    });
    this.placerLHabillage();
  }

  // Ce que le personnage porte, au-dessus de sa tête ; les bulles des visiteurs ; la flèche vers le prochain poste.
  placerLHabillage() {
    this.habillage.placer({ porte: this.versLEcran(this.joueur.image.x, this.joueur.image.y - this.joueur.taille / 2) });
    // Des clients en file au comptoir ont leurs bulles l'une sur l'autre : seule la première d'un même endroit se voit (T1, bug 4).
    const posees = [];
    const { ecartX, ecartY } = lireDonnees(ZONE).interieur.bullesSansChevauchement;
    for (const visiteur of this.visiteurs) {
      if (!visiteur.bulle) continue;
      const point = this.versLEcran(visiteur.image.x, visiteur.image.y - visiteur.taille / 2);
      const cachee = posees.some((p) => Math.abs(p.x - point.x) < ecartX && Math.abs(p.y - point.y) < ecartY);
      visiteur.bulle.style.visibility = cachee ? 'hidden' : '';
      if (!cachee) posees.push(point);
      this.habillage.placerBulle(visiteur.bulle, point);
    }
    for (const { bulle, marcheur } of this.travailleurs?.bulles() ?? []) this.habillage.placerBulle(bulle, this.versLEcran(marcheur.image.x, marcheur.image.y - marcheur.taille / 2));
    this.dessinerLaFleche();
  }

  // Une petite flèche discrète autour du personnage, tournée vers le prochain poste utile.
  dessinerLaFleche() {
    this.fleche.clear();
    const cible = this.suivant;
    const proche = this.dernierProche;
    const iciPossible = proche && proche.comportement.action(this.contexte(proche))?.possible;
    if (!cible || iciPossible || this.joueur.chemin.length) return;
    const { fleche } = reglages();
    const centre = this.centreDeCase(cible.colonne, cible.ligne);
    const angle = Math.atan2(centre.y - this.joueur.image.y, centre.x - this.joueur.image.x);
    const px = this.joueur.image.x + Math.cos(angle) * fleche.distancePx;
    const py = this.joueur.image.y + Math.sin(angle) * fleche.distancePx;
    const t = fleche.taillePx;
    const pointe = { x: px + Math.cos(angle) * t, y: py + Math.sin(angle) * t };
    const g = { x: px + Math.cos(angle + 2.5) * t * 0.7, y: py + Math.sin(angle + 2.5) * t * 0.7 };
    const d = { x: px + Math.cos(angle - 2.5) * t * 0.7, y: py + Math.sin(angle - 2.5) * t * 0.7 };
    this.fleche.fillStyle(couleur(fleche.couleur), fleche.opacite).lineStyle(2, PALETTE.encre, fleche.opacite);
    this.fleche.fillTriangle(pointe.x, pointe.y, g.x, g.y, d.x, d.y).strokeTriangle(pointe.x, pointe.y, g.x, g.y, d.x, d.y);
  }

  // Le résumé du bâtiment pour l'habillage : son niveau, ce qu'il fait (l'effet du niveau que donne son domaine : « 12 blé
  // par minute ») et sa réserve (ce qui attend d'être récolté) ; null pour une ruine.
  resumeDuBatiment() {
    const niveau = niveauDuBatiment(this.idBatiment);
    if (niveau <= 0) return null;
    const reserve = lireReserve(this.idBatiment);
    const effet = domaineDuBatiment(this.idBatiment)?.infosDuBatiment(this.idBatiment).effet;
    const lignes = [texte(ZONE, 'interieur.resume.niveau', { n: niveau })];
    if (effet) lignes.push(effet);
    if (reserve) lignes.push(texte(ZONE, 'interieur.resume.reserve', { lot: reserve }));
    return lignes.join(' · ');
  }

  // Le bonus en cours : celui que donne la vie de la pièce, ou celui de l'atelier pour une pièce toute faite.
  texteDuBonus() {
    const vie = vieDInterieur(this.idBatiment);
    if (vie) return vie.bonus?.() || null;
    return ficheDuBatiment(this.idBatiment).interieur ? atelierDe(this.idBatiment).bonus(this.idBatiment) : null;
  }

  // Où en est le bonus, de 0 à 1, pour la barre de la pastille (même chemin que le texte).
  partDuBonus() {
    const vie = vieDInterieur(this.idBatiment);
    if (vie) return vie.partDuBonus?.() ?? 1;
    return ficheDuBatiment(this.idBatiment).interieur ? atelierDe(this.idBatiment).partDuBonus?.(this.idBatiment) ?? 1 : 1;
  }

  // ----- Nettoyage à la main -----

  // Pose les saletés qui restent (les points propres d'une visite d'avant sont gardés), et un voile qui s'éclaircit.
  poserLaSalete() {
    this.saletes = [];
    if (!this.nettoyage) return;
    const { casePx } = reglages();
    const propres = pointsPropres(this.idBatiment);
    const points = pointsDeSalete(this.idBatiment, this.piece, this.nettoyage.points);
    this.voile = this.add.rectangle(this.origine.x, this.origine.y, this.piece.colonnes * casePx, this.piece.lignes * casePx, couleur(reglagesDuNettoyage().voile.couleur)).setOrigin(0, 0).setDepth(-1);
    for (const point of points) {
      if (propres.has(point.rang)) continue;
      const centre = this.centreDeCase(point.colonne, point.ligne);
      this.saletes.push({ ...point, ...centre, dessin: this.dessinerUneSalete(point.sorte, centre.x, centre.y) });
    }
    this.totalDesSaletes = points.length;
    this.mettreAJourLeVoile();
  }

  dessinerUneSalete(sorte, x, y) {
    const { casePx } = reglages();
    const c = reglagesDuNettoyage().couleurs;
    const g = this.add.graphics().setDepth(y - casePx / 2);
    const t = casePx * 0.4;
    if (sorte === 'toile') {
      g.lineStyle(2, couleur(c.toile), 0.9);
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.lineBetween(x, y, x + Math.cos(a) * t, y + Math.sin(a) * t); }
      g.strokeCircle(x, y, t * 0.45).strokeCircle(x, y, t * 0.85);
    } else if (sorte === 'gravats') {
      g.fillStyle(couleur(c.gravats), 1).fillCircle(x - t * 0.4, y + t * 0.2, t * 0.3).fillCircle(x + t * 0.3, y, t * 0.35).fillCircle(x, y - t * 0.35, t * 0.25);
      g.lineStyle(2, PALETTE.encre, 0.7).strokeCircle(x + t * 0.3, y, t * 0.35);
    } else if (sorte === 'tache') {
      g.fillStyle(couleur(c.tache), 0.75).fillEllipse(x, y, t * 2, t * 1.3).fillEllipse(x + t * 0.6, y + t * 0.4, t * 0.8, t * 0.6);
    } else {
      g.fillStyle(couleur(c.poussiere), 0.8).fillCircle(x, y, t).fillCircle(x - t * 0.6, y + t * 0.3, t * 0.6).fillCircle(x + t * 0.7, y - t * 0.2, t * 0.55);
    }
    return g;
  }

  mettreAJourLeVoile() {
    if (!this.voile) return;
    const reste = this.totalDesSaletes ? this.saletes.length / this.totalDesSaletes : 0;
    this.voile.setAlpha(reglagesDuNettoyage().voile.opacite * reste);
  }

  // Nettoie la saleté la plus proche de (x, y) dans ce rayon (en cases). Renvoie vrai si une saleté est partie.
  nettoyerPres(x, y, rayonCases) {
    if (!this.nettoyage || !this.saletes.length) return false;
    const { casePx } = reglages();
    const proche = this.saletes.find((s) => Phaser.Math.Distance.Between(s.x, s.y, x, y) <= rayonCases * casePx);
    if (!proche) return false;
    this.coupDeBalai(proche);
    return true;
  }

  // Le coup de balai : un nuage qui s'envole, un éclat, la saleté part ; à la dernière, l'étape est finie.
  coupDeBalai(salete) {
    const { balai } = reglagesDuNettoyage();
    this.saletes = this.saletes.filter((s) => s !== salete);
    marquerPropre(this.idBatiment, salete.rang);
    this.tweens.add({ targets: salete.dessin, alpha: 0, duration: balai.dureeMs, onComplete: () => salete.dessin.destroy() });
    for (let i = 0; i < balai.nuages; i++) {
      const nuage = this.add.circle(salete.x, salete.y, balai.nuagePx, couleur(balai.couleurNuage), 0.7).setDepth(Number.MAX_SAFE_INTEGER - 2);
      const angle = (i / balai.nuages) * Math.PI * 2;
      this.tweens.add({ targets: nuage, x: salete.x + Math.cos(angle) * balai.ecartPx, y: salete.y + Math.sin(angle) * balai.ecartPx, alpha: 0, scale: 1.6, duration: balai.dureeMs, onComplete: () => nuage.destroy() });
    }
    const eclat = this.add.star(salete.x, salete.y, 4, balai.eclatPx / 3, balai.eclatPx, couleur(balai.couleurEclat)).setDepth(Number.MAX_SAFE_INTEGER - 2);
    this.tweens.add({ targets: eclat, angle: 90, scale: 1.4, alpha: 0, duration: balai.dureeMs, onComplete: () => eclat.destroy() });
    emettre('salete_nettoyee', { id: this.idBatiment, reste: this.saletes.length });
    this.mettreAJourLeVoile();
    this.rafraichir();
    if (!this.saletes.length) this.finirLeNettoyage();
  }

  // Tout est propre : le domaine finit l'étape « nettoyer » par son chemin habituel, puis on revient sur la ville. finir()
  // rend vrai ou faux, ou une promesse (partie commune : chez un suiveur, la réponse du meneur ; refusé, les points propres
  // restent et le refus dit pourquoi). La réponse peut arriver après la sortie, ou dans une autre pièce (la scène est la
  // même) : les points sont oubliés quand même, l'annonce et le retour ne se font que dans cette visite.
  finirLeNettoyage() {
    const { idBatiment, nettoyage } = this;
    const ensuite = (reussi) => {
      if (reussi) oublierLeNettoyage(idBatiment);
      if (this.scene.isActive() && this.nettoyage === nettoyage) this.apresLeNettoyage(reussi);
    };
    const resultat = nettoyage.finir();
    if (typeof resultat?.then === 'function') resultat.then((reussi) => ensuite(Boolean(reussi)));
    else ensuite(Boolean(resultat));
  }

  apresLeNettoyage(reussi) {
    this.habillage.annoncer(texte(ZONE, reussi ? 'interieur.nettoyage.fini' : 'interieur.nettoyage.cout'));
    this.time.delayedCall(reglagesDuNettoyage().retourMs, () => this.sortir());
  }

  // Où en est le nettoyage : { fait, total } pendant une visite de nettoyage, null sinon.
  avanceeDuNettoyage() {
    if (!this.nettoyage) return null;
    return { fait: this.totalDesSaletes - this.saletes.length, total: this.totalDesSaletes };
  }

  // Sortir : ce qu'on porte encore retourne au stock, puis la vue ville revient avec le résumé de la visite.
  sortir() {
    if (!this.scene.isActive()) return;
    const lot = this.pile.vider();
    if (Object.keys(lot).length) rendreAuStock(lot);
    const bilan = this.bilan;
    if (this.projection) ressortirDe(this.scene.get(CLE_VUE_VILLE), this.idBatiment);
    this.scene.start(CLE_VUE_VILLE);
    afficherResume(bilan);
  }

  update(temps, delta) {
    const secondes = Math.min(delta, reglages().deplacement.imageMaxMs) / MILLISECONDES_PAR_SECONDE;
    const direction = this.joystick.direction();
    if (direction) this.marcherLibrement(direction, secondes);
    else this.avancer(this.joueur, secondes);
    if (this.nettoyage && direction) this.nettoyerPres(this.joueur.image.x, this.joueur.image.y, reglagesDuNettoyage().rayonDuPassageCases);
    for (const visiteur of [...this.visiteurs]) this.avancer(visiteur, secondes);
    this.travailleurs?.avancer(secondes);
    // Chez un suiveur, l'horloge du jeu ne tourne pas : la vie de la pièce (les clients) avance avec l'image.
    if (!jeMene() && !this.nettoyage) vieDInterieur(this.idBatiment)?.avancer?.(secondes);
    this.ambiance?.mettreAJour(secondes, { joueurDevant: this.joueur.position.ligne >= this.piece.lignes - 1 });
    this.autres.mettreAJour();
    this.envoyerMaPosition(delta);
    this.placerLHabillage();
    if (!this.nettoyage) this.dalles.mettreAJour(this.caseTouchee(this.joueur.image.x, this.joueur.image.y), delta);
    this.depuisLeRafraichissement += delta;
    if (this.depuisLeRafraichissement < reglages().rafraichissementMs && !direction) return;
    this.depuisLeRafraichissement = 0;
    this.rafraichir();
  }
}

// La réserve d'un bâtiment (production qui attend d'être récoltée), en texte court ; null s'il n'y en a pas.
function lireReserve(idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  const reserve = Object.entries(partieDe(fiche.zone).batiments?.[idBatiment]?.reserve ?? {}).filter(([, n]) => n >= 1);
  if (!reserve.length) return null;
  return reserve.map(([id, n]) => `${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}
