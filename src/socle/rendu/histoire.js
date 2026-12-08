// Le début de l'histoire sur la vue ville (phase 8, mission Jorys 5, zone de Romain prêtée par la mission).
// Une grande route droite monte jusqu'au manoir ; le brouillard couvre tout le reste et recule le long de la route au fil
// de l'histoire. Le personnage du joueur y marche (le dessin des interceptions), Aubin l'attend au bord de la route puis
// le suit, et deux bandes d'ennemis la barrent. La caméra suit le personnage pendant qu'il marche.
// Le tutoriel (socle/progression) donne le plan de chaque étape : jouerLePlanDeLHistoire({ joueur, aubin, bandes, degage,
// marcher, imageDAubin }, auBout) ; joueur : l'arrêt où il se tient ; marcher : l'arrêt où il va (auBout à l'arrivée) ;
// aubin : 'bord' (au bord de la route, à l'arrêt aubin) ou 'suit' ; bandes : les bandes encore sur la route ; degage : la part
// de la route sortie du brouillard (0 à 1). finirLePlanDeLHistoire() retire tout (la route aussi). Pendant la scène, les
// flammes des remparts et les taches du brouillard sont cachées.
// Le plan vit en mémoire : la vue ville le redessine à chaque ouverture (retour d'un combat).
// Sécurité : si la marche n'est pas arrivée au bout de securiteMs (ms réelles ; la ville fermée, une image qui ne se
// charge pas…), elle arrive d'elle-même : le joueur n'est jamais laissé sans rien à toucher.
// Tout le monde bouge en douceur (mission Jorys 8, mouvement.js) : le personnage regarde où il va (de dos en montant la
// route, s'il a cette image) et marche, Aubin aussi quand il le suit ; les bandes qui attendent respirent et piétinent.
// V3 (mission JB7, zone prêtée) : Aubin est sur la route en pied (heros : l'id de sa fiche, son image de combattant du
// registre), plus sous la forme de son portrait (imageDAubin reste l'image de secours) ; une seule bande barre la route.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.histoire. Aucune image nouvelle.

import { lireDonnees } from '../noyau/noyau.js';
import { ennemisDeLaBande, imageDuCombattant, imagesDuPersonnage } from '../../guerre/guerre.js';
import { directionsDuPersonnage } from './personnage.js';
import { chargerUneImage, densite } from './jeu.js';
import { bouger, directionsChargees, imagesDesDirections, nouvelleAllure, orienter, reglagesDuMouvement } from './mouvement.js';

const CLE_DU_PERSONNAGE = 'personnage-de-nuit';
const CLE_D_AUBIN = 'histoire-aubin';

let plan = null; // le plan de l'étape en cours, ou null
let auBout = null; // appelé quand la marche du plan arrive
let vue = null; // l'histoire dessinée sur la vue ville ouverte
let securite = null; // la minuterie de sécurité de la marche

export function jouerLePlanDeLHistoire(nouveau, quandArrive = null) {
  const degageAvant = plan?.degage;
  plan = nouveau;
  auBout = quandArrive;
  clearTimeout(securite);
  if (quandArrive) securite = setTimeout(() => arriverQuandMeme(quandArrive), lireDonnees('socle/rendu').ville.histoire.securiteMs);
  vue?.appliquer({ terrain: degageAvant !== nouveau.degage });
}

// La marche n'est pas arrivée à temps : le personnage est posé à son arrêt, et l'étape continue.
function arriverQuandMeme(quandArrive) {
  if (auBout !== quandArrive) return;
  if (vue?.marche) vue.arriver();
  if (auBout !== quandArrive) return;
  auBout = null;
  quandArrive();
}

export function finirLePlanDeLHistoire() {
  clearTimeout(securite);
  if (!plan) return;
  plan = null;
  auBout = null;
  vue?.appliquer({ terrain: true });
}

export function planDeLHistoire() {
  return plan;
}

function cleDeLEnnemi(id) {
  return `ennemi-${id}`;
}

// La route : du bas (longueurCases sous le pied du manoir) jusqu'au pied du manoir, toute droite. manoir : { x, y }.
function bouts(manoir, reglages) {
  return { de: { x: manoir.x, y: manoir.y + reglages.longueurCases * reglages.casePx }, a: manoir };
}

function surLaRoute({ de, a }, part) {
  return { x: de.x + (a.x - de.x) * part, y: de.y + (a.y - de.y) * part };
}

// Pour la vue ville : l'arête du chemin peint de la route et les clairières du brouillard le long de sa part dégagée ; null
// sans plan. reglages : ville.histoire, avec casePx.
export function routeDeLHistoire(manoir, reglages) {
  if (!plan || !manoir) return null;
  const route = bouts(manoir, reglages);
  const longueur = route.de.y - route.a.y;
  const nombre = Math.max(1, Math.ceil((longueur * plan.degage) / reglages.pasDuDegagementPx));
  const rayon = reglages.degagementCases * reglages.casePx;
  const clairieres = Array.from({ length: nombre + 1 }, (_, rang) => ({ cle: `histoire#${rang}`, ...surLaRoute(route, (plan.degage * rang) / nombre), rayon }));
  const milieu = surLaRoute(route, 0.5);
  // Le dessin de la route commence plus bas, sous le brouillard : elle vient de loin.
  const debut = { x: route.de.x, y: route.de.y + reglages.prolongementCases * reglages.casePx };
  return { arete: { cle: 'histoire>manoir', de: { id: 'histoire', ...debut }, a: { id: 'manoir', ...route.a }, controle: milieu }, clairieres };
}

// Charge dans la scène les images qui manquent ({ cle: chemin }), puis appelle ensuite.
function chargerPuis(scene, images, taille, ensuite) {
  const manquantes = Object.entries(images).filter(([cle]) => !scene.textures.exists(cle));
  if (!manquantes.length) return ensuite();
  for (const [cle, chemin] of manquantes) chargerUneImage(scene, cle, chemin, taille);
  scene.load.once('complete', ensuite);
  scene.load.start();
  return null;
}

export class HistoireSurLaVille {
  // scene : la vue ville ; reglages() : ville.histoire avec casePx ; manoir() : le pied du manoir ; profondeur(y) : celle
  // d'un objet posé à cette hauteur (sous le brouillard) ; terrain() : redessine la route et le brouillard.
  constructor(scene, { reglages, manoir, profondeur, terrain }) {
    this.scene = scene;
    this.reglages = reglages;
    this.manoir = manoir;
    this.profondeur = profondeur;
    this.terrain = terrain;
    this.objets = [];
    this.joueur = null;
    this.aubin = null;
    this.bandes = []; // [{ image, allure }] : les ennemis qui attendent sur la route
    this.marche = null; // { vers: { x, y } } pendant la marche
    vue = this;
    scene.events.once('shutdown', () => { if (vue === this) vue = null; });
  }

  // Pose ce que dit le plan ; terrain : la part dégagée a changé (la route et le brouillard se redessinent).
  appliquer({ terrain = false } = {}) {
    if (terrain) this.terrain();
    this.retirer();
    if (!plan) return;
    const r = this.reglages();
    this.directions = directionsDuPersonnage(CLE_DU_PERSONNAGE, imagesDuPersonnage());
    const images = { ...imagesDesDirections(this.directions), [CLE_D_AUBIN]: (plan.heros && imageDuCombattant('heros', plan.heros)) || plan.imageDAubin };
    for (const id of plan.bandes || []) for (const { id: ennemi } of ennemisDeLaBande(id)) images[cleDeLEnnemi(ennemi)] = imageDuCombattant('ennemi', ennemi);
    const numero = (this.numero = (this.numero || 0) + 1);
    chargerPuis(this.scene, images, Math.ceil(r.taillePx * densite() * 2), () => {
      if (numero === this.numero && plan && !this.scene.fermee) this.poser();
    });
  }

  retirer() {
    this.scene.tweens.killTweensOf(this.objets);
    for (const objet of this.objets) objet.destroy();
    this.objets = [];
    this.joueur = null;
    this.aubin = null;
    this.bandes = [];
    this.marche = null;
  }

  point(arret) {
    return surLaRoute(bouts(this.manoir(), { ...this.reglages() }), this.reglages().arrets[arret] ?? 0);
  }

  image(x, y, cle, taille) {
    const image = this.scene.add.image(x, y, cle).setDisplaySize(taille, taille).setOrigin(0.5, 1).setDepth(this.profondeur(y));
    this.objets.push(image);
    return image;
  }

  poser() {
    const r = this.reglages();
    const depart = this.point(plan.joueur);
    this.pos = { ...depart };
    this.joueur = this.image(depart.x, depart.y, this.directions.face.cle, r.taillePx);
    this.allureDuJoueur = nouvelleAllure({ origineY: 1 });
    this.directionsChargees = directionsChargees(this.scene, this.directions);
    const [bx, by] = r.aubinAuBordPx;
    const bord = this.point('aubin');
    this.aubin = this.image(bord.x + bx, bord.y + by, CLE_D_AUBIN, r.tailleDAubinPx);
    this.allureDAubin = nouvelleAllure({ origineY: 1, pas: 0.5, phase: 1 });
    this.placer();
    for (const id of plan.bandes || []) this.poserLaBande(id);
    const camera = this.scene.camera;
    if (camera.zoom() < r.zoom) camera.zoomer(r.zoom);
    camera.glisserVers(depart.x, depart.y + r.decalageCameraPx, r.glissementMs);
    if (plan.marcher && plan.marcher !== plan.joueur) this.marche = { vers: this.point(plan.marcher), arrive: false };
    else if (plan.marcher) this.arriver();
  }

  // Le personnage à sa place (le sautillement de la marche passe par l'origine de l'image, mouvement.js) ; Aubin le suit,
  // un peu derrière lui, ou attend au bord de la route.
  placer() {
    this.joueur.setPosition(this.pos.x, this.pos.y).setDepth(this.profondeur(this.pos.y));
    if (plan.aubin !== 'suit') return;
    const [dx, dy] = this.reglages().aubinDerrierePx;
    this.aubin.setPosition(this.pos.x + dx, this.pos.y + dy).setDepth(this.profondeur(this.pos.y + dy));
  }

  poserLaBande(id) {
    const r = this.reglages();
    const place = surLaRoute(bouts(this.manoir(), r), r.bandes[id]);
    const ennemis = ennemisDeLaBande(id).flatMap(({ id: ennemi, nombre }) => Array(nombre).fill(ennemi));
    ennemis.forEach((ennemi, rang) => {
      const x = place.x + (rang - (ennemis.length - 1) / 2) * r.ecartDesEnnemisPx;
      const y = place.y + (rang % 2) * r.quinconcePx;
      const image = this.image(x, y, cleDeLEnnemi(ennemi), r.ennemiPx);
      this.bandes.push({ image, allure: nouvelleAllure({ origineY: 1, phase: (this.bandes.length + 1) * r.reposDesEnnemis.decalageDePhase }) });
    });
  }

  arriver() {
    if (this.marche) this.pos = { ...this.marche.vers };
    this.marche = null;
    if (this.joueur) this.placer();
    const fin = auBout;
    auBout = null;
    fin?.();
  }

  // À chaque image : les flammes des remparts (et leur fumée) se cachent pendant la scène, pour une route nette ; le
  // personnage avance vers son arrêt en marchant (et Aubin derrière lui), la caméra le suit ; tout le monde bouge.
  mettreAJour(deltaMs) {
    for (const objet of this.scene.flammes?.objets || []) objet.setVisible(!plan);
    if (!this.joueur) return;
    const avant = { ...this.pos };
    if (this.marche) this.avancer(deltaMs);
    this.animer(deltaMs, this.pos.x - avant.x, this.pos.y - avant.y);
    if (this.marche?.arrive) this.arriver();
  }

  avancer(deltaMs) {
    const r = this.reglages();
    const { vers } = this.marche;
    const reste = Math.hypot(vers.x - this.pos.x, vers.y - this.pos.y);
    const pas = (r.vitessePxParSeconde * deltaMs) / 1000;
    if (reste <= pas) this.pos = { ...vers };
    else this.pos = { x: this.pos.x + ((vers.x - this.pos.x) / reste) * pas, y: this.pos.y + ((vers.y - this.pos.y) / reste) * pas };
    this.marche.arrive = reste <= pas;
    this.placer();
    if (!this.scene.input.activePointer?.isDown) this.scene.camera.centrerSur(this.pos.x, this.pos.y + r.decalageCameraPx);
  }

  // Le mouvement doux (mouvement.js) : un pas tous les pasMs pendant la marche, sinon le souffle.
  animer(deltaMs, dx, dy) {
    const r = this.reglages();
    const pas = dx || dy ? deltaMs / r.pasMs : 0;
    const foulee = { ...reglagesDuMouvement().marche, rebondPart: r.sautillementPx / r.taillePx };
    orienter(this.joueur, this.directionsChargees, this.allureDuJoueur, { dx, dy, deltaMs });
    bouger(this.joueur, this.allureDuJoueur, { taille: r.taillePx, deltaMs, pas, marche: foulee });
    const aubinMarche = plan?.aubin === 'suit' ? pas : 0;
    bouger(this.aubin, this.allureDAubin, { taille: r.tailleDAubinPx, deltaMs, pas: aubinMarche, marche: { ...foulee, rebondPart: r.sautillementPx / r.tailleDAubinPx } });
    for (const { image, allure } of this.bandes) bouger(image, allure, { taille: r.ennemiPx, deltaMs, repos: r.reposDesEnnemis });
  }
}
