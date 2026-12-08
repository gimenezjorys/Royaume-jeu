// Qui frappe qui (V3-R5, « le combat plein » ; scène : ../combat.js). Tout est animé par code sur l'image de chacun
// (décision 19 : pas d'image d'attaque) :
// - au corps à corps, l'attaquant s'élance jusque devant sa cible sur une courbe, puis revient ;
// - un tireur ou un lanceur de sort (trait.sortes) envoie un trait dessiné en code : une flèche ou un orbe ;
// - à l'impact : la cible blanchit, recule, des étincelles et un peu de poussière, et le chiffre des dégâts au style du kit ;
// - un vaincu bascule en arrière et s'efface ; un ultime assombrit le champ, le héros grossit, son nom s'écrit en entier.
// « Effets réduits » : ni trait ni particule (le coup et son chiffre restent). Les traits et les chiffres sont pris dans
// une réserve et y reviennent : rien n'est créé à chaque coup, et tout part avec la scène.
// dessin (une unité de la scène) : { image, x, y, cote, elan: { dx, dy, saut }, corps: { penche }, recul: { dx }, taille: { echelle },
// chute: { part }, attendus (les coups partis vers lui, pas encore arrivés), devant (il passe devant tous pendant son ultime) }.

import { poserDesParticules } from '../particules.js';
import { effetsReduits } from '../ambiance.js';
import { densite } from '../jeu.js';

// Les couches au-dessus des combattants (dont la profondeur est leur hauteur à l'écran, sous 410).
export const COUCHES = { ombre: 1, corps: 10, barre: 420, pile: 425, nom: 430, trait: 440, particule: 450, voile: 600, devant: 650, cercle: 1100, chiffre: 1200, titre: 1300 };
const CLES = { fleche: 'combat-trait-fleche', orbe: 'combat-trait-orbe' };

function couleur(texteCouleur) {
  return Phaser.Display.Color.HexStringToColor(texteCouleur).color;
}

// Les deux petites textures des traits, dessinées une fois pour tout le jeu (pointe vers la droite).
function texturesDesTraits(scene, trait) {
  const d = densite();
  if (!scene.textures.exists(CLES.fleche)) {
    const f = trait.fleche;
    const h = f.epaisseurPx * 4;
    const toile = scene.textures.createCanvas(CLES.fleche, Math.ceil(f.longueurPx * d), Math.ceil(h * d));
    const c = toile.context;
    c.scale(d, d);
    c.lineJoin = 'round';
    const dessiner = (remplir) => {
      c.beginPath(); c.rect(h * 0.5, h / 2 - f.epaisseurPx / 2, f.longueurPx - h * 1.3, f.epaisseurPx); remplir(f.bois);
      c.beginPath(); c.moveTo(f.longueurPx - 1, h / 2); c.lineTo(f.longueurPx - h * 0.95, 1); c.lineTo(f.longueurPx - h * 0.95, h - 1); c.closePath(); remplir(f.pointe);
      c.beginPath(); c.moveTo(1, 1); c.lineTo(h * 0.9, h / 2); c.lineTo(1, h - 1); c.lineTo(h * 0.35, h / 2); c.closePath(); remplir(f.plume);
    };
    c.strokeStyle = f.contour; c.lineWidth = 2;
    dessiner(() => c.stroke());
    dessiner((teinte) => { c.fillStyle = teinte; c.fill(); });
    toile.refresh();
  }
  if (!scene.textures.exists(CLES.orbe)) {
    const o = trait.orbe;
    const cote = o.rayonPx * 2 + 4;
    const toile = scene.textures.createCanvas(CLES.orbe, Math.ceil(cote * d), Math.ceil(cote * d));
    const c = toile.context;
    c.scale(d, d);
    const degrade = c.createRadialGradient(cote / 2 - 2, cote / 2 - 2, 1, cote / 2, cote / 2, o.rayonPx);
    degrade.addColorStop(0, o.coeur);
    degrade.addColorStop(0.55, o.couleur);
    degrade.addColorStop(1, o.contour);
    c.fillStyle = degrade;
    c.beginPath(); c.arc(cote / 2, cote / 2, o.rayonPx, 0, Math.PI * 2); c.fill();
    toile.refresh();
  }
}

// Monte les effets de la scène. reglages : la fonction qui rend la clé combat ; vitesse : celle du combat (×1, ×2).
export function monterLesCoups(scene, reglages, vitesse) {
  const reduit = effetsReduits();
  const etincelles = poserDesParticules(scene, 'impactDeCombat', 0, 0, { profondeur: COUCHES.particule });
  const poussieres = poserDesParticules(scene, 'poussiereDeCombat', 0, 0, { profondeur: COUCHES.particule });
  const traits = [];
  const chiffres = [];
  let coupsDeLImage = 0;
  let motCourant = null; // le mot d'une capacité ennemie à l'écran (un seul à la fois)
  if (!reduit) texturesDesTraits(scene, reglages().trait);

  const duree = (ms) => ms / Math.max(1, vitesse());
  const sensDe = (dessin) => (dessin.cote === 'equipe' ? 1 : -1);

  // Un chiffre qui monte et s'efface, pris dans la réserve (le plus ancien est repris si elle est vide).
  function chiffre(x, y, valeur, teinte, taille = reglages().coup.tailleDuChiffrePx) {
    const { coup, texte } = reglages();
    let objet = chiffres.find((c) => !c.visible);
    if (!objet && chiffres.length < coup.reserveDeChiffres) {
      objet = scene.add.text(0, 0, '', { fontFamily: texte.police, fontStyle: 'bold', stroke: texte.contour, strokeThickness: coup.chiffreContourPx })
        .setOrigin(0.5).setResolution(densite()).setDepth(COUCHES.chiffre);
      chiffres.push(objet);
    }
    objet ??= chiffres[0];
    chiffres.push(chiffres.splice(chiffres.indexOf(objet), 1)[0]);
    scene.tweens.killTweensOf(objet);
    objet.setFontSize(`${taille}px`).setColor(teinte).setText(valeur).setPosition(x, y).setAlpha(1).setScale(1.35).setVisible(true);
    scene.tweens.add({ targets: objet, scale: 1, duration: coup.dureeMs, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: objet, y: y - coup.monteePx, alpha: 0, duration: coup.dureeDuChiffreMs, ease: 'Cubic.easeIn', onComplete: () => objet.setVisible(false) });
  }

  // Le corps se penche (1 : vers l'adversaire, -1 : en arrière), puis se redresse.
  function pencher(dessin, vers) {
    const ms = duree(reglages().coup.dureeMs);
    scene.tweens.killTweensOf(dessin.corps);
    scene.tweens.chain({ targets: dessin.corps, tweens: [{ penche: vers, duration: ms, ease: 'Sine.easeOut' }, { penche: 0, duration: ms, ease: 'Sine.easeInOut' }] });
  }

  // L'impact sur la cible : éclat blanc, recul, étincelles, poussière, chiffre. sens : d'où vient le coup (1 : de la gauche).
  function impact(touchee, degats, cote, sens, critique) {
    touchee.attendus = Math.max(0, touchee.attendus - 1);
    if (!touchee.image.active) return;
    const { coup, taillePx } = reglages();
    pencher(touchee, -1);
    scene.tweens.killTweensOf(touchee.recul);
    scene.tweens.chain({ targets: touchee.recul, tweens: [{ dx: sens * coup.reculPx, duration: duree(coup.reculMs) / 2, ease: 'Quad.easeOut' }, { dx: 0, duration: duree(coup.reculMs), ease: 'Quad.easeInOut' }] });
    touchee.image.setTintFill(0xffffff);
    scene.time.delayedCall(coup.eclatMs, () => { if (touchee.image.active) { touchee.image.clearTint(); touchee.teinte = null; } });
    etincelles?.emitParticleAt(touchee.x - sens * taillePx * 0.18, touchee.y - taillePx * 0.08, coup.etincelles);
    poussieres?.emitParticleAt(touchee.x, touchee.y + taillePx * 0.42, coup.poussieres);
    const decalage = (Math.random() - 0.5) * taillePx * coup.chiffreEtalement;
    // Un coup critique (V3-JA2) : le même chiffre, plus gros.
    const taille = coup.tailleDuChiffrePx * (critique ? coup.critiqueGrossit : 1);
    chiffre(touchee.x + decalage, touchee.y - taillePx * coup.chiffreHauteur, `-${degats}`, cote === 'equipe' ? coup.couleurRecu : coup.couleurDonne, taille);
  }

  // L'élan du corps à corps : jusque devant la cible, sur une courbe, puis le retour.
  function selancer(attaquant, touchee) {
    const { coup, taillePx } = reglages();
    const sens = sensDe(attaquant);
    const vers = { dx: touchee.x - sens * taillePx * coup.distancePart - attaquant.x, dy: touchee.y - attaquant.y };
    // Déjà au contact (ou la cible est derrière lui) : un petit pas vers elle suffit.
    if (vers.dx * sens < coup.elanDuTireurPx) vers.dx = sens * coup.elanDuTireurPx;
    scene.tweens.killTweensOf(attaquant.elan);
    scene.tweens.chain({
      targets: attaquant.elan,
      tweens: [
        { dx: vers.dx, dy: vers.dy, duration: duree(coup.elanMs), ease: 'Quad.easeOut', onUpdate: (tween) => { attaquant.elan.saut = Math.sin(tween.progress * Math.PI); } },
        { dx: 0, dy: 0, duration: duree(coup.retourMs), ease: 'Quad.easeInOut', onUpdate: (tween) => { attaquant.elan.saut = Math.sin(tween.progress * Math.PI) / 2; } },
      ],
    });
  }

  // Le trait d'un tireur : il part de sa main, suit une courbe et touche la cible. Renvoie faux s'il n'a pas pu partir.
  function tirer(attaquant, touchee, sorte, auBout) {
    const { trait, taillePx, coup } = reglages();
    const sens = sensDe(attaquant);
    scene.tweens.killTweensOf(attaquant.elan);
    scene.tweens.add({ targets: attaquant.elan, dx: sens * coup.elanDuTireurPx, duration: duree(coup.dureeMs), yoyo: true, ease: 'Quad.easeOut' });
    if (reduit) return false;
    let objet = traits.find((t) => !t.visible);
    if (!objet && traits.length < trait.reserve) {
      objet = scene.add.image(0, 0, CLES.fleche).setDepth(COUCHES.trait).setVisible(false);
      traits.push(objet);
    }
    if (!objet) return false;
    const fiche = trait[sorte] || trait.fleche;
    const depart = { x: attaquant.x + sens * taillePx * 0.3, y: attaquant.y - taillePx * trait.departHauteur };
    const arrivee = { x: touchee.x - sens * taillePx * 0.2, y: touchee.y - taillePx * 0.05 };
    objet.setTexture(CLES[sorte] || CLES.fleche).setVisible(true).setPosition(depart.x, depart.y);
    if (sorte === 'orbe') objet.setDisplaySize(fiche.rayonPx * 2 + 4, fiche.rayonPx * 2 + 4);
    else objet.setDisplaySize(fiche.longueurPx, fiche.epaisseurPx * 4);
    const vol = { part: 0 };
    scene.tweens.add({
      targets: vol, part: 1, duration: duree(trait.dureeMs), ease: 'Linear',
      onUpdate: () => {
        const x = depart.x + (arrivee.x - depart.x) * vol.part;
        const y = depart.y + (arrivee.y - depart.y) * vol.part - Math.sin(vol.part * Math.PI) * trait.arcPx;
        objet.setRotation(Math.atan2(y - objet.y, x - objet.x) || 0).setPosition(x, y);
      },
      onComplete: () => { objet.setVisible(false); auBout(); },
    });
    return true;
  }

  return {
    chiffre,
    // À appeler une fois par image : remet le compte des coups de l'image à zéro.
    nouvelleImage() { coupsDeLImage = 0; },

    // Un coup. sorte : null (corps à corps), 'fleche' ou 'orbe'.
    frapper(attaquant, touchee, { degats, cote, critique }, sorte) {
      const { coup, trait } = reglages();
      if (!touchee) return;
      coupsDeLImage += 1;
      // Trop de coups dans la même image (Passer joue tout le combat d'un trait) : pas d'animation.
      if (coupsDeLImage > coup.maxParImage) return;
      touchee.attendus += 1;
      const sens = attaquant ? sensDe(attaquant) : -sensDe(touchee);
      const toucher = () => impact(touchee, degats, cote, sens, critique);
      if (!attaquant) { toucher(); return; }
      pencher(attaquant, 1);
      if (sorte) {
        if (!tirer(attaquant, touchee, sorte, toucher)) scene.time.delayedCall(duree(trait.dureeMs), toucher);
        return;
      }
      selancer(attaquant, touchee);
      scene.time.delayedCall(duree(coup.elanMs), toucher);
    },

    // Un coup esquivé (V3-JA2) : l'attaquant se penche, la cible s'écarte d'un pas et revient, le mot s'écrit au-dessus d'elle.
    esquiver(attaquant, cible, mot) {
      const { coup, taillePx } = reglages();
      if (!cible?.image.active) return;
      coupsDeLImage += 1;
      if (coupsDeLImage > coup.maxParImage) return;
      if (attaquant) pencher(attaquant, 1);
      const sens = attaquant ? sensDe(attaquant) : -sensDe(cible);
      scene.tweens.killTweensOf(cible.recul);
      scene.tweens.chain({ targets: cible.recul, tweens: [{ dx: sens * coup.reculPx * 2, duration: duree(coup.reculMs), ease: 'Quad.easeOut' }, { dx: 0, duration: duree(coup.reculMs) * 2, ease: 'Quad.easeInOut' }] });
      chiffre(cible.x, cible.y - taillePx * coup.chiffreHauteur, mot, coup.couleurEsquive, coup.tailleDuChiffrePx * coup.esquiveTaille);
    },

    // Un vaincu bascule en arrière, descend un peu et s'efface.
    tomber(dessin) {
      const { chute } = reglages();
      scene.tweens.killTweensOf([dessin.elan, dessin.chute]);
      dessin.chute.part = 0;
      scene.tweens.add({ targets: dessin.chute, part: 1, duration: duree(chute.dureeMs), ease: 'Quad.easeIn' });
      poussieres?.emitParticleAt(dessin.x, dessin.y + reglages().taillePx * 0.42, reglages().coup.poussieres * 2);
    },

    // Un ultime : le champ s'assombrit un court instant, le héros passe devant et grossit, son nom s'écrit en entier.
    ultime(dessin, nom, vue) {
      const { ultime, taillePx, texte } = reglages();
      const camera = scene.cameras.main;
      camera.flash(ultime.flashMs, ...ultime.eclair);
      camera.shake(ultime.secousseMs, ultime.secousseForce);
      const voile = scene.add.rectangle(vue.x, vue.y, vue.largeur * 3, vue.hauteur * 3, couleur(ultime.voile), 0).setDepth(COUCHES.voile);
      scene.tweens.add({ targets: voile, fillAlpha: ultime.voileOpacite, duration: ultime.voileMs / 4, yoyo: true, hold: ultime.voileMs / 2, onComplete: () => voile.destroy() });
      if (dessin) {
        dessin.devant = true;
        scene.tweens.killTweensOf(dessin.taille);
        dessin.taille.echelle = 1;
        scene.tweens.add({ targets: dessin.taille, echelle: ultime.grossit, duration: ultime.grossitMs, yoyo: true, hold: ultime.voileMs - ultime.grossitMs * 2, ease: 'Back.easeOut', onComplete: () => { dessin.devant = false; dessin.taille.echelle = 1; } });
        const cercle = scene.add.circle(dessin.x, dessin.y, taillePx / 2, couleur(ultime.couleur), ultime.opacite).setStrokeStyle(ultime.contourPx, couleur(ultime.couleur)).setDepth(COUCHES.cercle);
        scene.tweens.add({ targets: cercle, scale: ultime.grossissement, alpha: 0, duration: ultime.dureeMs, onComplete: () => cercle.destroy() });
      }
      titrer(nom, vue, vue.haut, ultime.tailleDuNomPx, ultime.couleurDuNom, ultime.dureeMs);
    },

    // Le mot d'une capacité ennemie (V3-JA3) : par le canal du nom d'un ultime, plus petit, sous lui, sans éclair ni secousse.
    mot(nom, vue, teinte) {
      const { ultime, motEnnemi } = reglages();
      if (motCourant?.active) motCourant.destroy();
      motCourant = titrer(nom, vue, vue.haut + ultime.tailleDuNomPx * motEnnemi.decalage / vue.zoom, motEnnemi.taillePx, teinte, motEnnemi.dureeMs);
    },
  };

  // Un titre en haut du champ : il tient en entier dans l'écran (il rétrécit s'il est trop long, il n'est jamais coupé),
  // arrive en grossissant (sauf « Effets réduits »), reste, puis monte et s'efface.
  function titrer(nom, vue, y, taillePx, teinte, dureeMs) {
    const { ultime, texte } = reglages();
    const titre = scene.add.text(vue.x, y, nom, {
      fontFamily: texte.police, fontSize: `${taillePx}px`, fontStyle: 'bold', color: teinte, stroke: ultime.contourDuNom, strokeThickness: ultime.contourDuNomPx,
    }).setOrigin(0.5).setResolution(densite()).setDepth(COUCHES.titre);
    const plein = Math.min(1, (vue.largeur * ultime.largeurMaxPart) / titre.width) / vue.zoom;
    titre.setScale(reduit ? plein : plein * ultime.nomDepart);
    if (!reduit) scene.tweens.add({ targets: titre, scale: plein, duration: ultime.nomApparitionMs, ease: 'Back.easeOut' });
    const reste = dureeMs * ultime.nomResteAvant;
    scene.tweens.add({ targets: titre, alpha: 0, y: y - (reduit ? 0 : ultime.nomMonteePx), delay: reste, duration: dureeMs - reste, onComplete: () => titre.destroy() });
    return titre;
  }
}
