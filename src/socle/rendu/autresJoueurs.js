// Les personnages des autres joueurs d'une partie commune (phase 9, mission Romain 9-1) : dans la ville, et dans une
// pièce s'ils y sont, chacun dessiné à ses couleurs (dessinDuPersonnage de son apparence, Paulin 2), avec son pseudo
// au-dessus ; il glisse vers chaque nouvelle position reçue. Les positions arrivent de la partie commune
// (positionsDesJoueurs : [{ pseudo, apparence, position: { lieu, x, y } }], x et y en cases) ; en solo, il n'y en a pas.
// Ce téléphone envoie la sienne (envoyerPosition), au plus toutes les positionMs. Réglages : data/socle/rendu, clé
// autresJoueurs.

import { lireDonnees } from '../noyau/noyau.js';
import { envoyerPosition, positionsDesJoueurs } from '../economie/economie.js';
import { dessinDuPersonnage } from './personnage.js';
import { densite } from './jeu.js';

const ZONE = 'socle/rendu';

function reglages() {
  return lireDonnees(ZONE).autresJoueurs;
}

export class AutresJoueurs {
  // lieu : 'ville' ou 'interieur:<id>' ; versLeMonde({ x, y }) : un point en cases vers les px de la scène ;
  // profondeur(y) : la profondeur d'un objet posé en y.
  constructor(scene, { lieu, versLeMonde, profondeur }) {
    this.scene = scene;
    this.lieu = lieu;
    this.versLeMonde = versLeMonde;
    this.profondeur = profondeur;
    this.dessines = new Map(); // pseudo → { conteneur, cle, x, y }
    this.depuisLEnvoi = Infinity;
    scene.events.once('shutdown', () => this.dessines.clear());
  }

  // À chaque image : pose, déplace ou retire les autres joueurs de ce lieu. Un joueur qui change son apparence (profil)
  // est redessiné à ses nouvelles couleurs.
  mettreAJour() {
    const ici = positionsDesJoueurs().filter((j) => j.position?.lieu === this.lieu);
    const vus = new Set();
    for (const joueur of ici) {
      vus.add(joueur.pseudo);
      const point = this.versLeMonde(joueur.position);
      const avant = this.dessines.get(joueur.pseudo);
      if (avant && avant.apparence !== JSON.stringify(joueur.apparence ?? {})) this.retirer(joueur.pseudo);
      const dessine = this.dessines.get(joueur.pseudo) ?? this.poser(joueur, point);
      if (dessine && (dessine.x !== point.x || dessine.y !== point.y)) this.glisser(dessine, point);
    }
    for (const pseudo of [...this.dessines.keys()]) if (!vus.has(pseudo)) this.retirer(pseudo);
  }

  retirer(pseudo) {
    const dessine = this.dessines.get(pseudo);
    this.scene.tweens.killTweensOf(dessine.conteneur);
    dessine.conteneur.destroy();
    this.dessines.delete(pseudo);
  }

  poser(joueur, point) {
    const r = reglages();
    const { cle, adresse } = dessinDuPersonnage(joueur.apparence ?? {});
    const nom = this.scene.add.text(0, -r.taillePx / 2 - 2, joueur.pseudo, {
      fontFamily: 'sans-serif', fontStyle: 'bold', fontSize: `${r.nomPx}px`, color: '#F2F6EE', stroke: '#2B1A33', strokeThickness: 4,
    }).setOrigin(0.5, 1).setResolution(densite());
    const conteneur = this.scene.add.container(point.x, point.y, [nom]).setDepth(this.profondeur(point.y));
    const dessine = { conteneur, cle, x: point.x, y: point.y, apparence: JSON.stringify(joueur.apparence ?? {}) };
    const poserLImage = () => {
      if (!conteneur.active) return;
      conteneur.addAt(this.scene.add.image(0, 0, cle).setDisplaySize(r.taillePx, r.taillePx), 0);
    };
    if (this.scene.textures.exists(cle)) poserLImage();
    else {
      // Un SVG se charge par le chargeur de la scène, à sa taille à l'écran (contrat de dessinDuPersonnage, Paulin 2).
      const taille = Math.ceil(r.taillePx * densite());
      this.scene.load.once(`filecomplete-svg-${cle}`, poserLImage);
      this.scene.load.svg(cle, adresse, { width: taille, height: taille });
      if (!this.scene.load.isLoading()) this.scene.load.start();
    }
    this.dessines.set(joueur.pseudo, dessine);
    return dessine;
  }

  glisser(dessine, point) {
    dessine.x = point.x;
    dessine.y = point.y;
    this.scene.tweens.killTweensOf(dessine.conteneur);
    this.scene.tweens.add({ targets: dessine.conteneur, x: point.x, y: point.y, duration: reglages().glissementMs, ease: 'Sine.easeInOut', onUpdate: () => dessine.conteneur.setDepth(this.profondeur(dessine.conteneur.y)) });
  }

  // Envoie la position de mon personnage (en cases), au plus toutes les positionMs (forcer : tout de suite).
  envoyer(position, deltaMs = 0, forcer = false) {
    this.depuisLEnvoi += deltaMs;
    if (!forcer && this.depuisLEnvoi < reglages().positionMs) return;
    this.depuisLEnvoi = 0;
    envoyerPosition({ lieu: this.lieu, x: Math.round(position.x * 100) / 100, y: Math.round(position.y * 100) / 100 });
  }
}
