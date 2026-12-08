// Scène de combat (document §3.4 ; phase 8, mission Jorys 4, zone de Romain prêtée par la mission : T32 à T36) : le
// combat auto de la guerre (combatEnCours de src/guerre) dessiné par Phaser, en plein écran, en paysage.
// Le fond est l'image peinte du lieu du combat (registre général : fond-combat-<lieu>, atelier d'images, lot 4) ; un lieu
// sans image garde son terrain dessiné en code (route, camp, rempart, donjon, intérieur). Nos combattants à gauche (la ligne avant près du centre, la ligne arrière derrière, un couloir par hauteur : V1, A1), les
// ennemis à droite, face à face, chacun avec son ombre et sa barre de vie. Un coup : l'attaquant s'élance, la cible
// clignote, les dégâts montent ; un soin fait monter un chiffre vert ; une compétence fait un cercle de lumière ; un
// ultime fait un éclair, une légère secousse et son nom au centre. Les combattants bougent en douceur (P34, mission
// Jorys 8, src/socle/rendu/mouvement.js) : au repos, ils respirent (un léger balancement, un petit rebond, ils s'étirent
// un peu) ; en frappant, ils s'élancent et se penchent vers leur cible, et la cible recule un peu. L'image ne change
// jamais de place d'un coup (réglages : clé combat.mouvement). Les chiffres du
// décor dessiné en code, des barres, des ombres et des effets sont dans les données (clés combat.decor, unite, barre…).
// Le HTML (cartes des combattants, Auto, ×2, Passer, Fuir, Préparer, résultat) est à la guerre (monterLesCartesDuCombat).
// Les barres du bas sont cachées pendant la scène (masquerLesBarres). Les règles du combat sont à la guerre (Jorys) ;
// ici, seulement l'image. Réglages : data/socle/rendu, clé combat.
// V3-R5, « le combat plein » : les combattants font 90 px et occupent toute la hauteur libre (combat/places.js : les
// places, les piles d'unités en trop, le cadre de la caméra resserré sur la mêlée) ; on voit qui frappe qui
// (combat/coups.js : l'élan en courbe, le trait des tireurs, l'impact, la chute du vaincu, l'ultime) ; un seul nom, sur
// la cible marquée ; les barres de vie ont un bord brun et gardent un instant, en clair, la vie qui vient de partir.
// Chaque image, la scène pose chaque combattant à sa place plus son élan et son recul : rien ne se téléporte.

import { ecouter, lireDonnees, texte } from '../noyau/noyau.js';
import {
  COULOIRS, combatEnCours, lieuDuCombat, masquerLesBarres, mettreEnPause, montrerLesBarres, monterLesCartesDuCombat, oublierLeCombat,
} from '../../guerre/guerre.js';
import { CLE_COMBAT, CLE_VUE_VILLE, adresse, densite } from './jeu.js';
import { ecran, selonLEcran } from './format.js';
import { imageDe } from '../effets/effets.js';
import { bouger, nouvelleAllure, redresser } from './mouvement.js';
import { bandeDuChamp, cadreDeLaMelee, placesDuChamp } from './combat/places.js';
import { COUCHES, monterLesCoups } from './combat/coups.js';

const ZONE = 'socle/rendu';
const RAISON = 'combat';

function reglages() {
  return selonLEcran(lireDonnees(ZONE).combat);
}

// L'image peinte d'un lieu de combat, si le registre en a une : { cle, chemin } ; sinon null.
function imageDuFond(lieu) {
  const chemin = imageDe(`fond-combat-${lieu}`, null);
  return chemin ? { cle: `fond-combat-${lieu}`, chemin } : null;
}

function couleur(texteCouleur) {
  return Phaser.Display.Color.HexStringToColor(texteCouleur).color;
}

// Un hasard toujours le même pour un lieu donné (le décor ne bouge pas quand la scène se redessine).
function hasardFixe(graine) {
  let a = graine;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ----- Le terrain, dessiné en code -----

const DECORS = {
  route: (s, g, c) => { s.ciel(g, c); s.foret(g, c); s.sol(g, c); s.chemin(g, c); s.rochers(g, c); s.herbes(g, c); },
  camp: (s, g, c) => { s.ciel(g, c); s.foret(g, c); s.sol(g, c); s.tentes(g, c); s.chemin(g, c); s.herbes(g, c); },
  rempart: (s, g, c) => { s.ciel(g, c); s.mur(g, c); s.sol(g, c); s.chemin(g, c); s.rochers(g, c); s.torches(g, c); },
  donjon: (s, g, c) => { s.murDeDonjon(g, c); s.dalles(g, c); s.torches(g, c); },
  interieur: (s, g, c) => { s.murInterieur(g, c); s.plancher(g, c); },
};

// La scène de combat ouverte, pour placesDuCombat().
let sceneOuverte = null;

// Où l'on voit chaque unité du combat en cours, en px de la maquette (la caméra resserrée est comptée) :
// [{ cle, x, y, taille }] ; vide hors combat. La guerre y pose ses zones à toucher (la marque de la cible).
export function placesDuCombat() {
  if (!sceneOuverte || !combatEnCours()) return [];
  return sceneOuverte.placesALEcran();
}

export class SceneDeCombat extends Phaser.Scene {
  constructor() {
    super(CLE_COMBAT);
  }

  // retour : la scène où revenir ; apres : ce qui se passe après Continuer (le donjon reprend, par exemple).
  init({ retour, apres }) {
    this.retour = retour || CLE_VUE_VILLE;
    this.apres = apres || null;
  }

  preload() {
    const combat = combatEnCours();
    if (!combat) return;
    const taille = Math.ceil(reglages().taillePx * densite());
    const fond = imageDuFond(lieuDuCombat());
    if (fond && !this.textures.exists(fond.cle)) this.load.image(fond.cle, adresse(fond.chemin));
    for (const unite of [...combat.equipe, ...combat.ennemis]) {
      if (this.textures.exists(unite.image)) continue;
      // Une image du registre (WebP ou PNG, Jorys 8) se charge telle quelle ; un ancien SVG, à la bonne taille.
      if (unite.image.endsWith('.svg')) this.load.svg(unite.image, adresse(unite.image), { width: taille, height: taille });
      else this.load.image(unite.image, adresse(unite.image));
    }
  }

  create() {
    if (!combatEnCours()) { this.revenir(); return; }
    this.largeur = ecran().largeur;
    this.hauteur = ecran().hauteur;
    this.cameras.main.setZoom(densite()).centerOn(this.largeur / 2, this.hauteur / 2);
    this.lieu = lieuDuCombat();
    this.dessinerLeTerrain();
    this.unites = new Map(); // cle → le dessin d'une unité (poserLUnite)
    this.piles = new Map(); // cle de la case → le texte « +n » de sa pile
    this.cadre = null;
    this.coups = monterLesCoups(this, reglages, () => combatEnCours()?.acceleration ?? 1);
    for (const unite of [...combatEnCours().equipe, ...combatEnCours().ennemis]) this.poserLUnite(unite);
    this.nom = this.texteDuKit(reglages().tailleDuNomPx).setOrigin(0.5, 0).setDepth(COUCHES.nom).setVisible(false);
    this.placerLesUnites(true);
    masquerLesBarres(RAISON);
    this.cartes = monterLesCartesDuCombat({ revenir: () => this.revenir(), delaiDuResultatMs: reglages().resultat.delaiMs });
    const arrets = [
      ecouter('coup_porte', (coup) => this.montrerLeCoup(coup)),
      ecouter('coup_esquive', ({ source, cible }) => this.coups.esquiver(this.unites.get(source), this.unites.get(cible), texte(ZONE, 'combat.esquive'))),
      ecouter('capacite_lancee', ({ uid }) => this.montrerLaCapacite(uid)),
      ecouter('ultime_lance', (ultime) => this.montrerLUltime(ultime)),
      ecouter('capacite_ennemie', (pouvoir) => this.montrerLaCapaciteEnnemie(pouvoir)),
    ];
    sceneOuverte = this;
    this.events.once('shutdown', () => {
      if (sceneOuverte === this) sceneOuverte = null;
      arrets.forEach((arreter) => arreter());
      this.cartes?.retirer();
      // Rien ne reste après la scène : ses objets partent avec elle, ses listes sont vidées.
      this.unites.clear();
      this.piles.clear();
      this.coups = null;
      this.nom = null;
      mettreEnPause(false);
      montrerLesBarres(RAISON);
    });
  }

  // L'écran a changé de taille : la scène se redessine sur la nouvelle largeur (le combat lui-même est à la guerre).
  redimensionner() {
    this.scene.restart({ retour: this.retour, apres: this.apres });
  }

  // ----- Terrain -----

  dessinerLeTerrain() {
    const fond = imageDuFond(this.lieu);
    if (fond && this.textures.exists(fond.cle)) { this.poserLeFond(fond.cle); return; }
    const g = this.add.graphics();
    const terrain = reglages().terrains[this.lieu] || reglages().terrains.route;
    this.decor = reglages().decor;
    this.hasard = hasardFixe(Object.keys(reglages().terrains).indexOf(this.lieu) + this.decor.graine);
    (DECORS[this.lieu] || DECORS.route)(this, g, terrain);
  }

  // L'image du fond couvre tout l'écran (recadrée au centre si les proportions diffèrent), derrière les combattants.
  poserLeFond(cle) {
    const image = this.add.image(this.largeur / 2, this.hauteur / 2, cle);
    image.setScale(Math.max(this.largeur / image.width, this.hauteur / image.height));
  }

  horizon() {
    return reglages().horizonPx;
  }

  // Un nombre tiré entre les deux bornes d'une paire [min, max] des données du décor.
  entre([min, max]) {
    return min + this.hasard() * (max - min);
  }

  ciel(g, c) {
    const [haut, bas] = c.ciel.map(couleur);
    g.fillGradientStyle(haut, haut, bas, bas, 1).fillRect(0, 0, this.largeur, this.horizon() + this.decor.debordPx);
  }

  sol(g, c) {
    const y = this.horizon();
    const d = this.decor.sol;
    g.fillGradientStyle(couleur(c.solLoin), couleur(c.solLoin), couleur(c.sol), couleur(c.sol), 1).fillRect(0, y, this.largeur, this.hauteur - y);
    for (let i = 0; i < d.taches; i++) {
      g.fillStyle(couleur(c.solFonce), d.opacite).fillEllipse(this.hasard() * this.largeur, y + d.ecartPx + this.hasard() * (this.hauteur - y), this.entre(d.largeurPx), this.entre(d.hauteurPx));
    }
  }

  // Le bord de la forêt : une rangée de cimes rondes par ton, sur l'horizon.
  foret(g, c) {
    const y = this.horizon();
    const d = this.decor.foret;
    c.foret.forEach((teinte, rang) => {
      g.fillStyle(couleur(teinte), 1);
      for (let x = d.departPx + rang * d.decalageParRangPx; x < this.largeur + d.finPx; x += this.entre(d.pasPx)) {
        const r = this.entre(d.rayonPx) - rang * d.rayonParRangPx;
        g.fillCircle(x, y - d.hautPx - rang * d.hautParRangPx + this.hasard() * d.ecartPx, r);
      }
    });
    g.fillStyle(couleur(c.foret[0]), 1).fillRect(0, y - d.bandeHautPx, this.largeur, d.bandeHauteurPx);
  }

  // Un chemin de terre qui traverse le champ, bords ondulés, où se tiennent les deux camps.
  chemin(g, c) {
    const { haut, bas } = this.bandeDuChamp();
    const d = this.decor.chemin;
    const milieu = (haut + bas) / 2 + d.descentePx;
    const demi = (bas - haut) * d.demiHauteur;
    const bord = (sens) => Array.from({ length: d.points }, (_, i) => ({
      x: (i * this.largeur) / (d.points - 1), y: milieu + sens * demi + Math.sin(i * d.frequence) * d.ondulationPx + sens * this.hasard() * d.bruitPx,
    }));
    const dessus = bord(-1);
    const dessous = bord(1).reverse();
    g.fillStyle(couleur(c.cheminBord), 1).fillPoints([...dessus.map((p) => ({ x: p.x, y: p.y - d.bordPx })), ...dessous.map((p) => ({ x: p.x, y: p.y + d.bordPx }))], true);
    g.fillStyle(couleur(c.chemin), 1).fillPoints([...dessus, ...dessous], true);
    for (let i = 0; i < d.cailloux; i++) {
      g.fillStyle(couleur(c.cheminBord), d.opaciteDesCailloux).fillCircle(this.hasard() * this.largeur, milieu + (this.hasard() - 0.5) * demi * d.etalement, this.entre(d.rayonDesCaillouxPx));
    }
  }

  rochers(g, c) {
    const { haut, bas } = this.bandeDuChamp();
    const d = this.decor.rochers;
    for (let i = 0; i < d.nombre; i++) {
      const x = this.hasard() * this.largeur;
      const y = this.hasard() < d.partDessus ? haut + this.entre(d.dessusPx) : bas + this.entre(d.dessousPx);
      const l = this.entre(d.taillePx);
      g.fillStyle(couleur(d.ombre), d.ombreOpacite).fillEllipse(x + d.ombreDecalagePx, y + l * d.ombreDescente, l * d.ombreLargeur, l * d.ombreHauteur);
      g.fillStyle(couleur(c.rocher), 1).fillEllipse(x, y, l, l * d.aplati);
      g.fillStyle(couleur(d.reflet), d.refletOpacite).fillEllipse(x - l * d.refletDecalage, y - l * d.refletDecalage, l * d.refletLargeur, l * d.refletHauteur);
    }
  }

  herbes(g, c) {
    const d = this.decor.herbes;
    g.lineStyle(d.epaisseurPx, couleur(c.herbe), 1);
    for (let i = 0; i < d.touffes; i++) {
      const x = this.hasard() * this.largeur;
      const y = this.horizon() + d.ecartPx + this.hasard() * (this.hauteur - this.horizon() - d.ecartPx);
      for (const decalage of d.brinsPx) g.lineBetween(x, y, x + decalage, y - this.entre(d.hauteurPx));
    }
  }

  tentes(g, c) {
    const d = this.decor.tentes;
    const y = this.horizon() + d.descentePx;
    const bas = y + d.basPx;
    for (const part of d.parts) {
      const x = part * this.largeur;
      g.fillStyle(couleur(c.tente), 1).fillTriangle(x - d.demiLargeurPx, bas, x + d.demiLargeurPx, bas, x, y - d.hauteurPx);
      g.fillStyle(couleur(c.toile), 1).fillTriangle(x - d.porteDemiLargeurPx, bas, x + d.porteDemiLargeurPx, bas, x, y - d.porteHauteurPx);
    }
    const p = this.decor.pieux;
    g.fillStyle(couleur(c.pieu), 1);
    for (let x = p.departPx; x < this.largeur * p.jusqua; x += p.pasPx) g.fillTriangle(x, bas, x + p.largeurPx, bas, x + p.largeurPx / 2, y - this.entre(p.hauteurPx));
  }

  // Les remparts au fond : un mur de pierre crénelé.
  mur(g, c) {
    const y = this.horizon();
    const d = this.decor.mur;
    g.fillStyle(couleur(c.murFonce), 1).fillRect(0, y - d.dessusPx, this.largeur, d.hauteurPx);
    for (let x = 0; x < this.largeur; x += d.creneauPasPx) g.fillStyle(couleur(c.murFonce), 1).fillRect(x, y - d.creneauHautPx, d.creneauLargeurPx, d.creneauHauteurPx);
    g.lineStyle(d.jointPx, couleur(c.mur), d.opaciteDesJoints);
    for (let rang = 0; rang < d.rangsDePierres; rang++) {
      for (let x = (rang % 2) * (d.pierreLargeurPx / 2); x < this.largeur; x += d.pierreLargeurPx) g.strokeRect(x, y - d.pierresHautPx + rang * d.pierreHauteurPx, d.pierreLargeurPx, d.pierreHauteurPx);
    }
  }

  torches(g, c) {
    const d = this.decor.torches;
    const y = this.horizon() - (this.lieu === 'donjon' ? d.hautAuDonjonPx : d.hautPx);
    for (const part of d.parts) {
      const x = part * this.largeur;
      g.fillStyle(couleur(c.flamme), d.opaciteDuHalo).fillCircle(x, y, d.haloPx);
      g.fillStyle(couleur(d.manche), 1).fillRect(x - d.mancheLargeurPx / 2, y, d.mancheLargeurPx, d.mancheHauteurPx);
      g.fillStyle(couleur(c.flamme), 1).fillTriangle(x - d.flammeDemiLargeurPx, y + d.flammeBasPx, x + d.flammeDemiLargeurPx, y + d.flammeBasPx, x, y - d.flammeHautPx);
    }
  }

  murDeDonjon(g, c) {
    const d = this.decor.donjon;
    g.fillStyle(couleur(c.mur), 1).fillRect(0, 0, this.largeur, this.horizon() + this.decor.debordPx);
    g.lineStyle(d.jointPx, couleur(c.joint), 1);
    for (let rang = 0; rang * d.pierreHauteurPx < this.horizon(); rang++) {
      for (let x = (rang % 2) * (d.pierreLargeurPx / 2); x < this.largeur; x += d.pierreLargeurPx) g.strokeRect(x, rang * d.pierreHauteurPx, d.pierreLargeurPx, d.pierreHauteurPx);
    }
  }

  dalles(g, c) {
    const y = this.horizon();
    const d = this.decor.donjon;
    g.fillStyle(couleur(c.sol), 1).fillRect(0, y, this.largeur, this.hauteur - y);
    g.lineStyle(d.jointPx, couleur(c.joint), 1);
    for (let ligne = y, h = d.premiereDallePx; ligne < this.hauteur; ligne += h, h += d.dalleEnPlusPx) g.lineBetween(0, ligne, this.largeur, ligne);
    for (let x = -this.largeur; x < this.largeur * 2; x += d.pasDesJointsPx) g.lineBetween(this.largeur / 2 + (x - this.largeur / 2) * d.perspective, y, x, this.hauteur);
  }

  murInterieur(g, c) {
    const d = this.decor.interieur;
    g.fillStyle(couleur(c.mur), 1).fillRect(0, 0, this.largeur, this.horizon() + this.decor.debordPx);
    g.fillStyle(couleur(c.poutre), 1);
    for (let x = d.poutreDepartPx; x < this.largeur; x += d.poutrePasPx) g.fillRect(x, 0, d.poutreLargeurPx, this.horizon());
    g.fillRect(0, this.horizon() - d.cornicheHautPx, this.largeur, d.cornicheHauteurPx);
  }

  plancher(g, c) {
    const y = this.horizon();
    const d = this.decor.interieur;
    g.fillStyle(couleur(c.sol), 1).fillRect(0, y, this.largeur, this.hauteur - y);
    g.lineStyle(d.jointPx, couleur(c.joint), 1);
    for (let ligne = y + d.premiereLattePx; ligne < this.hauteur; ligne += d.lattePasPx) g.lineBetween(0, ligne, this.largeur, ligne);
  }

  // ----- Les unités -----

  // La bande où se tiennent les unités : du haut de l'écran aux cartes (combat/places.js).
  bandeDuChamp() {
    return bandeDuChamp(reglages(), this.largeur, this.hauteur);
  }

  // Un texte au style du kit : la police des titres, clair, contour brun.
  texteDuKit(taillePx, teinte = reglages().texte.clair) {
    const { texte: t, unite: u } = reglages();
    return this.add.text(0, 0, '', { fontFamily: t.police, fontSize: `${taillePx}px`, fontStyle: 'bold', color: teinte, stroke: t.contour, strokeThickness: u.nomContourPx }).setResolution(densite());
  }

  // Le trait de l'unité (fleche, orbe) si elle tire au lieu de frapper : par sa capacité, son id ou son type (trait.sortes).
  traitDe(unite) {
    const { sortes } = reglages().trait;
    return sortes[unite.capacite] || sortes[unite.id] || sortes[unite.type] || null;
  }

  poserLUnite(unite) {
    const { taillePx, barre, unite: u } = reglages();
    const ombre = this.add.ellipse(0, 0, taillePx * u.ombreLargeur, taillePx * u.ombreHauteur, couleur(u.ombre), u.ombreOpacite).setDepth(COUCHES.ombre);
    const image = this.add.image(0, 0, unite.image).setDisplaySize(taillePx, taillePx);
    if (unite.cote === 'ennemi') image.setFlipX(true);
    // La barre de vie : un bord brun, un fond sombre, la vie qui vient de partir (claire), la vie qui reste.
    const bord = this.add.rectangle(0, 0, barre.largeurPx + barre.bordPx * 2, barre.hauteurPx + barre.bordPx * 2, couleur(barre.bord));
    const fond = this.add.rectangle(0, 0, barre.largeurPx, barre.hauteurPx, couleur(barre.fond));
    const retard = this.add.rectangle(0, 0, barre.largeurPx, barre.hauteurPx, couleur(barre.retard)).setOrigin(0, 0.5);
    const remplie = this.add.rectangle(0, 0, barre.largeurPx, barre.hauteurPx, couleur(unite.cote === 'equipe' ? barre.couleurEquipe : barre.couleurEnnemi)).setOrigin(0, 0.5);
    const barres = [bord, fond, retard, remplie];
    barres.forEach((morceau) => morceau.setDepth(COUCHES.barre));
    // phase : chacun respire à son rythme.
    const allure = nouvelleAllure({ phase: this.unites.size * reglages().mouvement.decalageDePhase });
    this.unites.set(unite.cle, {
      image, ombre, barres, nom: unite.nom, cote: unite.cote, trait: this.traitDe(unite), allure, x: 0, y: 0, pile: 0, vie: unite.vie, part: unite.vie / unite.vieMax,
      elan: { dx: 0, dy: 0, saut: 0 }, corps: { penche: 0 }, recul: { dx: 0 }, taille: { echelle: 1 }, chute: { part: 0 }, attendus: 0, sursisMs: 0, tombe: false, devant: false, teinte: false,
    });
  }

  // Chaque unité debout va à sa place (tout de suite au début ; en glissant après un échange dans Préparer ou quand un
  // combattant tombe : les suivants avancent). Les piles et le cadre de la caméra suivent.
  placerLesUnites(toutDeSuite = false) {
    const { places, piles } = placesDuChamp(combatEnCours(), reglages(), this.largeur, this.hauteur, COULOIRS);
    for (const [cle, { x, y, pile }] of places) {
      const dessin = this.unites.get(cle);
      if (!dessin) continue;
      dessin.pile = pile;
      if (dessin.vers?.x === x && dessin.vers?.y === y) continue;
      dessin.vers = { x, y };
      this.tweens.killTweensOf(dessin);
      if (toutDeSuite) Object.assign(dessin, { x, y });
      else this.tweens.add({ targets: dessin, x, y, duration: reglages().glissementMs, ease: 'Quad.easeInOut' });
    }
    this.montrerLesPiles(piles);
    this.cadrer(cadreDeLaMelee(places, reglages(), this.largeur, this.hauteur), toutDeSuite);
  }

  // Le nombre d'unités rangées derrière la dernière d'une case : « +n » au-dessus de la pile.
  montrerLesPiles(piles) {
    const { pile } = reglages().colonnes;
    for (const texteDeLaPile of this.piles.values()) texteDeLaPile.setVisible(false);
    for (const { cle, x, y, nombre } of piles) {
      if (!this.piles.has(cle)) this.piles.set(cle, this.texteDuKit(pile.taillePx).setOrigin(0.5, 1).setDepth(COUCHES.pile));
      this.piles.get(cle).setText(texte(ZONE, 'combat.pile', { n: nombre })).setPosition(x, y).setVisible(true);
    }
  }

  // La caméra va à son cadre (combat/places.js), en douceur après le début.
  cadrer(cadre, toutDeSuite) {
    if (toutDeSuite || !this.cadre) { this.cadre = cadre; return; }
    this.tweens.killTweensOf(this.cadre);
    this.tweens.add({ targets: this.cadre, ...cadre, duration: reglages().camera.dureeMs, ease: 'Sine.easeInOut' });
  }

  // Un point du champ, là où on le voit à l'écran (px de la maquette).
  versLEcran(x, y) {
    const { zoom } = this.cadre;
    return { x: (x - this.cadre.x) * zoom + this.largeur / 2, y: (y - this.cadre.y) * zoom + this.hauteur / 2 };
  }

  // Un point de l'écran (px de la maquette), dans le champ.
  versLeChamp(x, y) {
    const { zoom } = this.cadre;
    return { x: (x - this.largeur / 2) / zoom + this.cadre.x, y: (y - this.hauteur / 2) / zoom + this.cadre.y };
  }

  placesALEcran() {
    const taille = reglages().taillePx * this.cadre.zoom;
    return [...this.unites].map(([cle, dessin]) => ({ cle, ...this.versLEcran(dessin.x, dessin.y), taille }));
  }

  // ----- Les effets -----

  montrerLeCoup({ source, cible, cote, degats, critique }) {
    const attaquant = this.unites.get(source);
    this.coups.frapper(attaquant, this.unites.get(cible), { degats, cote, critique }, attaquant?.trait);
  }

  montrerLaCapacite(uid) {
    const unite = this.unites.get(uid);
    if (!unite) return;
    const { capacite, taillePx } = reglages();
    const cercle = this.add.circle(unite.x, unite.y, taillePx / 2, couleur(capacite.couleur), capacite.opacite).setStrokeStyle(capacite.contourPx, couleur(capacite.couleur)).setDepth(COUCHES.cercle);
    this.tweens.add({ targets: cercle, scale: capacite.grossissement, alpha: 0, duration: capacite.dureeMs, onComplete: () => cercle.destroy() });
  }

  // L'ultime (combat/coups.js) : son nom s'écrit en haut de la partie libre de l'écran, entre les deux camps.
  montrerLUltime({ uid, capacite: id }) {
    this.coups.ultime(this.unites.get(uid), texte('guerre', `capacite.${id}`), this.vueDuTitre());
  }

  // Là où s'écrit un titre : en haut de la partie libre de l'écran, entre les deux camps.
  vueDuTitre() {
    const r = reglages();
    const libre = { largeur: this.largeur - r.margeDroitePx, hauteur: this.hauteur - r.hauteurDesCartesPx };
    const milieu = this.versLeChamp(libre.largeur / 2, libre.hauteur / 2);
    const haut = this.versLeChamp(libre.largeur / 2, r.hautDuChampPx + r.ultime.tailleDuNomPx * 1.6).y;
    return { ...milieu, haut, largeur: libre.largeur, hauteur: this.hauteur, zoom: this.cadre.zoom };
  }

  // La capacité d'une faction vient de jouer (V3-JA3) : son mot, à la couleur de la faction.
  montrerLaCapaciteEnnemie({ cle, capacite }) {
    const unite = this.unites.get(cle);
    if (!unite) return;
    this.coups.mot(texte('guerre', `faction.effet.${capacite}`, { ennemi: unite.nom }), this.vueDuTitre(), reglages().motEnnemi.couleur);
  }

  // Un combattant, à chaque image : sa place, plus son élan et son recul ; il respire (mouvement.js), se penche pour
  // frapper, bascule et s'efface quand il tombe (après le dernier coup parti vers lui). Sa barre le suit sans sauter.
  dessiner(dessin, unite, deltaMs, r) {
    const { taillePx, barre, mouvement, chute, coup, colonnes } = r;
    const { image, ombre, barres, elan } = dessin;
    if (unite.vie > dessin.vie) this.coups.chiffre(dessin.x, dessin.y - taillePx * coup.chiffreHauteur, `+${Math.round(unite.vie - dessin.vie)}`, r.soin.couleur);
    dessin.vie = unite.vie;
    if (unite.vie > 0 && dessin.tombe) {
      this.tweens.killTweensOf(dessin.chute);
      Object.assign(dessin, { tombe: false, sursisMs: 0 });
      dessin.chute.part = 0;
    } else if (unite.vie <= 0 && !dessin.tombe) {
      dessin.sursisMs += deltaMs;
      if (dessin.attendus <= 0 || dessin.sursisMs > coup.elanMs + r.trait.dureeMs) { dessin.tombe = true; this.coups.tomber(dessin); }
    }
    const sens = dessin.cote === 'equipe' ? 1 : -1;
    const x = dessin.x + elan.dx + dessin.recul.dx;
    const y = dessin.y + elan.dy - elan.saut * coup.sautPx;
    const taille = taillePx * dessin.taille.echelle;
    const enPile = dessin.pile > 0;
    const cache = dessin.pile > colonnes.pile.visibles || (dessin.tombe && dessin.chute.part >= 1);
    if (dessin.tombe) {
      const part = dessin.chute.part;
      redresser(image, dessin.allure, taille);
      image.setAngle(-sens * chute.angleDegres * part).setPosition(x - sens * taillePx * 0.12 * part, y + taillePx * chute.descentePart * part)
        .setAlpha(part < chute.effaceApres ? 1 : 1 - (part - chute.effaceApres) / (1 - chute.effaceApres));
    } else {
      const penche = dessin.corps.penche >= 0 ? dessin.corps.penche * mouvement.penchementDegres : dessin.corps.penche * mouvement.reculDegres;
      bouger(image, dessin.allure, { taille, deltaMs, angleEnPlus: sens * penche, repos: mouvement });
      image.setPosition(x, y).setAlpha(1);
    }
    // Une unité rangée en pile est assombrie ; le blanc d'un impact la rend à sa teinte (dessin.teinte remis à null).
    if (dessin.teinte !== enPile) {
      if (enPile) image.setTint(couleur(colonnes.pile.teinte)); else image.clearTint();
      dessin.teinte = enPile;
    }
    image.setVisible(!cache).setDepth(dessin.devant ? COUCHES.devant : COUCHES.corps + dessin.y - dessin.pile);
    ombre.setVisible(!cache && !dessin.tombe).setPosition(x, dessin.y + elan.dy + taillePx * r.unite.ombreDescente);
    // La barre : la vie qui vient de partir reste claire un instant, puis rejoint la vie qui reste.
    const part = Math.max(0, unite.vie / unite.vieMax);
    dessin.part = part >= dessin.part ? part : dessin.part - (dessin.part - part) * Math.min(1, deltaMs / barre.retardMs);
    const montree = !dessin.tombe && !enPile && unite.vie > 0;
    const yDeLaBarre = dessin.y + elan.dy - taillePx / 2 - barre.ecartPx - barre.hauteurPx / 2;
    const [bord, fond, retard, remplie] = barres;
    for (const morceau of barres) morceau.setVisible(montree);
    if (!montree) return;
    bord.setPosition(x, yDeLaBarre);
    fond.setPosition(x, yDeLaBarre);
    retard.setPosition(x - barre.largeurPx / 2, yDeLaBarre).setScale(Math.max(0.001, dessin.part), 1);
    remplie.setPosition(x - barre.largeurPx / 2, yDeLaBarre).setScale(Math.max(0.001, part), 1);
  }

  // Le nom de la cible marquée, et d'elle seule : sous elle, ou au-dessus de sa barre quand les cartes le cacheraient.
  nommerLaCible(r) {
    const cle = this.cartes.cibleMarquee();
    const visee = cle ? this.unites.get(cle) : null;
    this.nom.setVisible(Boolean(visee && !visee.tombe));
    if (!this.nom.visible) return;
    if (this.nom.text !== visee.nom) this.nom.setText(visee.nom);
    const dessous = visee.y + r.taillePx / 2 + r.unite.nomEcartPx;
    const cacheParLesCartes = this.versLEcran(visee.x, dessous + this.nom.height).y > this.hauteur - r.hauteurDesCartesPx;
    const x = visee.x + visee.elan.dx + visee.recul.dx;
    if (cacheParLesCartes) this.nom.setOrigin(0.5, 1).setPosition(x, visee.y - r.taillePx / 2 - r.barre.ecartPx - r.barre.hauteurPx - r.barre.bordPx);
    else this.nom.setOrigin(0.5, 0).setPosition(x, dessous);
  }

  update(temps, delta) {
    const combat = combatEnCours();
    if (!combat || !this.coups) return;
    const r = reglages();
    const unites = [...combat.equipe, ...combat.ennemis];
    const debout = unites.reduce((n, unite) => n + (unite.vie > 0 ? 1 : 0), 0);
    this.coups.nouvelleImage();
    if (combat.enPreparation || this.preparation !== combat.enPreparation || this.debout !== debout) this.placerLesUnites();
    this.preparation = combat.enPreparation;
    this.debout = debout;
    this.cameras.main.setZoom(densite() * this.cadre.zoom).centerOn(this.cadre.x, this.cadre.y);
    for (const unite of unites) {
      const dessin = this.unites.get(unite.cle);
      if (dessin) this.dessiner(dessin, unite, delta, r);
    }
    this.cartes.mettreAJour();
    this.nommerLaCible(r);
  }

  // Continuer : le combat est oublié, on revient à la scène d'avant, puis ce qui doit suivre.
  revenir() {
    if (combatEnCours()?.issue) oublierLeCombat();
    const apres = this.apres;
    this.scene.start(this.retour);
    apres?.();
  }
}
