// Moule des donjons (document §3.4, B9 recommandation A) : une salle par étage du donjon de la guerre, empilées du bas
// vers le haut, reliées par une porte. Le personnage du joueur entre par le bas ; les ennemis de l'étage attendent devant
// la porte. Combattre : il marche jusqu'à la porte et le combat de l'étage s'ouvre dans la scène de combat, qui revient
// ici. Après un étage gagné, trois bonus au choix (HTML), puis il passe la porte et la caméra monte à la salle suivante.
// Au bout, ou en sortant, le résultat et Continuer, qui ramène à la ville (la caméra sur le donjon, au-delà des remparts :
// phase 7, mission Romain 3). Les règles (étages, bonus, butin)
// sont à la guerre (descenteEnCours, combattreLEtage, choisirBonus, sortirDuDonjon) ; ici, seulement le lieu et l'image.
// Le personnage regarde où il va et marche en douceur, les ennemis qui attendent respirent (mission Jorys 8, mouvement.js).
// Réglages : data/socle/rendu, clé donjon.

import { ecouter, lireDonnees, texte } from '../noyau/noyau.js';
import { nomDeRessource } from '../economie/economie.js';
import { creer, surTap } from '../interface/interface.js';
import { choisirBonus, combattreLEtage, descenteEnCours, etagesDuDonjon, etapesDeLaCarte, imageDuCombattant, imagesDuPersonnage, membre, oublierLaDescente, sortirDuDonjon } from '../../guerre/guerre.js';
import { CLE_COMBAT, CLE_DONJON, CLE_VUE_VILLE, chargerUneImage, densite } from './jeu.js';
import { directionsDuPersonnage } from './personnage.js';
import { bouger, directionsChargees, nouvelleAllure, orienter, imagesDesDirections } from './mouvement.js';
import { ecran, selonLEcran } from './format.js';
import { PALETTE } from './palette.js';
import { chargerLeStyleDesScenes } from './sceneHtml.js';

const ZONE = 'socle/rendu';
const CLE_DU_PERSONNAGE = 'personnage-du-donjon';
const EVENEMENTS = ['donjon_bonus_choisi', 'donjon_termine', 'donjon_etage_gagne'];
const POUR_CENT = 100;

function reglages() {
  return selonLEcran(lireDonnees(ZONE).donjon);
}

// La largeur des salles : l'écran du moment, moins la colonne des boutons à droite (margeDroitePx). Les salles sont
// centrées sur x = 0, et la caméra met ce milieu au centre de la place libre : quand l'écran change de taille, seules
// les salles et les ennemis se redessinent, le personnage et sa marche ne bougent pas.
function largeurDesSalles() {
  return ecran().largeur - reglages().margeDroitePx;
}

// Le x du monde que la caméra met au centre de l'écran : ainsi x = 0 tombe au milieu de la place libre, à gauche de la
// colonne des boutons (margeDroitePx), quelle que soit la largeur de l'écran.
function milieuDeLaCamera() {
  return reglages().margeDroitePx / 2;
}

// La clé de l'image d'un ennemi dans la scène ; l'image vient du registre (imageDuCombattant de la guerre).
function imageDeLEnnemi(id) {
  return `ennemi-${id}`;
}

function texteDuLot(lot) {
  return Object.entries(lot).filter(([, n]) => n > 0).map(([id, n]) => `${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

export class SceneDuDonjon extends Phaser.Scene {
  constructor() {
    super(CLE_DONJON);
  }

  init({ retour }) {
    if (retour) this.retour = retour;
    this.retour = this.retour || CLE_VUE_VILLE;
    this.enMarche = false;
  }

  preload() {
    if (!descenteEnCours()) return;
    const taille = Math.ceil(reglages().tailleEnnemiPx * densite());
    this.directions = directionsDuPersonnage(CLE_DU_PERSONNAGE, imagesDuPersonnage());
    for (const [cle, chemin] of Object.entries(imagesDesDirections(this.directions))) chargerUneImage(this, cle, chemin, taille);
    for (const etage of etagesDuDonjon()) for (const { id } of etage.ennemis) chargerUneImage(this, imageDeLEnnemi(id), imageDuCombattant('ennemi', id), taille);
  }

  create() {
    if (!descenteEnCours()) { this.scene.start(this.retour); return; }
    this.nombre = etagesDuDonjon().length;
    this.cameras.main.setZoom(densite()).setBackgroundColor(PALETTE.encre);
    this.salles = this.add.container(0, 0);
    this.dessinerLesSalles();
    this.ennemis = this.add.container(0, 0);
    this.personnage = this.add.image(0, 0, this.directions.face.cle).setDisplaySize(reglages().taillePersonnagePx, reglages().taillePersonnagePx);
    this.directions = directionsChargees(this, this.directions);
    this.allure = nouvelleAllure();
    this.avant = { x: 0, y: 0 };
    this.placerSansBouger();
    chargerLeStyleDesScenes();
    this.html = creer('div.scene-html');
    document.getElementById('interface').append(this.html);
    const arrets = EVENEMENTS.map((nom) => ecouter(nom, () => this.rafraichir()));
    this.events.once('shutdown', () => { arrets.forEach((arreter) => arreter()); this.html.remove(); });
    this.rafraichir();
  }

  // Le haut d'une salle (la première en bas).
  hautDeLaSalle(etage) {
    const { margeHautPx, hauteurSallePx } = reglages();
    return margeHautPx + (this.nombre - 1 - etage) * hauteurSallePx;
  }

  // Le personnage se tient toujours au milieu de la salle (x = 0).
  pointDeLaSalle(etage, position) {
    const { hauteurSallePx, murPx } = reglages();
    const haut = this.hautDeLaSalle(etage);
    const y = position === 'porte' ? haut + murPx * 2 + reglages().tailleEnnemiPx : haut + hauteurSallePx - murPx * 2 - reglages().taillePersonnagePx / 2;
    return { x: 0, y };
  }

  // Les salles, à la largeur du moment, dans leur calque (sous les ennemis et le personnage).
  dessinerLesSalles() {
    const { hauteurSallePx, murPx, largeurPortePx, margeCotePx } = reglages();
    const largeur = largeurDesSalles();
    const gauche = -largeur / 2 + margeCotePx;
    this.salles.removeAll(true);
    const g = this.add.graphics();
    this.salles.add(g);
    for (let etage = 0; etage < this.nombre; etage += 1) {
      const haut = this.hautDeLaSalle(etage);
      g.fillStyle(PALETTE.mur, 1).fillRect(gauche, haut, largeur - 2 * margeCotePx, hauteurSallePx);
      g.fillStyle(PALETTE.centre, 1).fillRect(gauche + murPx, haut + murPx, largeur - 2 * (margeCotePx + murPx), hauteurSallePx - 2 * murPx);
      g.fillStyle(PALETTE.encre, 1).fillRect(-largeurPortePx / 2, haut - murPx, largeurPortePx, murPx * 3);
      this.salles.add(this.add.text(gauche + murPx + 6, haut + murPx + 4, texte(ZONE, 'donjon.etage', { n: etage + 1 }), {
        fontFamily: 'sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#2B1A33',
      }).setResolution(densite()));
    }
  }

  // L'écran a changé de taille : les salles et les ennemis prennent la nouvelle largeur, la caméra garde sa hauteur.
  redimensionner() {
    if (!descenteEnCours()) return;
    this.cameras.main.setZoom(densite()).centerOn(milieuDeLaCamera(), this.cameras.main.midPoint.y);
    this.dessinerLesSalles();
    this.poserLesEnnemis();
  }

  // Les ennemis de l'étage en cours attendent devant la porte, tant que la salle n'est pas gagnée.
  poserLesEnnemis() {
    this.ennemis.removeAll(true);
    const d = descenteEnCours();
    if (!d || d.phase !== 'salle' || d.etage >= this.nombre) return;
    const groupes = etagesDuDonjon()[d.etage].ennemis.flatMap(({ id, nombre }) => Array.from({ length: Math.min(nombre, reglages().ennemisMax) }, () => id));
    const { tailleEnnemiPx } = reglages();
    const largeur = largeurDesSalles();
    const { y } = this.pointDeLaSalle(d.etage, 'porte');
    groupes.forEach((id, i) => {
      const x = ((i + 1) * largeur) / (groupes.length + 1) - largeur / 2;
      const image = this.add.image(x, y - tailleEnnemiPx / 2, imageDeLEnnemi(id)).setDisplaySize(tailleEnnemiPx, tailleEnnemiPx).setFlipX(true);
      this.ennemis.add(image.setData('allure', nouvelleAllure({ phase: i + 1 })));
    });
  }

  // Où se tient le personnage selon la phase : au bas de la salle à combattre, ou devant la porte de la salle gagnée.
  positionVoulue() {
    const d = descenteEnCours();
    const etage = Math.min(d.etage, this.nombre - 1);
    const devantLaPorte = d.phase === 'choix' || (d.phase === 'termine' && d.issue === 'victoire');
    return this.pointDeLaSalle(etage, devantLaPorte ? 'porte' : 'bas');
  }

  placerSansBouger() {
    const { x, y } = this.positionVoulue();
    this.personnage.setPosition(x, y);
    this.avant = { x, y };
    this.cameras.main.centerOn(milieuDeLaCamera(), y - reglages().decalageCameraPx);
  }

  marcherVers({ x, y }, auBout) {
    const { dureeMarcheMs, decalageCameraPx } = reglages();
    this.tweens.add({ targets: this.personnage, x, y, duration: dureeMarcheMs, ease: 'Sine.easeInOut', onComplete: auBout });
    this.cameras.main.pan(milieuDeLaCamera(), y - decalageCameraPx, dureeMarcheMs, 'Sine.easeInOut');
  }

  // ----- HTML par-dessus : titre, équipe, puis Combattre, les bonus ou le résultat -----

  titre(d) {
    const nom = etapesDeLaCarte().find((etape) => etape.numero === d.etape)?.nom || '';
    return texte(ZONE, 'donjon.titre', { nom, n: Math.min(d.etage + 1, this.nombre), total: this.nombre });
  }

  ligneDeLEquipe(d) {
    const vies = d.uids.map((uid) => texte(ZONE, 'donjon.vie', { nom: (membre(uid)?.nom || '').split(' ')[0], n: Math.round(POUR_CENT * (d.vies[uid] ?? 1)) })).join(' · ');
    const bonus = d.bonus.map((id) => texte('guerre', `bonus.${id}.nom`)).join(', ');
    return bonus ? `${vies}\n${texte(ZONE, 'donjon.bonus', { liste: bonus })}` : vies;
  }

  bouton(cle, action, classe = '') {
    const element = creer(`button.bouton.scene-bouton${classe}`, { type: 'button', texte: texte(ZONE, cle) });
    surTap(element, action);
    return element;
  }

  piedDeLaSalle() {
    return [creer('div.scene-boutons', {}, [this.bouton('donjon.combattre', () => this.combattre()), this.bouton('donjon.sortir', sortirDuDonjon, '.scene-secondaire')])];
  }

  piedDuChoix(d) {
    const cartes = d.propositions.map((id) => {
      const carte = creer('button.scene-carte', { type: 'button' }, [
        creer('span.scene-carte-nom', { texte: texte('guerre', `bonus.${id}.nom`) }),
        creer('span.scene-carte-texte', { texte: texte('guerre', `bonus.${id}.texte`) }),
      ]);
      surTap(carte, () => this.choisir(id));
      return carte;
    });
    return [creer('div.scene-carte-liste', {}, [creer('p.scene-detail', { texte: texte(ZONE, 'donjon.choisir') }), creer('div.scene-cartes', {}, cartes)])];
  }

  piedDeLaFin(d) {
    const lot = texteDuLot(d.butin || {});
    return [creer(`div.scene-resultat.scene-${d.issue === 'victoire' ? 'victoire' : 'fuite'}`, {}, [
      creer('p.scene-issue', { texte: texte(ZONE, `donjon.${d.issue}`) }),
      creer('p.scene-detail', { texte: lot ? texte(ZONE, 'combat.butin', { lot }) : texte(ZONE, 'combat.rien') }),
      this.bouton('combat.continuer', () => this.quitter()),
    ])];
  }

  rafraichir() {
    const d = descenteEnCours();
    if (!d || this.enMarche) return;
    this.poserLesEnnemis();
    const pied = { salle: () => this.piedDeLaSalle(), choix: () => this.piedDuChoix(d), termine: () => this.piedDeLaFin(d) }[d.phase]();
    const equipe = creer('p.scene-equipe', { texte: this.ligneDeLEquipe(d) });
    equipe.style.whiteSpace = 'pre-line';
    this.html.replaceChildren(creer('h2.scene-titre', { texte: this.titre(d) }), equipe, creer('div.scene-pied', {}, pied));
  }

  // Le personnage marche jusqu'à la porte, puis le combat de l'étage s'ouvre ; il revient ici à la fin.
  combattre() {
    if (this.enMarche) return;
    this.enMarche = true;
    this.html.replaceChildren();
    this.marcherVers(this.pointDeLaSalle(descenteEnCours().etage, 'porte'), () => {
      this.enMarche = false;
      if (!combattreLEtage()) { this.rafraichir(); return; }
      this.scene.start(CLE_COMBAT, { retour: CLE_DONJON, fond: 'donjon' });
    });
  }

  // Un bonus choisi : le personnage passe la porte et monte à la salle suivante.
  choisir(id) {
    if (this.enMarche || !choisirBonus(id)) return;
    this.enMarche = true;
    this.html.replaceChildren();
    this.marcherVers(this.positionVoulue(), () => { this.enMarche = false; this.rafraichir(); });
  }

  quitter() {
    oublierLaDescente();
    this.scene.start(this.retour);
  }

  // Le mouvement doux (mouvement.js) : le personnage regarde où il va et fait un pas tous les pasMs tant qu'il marche
  // (sa marche est un glissement), sinon il respire ; les ennemis qui attendent respirent.
  update(temps, delta) {
    if (!this.personnage?.active) return;
    const { taillePersonnagePx, tailleEnnemiPx, pasMs } = reglages();
    const dx = this.personnage.x - this.avant.x;
    const dy = this.personnage.y - this.avant.y;
    this.avant = { x: this.personnage.x, y: this.personnage.y };
    orienter(this.personnage, this.directions, this.allure, { dx, dy, deltaMs: delta });
    bouger(this.personnage, this.allure, { taille: taillePersonnagePx, deltaMs: delta, pas: dx || dy ? delta / pasMs : 0 });
    for (const ennemi of this.ennemis.list) bouger(ennemi, ennemi.getData('allure'), { taille: tailleEnnemiPx, deltaMs: delta });
  }
}
