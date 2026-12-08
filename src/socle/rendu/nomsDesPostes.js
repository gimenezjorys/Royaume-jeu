// Les noms posés dans une pièce (V3, mission R2 : B5, A15, D12) : le nom de chaque poste, celui de la case d'attente, et
// sur une dalle le nom du poste à acheter avec son prix. En HTML, dans la police et à la taille de l'interface
// (interieur.css, .interieur-nom), par-dessus la pièce que dessine Phaser.
// Chaque nom suit la caméra et cherche sa place : sous son poste d'abord, puis plus bas, à côté ou au-dessus ; jamais sur
// un autre nom, ni sous l'interface (barre du haut, titre et consigne de la pièce, cases, bouton d'action, mentor) ; il
// reste dans l'écran ; sans place, il se cache. Un nom sur lequel passe le personnage ou un visiteur s'efface presque.
// Réglages : data/socle/rendu/equilibrage.json, clé interieur.noms.

import { lireDonnees } from '../noyau/noyau.js';
import { ecran } from './format.js';

const ZONE = 'socle/rendu';

function reglages() {
  return lireDonnees(ZONE).interieur.noms;
}

function creer(balise, classe, contenu) {
  const element = document.createElement(balise);
  element.className = classe;
  if (contenu) element.textContent = contenu;
  return element;
}

const seCroisent = (a, b) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
const borner = (valeur, min, max) => Math.max(min, Math.min(max, valeur));

// Une boîte de la page (px) en px de la maquette, comptée depuis le coin de l'interface.
function enMaquette(rect, base, u, marge = 0) {
  return { x: (rect.left - base.left) / u - marge, y: (rect.top - base.top) / u - marge, l: rect.width / u + 2 * marge, h: rect.height / u + 2 * marge };
}

// Ce que l'interface pose par-dessus une scène, en boîtes (px de la maquette, élargies de marge) : les enfants visibles
// de #interface et ceux de l'habillage d'une pièce, sauf les couches qui couvrent l'écran. Les noms de la ville
// (etiquettes.js) s'en servent aussi.
export function boitesDeLInterface(marge = 0) {
  const interface_ = document.getElementById('interface');
  if (!interface_) return [];
  const base = interface_.getBoundingClientRect();
  const { largeur, hauteur } = ecran();
  const u = base.height / hauteur;
  if (!(u > 0)) return [];
  const boites = [];
  // Un élément sans taille ou qui couvre l'écran (une couche) compte par ses enfants, sur deux niveaux au plus.
  const lire = (element, niveau) => {
    const rect = element.getBoundingClientRect();
    const boite = enMaquette(rect, base, u, marge);
    const petit = rect.width > 0 && rect.height > 0 && boite.l * boite.h < largeur * hauteur * 0.5;
    if (petit) boites.push(boite);
    else if (niveau < 2 && getComputedStyle(element).display !== 'none') for (const enfant of element.children) lire(enfant, niveau + 1);
  };
  // Les noms eux-mêmes et la couche des sensations (halos, chiffres qui volent) ne gênent pas.
  for (const element of interface_.children) if (!element.matches('.interieur-noms, .sensations')) lire(element, 0);
  return boites;
}

// Les noms d'une pièce : un seul registre par scène, créé au premier nom posé, retiré quand la scène se ferme.
// ajouter(point, nom, { prix }) : point du monde (le haut du nom, centré) ; renvoie { setVisible(oui), changer(nom, prix),
// retirer() }.
export function nomsDeLaPiece(scene) {
  if (scene.nomsDesPostes) return scene.nomsDesPostes;
  const couche = creer('div', 'interieur-noms');
  document.getElementById('interface').prepend(couche);
  const noms = [];
  let mesure = null;
  let depuis = -Infinity;

  function remplir(nom, contenu, prix) {
    const texte = creer('span', 'interieur-nom-texte', contenu);
    nom.element.replaceChildren(...[texte, prix ? creer('span', 'interieur-nom-prix', prix) : null].filter(Boolean));
    depuis = -Infinity;
  }

  function ajouter(point, contenu, { prix = null } = {}) {
    const nom = { element: creer('p', 'interieur-nom'), point, visible: true, largeur: 0, hauteur: 0 };
    nom.setVisible = (oui) => { nom.visible = Boolean(oui); return nom; };
    nom.changer = (autre, autrePrix = null) => remplir(nom, autre, autrePrix);
    nom.retirer = () => { nom.element.remove(); noms.splice(noms.indexOf(nom), 1); };
    remplir(nom, contenu, prix);
    couche.append(nom.element);
    noms.push(nom);
    return nom;
  }

  // Les tailles des noms et les obstacles, relus au plus toutes les rafraichissementMs (la page se mesure, c'est cher).
  function mesurer() {
    const r = reglages();
    const base = document.getElementById('interface').getBoundingClientRect();
    const u = base.height / ecran().hauteur;
    for (const nom of noms) {
      nom.largeur = nom.element.offsetWidth / u;
      nom.hauteur = nom.element.offsetHeight / u;
    }
    return { obstacles: boitesDeLInterface(r.ecartPx), u };
  }

  // Le personnage et les visiteurs, en boîtes de l'écran.
  function corps() {
    const marcheurs = [scene.joueur, ...(scene.visiteurs ?? [])].filter((m) => m?.image?.active);
    return marcheurs.map(({ image }) => {
      const b = image.getBounds();
      const a = scene.versLEcran(b.x, b.y);
      const z = scene.versLEcran(b.right, b.bottom);
      return { x: a.x, y: a.y, l: z.x - a.x, h: z.y - a.y };
    });
  }

  function placer() {
    if (!noms.length || !scene.versLEcran) return;
    const r = reglages();
    const maintenant = performance.now();
    if (!mesure || maintenant - depuis >= r.rafraichissementMs) {
      mesure = mesurer();
      depuis = maintenant;
    }
    const { largeur: largeurEcran, hauteur: hauteurEcran } = ecran();
    const pris = [...mesure.obstacles];
    const sous = corps();
    const ordre = [...noms].sort((a, b) => a.point.y - b.point.y || a.point.x - b.point.x);
    for (const nom of ordre) {
      const boite = nom.visible ? chercherLaPlace(nom, pris, r, largeurEcran, hauteurEcran) : null;
      nom.element.hidden = !boite;
      if (!boite) continue;
      pris.push({ x: boite.x - r.ecartPx, y: boite.y - r.ecartPx, l: boite.l + 2 * r.ecartPx, h: boite.h + 2 * r.ecartPx });
      const place = `${boite.x.toFixed(1)} ${boite.y.toFixed(1)}`;
      if (nom.element.dataset.place !== place) {
        nom.element.dataset.place = place;
        nom.element.style.left = `calc(${boite.x.toFixed(1)} * var(--u))`;
        nom.element.style.top = `calc(${boite.y.toFixed(1)} * var(--u))`;
      }
      nom.element.classList.toggle('interieur-nom-sous', sous.some((c) => seCroisent(c, boite)));
    }
  }

  // La première place libre parmi : sous le poste, plus bas, à gauche, à droite, encore plus bas, au-dessus.
  function chercherLaPlace(nom, pris, r, largeurEcran, hauteurEcran) {
    const p = scene.versLEcran(nom.point.x, nom.point.y);
    const l = nom.largeur;
    const h = nom.hauteur;
    const pas = h + r.ecartPx;
    const essais = [[0, 0], [0, pas], [-(l / 2 + r.ecartPx), 0], [l / 2 + r.ecartPx, 0], [0, 2 * pas], [0, -pas]];
    for (const [dx, dy] of essais) {
      const x = borner(p.x + dx - l / 2, r.margeBordPx, largeurEcran - r.margeBordPx - l);
      const y = p.y + dy;
      if (y < r.margeBordPx || y + h > hauteurEcran - r.margeBordPx) continue;
      const boite = { x, y, l, h };
      if (!pris.some((autre) => seCroisent(autre, boite))) return boite;
    }
    return null;
  }

  scene.events.on('postupdate', placer);
  scene.events.once('shutdown', () => {
    scene.events.off('postupdate', placer);
    couche.remove();
    noms.length = 0;
    scene.nomsDesPostes = null;
  });
  scene.nomsDesPostes = { ajouter, placer };
  return scene.nomsDesPostes;
}
