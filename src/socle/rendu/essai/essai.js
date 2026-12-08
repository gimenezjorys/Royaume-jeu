// Essai Phaser (phase 0, mission 3 de Romain) : une vue ville au tap et un intérieur où le personnage se déplace,
// en écran vertical. Rien du vrai jeu : on vérifie seulement que Phaser convient.
// Chiffres : data/socle/rendu/equilibrage.json. Textes : data/socle/rendu/textes.fr.json.

const RACINE = '../../../../';
const PALETTE = { encre: 0x2b1a33, herbe: 0x7fb069, sol: 0xc8a070, ruine: 0x8a8f94, personnage: 0xffd166, poste: 0xb86b3c };

let reglages = null;
let textes = null;

// Lit un texte affiché, avec ses variables entre accolades.
function texte(cle, variables = {}) {
  return (textes[cle] || cle).replace(/\{(\w+)\}/g, (_, nom) => variables[nom] ?? '');
}

function styleTexte(taille) {
  return { fontFamily: 'Cinzel, Georgia, serif', fontStyle: '700', fontSize: `${taille}px`, color: '#F4E7C5', stroke: '#3A2414', strokeThickness: 4 };
}

// Vue ville : les emplacements sur une grille, le manoir au milieu, les ruines en gris. Un tap ouvre l'intérieur.
class VueVille extends Phaser.Scene {
  constructor() { super('vue-ville'); }

  preload() {
    this.load.svg('batiment', RACINE + 'assets/socle/effets/exemple-batiment.svg', { width: 120, height: 120 });
  }

  create() {
    const { largeur, hauteur } = reglages.ecran;
    this.add.rectangle(largeur / 2, hauteur / 2, largeur, hauteur, PALETTE.herbe);
    this.add.text(largeur / 2, 40, texte('essai.titre'), styleTexte(20)).setOrigin(0.5);
    for (const emplacement of reglages.ville.emplacements) this.poserEmplacement(emplacement);
  }

  poserEmplacement(emplacement) {
    const taille = reglages.ville.casePx;
    const origineX = (reglages.ecran.largeur - taille * 3) / 2 + taille / 2;
    const origineY = 160;
    const x = origineX + emplacement.colonne * taille;
    const y = origineY + emplacement.ligne * taille;
    const image = this.add.image(x, y, 'batiment').setDisplaySize(taille, taille).setInteractive();
    if (emplacement.ruine) image.setTint(PALETTE.ruine);
    const nom = emplacement.ruine ? texte('essai.ruine') : texte(`essai.nom.${emplacement.id}`);
    this.add.text(x, y + taille / 2, nom, styleTexte(14)).setOrigin(0.5, 0);
    image.on('pointerup', () => this.scene.start('interieur', { id: emplacement.id }));
  }
}

// Intérieur : une grille de cases, un poste, le personnage. Un tap sur une case le fait marcher jusque-là.
class Interieur extends Phaser.Scene {
  constructor() { super('interieur'); }

  create(donnees) {
    const { largeur, hauteur } = reglages.ecran;
    const { casePx, colonnes, lignes } = reglages.interieur;
    this.origineX = (largeur - casePx * colonnes) / 2;
    this.origineY = 120;
    this.add.rectangle(largeur / 2, hauteur / 2, largeur, hauteur, PALETTE.sol);
    this.dessinerGrille(casePx, colonnes, lignes);
    this.add.text(largeur / 2, 40, texte(`essai.nom.${donnees.id}`), styleTexte(22)).setOrigin(0.5);
    this.add.text(largeur / 2, 76, texte('essai.interieur'), styleTexte(14)).setOrigin(0.5);
    this.add.rectangle(...this.centreDeCase(colonnes - 2, 1), casePx * 0.8, casePx * 0.8, PALETTE.poste).setStrokeStyle(3, PALETTE.encre);
    this.personnage = this.add.circle(...this.centreDeCase(Math.floor(colonnes / 2), lignes - 2), casePx * 0.35, PALETTE.personnage).setStrokeStyle(3, PALETTE.encre);
    this.poserBoutonRetour(largeur, hauteur);
    this.input.on('pointerup', (pointeur) => this.marcherVers(pointeur.worldX, pointeur.worldY));
  }

  dessinerGrille(casePx, colonnes, lignes) {
    const graphique = this.add.graphics({ lineStyle: { width: 1, color: PALETTE.encre, alpha: 0.25 } });
    for (let c = 0; c <= colonnes; c++) graphique.lineBetween(this.origineX + c * casePx, this.origineY, this.origineX + c * casePx, this.origineY + lignes * casePx);
    for (let l = 0; l <= lignes; l++) graphique.lineBetween(this.origineX, this.origineY + l * casePx, this.origineX + colonnes * casePx, this.origineY + l * casePx);
  }

  centreDeCase(colonne, ligne) {
    const { casePx } = reglages.interieur;
    return [this.origineX + (colonne + 0.5) * casePx, this.origineY + (ligne + 0.5) * casePx];
  }

  // Convertit un point touché en case ; renvoie null hors de la grille.
  caseTouchee(x, y) {
    const { casePx, colonnes, lignes } = reglages.interieur;
    const colonne = Math.floor((x - this.origineX) / casePx);
    const ligne = Math.floor((y - this.origineY) / casePx);
    if (colonne < 0 || ligne < 0 || colonne >= colonnes || ligne >= lignes) return null;
    return { colonne, ligne };
  }

  marcherVers(x, y) {
    const cible = this.caseTouchee(x, y);
    if (!cible) return;
    const [cibleX, cibleY] = this.centreDeCase(cible.colonne, cible.ligne);
    const distance = Phaser.Math.Distance.Between(this.personnage.x, this.personnage.y, cibleX, cibleY);
    const duree = (distance / reglages.interieur.casePx / reglages.personnage.vitesseCasesParSeconde) * 1000;
    this.tweens.killTweensOf(this.personnage);
    this.tweens.add({ targets: this.personnage, x: cibleX, y: cibleY, duration: duree });
  }

  // Bouton dans le tiers bas de l'écran, 44 px minimum.
  poserBoutonRetour(largeur, hauteur) {
    const bouton = this.add.rectangle(largeur / 2, hauteur - 70, 200, 56, PALETTE.encre).setInteractive();
    this.add.text(largeur / 2, hauteur - 70, texte('essai.retour'), styleTexte(20)).setOrigin(0.5);
    bouton.on('pointerup', (pointeur, x, y, evenement) => { evenement.stopPropagation(); this.scene.start('vue-ville'); });
  }
}

async function demarrer() {
  let donnees;
  [donnees, textes] = await Promise.all([
    fetch(RACINE + 'data/socle/rendu/equilibrage.json').then((r) => r.json()),
    fetch(RACINE + 'data/socle/rendu/textes.fr.json').then((r) => r.json()),
  ]);
  // Les réglages de l'essai sont rangés à part : la vraie vue ville a les siens.
  reglages = { ecran: donnees.ecran, ...donnees.essai };
  new Phaser.Game({
    type: Phaser.AUTO,
    width: reglages.ecran.largeur,
    height: reglages.ecran.hauteur,
    backgroundColor: '#1A1446',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [VueVille, Interieur],
  });
}

demarrer();
