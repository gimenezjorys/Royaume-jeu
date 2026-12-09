// Les cases à prix d'une pièce (V1, mission Romain R2) : chaque poste qu'on n'a pas encore est une dalle au sol avec son
// prix. Tant que le personnage se tient dessus, son or part par tranches vers la dalle et la jauge monte ; il sort, ça
// s'arrête (ce qui est versé reste versé). Tout versé : le poste se pose avec un rebond et sert tout de suite.
// La dalle est un rectangle doré en pointillés dessiné en code, ou l'image dalle-a-prix du registre quand elle y est.
// V4-J4 (décision V4-3) : la dalle dit en gros ce que le poste rapportera (« +10/min », la boucle du domaine) ; la plus
// utile qu'on peut payer (le plus de gain par or qui reste à verser) bat doucement.
// Réglages : data/socle/rendu/equilibrage.json, clé interieur.dalles. Les achats : pieces.js (dallesOuvertes).

import { lireDonnees, texte } from '../noyau/noyau.js';
import { imageDe } from '../effets/effets.js';
import { PALETTE } from './palette.js';
import { selonLEcran } from './format.js';
import { boucleDe, dallesOuvertes, texteDeLaPiece } from './pieces.js';
import { quantite } from '../economie/economie.js';
import { densite } from './jeu.js';
import { OR, styleDuTexte } from './textes.js';
import { texteDuRythme } from './boucle.js';
import { effetsReduits } from './ambiance.js';
import { poserEtiquette } from './reperes.js';

const ZONE = 'socle/rendu';
export const CLE_DE_LA_DALLE = 'dalle-a-prix';

function reglages() {
  return selonLEcran(lireDonnees(ZONE).interieur);
}

// L'image peinte de la dalle (registre), ou null : la dalle se dessine alors en code.
export function imageDeLaDalle() {
  return imageDe(CLE_DE_LA_DALLE, null);
}

// Un bord en pointillés autour d'un carré de côté cote, centré en (0, 0).
function pointilles(trace, cote, pas) {
  const d = cote / 2;
  const cotes = [[-d, -d, d, -d], [d, -d, d, d], [d, d, -d, d], [-d, d, -d, -d]];
  for (const [x1, y1, x2, y2] of cotes) {
    const longueur = Math.hypot(x2 - x1, y2 - y1);
    for (let t = 0; t < longueur; t += pas * 2) {
      const a = t / longueur;
      const b = Math.min(t + pas, longueur) / longueur;
      trace.lineBetween(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b);
    }
  }
}

// Une dalle posée dans la scène : son dessin, sa jauge et, comme un poste, son nom, ici suivi du prix (nomsDesPostes.js).
// dalle : une entrée de dallesOuvertes.
function poserUneDalle(scene, idBatiment, dalle) {
  const { casePx, taillePostePx, dalles: r } = reglages();
  const { colonne, ligne } = dalle.poste;
  const centre = scene.centreDeCase(colonne, ligne);
  const cote = casePx * r.coteVisePart * (scene.echelleA?.(centre.y) ?? 1); // V4-J3 : à la taille du sol à cet endroit
  const fond = scene.add.container(centre.x, centre.y).setDepth(2);
  const peinte = imageDeLaDalle();
  if (peinte && scene.textures.exists(CLE_DE_LA_DALLE)) fond.add(scene.add.image(0, 0, CLE_DE_LA_DALLE).setDisplaySize(cote, cote));
  else {
    const trace = scene.add.graphics();
    trace.fillStyle(PALETTE.or, 0.16).fillRect(-cote / 2, -cote / 2, cote, cote);
    trace.lineStyle(r.epaisseurPx, PALETTE.or, 0.95);
    pointilles(trace, cote, r.pointillePx);
    fond.add(trace);
  }
  const jauge = scene.add.graphics();
  fond.add(jauge);
  const nomDuPoste = texteDeLaPiece(idBatiment, `poste.${dalle.poste.type}.nom`) ?? '';
  const bas = centre.y + (taillePostePx * (scene.echelleA?.(centre.y) ?? 1)) / 2;
  const nom = poserEtiquette(scene, centre.x, bas, nomDuPoste);
  const gain = boucleDe(idBatiment)?.gainParMinute(idBatiment, dalle.poste.id) ?? null;
  const vue = { dalle, fond, nom, nomDuPoste, jauge, cote, depuis: 0, enCours: false, gain, etiquette: poserLeGain(scene, centre, gain) };
  dessinerLaJauge(vue);
  return vue;
}

// Le gain de la dalle, en gros au milieu de la case (lisible à 667 x 375) ; null si le poste ne produit pas.
function poserLeGain(scene, centre, gain) {
  if (!gain) return null;
  const { gainPx } = reglages().dalles;
  const etiquette = scene.add.text(centre.x, centre.y, texteDuRythme(gain.parMinute), styleDuTexte('chiffre', gainPx, { couleur: OR }));
  return etiquette.setOrigin(0.5).setDepth(3).setScale(densite() / (scene.cameras.main.zoom || 1));
}

// La dalle la plus utile qu'on peut payer : le plus de gain par or qui reste à verser ; null s'il n'y en a pas.
function laPlusUtile(vues) {
  const or = quantite('or');
  let meilleure = null;
  for (const vue of vues) {
    const reste = vue.dalle.prix - vue.dalle.verse();
    if (!vue.gain || reste > or) continue;
    const valeur = vue.gain.parMinute / Math.max(1, reste);
    if (!meilleure || valeur > meilleure.valeur) meilleure = { vue, valeur };
  }
  return meilleure?.vue ?? null;
}

// Le gain de la dalle la plus utile bat doucement ; les autres se tiennent tranquilles.
function faireBattre(scene, vues) {
  const choisie = effetsReduits() ? null : laPlusUtile(vues);
  for (const vue of vues) {
    if (!vue.etiquette) continue;
    const echelle = densite() / (scene.cameras.main.zoom || 1);
    if (vue === choisie && !vue.battement) {
      const { battementMs } = reglages().dalles;
      vue.etiquette.setScale(echelle);
      vue.battement = scene.tweens.add({ targets: vue.etiquette, scale: echelle * 1.18, duration: battementMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else if (vue !== choisie && vue.battement) {
      vue.battement.remove();
      vue.battement = null;
      vue.etiquette.setScale(echelle);
    }
  }
}

function dessinerLaJauge(vue) {
  const { jaugeHauteurPx } = reglages().dalles;
  const verse = vue.dalle.verse();
  const part = Math.min(1, verse / vue.dalle.prix);
  const largeur = vue.cote * 0.8;
  const y = vue.cote / 2 - jaugeHauteurPx * 2;
  vue.nom.changer(vue.nomDuPoste, texte(ZONE, 'interieur.dalle.prix', { reste: Math.max(0, vue.dalle.prix - verse) }));
  vue.jauge.clear().fillStyle(PALETTE.encre, 0.7).fillRect(-largeur / 2, y, largeur, jaugeHauteurPx);
  vue.jauge.fillStyle(PALETTE.or, 1).fillRect(-largeur / 2, y, largeur * part, jaugeHauteurPx);
}

// Les dalles de la pièce. surAchat(poste) : appelé quand un poste vient d'être acheté (la scène le pose).
// mettreAJour(caseDuPersonnage, deltaMs) : verse une tranche tant que le personnage est sur une dalle.
export function creerDalles(scene, idBatiment, surAchat) {
  let vues = dallesOuvertes(idBatiment).map((dalle) => poserUneDalle(scene, idBatiment, dalle));

  function verserUneTranche(vue) {
    const { tranchePart } = reglages().dalles;
    const reste = vue.dalle.prix - vue.dalle.verse();
    const tranche = Math.min(reste, Math.max(1, Math.ceil(vue.dalle.prix * tranchePart)));
    vue.enCours = true;
    Promise.resolve(vue.dalle.verser(tranche)).then(() => {
      vue.enCours = false;
      if (!vues.includes(vue)) return;
      dessinerLaJauge(vue);
      if (vue.dalle.achete()) finir(vue);
    });
  }

  function finir(vue) {
    vues = vues.filter((v) => v !== vue);
    vue.fond.destroy();
    vue.battement?.remove();
    vue.etiquette?.destroy();
    vue.nom.retirer();
    surAchat(vue.dalle.poste);
  }

  return {
    // Les cases des dalles (libres : on marche dessus).
    cases: () => vues.map((vue) => vue.dalle.poste),
    mettreAJour(sous, deltaMs) {
      const { trancheMs } = reglages().dalles;
      for (const vue of vues) {
        const dessus = sous && sous.colonne === vue.dalle.poste.colonne && sous.ligne === vue.dalle.poste.ligne;
        vue.fond.setScale(dessus ? 1.06 : 1);
        if (!dessus) { vue.depuis = 0; continue; }
        vue.depuis += deltaMs;
        if (vue.depuis < trancheMs || vue.enCours) continue;
        vue.depuis = 0;
        verserUneTranche(vue);
      }
    },
    // L'état a pu changer ailleurs (partie commune) : jauges redessinées, dalle achetée par un autre posée.
    rafraichir() {
      for (const vue of [...vues]) {
        if (vue.dalle.achete()) { finir(vue); continue; }
        dessinerLaJauge(vue);
        vue.gain = boucleDe(idBatiment)?.gainParMinute(idBatiment, vue.dalle.poste.id) ?? null;
        if (vue.gain) vue.etiquette?.setText(texteDuRythme(vue.gain.parMinute));
      }
      faireBattre(scene, vues);
    },
  };
}
