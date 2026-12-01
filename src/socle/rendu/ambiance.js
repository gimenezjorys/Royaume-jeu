// L'ambiance d'une pièce en perspective (V2, mission G2) : le premier plan (devant tout, il glisse un peu plus vite que
// le fond et s'efface là où le joueur est ou touche), le jour (un rai chaud qui tombe de la fenêtre, des grains de
// poussière qui y flottent) et la nuit (un voile bleu, des lanternes qui s'allument et vacillent), en fondu de
// ville.nuit.fonduMs. « Effets réduits » ou « Économie de batterie » (Paramètres) : ni poussière, ni vacillement.
// Réglages : data/socle/rendu, clé interieur.perspective (devant, jour, nuit) et la fiche de la famille (rai, lueurs,
// devant).

import { estNuit, lireDonnees } from '../noyau/noyau.js';
import { preference } from '../noyau/preferences.js';
import { reglagesDeLaPerspective } from './perspective.js';

const ZONE = 'socle/rendu';
const DESSUS = Number.MAX_SAFE_INTEGER - 10;

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

// Vrai quand le joueur a demandé moins d'effets (ou d'économiser la batterie).
export function effetsReduits() {
  return Boolean(preference('effetsReduits', false) || preference('economie', false));
}

function pointDeLImage(rect, [px, py]) {
  return { x: rect.x + px * rect.largeur, y: rect.y + py * rect.hauteur };
}

// Le premier plan : l'image du registre si elle est chargée (cle), sinon une poutre en haut et deux poteaux sur les
// côtés, dessinés. Il est plus grand que la pièce (agrandissement) et décalé pour coller au fond quand la caméra est au
// milieu : la parallaxe ne montre jamais son bord.
function poserLePremierPlan(scene, rect, cle) {
  const { devant, parallaxe } = reglagesDeLaPerspective();
  const camera = scene.cameras.main;
  const milieu = { x: rect.x + rect.largeur / 2 - camera.width / camera.zoom / 2, y: rect.y + rect.hauteur / 2 - camera.height / camera.zoom / 2 };
  const decalage = { x: (parallaxe - 1) * milieu.x, y: (parallaxe - 1) * milieu.y };
  const largeur = rect.largeur * devant.agrandissement;
  const hauteur = rect.hauteur * devant.agrandissement;
  const gauche = rect.x + decalage.x - (largeur - rect.largeur) / 2;
  const haut = rect.y + decalage.y - (hauteur - rect.hauteur) / 2;
  let objet;
  if (cle && scene.textures.exists(cle)) {
    objet = scene.add.image(gauche, haut, cle).setOrigin(0, 0).setDisplaySize(largeur, hauteur);
  } else {
    objet = scene.add.graphics();
    const poteau = rect.largeur * devant.poteauLargeurPart;
    const rebord = rect.y + decalage.y + rect.hauteur * devant.rebordPart;
    objet.fillStyle(couleur(devant.couleur), devant.opacite);
    for (const part of devant.poteauxParts) objet.fillRect(rect.x + decalage.x + part * rect.largeur - poteau / 2, haut, poteau, hauteur);
    objet.fillRect(gauche, rebord, largeur, haut + hauteur - rebord);
    objet.fillStyle(couleur(devant.lumiere), 0.35).fillRect(gauche, rebord, largeur, 2);
  }
  return objet.setScrollFactor(parallaxe).setDepth(DESSUS);
}

// Le rai de lumière du jour (4 points de la fiche) : un quadrilatère additif, plus chaud en haut.
function poserLeRai(scene, rect, fiche) {
  const { jour } = reglagesDeLaPerspective();
  const [a, b, c, d] = fiche.rai.map((p) => pointDeLImage(rect, p));
  const rai = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(DESSUS - 3);
  rai.fillStyle(couleur(jour.raiCouleur), jour.raiOpacite);
  rai.fillPoints([a, b, c, d], true);
  const milieuHaut = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const milieuBas = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
  rai.fillStyle(couleur(jour.raiCouleur), jour.raiOpacite * 0.6);
  rai.fillPoints([a, b, { x: milieuBas.x + (c.x - milieuBas.x) * 0.5, y: milieuBas.y }, { x: milieuBas.x + (d.x - milieuBas.x) * 0.5, y: milieuBas.y }], true);
  return { rai, haut: milieuHaut, bas: milieuBas, largeur: Math.hypot(c.x - d.x, c.y - d.y) };
}

// Les grains de poussière : ils montent doucement dans le rai et y reviennent quand ils en sortent.
function creerLaPoussiere(scene, lumiere) {
  const { poussiere } = reglagesDeLaPerspective().jour;
  const grains = [];
  const placer = (grain, auHasard) => {
    const t = auHasard ? Math.random() : 1;
    const centre = { x: lumiere.haut.x + (lumiere.bas.x - lumiere.haut.x) * t, y: lumiere.haut.y + (lumiere.bas.y - lumiere.haut.y) * t };
    grain.setPosition(centre.x + (Math.random() - 0.5) * lumiere.largeur * t, centre.y);
    grain.vie = t;
  };
  for (let i = 0; i < poussiere.nombre; i++) {
    const grain = scene.add.circle(0, 0, poussiere.taillePx * (0.6 + Math.random() * 0.8), couleur(poussiere.couleur), poussiere.opacite).setBlendMode(Phaser.BlendModes.ADD).setDepth(DESSUS - 2);
    grain.derive = Math.random() * Math.PI * 2;
    placer(grain, true);
    grains.push(grain);
  }
  return {
    grains,
    avancer(secondes) {
      for (const grain of grains) {
        grain.derive += secondes;
        grain.y -= poussiere.vitessePx * secondes;
        grain.x += Math.sin(grain.derive) * poussiere.vitessePx * 0.5 * secondes;
        grain.vie -= (poussiere.vitessePx * secondes) / Math.max(1, lumiere.bas.y - lumiere.haut.y);
        if (grain.vie <= 0) placer(grain, false);
      }
    },
  };
}

// Une lanterne : un cœur clair et une lueur additive en trois cercles.
function poserUneLueur(scene, point) {
  const { lueur } = reglagesDeLaPerspective().nuit;
  const halo = scene.add.container(point.x, point.y).setDepth(DESSUS - 1);
  for (const [part, opacite] of [[1, 0.25], [0.6, 0.45], [0.3, 0.8]]) {
    halo.add(scene.add.circle(0, 0, lueur.rayonPx * part, couleur(lueur.couleur), opacite).setBlendMode(Phaser.BlendModes.ADD));
  }
  halo.add(scene.add.circle(0, 0, lueur.rayonPx * 0.1, 0xfff4d6, 1));
  return halo;
}

// Pose l'ambiance d'une pièce. Renvoie { mettreAJour(secondes, joueur, toucher), effacerPour(x, y) }.
export function creerAmbiance(scene, { rect, fiche, cleDevant }) {
  const { devant, nuit } = reglagesDeLaPerspective();
  const fonduMs = lireDonnees(ZONE).ville.nuit.fonduMs;
  const premierPlan = poserLePremierPlan(scene, rect, cleDevant);
  const lumiere = fiche.rai ? poserLeRai(scene, rect, fiche) : null;
  const poussiere = lumiere && !effetsReduits() ? creerLaPoussiere(scene, lumiere) : null;
  const voile = scene.add.rectangle(rect.x, rect.y, rect.largeur, rect.hauteur, couleur(nuit.voile), 1).setOrigin(0, 0).setDepth(DESSUS - 4);
  const lueurs = (fiche.lueurs ?? []).map((p) => poserUneLueur(scene, pointDeLImage(rect, p)));
  let nuitPart = estNuit() ? 1 : 0;
  let toucheJusqua = 0;
  let temps = 0;

  function appliquer() {
    voile.setAlpha(nuit.opacite * nuitPart);
    lumiere?.rai.setAlpha(1 - nuitPart);
    for (const grain of poussiere?.grains ?? []) grain.setVisible(nuitPart < 0.5);
    for (const halo of lueurs) halo.setVisible(nuitPart > 0.01);
  }
  appliquer();

  return {
    // Le premier plan s'efface quand le personnage est tout devant (dernière ligne) ou juste après un toucher dessus.
    mettreAJour(secondes, { joueurDevant }) {
      temps += secondes * 1000;
      const viseNuit = estNuit() ? 1 : 0;
      if (nuitPart !== viseNuit) {
        const pas = (secondes * 1000) / fonduMs;
        nuitPart = viseNuit > nuitPart ? Math.min(viseNuit, nuitPart + pas) : Math.max(viseNuit, nuitPart - pas);
        appliquer();
      }
      poussiere?.avancer(secondes);
      if (nuitPart > 0 && !effetsReduits()) {
        const { vacillementMs, vacillementPart, opacite } = nuit.lueur;
        lueurs.forEach((halo, rang) => halo.setAlpha(nuitPart * opacite * (1 - vacillementPart * (0.5 + 0.5 * Math.sin(temps / vacillementMs + rang * 1.7) * Math.sin(temps / (vacillementMs * 2.3) + rang)))));
      } else {
        for (const halo of lueurs) halo.setAlpha(nuitPart * nuit.lueur.opacite);
      }
      const efface = joueurDevant || temps < toucheJusqua;
      const vise = efface ? devant.opaciteEffacee : 1;
      const ecart = vise - premierPlan.alpha;
      if (Math.abs(ecart) > 0.01) premierPlan.setAlpha(premierPlan.alpha + Math.sign(ecart) * Math.min(Math.abs(ecart), (secondes * 1000) / devant.effacementMs));
    },
    // Un toucher : le premier plan s'efface un moment (on voit ce qu'on touche).
    toucher() {
      toucheJusqua = temps + devant.toucherMs;
    },
  };
}
