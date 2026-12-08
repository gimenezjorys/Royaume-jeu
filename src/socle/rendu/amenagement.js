// Aménager la ville (V3-PA8, conception §3.15 ; prêté à la ville par cette mission) : le rendu des places choisies par
// le joueur, les décorations dessinées en code, et le mode « Aménager » de la vue ville.
// - emplacementsPlaces(emplacements) : les emplacements des données, chacun à la place que la ville lui donne (placeDe,
//   src/ville/places.js). Tant que rien n'a bougé, c'est la liste des données elle-même : la ville est identique.
// - Amenagement (une par ouverture de la vue ville) : suit les déplacements (les images glissent à leur place, noms,
//   bulles, chemins, clairières et forêt suivent), dessine les décorations posées sur le terrain dégagé, et tient le
//   mode : un bouton rond ouvre une barre (consigne, « Annuler », « Terminé ») et la rangée des décorations ; les places
//   du quartier s'éclairent, on touche un bâtiment puis sa nouvelle place. Pendant le mode, les barres du jeu sont
//   cachées et la vue ne répond qu'à lui (taper renvoie vrai).
// Réglages : data/socle/rendu, clé ville.amenagement ; textes : data/ville (amenagement.*, decoration.*).
// Mise en page : amenagement.css.

import { ecouter, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { afficherMessage, creer, masquerLesBarres, montrerLesBarres, surTap } from '../interface/interface.js';
import { mouvementReduit } from '../effets/sensations.js';
import { attaqueEnCours, batimentOccupe, estGarde } from '../../guerre/guerre.js';
import {
  copieDesPlaces, deplacer, occupantDe, peutBouger, placeDe, placesDuQuartier, quartierDe, raisonDeNePasDeplacer, remettreLesPlaces, villeAmenagee,
} from '../../ville/places.js';
import {
  copieDesDecorations, decorationPosee, listeDesDecorations, placeDeLaDecoration, poserUneDecoration, rangerLaDecoration, remettreLesDecorations,
} from '../../ville/decorations.js';
import { densite } from './jeu.js';
import { PALETTE } from './palette.js';

const VILLE = 'ville';
const FEUILLE_DE_STYLE = new URL('./amenagement.css', import.meta.url).href;
const RAISON_DES_BARRES = 'amenagement';
const COTE = 100; // les décorations sont dessinées dans un carré de 100 unités, le sol à 88
const TEXTURE_PX = 128;
const cleDe = (id) => `decoration-${id}`;

// ----- Les places -----

let memoire = { source: null, signature: '', liste: null };

// Les emplacements, chacun à sa place du moment. Un bâtiment déplacé prend la colonne et la ligne de l'emplacement dont
// sa place porte l'id ; un emplacement inconnu de cette disposition (portrait) le laisse à sa place des données.
export function emplacementsPlaces(emplacements) {
  if (!villeAmenagee()) return emplacements;
  const signature = JSON.stringify(copieDesPlaces());
  if (memoire.source === emplacements && memoire.signature === signature) return memoire.liste;
  const liste = emplacements.map((emplacement) => {
    const place = emplacement.objet ? emplacement.id : placeDe(emplacement.id);
    const cible = place === emplacement.id ? null : emplacements.find((autre) => autre.id === place && !autre.objet);
    return cible ? { ...emplacement, colonne: cible.colonne, ligne: cible.ligne } : emplacement;
  });
  memoire = { source: emplacements, signature, liste };
  return liste;
}

// ----- Les décorations, dessinées en code (décision 16 : pas d'image nouvelle en V3) -----

const TEINTES = {
  pierre: 0xc9c2b8, pierreFoncee: 0x8e867b, bois: PALETTE.bois, boisFonce: PALETTE.mur, or: PALETTE.or, bleu: 0x2f5fb3,
  eau: 0x6ec3e8, eauFoncee: 0x2a4d6e, feuille: PALETTE.herbeFoncee, feuilleClaire: 0x8fc46f, rouge: PALETTE.danger,
  blanc: PALETTE.clair, violet: 0x9b6bd1,
};

// Un pinceau à l'échelle u (px par unité) : chaque forme est pleine et cernée d'encre.
function pinceau(g, u) {
  const cerner = () => g.lineStyle(1.6 * u, PALETTE.encre, 1);
  return {
    rect(teinte, x, y, l, h) { cerner(); g.fillStyle(TEINTES[teinte], 1).fillRect(x * u, y * u, l * u, h * u).strokeRect(x * u, y * u, l * u, h * u); },
    ovale(teinte, x, y, l, h) { cerner(); g.fillStyle(TEINTES[teinte], 1).fillEllipse(x * u, y * u, l * u, h * u).strokeEllipse(x * u, y * u, l * u, h * u); },
    rond(teinte, x, y, r) { cerner(); g.fillStyle(TEINTES[teinte], 1).fillCircle(x * u, y * u, r * u).strokeCircle(x * u, y * u, r * u); },
    point(teinte, x, y, r) { g.fillStyle(TEINTES[teinte], 1).fillCircle(x * u, y * u, r * u); },
    forme(teinte, points) {
      cerner();
      const sommets = points.map(([x, y]) => ({ x: x * u, y: y * u }));
      g.fillStyle(TEINTES[teinte], 1).fillPoints(sommets, true).strokePoints(sommets, true, true);
    },
    halo(teinte, x, y, r) { g.fillStyle(TEINTES[teinte], 0.28).fillCircle(x * u, y * u, r * u); },
    ombre() { g.fillStyle(PALETTE.encre, 0.2).fillEllipse(50 * u, 89 * u, 62 * u, 13 * u); },
  };
}

const DESSINS = {
  puits(p) {
    p.rect('boisFonce', 29, 28, 5, 36); p.rect('boisFonce', 66, 28, 5, 36);
    p.ovale('pierreFoncee', 50, 82, 46, 16); p.rect('pierre', 27, 64, 46, 18); p.ovale('pierre', 50, 64, 46, 16);
    p.ovale('eauFoncee', 50, 64, 32, 9);
    p.forme('bois', [[20, 34], [80, 34], [50, 12]]);
  },
  banc(p) {
    p.rect('boisFonce', 23, 44, 5, 42); p.rect('boisFonce', 72, 44, 5, 42);
    p.rect('bois', 19, 46, 62, 8); p.rect('bois', 19, 57, 62, 6);
    p.rect('boisFonce', 27, 74, 5, 13); p.rect('boisFonce', 68, 74, 5, 13);
    p.rect('bois', 16, 67, 68, 8);
  },
  jardin(p) {
    p.ovale('boisFonce', 50, 78, 74, 26); p.ovale('feuille', 50, 75, 64, 21);
    p.rond('feuilleClaire', 33, 70, 10); p.rond('feuilleClaire', 67, 70, 10); p.rond('feuilleClaire', 50, 64, 12);
    for (const [teinte, x, y] of [['rouge', 29, 67], ['rouge', 53, 58], ['rouge', 70, 73], ['or', 40, 74], ['or', 61, 66], ['blanc', 46, 68], ['blanc', 64, 78], ['violet', 35, 79], ['violet', 56, 77]]) {
      p.rond(teinte, x, y, 3.6);
    }
  },
  lampadaire(p) {
    p.halo('or', 50, 26, 22);
    p.ovale('pierreFoncee', 50, 86, 22, 8); p.rect('boisFonce', 47.5, 36, 5, 50);
    p.rect('or', 41, 17, 18, 20); p.rect('boisFonce', 48.6, 17, 2.8, 20);
    p.forme('boisFonce', [[37, 18], [63, 18], [50, 7]]);
  },
  banniere(p) {
    p.ovale('pierre', 50, 86, 24, 9); p.rect('boisFonce', 46, 12, 4, 74);
    p.forme('bleu', [[50, 16], [86, 20], [75, 31], [86, 43], [50, 46]]);
    p.rond('or', 63, 31, 5); p.rond('or', 48, 10, 4);
  },
  fontaine(p) {
    p.ovale('pierreFoncee', 50, 80, 76, 24); p.ovale('pierre', 50, 75, 76, 24); p.ovale('eau', 50, 74, 60, 15);
    p.rect('pierre', 45.5, 48, 9, 27); p.ovale('pierre', 50, 48, 36, 12); p.ovale('eau', 50, 47, 25, 7);
    p.rect('eau', 48.8, 28, 2.4, 18);
    for (const [x, y] of [[50, 26], [44, 33], [56, 33], [40, 42], [60, 42], [36, 70], [64, 70]]) p.point('blanc', x, y, 2.2);
  },
  tonnelle(p) {
    p.rect('boisFonce', 31, 38, 5, 40); p.rect('boisFonce', 64, 38, 5, 40);
    p.rect('bois', 20, 42, 6, 45); p.rect('bois', 74, 42, 6, 45);
    p.ovale('feuille', 50, 38, 72, 32); p.ovale('feuilleClaire', 50, 33, 56, 20);
    for (const [teinte, x, y] of [['rouge', 26, 40], ['blanc', 38, 30], ['or', 50, 44], ['rouge', 62, 30], ['blanc', 74, 40], ['violet', 50, 27]]) p.rond(teinte, x, y, 3.6);
  },
  statue(p) {
    p.rect('pierreFoncee', 30, 72, 40, 15); p.rect('pierre', 35, 62, 30, 10);
    p.rect('blanc', 58.2, 5, 2.6, 22); p.rect('pierre', 56, 24, 5, 16);
    p.forme('pierre', [[42, 62], [58, 62], [56, 36], [44, 36]]);
    p.rond('pierre', 50, 29, 6.5); p.rond('pierreFoncee', 40, 48, 7);
  },
};

// La texture d'une décoration (dessinée une fois par jeu), et son image pour le HTML (une adresse data:).
function textureDe(scene, id) {
  const cle = cleDe(id);
  if (scene.textures.exists(cle)) return cle;
  const cote = Math.round(TEXTURE_PX * densite());
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const p = pinceau(g, cote / COTE);
  p.ombre();
  (DESSINS[id] ?? DESSINS.jardin)(p);
  g.generateTexture(cle, cote, cote);
  g.destroy();
  return cle;
}

// ----- La vue -----

export class Amenagement {
  // options : reglages() (ceux de la ville, pour le format en cours), nomDe(idBatiment), profondeur(y), estDegage(x, y).
  constructor(scene, options) {
    this.scene = scene;
    this.options = options;
    this.actif = false;
    this.choix = null; // { batiment } ou { decoration } : ce que le joueur a pris en main
    this.avant = null; // les places et les décorations à l'entrée du mode (« Annuler »)
    this.decorations = new Map(); // idPlace → image posée
    this.signature = '';
    this.vignettes = new Map(); // idDecoration → bouton de la rangée (construit à la première ouverture)
    this.traits = scene.add.graphics().setDepth(this.reglages().reperes.profondeur);
    this.pulsation = null;
    this.poserLeHtml();
    const arrets = [
      ecouter('batiment_deplace', () => this.suivreLesPlaces({ effet: true })),
      ecouter('decoration_posee', () => { this.dessinerLesDecorations(); this.rafraichir(); }),
      ecouter('decoration_gagnee', ({ id }) => { afficherMessage(VILLE, 'decoration.gagnee', { nom: texte(VILLE, `decoration.${id}.nom`) }); this.rafraichir(); }),
      ecouter('etat_synchronise', () => { this.suivreLesPlaces(); this.rafraichir(); }),
      ecouter('partie_chargee', () => { this.fermer(); this.suivreLesPlaces(); this.rafraichir(); }),
      ecouter('attaque_lancee', () => this.fermer()),
    ];
    // Le terrain dégagé change sans prévenir (révélations, libérations) : les décorations le relisent de temps en temps.
    const veille = scene.time.addEvent({ delay: this.reglages().veilleMs, loop: true, callback: () => this.dessinerLesDecorations() });
    scene.events.once('shutdown', () => {
      arrets.forEach((arreter) => arreter());
      veille.remove();
      if (this.actif) montrerLesBarres(RAISON_DES_BARRES);
      this.bouton.remove();
      this.barre.remove();
      this.rangee.remove();
    });
    scene.events.once('create', () => this.dessinerLesDecorations());
    this.rafraichir();
  }

  reglages() {
    return this.options.reglages().amenagement;
  }

  // ----- Les places sur la carte -----

  centreDe({ colonne, ligne }) {
    const { casePx } = this.options.reglages();
    return { x: (colonne + 0.5) * casePx, y: (ligne + 0.5) * casePx };
  }

  // Le centre d'une place de bâtiment (l'emplacement des données qui porte son id), ou null.
  centreDeLaPlace(idPlace) {
    const emplacement = this.options.reglages().emplacements.find((e) => e.id === idPlace && !e.objet);
    return emplacement ? this.centreDe(emplacement) : null;
  }

  placesDeDecoration() {
    return this.reglages().decorations.map((place) => ({ ...place, ...this.centreDe(place) }));
  }

  // Les places des décorations posées et visibles : la forêt les évite (vueVille, dessinerLaLisiere).
  placesAEviter() {
    return [...this.decorations.values()].map((image) => ({ x: image.x, y: image.y }));
  }

  // Les images des bâtiments rejoignent leur place (après un déplacement, un « Annuler », l'état du meneur) ; noms,
  // bulles, chemins, clairières, forêt et limites de la caméra suivent.
  suivreLesPlaces({ effet = false } = {}) {
    const scene = this.scene;
    const deplaces = [];
    for (const [id, image] of scene.images) {
      const emplacement = scene.emplacement(id);
      if (!emplacement) continue;
      const { x, y } = scene.centre(emplacement);
      if (Math.abs(image.x - x) < 0.5 && Math.abs(image.y - y) < 0.5) continue;
      scene.tweens.killTweensOf(image);
      image.setPosition(x, y).setAlpha(1).setDepth(this.options.profondeur(y));
      deplaces.push(id);
    }
    if (!deplaces.length) return;
    for (const id of deplaces) {
      scene.afficherBatiment(id);
      scene.etiquettes.poser(id);
      if (effet && !mouvementReduit()) scene.rebondir(id);
    }
    scene.replacerLesBulles();
    scene.mettreAJourLeTerrain();
    this.dessinerLesReperes();
  }

  // ----- Les décorations sur la carte -----

  dessinerLesDecorations() {
    const voulues = this.placesDeDecoration()
      .map((place) => ({ ...place, decoration: decorationPosee(place.id) }))
      .filter((place) => place.decoration && this.options.estDegage(place.x, place.y));
    const signature = voulues.map((place) => `${place.id}:${place.decoration}`).join(';');
    if (signature === this.signature) return;
    this.signature = signature;
    for (const image of this.decorations.values()) image.destroy();
    this.decorations.clear();
    const { decoPx, piedY } = this.reglages();
    for (const place of voulues) {
      const image = this.scene.add.image(place.x, place.y, textureDe(this.scene, place.decoration)).setOrigin(0.5, piedY).setDisplaySize(decoPx, decoPx).setDepth(this.options.profondeur(place.y));
      this.decorations.set(place.id, image);
    }
    this.scene.dessinerLaLisiere();
    this.dessinerLesReperes();
  }

  // ----- Le mode -----

  // Pourquoi le mode ne s'ouvre pas maintenant (clé de amenagement.raison.*), ou null.
  raisonDeNePasOuvrir() {
    if (partieDe('socle/progression').tutoriel?.fini === false) return 'tutoriel';
    if (attaqueEnCours()) return 'attaque';
    if (this.scene.sceneEnCours) return 'revelation';
    return null;
  }

  ouvrir() {
    if (this.actif) return;
    const raison = this.raisonDeNePasOuvrir();
    if (raison) { afficherMessage(VILLE, `amenagement.raison.${raison}`); return; }
    this.actif = true;
    this.choix = null;
    this.avant = { places: copieDesPlaces(), decorations: copieDesDecorations() };
    masquerLesBarres(RAISON_DES_BARRES);
    this.rafraichir();
  }

  // « Terminé » : la ville reste comme elle est.
  fermer() {
    if (!this.actif) return;
    this.actif = false;
    this.choix = null;
    this.avant = null;
    montrerLesBarres(RAISON_DES_BARRES);
    this.rafraichir();
  }

  // « Annuler » : ce qu'on a en main est lâché ; sinon tout revient comme à l'entrée du mode, et le mode se ferme.
  annuler() {
    if (this.choix) { this.choix = null; this.rafraichir(); return; }
    const avant = this.avant;
    this.fermer();
    if (!avant) return;
    if (JSON.stringify(avant.places) !== JSON.stringify(copieDesPlaces())) remettreLesPlaces(avant.places);
    if (JSON.stringify(avant.decorations) !== JSON.stringify(copieDesDecorations())) remettreLesDecorations(avant.decorations);
  }

  // Pourquoi ce bâtiment ne se prend pas en main, ou null.
  raisonDeNePasPrendre(idBatiment) {
    const raison = raisonDeNePasDeplacer(idBatiment);
    if (raison) return raison;
    return estGarde(idBatiment) || batimentOccupe(idBatiment) ? 'garde' : null;
  }

  // Les places où peut aller le bâtiment en main : celles de son quartier, sauf la sienne, visibles (un bâtiment montré,
  // ou une place libre sur le terrain dégagé).
  placesOffertes(idBatiment) {
    return placesDuQuartier(quartierDe(idBatiment)).filter((idPlace) => idPlace !== placeDe(idBatiment)).map((idPlace) => {
      const centre = this.centreDeLaPlace(idPlace);
      const occupant = occupantDe(idPlace);
      const montre = occupant && this.scene.images.has(occupant);
      if (!centre || (!montre && !this.options.estDegage(centre.x, centre.y))) return null;
      if (montre && (estGarde(occupant) || batimentOccupe(occupant))) return null;
      return { id: idPlace, ...centre };
    }).filter(Boolean);
  }

  // Un tap sur la ville pendant le mode : vrai (rien d'autre n'y répond). Hors du mode : faux.
  taper(x, y) {
    if (!this.actif) return false;
    const { rayonDeTapPx } = this.reglages();
    const proche = (liste) => liste.filter((p) => Math.hypot(p.x - x, p.y - y) <= rayonDeTapPx).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] ?? null;
    const deco = proche(this.placesDeDecoration().filter((p) => this.options.estDegage(p.x, p.y)));
    if (this.choix?.decoration) {
      if (deco) { poserUneDecoration(this.choix.decoration, deco.id); this.choix = null; }
    } else if (this.choix?.batiment) {
      const touche = this.scene.emplacementTouche(x, y);
      const place = touche && peutBouger(touche.id) ? { id: placeDe(touche.id) } : proche(this.placesOffertes(this.choix.batiment));
      if (place) this.poserLeBatiment(place.id);
    } else if (this.decorationTouchee(x, y)) {
      // Une décoration posée devant un bâtiment se prend sur son dessin, avant le bâtiment.
      this.choix = { decoration: this.decorationTouchee(x, y) };
    } else {
      const touche = this.scene.emplacementTouche(x, y);
      if (touche && !touche.objet) this.prendreLeBatiment(touche.id);
      else if (deco && decorationPosee(deco.id)) this.choix = { decoration: decorationPosee(deco.id) };
    }
    this.rafraichir();
    return true;
  }

  // La décoration dont le dessin est sous le doigt, ou null.
  decorationTouchee(x, y) {
    for (const [idPlace, image] of this.decorations) if (image.getBounds().contains(x, y)) return decorationPosee(idPlace);
    return null;
  }

  prendreLeBatiment(idBatiment) {
    const raison = this.raisonDeNePasPrendre(idBatiment);
    if (raison) afficherMessage(VILLE, `amenagement.raison.${raison}`);
    else this.choix = { batiment: idBatiment };
  }

  poserLeBatiment(idPlace) {
    const idBatiment = this.choix.batiment;
    if (placeDe(idBatiment) === idPlace) { this.choix = null; return; }
    const offerte = this.placesOffertes(idBatiment).some((place) => place.id === idPlace);
    const raison = raisonDeNePasDeplacer(idBatiment, idPlace) ?? (offerte ? null : 'garde');
    if (raison) { afficherMessage(VILLE, `amenagement.raison.${raison}`); return; }
    this.choix = null;
    deplacer(idBatiment, idPlace);
  }

  // ----- Ce que le mode montre -----

  // Les repères sur la carte : les places du quartier du bâtiment en main (ou de tous les bâtiments qui bougent), les
  // emplacements de décoration, et un cerne sous ce qui est en main.
  dessinerLesReperes() {
    const g = this.traits.clear();
    this.pulsation?.remove();
    this.pulsation = null;
    g.setAlpha(1);
    if (!this.actif) return;
    const { casePx } = this.options.reglages();
    const r = this.reglages().reperes;
    const or = Phaser.Display.Color.HexStringToColor(r.couleur).color;
    const clair = Phaser.Display.Color.HexStringToColor(r.couleurDuChoix).color;
    const socle = (centre, couleur, opacite) => {
      const y = centre.y + r.piedCases * casePx;
      g.fillStyle(couleur, opacite * r.remplissage).fillEllipse(centre.x, y, r.largeurCases * casePx, r.hauteurCases * casePx);
      g.lineStyle(r.epaisseurPx, couleur, opacite).strokeEllipse(centre.x, y, r.largeurCases * casePx, r.hauteurCases * casePx);
    };
    const enMain = this.choix?.batiment ?? null;
    if (enMain) {
      for (const place of this.placesOffertes(enMain)) socle(place, or, 1);
      const centre = this.centreDeLaPlace(placeDe(enMain));
      if (centre) socle(centre, clair, 1);
    } else if (!this.choix) {
      for (const [id] of this.scene.images) {
        if (!peutBouger(id) || this.raisonDeNePasPrendre(id)) continue;
        socle(this.scene.centre(this.scene.emplacement(id)), or, r.opaciteAuRepos);
      }
    }
    for (const place of this.placesDeDecoration().filter((p) => this.options.estDegage(p.x, p.y))) {
      const posee = decorationPosee(place.id);
      const choisie = this.choix?.decoration && posee === this.choix.decoration;
      const offerte = Boolean(this.choix?.decoration) && !choisie;
      const couleur = choisie ? clair : or;
      const opacite = offerte || choisie ? 1 : r.opaciteAuRepos;
      g.lineStyle(r.epaisseurPx, couleur, opacite).strokeCircle(place.x, place.y - r.decoHausse, r.rayonDecoPx);
      if (!posee) {
        g.fillStyle(couleur, opacite * r.remplissage).fillCircle(place.x, place.y - r.decoHausse, r.rayonDecoPx);
        g.lineBetween(place.x - r.croixPx, place.y - r.decoHausse, place.x + r.croixPx, place.y - r.decoHausse);
        g.lineBetween(place.x, place.y - r.decoHausse - r.croixPx, place.x, place.y - r.decoHausse + r.croixPx);
      }
    }
    if (this.choix && !mouvementReduit()) {
      this.pulsation = this.scene.tweens.add({ targets: g, alpha: r.pulsation.opacite, duration: r.pulsation.dureeMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  // ----- Le HTML : le bouton rond, la barre du mode, la rangée des décorations -----

  poserLeHtml() {
    if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) {
      document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
    }
    const ecran = document.getElementById('interface');
    this.pastille = creer('span.amenager-pastille');
    this.bouton = creer('button.bouton.amenager-bouton.place-barre', { type: 'button', 'data-place': 'amenager', 'data-action': 'amenager', 'aria-label': texte(VILLE, 'amenagement.bouton'), title: texte(VILLE, 'amenagement.bouton') }, [creer('span.amenager-icone'), this.pastille]);
    surTap(this.bouton, () => this.ouvrir());
    this.consigne = creer('p.amenager-consigne');
    this.ranger = creer('button.bouton.amenager-ranger', { type: 'button', 'data-action': 'amenager-ranger', texte: texte(VILLE, 'amenagement.ranger') });
    surTap(this.ranger, () => { if (this.choix?.decoration) rangerLaDecoration(this.choix.decoration); this.choix = null; this.rafraichir(); });
    const annuler = creer('button.bouton.amenager-annuler', { type: 'button', 'data-action': 'amenager-annuler', texte: texte(VILLE, 'amenagement.annuler') });
    surTap(annuler, () => this.annuler());
    const termine = creer('button.bouton.amenager-termine', { type: 'button', 'data-action': 'amenager-termine', texte: texte(VILLE, 'amenagement.termine') });
    surTap(termine, () => this.fermer());
    this.barre = creer('div.amenager-barre', {}, [
      creer('div.amenager-textes', {}, [creer('strong.amenager-titre', { texte: texte(VILLE, 'amenagement.titre') }), this.consigne]),
      this.ranger, annuler, termine,
    ]);
    this.total = creer('p.amenager-total');
    this.liste = creer('div.amenager-liste');
    this.rangee = creer('div.amenager-rangee', {}, [this.total, this.liste]);
    this.barre.hidden = true;
    this.rangee.hidden = true;
    ecran.append(this.bouton, this.barre, this.rangee);
  }

  // Une décoration de la rangée : son dessin, son bonheur ; grisée tant qu'elle n'est pas gagnée (un toucher dit comment).
  // Construite une fois, puis seulement mise à jour (on cache, on ne retire pas).
  vignette(decoration) {
    let bouton = this.vignettes.get(decoration.id);
    if (!bouton) {
      const image = creer('img.amenager-image', { alt: '', src: this.scene.textures.getBase64(textureDe(this.scene, decoration.id)) });
      bouton = creer('button.amenager-vignette', { type: 'button', 'data-decoration': decoration.id, title: decoration.nom, 'aria-label': decoration.nom }, [image, creer('span.amenager-bonheur', { texte: `+${decoration.bonheur}` })]);
      surTap(bouton, () => {
        const actuelle = listeDesDecorations().find((d) => d.id === decoration.id);
        if (!actuelle.gagnee) { afficherMessage(VILLE, 'decoration.a_gagner', { condition: actuelle.condition }); return; }
        this.choix = this.choix?.decoration === decoration.id ? null : { decoration: decoration.id };
        this.rafraichir();
      });
      this.vignettes.set(decoration.id, bouton);
      this.liste.append(bouton);
    }
    bouton.dataset.etat = !decoration.gagnee ? 'a-gagner' : decoration.place ? 'posee' : 'rangee';
    bouton.classList.toggle('choisie', this.choix?.decoration === decoration.id);
    return bouton;
  }

  texteDeLaConsigne() {
    if (this.choix?.batiment) return texte(VILLE, 'amenagement.consigne.place', { nom: this.options.nomDe(this.choix.batiment) });
    if (this.choix?.decoration) return texte(VILLE, 'amenagement.consigne.place', { nom: texte(VILLE, `decoration.${this.choix.decoration}.nom`) });
    return texte(VILLE, 'amenagement.consigne');
  }

  // Remet le HTML et les repères d'accord avec le mode et ce qui est en main.
  rafraichir() {
    const decorations = listeDesDecorations();
    this.bouton.hidden = this.actif;
    this.pastille.hidden = !decorations.some((d) => d.gagnee && !d.place);
    this.barre.hidden = !this.actif;
    this.rangee.hidden = !this.actif;
    if (this.actif) {
      this.consigne.textContent = this.texteDeLaConsigne();
      this.ranger.hidden = !(this.choix?.decoration && placeDeLaDecoration(this.choix.decoration));
      const posees = decorations.filter((d) => d.place);
      const { bonheurMax } = lireDonnees(VILLE).decorations;
      this.total.textContent = texte(VILLE, 'decoration.total', { n: Math.min(bonheurMax, posees.reduce((somme, d) => somme + d.bonheur, 0)), max: bonheurMax });
      decorations.forEach((d) => this.vignette(d));
    }
    this.dessinerLesReperes();
  }
}
