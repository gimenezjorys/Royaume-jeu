// Les moments forts de la V1 qui demandent plus qu'une célébration (V1, mission Jorys B4) :
// - les étoiles d'une victoire (etoiles_gagnees) tombent une à une, chacune avec sa note, de plus en plus aiguë ;
// - reveler(element, rarete) : l'ouverture d'un coffre en trois temps (il tremble, il s'ouvre, le héros apparaît dans la
//   couleur de sa rareté), que la taverne appelle pour un coffre.
// Tout est synthétisé (aucun fichier son) et décrit en données : data/socle/effets/equilibrage.json, clés sensations.etoiles
// et sensations.reveler. Les vibrations coupées ou le mouvement réduit dans les réglages de l'appareil sont respectés
// (vibrer le fait déjà ; sans mouvement, les sons restent et rien ne bouge).

import { lireDonnees, texte } from '../noyau/noyau.js';
import { jouerSon, vibrer } from './sons.js';
import { imageDe } from './images.js';
import { surEffet } from './relais.js';
import {
  creer, depuisLaMaquette, eclater, laCouche, milieu, milieuDeLEcran, mouvementReduit, retenirLesEnvols, retirerALaFin, unite,
} from './sensations.js';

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

// ----- Le coffre en grand (V3-JB4) -----
// Un voile brun chaud sur tout l'écran, le coffre au milieu qui tremble et s'ouvre, un rayon de la couleur de sa rareté,
// puis la carte de ce qu'il donne ; le butin s'envole alors de la carte vers son compteur. Un toucher passe au résultat,
// un toucher sur le résultat passe au coffre suivant ; « Tout passer » dès le deuxième. « Effets réduits » : le résultat
// seul. La scène ne fait que montrer : le coffre est déjà ouvert (ouvrirUnCoffre a tout donné avant), un rechargement
// pendant la scène ne perd ni ne double rien. Elle passe devant les fenêtres et les messages courts, sous les éclats.

const file = []; // les coffres qui attendent leur scène : { rarete, carte, relacher }
let scene = null; // la scène montée : { voile, coffre, rayon, carte, passer, etape, minuteries, enCours }
let vusDansLaSerie = 0;

function grand() {
  return reglages().reveler.grand;
}

function adresseDe(id) {
  const chemin = imageDe(id);
  return chemin ? new URL(chemin, RACINE_DU_DEPOT).href : null;
}

function uneImage(classe, src) {
  const image = document.createElement('img');
  image.className = classe;
  image.alt = '';
  image.draggable = false;
  if (src) image.src = src;
  return image;
}

function monterLaScene() {
  const g = grand();
  laCouche(); // la feuille de style des sensations
  const voile = creer('coffre-scene');
  voile.style.setProperty('--voile-coffre', g.voile);
  voile.style.setProperty('--taille-coffre', g.tailleCoffre);
  voile.style.setProperty('--taille-image', g.tailleImage);
  voile.style.setProperty('--taille-rayon', g.rayon.taille);
  voile.style.setProperty('--tour-rayon', `${g.rayon.tourMs}ms`);
  const rayon = creer('coffre-scene-rayon');
  const coffre = uneImage('coffre-scene-coffre');
  const carte = creer('coffre-scene-carte');
  const aide = creer('coffre-scene-aide', texte('socle/effets', 'coffre.continuer'));
  const passer = document.createElement('button');
  passer.type = 'button';
  passer.className = 'bouton coffre-scene-passer';
  passer.textContent = texte('socle/effets', 'coffre.toutPasser');
  passer.hidden = true;
  voile.append(rayon, coffre, carte, aide, passer);
  voile.addEventListener('click', (e) => { e.stopPropagation(); avancer(); });
  passer.addEventListener('click', (e) => { e.stopPropagation(); toutPasser(); });
  document.getElementById('interface').append(voile);
  if (!mouvementReduit()) voile.animate([{ opacity: 0 }, { opacity: 1 }], { duration: g.fonduMs, easing: 'ease-out' });
  return { voile, coffre, rayon, carte, passer, etape: null, minuteries: [], enCours: null };
}

function plusTard(ms, suite) {
  scene.minuteries.push(setTimeout(suite, ms));
}

function arreterLesMinuteries() {
  for (const minuterie of scene.minuteries) clearTimeout(minuterie);
  scene.minuteries = [];
  for (const animation of scene.coffre.getAnimations()) animation.cancel();
}

// La carte du gain : son image, ce qu'il donne et, au besoin, une ligne de plus (la rareté du héros).
function remplirLaCarte(carte) {
  const { image, titre, detail, couleur } = carte;
  scene.carte.style.setProperty('--couleur-carte', couleur ?? '#FBD24A');
  const enfants = [];
  if (image) enfants.push(uneImage('coffre-scene-image', image));
  enfants.push(creer('coffre-scene-titre', titre ?? ''));
  if (detail) enfants.push(creer('coffre-scene-detail', detail));
  scene.carte.replaceChildren(...enfants);
}

function jouerLaSuivante() {
  const suivant = file.shift();
  if (!suivant) { fermer(); return; }
  if (!scene) scene = monterLaScene();
  vusDansLaSerie++;
  scene.enCours = suivant;
  scene.passer.hidden = vusDansLaSerie < 2;
  scene.voile.classList.remove('resultat');
  scene.voile.style.setProperty('--couleur-rayon', couleurDeLaRarete(suivant.rarete));
  const ferme = adresseDe(`coffre-${suivant.rarete}`);
  scene.coffre.classList.toggle('coffre-scene-forme', !ferme);
  if (ferme) scene.coffre.src = ferme; else scene.coffre.removeAttribute('src');
  remplirLaCarte(suivant.carte);
  if (mouvementReduit()) { montrerLeResultat(); return; }
  scene.etape = 'ouverture';
  const { tremblementMs, ouvertureMs } = reglages().reveler;
  plusTard(vusDansLaSerie === 1 ? grand().fonduMs : 0, () => {
    trembler(scene.coffre);
    plusTard(tremblementMs, () => {
      ouvrir(scene.coffre, centreDe(scene.coffre));
      const ouvert = adresseDe(`coffre-${suivant.rarete}-ouvert`);
      if (ouvert) scene.coffre.src = ouvert;
      plusTard(ouvertureMs, montrerLeResultat);
    });
  });
}

// Le résultat : le rayon, la carte, l'éclat de la rareté ; le butin part de la carte vers son compteur.
function montrerLeResultat() {
  arreterLesMinuteries();
  scene.etape = 'resultat';
  scene.voile.classList.add('resultat');
  const { rarete, relacher } = scene.enCours;
  const centre = centreDe(scene.carte);
  if (mouvementReduit()) jouerSon(reglages().reveler.sonsDeLaRarete[rarete] ?? reglages().reveler.sonsDeLaRarete.commun);
  else {
    faireApparaitre(centre, rarete);
    scene.carte.animate([{ transform: 'scale(0.3)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: grand().apparitionCarteMs, easing: 'ease-out' });
  }
  const cadre = scene.carte.getBoundingClientRect();
  relacher({ x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 });
  scene.enCours.relacher = () => {};
}

function avancer() {
  if (!scene) return;
  if (scene.etape === 'ouverture') montrerLeResultat();
  else if (scene.etape === 'resultat') jouerLaSuivante();
}

// Tout passer : chaque gain qui reste part vers son compteur, et la scène se ferme.
function toutPasser() {
  if (!scene) return;
  scene.enCours?.relacher();
  for (const reste of file.splice(0)) reste.relacher();
  fermer();
}

function fermer() {
  if (!scene) return;
  arreterLesMinuteries();
  const { voile } = scene;
  scene = null;
  vusDansLaSerie = 0;
  if (mouvementReduit()) { voile.remove(); return; }
  voile.style.pointerEvents = 'none';
  retirerALaFin(voile.animate([{ opacity: 1 }, { opacity: 0 }], { duration: grand().fonduMs, easing: 'ease-in', fill: 'forwards' }), voile);
}

// Ouvre un coffre en grand. faire() ouvre vraiment le coffre (ouvrirUnCoffre) et rend son résultat ; decrire(resultat)
// rend la carte à montrer : { image (adresse), titre, detail, couleur }. Les gains qu'il fait entrer sont retenus et
// partent de la carte. Rend le résultat de faire(), tout de suite (la scène se joue ensuite ; plusieurs coffres font
// une file, l'un après l'autre).
export function revelerEnGrand(rarete, faire, decrire) {
  const relacher = retenirLesEnvols();
  let resultat = null;
  try {
    resultat = faire();
  } finally {
    if (!resultat || typeof resultat !== 'object') relacher();
  }
  if (!resultat || typeof resultat !== 'object') return resultat;
  file.push({ rarete, carte: decrire(resultat), relacher });
  if (!scene) jouerLaSuivante();
  return resultat;
}

// À appeler une fois (effets.js le fait en se chargeant).
export function brancherLesMoments(ecouterSiDeclare) {
  surEffet('etoiles_gagnees', faireTomberLesEtoiles, ecouterSiDeclare);
}
