// La scène d'arrivée (phase 7, mission Jorys 1 ; document §3.9) : un écran noir, quelques phrases du grand-père qui
// apparaissent l'une après l'autre, puis un fondu vers la ville. Le bouton « Passer » va tout de suite au bout.
// Phase 8 (mission Jorys 1, T10) : une phrase reste jusqu'au toucher. Elle se lit au moins lectureMinMs : avant, et
// pendant son apparition, un toucher est ignoré ; ensuite, l'indication « Touche pour continuer » apparaît. La scène
// attend (rien ne commence, le temps de lecture ne compte pas) tant que le téléphone est tenu droit (le message
// « Tourne ton téléphone », .tourner, est affiché) ou que la page est cachée.
// V3 (mission JB7, zone prêtée) : l'ouverture en une image. image : vrai, la scène montre le manoir de l'accueil, la
// nuit, et des foyers qui dansent (foyers : [[x, y, taille]] en parts de l'image ; les formes et les couleurs des flammes
// des remparts, flammes.js, dessinées en CSS) ; dureeMs : une phrase s'en va d'elle-même après ce temps de lecture
// (0 : elle attend le toucher) ; toucherApresMs : à partir de quand un toucher la passe (sinon lectureMinMs).
// Réglages : data/socle/interface/equilibrage.json, clé arrivee. Les phrases viennent de socle/progression.
// Mise en page : interface.css (.arrivee) et arrivee.css (l'image).

import { lireDonnees } from '../noyau/noyau.js';
import { preference } from '../noyau/preferences.js';
import { creer } from './elements.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const FEUILLE = new URL('./arrivee.css', import.meta.url).href;
const RACINE = new URL('../../../', import.meta.url);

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

// L'image de l'ouverture : le ciel de nuit, le manoir de l'accueil (son premier niveau) et ses foyers.
function imageDeLOuverture(foyers = []) {
  if (!document.querySelector(`link[href="${FEUILLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE }));
  const { manoirs } = lireDonnees(ZONE).accueilDuJeu.scene;
  const niveau = Object.keys(manoirs).map(Number).filter((n) => n > 0).sort((a, b) => a - b)[0];
  const foyer = ([x, y, taille], rang) => creer('span.arrivee-foyer', { style: `--x: ${x}; --y: ${y}; --t: ${taille}; --rang: ${rang}` }, [creer('span.arrivee-fumee'), creer('span.arrivee-flamme'), creer('span.arrivee-coeur')]);
  const calme = preference('effetsReduits', false) || preference('economie', false);
  return creer(calme ? 'div.arrivee-image.arrivee-calme' : 'div.arrivee-image', { 'aria-hidden': 'true' }, [
    creer('div.arrivee-tableau', {}, [
      creer('span.arrivee-lueur'),
      creer('img.arrivee-manoir', { src: new URL(manoirs[niveau].image, RACINE).href, alt: '' }),
      ...foyers.map(foyer),
    ]),
  ]);
}

// lignes : les phrases, dans l'ordre ; passer : le texte du bouton ; continuer : l'indication « Touche pour continuer » ;
// auBout : appelé quand la ville réapparaît. Renvoie la fonction qui termine la scène tout de suite.
export function jouerLArrivee({ lignes, passer, continuer = '', auBout, image = false, foyers = [], dureeMs = 0, toucherApresMs = null }) {
  const { fonduMs, verificationMs } = reglages();
  const lectureMinMs = toucherApresMs ?? reglages().lectureMinMs;
  const phrase = creer('p.arrivee-ligne');
  const bouton = creer('button.bouton.arrivee-passer', { type: 'button', texte: passer });
  const indication = indicationDe(continuer);
  const ecran = creer(image ? 'div.arrivee.arrivee-peinte' : 'div.arrivee', { style: `--fondu: ${fonduMs}ms` }, [...(image ? [imageDeLOuverture(foyers)] : []), phrase, indication, bouton]);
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
    // L'ouverture en image reste encore fonduMs, invisible, devant la ville : la route se met en place (la caméra quitte
    // le manoir) sans qu'un toucher de trop n'ouvre la fenêtre du manoir occupé.
    setTimeout(() => {
      if (image) setTimeout(() => ecran.remove(), fonduMs);
      else ecran.remove();
      auBout?.();
    }, fonduMs);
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
    if (rang >= 0 && dureeMs && lu >= dureeMs && !finie) suivante();
  };

  surTap(bouton, finir);
  surTap(ecran, () => { if (!finie && rang >= 0 && lu >= lectureMinMs) suivante(); });
  document.getElementById('interface').append(ecran);
  minuterie = setInterval(compter, verificationMs);
  compter();
  return finir;
}
