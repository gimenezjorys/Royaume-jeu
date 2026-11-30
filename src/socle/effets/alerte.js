// Pendant une attaque de nuit : des bords rouges qui battent sur tout l'écran (et la musique de combat, voir effets.js).
// Ils sont sous l'interface (phase 8, mission Jorys 9) : la barre du haut, les boutons et les fenêtres gardent leurs
// couleurs et leur contraste pendant l'attaque ; seule la ville rougit.
// Réglages : data/socle/effets/equilibrage.json, clé alerte.

import { ecouter, lireDonnees } from '../noyau/noyau.js';

const ZONE = 'socle/effets';
let cadre = null;

function poserLeCadre() {
  if (cadre?.isConnected) return;
  const { pulsationMs, epaisseur, couleur } = lireDonnees(ZONE).alerte;
  cadre = document.createElement('div');
  cadre.className = 'alerte-bords';
  Object.assign(cadre.style, {
    position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '0',
    boxShadow: `inset 0 0 calc(${epaisseur} * var(--u)) calc(${epaisseur / 2} * var(--u)) ${couleur}`,
  });
  document.getElementById('interface')?.prepend(cadre);
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    cadre.animate([{ opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }], { duration: pulsationMs, iterations: Infinity });
  }
}

function retirerLeCadre() {
  cadre?.remove();
  cadre = null;
}

export function brancherLAlerte() {
  ecouter('attaque_lancee', poserLeCadre);
  ecouter('attaque_terminee', retirerLeCadre);
}
