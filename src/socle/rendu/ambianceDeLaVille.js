// L'ambiance de la ville en code (V2, G3+) : la fumée des cheminées et de la forge, les étincelles du forgeron et des
// chantiers (particules.js), et la saison visible : la ville suit le mois réel de l'hémisphère nord.
// - hiver : neige légère, sol plus froid ; printemps : fleurs semées dans l'herbe, pétales ; été : lumière plus chaude ;
//   automne : feuilles qui tombent, sol plus roux.
// Une teinte et des particules, rien qui change le jeu. « Effets réduits » ou « Économie de batterie » : ni particules
// ni fleurs (les teintes restent : elles ne coûtent rien).
// La nuit (V3-R7, G15) : les fenêtres des bâtiments rénovés s'allument une à une à la tombée de la nuit (des points de
// lumière en mode ADD, posés en parts de l'image), dans une lueur chaude : le voile est plus chaud près des lumières.
// Rien en « Effets réduits ».
// Réglages : data/socle/rendu, clés ville.ambiance (foyers), ville.saisonsVisibles et ville.nuit (fenetres, halo).

import { lireDonnees, maintenant } from '../noyau/noyau.js';
import { effetsReduits } from './ambiance.js';
import { hasardFixe } from './biomes.js';
import { niveauDuBatiment, nomDuVisuel } from './batiments.js';
import { chantierDe } from './echafaudages.js';
import { poserDesParticules, textureDeParticule } from './particules.js';

const ZONE = 'socle/rendu';

function reglages() {
  return lireDonnees(ZONE).ville;
}

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

// La saison du moment : celle du mois réel (hémisphère nord).
export function saisonDuMoment() {
  const mois = new Date(maintenant()).getMonth();
  const { mois: parSaison } = reglages().saisonsVisibles;
  return Object.keys(parSaison).find((saison) => parSaison[saison].includes(mois)) ?? null;
}

export class AmbianceDeLaVille {
  // images() : Map idBatiment → image posée ; monde : le rectangle de tout le monde de la ville ; estDegage(x, y) ;
  // profondeur(y) ; profondeurDuSol : juste au-dessus de l'herbe ; auDessus : au-dessus de tout (sous l'interface).
  constructor(scene, { images, monde, estDegage, profondeur, profondeurDuSol, auDessus }) {
    Object.assign(this, { scene, images, monde, estDegage, profondeur, profondeurDuSol, auDessus });
    this.foyers = new Map(); // `${id}:${sorte}` → émetteur
    this.depuisLeCompteMs = Infinity;
    this.saison = null;
    this.objetsDeSaison = [];
    this.pluieDeSaison = null;
    this.reglerLaSaison(saisonDuMoment());
    this.nuit = false;
    this.lumieres = new Map(); // `${id}:${rang}` (ou `${id}:halo`) → image de lumière
    this.depuisLesLumieresMs = 0;
  }

  // ----- Les foyers : fumées et étincelles, au-dessus des bâtiments qui en ont -----

  foyersVoulus() {
    const { ambiance } = reglages();
    const voulus = new Map();
    for (const [id, image] of this.images()) {
      if (!image.active || !image.visible) continue;
      const bornes = image.getBounds();
      const ajouter = (sorte, [px, py]) => {
        const x = bornes.x + bornes.width * px;
        const y = bornes.y + bornes.height * py;
        if (voulus.size < ambiance.maxFoyers && this.estDegage(x, y)) voulus.set(`${id}:${sorte}`, { sorte, x, y, profondeur: this.profondeur(bornes.bottom) + 1 });
      };
      // Un chantier en cours : des étincelles ; un bâtiment rénové : ses foyers des données.
      if (chantierDe(id)) ajouter('etincelles', ambiance.chantier);
      else if (niveauDuBatiment(id) >= 1) for (const foyer of ambiance.foyers[id] ?? []) ajouter(foyer.sorte, foyer.place);
    }
    return voulus;
  }

  reglerLesFoyers() {
    const voulus = effetsReduits() ? new Map() : this.foyersVoulus();
    for (const [cle, emetteur] of this.foyers) {
      const voulu = voulus.get(cle);
      if (voulu && Math.abs(emetteur.x - voulu.x) < 1 && Math.abs(emetteur.y - voulu.y) < 1) continue;
      emetteur.destroy();
      this.foyers.delete(cle);
    }
    for (const [cle, { sorte, x, y, profondeur }] of voulus) {
      if (this.foyers.has(cle)) continue;
      const emetteur = poserDesParticules(this.scene, sorte, x, y, { profondeur });
      if (emetteur) this.foyers.set(cle, emetteur);
    }
  }

  // ----- La saison -----

  reglerLaSaison(saison) {
    if (saison === this.saison) return;
    this.saison = saison;
    this.objetsDeSaison.forEach((objet) => objet.destroy());
    this.objetsDeSaison = [];
    this.pluieDeSaison?.destroy();
    this.pluieDeSaison = null;
    const fiche = reglages().saisonsVisibles.fiches[saison];
    if (!fiche) return;
    const { x, y, largeur, hauteur } = this.monde;
    // Le sol plus froid ou plus roux : une teinte posée juste au-dessus de l'herbe, sous les chemins et les bâtiments.
    if (fiche.sol) this.objetsDeSaison.push(this.scene.add.rectangle(x + largeur / 2, y + hauteur / 2, largeur * 3, hauteur * 3, couleur(fiche.sol), fiche.opaciteDuSol).setDepth(this.profondeurDuSol));
    // La lumière plus chaude : un voile sur toute la vue.
    if (fiche.lumiere) this.objetsDeSaison.push(this.scene.add.rectangle(x + largeur / 2, y + hauteur / 2, largeur * 3, hauteur * 3, couleur(fiche.lumiere), fiche.opaciteDeLaLumiere).setDepth(this.auDessus - 4));
    if (effetsReduits()) return;
    // Les fleurs du printemps : de petits points semés dans l'herbe, toujours aux mêmes places.
    if (fiche.fleurs) {
      const hasard = hasardFixe('fleurs');
      const dessin = this.scene.add.graphics().setDepth(this.profondeurDuSol + 0.1);
      for (let n = 0; n < fiche.fleurs.nombre; n++) {
        const fx = x + hasard() * largeur;
        const fy = y + hasard() * hauteur;
        const teinte = couleur(fiche.fleurs.couleurs[Math.floor(hasard() * fiche.fleurs.couleurs.length)]);
        dessin.fillStyle(teinte, 0.95).fillCircle(fx, fy, fiche.fleurs.rayonPx).fillCircle(fx + fiche.fleurs.rayonPx * 1.6, fy + fiche.fleurs.rayonPx * 0.8, fiche.fleurs.rayonPx * 0.8);
      }
      this.objetsDeSaison.push(dessin);
    }
    // Neige, feuilles ou pétales : un émetteur large qui suit le haut de la vue.
    if (fiche.particules) this.pluieDeSaison = poserDesParticules(this.scene, fiche.particules, 0, 0, { profondeur: this.auDessus - 2, zone: fiche.zone });
  }

  // ----- La nuit : fenêtres allumées et lueurs chaudes -----

  // Ce qui doit luire : par bâtiment rénové hors du brouillard, ses fenêtres (celles de son visuel s'il en a) et sa lueur.
  lumieresVoulues() {
    const { fenetres, halo } = reglages().nuit;
    const voulues = new Map();
    for (const [id, image] of this.images()) {
      const places = fenetres.placesParVisuel?.[id]?.[nomDuVisuel(id)] ?? fenetres.places[id];
      if (!places?.length || !image.active || !image.visible || niveauDuBatiment(id) < 1) continue;
      const bornes = image.getBounds();
      const point = ([px, py]) => ({ x: bornes.x + bornes.width * px, y: bornes.y + bornes.height * py });
      const centre = point(halo.place);
      if (!this.estDegage(centre.x, centre.y)) continue;
      voulues.set(`${id}:halo`, { ...centre, taille: bornes.width * halo.taillePart, teinte: halo.couleur, opacite: halo.opacite, profondeur: this.auDessus + 0.4 });
      places.forEach((place, rang) => voulues.set(`${id}:${rang}`, {
        ...point(place), taille: bornes.width * fenetres.taillePart, teinte: fenetres.couleur, opacite: fenetres.opacite, profondeur: this.auDessus + 0.5,
      }));
    }
    return voulues;
  }

  // La nuit tombe ou se lève (vueVille.reglerLaNuit) : les lumières s'allument une à une, ou s'éteignent.
  reglerLaNuit(nuit) {
    this.nuit = nuit;
    this.reglerLesLumieres(true);
  }

  // Les lumières suivent les bâtiments : une nouvelle s'allume (une à une à la tombée de la nuit), une qui n'est plus
  // voulue s'éteint, les autres suivent leur bâtiment.
  reglerLesLumieres(uneAUne = false) {
    const { fenetres } = reglages().nuit;
    const voulues = this.nuit && !effetsReduits() ? this.lumieresVoulues() : new Map();
    for (const [cle, lumiere] of this.lumieres) {
      const voulue = voulues.get(cle);
      if (voulue) { lumiere.setPosition(voulue.x, voulue.y); continue; }
      this.lumieres.delete(cle);
      this.scene.tweens.killTweensOf(lumiere);
      this.scene.tweens.add({ targets: lumiere, alpha: 0, duration: fenetres.fonduMs, delay: Math.random() * fenetres.fonduMs, onComplete: () => lumiere.destroy() });
    }
    const nouvelles = [...voulues].filter(([cle]) => !this.lumieres.has(cle)).sort(() => Math.random() - 0.5);
    const cle = textureDeParticule(this.scene);
    const cote = lireDonnees(ZONE).particules.texturePx;
    nouvelles.forEach(([nom, voulue], rang) => {
      const lumiere = this.scene.add.image(voulue.x, voulue.y, cle).setTint(couleur(voulue.teinte)).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(voulue.taille / cote).setDepth(voulue.profondeur).setAlpha(0);
      const delai = uneAUne && !nom.endsWith(':halo') ? (rang / nouvelles.length) * fenetres.allumageMs : 0;
      this.scene.tweens.add({ targets: lumiere, alpha: voulue.opacite, duration: fenetres.fonduMs, delay: delai });
      this.lumieres.set(nom, lumiere);
    });
  }

  mettreAJour(deltaMs) {
    this.depuisLesLumieresMs += deltaMs;
    if (this.depuisLesLumieresMs > reglages().nuit.rafraichissementMs) {
      this.depuisLesLumieresMs = 0;
      this.reglerLesLumieres();
    }
    this.depuisLeCompteMs += deltaMs;
    if (this.depuisLeCompteMs > reglages().ambiance.rafraichissementMs) {
      this.depuisLeCompteMs = 0;
      this.reglerLesFoyers();
      this.reglerLaSaison(saisonDuMoment());
    }
    if (this.pluieDeSaison) {
      const vue = this.scene.cameras.main.worldView;
      this.pluieDeSaison.setPosition(vue.centerX, vue.y - 12);
    }
  }
}
