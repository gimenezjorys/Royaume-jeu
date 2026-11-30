// Les noms des bâtiments dans la ville (V1.1, mission Paulin 1) : chaque bâtiment rénové porte son nom sur une petite
// banderole au-dessus de son toit, sans avoir à le toucher. Une forme en code (fond parchemin, texte en Cinzel), aucune image.
// La banderole garde à peu près la même taille à l'écran quand on zoome (bornes echelleMin et echelleMax) ; quand deux se
// chevauchent, celle du bâtiment le plus haut dans la carte s'efface. Le réglage « Noms des bâtiments » (Paramètres) dit
// « toujours » ou « seulement au toucher » (le nom du bâtiment touché reste tenueMs). Réglages : data/socle/rendu/equilibrage.json,
// clé ville.etiquettes.

import { ecouter } from '../noyau/noyau.js';
import { lirePreferences } from '../interface/parametres.js';
import { niveauDuBatiment } from './batiments.js';
import { densite } from './jeu.js';

const POLICE = 'Cinzel, Georgia, serif';

export class Etiquettes {
  // options : reglages() (la clé etiquettes), nomDe(id), cadreDe(id) (le cadre de l'image posée, ou null), zoom() (le zoom
  // de la caméra), maintenant() (le temps de la scène, en ms).
  constructor(scene, options) {
    this.scene = scene;
    this.options = options;
    this.etiquettes = new Map(); // id → { conteneur, texte, largeur, hauteur, x, y }
    this.touchees = new Map(); // id → temps (ms) où son nom s'efface
    this.dernierCalcul = -Infinity;
    const arreter = ecouter('batiment_touche', ({ id }) => this.toucher(id));
    scene.events.once('shutdown', () => { arreter(); this.etiquettes.clear(); });
    document.fonts?.load(`700 16px ${POLICE}`).then(() => this.redessinerLesTextes()).catch(() => {});
  }

  // Pose, ou repose (après une amélioration), la banderole d'un bâtiment à la place de son image.
  poser(id) {
    const cadre = this.options.cadreDe(id);
    if (!cadre) return;
    const r = this.options.reglages();
    this.retirer(id);
    const texte = this.scene.add.text(0, 0, this.options.nomDe(id), {
      fontFamily: POLICE, fontStyle: 'bold', fontSize: `${r.taillePx}px`, color: r.couleur, padding: { x: 0, y: 1 },
    }).setOrigin(0.5, 0.5).setResolution(densite());
    const largeur = texte.width + 2 * r.margeXPx;
    const hauteur = texte.height + 2 * r.margeYPx;
    const fond = this.scene.add.graphics();
    fond.fillStyle(Phaser.Display.Color.HexStringToColor(r.fond).color, 1).fillRoundedRect(-largeur / 2, -hauteur / 2, largeur, hauteur, r.rayonPx);
    fond.lineStyle(r.bordurePx, Phaser.Display.Color.HexStringToColor(r.bord).color, 1).strokeRoundedRect(-largeur / 2, -hauteur / 2, largeur, hauteur, r.rayonPx);
    const conteneur = this.scene.add.container(0, 0, [fond, texte]).setDepth(r.profondeur).setVisible(false);
    this.etiquettes.set(id, { conteneur, texte, largeur, hauteur, x: (cadre.gauche + cadre.droite) / 2, bas: cadre.haut });
    this.dernierCalcul = -Infinity;
  }

  retirer(id) {
    const etiquette = this.etiquettes.get(id);
    if (!etiquette) return;
    etiquette.conteneur.destroy();
    this.etiquettes.delete(id);
  }

  // Après le chargement de la police : les textes se redessinent et les banderoles prennent leur vraie largeur.
  redessinerLesTextes() {
    if (!this.scene.sys?.isActive()) return;
    for (const id of [...this.etiquettes.keys()]) this.poser(id);
  }

  toucher(id) {
    this.touchees.set(id, this.options.maintenant() + this.options.reglages().tenueMs);
    this.dernierCalcul = -Infinity;
  }

  // Les noms voulus : ceux des bâtiments rénovés (niveau 1 au moins), tous ou le dernier touché selon le réglage.
  voulus() {
    const toujours = lirePreferences().noms !== 'toucher';
    const maintenant = this.options.maintenant();
    return [...this.etiquettes.keys()].filter((id) => niveauDuBatiment(id) >= 1 && (toujours || (this.touchees.get(id) ?? 0) > maintenant));
  }

  // À chaque image : relit le zoom, la taille et ce qui se chevauche, au plus toutes les rafraichissementMs.
  mettreAJour() {
    const r = this.options.reglages();
    const maintenant = this.options.maintenant();
    if (maintenant - this.dernierCalcul < r.rafraichissementMs) return;
    this.dernierCalcul = maintenant;
    // zoom() est le zoom vu par le joueur (sans la densité de l'écran) : 1 / zoom garde la taille fixe à l'écran.
    const echelle = Math.min(r.echelleMax, Math.max(r.echelleMin, 1 / this.options.zoom()));
    const voulus = new Set(this.voulus());
    const gardes = [];
    // Les bâtiments les plus bas dans la carte gardent leur place : leur toit est devant.
    const ordre = [...this.etiquettes.entries()].sort(([, a], [, b]) => b.bas - a.bas);
    for (const [id, etiquette] of ordre) {
      const boite = this.boite(etiquette, echelle, r);
      const visible = voulus.has(id) && !gardes.some((autre) => this.secroisent(autre, boite));
      if (visible) gardes.push(boite);
      etiquette.conteneur.setVisible(visible).setScale(echelle).setPosition(etiquette.x, etiquette.bas - r.ecartAuToitPx * echelle - boite.h / 2);
    }
  }

  boite(etiquette, echelle, r) {
    const l = etiquette.largeur * echelle + r.ecartEntreNomsPx;
    const h = etiquette.hauteur * echelle;
    const y = etiquette.bas - r.ecartAuToitPx * echelle - h / 2;
    return { x: etiquette.x - l / 2, y: y - h / 2, l, h };
  }

  secroisent(a, b) {
    return a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
  }
}
