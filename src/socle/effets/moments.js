// Les moments forts de la V1 qui demandent plus qu'une célébration (V1, mission Jorys B4) :
// - les étoiles d'une victoire (etoiles_gagnees) tombent une à une, chacune avec sa note, de plus en plus aiguë ;
// - reveler(element, rarete) : l'ouverture d'un coffre en trois temps (il tremble, il s'ouvre, le héros apparaît dans la
//   couleur de sa rareté), que la taverne appelle pour un coffre.
// Tout est synthétisé (aucun fichier son) et décrit en données : data/socle/effets/equilibrage.json, clés sensations.etoiles
// et sensations.reveler. Les vibrations coupées ou le mouvement réduit dans les réglages de l'appareil sont respectés
// (vibrer le fait déjà ; sans mouvement, les sons restent et rien ne bouge).

import { lireDonnees } from '../noyau/noyau.js';
import { jouerSon, vibrer } from './sons.js';
import { imageDe } from './images.js';
import { surEffet } from './relais.js';
import { creer, depuisLaMaquette, eclater, laCouche, milieu, milieuDeLEcran, mouvementReduit, retirerALaFin, unite } from './sensations.js';

const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

function reglages() {
  return lireDonnees('socle/effets').sensations;
}

function pause(ms) {
  return new Promise((suite) => setTimeout(suite, ms));
}

// ----- Les étoiles qui tombent -----

// Une étoile : l'image du registre, sinon une étoile dessinée en CSS.
function uneEtoile(taille) {
  const chemin = imageDe(reglages().etoiles.image);
  const etoile = chemin ? creer('sensation-etoile') : creer('sensation-etoile sensation-etoile-forme');
  if (chemin) etoile.style.backgroundImage = `url("${new URL(chemin, RACINE_DU_DEPOT).href}")`;
  etoile.style.setProperty('--taille-etoile', `${taille}px`);
  return etoile;
}

// L'étoile numéro `rang` (de 0 à 2) arrive : son, vibration, chute avec un petit rebond, puis elle s'efface.
function faireTomberUneEtoile(rang) {
  const r = reglages().etoiles;
  jouerSon(r.sons[rang] ?? r.sons.at(-1));
  vibrer(r.vibration);
  if (mouvementReduit()) return;
  const milieuX = milieuDeLEcran().x;
  const arrivee = depuisLaMaquette({ x: milieuX + (r.positions[rang] ?? 0), y: r.y });
  const depart = { x: arrivee.x, y: arrivee.y - r.hauteur * unite() };
  const etoile = uneEtoile(r.taille * unite());
  laCouche().append(etoile);
  const place = (point, echelle, tour) => `translate(${point.x}px, ${point.y}px) translate(-50%, -50%) rotate(${tour}deg) scale(${echelle})`;
  const chute = etoile.animate(
    [{ transform: place(depart, 0.5, -40), opacity: 0 }, { transform: place(arrivee, 1.25, 0), opacity: 1, offset: 0.7 }, { transform: place(arrivee, 1, 0), opacity: 1 }],
    { duration: r.chuteMs, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
  );
  chute.onfinish = () => {
    eclater(arrivee, r.echelleEclat);
    retirerALaFin(etoile.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: r.resteMs, fill: 'forwards' }), etoile);
  };
  chute.oncancel = () => etoile.remove();
}

// Les étoiles gagnées par une victoire : seulement les nouvelles (de avant + 1 à etoiles), une à une.
export function faireTomberLesEtoiles({ etoiles, avant = 0 }) {
  for (let rang = Math.max(0, avant); rang < Math.min(etoiles, reglages().etoiles.sons.length); rang++) {
    setTimeout(() => faireTomberUneEtoile(rang), (rang - Math.max(0, avant)) * reglages().etoiles.ecartMs);
  }
}

// ----- L'ouverture d'un coffre en trois temps -----

function couleurDeLaRarete(rarete) {
  return lireDonnees('guerre').raretes[rarete]?.couleur ?? '#FFFFFF';
}

// Le milieu de l'élément, en px de la maquette ; sans élément (ou retiré de la page), le milieu de l'écran.
function centreDe(element) {
  if (!element?.isConnected) return milieuDeLEcran();
  const point = milieu(element);
  return { x: point.x / unite(), y: point.y / unite() };
}

// Un anneau de la couleur de la rareté qui part du coffre et s'élargit en s'effaçant.
function lancerUnAnneau(centre, couleur, echelle) {
  const { taille, epaisseur } = reglages().reveler.anneau;
  const anneau = creer('sensation-anneau');
  const place = depuisLaMaquette(centre);
  anneau.style.setProperty('--couleur-eclat', couleur);
  anneau.style.setProperty('--taille-anneau', `${taille * unite()}px`);
  anneau.style.setProperty('--epaisseur-anneau', `${epaisseur * unite()}px`);
  laCouche().append(anneau);
  const position = (echelleAnneau) => `translate(${place.x}px, ${place.y}px) translate(-50%, -50%) scale(${echelleAnneau})`;
  retirerALaFin(anneau.animate(
    [{ transform: position(0.3), opacity: 0.95 }, { transform: position(echelle * 1.6), opacity: 0 }],
    { duration: reglages().reveler.apparitionMs, easing: 'ease-out' },
  ), anneau);
}

// Temps 1 : le coffre tremble, de plus en plus fort.
function trembler(element) {
  const { tremblementMs, angle, sons, vibrations } = reglages().reveler;
  jouerSon(sons.tremble);
  vibrer(vibrations.tremble);
  if (!element || mouvementReduit()) return;
  const penche = (fois) => ({ transform: `rotate(${angle * fois}deg)` });
  element.animate(
    [penche(0), penche(-0.4), penche(0.4), penche(-0.7), penche(0.7), penche(-1), penche(1), penche(-1), penche(0)],
    { duration: tremblementMs, easing: 'ease-in-out' },
  );
}

// Temps 2 : le coffre s'ouvre : il gonfle d'un coup et lâche un éclat blanc.
function ouvrir(element, centre) {
  const { ouvertureMs, echelle, sons, vibrations } = reglages().reveler;
  jouerSon(sons.ouvre);
  vibrer(vibrations.ouvre);
  if (mouvementReduit()) return;
  element?.animate([{ transform: 'scale(1)' }, { transform: `scale(${echelle})`, offset: 0.4 }, { transform: 'scale(1)' }], { duration: ouvertureMs, easing: 'ease-out' });
  eclater(depuisLaMaquette(centre), 0.8, '#FFFFFF');
}

// Temps 3 : le héros apparaît dans la couleur de sa rareté (un anneau et un éclat), avec la note de sa rareté.
function faireApparaitre(centre, rarete) {
  const { sonsDeLaRarete, vibrations, echelleEclat } = reglages().reveler;
  const couleur = couleurDeLaRarete(rarete);
  jouerSon(sonsDeLaRarete[rarete] ?? sonsDeLaRarete.commun);
  vibrer(vibrations.apparition);
  if (mouvementReduit()) return;
  const echelle = echelleEclat[rarete] ?? 1;
  lancerUnAnneau(centre, couleur, echelle);
  eclater(depuisLaMaquette(centre), echelle, couleur);
}

// Joue les trois temps sur l'élément (le coffre, ou le cadre où il se trouve) puis rend la main. rarete : commun, rare,
// epique ou legendaire (data/guerre, clé raretes). La promesse est tenue au début du troisième temps : c'est le moment de
// montrer le héros ; l'anneau et l'éclat de sa couleur finissent de se jouer par-dessus.
export async function reveler(element, rarete) {
  trembler(element);
  await pause(reglages().reveler.tremblementMs);
  ouvrir(element, centreDe(element));
  await pause(reglages().reveler.ouvertureMs);
  faireApparaitre(centreDe(element), rarete);
}

// À appeler une fois (effets.js le fait en se chargeant).
export function brancherLesMoments(ecouterSiDeclare) {
  surEffet('etoiles_gagnees', faireTomberLesEtoiles, ecouterSiDeclare);
}
