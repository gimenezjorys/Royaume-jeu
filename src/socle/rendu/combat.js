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

import { ecouter, lireDonnees, texte } from '../noyau/noyau.js';
import {
  COULOIRS, combatEnCours, lieuDuCombat, masquerLesBarres, mettreEnPause, montrerLesBarres, monterLesCartesDuCombat, oublierLeCombat,
} from '../../guerre/guerre.js';
import { CLE_COMBAT, CLE_VUE_VILLE, adresse, densite } from './jeu.js';
import { ecran, selonLEcran } from './format.js';
import { PALETTE } from './palette.js';
import { imageDe } from '../effets/effets.js';
import { bouger, nouvelleAllure, redresser } from './mouvement.js';

const ZONE = 'socle/rendu';
const BLANC = '#FFF7EA';
const ENCRE = '#2B1A33';
const RAISON = 'combat';
// L'ordre des couches au-dessus des combattants : le cercle d'un ultime, les chiffres, le nom de l'ultime.
const COUCHES = { cercle: 9, chiffre: 10, nom: 11 };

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

// Où la scène pose chaque unité du combat en cours, en px de la maquette : [{ cle, x, y, taille }] ; vide hors combat.
// La guerre y pose ses zones à toucher (la marque de la cible).
export function placesDuCombat() {
  if (!sceneOuverte || !combatEnCours()) return [];
  const { taillePx } = reglages();
  return [...sceneOuverte.places()].map(([cle, { x, y }]) => ({ cle, x, y, taille: taillePx }));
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
    this.unites = new Map(); // cle → { image, ombre, remplie, fond, nom, x, y, cote, vie }
    for (const unite of [...combatEnCours().equipe, ...combatEnCours().ennemis]) this.poserLUnite(unite);
    this.placerLesUnites(true);
    masquerLesBarres(RAISON);
    this.cartes = monterLesCartesDuCombat({ revenir: () => this.revenir() });
    const arrets = [
      ecouter('coup_porte', (coup) => this.montrerLeCoup(coup)),
      ecouter('capacite_lancee', ({ uid }) => this.montrerLaCapacite(uid)),
      ecouter('ultime_lance', (ultime) => this.montrerLUltime(ultime)),
    ];
    sceneOuverte = this;
    this.events.once('shutdown', () => {
      if (sceneOuverte === this) sceneOuverte = null;
      arrets.forEach((arreter) => arreter());
      this.cartes?.retirer();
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

  // La bande où se tiennent les unités : sous la barre du haut, au-dessus des cartes.
  bandeDuChamp() {
    const { hautDuChampPx, hauteurDesCartesPx, taillePx } = reglages();
    return { haut: hautDuChampPx + taillePx / 2, bas: this.hauteur - hauteurDesCartesPx - taillePx / 2 };
  }

  poserLUnite(unite) {
    const { taillePx, barre, unite: u } = reglages();
    const ombre = this.add.ellipse(0, 0, taillePx * u.ombreLargeur, taillePx * u.ombreHauteur, couleur(u.ombre), u.ombreOpacite);
    const image = this.add.image(0, 0, unite.image).setDisplaySize(taillePx, taillePx);
    if (unite.cote === 'ennemi') image.setFlipX(true);
    const fond = this.add.rectangle(0, 0, barre.largeurPx, barre.hauteurPx, PALETTE.encre).setStrokeStyle(barre.bordPx, PALETTE.encre);
    const remplie = this.add.rectangle(0, 0, barre.largeurPx, barre.hauteurPx - barre.bordPx, couleur(unite.cote === 'equipe' ? barre.couleurEquipe : barre.couleurEnnemi)).setOrigin(0, 0.5);
    const nom = unite.cote === 'ennemi' ? this.add.text(0, 0, unite.nom, {
      fontFamily: 'sans-serif', fontSize: `${reglages().tailleDuNomPx}px`, fontStyle: 'bold', color: BLANC, stroke: ENCRE, strokeThickness: u.nomContourPx,
    }).setOrigin(0.5, 0).setResolution(densite()) : null;
    // phase : chacun respire à son rythme ; penche : de -1 (recule) à 1 (se penche pour frapper).
    const allure = nouvelleAllure({ phase: this.unites.size * reglages().mouvement.decalageDePhase });
    this.unites.set(unite.cle, { image, ombre, fond, remplie, nom, x: 0, y: 0, cote: unite.cote, vie: unite.vie, allure, penche: 0 });
  }

  // Les places (V1, mission A1, zone prêtée : positions seulement) : chaque couloir (haut, milieu, bas : unite.couloir)
  // a sa hauteur, du haut au bas du champ. Notre ligne avant près du centre, l'arrière derrière elle ; les ennemis face
  // à nous, leur avant près du centre. Plusieurs dans une case : en colonnes de pas, une sur deux décalée de decalagePx.
  places() {
    const combat = combatEnCours();
    const { colonnes } = reglages();
    const { haut, bas } = this.bandeDuChamp();
    const resultat = new Map();
    const hauteurDu = (couloir) => haut + ((bas - haut) * Math.max(0, COULOIRS.indexOf(couloir))) / (COULOIRS.length - 1);
    const poser = (unites, xDeDepart, sens) => {
      const parCase = (u) => unites.filter((v) => v.ligne === u.ligne && v.couloir === u.couloir);
      const devant = unites.filter((u) => u.ligne !== 'arriere');
      const profondeur = Math.max(1, ...devant.map((u) => parCase(u).length));
      for (const unite of unites) {
        const rang = parCase(unite).indexOf(unite);
        const depart = unite.ligne === 'arriere' ? xDeDepart + sens * (profondeur * colonnes.pas + (colonnes.ecartDesLignes || 0)) : xDeDepart;
        const x = (depart + sens * rang * colonnes.pas) * this.largeur;
        resultat.set(unite.cle, { x, y: hauteurDu(unite.couloir) + (rang % 2 ? colonnes.decalagePx : 0) });
      }
    };
    poser(combat.equipe, colonnes.avant, -1);
    poser(combat.ennemis, colonnes.ennemis, 1);
    return resultat;
  }

  // Chaque unité va à sa place (tout de suite au début ; en glissant après un échange dans Préparer).
  placerLesUnites(toutDeSuite = false) {
    const { taillePx, barre, unite } = reglages();
    for (const [cle, { x, y }] of this.places()) {
      const dessin = this.unites.get(cle);
      if (!dessin || (dessin.x === x && dessin.y === y)) continue;
      dessin.x = x;
      dessin.y = y;
      const morceaux = [
        [dessin.image, x, y], [dessin.ombre, x, y + taillePx * unite.ombreDescente], [dessin.fond, x, y - taillePx / 2 - barre.ecartPx],
        [dessin.remplie, x - barre.largeurPx / 2, y - taillePx / 2 - barre.ecartPx], [dessin.nom, x, y + taillePx / 2 + unite.nomEcartPx],
      ].filter(([objet]) => objet);
      for (const [objet, ox, oy] of morceaux) {
        if (toutDeSuite) objet.setPosition(ox, oy);
        else this.tweens.add({ targets: objet, x: ox, y: oy, duration: reglages().glissementMs, ease: 'Quad.easeInOut' });
      }
    }
  }

  // ----- Les effets -----

  chiffre(x, y, valeur, teinte, taille = reglages().coup.tailleDuChiffrePx) {
    const { coup } = reglages();
    const objet = this.add.text(x, y, valeur, {
      fontFamily: 'sans-serif', fontSize: `${taille}px`, fontStyle: 'bold', color: teinte, stroke: ENCRE, strokeThickness: coup.chiffreContourPx,
    }).setOrigin(0.5).setResolution(densite()).setDepth(COUCHES.chiffre);
    this.tweens.add({ targets: objet, y: y - coup.monteePx, alpha: 0, duration: coup.dureeDuChiffreMs, ease: 'Cubic.easeOut', onComplete: () => objet.destroy() });
  }

  montrerLeCoup({ source, cible, cote, degats }) {
    const touchee = this.unites.get(cible);
    const attaquant = this.unites.get(source);
    const { coup, taillePx } = reglages();
    if (attaquant) {
      const sens = attaquant.cote === 'equipe' ? 1 : -1;
      this.tweens.add({ targets: attaquant.image, x: attaquant.x + sens * coup.elanPx, duration: coup.dureeMs, yoyo: true, ease: 'Quad.easeOut' });
      this.pencher(attaquant, 1);
    }
    if (!touchee) return;
    this.pencher(touchee, -1);
    touchee.image.setTintFill(0xffffff);
    this.time.delayedCall(coup.dureeMs, () => touchee.image.active && touchee.image.clearTint());
    const decalage = (Math.random() - 0.5) * taillePx * coup.chiffreEtalement;
    this.chiffre(touchee.x + decalage, touchee.y - taillePx * coup.chiffreHauteur, `-${degats}`, cote === 'equipe' ? coup.couleurRecu : coup.couleurDonne);
  }

  // Le penchement d'un coup : il monte puis redescend en douceur (yoyo), sur la durée d'un coup.
  pencher(dessin, vers) {
    this.tweens.killTweensOf(dessin);
    this.tweens.add({ targets: dessin, penche: vers, duration: reglages().coup.dureeMs, yoyo: true, ease: 'Sine.easeInOut' });
  }

  // Le mouvement doux d'un combattant, à chaque image (mouvement.js) : il respire au repos, plus le penchement d'un coup,
  // tourné vers l'adversaire. Le rebond passe par l'origine de l'image : sa place (x, y) reste celle des glissements.
  bouger(dessin, tombe, deltaMs) {
    const { taillePx, mouvement } = reglages();
    if (tombe) { redresser(dessin.image, dessin.allure, taillePx); return; }
    const sens = dessin.cote === 'equipe' ? 1 : -1;
    const penche = dessin.penche >= 0 ? dessin.penche * mouvement.penchementDegres : dessin.penche * mouvement.reculDegres;
    bouger(dessin.image, dessin.allure, { taille: taillePx, deltaMs, angleEnPlus: sens * penche, repos: mouvement });
  }

  montrerLaCapacite(uid) {
    const unite = this.unites.get(uid);
    if (!unite) return;
    const { capacite, taillePx } = reglages();
    const cercle = this.add.circle(unite.x, unite.y, taillePx / 2, couleur(capacite.couleur), capacite.opacite).setStrokeStyle(capacite.contourPx, couleur(capacite.couleur));
    this.tweens.add({ targets: cercle, scale: capacite.grossissement, alpha: 0, duration: capacite.dureeMs, onComplete: () => cercle.destroy() });
  }

  // L'ultime : un éclair sur tout l'écran, une légère secousse, un grand cercle et son nom au centre du champ.
  montrerLUltime({ uid, capacite: id }) {
    const unite = this.unites.get(uid);
    const { ultime, taillePx } = reglages();
    const camera = this.cameras.main;
    camera.flash(ultime.flashMs, ...ultime.eclair);
    camera.shake(ultime.secousseMs, ultime.secousseForce);
    if (unite) {
      const cercle = this.add.circle(unite.x, unite.y, taillePx / 2, couleur(ultime.couleur), ultime.opacite).setStrokeStyle(ultime.contourPx, couleur(ultime.couleur)).setDepth(COUCHES.cercle);
      this.tweens.add({ targets: cercle, scale: ultime.grossissement, alpha: 0, duration: ultime.dureeMs, onComplete: () => cercle.destroy() });
    }
    const { haut } = this.bandeDuChamp();
    const nom = this.add.text(this.largeur / 2, haut, texte('guerre', `capacite.${id}`), {
      fontFamily: 'Cinzel, Georgia, serif', fontSize: `${ultime.tailleDuNomPx}px`, fontStyle: 'bold', color: ultime.couleurDuNom, stroke: ultime.contourDuNom, strokeThickness: ultime.contourDuNomPx,
    }).setOrigin(0.5).setResolution(densite()).setDepth(COUCHES.nom).setScale(ultime.nomDepart);
    this.tweens.add({ targets: nom, scale: 1, duration: ultime.nomApparitionMs, ease: 'Back.easeOut' });
    const reste = ultime.dureeMs * ultime.nomResteAvant;
    this.tweens.add({ targets: nom, alpha: 0, y: haut - ultime.nomMonteePx, delay: reste, duration: ultime.dureeMs - reste, onComplete: () => nom.destroy() });
  }

  update(temps, delta) {
    const combat = combatEnCours();
    if (!combat) return;
    if (combat.enPreparation || this.preparation !== combat.enPreparation) this.placerLesUnites();
    this.preparation = combat.enPreparation;
    const { largeurPx } = reglages().barre;
    for (const unite of [...combat.equipe, ...combat.ennemis]) {
      const dessin = this.unites.get(unite.cle);
      if (!dessin) continue;
      if (unite.vie > dessin.vie) this.chiffre(dessin.x, dessin.y - reglages().taillePx * reglages().coup.chiffreHauteur, `+${Math.round(unite.vie - dessin.vie)}`, reglages().soin.couleur);
      dessin.vie = unite.vie;
      dessin.remplie.width = Math.max(0, (largeurPx * unite.vie) / unite.vieMax);
      const tombe = unite.vie <= 0;
      dessin.image.setAlpha(tombe ? reglages().opaciteTombe : 1);
      this.bouger(dessin, tombe, delta);
      dessin.ombre.setVisible(!tombe);
      dessin.fond.setVisible(!tombe);
      dessin.remplie.setVisible(!tombe);
    }
    this.cartes.mettreAJour();
  }

  // Continuer : le combat est oublié, on revient à la scène d'avant, puis ce qui doit suivre.
  revenir() {
    if (combatEnCours()?.issue) oublierLeCombat();
    const apres = this.apres;
    this.scene.start(this.retour);
    apres?.();
  }
}
