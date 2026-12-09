// Le joystick des intérieurs (phase 8, mission Romain 2) : un pouce posé dans la zone de gauche de l'écran fait apparaître
// un rond et son pouce, en HTML par-dessus la pièce ; glisser donne la direction de la marche, lâcher l'arrête. Un doigt
// qui ne bouge pas reste un tap (le moule le traite comme avant). Sur ordinateur, les flèches et ZQSD (ou WASD).
// V4-J4 : le joystick du genre. Le pouce se pose n'importe où sur la pièce (zonePart : 1 ; les boutons HTML sont
// au-dessus et gardent leurs touchers), le rond apparaît là ; la vitesse monte en douceur depuis le bord du centre mort
// (pas de saut) et, si le pouce va plus loin que le rond, le rond le suit : on change de direction sans lever le doigt.
// Réglages : data/socle/rendu, clé interieur.joystick (zonePart : la part de l'écran où il s'ouvre, depuis la gauche,
// rayonPx, poucePx, seuilPx : au-delà, ce n'est plus un tap, mortPart : le centre où il ne fait rien, suivre : le rond
// suit le pouce).

const TOUCHES = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyA: [-1, 0], KeyQ: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyZ: [0, -1], KeyS: [0, 1],
};

import { preference } from '../noyau/preferences.js';

function poser(element, x, y) {
  element.style.left = `calc(${x.toFixed(1)} * var(--u))`;
  element.style.top = `calc(${y.toFixed(1)} * var(--u))`;
}

// scene : la scène Phaser de l'intérieur ; versLaMaquette(pointeur) : le point touché en px de la maquette ;
// largeurDeLEcran() : la largeur de la maquette du moment. Renvoie { direction(), fermer() }. Un doigt qui a glissé n'est jamais un tap
// (le moule compare déjà la distance parcourue au seuil du tap).
export function creerJoystick(scene, reglages, versLaMaquette, largeurDeLEcran) {
  const base = document.createElement('div');
  base.className = 'interieur-joystick';
  const pouce = document.createElement('span');
  pouce.className = 'interieur-joystick-pouce';
  base.append(pouce);
  base.hidden = true;
  document.getElementById('interface').append(base);
  base.style.setProperty('--rayon', reglages.rayonPx);
  base.style.setProperty('--pouce', reglages.poucePx);

  let doigt = null; // { id, depart: { x, y }, actif }
  let vecteur = null;
  const enfoncees = new Set();

  const surAppui = (pointeur) => {
    const point = versLaMaquette(pointeur);
    // Mode gaucher (Paramètres) : la zone du joystick est la part droite de l'écran.
    const horsZone = preference('gaucher', false) ? point.x < largeurDeLEcran() * (1 - reglages.zonePart) : point.x > largeurDeLEcran() * reglages.zonePart;
    if (doigt || horsZone) return;
    doigt = { id: pointeur.id, depart: point, actif: false };
    poser(base, point.x, point.y);
    poser(pouce, 0, 0);
  };
  const surMouvement = (pointeur) => {
    if (!doigt || pointeur.id !== doigt.id || !pointeur.isDown) return;
    const point = versLaMaquette(pointeur);
    const dx = point.x - doigt.depart.x;
    const dy = point.y - doigt.depart.y;
    const distance = Math.hypot(dx, dy);
    if (!doigt.actif && distance < reglages.seuilPx) return;
    doigt.actif = true;
    base.hidden = false;
    const ux = distance ? dx / distance : 0;
    const uy = distance ? dy / distance : 0;
    // Le pouce va plus loin que le rond : le rond le suit (il reste au bout du pouce).
    if (reglages.suivre && distance > reglages.rayonPx) {
      doigt.depart = { x: point.x - ux * reglages.rayonPx, y: point.y - uy * reglages.rayonPx };
      poser(base, doigt.depart.x, doigt.depart.y);
    }
    const borne = Math.min(distance, reglages.rayonPx);
    poser(pouce, ux * borne, uy * borne);
    // Hors du centre mort, la vitesse part de 0 et monte jusqu'au bord du rond : aucun à-coup.
    const part = (borne / reglages.rayonPx - reglages.mortPart) / (1 - reglages.mortPart);
    vecteur = part <= 0 ? null : { x: ux * part, y: uy * part };
  };
  const surLacher = (pointeur) => {
    if (!doigt || pointeur.id !== doigt.id) return;
    doigt = null;
    vecteur = null;
    base.hidden = true;
  };
  const surTouche = (evenement) => {
    if (!TOUCHES[evenement.code]) return;
    if (evenement.type === 'keydown') enfoncees.add(evenement.code); else enfoncees.delete(evenement.code);
  };
  const toutLacher = () => { enfoncees.clear(); doigt = null; vecteur = null; base.hidden = true; };

  scene.input.on('pointerdown', surAppui);
  scene.input.on('pointermove', surMouvement);
  scene.input.on('pointerup', surLacher);
  scene.input.on('pointerupoutside', surLacher);
  window.addEventListener('keydown', surTouche);
  window.addEventListener('keyup', surTouche);
  window.addEventListener('blur', toutLacher);

  return {
    // La direction voulue ({ x, y }, longueur 1 au plus), ou null à l'arrêt. Le clavier passe après le doigt.
    direction() {
      if (vecteur) return vecteur;
      let x = 0;
      let y = 0;
      for (const code of enfoncees) { x += TOUCHES[code][0]; y += TOUCHES[code][1]; }
      const longueur = Math.hypot(x, y);
      return longueur ? { x: x / longueur, y: y / longueur } : null;
    },
    fermer() {
      window.removeEventListener('keydown', surTouche);
      window.removeEventListener('keyup', surTouche);
      window.removeEventListener('blur', toutLacher);
      base.remove();
    },
  };
}
