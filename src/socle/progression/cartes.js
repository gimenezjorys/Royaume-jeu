// Les cartes de quête (phase 7, mission Jorys 5) : un seul composant pour les quêtes du jour, les paliers de la route
// du royaume et ceux de la saison. Une carte : une icône (ou son rang dans une pastille), un titre, une barre de
// progression, la récompense en icônes, puis ses actions (Réclamer, Changer, Montrer) ou son état écrit (Reçu).
// Le lot en icônes et la barre servent aussi au bandeau de l'objectif (socle/interface).
// Phase 8 (mission Jorys 6) : un lot peut donner des accélérateurs (clé accelerateur_<minutes>, recompenses.js), montrés
// avec l'icône des accélérateurs de socle/economie et « +1 × 5 min » ; une carte peut se passer de barre (route) et porter
// l'id de ce qu'elle montre (data-carte), pour que le panneau s'ouvre dessus.
// Style : quetes.css, chargé au premier besoin.

import { lireDonnees, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource } from '../economie/economie.js';
import { creer } from '../interface/interface.js';
import { imageDe } from '../effets/effets.js';
import { minutesDeLAccelerateur, rareteDuCoffre } from './recompenses.js';

const ZONE = 'socle/progression';
const MINUTES_PAR_HEURE = 60;
const FEUILLE_DE_STYLE = new URL('./quetes.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

// Le parent qui fait défiler cet élément sur un axe ('y' ou 'x'), jusqu'à l'écran du jeu exclu ; null s'il n'y en a pas.
function listeQuiDefile(element, axe) {
  for (let parent = element.parentElement; parent && parent.id !== 'ecran'; parent = parent.parentElement) {
    const debord = getComputedStyle(parent)[axe === 'y' ? 'overflowY' : 'overflowX'];
    if (debord === 'auto' || debord === 'scroll') return parent;
  }
  return null;
}

function decaler(element, axe, place) {
  const liste = listeQuiDefile(element, axe);
  if (!place || !liste) return;
  const cadre = element.getBoundingClientRect();
  const vue = liste.getBoundingClientRect();
  const [debut, fin, vueDebut, vueFin] = axe === 'y' ? [cadre.top, cadre.bottom, vue.top, vue.bottom] : [cadre.left, cadre.right, vue.left, vue.right];
  let ecart = 0;
  if (place === 'centre') ecart = (debut + fin - vueDebut - vueFin) / 2;
  else if (debut < vueDebut) ecart = debut - vueDebut;
  else if (fin > vueFin) ecart = fin - vueFin;
  if (axe === 'y') liste.scrollTop += ecart;
  else liste.scrollLeft += ecart;
}

// Amène une carte à la vue de la liste qui la fait défiler : au milieu ('centre') ou au bord le plus proche ('proche'),
// sur chaque axe (null : pas sur cet axe). Seule la liste défile : l'écran du jeu (#ecran) jamais (scrollIntoView le
// décalait de 5 px jusqu'au rechargement, pré-test de fin de phase 8).
export function amenerALaVue(element, { vertical = 'proche', horizontal = null } = {}) {
  if (!element?.isConnected) return;
  decaler(element, 'y', vertical);
  decaler(element, 'x', horizontal);
}

export function chargerLeStyleDesQuetes() {
  if (document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) return;
  document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
}

// Les chemins des données partent de la racine du dépôt, quelle que soit la page ouverte.
export function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

// « 5 min », « 1 h » : la durée d'un accélérateur.
export function dureeDeLAccelerateur(minutes) {
  return minutes >= MINUTES_PAR_HEURE && minutes % MINUTES_PAR_HEURE === 0
    ? texte(ZONE, 'accelerateur.heures', { h: minutes / MINUTES_PAR_HEURE })
    : texte(ZONE, 'accelerateur.minutes', { m: minutes });
}

// Un coffre de la taverne dans un lot (coffre_<rareté>, mission B5) : l'image du registre (coffre-<rareté>), ou un nom écrit.
function elementDuCoffre(rarete, nombre) {
  const nom = texte('ville', `coffres.${rarete}`);
  const chemin = imageDe(`coffre-${rarete}`);
  return creer('span.lot-element.lot-coffre', { title: nom }, [
    chemin ? creer('img.lot-icone', { src: adresse(chemin), alt: nom }) : creer('span.lot-nom', { texte: nom }),
    creer('span.lot-nombre', { texte: texte(ZONE, 'recompense.nombre', { n: Math.floor(nombre) }) }),
  ]);
}

function elementDuLot(id, nombre) {
  const rarete = rareteDuCoffre(id);
  if (rarete !== null) return elementDuCoffre(rarete, nombre);
  const minutes = minutesDeLAccelerateur(id);
  if (minutes !== null) {
    const nom = texte(ZONE, 'accelerateur.nom', { duree: dureeDeLAccelerateur(minutes) });
    return creer('span.lot-element.lot-accelerateur', { title: nom }, [
      creer('img.lot-icone', { src: adresse(lireDonnees('socle/economie').accelerateurs.icone), alt: nom }),
      creer('span.lot-nombre', { texte: texte(ZONE, 'recompense.accelerateur', { n: Math.floor(nombre), duree: dureeDeLAccelerateur(minutes) }) }),
    ]);
  }
  return creer('span.lot-element', { title: nomDeRessource(id) }, [
    creer('img.lot-icone', { src: adresse(ficheRessource(id).icone), alt: nomDeRessource(id) }),
    creer('span.lot-nombre', { texte: texte(ZONE, 'recompense.nombre', { n: Math.floor(nombre) }) }),
  ]);
}

// Un lot en icônes : pour chaque ressource, son icône et « +40 » ; pour un accélérateur, « +1 × 5 min ».
export function lotEnIcones(lot) {
  chargerLeStyleDesQuetes();
  return creer('span.lot', {}, Object.entries(lot || {}).map(([id, nombre]) => elementDuLot(id, nombre)));
}

// Une barre de progression : fait sur cible, avec « 1 / 3 » écrit dessus (ou le libellé donné).
export function barreDeProgression(fait, cible, libelle = texte(ZONE, 'quete.avancee', { fait: Math.floor(fait), cible })) {
  chargerLeStyleDesQuetes();
  const part = cible > 0 ? Math.max(0, Math.min(1, fait / cible)) : 1;
  return creer('span.progres', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': cible, 'aria-valuenow': Math.floor(Math.min(fait, cible)) }, [
    creer('span.progres-plein', { style: `width: ${Math.round(part * 100)}%` }),
    creer('span.progres-texte', { texte: libelle }),
  ]);
}

// L'état d'une carte dans les classes communes des fenêtres (V4-J6, fenetre.css).
const ETAT_COMMUN = { prete: '.prete', recue: '.passee', verrouillee: '.fermee' };

// Une carte de quête.
// icone : chemin d'une image, ou rang : un numéro dessiné dans une pastille (paliers) ; titre ; fait, cible et libelle
// pour la barre (barre : faux, pas de barre) ; recompense : le lot ; etat : 'en_cours', 'prete', 'recue' ou 'verrouillee' ;
// actions : boutons ou état écrit ; enColonne : la carte est haute et étroite (piste de la route) ; id : ce qu'elle montre
// (data-carte) ; note : une phrase sous le titre.
export function carteDeQuete({ balise = 'li', icone = null, rang = null, titre, fait, cible, libelle, barre = true, recompense, etat, actions = [], enColonne = false, id = null, note = null }) {
  chargerLeStyleDesQuetes();
  const tete = icone ? creer('img.carte-icone', { src: adresse(icone), alt: '' }) : creer('span.carte-rang', { texte: rang === null ? '' : String(rang) });
  const attributs = id ? { 'data-carte': id } : {};
  return creer(`${balise}.fenetre-carte.carte-quete.carte-${etat}${ETAT_COMMUN[etat] ?? ''}${enColonne ? '.carte-colonne' : ''}`, attributs, [
    tete,
    creer('div.carte-corps', {}, [
      creer('span.carte-titre', { texte: titre }),
      note ? creer('span.carte-note', { texte: note }) : null,
      barre ? barreDeProgression(fait, cible, libelle) : null,
      lotEnIcones(recompense),
    ]),
    creer('div.carte-actions', {}, actions),
  ]);
}

// L'état écrit d'une carte qui n'a plus de bouton (« Reçu », « Encore 3 »).
export function etatEcrit(contenu) {
  return creer('span.carte-etat', { texte: contenu });
}
