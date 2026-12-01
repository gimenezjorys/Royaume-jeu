// Le village d'un autre joueur, visité en lecture seule (V2, mission M ; docs/conception/13-multijoueur.md). La scène
// dessine la copie publique de son royaume (celle que le serveur a bornée) : chaque bâtiment à sa place de la grille de
// la ville, à l'image de son niveau, son niveau dessous ; ses défenses en rang devant ; la bannière de sa guilde et le
// signe de l'alliance au-dessus du manoir. Rien ne se touche : on fait glisser la vue, c'est tout. Par-dessus, en HTML :
// son nom, son rang, sa guilde, et les boutons Attaquer, l'alliance, Retour.
// Réglages : data/socle/rendu/equilibrage.json, clé visite. fiche : celle de GET /royaumes/<pseudo> (noyau, ficheDuRoyaume).

import { lireDonnees, texte } from '../noyau/noyau.js';
import { creer, masquerLesBarres, montrerLesBarres, surTap } from '../interface/interface.js';
import { imageDe } from '../effets/effets.js';
import { attaquerLaCopie, blocDeDiplomatie } from '../../guerre/guerre.js';
import { ficheDuBatiment, visuelAuNiveau } from './batiments.js';
import { CLE_VISITE, CLE_VUE_VILLE, chargerUneImage, densite } from './jeu.js';
import { ecran } from './format.js';
import { chargerLeBiome, dessinerLeSol, listeDesBiomes } from './biomes.js';
import { chargerLeStyleDesScenes } from './sceneHtml.js';

const ZONE = 'socle/rendu';
const MS_HEURE = 3600000;

function reglages() {
  return lireDonnees(ZONE).visite;
}

// Le niveau d'un bâtiment dans la copie (clé zone.id), 0 s'il n'y est pas.
function niveauDans(copie, idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  return fiche ? copie.batiments?.[`${fiche.zone}.${idBatiment}`] ?? 0 : 0;
}

export class SceneDeVisite extends Phaser.Scene {
  constructor() {
    super(CLE_VISITE);
  }

  init({ fiche }) {
    this.fiche = fiche;
    this.copie = fiche?.copie ?? {};
  }

  // Les bâtiments de la grille de la ville que la copie a rénovés, et ses défenses.
  batiments() {
    return lireDonnees(ZONE).ville.emplacements.filter((e) => !e.objet && niveauDans(this.copie, e.id) > 0);
  }

  defenses() {
    return (this.copie.defenses ?? []).filter((d) => d.niveau > 0 && ficheDuBatiment(d.id));
  }

  preload() {
    const { casePx, defensePx, bannierePx } = reglages();
    chargerLeBiome(this, this.biome());
    for (const { id } of this.batiments()) {
      const visuel = visuelAuNiveau(id, niveauDans(this.copie, id));
      chargerUneImage(this, visuel.cle, visuel.chemin, Math.ceil(casePx * densite()));
    }
    for (const { id, niveau } of this.defenses()) {
      const visuel = visuelAuNiveau(id, niveau);
      chargerUneImage(this, visuel.cle, visuel.chemin, Math.ceil(defensePx * densite()));
    }
    const blason = this.fiche?.guilde ? imageDe(this.fiche.guilde.blason) : null;
    if (blason) chargerUneImage(this, 'visite-banniere', blason, Math.ceil(bannierePx * densite()));
    const alliance = imageDe('icone-alliance');
    if (this.fiche?.allies && alliance) chargerUneImage(this, 'visite-alliance', alliance, Math.ceil(bannierePx * densite()));
  }

  biome() {
    return reglages().biome ?? listeDesBiomes()[0];
  }

  create() {
    const { largeur, hauteur } = ecran();
    const { casePx, margeHautPx, margeBasPx } = reglages();
    const { colonnes, lignes } = lireDonnees(ZONE).ville;
    this.hauteurDuVillage = margeHautPx + (lignes + 1) * casePx + margeBasPx;
    this.cameras.main.setZoom(densite()).centerOn(largeur / 2, hauteur / 2);
    dessinerLeSol(this, this.biome(), { largeur, hauteur: Math.max(hauteur, this.hauteurDuVillage) }, this.fiche?.pseudo ?? 'visite');
    this.origine = { x: largeur / 2 - (colonnes * casePx) / 2, y: margeHautPx };
    this.dessinerLesBatiments();
    this.dessinerLesDefenses();
    this.dessinerLaBanniere();
    this.suivreLeDoigt();
    this.monterLeHtml();
    // Comme un combat : la barre du bas, l'objectif et les boutons des places réservées s'effacent pendant la visite.
    masquerLesBarres('visite');
    this.events.once('shutdown', () => { montrerLesBarres('visite'); this.html?.remove(); this.html = null; });
  }

  redimensionner() {
    this.scene.restart({ fiche: this.fiche });
  }

  centreDe({ colonne, ligne }) {
    const { casePx } = reglages();
    return { x: this.origine.x + (colonne - 0.5) * casePx, y: this.origine.y + (ligne - 0.5) * casePx };
  }

  etiquette(x, y, contenu) {
    const { etiquettePx, couleurDuTexte, couleurDuContour } = reglages();
    const { casePx } = reglages();
    return this.add.text(x, y, contenu, { fontFamily: 'system-ui, sans-serif', fontStyle: 'bold', fontSize: `${etiquettePx}px`, color: couleurDuTexte, stroke: couleurDuContour, strokeThickness: 3, resolution: densite(), align: 'center', wordWrap: { width: casePx - 6 } }).setOrigin(0.5, 0);
  }

  dessinerLesBatiments() {
    const { casePx, partDeLaCase } = reglages();
    for (const emplacement of this.batiments()) {
      const niveau = niveauDans(this.copie, emplacement.id);
      const visuel = visuelAuNiveau(emplacement.id, niveau);
      const { x, y } = this.centreDe(emplacement);
      const image = this.add.image(x, y + casePx * 0.3, visuel.cle).setOrigin(0.5, visuel.peinte ? visuel.origineY : 0.8).setDepth(y);
      const taille = casePx * partDeLaCase * (visuel.peinte ? visuel.echelle : 1);
      image.setDisplaySize(taille, taille * (image.height / image.width));
      const zone = ficheDuBatiment(emplacement.id).zone;
      this.etiquette(x, y + casePx * 0.34, texte(ZONE, 'visite.niveau', { nom: texte(zone, `batiment.${emplacement.id}.nom`), n: niveau })).setDepth(y + 1);
    }
  }

  // Les défenses en rang sous la dernière ligne de la ville, chacune avec son niveau.
  dessinerLesDefenses() {
    const { casePx, defensePx } = reglages();
    const { lignes } = lireDonnees(ZONE).ville;
    const defenses = this.defenses();
    const y = this.origine.y + (lignes + 0.3) * casePx;
    defenses.forEach(({ id, niveau }, rang) => {
      const x = ecran().largeur / 2 + (rang - (defenses.length - 1) / 2) * defensePx * 1.4;
      const image = this.add.image(x, y, visuelAuNiveau(id, niveau).cle).setDepth(y);
      image.setDisplaySize(defensePx, defensePx * (image.height / image.width));
      this.etiquette(x, y + defensePx * 0.5, texte(ZONE, 'visite.niveau', { nom: texte('guerre', `batiment.${id}.nom`), n: niveau })).setDepth(y + 1);
    });
  }

  // La bannière de la guilde (son blason) et le signe de l'alliance, au-dessus du manoir.
  dessinerLaBanniere() {
    const { casePx, bannierePx } = reglages();
    const manoir = lireDonnees(ZONE).ville.emplacements.find((e) => e.id === 'manoir');
    const { x, y } = this.centreDe(manoir ?? { colonne: 1, ligne: 1 });
    const haut = y - casePx * 0.62;
    let decalage = 0;
    for (const cle of ['visite-banniere', 'visite-alliance']) {
      if (!this.textures.exists(cle)) continue;
      const image = this.add.image(x + decalage, haut, cle).setDepth(y + 2);
      image.setDisplaySize(bannierePx, bannierePx * (image.height / image.width));
      this.tweens.add({ targets: image, y: haut - 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      decalage += bannierePx * 1.1;
    }
  }

  // Un doigt qui glisse fait défiler le village de haut en bas ; rien d'autre ne se touche.
  suivreLeDoigt() {
    const camera = this.cameras.main;
    const haut = camera.scrollY;
    const bas = haut + Math.max(0, this.hauteurDuVillage - ecran().hauteur);
    this.input.on('pointermove', (pointeur) => {
      if (pointeur.isDown) camera.scrollY = Math.max(haut, Math.min(bas, camera.scrollY - (pointeur.y - pointeur.prevPosition.y) / camera.zoom));
    });
  }

  bouton(contenu, auTap, classe = '') {
    const element = creer(`button.bouton.scene-bouton${classe}`, { type: 'button', texte: contenu });
    surTap(element, auTap);
    return element;
  }

  lignes() {
    const { fiche } = this;
    const heures = fiche.bouclier ? Math.max(1, Math.ceil((fiche.bouclier - Date.now()) / MS_HEURE)) : 0;
    return [
      texte(ZONE, 'visite.rang', { rang: texte('socle/progression', `rang.${fiche.rang}.nom`), renommee: fiche.renommee }),
      fiche.guilde ? texte(ZONE, 'visite.guilde', { nom: fiche.guilde.nom }) : texte(ZONE, 'visite.sans_guilde'),
      fiche.allies ? texte(ZONE, 'visite.allie') : heures ? texte(ZONE, 'visite.bouclier', { h: heures }) : texte(ZONE, 'visite.lecture'),
    ];
  }

  monterLeHtml() {
    chargerLeStyleDesScenes();
    this.html?.remove();
    const { fiche } = this;
    const nom = fiche.pseudo.replace('#', '');
    const diplomatie = blocDeDiplomatie(fiche.pseudo, () => this.monterLeHtml());
    const voisin = { pseudo: fiche.pseudo, copie: fiche.copie, allie: fiche.allies, bouclier: fiche.bouclier };
    const boutons = creer('div.scene-boutons', {}, [
      fiche.allies ? null : this.bouton(texte(ZONE, 'visite.attaquer'), () => attaquerLaCopie(voisin)),
      // Alliés par la guilde : pas d'alliance à proposer en plus.
      ...(fiche.allies && !fiche.alliance ? [] : diplomatie.actions ?? [diplomatie.action]).filter(Boolean).map((action) => this.bouton(action.texte, action.faire, '.scene-secondaire')),
      this.bouton(texte(ZONE, 'visite.retour'), () => this.scene.start(CLE_VUE_VILLE), '.scene-secondaire'),
    ].filter(Boolean));
    // Le nom du royaume en tête du cadre des informations (en haut de l'écran, il passerait sous la barre des ressources).
    const titre = creer('h2.scene-titre.ville-nom', { texte: fiche.copie?.nom ? texte(ZONE, 'visite.titre', { royaume: fiche.copie.nom, nom }) : nom });
    const infos = creer('div.scene-resultat.ville-infos', {}, [titre, ...this.lignes().map((ligne) => creer('p.scene-detail', { texte: ligne }))]);
    this.html = creer('div.scene-html.scene-visite', {}, [creer('div.scene-pied', {}, [infos, boutons])]);
    document.getElementById('interface').append(this.html);
  }
}
