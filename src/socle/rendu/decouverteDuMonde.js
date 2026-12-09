// La carte qui s'ouvre peu à peu (V4-J8, décision V4-6) : une seule règle dit ce que le joueur voit du monde.
// Le découvert est un seul disque autour du royaume. Son rayon est celui de l'anneau du palier du manoir (les abords,
// la contrée, les contrées voisines, les contrées lointaines) ; un lieu de la guerre connu (pas à l'état ferme) l'élargit
// jusqu'à lui : la guerre ouvre la carte autant que le manoir, et il n'y a jamais de trou isolé dans le brouillard.
// Un lieu dans le découvert est dessiné ; à sa lisière, il se devine en silhouette au-dessus de la brume ; plus loin, la
// carte n'en dit rien. Les royaumes des autres joueurs (sortesDesVoisins) n'apparaissent qu'au niveau voisinsAuManoir
// du manoir. Quand le découvert a grandi depuis la dernière visite, l'ouverture de la carte le montre : la brume recule
// depuis le royaume, la caméra recule pour montrer le nouvel anneau, une ligne dit ce qui est apparu (« Effets réduits » :
// sans animation). La mémoire de ce qui a été montré : etat.socle.rendu.decouverte ({ rayon, anneau }) ; une partie qui
// ne l'a pas (partie neuve, ancienne sauvegarde) part de ce qu'elle voit déjà, sans animation.
// Réglages : data/socle/rendu, clé monde.decouverte.

import { lireDonnees, partieDe } from '../noyau/noyau.js';
import { afficherMessage } from '../interface/messages.js';
import { effetsReduits } from './ambiance.js';
import { niveauDuBatiment } from './batiments.js';

const ZONE = 'socle/rendu';

function monde() {
  return lireDonnees(ZONE).monde;
}

function reglages() {
  return monde().decouverte;
}

// Le rang de l'anneau ouvert par le niveau du manoir.
export function anneauDuManoir(niveau = niveauDuBatiment('manoir')) {
  return Math.max(0, reglages().anneaux.findLastIndex((anneau) => niveau >= anneau.manoir));
}

// Vrai si la sorte du lieu attend un niveau du manoir pas encore atteint : la carte n'en dit rien.
function attendLeManoir(lieu) {
  const { sortesDesVoisins, voisinsAuManoir } = reglages();
  return sortesDesVoisins.includes(lieu.sorte) && niveauDuBatiment('manoir') < voisinsAuManoir;
}

// La distance d'un lieu (x et y de 0 à 1) au royaume, en px du monde.
function distance(lieu) {
  const r = monde();
  return Math.hypot((lieu.x - r.centre[0]) * r.largeurPx, (lieu.y - r.centre[1]) * r.hauteurPx);
}

// Le rayon du découvert : l'anneau du manoir, élargi jusqu'à chaque lieu connu de la guerre (sortesQuiOuvrent : une
// ressource suit sa contrée, un voisin le manoir), plus margeDesConnusPx.
export function rayonDecouvert(lieux) {
  const d = reglages();
  const connus = lieux.filter((lieu) => lieu.etat !== 'ferme' && d.sortesQuiOuvrent.includes(lieu.sorte));
  return Math.max(d.anneaux[anneauDuManoir()].rayonPx, ...connus.map((lieu) => distance(lieu) + d.margeDesConnusPx));
}

// Les lieux dessinés (dans le découvert) et ceux qui se devinent (à la lisière) ; les autres ne sont pas montrés.
export function partagerLesLieux(lieux, rayon) {
  const { lisierePx } = reglages();
  const montres = [];
  const silhouettes = [];
  for (const lieu of lieux) {
    if (attendLeManoir(lieu)) continue;
    const d = distance(lieu);
    if (d <= rayon) montres.push(lieu);
    else if (d <= rayon + lisierePx) silhouettes.push(lieu);
  }
  return { montres, silhouettes };
}

function memoire() {
  return partieDe(ZONE).decouverte ?? null;
}

function retenir(rayon, anneau) {
  partieDe(ZONE).decouverte = { rayon: Math.round(rayon), anneau };
}

// Ce que la scène du monde garde du découvert : le rayon voulu, celui que le brouillard peint (il rattrape le voulu en
// douceur), les silhouettes de la lisière. cle(image) : la clé de texture de l'image d'un lieu ; taille(lieu) : sa taille.
export class DecouverteDuMonde {
  constructor(scene, { cle, taille }) {
    this.scene = scene;
    this.cle = cle;
    this.taille = taille;
    this.rayon = 0;
    this.rayonAffiche = null;
    this.ouverture = null;
    this.silhouettes = new Map(); // `${sorte}:${id}` → image
    scene.events.once('shutdown', () => this.detruire());
  }

  // Rend les lieux à dessiner ; retient le rayon voulu et pose les silhouettes de la lisière.
  filtrer(lieux) {
    this.rayon = rayonDecouvert(lieux);
    const { montres, silhouettes } = partagerLesLieux(lieux, this.rayon);
    this.poserLesSilhouettes(silhouettes);
    if (this.rayonAffiche === null) {
      const vu = memoire();
      // Sans mémoire (partie neuve, ancienne sauvegarde) : ce qu'on voit déjà, sans animation.
      if (!vu) retenir(this.rayon, anneauDuManoir());
      this.rayonAffiche = vu ? Math.min(vu.rayon, this.rayon) : this.rayon;
    } else if (this.rayon < this.rayonAffiche) {
      this.rayonAffiche = this.rayon;
      this.scene.vie?.peindreLeBrouillard();
    } else if (this.rayon > this.rayonAffiche && !this.ouverture) {
      this.ouvrir({ camera: false });
    }
    return montres;
  }

  // Une silhouette : l'image du lieu remplie de la couleur de la brume sombre, au-dessus du brouillard, sans nom ni jeton.
  poserLesSilhouettes(lieux) {
    const s = reglages().silhouette;
    const r = monde();
    const vues = new Set();
    for (const lieu of lieux) {
      const cle = `${lieu.sorte}:${lieu.id}`;
      const texture = this.cle(lieu.image);
      if (!texture || !this.scene.textures.exists(texture)) continue;
      vues.add(cle);
      if (this.silhouettes.has(cle)) continue;
      const taille = this.taille(lieu) * s.taille;
      const image = this.scene.add.image(lieu.x * r.largeurPx, lieu.y * r.hauteurPx, texture).setDisplaySize(taille, taille)
        .setTintFill(Phaser.Display.Color.HexStringToColor(s.couleur).color).setAlpha(s.opacite).setDepth(r.brouillardDuMonde.profondeur + 1);
      this.silhouettes.set(cle, image);
    }
    for (const [cle, image] of this.silhouettes) {
      if (vues.has(cle)) continue;
      image.destroy();
      this.silhouettes.delete(cle);
    }
  }

  // À l'ouverture de la carte : si le découvert a grandi depuis la dernière visite, la brume recule depuis le royaume,
  // la caméra recule pour montrer le nouvel anneau (sauf si la carte s'ouvre sur un lieu demandé), une ligne le dit.
  ouvrirALArrivee({ camera }) {
    const vu = memoire();
    const anneau = anneauDuManoir();
    if (vu && anneau > (vu.anneau ?? 0)) afficherMessage(ZONE, `monde.decouverte.anneau.${anneau}`);
    else if (vu && this.rayon - vu.rayon >= reglages().reculVisiblePx) afficherMessage(ZONE, 'monde.decouverte.recul');
    if (this.rayon > this.rayonAffiche) this.ouvrir({ camera, attenteMs: monde().camera.reculMs });
    else retenir(this.rayon, anneau);
  }

  // La brume recule de rayonAffiche jusqu'au rayon voulu (et la caméra recule pour le montrer).
  ouvrir({ camera, attenteMs = 0 }) {
    const d = reglages();
    const fin = () => {
      this.ouverture = null;
      this.rayonAffiche = this.rayon;
      this.scene.vie?.peindreLeBrouillard();
      retenir(this.rayon, anneauDuManoir());
    };
    if (effetsReduits()) return fin();
    const depart = this.rayonAffiche;
    this.ouverture = this.scene.tweens.addCounter({
      from: 0, to: 1, delay: attenteMs, duration: d.ouvertureMs, ease: 'Sine.easeInOut',
      onStart: () => {
        if (!camera) return;
        const zoom = d.hauteurVuePx / (2 * this.rayon * d.margeDeVue);
        this.scene.camera?.voyager({ ...this.scene.centre, zoom }, d.ouvertureMs);
      },
      onUpdate: (tween) => {
        this.rayonAffiche = depart + (this.rayon - depart) * tween.getValue();
        this.scene.vie?.peindreLeBrouillard();
      },
      onComplete: fin,
    });
  }

  detruire() {
    this.ouverture?.stop();
    this.ouverture = null;
    for (const image of this.silhouettes.values()) image.destroy();
    this.silhouettes.clear();
  }
}
