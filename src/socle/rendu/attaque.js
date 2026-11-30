// Les attaques de nuit sur la vue ville (phase 4, document §3.5 et §5 ; phase 7, mission Jorys 3 : nuits vivantes ;
// phase 8, mission Jorys 2 dans la zone de Romain : des nuits jouables).
// Les règles sont à la guerre (Jorys) : ici, seulement l'image, pilotée par le plan de l'attaque.
// - À attaque_annoncee, une flèche montre la porte par où viendra l'attaque ; elle reste au bord de l'écran si la porte
//   n'est pas visible.
// - À attaque_lancee, chaque groupe d'ennemis du plan est dessiné : il part sous la porte et avance vers sa cible (le
//   bâtiment visé, qui bat en rouge ; le quartier pour un plan d'avant la phase 8) selon son avancement
//   (avancementDuGroupe de la guerre). Un anneau montre qu'on peut le toucher : un tap prend le groupe le plus proche du
//   doigt, dans un rayon des données, et la vue ville ouvre la fenêtre « Intercepter » (interception.js). Les tours
//   tirent, les pièges claquent.
// - Intercepter, c'est y aller (phase 8) : partirIntercepter(idGroupe, auRendezVous) fait marcher le personnage (et les
//   héros au repos qui l'accompagnent) depuis le manoir jusqu'au groupe, à sa vitesse (statistique de la guerre), en temps
//   de jeu ; à la rencontre, auRendezVous(idGroupe) lance le combat. Si le groupe atteint sa cible avant, l'interception
//   échoue et le joueur est prévenu. Un seul départ à la fois.
// - La caméra de la nuit : pendant la marche, elle suit le personnage et garde les groupes dans le cadre (en reculant s'il
//   le faut) ; pendant le reste de l'attaque, si un groupe sort du cadre et que le joueur ne touche pas la carte depuis un
//   moment, elle le recadre en douceur.
// - À groupe_arrete, le groupe tombe. À attaque_terminee : les groupes arrêtés tombent, ceux qui sont passés repartent par
//   la porte avec un sac de ce qu'ils ont volé.
// - Quand on revient sur la ville (après un combat, un intérieur), l'attaque en cours est redessinée là où elle en est.
// - Pour la caméra de la ville (phase 7, mission Romain 2) : zoneDeLAttaque() est ce qu'elle doit pouvoir montrer (la porte,
//   les départs, la cible, le manoir d'où part le personnage), entreeDeLAttaque() là où elle glisse quand l'attaque est
//   lancée.
// Les attaques résolues hors ligne ne sont pas dessinées. Réglages : data/socle/rendu/equilibrage.json, clé ville.attaque
// (marche et cadrage pour la phase 8). Textes : data/socle/rendu/textes.fr.json.

import { ecouter, jeMene, lireDonnees, surChaqueTic } from '../noyau/noyau.js';
import { afficherMessage } from '../interface/interface.js';
import { attaqueAnnoncee, attaqueEnCours, avancementDeLAttaque, avancementDuGroupe, equipeDInterception, imageDuCombattant, imagesDuPersonnage, membre, nomDeLaCible, raisonDeNePasIntercepter, statistique } from '../../guerre/guerre.js';
import { placeDeLaPorte } from './bordure.js';
import { chargerUneImage } from './jeu.js';
import { directionsDuPersonnage } from './personnage.js';
import { bouger, directionsChargees, imagesDesDirections, nouvelleAllure, orienter, redresser, reglagesDuMouvement, suivre } from './mouvement.js';
import { PALETTE } from './palette.js';

const ZONE = 'socle/rendu';
const CLE_DU_PERSONNAGE = 'personnage-de-nuit';

// La vue ville ouverte et son attaque : c'est elle que partirIntercepter fait marcher (une seule vue ville à la fois).
let attaqueOuverte = null;

function reglages() {
  return lireDonnees(ZONE).ville.attaque;
}

function casePx() {
  return lireDonnees(ZONE).ville.casePx;
}

function cleDeLEnnemi(id) {
  return `ennemi-${id}`;
}

// Image d'un ennemi de la guerre, par le registre d'images (imageDuCombattant de la guerre ; l'ancien SVG sinon).
function cheminDeLEnnemi(id) {
  return imageDuCombattant('ennemi', id);
}

// Les ennemis à dessiner pour un groupe : un par ennemi, au plus maxParGroupe (un boss compte comme les autres).
export function ennemisADessiner(ennemis) {
  const liste = [];
  for (const { id, nombre } of ennemis || []) for (let i = 0; i < nombre; i++) liste.push(id);
  return liste.slice(0, reglages().groupes.maxParGroupe);
}

// Les groupes d'un plan ; un plan d'avant les groupes compte pour un seul groupe.
function groupesDuPlan(plan) {
  return plan.groupes?.length ? plan.groupes : [{ id: 'g1', ennemis: plan.ennemis, force: plan.force, etat: 'marche' }];
}

function entre(a, b, part) {
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
}

function distance(a, b) {
  return Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
}

// Charge dans la scène les images qui manquent ({ cle: chemin }), puis appelle ensuite (tout de suite si rien ne manque).
function chargerPuis(scene, images, taille, ensuite) {
  const manquantes = Object.entries(images).filter(([cle]) => !scene.textures.exists(cle));
  if (!manquantes.length) return ensuite();
  for (const [cle, chemin] of manquantes) chargerUneImage(scene, cle, chemin, taille);
  scene.load.once('complete', ensuite);
  scene.load.start();
}

// Le personnage part intercepter ce groupe (fenêtre « Intercepter », interception.js). Renvoie la raison d'un refus
// ('vue' : pas de ville ouverte, 'route' : il est déjà en route, ou une raison de la guerre), ou null s'il part.
export function partirIntercepter(idGroupe, auRendezVous) {
  if (!attaqueOuverte) return 'vue';
  return attaqueOuverte.partir(idGroupe, auRendezVous);
}

// Vrai si le personnage marche vers un groupe.
export function enRoute() {
  return Boolean(attaqueOuverte?.marche);
}

export class AttaqueSurLaVille {
  // apresLaFuite() : appelée quand les derniers groupes passés sont repartis par la porte (la caméra se range).
  constructor(scene, { defenses, rectangleDuQuartier, apresLaFuite = () => {} }) {
    this.scene = scene;
    this.defenses = defenses;
    this.rectangleDuQuartier = rectangleDuQuartier; // (idQuartier) → { x, y, largeur, hauteur } en px du monde, ou null
    this.apresLaFuite = apresLaFuite;
    this.fuyards = 0; // les groupes passés qui repartent encore vers la porte
    this.groupes = new Map(); // idGroupe → { conteneur, images, depart, cible, rang, nombre }
    this.objets = []; // zone rouge, tirs : tout ce qu'il faut défaire à la fin
    this.fleche = null;
    this.marche = null; // { idGroupe, x, y, conteneur, auRendezVous } pendant la marche du personnage
    this.dernierGeste = 0; // l'heure (ms de la scène) du dernier doigt posé sur la carte
    attaqueOuverte = this;
    const arrets = [
      ecouter('attaque_annoncee', () => this.montrerLaFleche()),
      ecouter('attaque_lancee', () => this.reprendre()),
      ecouter('groupe_arrete', ({ id }) => this.arreter(id)),
      ecouter('attaque_terminee', (resultat) => { if (!resultat.horsLigne) this.finir(resultat); else this.nettoyer(); }),
      ecouter('partie_chargee', () => this.reprendre()),
      surChaqueTic((secondes) => this.avancerLaMarche(secondes)),
    ];
    const surGeste = () => { this.dernierGeste = scene.time.now; };
    scene.input.on('pointerdown', surGeste);
    // Chez un suiveur d'une partie commune, l'horloge ne tourne pas : la marche avance avec les images de la scène.
    const surImage = (_temps, delta) => { if (!jeMene()) this.avancerLaMarche(delta / 1000); };
    scene.events.on('update', surImage);
    scene.events.once('shutdown', () => {
      this.fermee = true;
      if (attaqueOuverte === this) attaqueOuverte = null;
      scene.input.off('pointerdown', surGeste);
      scene.events.off('update', surImage);
      arrets.forEach((arreter) => arreter());
      this.nettoyer();
    });
  }

  enCours() {
    return this.groupes.size > 0;
  }

  // La ville vient de s'ouvrir, l'attaque d'être lancée ou une partie d'être chargée : l'attaque en cours (ou seulement
  // annoncée) est dessinée là où elle en est.
  reprendre() {
    this.nettoyer();
    if (attaqueEnCours()) this.commencer(attaqueEnCours());
    else if (attaqueAnnoncee()) this.montrerLaFleche();
  }

  // ----- La flèche de l'annonce -----

  // Retirée le 29 nov. 2026 (retour de Paulin) : la flèche rouge au bord de l'écran n'apprenait rien, le compteur
  // d'alerte du haut dit déjà ce qui arrive et quand. Le code reste pour une flèche qui dirait quelque chose de plus.
  montrerLaFleche() {
    this.retirerLaFleche();
    if (!reglages().fleche.montree) return;
    const { fleche: f, profondeur } = reglages();
    const pointe = this.scene.add.triangle(0, 0, 0, -f.taillePx / 2, f.taillePx, 0, 0, f.taillePx / 2, PALETTE.danger).setStrokeStyle(f.traitPx, PALETTE.encre);
    this.fleche = this.scene.add.container(0, 0, [pointe]).setDepth(profondeur + 2);
    this.scene.tweens.add({ targets: pointe, x: f.battementPx, duration: f.battementMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.placerLaFleche();
  }

  retirerLaFleche() {
    this.fleche?.destroy();
    this.fleche = null;
  }

  // La flèche est au-dessus de la porte et pointe vers elle ; si la porte est hors de l'écran, elle reste au bord, du
  // côté de la porte.
  placerLaFleche() {
    if (!this.fleche) return;
    const { fleche: f } = reglages();
    const porte = placeDeLaPorte();
    const vue = this.scene.cameras.main.worldView;
    const marge = f.margePx / this.scene.cameras.main.zoom;
    const dedans = porte.x >= vue.x && porte.x <= vue.right && porte.y >= vue.y && porte.y <= vue.bottom;
    const place = dedans
      ? { x: porte.x, y: porte.y - f.hauteurPx }
      : { x: Phaser.Math.Clamp(porte.x, vue.x + marge, vue.right - marge), y: Phaser.Math.Clamp(porte.y, vue.y + marge, vue.bottom - marge) };
    this.fleche.setPosition(place.x, place.y).setRotation(Phaser.Math.Angle.Between(place.x, place.y, porte.x, porte.y)).setScale(1 / this.scene.cameras.main.zoom);
  }

  // ----- La cible -----

  // Le milieu d'un emplacement de la carte (la vue ville le sait), ou null.
  centreDe(idEmplacement) {
    const emplacement = this.scene.emplacement?.(idEmplacement);
    return emplacement ? this.scene.centre(emplacement) : null;
  }

  // Ce que vise un plan, en px du monde : la case du bâtiment visé (phase 8), sinon son quartier ; à défaut, au-dessus de
  // la porte.
  zoneDeLaCible(plan) {
    const cote = casePx();
    const centre = plan.cible ? this.centreDe(plan.cible) : null;
    if (centre) return { x: centre.x - cote / 2, y: centre.y - cote / 2, largeur: cote, hauteur: cote };
    const porte = placeDeLaPorte();
    return this.rectangleDuQuartier(plan.branche) || { x: porte.x - cote, y: porte.y - 3 * cote, largeur: 2 * cote, hauteur: cote };
  }

  // ----- Les groupes en marche -----

  // Charge les images qui manquent, puis fait entrer les groupes.
  commencer(plan) {
    this.nettoyer();
    const groupes = groupesDuPlan(plan);
    const ids = [...new Set(groupes.flatMap((groupe) => ennemisADessiner(groupe.ennemis)))];
    if (!ids.length) return;
    const entrer = () => { if (!this.fermee && attaqueEnCours() === plan && !this.enCours()) this.faireEntrer(plan, groupes); };
    chargerPuis(this.scene, Object.fromEntries(ids.map((id) => [cleDeLEnnemi(id), cheminDeLEnnemi(id)])), Math.ceil(reglages().taillePx * 3), entrer);
  }

  faireEntrer(plan, groupes) {
    const r = reglages();
    const porte = placeDeLaPorte();
    const cote = casePx();
    const zone = this.zoneDeLaCible(plan);
    const ecart = plan.cible ? r.groupes.ecartSurLaCiblePx : r.groupes.ecartPx;
    this.marquerLaCible(zone);
    groupes.forEach((groupe, rang) => {
      if (groupe.etat !== 'marche') return;
      const decalage = (rang - (groupes.length - 1) / 2);
      const depart = { x: porte.x + (decalage * r.groupes.ecartPx) / 2, y: porte.y + r.departSousLaPorteCases * cote };
      const cible = { x: zone.x + zone.largeur / 2 + decalage * ecart, y: zone.y + zone.hauteur / 2 + (plan.cible ? r.groupes.devantLaCiblePx : 0) };
      this.groupes.set(groupe.id, { ...this.dessinerLeGroupe(groupe), depart, cible, rang, nombre: groupes.length });
    });
    this.tirs = this.scene.time.addEvent({ delay: r.tirMs, loop: true, callback: () => this.tirer() });
    this.mettreAJour();
  }

  // Un groupe : un anneau (on peut le toucher) et ses ennemis côte à côte, qui marchent en douceur (avancerLeGroupe).
  dessinerLeGroupe(groupe) {
    const r = reglages();
    const ids = ennemisADessiner(groupe.ennemis);
    const anneau = this.scene.add.ellipse(0, r.taillePx / 3, r.groupes.anneauPx, r.groupes.anneauPx / 2).setStrokeStyle(r.groupes.traitPx, PALETTE.tir, 1);
    this.scene.tweens.add({ targets: anneau, scale: { from: 1, to: r.groupes.battement }, alpha: { from: 1, to: r.groupes.opaciteMin }, duration: r.groupes.battementMs, yoyo: true, repeat: -1 });
    const images = ids.map((id, i) => this.scene.add.image((i - (ids.length - 1) / 2) * r.espacementPx, (i % 2) * r.groupes.quinconcePx, cleDeLEnnemi(id)).setDisplaySize(r.taillePx, r.taillePx));
    // Chacun sa foulée et son souffle : ils ne bougent pas ensemble.
    const allures = images.map((_, i) => nouvelleAllure({ pas: (i * r.decalageMs) / r.pasMs, phase: i }));
    const conteneur = this.scene.add.container(0, 0, [anneau, ...images]).setDepth(r.profondeur);
    return { conteneur, images, allures, anneau, affichee: null };
  }

  // La part du trajet faite par un groupe : celle que donne la guerre ; un groupe qu'elle ne connaît pas reste au départ.
  partDuTrajet(idGroupe) {
    return avancementDuGroupe(idGroupe) ?? 0;
  }

  // Le trajet : du départ à la porte (partDeLEntree du trajet), puis de la porte à la cible.
  placeSurLeTrajet(groupe, part) {
    const { partDeLEntree } = reglages().groupes;
    const porte = { x: groupe.depart.x, y: placeDeLaPorte().y };
    if (part <= partDeLEntree) return entre(groupe.depart, porte, part / partDeLEntree);
    return entre(porte, groupe.cible, (part - partDeLEntree) / (1 - partDeLEntree));
  }

  // À chaque image (vue ville ; deltaMs : sa durée, absente pour tout poser d'un coup) : les groupes vont là où en est
  // l'attaque ; la flèche suit la caméra ; le personnage en marche va à sa place, et la caméra cadre la nuit.
  mettreAJour(deltaMs) {
    this.placerLaFleche();
    if (avancementDeLAttaque() === null) return;
    for (const [id, groupe] of this.groupes) {
      if (!groupe.parti) this.avancerLeGroupe(groupe, this.placeSurLeTrajet(groupe, this.partDuTrajet(id)), deltaMs);
    }
    if (this.marche) this.avancerLeMarcheur(this.marche, deltaMs);
    this.cadrer();
  }

  // Un groupe glisse en douceur vers sa place (l'horloge ne la donne que dix fois par seconde : sans cela, il saute) ; ses
  // ennemis marchent tant qu'il avance, penchés vers où il va, et respirent quand il s'arrête (une pause).
  avancerLeGroupe(groupe, place, deltaMs) {
    const r = reglages();
    if (!groupe.affichee) groupe.affichee = { x: place.x, y: place.y };
    const { dx, parcouru, enMarche } = suivre(groupe.affichee, place, deltaMs);
    groupe.conteneur.setPosition(groupe.affichee.x, groupe.affichee.y);
    const pas = enMarche ? deltaMs / r.pasMs : 0;
    const penche = parcouru ? dx / parcouru : 0;
    groupe.images.forEach((image, i) => bouger(image, groupe.allures[i], { taille: r.taillePx, deltaMs, pas, penche, marche: r }));
  }

  // Le groupe en marche le plus proche du point touché (x, y du monde), dans le rayon du tap : son id, ou null.
  groupeTouche(x, y) {
    const proche = this.groupeLePlusProche(x, y);
    return proche && proche.distance <= reglages().groupes.rayonDuTapPx ? proche.id : null;
  }

  // La place d'un groupe en marche, en px du monde (guidage du tutoriel) ; sans id, le premier encore en marche.
  placeDuGroupe(idGroupe = null) {
    for (const [id, groupe] of this.groupes) {
      if (!groupe.parti && (idGroupe === null || id === idGroupe)) return { x: groupe.conteneur.x, y: groupe.conteneur.y };
    }
    return null;
  }

  // La cible bat en rouge pendant l'attaque.
  marquerLaCible(zone) {
    const { zone: z, profondeur } = reglages();
    const rouge = this.scene.add.rectangle(zone.x + zone.largeur / 2, zone.y + zone.hauteur / 2, zone.largeur, zone.hauteur, PALETTE.danger, z.opacite);
    rouge.setStrokeStyle(z.traitPx, PALETTE.danger, 1).setDepth(profondeur - 1);
    this.scene.tweens.add({ targets: rouge, alpha: { from: 1, to: z.opaciteMin }, duration: z.battementMs, yoyo: true, repeat: -1 });
    this.objets.push(rouge);
  }

  // ----- La marche d'interception (phase 8) -----

  // Le personnage part du manoir vers ce groupe ; il emmène les héros au repos qui l'accompagneront. Renvoie la raison
  // d'un refus, ou null.
  partir(idGroupe, auRendezVous) {
    if (this.marche) return 'route';
    const raison = raisonDeNePasIntercepter(idGroupe);
    if (raison) return raison;
    const groupe = this.groupes.get(idGroupe);
    const depart = this.centreDe('manoir');
    if (!depart) return 'depart';
    if (!groupe || groupe.parti) return 'groupe';
    this.marche = { idGroupe, x: depart.x, y: depart.y, affichee: { x: depart.x, y: depart.y }, figures: null, auRendezVous };
    this.marche.conteneur = this.dessinerLeMarcheur(this.marche);
    this.marche.conteneur.setPosition(depart.x, depart.y);
    return null;
  }

  // Le personnage et, derrière lui, les héros et bêtes qui partent avec lui (leurs images, chargées s'il le faut) ; une
  // fois posés, marche.figures les garde pour leur mouvement (avancerLeMarcheur).
  dessinerLeMarcheur(marche) {
    const { marche: m, profondeur } = reglages();
    const conteneur = this.scene.add.container(0, 0).setDepth(profondeur + 1);
    const membres = equipeDInterception().map(membre).filter(Boolean);
    const directions = directionsDuPersonnage(CLE_DU_PERSONNAGE, imagesDuPersonnage());
    const images = { ...imagesDesDirections(directions), ...Object.fromEntries(membres.map((m2) => [`membre-${m2.id}`, m2.image])) };
    chargerPuis(this.scene, images, m.taillePx * 2, () => {
      if (!conteneur.active) return;
      const suite = membres.map((m2, i) => ({
        image: this.scene.add.image((i + 1) * -m.ecartDesMembresPx, m.decalageDesMembresPx, `membre-${m2.id}`).setDisplaySize(m.tailleDesMembresPx, m.tailleDesMembresPx),
        place: { x: (i + 1) * -m.ecartDesMembresPx, y: m.decalageDesMembresPx },
        allure: nouvelleAllure({ pas: (i + 1) / 2, phase: i + 1 }),
        rang: i + 1,
      }));
      const personnage = this.scene.add.image(0, 0, directions.face.cle).setDisplaySize(m.taillePx, m.taillePx);
      conteneur.add([...suite.map(({ image }) => image).reverse(), personnage]);
      marche.figures = { personnage, directions: directionsChargees(this.scene, directions), allure: nouvelleAllure(), suite };
    });
    return conteneur;
  }

  // Le personnage glisse en douceur vers sa place (l'horloge la donne dix fois par seconde), regarde où il va et marche
  // (mouvement.js) ; ses héros le suivent du côté d'où il vient, tournés comme lui.
  avancerLeMarcheur(marche, deltaMs) {
    const { marche: m } = reglages();
    const { dx, dy, enMarche } = suivre(marche.affichee, marche, deltaMs);
    marche.conteneur.setPosition(marche.affichee.x, marche.affichee.y);
    const f = marche.figures;
    if (!f) return;
    const pas = enMarche ? deltaMs / m.pasMs : 0;
    const foulee = { ...reglagesDuMouvement().marche, rebondPart: m.sautillementPx / m.taillePx };
    orienter(f.personnage, f.directions, f.allure, { dx: enMarche ? dx : 0, dy: enMarche ? dy : 0, deltaMs });
    bouger(f.personnage, f.allure, { taille: m.taillePx, deltaMs, pas, marche: foulee });
    for (const membre of f.suite) {
      suivre(membre.place, { x: membre.rang * -m.ecartDesMembresPx * f.allure.sens, y: m.decalageDesMembresPx }, deltaMs);
      membre.image.setPosition(membre.place.x, membre.place.y).setFlipX(f.allure.sens < 0);
      bouger(membre.image, membre.allure, { taille: m.tailleDesMembresPx, deltaMs, pas, marche: foulee });
    }
  }

  // Le personnage avance, en temps de jeu, vers la place du groupe ; la rencontre lance le combat. Si le groupe a atteint sa
  // cible (ou ne peut plus être intercepté), la marche s'arrête et le joueur est prévenu.
  avancerLaMarche(secondes) {
    const marche = this.marche;
    if (!marche || this.fermee) return;
    const groupe = this.groupes.get(marche.idGroupe);
    const raison = raisonDeNePasIntercepter(marche.idGroupe);
    if (!groupe || groupe.parti || raison) return this.manquer(raison === 'arrive' ? 'trop_tard' : 'interrompue');
    const { marche: m } = reglages();
    const vers = this.placeSurLeTrajet(groupe, this.partDuTrajet(marche.idGroupe));
    const reste = distance(marche, vers);
    const pas = statistique('vitesse') * m.casesParSecondeParVitesse * casePx() * secondes;
    if (reste - pas <= m.rencontrePx) return this.rejoindre(marche);
    marche.x += ((vers.x - marche.x) / reste) * pas;
    marche.y += ((vers.y - marche.y) / reste) * pas;
  }

  rejoindre(marche) {
    this.retirerLeMarcheur();
    marche.auRendezVous(marche.idGroupe);
  }

  // L'interception échoue (le groupe est arrivé avant) : le personnage s'efface, et le joueur est prévenu.
  manquer(raison) {
    const plan = attaqueEnCours();
    this.retirerLeMarcheur();
    if (raison) afficherMessage(ZONE, `interception.${raison}`, { cible: plan ? nomDeLaCible(plan) : '' });
  }

  retirerLeMarcheur() {
    const marche = this.marche;
    this.marche = null;
    if (!marche?.conteneur.active) return;
    // Le mouvement doux (mouvement.js) s'arrête avec le marcheur ; on retire par sûreté tout tween resté sur ses images.
    this.scene.tweens.killTweensOf(marche.conteneur.list);
    marche.conteneur.active = false;
    this.scene.tweens.add({ targets: marche.conteneur, alpha: 0, duration: reglages().marche.disparitionMs, onComplete: () => marche.conteneur.destroy() });
  }

  // ----- La caméra de la nuit -----

  // Pendant la marche, la caméra suit le personnage et garde dans le cadre les groupes en marche et leur cible ; le reste
  // de l'attaque, elle recadre en douceur un groupe (ou la cible) sorti du cadre, si le joueur ne touche pas la carte
  // depuis un moment.
  cadrer() {
    const camera = this.scene.camera;
    const { cadrage } = reglages();
    if (!camera || this.scene.input.activePointer?.isDown) return;
    const groupes = [...this.groupes.values()].filter((groupe) => !groupe.parti);
    if (!groupes.length) return;
    if (!this.marche && this.scene.time.now - this.dernierGeste < cadrage.reprendreApresMs) return;
    const points = [...groupes.map((groupe) => groupe.conteneur), groupes[0].cible];
    if (this.marche) points.push(this.marche);
    const interface_ = this.scene.margesDeLInterface?.() || { haut: 0, bas: 0 };
    const marges = { haut: interface_.haut + cadrage.sousLAlertePx, bas: interface_.bas, cote: cadrage.margePx };
    if (!this.marche && points.every((p) => camera.voit(p.x, p.y, marges))) return;
    this.glisserVers(this.cadreDe(points, marges));
  }

  // Le centre et le zoom qui montrent tous ces points entre les barres de l'interface, sans rapprocher la caméra.
  cadreDe(points, marges) {
    const { cadrage } = reglages();
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const largeur = Math.max(...xs) - Math.min(...xs) + 2 * cadrage.autourPx;
    const hauteur = Math.max(...ys) - Math.min(...ys) + 2 * cadrage.autourPx;
    const principale = this.scene.cameras.main;
    const densite = principale.zoom / this.scene.camera.zoom();
    const libre = { largeur: principale.width / densite - 2 * marges.cote, hauteur: principale.height / densite - marges.haut - marges.bas };
    const zoom = Math.max(this.scene.camera.zoomMin(), Math.min(this.scene.camera.zoom(), libre.largeur / largeur, libre.hauteur / hauteur));
    const milieu = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    return { x: milieu.x, y: milieu.y - (marges.haut - marges.bas) / 2 / zoom, zoom };
  }

  // Un pas de la caméra vers le cadre voulu, proportionnel au temps de l'image (suiviParSeconde).
  glisserVers(cadre) {
    const camera = this.scene.camera;
    const part = Math.min(1, (this.scene.game.loop.delta / 1000) * reglages().cadrage.suiviParSeconde);
    const centre = camera.centre();
    const zoom = camera.zoom();
    camera.voyager({ x: centre.x + (cadre.x - centre.x) * part, y: centre.y + (cadre.y - centre.y) * part, zoom: zoom + (cadre.zoom - zoom) * part }, 0);
  }

  // ----- Tours et pièges -----

  // Le groupe en marche le plus proche d'un point : { id, groupe, distance }, ou null.
  groupeLePlusProche(x, y) {
    let proche = null;
    for (const [id, groupe] of this.groupes) {
      if (groupe.parti) continue;
      const ecart = Phaser.Math.Distance.Between(x, y, groupe.conteneur.x, groupe.conteneur.y);
      if (!proche || ecart < proche.distance) proche = { id, groupe, distance: ecart };
    }
    return proche;
  }

  // Chaque tour visible tire sur le groupe le plus proche ; un piège visible claque si un groupe passe près de lui.
  tirer() {
    const r = reglages();
    for (const tour of this.defenses.imagesVisibles('tours')) {
      const proche = this.groupeLePlusProche(tour.x, tour.y);
      if (proche) this.lancerUnTir(tour, proche.groupe);
    }
    for (const piege of this.defenses.imagesVisibles('pieges')) {
      const proche = this.groupeLePlusProche(piege.x, piege.y);
      if (proche && proche.distance <= r.porteeDesPiegesPx) {
        this.scene.tweens.add({ targets: piege, angle: { from: -r.secousseDegres, to: r.secousseDegres }, duration: r.secousseMs, yoyo: true });
        this.toucher(proche.groupe);
      }
    }
  }

  lancerUnTir(depart, groupe) {
    const r = reglages();
    const tir = this.scene.add.circle(depart.x, depart.y - r.hauteurDuTirPx, r.projectilePx / 2, PALETTE.tir).setStrokeStyle(2, PALETTE.encre).setDepth(r.profondeur + 1);
    this.objets.push(tir);
    this.scene.tweens.add({ targets: tir, x: groupe.conteneur.x, y: groupe.conteneur.y, duration: r.projectileMs, ease: 'Quad.easeIn', onComplete: () => { tir.destroy(); this.toucher(groupe); } });
  }

  // Un groupe touché clignote en rouge.
  toucher(groupe) {
    if (groupe.parti || !groupe.conteneur.active) return;
    groupe.images.forEach((image) => image.setTint(PALETTE.danger));
    this.scene.time.delayedCall(reglages().clignotementMs, () => groupe.images.forEach((image) => { if (image.active) image.clearTint(); }));
  }

  // ----- La fin -----

  // Un groupe arrêté (interception gagnée) tombe tout de suite.
  arreter(idGroupe) {
    const groupe = this.groupes.get(idGroupe);
    if (groupe && !groupe.parti) this.faireTomber(groupe);
  }

  // La fin de l'attaque : les groupes arrêtés tombent, ceux qui sont passés repartent avec un sac ; une marche en cours
  // s'arrête.
  finir(resultat) {
    this.retirerLeMarcheur();
    this.tirs?.remove();
    this.tirs = null;
    for (const objet of this.objets) objet.destroy();
    this.objets = [];
    const etats = new Map((resultat.groupes || []).map((groupe) => [groupe.id, groupe.etat]));
    let rang = 0;
    for (const [id, groupe] of this.groupes) {
      if (groupe.parti) continue;
      const passe = etats.has(id) ? etats.get(id) === 'arrive' : resultat.issue !== 'victoire';
      if (passe) this.faireFuir(groupe, rang++, resultat.vol);
      else this.faireTomber(groupe);
    }
    this.groupes.clear();
  }

  faireTomber(groupe) {
    const { chuteMs } = reglages();
    groupe.parti = true;
    groupe.anneau.destroy();
    this.scene.tweens.killTweensOf(groupe.images);
    this.scene.tweens.add({ targets: groupe.images, angle: 90, duration: chuteMs, ease: 'Quad.easeIn' });
    this.scene.tweens.add({ targets: groupe.conteneur, alpha: 0, y: groupe.conteneur.y + 10, duration: chuteMs, ease: 'Quad.easeIn', onComplete: () => groupe.conteneur.destroy() });
  }

  // Le sac porte l'icône d'une ressource volée (celle de la barre du haut, déjà chargée par la vue), au-dessus du groupe.
  porterUnSac(groupe, idRessource) {
    const r = reglages();
    const cle = `ressource-${idRessource}`;
    if (this.scene.textures.exists(cle)) groupe.conteneur.add(this.scene.add.image(0, -r.taillePx / 2, cle).setDisplaySize(r.sacPx, r.sacPx));
  }

  faireFuir(groupe, rang, vol) {
    const r = reglages();
    const porte = placeDeLaPorte();
    groupe.parti = true;
    groupe.anneau.destroy();
    this.scene.tweens.killTweensOf(groupe.images);
    groupe.images.forEach((image, i) => redresser(image, groupe.allures[i], r.taillePx));
    const ressources = Object.keys(vol || {});
    if (ressources.length) this.porterUnSac(groupe, ressources[rang % ressources.length]);
    this.fuyards += 1;
    this.scene.tweens.chain({
      targets: groupe.conteneur,
      tweens: [
        { x: porte.x, y: porte.y, duration: r.fuiteMs, ease: 'Sine.easeIn' },
        { y: porte.y + r.departSousLaPorteCases * casePx() * 2, alpha: 0, duration: r.fuiteMs / 2 },
      ],
      onComplete: () => {
        groupe.conteneur.destroy();
        this.fuyards -= 1;
        if (!this.fuyards) this.apresLaFuite();
      },
    });
  }

  // ----- Pour la caméra de la ville -----

  // Ce que la caméra doit pouvoir montrer pendant une attaque annoncée ou en cours, ou tant que des groupes repartent :
  // la porte, les départs sous la porte, la cible et le manoir (d'où part le personnage), avec la place des groupes autour.
  // null sinon.
  zoneDeLAttaque() {
    const plan = attaqueEnCours() || attaqueAnnoncee();
    const enFuite = this.fuyards > 0;
    if (!plan && !enFuite) return null;
    const r = reglages();
    const porte = placeDeLaPorte();
    const loin = r.departSousLaPorteCases * casePx() * (enFuite ? 2 : 1);
    const points = [porte, { x: porte.x, y: porte.y + loin }];
    if (plan) {
      const zone = this.zoneDeLaCible(plan);
      points.push({ x: zone.x + zone.largeur / 2, y: zone.y + zone.hauteur / 2 });
    }
    const manoir = this.centreDe('manoir');
    if (manoir) points.push(manoir);
    const nombre = plan ? groupesDuPlan(plan).length : 1;
    const marge = r.groupes.anneauPx / 2 + (r.groupes.ecartPx * (nombre - 1)) / 2;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    return { x: Math.min(...xs) - marge, y: Math.min(...ys) - marge, largeur: Math.max(...xs) - Math.min(...xs) + 2 * marge, hauteur: Math.max(...ys) - Math.min(...ys) + 2 * marge };
  }

  // Là où la caméra glisse quand l'attaque est lancée : entre la porte et les départs, pour voir les groupes entrer.
  entreeDeLAttaque() {
    const porte = placeDeLaPorte();
    return { x: porte.x, y: porte.y + (reglages().departSousLaPorteCases * casePx()) / 2 };
  }

  nettoyer() {
    this.tirs?.remove();
    this.tirs = null;
    this.retirerLaFleche();
    if (this.marche?.conteneur.active) this.marche.conteneur.destroy();
    this.marche = null;
    for (const objet of this.objets) objet.destroy();
    for (const groupe of this.groupes.values()) if (groupe.conteneur.active) groupe.conteneur.destroy();
    this.objets = [];
    this.groupes.clear();
  }
}
