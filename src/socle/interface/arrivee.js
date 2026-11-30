// La scène d'arrivée (phase 7, mission Jorys 1 ; document §3.9) : un écran noir, quelques phrases du grand-père qui
// apparaissent l'une après l'autre, puis un fondu vers la ville. Le bouton « Passer » va tout de suite au bout.
// Phase 8 (mission Jorys 1, T10) : une phrase reste jusqu'au toucher. Elle se lit au moins lectureMinMs : avant, et
// pendant son apparition, un toucher est ignoré ; ensuite, l'indication « Touche pour continuer » apparaît. La scène
// attend (rien ne commence, le temps de lecture ne compte pas) tant que le téléphone est tenu droit (le message
// « Tourne ton téléphone », .tourner, est affiché) ou que la page est cachée.
// Réglages : data/socle/interface/equilibrage.json, clé arrivee. Les phrases viennent de socle/progression.
// Mise en page : interface.css (.arrivee).

import { lireDonnees } from '../noyau/noyau.js';
import { creer } from './elements.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';

function reglages() {
  return lireDonnees(ZONE).arrivee;
}

// Vrai quand le joueur ne peut pas lire : téléphone tenu droit (message de rotation affiché) ou page cachée.
function lectureImpossible() {
  const tourner = document.querySelector('.tourner');
  return document.hidden || Boolean(tourner && getComputedStyle(tourner).display !== 'none');
}

// L'indication « Touche pour continuer », sous la phrase. Sa place et sa taille : interface.css (.arrivee-indication).
function indicationDe(texte) {
  return creer('p.arrivee-indication', { texte, hidden: true });
}

// lignes : les phrases, dans l'ordre ; passer : le texte du bouton ; continuer : l'indication « Touche pour continuer » ;
// auBout : appelé quand la ville réapparaît. Renvoie la fonction qui termine la scène tout de suite.
export function jouerLArrivee({ lignes, passer, continuer = '', auBout }) {
  const { lectureMinMs, fonduMs, verificationMs } = reglages();
  const phrase = creer('p.arrivee-ligne');
  const bouton = creer('button.bouton.arrivee-passer', { type: 'button', texte: passer });
  const indication = indicationDe(continuer);
  const ecran = creer('div.arrivee', { style: `--fondu: ${fonduMs}ms` }, [phrase, indication, bouton]);
  let rang = -1;
  let lu = 0; // ms de lecture de la phrase en cours, pauses non comptées
  let avant = performance.now();
  let finie = false;
  let minuterie = null;

  const finir = () => {
    if (finie) return;
    finie = true;
    clearInterval(minuterie);
    ecran.classList.add('arrivee-finie');
    setTimeout(() => { ecran.remove(); auBout?.(); }, fonduMs);
  };
  const suivante = () => {
    rang += 1;
    lu = 0;
    indication.hidden = true;
    if (rang >= lignes.length) return finir();
    phrase.textContent = lignes[rang];
    // L'animation d'apparition repart à chaque phrase.
    phrase.classList.remove('arrivee-visible');
    requestAnimationFrame(() => phrase.classList.add('arrivee-visible'));
  };
  // Le temps de lecture avance seulement quand on peut lire ; la première phrase attend le premier moment lisible.
  const compter = () => {
    const maintenant = performance.now();
    if (!lectureImpossible()) {
      if (rang < 0) suivante();
      else lu += maintenant - avant;
    }
    avant = maintenant;
    if (rang >= 0 && lu >= lectureMinMs) indication.hidden = false;
  };

  surTap(bouton, finir);
  surTap(ecran, () => { if (!finie && rang >= 0 && lu >= lectureMinMs) suivante(); });
  document.getElementById('interface').append(ecran);
  minuterie = setInterval(compter, verificationMs);
  compter();
  return finir;
}
