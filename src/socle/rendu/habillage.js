// L'habillage d'un intérieur, en HTML par-dessus la pièce (document §5) : en haut, la flèche retour, le nom de la pièce
// et sa consigne (quoi faire ici), Améliorer et le résumé du bâtiment (phase 8) ; le bonus de travail à la main en cours
// (sans bonus, ce que le travail apporte) ; les cases d'inventaire ; le gros bouton d'action en bas à droite, sous le
// pouce (phase 8, mission Romain 2) ; ce que le personnage porte, au-dessus de sa tête ; les bulles des visiteurs ; la
// barre d'un nettoyage. Mise en page : interieur.css. Il ne se redessine que si ce qu'il montre a changé.

import { lireDonnees, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource } from '../economie/economie.js';
import { ouvrirLAmelioration } from '../interface/interface.js';
import { adresse } from './jeu.js';

const ZONE = 'socle/rendu';
const FEUILLE_DE_STYLE = new URL('./interieur.css', import.meta.url).href;

function creer(balise, classe, contenu) {
  const element = document.createElement(balise);
  element.className = classe;
  if (contenu) element.textContent = contenu;
  return element;
}

function chargerLeStyle() {
  if (document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) return;
  const lien = creer('link', '');
  lien.rel = 'stylesheet';
  lien.href = FEUILLE_DE_STYLE;
  document.head.append(lien);
}

function iconeDe(idRessource, classe) {
  const image = creer('img', classe);
  image.src = adresse(ficheRessource(idRessource).icone);
  image.alt = nomDeRessource(idRessource);
  return image;
}

function caseDInventaire(idRessource) {
  const boite = creer('span', 'interieur-case');
  if (idRessource) boite.append(iconeDe(idRessource, 'interieur-case-icone'));
  return boite;
}

// Ce que le personnage porte : une icône et un nombre par ressource. Rien en main : la bulle se cache.
function remplirCeQuOnPorte(bulle, pile) {
  const nombres = new Map();
  for (const id of pile) nombres.set(id, (nombres.get(id) || 0) + 1);
  bulle.replaceChildren(...[...nombres].flatMap(([id, n]) => [iconeDe(id, 'interieur-porte-icone'), creer('span', 'interieur-porte-nombre', String(n))]));
  bulle.hidden = nombres.size === 0;
}

// Pose un élément sur un point de la maquette (px), sans toucher la page si rien n'a bougé.
function poserSur(element, { x, y }) {
  const place = `${x.toFixed(1)} ${y.toFixed(1)}`;
  if (element.dataset.place === place) return;
  element.dataset.place = place;
  element.style.left = `calc(${x.toFixed(1)} * var(--u))`;
  element.style.top = `calc(${y.toFixed(1)} * var(--u))`;
}

// La pastille « Toi : × 2 » montrée de force (le tutoriel de B2 s'en sert), même sans travail en cours.
let doubleMontre = false;
export function montrerLeDouble(oui = true) {
  doubleMontre = Boolean(oui);
}

// Pose l'habillage et renvoie de quoi le tenir à jour : mettreAJour({ bonus, pile, cases, action, resume, nettoyage }),
// placer({ porte }), ajouterBulle({ icone, texte }) et placerBulle(bulle, point), annoncer(texte) et fermer().
// action : { texte, possible, agir, poste, type, aller } ou null ; le bouton porte data-poste et data-type (aller : il
// emmène au poste). nettoyage : { fait, total } ou null. idBatiment : le bâtiment, pour Améliorer (null : pas de bouton).
export function ouvrirHabillage({ titre, consigne, idBatiment = null }, auRetour) {
  chargerLeStyle();
  const racine = creer('div', 'interieur-habillage');
  const retour = creer('button', 'bouton interieur-retour', '←');
  retour.type = 'button';
  retour.setAttribute('aria-label', texte(ZONE, 'interieur.retour'));
  retour.addEventListener('click', auRetour);
  const haut = creer('div', 'interieur-haut');
  haut.append(retour, creer('h2', 'interieur-titre', titre));
  if (consigne) haut.append(creer('p', 'interieur-consigne', consigne));
  const resume = creer('p', 'interieur-resume-batiment');
  resume.hidden = true;
  haut.append(resume);
  if (idBatiment) {
    const ameliorer = creer('button', 'bouton interieur-ameliorer', texte(ZONE, 'interieur.ameliorer'));
    ameliorer.type = 'button';
    ameliorer.addEventListener('click', () => ouvrirLAmelioration(idBatiment));
    haut.append(ameliorer);
  }
  const avancee = creer('div', 'interieur-nettoyage');
  const barre = creer('span', 'interieur-nettoyage-barre');
  const libelle = creer('span', 'interieur-nettoyage-texte');
  avancee.append(barre, libelle);
  avancee.hidden = true;
  const annonce = creer('p', 'interieur-annonce');
  annonce.hidden = true;
  const bonus = creer('p', 'interieur-bonus toi-double') // toi-double : la cible de l'étape voir_double du tutoriel;
  const libelleBonus = creer('span', 'interieur-bonus-texte');
  const barreBonus = creer('span', 'interieur-bonus-barre');
  bonus.append(libelleBonus, barreBonus);
  const note = creer('p', 'interieur-note', texte(ZONE, 'interieur.mains'));
  const cases = creer('div', 'interieur-pile');
  const bas = creer('div', 'interieur-bas');
  bas.append(note, cases);
  const bulle = creer('div', 'interieur-bulle');
  const action = creer('button', 'bouton interieur-action');
  action.type = 'button';
  bulle.append(action);
  bulle.hidden = true;
  const porte = creer('div', 'interieur-porte');
  porte.hidden = true;
  let agir = null;
  let signature = '';
  action.addEventListener('click', () => agir?.());
  racine.append(haut, bonus, bas, bulle, porte, avancee, annonce);
  document.getElementById('interface').append(racine);

  return {
    mettreAJour(vue) {
      agir = vue.action?.possible ? vue.action.agir : null;
      const nouvelle = JSON.stringify([vue.bonus, vue.partDuBonus, doubleMontre, vue.pile, vue.action?.texte, vue.action?.possible, vue.action?.poste, vue.resume, vue.nettoyage]);
      if (nouvelle === signature) return;
      signature = nouvelle;
      const texteDuDouble = vue.bonus || (doubleMontre ? texte(ZONE, 'interieur.bonus.double') : null);
      libelleBonus.textContent = texteDuDouble || texte(ZONE, 'interieur.bonus.astuce');
      barreBonus.hidden = !texteDuDouble;
      barreBonus.style.setProperty('--part', String(vue.bonus ? (vue.partDuBonus ?? 1) : 1));
      bonus.classList.toggle('interieur-bonus-astuce', !texteDuDouble);
      bonus.classList.toggle('interieur-bonus-pastille', Boolean(texteDuDouble));
      note.textContent = texte(ZONE, vue.pile.length ? 'interieur.mains' : 'interieur.cases');
      cases.replaceChildren(...Array.from({ length: vue.cases }, (_, i) => caseDInventaire(vue.pile[i])));
      remplirCeQuOnPorte(porte, vue.pile);
      bulle.hidden = !vue.action;
      action.textContent = vue.action?.texte || '';
      action.disabled = !vue.action?.possible;
      action.dataset.poste = vue.action?.poste || '';
      action.dataset.type = vue.action?.type || '';
      action.classList.toggle('interieur-aller', Boolean(vue.action?.aller));
      resume.hidden = !vue.resume;
      resume.textContent = vue.resume || '';
      avancee.hidden = !vue.nettoyage;
      if (vue.nettoyage) {
        barre.style.setProperty('--part', String(vue.nettoyage.total ? vue.nettoyage.fait / vue.nettoyage.total : 1));
        libelle.textContent = texte(ZONE, 'interieur.nettoyage.avancee', { fait: vue.nettoyage.fait, total: vue.nettoyage.total });
      }
    },
    // Suit la pièce à l'écran (px de la maquette) : porte { x, y } (le bas de la bulle de ce qu'on porte), ou null.
    // Le bouton d'action reste en bas à droite.
    placer(places) {
      if (places.porte) poserSur(porte, places.porte);
      porte.classList.toggle('interieur-porte-cachee', !places.porte);
    },
    // La bulle d'un visiteur (ce qu'il demande) : une icône et un texte ; elle se pose avec placerBulle.
    ajouterBulle({ icone, texte: contenu }) {
      const element = creer('div', 'interieur-visiteur-bulle');
      if (icone) {
        const image = creer('img', 'interieur-visiteur-icone');
        image.src = icone;
        image.alt = '';
        element.append(image);
      }
      element.append(creer('span', 'interieur-visiteur-texte', contenu));
      racine.append(element);
      return element;
    },
    placerBulle(element, point) {
      poserSur(element, point);
    },
    // Un message au milieu de l'écran (« Tout est propre ! »).
    annoncer(message) {
      annonce.textContent = message;
      annonce.hidden = false;
    },
    fermer: () => racine.remove(),
  };
}

// Le résumé affiché un instant après la sortie : ce que le travail à la main a fait gagner.
// (Ce qui a seulement changé de place, comme le blé mis en rayon, n'y figure pas.)
export function afficherResume(bilan) {
  const gains = Object.entries(bilan).filter(([, n]) => Math.floor(n) > 0).map(([id, n]) => texte(ZONE, 'interieur.resume.gain', {
    n: Math.floor(n), ressource: nomDeRessource(id).toLowerCase(),
  }));
  if (!gains.length) return;
  chargerLeStyle();
  const resume = creer('p', 'interieur-resume', texte(ZONE, 'interieur.resume', { gains: gains.join(', ') }));
  document.getElementById('interface').append(resume);
  setTimeout(() => resume.remove(), lireDonnees(ZONE).interieur.resumeMs);
}
