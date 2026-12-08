// Les noms des bâtiments dans la ville (V1.1, mission Paulin 1) : chaque bâtiment rénové porte son nom sur une petite
// banderole au-dessus de son toit, sans avoir à le toucher. Une forme en code (fond parchemin, texte en Cinzel), aucune image.
// La banderole garde à peu près la même taille à l'écran quand on zoome (bornes echelleMin et echelleMax) ; quand deux se
// chevauchent, celle du bâtiment le plus haut dans la carte s'efface. V3 (mission R2 : G9, B10) : la bulle de récolte
// du bâtiment reste au-dessus de sa banderole (la banderole descend sur le toit, sous la bulle) ; une banderole ne passe
// ni sous une autre bulle, ni sous l'interface (barre du haut, blason, suivi de quête…) : elle descend sur son bâtiment
// sans en dépasser le pied, sinon elle s'efface. Le réglage « Noms des bâtiments » (Paramètres) dit
// « toujours » ou « seulement au toucher » (le nom du bâtiment touché reste tenueMs). Réglages : data/socle/rendu/equilibrage.json,
// clé ville.etiquettes.

import { ecouter } from '../noyau/noyau.js';
import { lirePreferences } from '../interface/parametres.js';
import { niveauDuBatiment } from './batiments.js';
import { policesPretes, styleDuTexte } from './textes.js';
import { boitesDeLInterface } from './nomsDesPostes.js';

export class Etiquettes {
  // options : reglages() (la clé etiquettes), nomDe(id), cadreDe(id) (le cadre de l'image posée, ou null), zoom() (le zoom
  // de la caméra), maintenant() (le temps de la scène, en ms), bulles() (les bulles de récolte : id → { x, y }, leur
  // centre dans le monde), rayonDesBulles() (px du monde), versLEcran(point) (px de la maquette).
  // this.etiquettes : id → { conteneur, texte, largeur, hauteur, x, bas (le toit), pied }.
  constructor(scene, options) {
    this.scene = scene;
    this.options = options;
    this.etiquettes = new Map();
    this.touchees = new Map(); // id → temps (ms) où son nom s'efface
    this.dernierCalcul = -Infinity;
    const arreter = ecouter('batiment_touche', ({ id }) => this.toucher(id));
    scene.events.once('shutdown', () => { arreter(); this.etiquettes.clear(); });
    policesPretes.then(() => this.redessinerLesTextes());
  }

  // Pose, ou repose (après une amélioration), la banderole d'un bâtiment à la place de son image.
  poser(id) {
    const cadre = this.options.cadreDe(id);
    if (!cadre) return;
    const r = this.options.reglages();
    this.retirer(id);
    const style = { ...styleDuTexte('nom', r.taillePx, { fond: 'clair' }), padding: { x: 0, y: 1 } };
    const texte = this.scene.add.text(0, 0, this.options.nomDe(id), style).setOrigin(0.5, 0.5);
    // Le niveau, à droite du nom, dans la couleur du bord (V3-R6) : la montée se voit, même quand l'image ne change plus.
    const niveau = niveauDuBatiment(id);
    const chiffre = niveau >= 1 ? this.scene.add.text(0, 0, String(niveau), { ...style, color: r.bord }).setOrigin(0.5, 0.5) : null;
    const ecart = chiffre ? r.margeXPx + chiffre.width : 0;
    const largeur = texte.width + ecart + 2 * r.margeXPx;
    const hauteur = texte.height + 2 * r.margeYPx;
    texte.setX(-ecart / 2);
    chiffre?.setX(largeur / 2 - r.margeXPx - chiffre.width / 2);
    const fond = this.scene.add.graphics();
    fond.fillStyle(Phaser.Display.Color.HexStringToColor(r.fond).color, 1).fillRoundedRect(-largeur / 2, -hauteur / 2, largeur, hauteur, r.rayonPx);
    fond.lineStyle(r.bordurePx, Phaser.Display.Color.HexStringToColor(r.bord).color, 1).strokeRoundedRect(-largeur / 2, -hauteur / 2, largeur, hauteur, r.rayonPx);
    if (chiffre) fond.lineStyle(r.bordurePx, Phaser.Display.Color.HexStringToColor(r.bord).color, 0.6).lineBetween(largeur / 2 - ecart - r.margeXPx / 2, -hauteur / 2 + r.margeYPx, largeur / 2 - ecart - r.margeXPx / 2, hauteur / 2 - r.margeYPx);
    const conteneur = this.scene.add.container(0, 0, [fond, texte, chiffre].filter(Boolean)).setDepth(r.profondeur).setVisible(false);
    this.etiquettes.set(id, { conteneur, texte, largeur, hauteur, x: (cadre.gauche + cadre.droite) / 2, bas: cadre.haut, pied: cadre.bas });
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
    const bulles = this.options.bulles?.() ?? new Map();
    const rayon = this.options.rayonDesBulles?.() ?? 0;
    const boitesDesBulles = [...bulles.values()].map(({ x, y }) => ({ x: x - rayon, y: y - rayon, l: 2 * rayon, h: 2 * rayon }));
    const gardes = [...boitesDesBulles, ...this.interfaceDansLeMonde()];
    // Les bâtiments les plus bas dans la carte gardent leur place : leur toit est devant.
    const ordre = [...this.etiquettes.entries()].sort(([, a], [, b]) => b.bas - a.bas);
    for (const [id, etiquette] of ordre) {
      const bulle = bulles.get(id);
      const boite = voulus.has(id) ? this.boite(etiquette, echelle, r, bulle && { haut: bulle.y - rayon, bas: bulle.y + rayon }, gardes) : null;
      etiquette.conteneur.setVisible(Boolean(boite)).setScale(echelle);
      if (!boite) continue;
      gardes.push(boite);
      etiquette.conteneur.setPosition(etiquette.x, boite.y + boite.h / 2);
    }
  }

  // La place de la banderole : au-dessus du toit, ou juste sous la bulle de son bâtiment (bulle : { haut, bas } ou
  // null) ; elle descend sous ce qui la couvrirait (bulle, interface) ; null si elle
  // n'a pas de place. (Sans passer le pied du bâtiment, pas le milieu.)
  boite(etiquette, echelle, r, bulle, gardes) {
    const l = etiquette.largeur * echelle + r.ecartEntreNomsPx;
    const h = etiquette.hauteur * echelle;
    const ecart = r.ecartAuToitPx * echelle;
    let haut = etiquette.bas - ecart - h;
    if (bulle && haut < bulle.bas && haut + h > bulle.haut) haut = bulle.bas + ecart;
    const boite = { x: etiquette.x - l / 2, y: haut, l, h };
    for (let essai = 0; essai < 4; essai += 1) {
      const dessus = gardes.filter((autre) => this.secroisent(autre, boite));
      if (!dessus.length) return boite.y + h <= etiquette.pied ? boite : null;
      boite.y = Math.max(...dessus.map((autre) => autre.y + autre.h)) + ecart;
    }
    return null;
  }

  // Ce que l'interface pose par-dessus la ville (barre du haut, blason, suivi de quête, boutons), en boîtes du monde.
  interfaceDansLeMonde() {
    const versLEcran = this.options.versLEcran;
    if (!versLEcran) return [];
    const origine = versLEcran({ x: 0, y: 0 });
    const echelle = versLEcran({ x: 1, y: 0 }).x - origine.x;
    if (!(echelle > 0)) return [];
    return boitesDeLInterface(0).map((b) => ({ x: (b.x - origine.x) / echelle, y: (b.y - origine.y) / echelle, l: b.l / echelle, h: b.h / echelle }));
  }

  secroisent(a, b) {
    return a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
  }
}
