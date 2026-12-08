// Les actions d'un bâtiment (phase 7, mission Paulin 2 ; document §5) : un tap sur un bâtiment de la ville pose, juste
// sous son image, trois ou quatre petits boutons ronds (une icône et un mot) : Ramasser d'abord s'il y a de quoi (enTete),
// Améliorer, Infos, Entrer (s'il a une pièce), puis ceux de son domaine (infosDuBatiment(id).actions : marché, commandes, recruter…). Au-delà de quatre, Infos se range
// dans Plus, le dernier bouton, qui ouvre la même fenêtre Infos, où ils sont tous : on voit ainsi au moins une action du
// domaine. Le bâtiment touché a un halo léger.
// Améliorer et Infos ouvrent leur fenêtre au milieu de l'écran ; Entrer entre tout de suite ; les autres ouvrent l'écran
// du domaine. Un bouton impossible reste là, grisé : le toucher dit pourquoi (message court).
// Les boutons suivent la caméra quand on glisse la carte (cachés tant que le bâtiment est hors de l'écran), et restent
// sous les fenêtres qu'ils ont ouvertes : les fermer y ramène. Ils disparaissent quand on touche la carte à côté, quand on
// entre dans une pièce ou qu'on quitte la ville, quand une autre fenêtre s'ouvre, quand le tutoriel passe à l'étape
// suivante ; un autre bâtiment touché montre les siens. Jamais hors de l'écran : près d'un bord, ils se décalent vers
// l'intérieur, et au-dessus de l'image quand il n'y a pas la place dessous.
// On cache, on ne retire pas : une rangée à refaire est remplacée par une neuve, et l'ancienne, cachée, ne quitte la page
// qu'au lever du doigt (retirerApresLeDoigt) ; un bouton qu'on change sur place garde son élément.
// Réglages : data/socle/interface, clé actions. Événement émis : actions_ouvertes.

import { ecouter, emettre, lireDonnees, texte } from '../noyau/noyau.js';
import { aUnInterieur, cadre, cadreALEcran, formatDeLEcran, formesDesAutresBatiments, ouvrirInterieur } from '../rendu/rendu.js';
import { creer, retirerApresLeDoigt } from './elements.js';
import { fermerPanneau, panneauOuvert } from './panneaux.js';
import { surTap } from './tap.js';
import { afficherMessage } from './messages.js';
import { PANNEAU_D_AMELIORATION, PANNEAU_DES_INFOS } from './noms.js';
import { domaineDuBatiment, ouvrirLaFenetreDuBatiment } from './domaines.js';
import { barresMasquees } from './places.js';

const ZONE = 'socle/interface';
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const IMAGE = /\.(svg|png|webp|jpe?g)$/;

function reglages() {
  return lireDonnees(ZONE).actions;
}

// ----- Les actions d'un bâtiment : celles de l'interface, puis celles de son domaine -----

function icone(id) {
  return reglages().icones[id];
}

// Le mot d'Améliorer : pour une ruine, l'étape de sa rénovation (Nettoyer, Retaper, Ajouter : textes de la ville).
export function motDAmeliorer(infos) {
  return infos.renovation ? texte('ville', `renovation.${infos.renovation.etape}`) : texte(ZONE, 'actions.ameliorer');
}

// Améliorer ouvre sa fenêtre tant qu'elle a quelque chose à montrer : un niveau suivant, ou des travaux en cours.
function actionAmeliorer(idBatiment, infos) {
  const possible = Boolean(infos.cout || infos.chantier);
  return {
    id: 'ameliorer', icone: icone('ameliorer'), texte: motDAmeliorer(infos), possible,
    raison: possible ? null : infos.texteDuBlocage || texte(ZONE, 'actions.max'),
    auTap: () => ouvrirLaFenetreDuBatiment(PANNEAU_D_AMELIORATION, idBatiment),
  };
}

function actionInfos(idBatiment, id = 'infos') {
  return { id, icone: icone(id), texte: texte(ZONE, `actions.${id}`), possible: true, raison: null, auTap: () => ouvrirLaFenetreDuBatiment(PANNEAU_DES_INFOS, idBatiment) };
}

// Entrer ferme d'abord toutes les fenêtres (on a pu passer par Infos, par l'écran des habitants…) et les boutons.
function entrer(idBatiment) {
  while (panneauOuvert()) fermerPanneau();
  fermerLesActions();
  ouvrirInterieur(idBatiment);
}

function actionEntrer(idBatiment) {
  return { id: 'entrer', icone: icone('entrer'), texte: texte(ZONE, 'actions.entrer'), possible: true, raison: null, auTap: () => entrer(idBatiment) };
}

// Une action d'un domaine, complétée : possible par défaut, sans raison.
function duDomaine(action) {
  return { ...action, possible: action.possible !== false, raison: action.raison ?? null };
}

// Toutes les actions d'un bâtiment, dans l'ordre : celles du domaine que les données mettent en tête (enTete : Ramasser,
// Romain 5), puis Améliorer, Infos, Entrer (s'il a une pièce où entrer), puis les autres de son domaine. [] pour ce qui
// n'est pas un bâtiment d'un domaine déclaré (un objet de la carte).
export function actionsDuBatiment(idBatiment) {
  const domaine = domaineDuBatiment(idBatiment);
  if (!domaine) return [];
  const infos = domaine.infosDuBatiment(idBatiment);
  const entree = aUnInterieur(idBatiment) ? [actionEntrer(idBatiment)] : [];
  const propres = (infos.actions || []).map(duDomaine);
  const enTete = reglages().enTete ?? [];
  const devant = propres.filter((action) => enTete.includes(action.id));
  const autres = propres.filter((action) => !enTete.includes(action.id));
  return [...devant, actionAmeliorer(idBatiment, infos), actionInfos(idBatiment), ...entree, ...autres];
}

// Les boutons posés sous le bâtiment : toutes ses actions si elles tiennent ; sinon Infos se range dans Plus, le dernier
// (il ouvre la même fenêtre, où toutes sont), après les premières des autres.
function boutonsDuBatiment(idBatiment) {
  const toutes = actionsDuBatiment(idBatiment);
  const { max } = reglages();
  if (toutes.length <= max) return toutes;
  return [...toutes.filter((action) => action.id !== 'infos').slice(0, max - 1), actionInfos(idBatiment, 'plus')];
}

// Fait l'action d'un bouton, relue au moment du tap (elle a pu changer avec l'état depuis qu'il est affiché) ; si elle
// est impossible, un message court dit pourquoi. Renvoie vrai si elle a été faite.
export function agir(idBatiment, idAction) {
  const action = idAction === 'plus' ? actionInfos(idBatiment, 'plus') : actionsDuBatiment(idBatiment).find((candidate) => candidate.id === idAction);
  if (!action) return false;
  if (!action.possible) {
    afficherMessage(ZONE, 'actions.raison', { texte: action.raison || '' });
    return false;
  }
  action.auTap();
  return true;
}

// ----- Un bouton d'action : un rond avec son icône (une image existante ou un caractère), son mot dessous -----

function contenuDeLIcone(valeur) {
  if (IMAGE.test(valeur || '')) return creer('img.actions-icone', { src: new URL(valeur, RACINE_DU_DEPOT).href, alt: '' });
  return creer('span.actions-signe', { texte: valeur || '' });
}

// Met un bouton à jour sans le remplacer (il peut être sous le doigt du joueur) ; rien si rien n'a changé.
export function remplirLeBouton(bouton, action) {
  const signature = JSON.stringify([action.icone, action.texte, action.possible]);
  if (bouton.dataset.signature === signature) return;
  bouton.dataset.signature = signature;
  bouton.querySelector('.actions-rond').replaceChildren(contenuDeLIcone(action.icone));
  bouton.querySelector('.actions-mot').textContent = action.texte;
  bouton.classList.toggle('impossible', !action.possible);
  bouton.setAttribute('aria-disabled', String(!action.possible));
}

// rang : sa place dans la rangée (les boutons apparaissent l'un après l'autre).
export function boutonDAction(action, auTap, { rang = 0, signal } = {}) {
  const bouton = creer('button.actions-bouton', { type: 'button', 'data-action': action.id, style: `--rang: ${rang}` }, [creer('span.actions-rond'), creer('span.actions-mot')]);
  remplirLeBouton(bouton, action);
  surTap(bouton, auTap, signal);
  return bouton;
}

// ----- Les boutons sous le bâtiment touché -----

let couche = null; // { racine, halo, rangee } : le calque des boutons, posé une fois
let ouvert = null; // { id, vu, depuis, fenetres } : le bâtiment dont les boutons sont posés
let minuterie = null;

// Le calque, sous les fenêtres.
function laCouche() {
  if (couche) return couche;
  couche = { racine: creer('div.actions-couche', { hidden: true }), halo: creer('div.actions-halo'), rangee: creer('div.actions') };
  couche.racine.append(couche.halo, couche.rangee);
  document.getElementById('interface').append(couche.racine);
  return couche;
}

// La taille des boutons vient des données (px de la maquette) : posée sur l'interface, elle sert aussi à la fenêtre Infos.
function poserLesTailles() {
  const { largeurPx, hauteurPx, rondPx, ecartPx } = reglages();
  const tailles = { largeur: largeurPx, hauteur: hauteurPx, rond: rondPx, ecart: ecartPx };
  for (const [nom, valeur] of Object.entries(tailles)) document.getElementById('interface').style.setProperty(`--action-${nom}`, valeur);
}

// Le bâtiment dont les boutons sont posés sur la ville, ou null.
export function actionsOuvertes() {
  return ouvert?.id ?? null;
}

// Un tap sur un bouton de la rangée. Une fenêtre qu'il a ouverte garde les boutons dessous.
function toucher(idAction) {
  if (!ouvert) return;
  agir(ouvert.id, idAction);
  if (ouvert && panneauOuvert()) ouvert.fenetres = true;
  rafraichir();
}

// Une rangée neuve et vide prend la place de l'ancienne, qui perd son bâtiment (les sélecteurs du tutoriel ne la trouvent
// plus) et attend, cachée, le lever du doigt qui est peut-être sur l'un de ses boutons.
function nouvelleRangee(idBatiment = null) {
  const ancienne = couche.rangee;
  couche.rangee = creer('div.actions', { 'data-batiment': idBatiment });
  ancienne.before(couche.rangee);
  delete ancienne.dataset.batiment;
  retirerApresLeDoigt(ancienne);
  return couche.rangee;
}

// Pose les boutons sous ce bâtiment (ceux d'un autre bâtiment s'en vont). Renvoie faux si ce n'est pas un bâtiment d'un
// domaine déclaré (un objet de la carte : le tableau des commandes, le poteau de la carte…).
export function ouvrirLesActions(idBatiment) {
  if (!domaineDuBatiment(idBatiment)) return false;
  if (ouvert?.id === idBatiment) {
    rafraichir();
    return true;
  }
  const { racine } = laCouche();
  ouvert = { id: idBatiment, vu: false, depuis: performance.now(), fenetres: Boolean(panneauOuvert()) };
  nouvelleRangee(idBatiment);
  racine.hidden = true;
  rejouerLeRebond();
  clearInterval(minuterie);
  minuterie = setInterval(rafraichir, lireDonnees(ZONE).ecrans.rafraichissementMs);
  rafraichir();
  emettre('actions_ouvertes', { id: idBatiment });
  return true;
}

// Le repère rebondit à chaque nouveau bâtiment touché, même quand on passe d'un bâtiment à l'autre sans le cacher.
function rejouerLeRebond() {
  const { halo } = laCouche();
  halo.style.animation = 'none';
  void halo.offsetWidth;
  halo.style.animation = '';
}

export function fermerLesActions() {
  if (!ouvert) return;
  ouvert = null;
  clearInterval(minuterie);
  minuterie = null;
  couche.racine.hidden = true;
  nouvelleRangee();
}

// Relit les boutons (l'état a pu changer : ressources, chantier, recette) ; une fenêtre ouverte par autre chose qu'eux
// les ferme. La rangée n'est refaite que si ses boutons changent ; sinon chacun est mis à jour sur place.
function rafraichir() {
  if (!ouvert) return;
  if (!panneauOuvert()) ouvert.fenetres = false;
  else if (!ouvert.fenetres) return fermerLesActions();
  const boutons = boutonsDuBatiment(ouvert.id);
  if (!boutons.length) return fermerLesActions();
  const ids = boutons.map((action) => action.id).join(' ');
  // Un doigt appuie sur un bouton de la rangée : elle attend qu'il se lève (son tap irait au bouton refait à sa place).
  if (couche.rangee.dataset.ids !== ids && couche.rangee.querySelector('.presse')) return placer();
  if (couche.rangee.dataset.ids !== ids) {
    const rangee = nouvelleRangee(ouvert.id);
    rangee.dataset.ids = ids;
    rangee.append(...boutons.map((action, rang) => boutonDAction(action, () => toucher(action.id), { rang })));
  } else {
    boutons.forEach((action, rang) => remplirLeBouton(couche.rangee.children[rang], action));
  }
  placer();
}

// ----- Où poser les boutons et le halo (px de la maquette) -----

function borner(valeur, min, max) {
  return Math.min(Math.max(valeur, min), Math.max(min, max));
}

// Les encoches du téléphone, en px de la maquette : le calque les porte en marges intérieures (--encoche-*).
function encoches() {
  const style = getComputedStyle(couche.racine);
  const unite = document.getElementById('ecran').clientHeight / formatDeLEcran().hauteur || 1;
  const lire = (cote) => (parseFloat(style[`padding${cote}`]) || 0) / unite;
  return { haut: lire('Top'), droite: lire('Right'), bas: lire('Bottom'), gauche: lire('Left') };
}

// La place libre pour les boutons : l'écran sans les barres du haut et du bas, ni les encoches, ni la marge.
function placeLibre() {
  const { largeur, hauteur } = formatDeLEcran();
  const { hautPx, basPx } = cadre();
  const bords = encoches();
  const { margePx } = reglages();
  return { largeur, hauteur, gauche: bords.gauche + margePx, droite: largeur - bords.droite - margePx, haut: hautPx + bords.haut + margePx, bas: hauteur - basPx - bords.bas - margePx };
}

function estALEcran(boite, { largeur, hauteur }) {
  return boite.x >= 0 && boite.x <= largeur && boite.y + boite.hauteur / 2 >= 0 && boite.y - boite.hauteur / 2 <= hauteur;
}

// Les boutons sous l'image (au-dessus s'il n'y a pas la place dessous), tenus dans la place libre.
// Deux rectangles (coin haut gauche x, y ; largeur l, hauteur h) se croisent.
function seCroisent(a, b) {
  return a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
}

// La rangée se pose sous la partie peinte du bâtiment, sinon au-dessus, sinon à côté : la première place qui tient dans
// l'écran sans croiser la partie peinte d'un autre bâtiment (elle prenait son toucher : V3-R2, B9 et A13). Si aucune ne
// convient, la place d'avant : dessous, ou dessus quand le bas de l'écran manque.
function placeDeLaRangee(boite, place, nombre, id) {
  const { largeurPx, hauteurPx, ecartPx, decalagePx } = reglages();
  const largeur = nombre * largeurPx + (nombre - 1) * ecartPx;
  const forme = boite.visible ?? boite;
  const milieuX = borner(forme.x - largeur / 2, place.gauche, place.droite - largeur);
  const milieuY = forme.y - hauteurPx / 2;
  const essais = [
    { x: milieuX, y: forme.y + forme.hauteur / 2 + decalagePx },
    { x: milieuX, y: forme.y - forme.hauteur / 2 - decalagePx - hauteurPx },
    { x: forme.x + forme.largeur / 2 + decalagePx, y: milieuY },
    { x: forme.x - forme.largeur / 2 - decalagePx - largeur, y: milieuY },
  ];
  const autres = formesDesAutresBatiments(id).map((f) => ({ x: f.x - f.largeur / 2, y: f.y - f.hauteur / 2, l: f.largeur, h: f.hauteur }));
  const tient = ({ x, y }) => x >= place.gauche && x + largeur <= place.droite && y >= place.haut && y + hauteurPx <= place.bas;
  const libre = essais.find((essai) => tient(essai) && !autres.some((autre) => seCroisent({ ...essai, l: largeur, h: hauteurPx }, autre)));
  if (libre) return libre;
  const dessous = boite.y + boite.hauteur / 2 + decalagePx;
  const dessus = boite.y - boite.hauteur / 2 - decalagePx - hauteurPx;
  let y = borner(dessous, place.haut, place.bas - hauteurPx);
  if (dessous + hauteurPx > place.bas && dessus >= place.haut) y = dessus;
  return { x: borner(boite.x - largeur / 2, place.gauche, place.droite - largeur), y };
}

// Suit le bâtiment à l'écran (la caméra bouge, l'écran change de taille). Tant que la ville n'est pas à l'écran, les
// boutons attendent un peu (on revient d'un intérieur) ; une fois montrés, quitter la ville les ferme.
function placer() {
  if (!ouvert) return;
  const { racine, halo, rangee } = couche;
  const boite = cadreALEcran(ouvert.id);
  if (!boite) {
    if (ouvert.vu || performance.now() - ouvert.depuis > reglages().attenteMs) fermerLesActions();
    else racine.hidden = true;
    return;
  }
  ouvert.vu = true;
  const place = placeLibre();
  racine.hidden = !estALEcran(boite, place);
  if (racine.hidden) return;
  // Le repère (phase 8, mission Paulin 5) : une ellipse plate au pied du bâtiment, visible seulement quand rien ne
  // passe devant la ville (fenêtre, combat, scène de l'histoire).
  const { facteur, margePx, aplatissement, piedPart } = reglages().halo;
  // Il suit la partie peinte du bâtiment (sa largeur, son pied), pas le carré de l'image, plus grand que lui.
  const forme = boite.visible ?? boite;
  const largeur = forme.largeur * (boite.visible ? 1 : facteur) + margePx;
  halo.hidden = Boolean(panneauOuvert()) || barresMasquees();
  halo.style.setProperty('--x', forme.x);
  halo.style.setProperty('--y', forme.y + forme.hauteur * (0.5 - (boite.visible ? aplatissement / 2 : piedPart)));
  halo.style.setProperty('--l', largeur);
  halo.style.setProperty('--h', largeur * aplatissement);
  const { x, y } = placeDeLaRangee(boite, place, rangee.children.length, ouvert.id);
  rangee.style.setProperty('--x', x);
  rangee.style.setProperty('--y', y);
}

// Deux doigts posés sur l'écran (un pincement) : les boutons et le repère s'en vont (phase 8, mission Paulin 5).
function suivreLesDoigts() {
  const doigts = new Set();
  const lever = (evenement) => doigts.delete(evenement.pointerId);
  document.addEventListener('pointerdown', (evenement) => {
    if (evenement.pointerType !== 'touch') return;
    doigts.add(evenement.pointerId);
    if (doigts.size >= 2) fermerLesActions();
  }, { capture: true });
  for (const nom of ['pointerup', 'pointercancel']) document.addEventListener(nom, lever, { capture: true });
}

// À appeler une fois, au démarrage. Les boutons et le repère partent avec : un toucher à côté ou sur un autre bâtiment,
// un intérieur, une étape du tutoriel, un combat, une attaque de nuit, la carte du monde, la page cachée, deux doigts.
export function brancherLesActions() {
  poserLesTailles();
  ecouter('batiment_touche', ({ id }) => ouvrirLesActions(id) || fermerLesActions());
  ecouter('camera_bougee', placer);
  for (const nom of ['carte_touchee', 'interieur_ouvert', 'tutoriel_etape', 'combat_commence', 'attaque_lancee', 'carte_du_monde_ouverte']) {
    ecouter(nom, fermerLesActions);
  }
  ecouter('fenetre_fermee', () => {
    if (ouvert && !panneauOuvert()) ouvert.fenetres = false;
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) fermerLesActions(); });
  suivreLesDoigts();
}
