// Vue ville : le royaume vu de dessus (phase 7, mission Romain 2 : la ville au départ). Seul ce que la guerre a révélé
// est dessiné (estRevele) : les bâtiments à l'image de leur niveau, les objets de la carte, leurs bulles, les arbres et
// rochers à déblayer de ce terrain, et des chemins de terre qui relient chaque emplacement au manoir (chemins.js), sur un
// sol d'herbe. Tout le reste est sous un brouillard continu (brouillard.js), troué autour de ce qui est révélé ; un quartier
// encore gardé par des ennemis y montre un brouillard plus sombre, leurs silhouettes et un bouton « Libérer ».
// Quand un emplacement est révélé, il a sa scène de révélation (phase 8, mission Jorys 3, retour T17) : ses images se
// chargent pendant que la caméra glisse vers lui, puis le brouillard s'ouvre lentement autour de lui, il apparaît et son nom
// s'affiche ; un bâtiment occupé prend ensuite son voile sombre, ses ennemis et son bouton « Libérer », et la caméra
// revient. Les révélations simultanées passent l'une après l'autre, ensemble si elles sont voisines (au retour d'un
// intérieur pour ce qui a été révélé entre-temps). Après un combat de libération gagné, les boutons du bâtiment libéré
// s'ouvrent (la rénovation : le nettoyer, puis le retaper).
// La caméra (camera.js) est libre en toutes circonstances : un doigt la glisse, deux doigts zooment autour d'eux. Ses
// limites suivent la zone révélée et grandissent avec elle (pendant une attaque, elles montrent aussi la porte et le
// chemin des ennemis) ; elle reprend sa place quand on revient sur la ville.
// Un tap sur un bâtiment émet batiment_touche, un tap ailleurs carte_touchee ; la caméra qui bouge émet camera_bougee.
// La bordure fait le tour de la ville : remparts, tours et pièges (bordure.js). La nuit, un filtre bleu couvre la carte,
// et les attaques de la guerre y sont animées (attaque.js) : on touche un groupe d'ennemis pour l'intercepter.
// La carte du monde est dans la ville (phase 7, mission Romain 3 : dehors.js) : au-delà des remparts, les lieux de la
// guerre sortent du même brouillard (étapes, villes ennemies) et les limites de la caméra grandissent avec eux. Le bouton
// Carte recule jusqu'à voir le royaume et ses environs, puis revient sur la ville ; le poteau de la carte et le blason des
// villes vont voir un lieu ; un combat ou un donjon fini ramène la caméra sur son lieu.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.

import { ecouter, emettre, estNuit, lireDonnees, texte } from '../noyau/noyau.js';
import { panneauOuvert } from '../interface/interface.js';
import { apresSynchro, listeDesRessources } from '../economie/economie.js';
import { AutresJoueurs } from './autresJoueurs.js';
import { chargerLeSol, poserLeSolQuiSuit } from './sol.js';
import { VieDeLaVille } from './vie.js';
import { ficheDuBatiment, libererLesAnciensVisuels, niveauDuBatiment, visuelActuel, visuelPret, visuelsActuels } from './batiments.js';
import { bulleDe, suivreLesBulles, tapDeLObjet } from './bulles.js';
import { brancherCamera } from './camera.js';
import { DefensesDeLaBordure, chargerLesDefenses, idsDesDefenses, placeDeLaPorte, placesDe } from './bordure.js';
import { AttaqueSurLaVille } from './attaque.js';
import { Brouillard, chargerLeBrouillard } from './brouillard.js';
import { HistoireSurLaVille, planDeLHistoire, routeDeLHistoire } from './histoire.js';
import { ObjetsADeblayer, chargerLeDeblayage } from './deblayage.js';
import { Chemins, arbreDesChemins, pointsDuChemin } from './chemins.js';
import { Lisiere } from './lisiere.js';
import { cadreDansLeMonde, poseDeLImage } from './cadres.js';
import { Dehors, EVENEMENTS_DU_DEHORS, lieuDemande, rectangleDuDehors } from './dehors.js';
import { ouvrirLaLiberation } from './liberation.js';
import { ouvrirLInterception } from './interception.js';
import { FlammesDesRemparts, TorchesDesRemparts } from './flammes.js';
import { VieDesBatiments } from './vieDesBatiments.js';
import { Etiquettes } from './etiquettes.js';
import { Echafaudages, chargerLesEchafaudages } from './echafaudages.js';
import { AmbianceDeLaVille } from './ambianceDeLaVille.js';
import { poserToutRamasser } from './toutRamasser.js';
import { Amenagement, emplacementsPlaces } from './amenagement.js';
import { batimentOccupe, ennemisDe, estGarde, estRevele, rayonDeRevelation, zoneDuBatiment } from '../../guerre/guerre.js';
import { CLE_VUE_VILLE, adresse, densite } from './jeu.js';
import { cadre, ecran, selonLEcran } from './format.js';
import { PALETTE } from './palette.js';
import { styleDuTexte } from './textes.js';
import { cadrerLeBatiment } from './cadrage.js';

const ZONE = 'socle/rendu';
const MANOIR = 'manoir';
const CLE_BULLE = 'bulle';
const CHEMIN_BULLE = 'assets/socle/rendu/bulle.svg';
const PROFONDEUR_DU_SOL = -10;
const PAS_DE_PROFONDEUR = 0.01; // les bâtiments du bas passent devant ceux du haut
const PROFONDEUR_DES_BULLES = 500;
const PROFONDEUR_DU_FILTRE = 1000;
const PROFONDEUR_DES_NOMS = 14; // les noms des lieux du dehors, juste au-dessus du brouillard et de ses boutons
const MILIEU = 0.5; // l'origine d'une image posée par son centre

// Ce que la vue garde d'une ouverture à l'autre (on entre dans un bâtiment, on en revient) : la caméra, et les emplacements
// déjà montrés (ceux révélés pendant qu'on était ailleurs apparaissent avec l'effet au retour). null avant la première.
let cameraGardee = null;
let montresAvant = null;
let dernierTouche = MANOIR; // partie commune : mon personnage se tient au pied du dernier bâtiment touché (ou dont je sors)
// La dernière vue de la ville avant d'aller voir dehors (bouton Carte, raccourcis vers un lieu), où le second appui sur
// Carte ramène ; null : la vue de départ.
let vueDeLaVille = null;
// Le bâtiment qu'un combat vient de libérer : au retour sur la ville, ses boutons s'ouvrent (sa rénovation).
let libereAMontrer = null;
ecouter('batiment_libere', ({ id }) => { libereAMontrer = id; });

// Une image peinte (png, webp) se charge telle quelle ; un SVG est dessiné à la taille demandée.
function estUnSvg(chemin) {
  return chemin.endsWith('.svg');
}

function cleDeRessource(idRessource) {
  return `ressource-${idRessource}`;
}

function cleDObjet(idEmplacement) {
  return `objet-${idEmplacement}`;
}

// Le nom affiché d'un bâtiment (dans les textes de son domaine).
function nomDuBatiment(idBatiment) {
  return texte(ficheDuBatiment(idBatiment).zone, `batiment.${idBatiment}.nom`);
}

// Le bâtiment qu'un objet de la carte suit (data/guerre, clé revelation.objets), ou null.
function batimentSuivi(idObjet) {
  return lireDonnees('guerre').revelation?.objets?.[idObjet] ?? null;
}

// La porte de l'image actuelle d'un bâtiment, en part de case depuis le centre de sa case ([x, y], clé porte de son
// visuel dans le registre des images ville.images) ; null si son image n'en dit rien.
function porteDe(idBatiment) {
  const { chemin } = visuelActuel(idBatiment);
  const visuels = Object.values(reglages().images?.[idBatiment] ?? {});
  return visuels.find((visuel) => visuel?.chemin === chemin)?.porte ?? null;
}

// Un bâtiment a une fiche dans un domaine ; un objet de la carte n'en a pas.
function estUnBatiment(emplacement) {
  return Boolean(emplacement?.id) && !emplacement.objet && Boolean(ficheDuBatiment(emplacement.id));
}

// Un emplacement qu'on dessine : un bâtiment ou un objet de la carte, révélé par la guerre.
function estMontre(emplacement) {
  return Boolean(emplacement.id) && (emplacement.objet || estUnBatiment(emplacement)) && estRevele(emplacement.id);
}

// Les réglages de la ville pour le format en cours (en paysage : la disposition large de la clé ville.paysage).
function reglages() {
  return selonLEcran(lireDonnees(ZONE).ville);
}

// Les emplacements, chacun à la place que le joueur lui a donnée (V3-PA8 : amenagement.js ; celle des données sinon).
function emplacements() {
  return emplacementsPlaces(reglages().emplacements);
}

function reglagesDeLaCamera() {
  return selonLEcran(reglages().camera);
}

function centreDeCase(colonne, ligne) {
  const { casePx } = reglages();
  return { x: (colonne + 0.5) * casePx, y: (ligne + 0.5) * casePx };
}

function tailleDuMonde() {
  const { casePx, colonnes, lignes } = reglages();
  return { largeur: colonnes * casePx, hauteur: lignes * casePx };
}

function rectangleDeLaVille() {
  return { x: 0, y: 0, ...tailleDuMonde() };
}

function centreDeLaVille() {
  const { largeur, hauteur } = tailleDuMonde();
  return { x: largeur / 2, y: hauteur / 2 };
}

// Le monde entier : la ville et le dehors, avec ses lieux (le sol, le brouillard et le filtre de nuit le couvrent).
function mondeEntier() {
  const dehors = rectangleDuDehors(centreDeLaVille(), reglages().casePx);
  return dehors ? reunir(rectangleDeLaVille(), dehors) : rectangleDeLaVille();
}

function reunir(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, largeur: Math.max(a.x + a.largeur, b.x + b.largeur) - x, hauteur: Math.max(a.y + a.hauteur, b.y + b.hauteur) - y };
}

// Vrai si deux cadres ({ gauche, haut, droite, bas }) se croisent.
function seCroisent(a, b) {
  return a.gauche < b.droite && a.droite > b.gauche && a.haut < b.bas && a.bas > b.haut;
}

function contient(cadre, x, y) {
  return x >= cadre.gauche && x <= cadre.droite && y >= cadre.haut && y <= cadre.bas;
}

// Ce dont dépend la forêt autour de la ville (lisiere.js), en un texte, au px près : les chemins et les routes, les
// cadres à éviter, les places du déblayage et des défenses, les bâtiments accompagnés et les clairières du brouillard.
function signatureDeLaLisiere({ aretes, routes, cadres, objets, defenses, accompagnes }, clairieres) {
  const px = (...nombres) => nombres.map((n) => Math.round(n)).join(',');
  return [
    [...aretes, ...routes].map(({ cle, de, a }) => `${cle}:${px(de.x, de.y, a.x, a.y)}`).join(';'),
    cadres.map((c) => px(c.gauche, c.haut, c.droite, c.bas)).join(';'),
    [...objets, ...defenses].map((p) => (p ? px(p.x, p.y) : '-')).join(';'),
    accompagnes.map((b) => `${b.id}:${px(b.x, b.pied, b.largeur)}`).join(';'),
    [...clairieres].map(([cle, { vers: c }]) => `${cle}:${px(c.x, c.y, c.rayon, c.rayonY)}`).join(';'),
  ].join('|');
}

// Des limites tenues dans un rectangle (l'étendue du brouillard : la caméra ne voit jamais au-delà).
function tenirDans(limites, rectangle) {
  const x = Math.max(limites.x, rectangle.x);
  const y = Math.max(limites.y, rectangle.y);
  return { x, y, largeur: Math.min(limites.x + limites.largeur, rectangle.x + rectangle.largeur) - x, hauteur: Math.min(limites.y + limites.hauteur, rectangle.y + rectangle.hauteur) - y };
}

export class VueVille extends Phaser.Scene {
  constructor() {
    super(CLE_VUE_VILLE);
  }

  // Les images sont chargées assez grandes pour rester nettes au zoom maximum ; seulement celles du révélé (les autres le
  // seront à leur révélation).
  preload() {
    chargerLeSol(this, reglages().sol?.image);
    this.charger({ cle: CLE_BULLE, chemin: CHEMIN_BULLE });
    for (const fiche of listeDesRessources()) this.charger({ cle: cleDeRessource(fiche.id), chemin: fiche.icone });
    for (const emplacement of emplacements().filter(estMontre)) this.chargerLEmplacement(emplacement);
    chargerLesDefenses((visuel) => this.charger(visuel));
    chargerLeBrouillard(this, reglages().brouillard);
    chargerLeDeblayage(this, reglages(), reglagesDeLaCamera().zoomMax);
    chargerLesEchafaudages(this);
  }

  charger({ cle, chemin }) {
    if (this.textures.exists(cle)) return;
    const taille = Math.ceil(reglages().tailleBatimentPx * densite() * reglagesDeLaCamera().zoomMax);
    if (estUnSvg(chemin)) this.load.svg(cle, adresse(chemin), { width: taille, height: taille });
    else this.load.image(cle, adresse(chemin));
  }

  chargerLEmplacement(emplacement) {
    if (emplacement.objet) this.charger({ cle: cleDObjet(emplacement.id), chemin: emplacement.image });
    else visuelsActuels(emplacement.id).forEach((visuel) => this.charger(visuel));
  }

  create() {
    this.images = new Map(); // idEmplacement → image posée sur la carte (bâtiment ou objet)
    this.bulles = new Map(); // idEmplacement → bulle affichée
    this.enChargement = new Set(); // emplacements révélés dont les images se chargent
    this.nuitAffichee = false;
    this.fermee = false;
    this.camera = null;
    this.poserLeSol();
    this.dessinerLaBordure();
    this.defenses = new DefensesDeLaBordure(this, { profondeur: (y) => y * PAS_DE_PROFONDEUR });
    this.chemins = new Chemins(this, () => reglages().chemins);
    this.dehors = new Dehors(this, {
      centre: centreDeLaVille(), casePx: reglages().casePx, ville: rectangleDeLaVille(), porte: placeDeLaPorte(), haut: mondeEntier().y,
      profondeurDesNoms: reglages().brouillard.profondeur + PROFONDEUR_DES_NOMS,
    });
    this.brouillard = new Brouillard(this, { reglages: () => reglages().brouillard, monde: mondeEntier(), casePx: reglages().casePx });
    this.deblayage = new ObjetsADeblayer(this, { reglages, estDegage: (x, y) => this.brouillard.estDegage(x, y), profondeur: (y) => y * PAS_DE_PROFONDEUR });
    this.lisiere = new Lisiere(this, { reglages, brouillard: this.brouillard, ville: rectangleDeLaVille(), profondeur: (y) => y * PAS_DE_PROFONDEUR });
    // La vie de la ville (30 nov. 2026) : passants sur les chemins, oiseaux, lucioles, trouvailles (vie.js).
    this.aretesDessinees = [];
    this.vie = new VieDeLaVille(this, {
      reglages: () => reglages().vie, aretes: () => this.aretesDessinees, estDegage: (x, y) => this.brouillard.estDegage(x, y),
      profondeur: (y) => y * PAS_DE_PROFONDEUR, auDessus: PROFONDEUR_DU_FILTRE,
    });
    // V2, G3+ : fumées, étincelles et saison visible (ambianceDeLaVille.js).
    this.ambiance = new AmbianceDeLaVille(this, {
      images: () => this.images, monde: mondeEntier(), estDegage: (x, y) => this.brouillard.estDegage(x, y),
      profondeur: (y) => y * PAS_DE_PROFONDEUR, profondeurDuSol: reglages().chemins.profondeur - 0.5, auDessus: PROFONDEUR_DU_FILTRE,
    });
    this.enAttente = new Set(); // emplacements révélés qui attendent leur scène de révélation (sous leur tache de brouillard)
    this.voilesEnAttente = new Set(); // emplacements dont le voile d'occupation attend la fin de l'ouverture du brouillard
    this.scenes = []; // les scènes de révélation à jouer : des groupes d'emplacements voisins
    this.sceneEnCours = false;
    this.retourDeLaScene = null; // où la caméra revient après les scènes
    this.devoilesDeLaScene = []; // ce que les scènes ont dévoilé depuis le départ de la caméra
    this.numeroDeScene = 0; // change quand une autre partie est chargée : les scènes prévues n'ont plus lieu
    this.attaque = new AttaqueSurLaVille(this, { defenses: this.defenses, rectangleDuQuartier: (id) => this.rectangleDuQuartier(id), apresLaFuite: () => this.mettreAJourLesLimites() });
    this.flammes = new FlammesDesRemparts(this);
    // V3-R7 : la montée de niveau, ce qui bouge sur les bâtiments (vieDesBatiments.js) et les torches de la nuit (flammes.js).
    this.vieDesBatiments = new VieDesBatiments(this, {
      images: () => this.images, habiller: (image, visuel) => this.habiller(image, visuel), afficher: (id) => this.afficherBatiment(id),
      estDegage: (x, y) => this.brouillard.estDegage(x, y), positionALEcran: (id) => this.positionALEcran(id),
    });
    this.torches = new TorchesDesRemparts(this, { points: () => this.defenses.pointsDesTorches(), auDessus: PROFONDEUR_DU_FILTRE });
    // Phase 8 (mission Romain 5) : les échafaudages des chantiers, et le bouton « Tout ramasser ».
    this.echafaudages = new Echafaudages(this, {
      reglages: () => reglages().echafaudage, profondeur: (y) => y * PAS_DE_PROFONDEUR,
      cadreDe: (id) => (this.images.has(id) && !this.enAttente.has(id) ? this.cadreDeLImage(this.emplacement(id)) : null),
    });
    this.etiquettes = new Etiquettes(this, {
      reglages: () => reglages().etiquettes, nomDe: nomDuBatiment, zoom: () => this.camera.zoom(), maintenant: () => this.time.now,
      cadreDe: (id) => (estUnBatiment(this.emplacement(id)) && this.images.has(id) ? this.cadreDeLImage(this.emplacement(id)) : null),
      bulles: () => new Map([...this.bulles].map(([id, bulle]) => [id, bulle.getData('place')])), versLEcran: (point) => this.pointALEcran(point),
      rayonDesBulles: () => reglages().bulles.taillePx / 2 + reglages().bulles.balancementPx,
    });
    this.toutRamasser = poserToutRamasser();
    // V3-PA8 : les bâtiments déplacés, les décorations et le mode « Aménager » (amenagement.js).
    this.amenagement = new Amenagement(this, { reglages, nomDe: nomDuBatiment, profondeur: (y) => y * PAS_DE_PROFONDEUR, estDegage: (x, y) => this.brouillard.estDegage(x, y) });
    this.events.once('shutdown', () => this.toutRamasser.retirer());
    // Phase 9 (mission Romain 9-1) : les autres joueurs de la partie commune, et là où est mon personnage (le dernier
    // bâtiment touché, le manoir au départ), en cases.
    this.autres = new AutresJoueurs(this, {
      lieu: 'ville', profondeur: (y) => y * PAS_DE_PROFONDEUR,
      versLeMonde: ({ x, y }) => ({ x: x * reglages().casePx, y: y * reglages().casePx }),
    });
    this.envoyerMaPosition(dernierTouche);
    this.niveauxVus = this.niveauxDesBatiments();
    // Le début de l'histoire (phase 8, mission Jorys 5) : la route, le personnage, Aubin et les bandes.
    this.histoire = new HistoireSurLaVille(this, {
      reglages: () => ({ ...reglages().histoire, casePx: reglages().casePx }), manoir: () => this.piedDuManoir(),
      profondeur: (y) => y * PAS_DE_PROFONDEUR, terrain: () => this.mettreAJourLeTerrain({ effet: true }),
    });
    const nouveaux = montresAvant ? emplacements().filter(estMontre).filter((emplacement) => !montresAvant.has(emplacement.id)) : [];
    for (const emplacement of nouveaux) this.enAttente.add(emplacement.id);
    for (const emplacement of this.montres()) this.poserEmplacement(emplacement);
    this.replacerLesBulles();
    this.mettreAJourLeTerrain({ effet: nouveaux.length > 0 });
    this.poserLeFiltreDeNuit();
    this.brancherLaCamera();
    this.allerAuLieuDemande();
    this.suivreLesBulles();
    this.suivreLaPartie();
    this.attaque.reprendre();
    this.flammes.reprendre();
    this.histoire.appliquer();
    if (nouveaux.length) this.annoncer(nouveaux);
    else this.montrerLeBatimentLibere();
    this.events.once('shutdown', () => {
      this.fermee = true;
      montresAvant = new Set(this.images.keys());
      cameraGardee = this.camera.etat();
    });
  }

  // ----- Le dessin -----

  // La bordure libre des remparts : un chemin de terre qui fait le tour de la ville (sous le brouillard tant qu'il n'est
  // pas révélé). Rien à l'opacité 0.
  dessinerLaBordure() {
    const { casePx, bordureCases, remparts, chemins } = reglages();
    if (remparts.opacite <= 0) return;
    const { largeur, hauteur } = tailleDuMonde();
    const retrait = (casePx * bordureCases) / 2;
    const trait = this.add.graphics().setDepth(chemins.profondeur - 1);
    trait.lineStyle(remparts.epaisseurPx, PALETTE.terre, remparts.opacite);
    trait.strokeRoundedRect(retrait, retrait, largeur - 2 * retrait, hauteur - 2 * retrait, retrait);
  }

  // Le sol : une image d'herbe répétée sous toute la ville et son dehors, qui déborde autour pour remplir l'écran au zoom
  // minimum. Sans image (ou si elle n'a pas pu se charger), le fond uni du jeu reste.
  // Le sol : une tuile d'herbe répétée, à la taille de l'écran (sol.js).
  poserLeSol() {
    const { sol } = reglages();
    if (sol?.image) poserLeSolQuiSuit(this, sol.tuilePx, PROFONDEUR_DU_SOL);
  }

  // Le rectangle d'un quartier, en px du monde ; null s'il n'existe pas.
  rectangleDuQuartier(idQuartier) {
    const { casePx, quartiers } = reglages();
    const quartier = quartiers[idQuartier];
    if (!quartier || idQuartier.startsWith('_')) return null;
    return { x: quartier.colonne * casePx, y: quartier.ligne * casePx, largeur: quartier.largeur * casePx, hauteur: quartier.hauteur * casePx };
  }

  emplacement(id) {
    return emplacements().find((emplacement) => emplacement.id === id) || null;
  }

  centre(emplacement) {
    return centreDeCase(emplacement.colonne, emplacement.ligne);
  }

  // Pose l'image d'un visuel à sa taille et à sa hauteur (registre des images peintes), les bâtiments du bas devant ceux du haut.
  habiller(image, visuel) {
    const taille = reglages().tailleBatimentPx * visuel.echelle;
    return image.setTexture(visuel.cle).setOrigin(0.5, visuel.origineY).setDisplaySize(taille, taille).setDepth(image.y * PAS_DE_PROFONDEUR);
  }

  poserEmplacement(emplacement, { effet = false, apparitionMs } = {}) {
    const { x, y } = this.centre(emplacement);
    const image = emplacement.objet
      ? this.add.image(x, y, cleDObjet(emplacement.id)).setDisplaySize(emplacement.taillePx, emplacement.taillePx).setDepth(y * PAS_DE_PROFONDEUR)
      : this.habiller(this.add.image(x, y, visuelActuel(emplacement.id).cle), visuelActuel(emplacement.id));
    this.images.set(emplacement.id, image);
    this.etiquettes.poser(emplacement.id);
    this.afficherLaBulle(emplacement.id);
    if (effet) this.faireApparaitre(image, apparitionMs);
  }

  // Un emplacement qui sort du brouillard : il monte d'une petite taille à la sienne en apparaissant, avec un rebond, en
  // dureeMs (plus lentement pendant la scène de révélation).
  faireApparaitre(image, dureeMs = reglages().apparition.dureeMs) {
    const { echelle } = reglages().apparition;
    const largeur = image.scaleX;
    const hauteur = image.scaleY;
    image.setAlpha(0).setScale(largeur * echelle, hauteur * echelle);
    this.tweens.add({ targets: image, alpha: 1, scaleX: largeur, scaleY: hauteur, duration: dureeMs, ease: 'Back.easeOut' });
  }

  // Remet l'image d'un bâtiment à celle de son niveau actuel (après une amélioration) ; les bulles suivent (la sienne, et
  // celle d'un voisin que sa nouvelle image prend ou libère).
  afficherBatiment(idBatiment) {
    const image = this.images.get(idBatiment);
    if (!image || !estUnBatiment(this.emplacement(idBatiment))) return;
    if (!this.visuelPret(idBatiment)) return;
    this.habiller(image, visuelActuel(idBatiment));
    libererLesAnciensVisuels(this, idBatiment);
    this.etiquettes.poser(idBatiment);
    this.replacerLesBulles();
  }

  // L'image du niveau actuel est-elle chargée ? Sinon elle l'est, et le bâtiment la prend à son arrivée.
  visuelPret(idBatiment) {
    return visuelPret(this, visuelActuel(idBatiment), (visuel) => this.charger(visuel), () => {
      const image = this.images.get(idBatiment);
      if (this.fermee || !image?.active) return;
      this.tweens.killTweensOf(image);
      image.setAlpha(1);
      this.afficherBatiment(idBatiment);
    });
  }

  afficherTousLesBatiments() {
    for (const idBatiment of this.images.keys()) this.afficherBatiment(idBatiment);
    this.defenses.afficherToutes();
  }

  // Petit rebond de l'image d'un bâtiment : elle grossit un instant puis revient à sa taille.
  rebondir(idBatiment) {
    const image = this.images.get(idBatiment);
    if (!image || !estUnBatiment(this.emplacement(idBatiment))) return;
    const { amplitude, dureeMs } = reglages().rebond;
    if (!this.visuelPret(idBatiment)) return;
    this.tweens.killTweensOf(image);
    this.habiller(image, visuelActuel(idBatiment)).setAlpha(1);
    libererLesAnciensVisuels(this, idBatiment);
    this.tweens.add({ targets: image, scaleX: image.scaleX * (1 + amplitude), scaleY: image.scaleY * (1 + amplitude), duration: dureeMs / 2, yoyo: true, ease: 'Quad.easeOut' });
  }

  // ----- Ce qui est révélé -----

  // Les emplacements montrés : révélés par la guerre, sauf ceux qui attendent leur scène de révélation.
  montres() {
    return emplacements().filter((emplacement) => estMontre(emplacement) && !this.enAttente.has(emplacement.id));
  }

  // La vue suit ce que la guerre révèle : les emplacements qui ne sont plus révélés s'en vont (une autre partie chargée),
  // les nouveaux se chargent puis apparaissent ; le terrain suit. Avec effet, ils apparaissent et le brouillard s'ouvre en
  // dureeMs (la scène de révélation les fait passer par ici, un groupe à la fois).
  synchroniser({ effet = false, dureeMs, apparitionMs } = {}) {
    const montres = this.montres();
    const ids = new Set(montres.map((emplacement) => emplacement.id));
    for (const [id, image] of [...this.images]) {
      if (ids.has(id)) continue;
      this.tweens.killTweensOf(image);
      image.destroy();
      this.images.delete(id);
      this.etiquettes.retirer(id);
      this.afficherLaBulle(id);
    }
    this.replacerLesBulles();
    const nouveaux = montres.filter((emplacement) => !this.images.has(emplacement.id) && !this.enChargement.has(emplacement.id));
    if (nouveaux.length) this.chargerPuisPoser(nouveaux, effet, apparitionMs);
    this.mettreAJourLeTerrain({ effet, dureeMs });
  }

  // Les emplacements que la guerre vient de révéler (ni posés, ni en scène, ni en chargement) ont leur scène.
  revelerLesNouveaux() {
    const nouveaux = emplacements().filter((emplacement) => estMontre(emplacement) && !this.images.has(emplacement.id)
      && !this.enAttente.has(emplacement.id) && !this.enChargement.has(emplacement.id));
    if (nouveaux.length) this.annoncer(nouveaux);
  }

  // Charge les images des emplacements qui viennent d'être révélés, puis les pose.
  chargerPuisPoser(emplacements, effet, apparitionMs) {
    for (const emplacement of emplacements) this.enChargement.add(emplacement.id);
    const poser = () => {
      if (this.fermee) return;
      for (const emplacement of emplacements) {
        this.enChargement.delete(emplacement.id);
        if (!this.images.has(emplacement.id) && estMontre(emplacement) && !this.enAttente.has(emplacement.id)) this.poserEmplacement(emplacement, { effet, apparitionMs });
      }
      this.replacerLesBulles();
      this.dessinerLaLisiere({ effet });
    };
    emplacements.forEach((emplacement) => this.chargerLEmplacement(emplacement));
    if (!this.load.list.size && !this.load.isLoading()) { poser(); return; }
    this.load.once('complete', poser);
    this.load.start();
  }

  // Le terrain autour du révélé : chemins, lieux du dehors et leurs routes, clairières du brouillard, quartiers gardés,
  // bâtiments occupés, objets à déblayer, et les limites de la caméra. Avec effet, ce qui est nouveau s'ouvre ou apparaît en
  // fondu, en dureeMs (un lieu du dehors aussi au retour sur la ville, s'il est sorti du brouillard entre-temps).
  mettreAJourLeTerrain({ effet = false, dureeMs = reglages().brouillard.ouvertureMs } = {}) {
    const montres = this.montres();
    const route = this.routeDeLHistoire(montres);
    const aretes = [...arbreDesChemins(this.noeudsDesChemins(montres)), ...(route ? [route.arete] : [])];
    this.chemins.dessiner(aretes, { effet, dureeMs });
    this.aretesDessinees = aretes.filter((arete) => arete !== route?.arete);
    this.dehors.synchroniser({ effet });
    const leLongDeLaRoute = route ? route.clairieres : [];
    this.brouillard.poser([...this.clairieres(montres, aretes.filter((arete) => arete !== route?.arete)), ...leLongDeLaRoute, ...this.dehors.clairieres()], { effet, dureeMs });
    this.brouillard.poserLesTaches(route ? [] : this.taches(montres), { effet });
    this.brouillard.poserLesGardes(this.gardes(montres), { effet });
    this.deblayage.dessiner({ effet, dureeMs });
    // Tant qu'une image se charge, son cadre est l'image entière : la forêt attend qu'elle soit posée (chargerPuisPoser
    // la redessine alors), sinon ses voisins partiraient puis reviendraient.
    if (!this.enChargement.size) this.dessinerLaLisiere({ effet, montres, aretes, dureeMs });
    this.mettreAJourLesLimites();
  }

  // ----- La forêt autour de la ville (lisiere.js) -----

  // Ses arbres évitent les images posées et la place de leurs bulles, les chemins et les routes du dehors, les places du
  // déblayage, les défenses et la porte ; les bâtiments peints ont leurs arbres d'accompagnement. Si rien de tout cela
  // ni les clairières du brouillard n'ont changé depuis le dernier dessin (la plupart des améliorations), rien à faire.
  dessinerLaLisiere({ effet = false, montres = this.montres(), aretes = arbreDesChemins(this.noeudsDesChemins(montres)), dureeMs = reglages().brouillard.ouvertureMs } = {}) {
    const entrees = {
      aretes,
      routes: this.dehors.routes,
      cadres: this.cadresAEviter(montres),
      objets: [...Object.keys(reglages().deblayage.places).map((id) => this.deblayage.placeDe(id)), ...this.amenagement.placesAEviter()],
      defenses: [...idsDesDefenses().flatMap((id) => placesDe(id)), placeDeLaPorte()],
      accompagnes: this.batimentsPeints(montres),
    };
    const signature = signatureDeLaLisiere(entrees, this.brouillard.clairieres);
    // La signature est gardée dans la Lisiere, neuve à chaque ouverture de la vue : au retour d'un intérieur, la forêt
    // est redessinée.
    if (signature === this.lisiere.signature) return;
    this.lisiere.signature = signature;
    this.lisiere.dessiner({ ...entrees, effet, dureeMs });
  }

  // La pose voulue de l'image d'un emplacement montré, à sa taille sans rebond en cours (elle peut être encore en
  // chargement : son cadre est alors l'image entière).
  poseDeLEmplacement(emplacement) {
    const { x, y } = this.centre(emplacement);
    if (emplacement.objet) return { cle: cleDObjet(emplacement.id), x, y, largeur: emplacement.taillePx, hauteur: emplacement.taillePx, origineX: MILIEU, origineY: MILIEU };
    const visuel = visuelActuel(emplacement.id);
    const taille = reglages().tailleBatimentPx * visuel.echelle;
    return { cle: visuel.cle, x, y, largeur: taille, hauteur: taille, origineX: MILIEU, origineY: visuel.origineY };
  }

  // Les cadres opaques de ce qui est posé (emplacements montrés, défenses visibles, lieux du dehors) et la place de la
  // bulle de chaque emplacement, qu'elle y soit ou non (un arbre ne bouge pas quand une bulle vient ou s'en va).
  cadresAEviter(montres) {
    const emplacements = montres.map((emplacement) => ({ id: emplacement.id, ...cadreDansLeMonde(this, this.poseDeLEmplacement(emplacement)) }));
    const cadres = this.cadresDesImages();
    const bulles = montres.map((emplacement) => this.cadreDeLaBulle(emplacement, cadres));
    const defenses = [...this.defenses.images.values()].flat().filter((image) => image.visible).map((image) => cadreDansLeMonde(this, poseDeLImage(image)));
    const lieux = [...this.dehors.lieux.values()].map(({ lieu, image, taille }) => cadreDansLeMonde(this, { cle: image.texture.key, x: lieu.x, y: lieu.y, largeur: taille, hauteur: taille, origineX: MILIEU, origineY: MILIEU }));
    return [...emplacements, ...bulles, ...defenses, ...lieux];
  }

  // Les bâtiments montrés dont l'image est peinte (pas un SVG) et posée : là où vont les arbres d'accompagnement.
  batimentsPeints(montres) {
    return montres.filter((emplacement) => !emplacement.objet && this.images.has(emplacement.id) && !estUnSvg(visuelActuel(emplacement.id).chemin)).map((emplacement) => {
      const pose = this.poseDeLEmplacement(emplacement);
      const cadre = cadreDansLeMonde(this, pose);
      return { id: emplacement.id, x: pose.x, pied: cadre.bas, largeur: pose.largeur };
    });
  }

  // Le pied du manoir (là où arrive la route de l'histoire), ou null s'il n'est pas montré.
  piedDuManoir(montres = this.montres()) {
    return this.noeudsDesChemins(montres).find((noeud) => noeud.id === MANOIR) || null;
  }

  // La route du début de l'histoire (histoire.js) : son chemin et ses clairières, ou null.
  routeDeLHistoire(montres) {
    return routeDeLHistoire(this.piedDuManoir(montres), { ...reglages().histoire, casePx: reglages().casePx });
  }

  // Les pieds des emplacements montrés (là où passent les chemins), le manoir en premier : la porte de son image si le
  // registre la donne ; sinon piedCases sous le centre de la case (juste sous le bas d'une image peinte, dont l'îlot
  // fondu laisse voir le sol), ou piedCasesDesSvg pour un bâtiment en SVG, carré plein centré sur sa case : le chemin
  // passe sous lui et non à travers sa façade.
  noeudsDesChemins(montres) {
    const { casePx } = reglages();
    const noeuds = montres.map((emplacement) => {
      const { x, y } = this.centre(emplacement);
      const [dx, dy] = this.piedDuChemin(emplacement);
      return { id: emplacement.id, x: x + dx * casePx, y: y + dy * casePx };
    });
    const rang = noeuds.findIndex((noeud) => noeud.id === MANOIR);
    if (rang > 0) noeuds.unshift(noeuds.splice(rang, 1)[0]);
    return noeuds;
  }

  // Le pied d'un emplacement depuis le centre de sa case, en part de case : [dx, dy].
  piedDuChemin(emplacement) {
    const { chemins } = reglages();
    if (emplacement.objet) return [0, chemins.piedCases];
    const porte = porteDe(emplacement.id);
    if (porte) return porte;
    return [0, estUnSvg(visuelActuel(emplacement.id).chemin) ? chemins.piedCasesDesSvg ?? chemins.piedCases : chemins.piedCases];
  }

  // Les clairières : autour de chaque emplacement montré (le rayon de révélation de la guerre) et le long des chemins.
  // Phase 8 (mission Romain 5, E12 recommandation A appliquée, à confirmer) : avec brouillard.zone.forme « ovale », une
  // seule zone claire, l'ovale qui englobe les emplacements montrés plus une marge ; les chemins sont dedans.
  clairieres(montres, aretes) {
    const { casePx, chemins, brouillard } = reglages();
    const rayon = rayonDeRevelation() * casePx;
    if (brouillard.zone?.forme === 'ovale' && montres.length) return [this.zoneClaire(montres, rayon), ...this.clairieresDesTours(montres)];
    // Chaque clairière a le bord net de la zone (zone.douceur) : le bâtiment est dégagé en entier, toit compris.
    const autour = montres.map((emplacement) => ({ cle: emplacement.id, ...this.centre(emplacement), rayon, douceur: brouillard.zone?.douceur ?? null }));
    const leLong = aretes.flatMap((arete) => pointsDuChemin(arete, chemins.pasDuDegagementPx).map((point, rang) => ({ cle: `${arete.cle}#${rang}`, ...point, rayon: chemins.degagementCases * casePx })));
    return [...autour, ...this.clairieresDesTours(montres), ...leLong];
  }

  // Les tours d'angle bâties sortent du brouillard avec le premier emplacement montré à leur portée (zone.tours :
  // porteeCases, rayonCases ; V2, mission G1) : l'enceinte se voit d'un coin à l'autre. Tant que les tours sont à 0
  // (une partie neuve), rien de plus ne se voit.
  clairieresDesTours(montres) {
    const { casePx, brouillard } = reglages();
    const tours = brouillard.zone?.tours;
    if (!tours || !(niveauDuBatiment('tours') > 0)) return [];
    const centres = montres.map((emplacement) => this.centre(emplacement));
    return placesDe('tours')
      .filter((tour) => centres.some((c) => Math.hypot(c.x - tour.x, c.y - tour.y) <= tours.porteeCases * casePx))
      .map((tour, rang) => ({ cle: `tour#${rang}`, x: tour.x, y: tour.y - tours.hausseCases * casePx, rayon: tours.rayonCases * casePx, douceur: brouillard.zone?.douceur ?? null }));
  }

  // La zone claire ovale (corrigée le 23 novembre 2026) : le plus petit ovale, aux proportions de la ville montrée, dont
  // la partie nette (sans brouillard, jusqu'à 1 - zone.douceur du rayon) contient l'emprise entière de chaque emplacement
  // montré (zone.emprise, en cases autour du centre : un bâtiment peint dépasse sa case vers le haut), plus margeCases.
  // Jamais plus petit que le rayon de révélation. Aucun bâtiment montré ne reste à moitié sous le brouillard.
  zoneClaire(montres, rayonMin) {
    const { casePx, brouillard } = reglages();
    const { margeCases, emprise, douceur } = brouillard.zone;
    const coins = montres.flatMap((emplacement) => {
      const c = this.centre(emplacement);
      const [gauche, droite, haut, bas] = [c.x - emprise.cote * casePx, c.x + emprise.cote * casePx, c.y - emprise.haut * casePx, c.y + emprise.bas * casePx];
      return [{ x: gauche, y: haut }, { x: droite, y: haut }, { x: gauche, y: bas }, { x: droite, y: bas }];
    });
    const xs = coins.map((c) => c.x);
    const ys = coins.map((c) => c.y);
    const [gauche, droite, haut, bas] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const centre = { x: (gauche + droite) / 2, y: (haut + bas) / 2 };
    const [a, b] = [(droite - gauche) / 2, (bas - haut) / 2];
    // Le coin le plus loin, en part de l'ovale de demi-axes a et b : l'ovale grandit d'autant, puis du bord doux.
    const loin = Math.max(...coins.map((c) => Math.hypot((c.x - centre.x) / a, (c.y - centre.y) / b)));
    const agrandir = loin / (1 - douceur);
    const marge = margeCases * casePx;
    return { cle: 'ville', ...centre, rayon: Math.max(rayonMin, a * agrandir + marge), rayonY: Math.max(rayonMin, b * agrandir + marge), douceur };
  }

  // Les taches : chaque emplacement pas encore révélé dont le centre tombe dans une clairière ou sur un chemin reste sous
  // le brouillard (retour T17 : l'entrepôt, entre la ferme et le magasin, ne sort qu'à sa révélation). Pendant le début
  // de l'histoire (phase 8, mission Jorys 5), aucune tache : la route reste dégagée, le reste est sous le brouillard.
  taches(montres) {
    const { casePx, brouillard } = reglages();
    // Un emplacement caché n'a pas d'image : rien à cacher, donc pas de tache qui reste en point de brume (zone.taches).
    if (brouillard.zone?.taches === false) return [];
    const ids = new Set(montres.map((emplacement) => emplacement.id));
    return emplacements()
      .filter((emplacement) => emplacement.id && !ids.has(emplacement.id))
      .map((emplacement) => ({ cle: emplacement.id, ...this.centre(emplacement), rayon: brouillard.rayonDesTachesCases * casePx }))
      .filter((tache) => this.brouillard.densiteEn(tache.x, tache.y, { finale: true, sansTaches: true }) < brouillard.opacite * brouillard.seuilDesTaches);
  }

  // Les gardes du brouillard : chaque quartier encore gardé qui a des emplacements révélés, et chaque bâtiment occupé
  // (phase 8, mission Jorys 3), avec leurs places, leurs ennemis, le texte de leur bouton et ce que « libérer » vise. Le
  // voile d'un emplacement qui vient de sortir du brouillard attend la fin de sa scène (voilesEnAttente).
  gardes(montres) {
    const { casePx, brouillard } = reglages();
    const rayon = rayonDeRevelation() * casePx;
    const visibles = montres.filter((emplacement) => !emplacement.objet && !this.voilesEnAttente.has(emplacement.id));
    const parZone = new Map();
    for (const emplacement of visibles.filter((e) => estGarde(e.id))) {
      const zone = zoneDuBatiment(emplacement.id);
      if (!parZone.has(zone)) parZone.set(zone, []);
      parZone.get(zone).push({ id: emplacement.id, ...this.centre(emplacement), rayon });
    }
    const liste = (cible) => ennemisDe(cible).flatMap(({ id, nombre }) => Array(nombre).fill(id));
    const quartiers = [...parZone].map(([zone, places]) => ({
      zone,
      cible: { zone },
      places,
      titre: { nom: texte(ZONE, 'brouillard.garde', { quartier: texte(ZONE, `quartier.${zone}`) }), action: texte(ZONE, 'brouillard.liberer') },
      ennemis: liste({ zone }),
    }));
    const occupes = visibles.filter((e) => batimentOccupe(e.id)).map((emplacement) => ({
      zone: `occupe:${emplacement.id}`,
      cible: { batiment: emplacement.id },
      places: [this.placeDuVoile(emplacement, brouillard.occupe, casePx)],
      titre: { nom: texte(ZONE, 'brouillard.occupe', { batiment: nomDuBatiment(emplacement.id) }), action: texte(ZONE, 'brouillard.liberer') },
      ennemis: liste({ batiment: emplacement.id }),
    }));
    return [...quartiers, ...occupes];
  }

  // Le voile d'un bâtiment occupé suit son image peinte (un ovale à sa taille, marge comprise), pas un rond autour de sa
  // case : le rond débordait vers le bas et assombrissait le toit du bâtiment libre d'en dessous, où marchaient aussi les
  // silhouettes (retour du 30 nov. 2026). Sans image posée, le rond d'avant.
  placeDuVoile(emplacement, occupe, casePx) {
    if (!this.images.has(emplacement.id) || estUnSvg(visuelActuel(emplacement.id).chemin)) return { id: emplacement.id, ...this.centre(emplacement), rayon: occupe.rayonCases * casePx };
    const cadre = this.cadreDeLImage(emplacement);
    return {
      id: emplacement.id, x: (cadre.gauche + cadre.droite) / 2, y: (cadre.haut + cadre.bas) / 2,
      rayon: ((cadre.droite - cadre.gauche) / 2) * occupe.margeDuVoile, rayonY: ((cadre.bas - cadre.haut) / 2) * occupe.margeDuVoile,
    };
  }

  // ----- La scène de révélation (phase 8, mission Jorys 3, retour T17) -----

  // Des emplacements viennent d'être révélés : ils attendent leur scène sous leur tache de brouillard (leurs images se
  // chargent déjà), groupés avec leurs voisins ; les scènes se jouent l'une après l'autre.
  annoncer(emplacements) {
    for (const emplacement of emplacements) {
      this.enAttente.add(emplacement.id);
      this.chargerLEmplacement(emplacement);
    }
    if (this.load.list.size && !this.load.isLoading()) this.load.start();
    this.scenes.push(...this.grouper(emplacements));
    this.mettreAJourLesLimites();
    if (!this.sceneEnCours) this.jouerLaSceneSuivante();
  }

  // Les groupes d'une scène : des bâtiments voisins (à voisinsCases au plus l'un de l'autre, de proche en proche) ; un
  // objet de la carte passe avec le bâtiment qu'il suit, sinon seul.
  grouper(emplacements) {
    const { voisinsCases } = reglages().revelation;
    const distance = (a, b) => Math.hypot(a.colonne - b.colonne, a.ligne - b.ligne);
    let groupes = [];
    for (const emplacement of emplacements.filter((e) => !e.objet)) {
      const proches = groupes.filter((groupe) => groupe.some((autre) => distance(emplacement, autre) <= voisinsCases));
      groupes = [...groupes.filter((groupe) => !proches.includes(groupe)), [...proches.flat(), emplacement]];
    }
    for (const objet of emplacements.filter((e) => e.objet)) {
      const groupe = groupes.find((g) => g.some((emplacement) => emplacement.id === batimentSuivi(objet.id)));
      if (groupe) groupe.push(objet);
      else groupes.push([objet]);
    }
    return groupes;
  }

  // Le milieu d'un groupe (ses bâtiments, ou ses objets s'il n'a qu'eux), en px du monde.
  milieuDuGroupe(groupe) {
    const batiments = groupe.filter((emplacement) => !emplacement.objet);
    const centres = (batiments.length ? batiments : groupe).map((emplacement) => this.centre(emplacement));
    const xs = centres.map((c) => c.x);
    const ys = centres.map((c) => c.y);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  }

  // Une action de la scène, plus tard ; rien si la vue est fermée ou si une autre partie a été chargée entre-temps.
  plusTard(dureeMs, action) {
    const numero = this.numeroDeScene;
    this.time.delayedCall(dureeMs, () => { if (!this.fermee && numero === this.numeroDeScene) action(); });
  }

  // La scène suivante : elle attend qu'aucune fenêtre ne couvre la ville, puis la caméra glisse vers le groupe.
  jouerLaSceneSuivante() {
    const r = reglages().revelation;
    if (!this.scenes.length) { this.finirLesScenes(); return; }
    this.sceneEnCours = true;
    if (panneauOuvert() || document.querySelector('.voile')) { this.plusTard(r.attenteMs, () => this.jouerLaSceneSuivante()); return; }
    const groupe = this.scenes.shift();
    this.retourDeLaScene ??= this.camera.etat();
    const point = this.milieuDuGroupe(groupe);
    this.camera.glisserVers(point.x, point.y, r.glissementMs);
    this.plusTard(r.glissementMs + r.pauseMs, () => this.devoiler(groupe));
  }

  // Le groupe sort du brouillard sous la caméra : le brouillard s'ouvre lentement, il apparaît, son nom s'affiche ; le
  // voile d'un bâtiment occupé vient à la fin de l'ouverture, puis la scène suivante.
  devoiler(groupe) {
    const r = reglages().revelation;
    for (const emplacement of groupe) {
      this.enAttente.delete(emplacement.id);
      this.voilesEnAttente.add(emplacement.id);
      this.devoilesDeLaScene.push(emplacement);
    }
    this.synchroniser({ effet: true, dureeMs: r.ouvertureMs, apparitionMs: r.apparitionMs });
    groupe.filter((emplacement) => estUnBatiment(emplacement)).forEach((emplacement) => this.afficherLeNom(emplacement));
    this.plusTard(r.ouvertureMs, () => {
      for (const emplacement of groupe) this.voilesEnAttente.delete(emplacement.id);
      this.mettreAJourLeTerrain({ effet: true });
    });
    this.plusTard(r.ouvertureMs + r.tenueMs, () => this.jouerLaSceneSuivante());
  }

  // Le nom du bâtiment, au-dessus de lui : il apparaît en montant un peu, reste, puis s'efface.
  afficherLeNom(emplacement) {
    const { nom } = reglages().revelation;
    const { x, y } = this.centre(emplacement);
    const etiquette = this.add.text(x, y - nom.hauteurCases * reglages().casePx, nomDuBatiment(emplacement.id), styleDuTexte('nom', nom.taillePx)).setOrigin(MILIEU, 1).setDepth(reglages().brouillard.profondeur + PROFONDEUR_DES_NOMS).setAlpha(0);
    this.tweens.add({ targets: etiquette, alpha: 1, y: etiquette.y - nom.monteePx, duration: nom.fonduMs, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: etiquette, alpha: 0, delay: nom.fonduMs + nom.tenueMs, duration: nom.fonduMs, onComplete: () => etiquette.destroy() });
  }

  // Plus de scène à jouer : la caméra revient où elle était, puis les boutons d'un bâtiment libéré s'ouvrent.
  // Elle ne revient pas si l'un des bâtiments dévoilés y serait caché (hors de l'écran ou sous les barres) : on doit
  // pouvoir le toucher.
  finirLesScenes() {
    const r = reglages().revelation;
    this.sceneEnCours = false;
    const devoiles = this.devoilesDeLaScene.filter((emplacement) => !emplacement.objet);
    this.devoilesDeLaScene = [];
    const retour = devoiles.every((emplacement) => this.voitDepuis(this.retourDeLaScene, this.centre(emplacement), reglages().casePx / 2)) ? this.retourDeLaScene : null;
    this.retourDeLaScene = null;
    if (retour) this.camera.voyager(retour, r.retourMs);
    this.plusTard(retour ? r.retourMs : 0, () => this.montrerLeBatimentLibere());
  }

  // Vrai si un point du monde serait à l'écran, hors des barres de l'interface, la caméra centrée sur centre (au zoom du
  // moment ; null : jamais).
  // ecart : la place qu'il faut encore autour du point (la moitié d'une case : le bâtiment entier, pas seulement son centre).
  voitDepuis(centre, point, ecart = 0) {
    if (!centre) return false;
    const camera = this.cameras.main;
    const echelle = camera.zoom / densite();
    const { haut, bas } = this.margesDeLInterface();
    const demiLargeur = camera.width / camera.zoom / 2;
    const demiHauteur = camera.height / camera.zoom / 2;
    return Math.abs(point.x - centre.x) <= demiLargeur - ecart && point.y - ecart >= centre.y - demiHauteur + haut / echelle
      && point.y + ecart <= centre.y + demiHauteur - bas / echelle;
  }

  // Une autre partie est chargée : les scènes prévues n'ont plus lieu.
  oublierLesScenes() {
    this.numeroDeScene += 1;
    this.scenes = [];
    this.enAttente.clear();
    this.voilesEnAttente.clear();
    this.sceneEnCours = false;
    this.retourDeLaScene = null;
    this.devoilesDeLaScene = [];
  }

  // Au retour d'un combat de libération gagné : la caméra va au bâtiment libéré et ses boutons s'ouvrent (la rénovation).
  montrerLeBatimentLibere() {
    const id = libereAMontrer;
    libereAMontrer = null;
    if (!id || !this.images.has(id)) return;
    const { x, y } = this.centre(this.emplacement(id));
    if (!this.camera.voit(x, y, this.margesDeLInterface())) this.camera.glisserVers(x, y, reglagesDeLaCamera().glissementMs);
    this.plusTard(reglages().revelation.actionsApresMs, () => emettre('batiment_touche', { id }));
  }

  // ----- La caméra -----

  // Ce que la caméra doit pouvoir montrer : les clairières, et pendant une attaque le chemin des ennemis.
  zoneAMontrer() {
    const { largeur, hauteur } = tailleDuMonde();
    const degage = this.brouillard.rectangleDegage() || { x: 0, y: 0, largeur, hauteur };
    // Ce qui attend sa scène de révélation : la caméra doit pouvoir y aller.
    const rayon = rayonDeRevelation() * reglages().casePx;
    const zone = [...this.enAttente].map((id) => this.emplacement(id)).filter(Boolean).map((emplacement) => this.centre(emplacement))
      .reduce((somme, c) => reunir(somme, { x: c.x - rayon, y: c.y - rayon, largeur: 2 * rayon, hauteur: 2 * rayon }), degage);
    const attaque = this.attaque.zoneDeLAttaque();
    return attaque ? reunir(zone, attaque) : zone;
  }

  // Les limites de la caméra : la zone à montrer, une marge de brouillard autour, et de quoi la sortir de sous les barres de
  // l'interface. Sur les côtés (et en hauteur), assez pour que tout l'écran du moment y tienne en reculant un peu depuis le
  // zoom de départ (recul) : un écran plus large montre plus de brouillard autour, pas une ville agrandie. Le dehors ouvert,
  // elles prennent la forme de l'écran : en reculant au plus loin, on voit tout ce qui est révélé (la vue d'ensemble).
  limitesDeLaCamera() {
    const camera = reglagesDeLaCamera();
    const zone = this.zoneAMontrer();
    const autour = camera.margeAutourPx;
    const zoomLePlusLoin = this.zoomLePlusLoin(zone);
    const cote = Math.max(autour, (ecran().largeur / zoomLePlusLoin - zone.largeur) / 2);
    const hauteur = zone.hauteur + 2 * autour + camera.margeHautPx + camera.margeBasPx;
    const enPlus = Math.max(0, (ecran().hauteur / zoomLePlusLoin - hauteur) / 2);
    const limites = { x: zone.x - cote, y: zone.y - autour - camera.margeHautPx - enPlus, largeur: zone.largeur + 2 * cote, hauteur: hauteur + 2 * enPlus };
    return tenirDans(limites, this.brouillard.etendue);
  }

  // Le zoom où l'écran du moment doit tenir dans les limites : le zoom de départ fois recul ; pendant une attaque, assez
  // loin pour que toute la zone à montrer (le village, la porte et le chemin des ennemis) tienne entre les barres de
  // l'interface (la vue d'ensemble de nuit ne coupe plus le haut du manoir).
  zoomLePlusLoin(zone) {
    const camera = reglagesDeLaCamera();
    const voulu = camera.zoomDepart * camera.recul;
    if (!this.attaque.zoneDeLAttaque()) return voulu;
    const { haut, bas } = this.margesDeLInterface();
    return Math.min(voulu, (ecran().hauteur - haut - bas) / zone.hauteur);
  }

  // Les limites suivent la zone à montrer : elles grandissent tout de suite, rétrécissent en douceur.
  mettreAJourLesLimites() {
    if (this.camera) this.camera.changerDeLimites(this.limitesDeLaCamera(), reglagesDeLaCamera().rangementMs);
  }

  // Au départ, la caméra montre au milieu de la place que laissent les barres de l'interface les images de ce qui est
  // révélé (le manoir, la ferme et le magasin d'une partie neuve) ; ensuite, elle reprend sa place.
  centreDuDepart() {
    const cadres = [...this.images.values()].map((image) => image.getBounds());
    if (!cadres.length) return { x: tailleDuMonde().largeur / 2, y: tailleDuMonde().hauteur / 2 };
    const gauche = Math.min(...cadres.map((c) => c.left));
    const droite = Math.max(...cadres.map((c) => c.right));
    const haut = Math.min(...cadres.map((c) => c.top));
    const bas = Math.max(...cadres.map((c) => c.bottom));
    const marges = this.margesDeLInterface();
    return { x: (gauche + droite) / 2, y: (haut + bas) / 2 + (marges.bas - marges.haut) / 2 / reglagesDeLaCamera().zoomDepart };
  }

  brancherLaCamera() {
    this.camera = brancherCamera(this, reglagesDeLaCamera(), this.limitesDeLaCamera(), (x, y, point) => this.taper(x, y, point));
    const depart = cameraGardee || this.centreDuDepart();
    if (cameraGardee) this.camera.zoomer(cameraGardee.zoom);
    this.camera.centrerSur(depart.x, depart.y);
  }

  // L'écran a changé de taille : la caméra prend ses nouvelles limites et garde son centre.
  redimensionner() {
    this.camera.redimensionner(this.limitesDeLaCamera());
  }

  // La place de l'écran que les barres de l'interface laissent libre, en px de la maquette depuis les bords.
  margesDeLInterface() {
    const { hautPx, basPx } = cadre();
    return { haut: hautPx, bas: basPx };
  }

  // Une attaque est lancée : les limites montrent la porte et le chemin des ennemis ; la caméra y glisse si l'entrée des
  // groupes n'est pas à l'écran.
  suivreLAttaque() {
    this.mettreAJourLesLimites();
    const entree = this.attaque.entreeDeLAttaque();
    if (!this.camera.voit(entree.x, entree.y, this.margesDeLInterface())) this.camera.glisserVers(entree.x, entree.y, reglagesDeLaCamera().glissementMs);
  }

  // La caméra a bougé depuis l'image précédente (glissée, pincée, guidée, recadrée) : on le dit (camera_bougee).
  signalerLaCamera() {
    const { scrollX, scrollY, zoom } = this.cameras.main;
    const avant = this.vueSignalee;
    if (avant && avant.x === scrollX && avant.y === scrollY && avant.zoom === zoom) return;
    this.vueSignalee = { x: scrollX, y: scrollY, zoom };
    if (avant) emettre('camera_bougee');
  }

  // ----- Où sont les choses à l'écran (guidage, boutons d'un bâtiment) -----

  // Un point du monde, vu à l'écran, en px de la maquette.
  pointALEcran(point) {
    const camera = this.cameras.main;
    const echelle = camera.zoom / densite();
    const gauche = camera.scrollX + camera.width / 2 - camera.width / camera.zoom / 2;
    const haut = camera.scrollY + camera.height / 2 - camera.height / camera.zoom / 2;
    return { x: (point.x - gauche) * echelle, y: (point.y - haut) * echelle };
  }

  // Où se trouve un emplacement révélé à l'écran (le milieu de sa case), en px de la maquette ; null sinon.
  positionALEcran(idEmplacement) {
    const emplacement = this.emplacement(idEmplacement);
    return emplacement && estMontre(emplacement) && !this.enAttente.has(idEmplacement) ? this.pointALEcran(this.centre(emplacement)) : null;
  }

  // Le bas de l'image d'un bâtiment ou d'un objet de la carte, ou d'une défense (l'image la plus proche du dernier tap, sur
  // le terrain dégagé), à l'écran ; null s'il n'est pas dessiné.
  positionDuPied(id) {
    const vers = this.dernierTap || this.camera.centre();
    const image = this.images.get(id) || this.defenses.imageLaPlusProche(id, vers, (defense) => this.brouillard.estDegage(defense.x, defense.y));
    return image ? this.pointALEcran({ x: image.x, y: image.y + image.displayHeight * (1 - image.originY) }) : null;
  }

  // Le milieu d'un quartier, en px du monde ; null s'il n'existe pas.
  centreDuQuartier(idQuartier) {
    const zone = this.rectangleDuQuartier(idQuartier);
    return zone ? { x: zone.x + zone.largeur / 2, y: zone.y + zone.hauteur / 2 } : null;
  }

  // Ce qu'on montre d'un quartier : son bouton « Libérer » s'il est gardé, sinon son milieu.
  pointDuQuartier(idQuartier) {
    return this.brouillard.pointDeLaGarde(idQuartier) || this.centreDuQuartier(idQuartier);
  }

  // Où se trouve un quartier à l'écran (guidage : le bouton « Libérer » d'un quartier gardé), ou null.
  positionDuQuartier(idQuartier) {
    const point = this.pointDuQuartier(idQuartier);
    return point ? this.pointALEcran(point) : null;
  }

  // Où se trouve à l'écran un groupe d'ennemis en marche (guidage : le groupe à intercepter). Sans id : le premier
  // groupe encore en marche. null s'il n'y en a pas.
  positionDuGroupe(idGroupe = null) {
    const place = this.attaque.placeDuGroupe(idGroupe);
    return place ? this.pointALEcran(place) : null;
  }

  // Où se trouve à l'écran la bulle « prêt » d'un emplacement (guidage : la récolte à ramasser) ; null sans bulle.
  positionDeLaBulle(idEmplacement) {
    const bulle = this.bulles.get(idEmplacement);
    return bulle ? this.pointALEcran({ x: bulle.x, y: bulle.y }) : null;
  }

  // Fait glisser la caméra vers un emplacement de la carte ou vers un quartier (son bouton « Libérer » s'il est gardé), en
  // duree millisecondes (0 : tout de suite). Un emplacement qui vient d'être révélé a d'abord sa scène. Renvoie faux si
  // l'id n'est ni l'un ni l'autre.
  centrerSur(id, duree = 0) {
    const emplacement = this.emplacement(id);
    if (emplacement && estMontre(emplacement) && !this.images.has(id)) this.revelerLesNouveaux();
    const point = emplacement ? this.centre(emplacement) : this.pointDuQuartier(id);
    if (!point) return false;
    const vise = emplacement && this.images.has(id) ? cadrerLeBatiment(this.cadreDeLImage(emplacement), this.camera.zoom()) : null;
    if (vise) this.camera.voyager(vise, duree); else this.camera.glisserVers(point.x, point.y, duree);
    return true;
  }

  // ----- La carte dans la ville (phase 7, mission Romain 3) -----

  // Vrai quand la caméra a reculé jusqu'à voir tout ce qui est révélé (à peu près son zoom minimum).
  enVueDEnsemble() {
    return this.camera.zoom() <= this.camera.zoomMin() * (1 + reglages().dehors.vueDEnsemble.tolerance);
  }

  // Vrai quand le milieu de la vue est hors de la ville (on regarde le dehors).
  regardeDehors() {
    const { x, y } = this.camera.centre();
    const { largeur, hauteur } = tailleDuMonde();
    return x < 0 || y < 0 || x > largeur || y > hauteur;
  }

  // Avant d'aller voir dehors, on retient la vue de la ville : sur elle, d'aussi près qu'on peut la voir sans le dehors
  // (zoom de départ fois recul), et pas celle d'un lieu ni d'une vue d'ensemble.
  retenirLaVueDeLaVille() {
    const { zoomDepart, recul } = reglagesDeLaCamera();
    if (this.camera.zoom() >= zoomDepart * recul * (1 - reglages().dehors.vueDEnsemble.tolerance) && !this.regardeDehors()) vueDeLaVille = this.camera.etat();
  }

  // Le bouton Carte : la caméra recule jusqu'à voir le royaume et tout ce qui est sorti du brouillard au dehors, centrée
  // sur ce qui est dégagé au milieu de la place que laissent les barres de l'interface (le toit du manoir ne passe plus
  // sous les compteurs).
  montrerLaVueDEnsemble() {
    this.retenirLaVueDeLaVille();
    const zone = this.zoneAMontrer();
    const zoom = this.camera.zoomMin();
    const marges = this.margesDeLInterface();
    const centre = { x: zone.x + zone.largeur / 2, y: zone.y + zone.hauteur / 2 + (marges.bas - marges.haut) / 2 / zoom };
    this.camera.voyager({ ...centre, zoom }, reglages().dehors.vueDEnsemble.dureeMs);
  }

  // Revient sur la ville (second appui sur Carte, bouton Ville) : la vue d'avant, sinon celle du départ. Avec siDehors,
  // seulement si l'on regarde la vue d'ensemble ou le dehors.
  revenirSurLaVille({ siDehors = false } = {}) {
    if (siDehors && !this.enVueDEnsemble() && !this.regardeDehors()) return;
    const retour = vueDeLaVille || { ...this.centreDuDepart(), zoom: reglagesDeLaCamera().zoomDepart };
    vueDeLaVille = null;
    this.camera.voyager(retour, reglages().dehors.vueDEnsemble.retourMs);
  }

  // Le bouton Carte : un appui recule jusqu'aux environs, le suivant revient sur la ville.
  basculerLaCarte() {
    if (this.enVueDEnsemble()) this.revenirSurLaVille();
    else this.montrerLaVueDEnsemble();
  }

  // La caméra va voir un lieu du dehors (son id), au zoom des lieux : depuis la ville, elle recule en y allant (poteau de
  // la carte, blason des villes) ; duree 0 : tout de suite. Renvoie faux si le lieu est sous le brouillard.
  voirLeLieu(idLieu, duree = reglages().dehors.glissementMs) {
    const point = this.dehors.centreDuLieu(idLieu);
    if (!point) return false;
    this.retenirLaVueDeLaVille();
    this.camera.voyager({ ...point, zoom: reglages().dehors.zoomDuLieu }, duree);
    return true;
  }

  // Au retour d'un combat, d'un donjon ou d'une ville gardée : la caméra sur son lieu, tout de suite.
  allerAuLieuDemande() {
    const idLieu = lieuDemande();
    if (idLieu) this.voirLeLieu(idLieu, 0);
  }

  // Où se trouve à l'écran un lieu du dehors sorti du brouillard (son id), en px de la maquette ; null sinon.
  positionDuLieu(idLieu) {
    const point = this.dehors.centreDuLieu(idLieu);
    return point ? this.pointALEcran(point) : null;
  }

  // ----- La nuit -----

  // Le filtre dépasse largement la carte et son dehors : il couvre aussi le fond visible au zoom minimum, sur l'écran le plus
  // large.
  poserLeFiltreDeNuit() {
    const { x, y, largeur, hauteur } = mondeEntier();
    const debord = (2 * Math.max(ecran().largeurMax, ecran().largeur, ecran().hauteur)) / reglagesDeLaCamera().zoomMin;
    this.filtre = this.add.rectangle(x + largeur / 2, y + hauteur / 2, largeur + debord, hauteur + debord, PALETTE.nuit);
    this.filtre.setAlpha(0).setDepth(PROFONDEUR_DU_FILTRE);
  }

  reglerLaNuit(nuit) {
    const { opacite, fonduMs } = reglages().nuit;
    this.nuitAffichee = nuit;
    this.tweens.killTweensOf(this.filtre);
    this.tweens.add({ targets: this.filtre, alpha: nuit ? opacite : 0, duration: fonduMs });
    this.ambiance.reglerLaNuit(nuit);
    this.torches.reglerLaNuit(nuit);
  }

  // ----- Les taps -----

  // Demi-largeur de la zone qu'on touche pour un emplacement : sa case pour un bâtiment, sa taille pour un objet.
  demiZone(emplacement) {
    return (emplacement.objet ? emplacement.taillePx : reglages().casePx) / 2;
  }

  // L'emplacement dessiné touché. D'abord un objet de la carte dans sa zone ; puis l'image peinte qu'on voit sous le
  // doigt, celle de devant si deux se recouvrent (le toit d'un bâtiment dépasse sur la case de celui du dessus : avant,
  // toucher ce toit ouvrait le voisin du dessus, retour de Paulin du 29 nov. 2026) ; sinon la case elle-même.
  emplacementTouche(x, y) {
    const dessines = emplacements().filter((emplacement) => this.images.has(emplacement.id));
    const dansSaCase = dessines.filter((emplacement) => {
      const centre = this.centre(emplacement);
      const demi = this.demiZone(emplacement);
      return Math.abs(x - centre.x) <= demi && Math.abs(y - centre.y) <= demi;
    });
    const objet = dansSaCase.find((emplacement) => emplacement.objet);
    if (objet) return objet;
    const peints = dessines.filter((emplacement) => !emplacement.objet && !estUnSvg(visuelActuel(emplacement.id).chemin) && contient(this.cadreDeLImage(emplacement), x, y));
    if (peints.length) return peints.sort((a, b) => this.cadreDeLImage(b).bas - this.cadreDeLImage(a).bas)[0];
    return dansSaCase[0] || null;
  }

  bulleTouchee(x, y) {
    const { rayonDeTapPx } = reglages().bulles;
    for (const [idEmplacement, bulle] of this.bulles) {
      if (Phaser.Math.Distance.Between(x, y, bulle.x, bulle.y) <= rayonDeTapPx) return idEmplacement;
    }
    return null;
  }

  // Le cadre opaque de l'image posée d'un emplacement montré, en px du monde.
  cadreDeLImage(emplacement) {
    return cadreDansLeMonde(this, this.poseDeLEmplacement(emplacement));
  }

  // Vrai si le point est sur l'image d'un autre emplacement dessiné que idEmplacement : ce qu'on y voit passe avant la
  // bulle de idEmplacement (une bulle ne prend jamais le tap d'un autre bâtiment).
  surUneAutreImage(idEmplacement, x, y) {
    return [...this.images.keys()].some((id) => id !== idEmplacement && contient(this.cadreDeLImage(this.emplacement(id)), x, y));
  }

  // Un tap : d'abord un groupe d'ennemis en marche pendant une attaque de nuit (fenêtre « Intercepter »), puis la bulle
  // (un tap = une action), une garde (quartier gardé ou bâtiment occupé : son bouton ou ses emplacements, pas un bâtiment
  // libre que son voile déborde : fenêtre « libérer »), sur le terrain
  // dégagé la défense de la bordure, puis l'arbre ou le rocher à déblayer ; puis un lieu du dehors (sa fenêtre, comme un objet
  // de la carte), l'objet de la carte, un bâtiment occupé (fenêtre « libérer »), le bâtiment (batiment_touche : l'interface
  // montre ce qu'on peut y faire). Un tap ailleurs (le brouillard, l'herbe) émet carte_touchee avec le point touché de
  // l'écran.
  taper(x, y, point) {
    this.dernierTap = { x, y };
    if (this.amenagement.taper(x, y)) return undefined;
    if (this.vie.toucher(x, y)) return undefined;
    const groupe = this.attaque.groupeTouche(x, y);
    if (groupe) { emettre('groupe_touche', { id: groupe }); return ouvrirLInterception(groupe); }
    const idBulle = this.bulleTouchee(x, y);
    if (idBulle && !this.surUneAutreImage(idBulle, x, y)) return bulleDe(idBulle)?.auTap();
    // Pendant l'histoire du début (la route), une garde de quartier ne s'ouvre pas : un tap à travers la scène lançait un
    // vrai combat de zone en plein tutoriel, et la démo restait ensuite sans « Continuer » (V2 FIN). Le manoir occupé, que
    // l'histoire fait libérer, reste ouvert.
    const garde = !planDeLHistoire() && this.brouillard.gardeTouchee(x, y);
    if (garde && this.tapPourLaGarde(garde, x, y)) return ouvrirLaLiberation(this.brouillard.gardes.get(garde).cible);
    // Un objet à déblayer n'est dessiné que sur le terrain dégagé : on le touche sur tout son dessin, même là où la
    // brume en couvre le haut. Il passe avant la défense de la bordure : un arbre ou un rocher collé aux remparts
    // ouvrait les remparts au lieu de se déblayer (retour du 30 nov. 2026).
    const objet = this.deblayage.objetTouche(x, y);
    if (objet) return this.deblayage.toucherLObjet(objet);
    if (this.brouillard.estDegage(x, y)) {
      const defense = this.defenses.touchee(x, y);
      if (defense) return emettre('batiment_touche', { id: defense });
    }
    const lieu = this.dehors.lieuTouche(x, y);
    if (lieu) return this.dehors.toucher(lieu);
    const touche = this.emplacementTouche(x, y);
    if (touche?.objet) return tapDeLObjet(touche.id)?.();
    if (touche && batimentOccupe(touche.id)) return ouvrirLaLiberation({ batiment: touche.id });
    if (touche) return emettre('batiment_touche', { id: touche.id });
    emettre('carte_touchee', { x: point.x, y: point.y });
  }

  // Vrai si un tap dans le voile d'une garde est pour elle : sur son bouton « Libérer », ou ailleurs que sur un bâtiment
  // libre que le voile déborde (l'entrepôt et la ferme, voisins du quartier militaire, ouvrent leur fiche).
  tapPourLaGarde(cle, x, y) {
    const { bouton, places } = this.brouillard.gardes.get(cle);
    if (Math.abs(x - bouton.x) <= bouton.largeur / 2 && Math.abs(y - bouton.y) <= bouton.hauteur / 2) return true;
    const touche = this.emplacementTouche(x, y);
    return !touche || Boolean(touche.objet) || places.some((place) => place.id === touche.id);
  }

  // ----- Les bulles -----

  // Dessine, change ou retire la bulle d'un emplacement dessiné selon le registre des bulles.
  // Phase 8 (mission Romain 5, P18) : plus grosse, cernée, elle fait un petit saut de temps en temps et montre combien
  // attend (nombre du registre). Si seul le nombre change, il change sans redessiner la bulle.
  afficherLaBulle(idEmplacement) {
    const avant = this.bulles.get(idEmplacement);
    const voulue = bulleDe(idEmplacement);
    if (avant && voulue && avant.getData('ressource') === voulue.idRessource) { this.ecrireLeNombre(avant, voulue.nombre); return; }
    if (avant) { this.tweens.killTweensOf(avant); avant.getData('saut')?.remove(); avant.destroy(); }
    this.bulles.delete(idEmplacement);
    const emplacement = this.emplacement(idEmplacement);
    if (!voulue || !emplacement || !this.images.has(idEmplacement)) return;
    const { taillePx, iconePx, balancementPx, balancementMs, contour, saut, nombre } = reglages().bulles;
    const place = this.placeDeLaBulle(emplacement);
    const cerne = this.add.graphics();
    if (contour) cerne.lineStyle(contour.epaisseurPx, Phaser.Display.Color.HexStringToColor(contour.couleur).color, 1).strokeCircle(0, -taillePx / 16, taillePx / 2 - contour.retraitPx);
    const pastille = this.add.text(taillePx * 0.36, taillePx * 0.2, '', {
      ...styleDuTexte('chiffre', nombre.taillePx, { fond: 'clair' }), backgroundColor: nombre.fond, padding: { x: 4, y: 0 },
    }).setOrigin(0.5);
    const bulle = this.add.container(place.x, place.y, [
      this.add.image(0, 0, CLE_BULLE).setDisplaySize(taillePx, taillePx),
      cerne,
      this.add.image(0, -taillePx / 16, cleDeRessource(voulue.idRessource)).setDisplaySize(iconePx, iconePx),
      pastille,
    ]);
    bulle.setDepth(PROFONDEUR_DES_BULLES).setData('place', place).setData('ressource', voulue.idRessource).setData('pastille', pastille);
    this.ecrireLeNombre(bulle, voulue.nombre);
    this.tweens.add({ targets: bulle, y: bulle.y - balancementPx, duration: balancementMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (saut) {
      const evenement = this.time.addEvent({
        delay: saut.toutesLesMs, loop: true,
        callback: () => this.tweens.add({ targets: bulle.list, y: `-=${saut.hauteurPx}`, duration: saut.dureeMs, yoyo: true, ease: 'Quad.easeOut' }),
      });
      bulle.setData('saut', evenement);
    }
    this.bulles.set(idEmplacement, bulle);
  }

  ecrireLeNombre(bulle, nombre) {
    const pastille = bulle.getData('pastille');
    const texteVoulu = Number.isFinite(nombre) && nombre > 0 ? String(Math.floor(nombre)) : '';
    if (pastille.text !== texteVoulu) pastille.setText(texteVoulu);
    pastille.setVisible(texteVoulu !== '');
  }

  // Les bulles posées reprennent leur place si elle a changé (une image nouvelle peut la prendre, ou la libérer).
  replacerLesBulles() {
    const cadres = this.cadresDesImages();
    for (const [id, bulle] of [...this.bulles]) {
      const avant = bulle.getData('place');
      const place = this.placeDeLaBulle(this.emplacement(id), cadres);
      if (avant.x !== place.x || avant.y !== place.y) this.afficherLaBulle(id);
    }
  }

  // Les cadres opaques des images posées, par id : calculés une fois pour toutes les bulles d'un même calcul.
  cadresDesImages() {
    return new Map([...this.images.keys()].map((id) => [id, this.cadreDeLImage(this.emplacement(id))]));
  }

  // Où poser la bulle d'un emplacement : au-dessus de son image (hauteurDeLaBulle) ; si elle y tomberait sur l'image
  // d'un autre emplacement dessiné, elle descend juste sous elle, sur son propre toit, sans passer sous le centre de sa case.
  // cadres : ceux des images posées (cadresDesImages).
  placeDeLaBulle(emplacement, cadres = this.cadresDesImages()) {
    const { taillePx, balancementPx } = reglages().bulles;
    const centre = this.centre(emplacement);
    const voulue = { x: centre.x, y: this.hauteurDeLaBulle(emplacement, centre) };
    const croisees = [...cadres].filter(([id]) => id !== emplacement.id).map(([, cadre]) => cadre)
      .filter((cadre) => seCroisent(cadre, this.cadreDUneBulle(voulue)));
    if (!croisees.length) return voulue;
    const dessous = Math.max(...croisees.map((cadre) => cadre.bas)) + taillePx / 2 + balancementPx;
    return { x: centre.x, y: Math.min(centre.y, Math.max(voulue.y, dessous)) };
  }

  // La hauteur de la bulle au-dessus du toit d'une image peinte (le haut de son cadre opaque), sans monter plus de
  // hauteurMaxPx au-dessus du centre de sa case ; au-dessus de sa case pour un SVG ou un objet de la carte.
  hauteurDeLaBulle(emplacement, centre) {
    const { taillePx, ecartAuToitPx, hauteurMaxPx } = reglages().bulles;
    if (emplacement.objet || estUnSvg(visuelActuel(emplacement.id).chemin)) {
      const hauteur = (emplacement.objet ? emplacement.taillePx : reglages().tailleBatimentPx) / 2;
      return centre.y - hauteur - taillePx / 4;
    }
    return Math.max(this.cadreDeLImage(emplacement).haut - ecartAuToitPx - taillePx / 2, centre.y - hauteurMaxPx);
  }

  // La place que prend une bulle posée en place, balancement compris.
  cadreDUneBulle({ x, y }) {
    const { taillePx, balancementPx } = reglages().bulles;
    return { gauche: x - taillePx / 2, haut: y - taillePx / 2 - balancementPx, droite: x + taillePx / 2, bas: y + taillePx / 2 };
  }

  // La place que prend la bulle d'un emplacement (les arbres la laissent libre).
  cadreDeLaBulle(emplacement, cadres = this.cadresDesImages()) {
    return this.cadreDUneBulle(this.placeDeLaBulle(emplacement, cadres));
  }

  suivreLesBulles() {
    const arreter = suivreLesBulles((idEmplacement) => this.afficherLaBulle(idEmplacement));
    this.events.once('shutdown', arreter);
  }

  // ----- Ce que la vue suit tant qu'elle est ouverte -----

  // Les améliorations, la révélation, les quartiers et les bâtiments libérés, une partie chargée, les attaques.
  // Mon personnage se tient au pied du bâtiment touché (en cases), pour les autres joueurs d'une partie commune.
  envoyerMaPosition(id) {
    const emplacement = this.emplacement(id);
    if (!emplacement) return;
    dernierTouche = id;
    const { x, y } = this.centre(emplacement);
    this.autres.envoyer({ x: x / reglages().casePx, y: y / reglages().casePx + lireDonnees('socle/rendu').autresJoueurs.piedCases }, 0, true);
  }

  // Le niveau des bâtiments posés et des défenses (les images de la carte comptent aussi des décors, sans fiche).
  niveauxDesBatiments() {
    return new Map([...this.images.keys(), ...this.defenses.images.keys()].filter((id) => ficheDuBatiment(id)).map((id) => [id, niveauDuBatiment(id)]));
  }

  // L'état du meneur vient d'arriver (partie commune) : ce qui est révélé apparaît ; un bâtiment ou une défense qui a
  // monté de niveau reprend son image et rebondit, comme chez le meneur (batiment_ameliore) ; si une image ou le révélé a
  // changé, la ville se redessine. La caméra ne bouge pas ; ce qui n'a pas changé n'est pas redessiné (rien ne clignote).
  apresLaSynchro() {
    this.revelerLesNouveaux();
    const niveaux = this.niveauxDesBatiments();
    const montes = [...niveaux].filter(([id, n]) => this.niveauxVus?.has(id) && n > this.niveauxVus.get(id)).map(([id]) => id);
    this.niveauxVus = niveaux;
    const { amplitude, dureeMs } = reglages().rebond;
    for (const id of montes) {
      if (this.images.has(id)) this.rebondir(id);
      if (this.defenses.afficher(id) && niveaux.get(id) > 0) this.defenses.rebondir(id, amplitude, dureeMs);
    }
    const batiments = [...this.images.keys()].filter((id) => ficheDuBatiment(id));
    const signature = JSON.stringify(batiments.map((id) => [id, visuelActuel(id)?.chemin]));
    if (signature === this.signatureSynchro && !montes.length) return;
    this.signatureSynchro = signature;
    this.afficherTousLesBatiments();
    this.mettreAJourLeTerrain();
  }

  suivreLaPartie() {
    const arrets = [
      apresSynchro(() => this.apresLaSynchro()),
      ecouter('batiment_touche', ({ id }) => this.envoyerMaPosition(id)),
      ecouter('batiment_ameliore', ({ id }) => {
        this.vieDesBatiments.monterDeNiveau(id);
        if (this.defenses.afficher(id)) this.defenses.rebondir(id, reglages().rebond.amplitude, reglages().rebond.dureeMs);
        this.mettreAJourLeTerrain();
      }),
      ecouter('emplacement_revele', () => this.revelerLesNouveaux()),
      ecouter('zone_liberee', () => this.mettreAJourLeTerrain()),
      ecouter('batiment_libere', () => this.mettreAJourLeTerrain()),
      ecouter('partie_chargee', () => { this.oublierLesScenes(); this.afficherTousLesBatiments(); this.synchroniser(); }),
      ecouter('attaque_annoncee', () => this.mettreAJourLesLimites()),
      ecouter('attaque_lancee', () => this.suivreLAttaque()),
      // Les limites reviennent à la zone révélée (tout de suite, ou quand les groupes passés sont repartis par la porte).
      ecouter('attaque_terminee', () => this.mettreAJourLesLimites()),
      // Au dehors : une étape franchie, une ville prise ou assiégée (un lieu sort du brouillard, un autre change d'état).
      ...EVENEMENTS_DU_DEHORS.map((nom) => ecouter(nom, () => this.mettreAJourLeTerrain({ effet: true }))),
    ];
    this.events.once('shutdown', () => arrets.forEach((arreter) => arreter()));
  }

  update(temps, delta) {
    if (estNuit() !== this.nuitAffichee) this.reglerLaNuit(estNuit());
    this.attaque.mettreAJour(delta);
    this.histoire.mettreAJour(delta);
    this.brouillard.mettreAJour(delta);
    this.dehors.mettreAJour(temps, this.camera.zoom());
    this.vie.mettreAJour(temps, delta);
    this.ambiance.mettreAJour(delta);
    this.vieDesBatiments.mettreAJour(temps, delta);
    this.torches.mettreAJour(temps, delta);
    if (temps - (this.dernierCompte || 0) > reglages().deblayage.rafraichissementMs) {
      this.dernierCompte = temps;
      this.deblayage.mettreAJour();
      this.echafaudages.mettreAJour([...this.images.keys()]);
      this.toutRamasser.mettreAJour();
    }
    this.autres.mettreAJour();
    this.etiquettes.mettreAJour();
    this.signalerLaCamera();
  }
}
