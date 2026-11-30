// Les arbres, rochers et forêts à déblayer sur la vue ville (phase 6, document §3.10 ; phase 7, mission Romain 2 : seulement
// sur le terrain sorti du brouillard). Arbres peints du décor (decors.js), sinon formes simples en code ; rocher en SVG, ou
// image peinte si les données en donnent une. Un objet apparaît (fondu) quand son endroit sort du brouillard ; il pâlit
// pendant le déblayage, disparaît une fois déblayé et revient quand il repousse. Un tap le déblaie, ou dit pourquoi pas.
// Chaque arbre a son espèce (image) et sa taille, toujours les mêmes ; une forêt est un petit bois de plusieurs arbres.
// Les objets, leurs coûts et leurs gains sont à l'économie (data/socle/economie, clé deblayage) ; leurs places, leurs
// tailles, leurs espèces et la forme d'une forêt ici (data/socle/rendu, clé ville.deblayage ; places en cases, la case 0,0
// en haut à gauche). Au-dessus d'un objet qu'on peut déblayer (de son arbre le plus haut, pour un bois), une petite marque
// (l'icône des outils sur un disque clair) le distingue des arbres du décor ; pendant le déblayage, le temps qui reste la
// remplace. On le touche sur tout son dessin (et sa marque).

import { ecouter, texte } from '../noyau/noyau.js';
import { afficherMessage } from '../interface/interface.js';
import { deblayer, etatDeLObjet, nomDeRessource, objetsADeblayer, raisonDeNePasDeblayer, resteDuDeblayage } from '../economie/economie.js';
import { adresse, densite } from './jeu.js';
import { PALETTE } from './palette.js';
import { chargerLesDecors, poserUnArbre } from './decors.js';
import { hasardFixe } from './biomes.js';
import { cadreDansLeMonde, poseDeLImage } from './cadres.js';

const ZONE = 'socle/rendu';
const IMAGE_DU_ROCHER = 'assets/socle/rendu/decor-rocher.svg';
const CLE_DU_ROCHER = 'deblayage-rocher';
const CLE_DU_ROCHER_PEINT = 'deblayage-rocher-peint';
const CLE_DE_LA_MARQUE = 'deblayage-marque';
const PROFONDEUR_DES_COMPTES = 200; // au-dessus des bâtiments, sous le brouillard (un objet compté est toujours dégagé)
const PIED_DE_L_ARBRE = 0.42; // le pied d'un arbre sous son centre, en part de sa taille (forme de l'arbre en code)

// À appeler dans preload : l'image du rocher, nette au zoom maximum (et son image peinte s'il en a une), la marque des
// objets à déblayer, et les arbres.
export function chargerLeDeblayage(scene, reglagesDeLaVille, zoomMax) {
  const { taillesPx, imageDuRocher, marque } = reglagesDeLaVille.deblayage;
  const taille = Math.ceil(taillesPx.rocher * densite() * zoomMax);
  if (!scene.textures.exists(CLE_DU_ROCHER)) scene.load.svg(CLE_DU_ROCHER, adresse(IMAGE_DU_ROCHER), { width: taille, height: taille });
  if (imageDuRocher && !scene.textures.exists(CLE_DU_ROCHER_PEINT)) scene.load.image(CLE_DU_ROCHER_PEINT, adresse(imageDuRocher));
  if (marque && !scene.textures.exists(CLE_DE_LA_MARQUE)) {
    const cote = Math.ceil(marque.taillePx * densite() * zoomMax);
    scene.load.svg(CLE_DE_LA_MARQUE, adresse(marque.image), { width: cote, height: cote });
  }
  chargerLesDecors(scene);
}

function contient(cadre, x, y) {
  return x >= cadre.gauche && x <= cadre.droite && y >= cadre.haut && y <= cadre.bas;
}

function reunirLesCadres(cadres) {
  return {
    gauche: Math.min(...cadres.map((c) => c.gauche)), haut: Math.min(...cadres.map((c) => c.haut)),
    droite: Math.max(...cadres.map((c) => c.droite)), bas: Math.max(...cadres.map((c) => c.bas)),
  };
}

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

// Le côté de la marque : son disque (l'icône et margePx autour), sinon l'icône seule.
function coteDeLaMarque(marque) {
  return marque.fond ? marque.taillePx + 2 * marque.fond.margePx : marque.taillePx;
}

// Le pied d'un arbre ({ y, taille }) : là où il touche le sol.
function piedDeLArbre({ y, taille }) {
  return y + taille * PIED_DE_L_ARBRE;
}

export class ObjetsADeblayer {
  // reglages() : les réglages de la ville du format en cours ; estDegage(x, y) : vrai si le point est sorti du brouillard ;
  // profondeur(y) : la profondeur d'une image posée en y (les objets du bas passent devant ceux du haut).
  constructor(scene, { reglages, estDegage, profondeur }) {
    this.scene = scene;
    this.reglages = reglages;
    this.estDegage = estDegage;
    this.profondeur = profondeur;
    this.objets = new Map(); // idObjet → { dessin, compte, x, y, rayon, etat }
    const arrets = [
      ecouter('deblayage_lance', () => this.dessiner()),
      ecouter('deblayage_fini', (donnees) => { this.dessiner(); this.annoncerLeGain(donnees); }),
    ];
    scene.events.once('shutdown', () => arrets.forEach((arreter) => arreter()));
  }

  // La place d'un objet en px du monde, ou null s'il n'en a pas dans ce format.
  placeDe(idObjet) {
    const place = this.reglages().deblayage.places[idObjet];
    const { casePx } = this.reglages();
    return place ? { x: place[0] * casePx, y: place[1] * casePx } : null;
  }

  // Les objets à montrer : présents ou en cours, sur le terrain dégagé. → Map idObjet → { type, etat, x, y }
  objetsVisibles() {
    const visibles = new Map();
    for (const { id, type } of objetsADeblayer()) {
      const place = this.placeDe(id);
      const etat = etatDeLObjet(id);
      if (place && etat !== 'deblaye' && this.estDegage(place.x, place.y)) visibles.set(id, { type, etat, ...place });
    }
    return visibles;
  }

  // L'espèce du k-ième arbre d'un objet (rang de son image dans ville.decors.arbres), ou null : l'image choisie par la place.
  especeDe(idObjet, k) {
    const espece = this.reglages().deblayage.especes?.[idObjet];
    if (espece === undefined) return null;
    return Array.isArray(espece) ? espece[k % espece.length] : espece;
  }

  // La taille du k-ième arbre d'un objet : un peu plus grand ou plus petit (variationTaille), toujours de la même façon.
  // Ce qui change d'un arbre à l'autre ouvre la graine : deux graines qui ne diffèrent qu'à la fin donnent presque le
  // même premier tirage.
  tailleDe(idObjet, k, taille) {
    const variation = this.reglages().deblayage.variationTaille ?? 0;
    return taille * (1 + (2 * hasardFixe(`${idObjet}-${k}-deblayage`)() - 1) * variation);
  }

  // Un arbre ({ x, y, taille, espece }) : une image peinte du décor (decors.js), sinon la forme en code (ombre, tronc,
  // feuillage cerclé).
  dessinerUnArbre({ x, y, taille, espece = null }) {
    const pied = piedDeLArbre({ y, taille });
    const peint = poserUnArbre(this.scene, x, pied, taille, espece);
    if (peint) return peint;
    const g = this.scene.add.graphics();
    g.fillStyle(PALETTE.encre, 0.2).fillEllipse(x, pied, taille * 0.7, taille * 0.18);
    g.fillStyle(PALETTE.mur, 1).fillRect(x - taille * 0.07, y + taille * 0.05, taille * 0.14, taille * 0.35);
    g.fillStyle(PALETTE.herbeFoncee, 1).fillCircle(x, y - taille * 0.08, taille * 0.32);
    g.lineStyle(3, PALETTE.encre, 1).strokeCircle(x, y - taille * 0.08, taille * 0.32);
    return g;
  }

  // Une forêt : ses arbres (foret.arbres, décalages et tailles en tailles de forêt), posés du fond vers l'avant.
  dessinerUneForet(idObjet, x, y, taille) {
    const arbres = this.reglages().deblayage.foret.arbres.map((arbre, k) => ({
      x: x + arbre.dx * taille,
      y: y + arbre.dy * taille,
      taille: this.tailleDe(idObjet, k, arbre.taille * taille),
      espece: this.especeDe(idObjet, k),
    }));
    arbres.sort((a, b) => piedDeLArbre(a) - piedDeLArbre(b));
    return this.scene.add.container(0, 0, arbres.map((arbre) => this.dessinerUnArbre(arbre)));
  }

  // Le rocher : son image peinte, posée par son pied, si les données en donnent une et qu'elle est chargée ; sinon le SVG.
  dessinerUnRocher(x, y, taille) {
    const { imageDuRocher, piedDuRocher } = this.reglages().deblayage;
    const peint = imageDuRocher && this.scene.textures.exists(CLE_DU_ROCHER_PEINT);
    if (!peint) return this.scene.add.image(x, y, CLE_DU_ROCHER).setDisplaySize(taille, taille);
    const cote = taille * this.reglages().decors.echelle;
    return this.scene.add.image(x, y, CLE_DU_ROCHER_PEINT).setOrigin(0.5, piedDuRocher).setDisplaySize(cote, cote);
  }

  dessinerUnObjet({ id, type, x, y }) {
    const taille = this.reglages().deblayage.taillesPx[type];
    if (type === 'rocher') return this.dessinerUnRocher(x, y, taille);
    if (type === 'foret') return this.dessinerUneForet(id, x, y, taille);
    return this.dessinerUnArbre({ x, y, taille: this.tailleDe(id, 0, taille), espece: this.especeDe(id, 0) });
  }

  // Vrai si les objets dessinés ne sont plus ceux qu'on doit voir (un endroit révélé, un objet déblayé ou repoussé).
  aChange(visibles) {
    return visibles.size !== this.objets.size || [...visibles].some(([id, objet]) => this.objets.get(id)?.etat !== objet.etat);
  }

  // Redessine les objets visibles s'ils ont changé ; avec effet, ceux qui ne l'étaient pas apparaissent en fondu (dureeMs).
  dessiner({ effet = false, dureeMs = 0 } = {}) {
    const visibles = this.objetsVisibles();
    if (!this.aChange(visibles)) { this.mettreAJourLesComptes(); return; }
    const avant = new Set(this.objets.keys());
    for (const objet of this.objets.values()) [objet.dessin, objet.compte, objet.marque].forEach((chose) => chose?.destroy());
    this.objets.clear();
    for (const [id, objet] of visibles) this.objets.set(id, this.poserLObjet(id, objet, effet && !avant.has(id) ? dureeMs : null));
    this.mettreAJourLesComptes();
  }

  // Le dessin d'un objet, le compte de son déblayage et, s'il est là, sa marque, au-dessus de son dessin ; fondu : la
  // durée de son apparition (null : tout de suite). Renvoie ce qu'on garde de lui, avec le cadre où on le touche.
  poserLObjet(id, objet, fondu) {
    const r = this.reglages().deblayage;
    const taille = r.taillesPx[objet.type];
    const opacite = objet.etat === 'en_cours' ? r.opaciteEnCours : 1;
    const dessin = this.dessinerUnObjet({ id, ...objet }).setDepth(this.profondeur(objet.y)).setAlpha(opacite);
    const cadre = this.cadreDuDessin(dessin, objet, taille);
    const sommet = this.sommetDuDessin(dessin, objet, cadre);
    const haut = sommet.haut - (r.marque?.ecartPx ?? 0);
    const compte = this.scene.add.text(sommet.x, haut, '', { fontFamily: 'sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#F2F6EE', stroke: '#2B1A33', strokeThickness: 4 })
      .setOrigin(0.5, 1).setResolution(densite()).setDepth(PROFONDEUR_DES_COMPTES);
    const marque = objet.etat === 'present' ? this.poserLaMarque(sommet.x, haut) : null;
    if (fondu !== null) {
      for (const chose of [dessin, marque].filter(Boolean)) {
        const alpha = chose.alpha;
        chose.setAlpha(0);
        this.scene.tweens.add({ targets: chose, alpha, duration: fondu, ease: 'Sine.easeOut' });
      }
    }
    const touche = marque ? reunirLesCadres([cadre, this.cadreDeLaMarque(sommet.x, haut)]) : cadre;
    return { dessin, compte, marque, x: objet.x, y: objet.y, rayon: taille / 2, cadre: touche, etat: objet.etat };
  }

  // Le cadre du dessin d'un objet en px du monde : les pixels pleins de ses images (un bois : tous ses arbres), sinon le
  // carré de sa taille autour de sa place (un arbre dessiné en code).
  cadreDuDessin(dessin, objet, taille) {
    const images = (dessin.list || [dessin]).filter((chose) => chose.type === 'Image');
    if (!images.length) return { gauche: objet.x - taille / 2, haut: objet.y - taille / 2, droite: objet.x + taille / 2, bas: objet.y + taille / 2 };
    return reunirLesCadres(images.map((image) => cadreDansLeMonde(this.scene, poseDeLImage(image))));
  }

  // Le haut du dessin et le x où poser la marque : l'arbre le plus haut d'un bois (pas le milieu du bois, où elle
  // flotterait au-dessus d'un trou entre les houppiers), sinon la place de l'objet.
  sommetDuDessin(dessin, objet, cadre) {
    const images = (dessin.list || []).filter((chose) => chose.type === 'Image');
    if (!images.length) return { x: objet.x, haut: cadre.haut };
    const cadres = images.map((image) => ({ x: image.x, ...cadreDansLeMonde(this.scene, poseDeLImage(image)) }));
    const plusHaut = cadres.reduce((haut, autre) => (autre.haut < haut.haut ? autre : haut));
    return { x: plusHaut.x, haut: plusHaut.haut };
  }

  // La marque d'un objet qu'on peut déblayer, posée sur bas (en px du monde) au-dessus de lui : l'icône des outils sur
  // son disque clair (fond), d'un seul bloc ; null sans marque.
  poserLaMarque(x, bas) {
    const { marque } = this.reglages().deblayage;
    if (!marque || !this.scene.textures.exists(CLE_DE_LA_MARQUE)) return null;
    const cote = coteDeLaMarque(marque);
    const icone = this.scene.add.image(0, 0, CLE_DE_LA_MARQUE).setDisplaySize(marque.taillePx, marque.taillePx);
    const fond = marque.fond ? [this.scene.add.circle(0, 0, cote / 2, couleur(marque.fond.couleur)).setStrokeStyle(marque.fond.bordPx, couleur(marque.fond.bord))] : [];
    return this.scene.add.container(x, bas - cote / 2, [...fond, icone]).setAlpha(marque.opacite).setDepth(PROFONDEUR_DES_COMPTES);
  }

  // Là où l'on touche la marque posée sur bas, en px du monde.
  cadreDeLaMarque(x, bas) {
    const cote = coteDeLaMarque(this.reglages().deblayage.marque);
    return { gauche: x - cote / 2, haut: bas - cote, droite: x + cote / 2, bas };
  }

  // Le temps qui reste au-dessus de chaque objet en cours de déblayage. Un objet qui a repoussé (son état change sans
  // événement) revient au dessin.
  mettreAJourLesComptes() {
    for (const [id, objet] of this.objets) {
      const enCours = etatDeLObjet(id) === 'en_cours';
      objet.compte.setText(enCours ? texte(ZONE, 'deblayage.reste', { s: Math.ceil(resteDuDeblayage(id)) }) : '');
    }
  }

  mettreAJour() {
    this.dessiner({ effet: true, dureeMs: this.reglages().deblayage.apparitionMs });
  }

  // L'objet touché : sur son dessin (le cadre de ses pixels pleins) ou sa marque, sinon dans le cercle de sa taille
  // autour de sa place ; null s'il n'y en a pas.
  objetTouche(x, y) {
    for (const [id, objet] of this.objets) if (contient(objet.cadre, x, y) || Math.hypot(x - objet.x, y - objet.y) <= objet.rayon) return id;
    return null;
  }

  // Un tap sur un objet : on le déblaie, ou on dit pourquoi pas.
  toucherLObjet(idObjet) {
    const raison = raisonDeNePasDeblayer(idObjet);
    if (raison === 'occupe') return afficherMessage(ZONE, 'deblayage.en_cours', { s: Math.ceil(resteDuDeblayage(idObjet)) });
    if (raison === 'cout') return afficherMessage(ZONE, 'deblayage.cout');
    deblayer(idObjet);
  }

  annoncerLeGain({ lot }) {
    const liste = Object.entries(lot).filter(([, n]) => n > 0).map(([idRessource, n]) => `${n} ${nomDeRessource(idRessource).toLowerCase()}`).join(', ');
    if (liste) afficherMessage(ZONE, 'deblayage.gain', { lot: liste });
  }
}
