// Les chantiers se voient sur la ville (phase 8, mission Romain 5, P20) : un bâtiment en amélioration ou en rénovation
// porte un échafaudage dessiné en code (poteaux, planches, une diagonale), un peu de poussière, et une petite barre avec
// le temps qui reste. À la fin, l'échafaudage tombe (l'éclat habituel du bâtiment part avec batiment_ameliore). Tous les
// domaines : le chantier est lu dans l'état de chaque domaine ({ niveau, chantier }, moule commun de socle/economie) ;
// rien n'est gardé, tout se redessine à partir de l'état. Quand le registre aura une image d'échafaudage (Jorys 7),
// imageDe('echafaudage') la remplace. Réglages : data/socle/rendu, clé ville.echafaudage.

import { partieDe } from '../noyau/noyau.js';
import { imageDe } from '../effets/effets.js';
import { ficheDuBatiment } from './batiments.js';
import { adresse, densite } from './jeu.js';

const CLE_DE_L_IMAGE = 'echafaudage-peint';
const SECONDES_PAR_MINUTE = 60;

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

// Le chantier en cours d'un bâtiment, quel que soit son domaine, ou null (un chantier de 0 s n'en a pas).
export function chantierDe(idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  const chantier = fiche ? partieDe(fiche.zone).batiments?.[idBatiment]?.chantier : null;
  return chantier && chantier.duree > 0 && chantier.reste > 0 ? chantier : null;
}

// « 0:12 », « 4:05 », « 1:02:30 ».
function texteDuReste(secondes) {
  const s = Math.max(0, Math.ceil(secondes));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / SECONDES_PAR_MINUTE);
  const r = String(s % SECONDES_PAR_MINUTE).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

// À appeler dans preload : l'image d'échafaudage du registre, s'il y en a une.
export function chargerLesEchafaudages(scene) {
  const chemin = imageDe('echafaudage', null);
  if (chemin && !scene.textures.exists(CLE_DE_L_IMAGE)) scene.load.image(CLE_DE_L_IMAGE, adresse(chemin));
}

export class Echafaudages {
  // reglages() : la clé ville.echafaudage ; cadreDe(id) : le cadre de l'image du bâtiment dessiné ({ gauche, haut, droite,
  // bas }) ou null ; profondeur(y) : la profondeur d'un objet posé en y.
  constructor(scene, { reglages, cadreDe, profondeur }) {
    this.scene = scene;
    this.reglages = reglages;
    this.cadreDe = cadreDe;
    this.profondeur = profondeur;
    this.poses = new Map(); // idBatiment → { conteneur, barre, texte, cadre }
  }

  // Pose, met à jour ou fait tomber l'échafaudage de chaque bâtiment dessiné (ids), selon son chantier.
  mettreAJour(ids) {
    const voulus = new Set();
    for (const id of ids) {
      const chantier = chantierDe(id);
      const cadre = chantier && this.cadreDe(id);
      if (!cadre) continue;
      voulus.add(id);
      const pose = this.poses.get(id);
      if (!pose || pose.cadre.gauche !== cadre.gauche || pose.cadre.haut !== cadre.haut) { if (pose) this.retirer(id); this.poser(id, cadre); }
      this.mettreAJourLaBarre(this.poses.get(id), chantier);
    }
    for (const id of [...this.poses.keys()]) if (!voulus.has(id)) this.fairetomber(id);
  }

  poser(id, cadre) {
    const r = this.reglages();
    const largeur = (cadre.droite - cadre.gauche) * r.largeurPart;
    const hauteur = (cadre.bas - cadre.haut) * r.hauteurPart;
    const x = (cadre.gauche + cadre.droite) / 2;
    const bas = cadre.bas - (cadre.bas - cadre.haut) * r.piedPart;
    const objets = [];
    if (this.scene.textures.exists(CLE_DE_L_IMAGE)) {
      objets.push(this.scene.add.image(0, 0, CLE_DE_L_IMAGE).setOrigin(0.5, 1).setDisplaySize(largeur, hauteur));
    } else {
      objets.push(this.dessinerLEchafaudage(largeur, hauteur));
    }
    const { barre } = r;
    const fond = this.scene.add.rectangle(0, barre.ecartPx, barre.largeurPx, barre.hauteurPx, couleur(barre.couleurFond)).setStrokeStyle(2, couleur(barre.couleurBord));
    const plein = this.scene.add.rectangle(-barre.largeurPx / 2 + 1, barre.ecartPx, barre.largeurPx - 2, barre.hauteurPx - 2, couleur(barre.couleurPlein)).setOrigin(0, 0.5);
    const texte = this.scene.add.text(0, barre.ecartPx + barre.hauteurPx / 2 + 2, '', {
      fontFamily: 'sans-serif', fontStyle: 'bold', fontSize: `${barre.taillePx}px`, color: '#F2F6EE', stroke: '#2B1A33', strokeThickness: 4,
    }).setOrigin(0.5, 0).setResolution(densite());
    const conteneur = this.scene.add.container(x, bas, [...objets, fond, plein, texte]).setDepth(this.profondeur(bas) + r.devantPx);
    const poussiere = this.scene.time.addEvent({ delay: r.poussiere.toutesLesMs, loop: true, callback: () => this.souffler(conteneur, largeur, hauteur) });
    this.poses.set(id, { conteneur, plein, texte, cadre, poussiere, largeurBarre: barre.largeurPx - 2 });
  }

  // Poteaux, planches et une diagonale, en bois, devant le bâtiment.
  dessinerLEchafaudage(largeur, hauteur) {
    const r = this.reglages();
    const g = this.scene.add.graphics();
    const poteaux = r.poteaux;
    g.lineStyle(r.epaisseurPx + 2, couleur(r.couleurBord), 0.9);
    for (let i = 0; i < poteaux; i++) { const x = -largeur / 2 + (largeur * i) / (poteaux - 1); g.lineBetween(x, 0, x, -hauteur); }
    g.lineStyle(r.epaisseurPx, couleur(r.couleurPoteau), 1);
    for (let i = 0; i < poteaux; i++) { const x = -largeur / 2 + (largeur * i) / (poteaux - 1); g.lineBetween(x, 0, x, -hauteur); }
    for (const part of r.planches) {
      const y = -hauteur * part;
      g.fillStyle(couleur(r.couleurBord), 0.9).fillRect(-largeur / 2 - 4, y - r.plancheHauteurPx / 2 - 1, largeur + 8, r.plancheHauteurPx + 2);
      g.fillStyle(couleur(r.couleurPlanche), 1).fillRect(-largeur / 2 - 3, y - r.plancheHauteurPx / 2, largeur + 6, r.plancheHauteurPx);
    }
    g.lineStyle(r.epaisseurPx - 1, couleur(r.couleurPoteau), 1).lineBetween(-largeur / 2, -hauteur * r.planches[0], largeur / 2, -hauteur * r.planches[r.planches.length - 1]);
    return g;
  }

  // Un petit nuage de poussière s'élève d'un point de l'échafaudage.
  souffler(conteneur, largeur, hauteur) {
    const { poussiere } = this.reglages();
    const x = conteneur.x + (Math.random() - 0.5) * largeur;
    const y = conteneur.y - Math.random() * hauteur * 0.8;
    const nuage = this.scene.add.circle(x, y, poussiere.taillePx, couleur(poussiere.couleur), 0.8).setDepth(conteneur.depth + 1);
    this.scene.tweens.add({ targets: nuage, y: y - poussiere.monteePx, scale: 1.8, alpha: 0, duration: poussiere.dureeMs, onComplete: () => nuage.destroy() });
  }

  mettreAJourLaBarre(pose, chantier) {
    const fait = 1 - chantier.reste / chantier.duree;
    pose.plein.width = Math.max(0, pose.largeurBarre * fait);
    const texte = texteDuReste(chantier.reste);
    if (pose.texte.text !== texte) pose.texte.setText(texte);
  }

  // Le chantier est fini : l'échafaudage tombe et s'efface.
  fairetomber(id) {
    const pose = this.poses.get(id);
    if (!pose) return;
    this.poses.delete(id);
    pose.poussiere.remove();
    const { chuteMs, chutePx } = this.reglages();
    this.scene.tweens.add({ targets: pose.conteneur, y: pose.conteneur.y + chutePx, alpha: 0, angle: 6, duration: chuteMs, ease: 'Quad.easeIn', onComplete: () => pose.conteneur.destroy() });
  }

  retirer(id) {
    const pose = this.poses.get(id);
    if (!pose) return;
    this.poses.delete(id);
    pose.poussiere.remove();
    pose.conteneur.destroy();
  }
}
