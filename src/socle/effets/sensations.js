// Sensations : les gains qui s'envolent vers leur compteur, le compteur qui défile, l'éclat et le rebond
// à l'amélioration, la vibration des moments forts (document §5, « Sensations et sons »), et le halo qui entoure
// ce qu'on montre au joueur (phase 7, mission Jorys 5 : bouton « Montrer »).
// V1 (mission B4) : la secousse de l'écran de jeu, les éclats de couleur, et les célébrations des gestes nouveaux
// (compétence, victoire menée, coffre, point placé, poste acheté) décrites en données ; les étoiles qui tombent et
// l'ouverture d'un coffre en trois temps sont dans moments.js, qui se sert des fonctions exportées d'ici.
// Tout se dessine dans une couche HTML posée sur les menus, qui ne prend aucun tap.
// Chiffres : data/socle/effets/equilibrage.json, clé sensations. Contrat : docs/contrats.md, section socle/effets.

import { preference } from '../noyau/preferences.js';
import { ecouter, lireDonnees, noter, texte } from '../noyau/noyau.js';
import { ficheRessource } from '../economie/economie.js';
import { positionALEcran } from '../rendu/rendu.js';
import { jouerSon, vibrer } from './sons.js';
import { surEffet } from './relais.js';

const ZONE = 'socle/effets';
const FEUILLE_DE_STYLE = new URL('./sensations.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

let couche = null;
let dernierToucher = null;
let envolsEnCours = 0;
let retirerLeHalo = null;
let retenus = null; // les gains retenus pendant une scène (le coffre en grand) : [[id, nombre]]
const valeursAffichees = new WeakMap();

function reglages() {
  return lireDonnees(ZONE).sensations;
}

export function mouvementReduit() {
  return Boolean(preference('effetsReduits', false)) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// Les chemins des données partent de la racine du dépôt, quelle que soit la page ouverte.
function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

export function creer(classe, contenu) {
  const element = document.createElement('div');
  element.className = classe;
  if (contenu) element.textContent = contenu;
  return element;
}

// La couche des sensations, créée au premier besoin dans #interface, avec ses tailles en variables.
export function laCouche() {
  if (couche?.isConnected) return couche;
  const lien = document.createElement('link');
  lien.rel = 'stylesheet';
  lien.href = FEUILLE_DE_STYLE;
  document.head.append(lien);
  couche = creer('sensations');
  const { envol, eclat } = reglages();
  couche.style.setProperty('--taille-gain', envol.tailleIcone);
  couche.style.setProperty('--taille-texte', envol.tailleTexte);
  couche.style.setProperty('--taille-eclat', eclat.taille);
  couche.style.setProperty('--taille-etincelle', eclat.tailleEtincelle);
  couche.style.setProperty('--taille-halo', reglages().halo.taille);
  couche.style.setProperty('--trait-halo', reglages().halo.trait);
  couche.style.setProperty('--battement-halo', `${reglages().halo.battementMs}ms`);
  couche.style.setProperty('--taille-fleche', reglages().halo.fleche.taille);
  couche.style.setProperty('--ecart-fleche', reglages().halo.fleche.ecart);
  couche.style.setProperty('--opacite-ombre', reglages().halo.ombre.opacite);
  couche.style.setProperty('--fondu-ombre', reglages().halo.ombre.fondu);
  document.getElementById('interface').append(couche);
  return couche;
}

// Taille réelle d'un px de la maquette.
export function unite() {
  return laCouche().getBoundingClientRect().height / lireDonnees('socle/rendu').ecran.hauteur;
}

// Convertit un point de la page (un toucher, le milieu d'un élément) en point de la couche.
function dansLaCouche(x, y) {
  const cadre = laCouche().getBoundingClientRect();
  return { x: x - cadre.left, y: y - cadre.top };
}

// Un point de la page (un toucher) en point de la maquette (V1, mission B2 : le verrou du tutoriel).
export function pointDeLaPage(x, y) {
  const point = dansLaCouche(x, y);
  return { x: point.x / unite(), y: point.y / unite() };
}

export function depuisLaMaquette(point) {
  return { x: point.x * unite(), y: point.y * unite() };
}

export function milieu(element) {
  const cadre = element.getBoundingClientRect();
  return dansLaCouche(cadre.left + cadre.width / 2, cadre.top + cadre.height / 2);
}

// Le compteur d'une ressource : l'élément qui porte data-ressource="<id>" dans #interface.
function compteurDe(idRessource) {
  return document.querySelector(`#interface [data-ressource="${idRessource}"]`);
}

export function retirerALaFin(animation, element) {
  animation.onfinish = () => element.remove();
  animation.oncancel = () => element.remove();
}

function deplacement(point, echelle = 1) {
  return `translate(${point.x}px, ${point.y}px) scale(${echelle})`;
}

// Petit rebond d'un élément (le compteur qui reçoit un gain, par exemple).
export function rebondir(element) {
  const { echelle, dureeMs } = reglages().rebond;
  if (!element || mouvementReduit()) return;
  element.animate([{ transform: 'scale(1)' }, { transform: `scale(${echelle})` }, { transform: 'scale(1)' }], { duration: dureeMs, easing: 'ease-out' });
}

// Une icône part du point de départ, s'écarte un peu, puis file vers le compteur.
function lancerIcone(image, depart, arrivee, rang, auBout) {
  const { dispersion, dureeMs, decalageMs } = reglages().envol;
  const ecart = { x: depart.x + (Math.random() * 2 - 1) * dispersion * unite(), y: depart.y + (Math.random() * 2 - 1) * dispersion * unite() };
  const icone = document.createElement('img');
  icone.className = 'sensation-gain';
  icone.src = image;
  icone.alt = '';
  laCouche().append(icone);
  envolsEnCours++;
  const animation = icone.animate(
    [{ transform: deplacement(depart, 0.4), opacity: 0 }, { transform: deplacement(ecart, 1.1), opacity: 1, offset: 0.3 }, { transform: deplacement(arrivee, 0.7), opacity: 1 }],
    { duration: dureeMs, delay: rang * decalageMs, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'backwards' },
  );
  const fin = () => { icone.remove(); envolsEnCours--; auBout(); };
  animation.onfinish = fin;
  animation.oncancel = fin;
}

// Le « +N » qui monte au point de départ.
function monterLeTexte(nombre, depart) {
  const { monteeTexte, dureeTexteMs } = reglages().envol;
  const etiquette = creer('sensation-texte', texte(ZONE, 'gain.plus', { n: Math.floor(nombre) }));
  laCouche().append(etiquette);
  const haut = { x: depart.x, y: depart.y - monteeTexte * unite() };
  const centre = (point) => `translate(${point.x}px, ${point.y}px) translate(-50%, -50%)`;
  retirerALaFin(etiquette.animate(
    [{ transform: centre(depart), opacity: 0 }, { transform: centre(depart), opacity: 1, offset: 0.15 }, { transform: centre(haut), opacity: 0 }],
    { duration: dureeTexteMs, easing: 'ease-out' },
  ), etiquette);
}

// Fait s'envoler un gain vers le compteur de sa ressource. depuis : point de la page ({ x, y }) ;
// sans lui, le gain part du dernier toucher du joueur.
export function envolerGain(idRessource, nombre, depuis = dernierToucher) {
  const { uniteParIcone, iconesMax, envolsMax, cibleParDefaut } = reglages().envol;
  if (retenus && nombre > 0) { retenus.push([idRessource, nombre]); return; }
  if (nombre <= 0 || mouvementReduit()) return;
  const compteur = compteurDe(idRessource);
  const arrivee = compteur ? milieu(compteur) : depuisLaMaquette(cibleParDefaut);
  const depart = depuis ? dansLaCouche(depuis.x, depuis.y) : arrivee;
  monterLeTexte(nombre, depuis ? depart : { x: arrivee.x, y: arrivee.y + reglages().envol.monteeTexte * unite() });
  if (!depuis) return;
  const icones = Math.min(iconesMax, Math.ceil(nombre / uniteParIcone), envolsMax - envolsEnCours);
  for (let rang = 0; rang < icones; rang++) lancerIcone(adresse(ficheRessource(idRessource).icone), depart, arrivee, rang, () => rebondir(compteur));
}

// Retient les gains qui entrent à partir de maintenant (V3-JB4 : pendant la scène d'un coffre, le butin ne part pas du
// bouton touché). Renvoie la fonction qui les lâche : ils s'envolent alors de depuis (un point de la page) vers leur
// compteur, une seule fois.
export function retenirLesEnvols() {
  const miens = [];
  retenus = miens;
  return (depuis) => {
    if (retenus === miens) retenus = null;
    for (const [id, nombre] of miens.splice(0)) envolerGain(id, nombre, depuis);
  };
}

// Fait partir d'un point de la page les gains que l'action fait entrer (la récompense d'un objectif part du bandeau du
// carnet), au lieu du dernier toucher du joueur. Sans point, rien ne change. Renvoie ce que renvoie l'action.
export function envolerDepuis(point, action) {
  const avant = dernierToucher;
  if (point) dernierToucher = point;
  try {
    return action();
  } finally {
    dernierToucher = avant;
  }
}

// Le milieu d'un élément de l'interface (un bouton à montrer), en px de la maquette, avec la largeur et la hauteur du
// halo qui l'entoure. null si l'élément n'existe pas, n'est pas affiché ou est désactivé.
export function pointDeLElement(element) {
  if (!element?.isConnected || element.disabled) return null;
  const cadre = element.getBoundingClientRect();
  if (cadre.width <= 0 || cadre.height <= 0) return null;
  const centre = dansLaCouche(cadre.left + cadre.width / 2, cadre.top + cadre.height / 2);
  const marge = reglages().halo.margeDuBouton;
  return { x: centre.x / unite(), y: centre.y / unite(), largeur: cadre.width / unite() + marge, hauteur: cadre.height / unite() + marge };
}

// Entoure un endroit d'un halo qui bat (bouton « Montrer », tutoriel). ou : un point de la maquette ({ x, y }, avec
// largeur et hauteur facultatives du halo : sans elles, un rond), ou une fonction qui le donne à chaque image : le halo
// suit alors ce qu'il montre (un bâtiment pendant que la caméra glisse, un bouton), et se cache tant qu'elle renvoie null.
// options : dureeMs (par défaut celle des données ; Infinity : il reste jusqu'à ce qu'on le retire), fleche (une
// flèche pointe la cible), ombre (le reste de l'écran s'assombrit doucement, sans rien bloquer).
// Un seul halo à la fois. Renvoie la fonction qui le retire.
export function entourer(ou, { dureeMs = reglages().halo.dureeMs, fleche = false, ombre = false } = {}) {
  retirerLeHalo?.();
  const r = reglages().halo;
  const voile = ombre ? creer('sensation-ombre') : null;
  const halo = creer('sensation-halo');
  halo.append(creer('sensation-halo-anneau'));
  if (fleche) halo.append(creer('sensation-halo-fleche'));
  laCouche().append(...[voile, halo].filter(Boolean));
  const point = typeof ou === 'function' ? ou : () => ou;
  let fini = false;
  const placer = () => {
    if (fini) return;
    const ici = point();
    halo.hidden = !ici;
    if (voile) voile.hidden = !ici;
    if (ici) {
      const place = depuisLaMaquette(ici);
      const largeur = ici.largeur ?? r.taille;
      const hauteur = ici.hauteur ?? r.taille;
      halo.style.left = `${place.x}px`;
      halo.style.top = `${place.y}px`;
      halo.style.setProperty('--largeur', `${largeur * unite()}px`);
      halo.style.setProperty('--hauteur', `${hauteur * unite()}px`);
      // Près du haut de l'écran, la flèche passe sous la cible.
      halo.classList.toggle('sensation-halo-dessous', ici.y < hauteur / 2 + r.fleche.taille + r.fleche.ecart);
      if (voile) {
        voile.style.setProperty('--x', `${place.x}px`);
        voile.style.setProperty('--y', `${place.y}px`);
        voile.style.setProperty('--rayon', `${(Math.max(largeur, hauteur) / 2 + r.ombre.marge) * unite()}px`);
      }
    }
    requestAnimationFrame(placer);
  };
  const minuterie = Number.isFinite(dureeMs) ? setTimeout(() => retirer(), dureeMs) : null;
  function retirer() {
    fini = true;
    clearTimeout(minuterie);
    halo.remove();
    voile?.remove();
    if (retirerLeHalo === retirer) retirerLeHalo = null;
  }
  retirerLeHalo = retirer;
  placer();
  return retirer;
}

// Fait défiler le nombre affiché dans un élément jusqu'à sa nouvelle valeur.
// format : fonction qui transforme le nombre en texte (par défaut, le nombre entier).
export function faireDefiler(element, valeur, format = (n) => String(Math.floor(n))) {
  const depart = valeursAffichees.get(element) ?? valeur;
  valeursAffichees.set(element, valeur);
  const { dureeMs } = reglages().defilement;
  if (depart === valeur || mouvementReduit()) { element.textContent = format(valeur); return; }
  const debut = performance.now();
  const etape = (maintenant) => {
    if (valeursAffichees.get(element) !== valeur) return; // une valeur plus récente a pris le relais
    const avancee = Math.min(1, (maintenant - debut) / dureeMs);
    element.textContent = format(depart + (valeur - depart) * (1 - (1 - avancee) ** 3));
    if (avancee < 1) requestAnimationFrame(etape);
  };
  requestAnimationFrame(etape);
}

// Éclat de lumière qui gonfle et s'efface, avec ses étincelles qui partent en rond. couleur : celle de l'éclat (CSS), sinon l'or.
export function eclater(centre, echelle = 1, couleur = null) {
  const { dureeMs, etincelles, portee } = reglages().eclat;
  const eclat = creer('sensation-eclat');
  if (couleur) eclat.style.setProperty('--couleur-eclat', couleur);
  laCouche().append(eclat);
  retirerALaFin(eclat.animate(
    [{ transform: deplacement(centre, 0.2 * echelle), opacity: 0.9 }, { transform: deplacement(centre, 1.15 * echelle), opacity: 0.8, offset: 0.45 }, { transform: deplacement(centre, echelle), opacity: 0 }],
    { duration: dureeMs, easing: 'ease-out' },
  ), eclat);
  for (let rang = 0; rang < etincelles; rang++) {
    const angle = (Math.PI * 2 * rang) / etincelles;
    const bout = { x: centre.x + Math.cos(angle) * portee * echelle * unite(), y: centre.y + Math.sin(angle) * portee * echelle * unite() };
    const etincelle = creer('sensation-etincelle');
    if (couleur) etincelle.style.setProperty('--couleur-eclat', couleur);
    laCouche().append(etincelle);
    retirerALaFin(etincelle.animate(
      [{ transform: deplacement(centre, 1), opacity: 1 }, { transform: deplacement(bout, 0.3), opacity: 0 }],
      { duration: dureeMs, easing: 'ease-out' },
    ), etincelle);
  }
}

// Le milieu de la couche, en px de la maquette (la hauteur de la maquette est fixe, sa largeur suit la fenêtre).
export function milieuDeLEcran() {
  const cadre = laCouche().getBoundingClientRect();
  return { x: cadre.width / unite() / 2, y: cadre.height / unite() / 2 };
}

// Un coup sec sur l'écran de jeu (la scène Phaser, pas les menus : ils restent sous le doigt) : il se décale puis revient.
// amplitude : px de la maquette ; dureeMs : le temps de la secousse.
export function secouer({ amplitude, dureeMs }) {
  const jeu = document.getElementById('jeu');
  if (!jeu || mouvementReduit()) return;
  const pas = amplitude * unite();
  jeu.animate(
    [{ transform: 'translate(0, 0)' }, { transform: `translate(${pas}px, ${-pas}px)` }, { transform: `translate(${-pas}px, ${pas}px)` }, { transform: `translate(${pas / 2}px, 0)` }, { transform: 'translate(0, 0)' }],
    { duration: dureeMs, easing: 'ease-out' },
  );
}

// Marque un moment fort : éclat (plus ou moins grand), son, vibration et secousse selon le type (data, clé celebrations).
// ou : point de la maquette ({ x, y }) où l'éclat part ; sans lui, celui de la célébration (« milieu » : le milieu de l'écran),
// sinon le point par défaut des données.
export function celebrer(type, ou = null) {
  const celebration = reglages().celebrations[type];
  if (!celebration) return false;
  if (celebration.vibration) vibrer(celebration.vibration);
  if (celebration.son) jouerSon(celebration.son);
  if (celebration.secousse) secouer(celebration.secousse);
  const point = ou ?? (celebration.ou === 'milieu' ? milieuDeLEcran() : reglages().eclat.centreParDefaut);
  if (celebration.eclat && !mouvementReduit()) eclater(depuisLaMaquette(point), celebration.echelle ?? 1);
  return true;
}

// Un bâtiment amélioré a sa propre célébration (le manoir), ou celle de la rénovation quand il sort de ruine.
function typeDeCelebration(evenement, type, donnees) {
  if (evenement !== 'batiment_ameliore') return type;
  const { celebrationsParBatiment, celebrationDeRenovation } = reglages();
  if (celebrationsParBatiment[donnees.id]) return celebrationsParBatiment[donnees.id];
  return donnees.niveau === 1 ? celebrationDeRenovation : type;
}

// Écoute un événement s'il est déclaré dans evenements.js ; sinon le note sans erreur (il arrivera avec sa zone).
export function ecouterSiDeclare(nom, fonction) {
  try {
    return ecouter(nom, fonction);
  } catch (erreur) {
    noter(`effets : événement pas encore déclaré, ignoré pour l'instant : ${nom}`, erreur.message);
    return () => {};
  }
}

// Le retour au toucher sans vibration (V3-JB4, vaut pour l'iPhone) : tout bouton de l'interface s'écrase sous le doigt,
// puis rebondit quand le doigt se lève. La propriété scale s'ajoute au transform que le kit pose déjà (.presse).
function enfoncer(e) {
  const bouton = e.target?.closest?.('#interface button, #interface [role="button"]');
  if (!bouton || bouton.disabled || mouvementReduit()) return;
  const { echelle, enfonceMs, rebond, rebondMs } = reglages().toucher;
  const enfonce = bouton.animate([{ scale: '1' }, { scale: String(echelle) }], { duration: enfonceMs, easing: 'ease-out', fill: 'forwards' });
  const fin = new AbortController();
  const relacher = () => {
    fin.abort();
    enfonce.cancel();
    if (bouton.isConnected) bouton.animate([{ scale: String(echelle) }, { scale: String(rebond), offset: 0.55 }, { scale: '1' }], { duration: rebondMs, easing: 'ease-out' });
  };
  for (const nom of ['pointerup', 'pointercancel']) window.addEventListener(nom, relacher, { capture: true, passive: true, signal: fin.signal });
}

function suivreLeToucher(e) {
  dernierToucher = { x: e.clientX, y: e.clientY };
}

// Branche les sensations sur les gestes du joueur et les événements du jeu.
export function brancherSensations(fenetre) {
  fenetre.addEventListener('pointerdown', suivreLeToucher, { capture: true, passive: true });
  fenetre.addEventListener('pointerup', suivreLeToucher, { capture: true, passive: true });
  fenetre.addEventListener('pointerdown', enfoncer, { capture: true, passive: true });
  surEffet('ressource_changee', ({ id, variation }) => envolerGain(id, variation), ecouterSiDeclare);
  for (const [evenement, type] of Object.entries(reglages().evenements)) {
    surEffet(evenement, (donnees) => celebrer(typeDeCelebration(evenement, type, donnees), donnees?.id ? positionALEcran(donnees.id) : null), ecouterSiDeclare);
  }
  for (const [evenement, { type, si }] of Object.entries(reglages().evenementsConditionnels)) {
    if (evenement.startsWith('_')) continue;
    surEffet(evenement, (donnees) => {
      if (Object.entries(si).every(([cle, valeur]) => donnees?.[cle] === valeur)) celebrer(type);
    }, ecouterSiDeclare);
  }
}
