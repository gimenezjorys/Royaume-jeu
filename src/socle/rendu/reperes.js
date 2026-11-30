// Les repères dessinés dans une pièce (phase 7, mission Romain 4 : des intérieurs clairs) : le nom de chaque poste, le
// signe qui bat au-dessus d'un poste où il y a quelque chose à faire, la case où attendent les visiteurs, la marque de
// la case où va le personnage et le petit « non » d'un tap hors d'une case utile. Des formes simples en code, aucune image.
// Réglages : data/socle/rendu/equilibrage.json, clé interieur.reperes.

import { densite } from './jeu.js';
import { PALETTE } from './palette.js';

// Au-dessus de tout ce qui se range par sa hauteur dans la pièce (postes, personnage, visiteurs).
const PREMIER_PLAN = 100000;
const STYLE_DU_NOM = { fontFamily: 'sans-serif', fontStyle: 'bold', color: '#F2F6EE', stroke: '#2B1A33', strokeThickness: 4 };

// Un nom posé dans la pièce (poste, case d'attente). Rangé par sa hauteur : qui marche devant passe dessus.
export function poserEtiquette(scene, x, y, nom, { taillePx }) {
  return scene.add.text(x, y, nom, { ...STYLE_DU_NOM, fontSize: `${taillePx}px` }).setOrigin(0.5).setResolution(densite()).setDepth(y);
}

// Le signe « à faire » au-dessus d'un poste : un rond d'or marqué d'un point d'exclamation, qui bat. Caché au départ.
export function poserSigne(scene, x, y, { rayonPx, battementMs }) {
  const signe = scene.add.graphics().setPosition(x, y).setDepth(PREMIER_PLAN).setVisible(false);
  signe.fillStyle(PALETTE.or).fillCircle(0, 0, rayonPx).lineStyle(2, PALETTE.encre).strokeCircle(0, 0, rayonPx);
  signe.fillStyle(PALETTE.encre).fillRoundedRect(-rayonPx * 0.15, -rayonPx * 0.65, rayonPx * 0.3, rayonPx * 0.8, rayonPx * 0.12);
  signe.fillCircle(0, rayonPx * 0.48, rayonPx * 0.17);
  scene.tweens.add({ targets: signe, scale: 1.25, duration: battementMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return signe;
}

// La case où les visiteurs attendent (clients, villageois) : un tapis clair au sol, avec son nom s'il en a un.
// Renvoie ce nom (null sans nom), que la pièce cache quand un visiteur se tient dessus.
export function dessinerLAttente(scene, centre, casePx, nom, etiquettes) {
  const tapis = scene.add.graphics().setDepth(0);
  const bord = casePx * 0.08;
  const cote = casePx - 2 * bord;
  tapis.fillStyle(PALETTE.clair, 0.22).fillRoundedRect(centre.x - cote / 2, centre.y - cote / 2, cote, cote, bord * 2);
  tapis.lineStyle(2, PALETTE.clair, 0.55).strokeRoundedRect(centre.x - cote / 2, centre.y - cote / 2, cote, cote, bord * 2);
  return nom ? poserEtiquette(scene, centre.x, centre.y, nom, etiquettes).setDepth(centre.y - 1) : null;
}

// La marque de la case où va le personnage : un anneau d'or qui bat au sol. poser(point), effacer().
export function creerMarque(scene, { rayonPx, epaisseurPx, battementMs }) {
  const anneau = scene.add.graphics().setDepth(1).setVisible(false);
  anneau.lineStyle(epaisseurPx, PALETTE.or, 0.9).strokeEllipse(0, 0, rayonPx * 2, rayonPx * 1.4);
  scene.tweens.add({ targets: anneau, scale: 0.75, duration: battementMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return {
    poser: ({ x, y }) => anneau.setPosition(x, y).setVisible(true),
    effacer: () => anneau.setVisible(false),
  };
}

// Le petit « non » d'un tap hors d'une case utile : un rond barré rouge qui grossit et s'efface.
export function refuser(scene, x, y, { rayonPx, epaisseurPx, dureeMs }) {
  const signe = scene.add.graphics().setPosition(x, y).setDepth(PREMIER_PLAN);
  const cote = rayonPx * Math.SQRT1_2;
  signe.lineStyle(epaisseurPx, PALETTE.danger).strokeCircle(0, 0, rayonPx).lineBetween(-cote, -cote, cote, cote);
  scene.tweens.add({ targets: signe, alpha: 0, scale: 1.3, duration: dureeMs, ease: 'Quad.easeIn', onComplete: () => signe.destroy() });
}
