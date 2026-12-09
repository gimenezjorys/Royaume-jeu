// La boucle tycoon d'une pièce, vue dans la scène (V4-J4, décision V4-3) : au-dessus de chaque poste qui produit, son
// rythme (« +12/min », ou pourquoi il s'arrête : « Il manque du blé ») ; à côté du poste qui la porte, la pile de ce
// qu'il a produit. En passant près d'une pile, elle part dans le stock et le gain s'envole en chiffre. Se tenir près
// d'un poste, c'est y travailler : « Tu travailles : +100 % » s'écrit au-dessus de lui et son rythme change ; à l'arrêt,
// il revient. Les matières viennent du stock toutes seules tant qu'on est dans la pièce. Le domaine du bâtiment fait les
// comptes (pieces.js, declarerBoucle) ; ici, seulement ce qui se voit et le moment où on le demande.
// Réglages : data/socle/rendu/equilibrage.json, clé interieur.boucle.

import { emettre, formatDeLaLangue, lireDonnees, texte } from '../noyau/noyau.js';
import { ficheRessource } from '../economie/economie.js';
import { envolerDepuis } from '../effets/effets.js';
import { boucleDe } from './pieces.js';
import { zonesDeLHabillage } from './habillage.js';
import { densite } from './jeu.js';
import { ecran, selonLEcran } from './format.js';
import { OR, styleDuTexte } from './textes.js';

const ZONE = 'socle/rendu';
// Au-dessus des postes et des marcheurs, sous le signe et la flèche.
const PROFONDEUR = 99000;

function reglages() {
  return selonLEcran(lireDonnees(ZONE).interieur);
}

// Un rythme par minute, court : une décimale sous 10, entier au-dessus.
export function texteDuRythme(parMinute) {
  const n = parMinute < 10 ? Math.round(parMinute * 10) / 10 : Math.round(parMinute);
  return texte(ZONE, 'interieur.boucle.gain', { n: n.toLocaleString(formatDeLaLangue(), { maximumFractionDigits: 1 }) });
}

// L'icône de ce que le bâtiment produit, à charger avec la pièce (la pile en est faite).
export function imagesDeLaBoucle(idBatiment) {
  const ressource = boucleDe(idBatiment)?.gainParMinute(idBatiment)?.ressource;
  const icone = ressource ? ficheRessource(ressource)?.icone : null;
  return icone ? [icone] : [];
}

// Un point de la pièce, en px de la page (d'où part l'envol d'un gain).
function versLaPage(scene, x, y) {
  const point = scene.versLEcran(x, y);
  const base = document.getElementById('interface').getBoundingClientRect();
  const u = base.height / ecran().hauteur;
  return { x: base.left + point.x * u, y: base.top + point.y * u };
}

// scene : la pièce (interieur.js). Renvoie { ajouter(poste), rafraichir(autour, immobile), etiquette(poste) → vrai si le poste
// porte un rythme, travail() → le poste où l'on travaille }. Sans boucle déclarée pour ce bâtiment, rien ne se dessine.
export function creerBoucle(scene) {
  const { idBatiment } = scene;
  const boucle = scene.nettoyage ? null : boucleDe(idBatiment);
  const vues = new Map(); // poste.id → { poste, gain, travail, pile: { icones, nombre } }
  let ouTravaille = null;
  let dernierTravail = -Infinity;
  let derniereAlimentation = -Infinity;
  let bandeau = null; // le rectangle du bandeau de l'habillage (px de la maquette), relu avec l'alimentation

  // La taille d'un texte en unités de la scène, pour qu'il ait taillePx de la maquette à l'écran.
  const echelleDuTexte = () => densite() / (scene.cameras.main.zoom || 1);

  // Sur un fond sombre : posé au-dessus d'un poste du devant, il passe sur celui du fond et doit rester lisible.
  function creerTexte(taillePx, couleur, fond = null) {
    const style = { ...styleDuTexte('chiffre', taillePx, { couleur }), ...(fond ? { backgroundColor: fond, padding: { x: 4, y: 1 } } : {}) };
    return scene.add.text(0, 0, '', style).setOrigin(0.5, 1).setDepth(PROFONDEUR).setVisible(false);
  }

  function ajouter(poste) {
    if (!boucle || vues.has(poste.id)) return;
    const r = reglages().boucle;
    vues.set(poste.id, { poste, gain: creerTexte(r.gainPx, null, r.fond), pile: { icones: [], nombre: creerTexte(r.nombrePx) } });
  }

  // La pile d'un poste : quelques icônes de la ressource posées l'une sur l'autre à côté de lui, et leur nombre.
  function dessinerLaPile(vue, pile) {
    const r = reglages().boucle;
    const { poste } = vue;
    const taille = reglages().taillePostePx * (poste.echelle ?? 1);
    const icone = pile?.ressource ? ficheRessource(pile.ressource)?.icone : null;
    const montrees = pile && icone && scene.textures.exists(icone) ? Math.min(pile.nombre, r.pileMax) : 0;
    const x = poste.centre.x + taille * r.pileDecalage[0];
    const y = poste.centre.y + taille * r.pileDecalage[1];
    while (vue.pile.icones.length < montrees) vue.pile.icones.push(scene.add.image(0, 0, icone).setDepth(y + 1));
    vue.pile.icones.forEach((image, rang) => {
      image.setVisible(rang < montrees);
      if (rang >= montrees) return;
      const cote = taille * r.pileIconePart;
      image.setDisplaySize(cote, cote).setPosition(x + (rang % 2 ? cote * 0.18 : -cote * 0.12), y - rang * cote * r.pilePasPart);
    });
    const nombre = vue.pile.nombre.setVisible(montrees > 0);
    if (montrees > 0) nombre.setText(`${pile.nombre}`).setScale(echelleDuTexte()).setPosition(x + taille * r.pileIconePart * 0.55, y + taille * r.pileIconePart * 0.5);
  }

  // Une ligne au-dessus du poste, grosse et lisible : son rythme (« +12/min »), en or avec ta part quand tu y
  // travailles (« +24/min · toi +100 % ») ; ce qui l'arrête (« Manque de blé ») ; ou, sur un poste qui recueille sans
  // produire, « Tu travailles : +100 % ».
  function ecrireLeRythme(vue, travaille, boosts) {
    const r = reglages().boucle;
    const { poste } = vue;
    const gain = boucle.gainParMinute(idBatiment, poste.id);
    const travail = travaille ? boosts.find((b) => b.source === 'travail' && b.actif) : null;
    let ligne = null;
    let couleur = r.couleur;
    if (gain?.arret) { ligne = gain.arret; couleur = r.couleurArret; }
    else if (gain && travail) { ligne = texte(ZONE, 'interieur.boucle.travail', { gain: texteDuRythme(gain.parMinute), n: Math.round(travail.part * 100) }); couleur = OR; }
    else if (gain) ligne = texteDuRythme(gain.parMinute);
    else if (travail) { ligne = travail.texte; couleur = OR; }
    vue.gain.setVisible(Boolean(ligne));
    if (!ligne) return;
    const demi = (reglages().taillePostePx * (poste.echelle ?? 1)) / 2;
    vue.gain.setText(ligne).setColor(couleur).setScale(echelleDuTexte());
    // Au-dessus du poste ; sous lui quand le bandeau de l'habillage le couvrirait (rang du fond).
    const dessus = scene.versLEcran(poste.centre.x, poste.centre.y - demi);
    const couvert = bandeau && Math.abs(dessus.x - (bandeau.x + bandeau.largeur / 2)) < bandeau.largeur / 2 + r.gainPx * 3
      && dessus.y - r.gainPx * 1.6 < bandeau.y + bandeau.hauteur;
    if (couvert) vue.gain.setOrigin(0.5, 0).setPosition(poste.centre.x, poste.centre.y + demi);
    else vue.gain.setOrigin(0.5, 1).setPosition(poste.centre.x, poste.centre.y - demi);
  }

  // Se tenir au poste le plus proche, c'est y travailler (redemandé toutes les travailMs tant qu'on y reste).
  // Le premier instant au poste le dit (poste_utilise, action travail : le tutoriel le suit).
  function travailler(aPortee, maintenant) {
    // On travaille à un poste qui produit (il a un rythme) ou qui recueille (il porte une pile).
    const deTravail = (poste) => vues.has(poste.id) && Boolean(boucle.gainParMinute(idBatiment, poste.id) || boucle.pile(idBatiment, poste.id));
    const ici = aPortee.find(deTravail) ?? null;
    if (!ici) { ouTravaille = null; return; }
    if (ici === ouTravaille && maintenant - dernierTravail < reglages().boucle.travailMs) return;
    if (!boucle.travailler(idBatiment, ici.id)) { if (ici !== ouTravaille) ouTravaille = null; return; }
    dernierTravail = maintenant;
    if (ici === ouTravaille) return;
    ouTravaille = ici;
    emettre('poste_utilise', { id: idBatiment, poste: ici.id, type: ici.type, action: 'travail' });
  }

  // En passant à portée d'une pile, elle part dans le stock : le gain s'envole de la pile.
  function ramasser(aPortee) {
    for (const poste of aPortee) {
      const pile = boucle.pile(idBatiment, poste.id);
      if (!(pile?.nombre > 0)) continue;
      const taille = reglages().taillePostePx * (poste.echelle ?? 1);
      const [dx, dy] = reglages().boucle.pileDecalage;
      const depuis = versLaPage(scene, poste.centre.x + taille * dx, poste.centre.y + taille * dy);
      if (!envolerDepuis(depuis, () => boucle.ramasser(idBatiment, poste.id))) continue;
      emettre('poste_utilise', { id: idBatiment, poste: poste.id, type: poste.type, action: 'ramasser' });
    }
  }

  for (const poste of scene.postes) ajouter(poste);

  return {
    ajouter,
    // Un poste qui porte un rythme : son signe « ! » se tait (la pile et la lueur au sol disent déjà qu'il y a à faire).
    etiquette: (poste) => Boolean(boucle?.gainParMinute(idBatiment, poste.id)),
    travail: () => ouTravaille,
    // autour : les postes à portée, du plus proche au plus loin (même en marchant) ; immobile : le personnage s'est
    // arrêté (on ne travaille qu'arrêté). Matières, travail, ramassage, puis ce qui se voit.
    rafraichir(autour, immobile) {
      if (!boucle) return;
      const maintenant = scene.time.now;
      if (maintenant - derniereAlimentation >= reglages().boucle.alimenterMs) {
        derniereAlimentation = maintenant;
        bandeau = zonesDeLHabillage().find((z) => z.nom === 'bandeau') ?? null;
        boucle.alimenter(idBatiment);
      }
      travailler(immobile ? autour : [], maintenant);
      ramasser(autour);
      const boosts = boucle.boosts(idBatiment);
      for (const vue of vues.values()) {
        ecrireLeRythme(vue, vue.poste === ouTravaille, boosts);
        dessinerLaPile(vue, boucle.pile(idBatiment, vue.poste.id));
      }
    },
  };
}
