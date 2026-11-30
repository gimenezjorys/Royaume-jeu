// Une ville gardée vue de près (phase 5, document §3.6 : passage d'une ville à l'autre). La ville au centre, sur le sol
// de son biome, sa garnison autour (une image par soldat, jusqu'à un maximum par type). Par-dessus, en HTML : son nom,
// sa spécialité, sa garnison et ce qu'elle rapporte ; des flèches pour passer à la ville gardée précédente ou suivante ;
// Spécialité (panneau du tycoon), Garnison (panneau des villes de la guerre), Retour : la vue ville, la caméra
// sur cette ville, au-delà des remparts (phase 7, mission Romain 3 : la carte des villes est dans la ville).
// Réglages : data/socle/rendu/equilibrage.json, clés villeGardee et biomes.

import { ecouter, lireDonnees, texte } from '../noyau/noyau.js';
import { creer, surTap } from '../interface/interface.js';
import { garnisonDuJoueur, imageDuCombattant, nomDeLaTroupe, nomDeLaVille, ouvrirLesVilles, soldatsEnGarnison, villeRapporte, villesGardees } from '../../guerre/guerre.js';
import { ouvrirLesVillesSpecialisees, specialiteDe } from '../../tycoon/tycoon.js';
import { cheminDeLaVille, cleDeLaVille, demanderLeLieuAuRetour } from './dehors.js';
import { CLE_VILLE_GARDEE, CLE_VUE_VILLE, chargerUneImage, densite } from './jeu.js';
import { ecran, selonLEcran } from './format.js';
import { biomeDeLaVille, chargerLeBiome, dessinerLeSol } from './biomes.js';
import { chargerLeStyleDesScenes } from './sceneHtml.js';

const ZONE = 'socle/rendu';
const EVENEMENTS = ['garnison_changee', 'specialite_choisie', 'ville_reprise'];

function reglages() {
  return selonLEcran(lireDonnees(ZONE).villeGardee);
}

// Le milieu de la ville : au centre de la place laissée à gauche de la colonne des boutons (margeDroitePx), à la
// largeur de l'écran du moment ; centreY en px de la maquette.
function centreDeLaVille() {
  const { centreY, margeDroitePx } = reglages();
  return { x: (ecran().largeur - margeDroitePx) / 2, y: centreY };
}

function cleDeLaTroupe(type) {
  return `troupe-${type}`;
}

export class SceneDeLaVilleGardee extends Phaser.Scene {
  constructor() {
    super(CLE_VILLE_GARDEE);
  }

  init({ id }) {
    this.idVille = id;
  }

  preload() {
    const { tailleVillePx, tailleSoldatPx } = reglages();
    chargerLeBiome(this, biomeDeLaVille(this.idVille));
    chargerUneImage(this, cleDeLaVille(this.idVille), cheminDeLaVille(this.idVille), Math.ceil(tailleVillePx * densite()));
    for (const type of Object.keys(garnisonDuJoueur(this.idVille))) {
      // L'image du soldat passe par le registre d'images (imageDuCombattant, mission Jorys 8) : l'ancien SVG sinon.
      chargerUneImage(this, cleDeLaTroupe(type), imageDuCombattant('troupe', type), Math.ceil(tailleSoldatPx * densite() * 2));
    }
  }

  create() {
    const { largeur, hauteur } = ecran();
    this.cameras.main.setZoom(densite()).centerOn(largeur / 2, hauteur / 2);
    this.biome = biomeDeLaVille(this.idVille);
    dessinerLeSol(this, this.biome, { largeur, hauteur, centreX: centreDeLaVille().x }, this.idVille);
    this.dessinerLaVille();
    this.dessinerLaGarnison();
    this.monterLeHtml();
    const arrets = EVENEMENTS.map((nom) => ecouter(nom, () => this.apresUnChangement()));
    this.events.once('shutdown', () => { arrets.forEach((arreter) => arreter()); this.html?.remove(); this.html = null; });
  }

  // L'écran a changé de taille : la scène se redessine sur la nouvelle largeur (sol, ville, garnison et boutons).
  redimensionner() {
    this.scene.restart({ id: this.idVille });
  }

  dessinerLaVille() {
    const { tailleVillePx } = reglages();
    const centre = centreDeLaVille();
    this.add.ellipse(centre.x, centre.y + tailleVillePx * 0.42, tailleVillePx * 0.9, tailleVillePx * 0.18, 0x2b1a33, 0.18);
    this.add.image(centre.x, centre.y, cleDeLaVille(this.idVille)).setDisplaySize(tailleVillePx, tailleVillePx);
  }

  // Les soldats en rangs devant la ville : une ligne par type, au plus soldatsMaxParType images.
  dessinerLaGarnison() {
    const { tailleVillePx, tailleSoldatPx, soldatsMaxParType, ecartPx } = reglages();
    const centre = centreDeLaVille();
    this.soldats?.destroy(true);
    this.soldats = this.add.container(0, 0);
    Object.entries(garnisonDuJoueur(this.idVille)).filter(([, n]) => n > 0).forEach(([type, n], ligne) => {
      const nombre = Math.min(n, soldatsMaxParType);
      const y = centre.y + tailleVillePx / 2 + tailleSoldatPx * (0.8 + ligne);
      for (let i = 0; i < nombre; i++) {
        const x = centre.x + (i - (nombre - 1) / 2) * ecartPx;
        const soldat = this.add.image(x, y, cleDeLaTroupe(type)).setDisplaySize(tailleSoldatPx, tailleSoldatPx);
        this.tweens.add({ targets: soldat, y: y - 3, duration: 500 + i * 37, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.soldats.add(soldat);
      }
    });
  }

  // Les villes gardées dans l'ordre de la guerre ; passer à la précédente ou à la suivante (en boucle).
  voisine(sens) {
    const gardees = villesGardees();
    const rang = gardees.indexOf(this.idVille);
    if (gardees.length < 2 || rang < 0) return null;
    return gardees[(rang + sens + gardees.length) % gardees.length];
  }

  lignes() {
    const specialite = specialiteDe(this.idVille);
    const garnison = Object.entries(garnisonDuJoueur(this.idVille)).filter(([, n]) => n > 0).map(([type, n]) => `${n} ${nomDeLaTroupe(type).toLowerCase()}`).join(', ');
    return [
      texte(ZONE, 'villeGardee.biome', { biome: texte(ZONE, `biome.${this.biome}.nom`) }),
      specialite ? texte(ZONE, 'villeGardee.specialite', { specialite: texte('tycoon', `specialite.${specialite}.nom`) }) : texte(ZONE, 'villeGardee.sansSpecialite'),
      texte(ZONE, 'villeGardee.garnison', { n: soldatsEnGarnison(this.idVille), detail: garnison || texte(ZONE, 'villeGardee.personne') }),
      texte(ZONE, villeRapporte(this.idVille) ? 'villeGardee.rapporte' : 'villeGardee.rapportePas'),
    ];
  }

  bouton(cle, auTap, classe = '') {
    const element = creer(`button.bouton.scene-bouton${classe}`, { type: 'button', texte: texte(ZONE, cle) });
    surTap(element, auTap);
    return element;
  }

  monterLeHtml() {
    chargerLeStyleDesScenes();
    this.html?.remove();
    const precedente = this.voisine(-1);
    const suivante = this.voisine(1);
    const titre = creer('div.ville-titre', {}, [
      this.bouton('villeGardee.precedente', () => precedente && this.scene.restart({ id: precedente }), '.ville-fleche'),
      creer('h2.scene-titre.ville-nom', { texte: nomDeLaVille(this.idVille) }),
      this.bouton('villeGardee.suivante', () => suivante && this.scene.restart({ id: suivante }), '.ville-fleche'),
    ]);
    for (const fleche of titre.querySelectorAll('.ville-fleche')) fleche.disabled = !precedente;
    const infos = creer('div.scene-resultat.ville-infos', {}, this.lignes().map((ligne) => creer('p.scene-detail', { texte: ligne })));
    const boutons = creer('div.scene-boutons', {}, [
      this.bouton('villeGardee.choisirSpecialite', ouvrirLesVillesSpecialisees),
      this.bouton('villeGardee.garnisonBouton', ouvrirLesVilles),
      this.bouton('villeGardee.retour', () => this.revenir(), '.scene-secondaire'),
    ]);
    this.html = creer('div.scene-html', {}, [titre, creer('div.scene-pied', {}, [infos, boutons])]);
    document.getElementById('interface').append(this.html);
  }

  // Retour : la vue ville, la caméra sur cette ville au-delà des remparts (les boutons Ville et Carte du bas sortent aussi).
  revenir() {
    demanderLeLieuAuRetour(this.idVille);
    this.scene.start(CLE_VUE_VILLE);
  }

  // Une garnison rappelée jusqu'au dernier soldat, ou une ville reprise : on revient sur la ville, la caméra sur elle.
  apresUnChangement() {
    if (!villesGardees().includes(this.idVille)) return this.revenir();
    this.scene.restart({ id: this.idVille });
  }
}
