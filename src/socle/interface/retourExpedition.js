// Rapport de retour d'expédition : quand le joueur récupère une expédition, un écran montre l'étape, l'équipe,
// la réussite, le butin et si l'étape est franchie. Plusieurs retours récupérés d'un coup tiennent dans un écran.
// Quand c'est le gérant capitaine qui récupère, rien ne s'ouvre : un message court annonce le butin.
// Tout vient des événements de la guerre : expedition_partie (équipe), expedition_revenue (réussite),
// expedition_recuperee (butin), etape_franchie.

import { ecouter, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource } from '../economie/economie.js';
import { etapesDeLaCarte, membre } from '../../guerre/guerre.js';
import { capitaineAgit } from '../../ville/ville.js';
import { creer } from './elements.js';
import { afficherMessage } from './messages.js';
import { PANNEAU_DU_RETOUR } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau, panneauOuvert } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const POURCENT = 100;
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

// Ce qu'on sait de chaque expédition en route, gardé jusqu'à son retour : { uids, reussite }.
const enRoute = new Map();
// Les retours récupérés, pas encore montrés.
let aMontrer = [];

function nomDeLEtape(numero) {
  return etapesDeLaCarte().find((e) => e.numero === numero)?.nom ?? String(numero);
}

function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => texte(ZONE, 'retour.gain', { n, nom: nomDeRessource(id) })).join(', ');
}

function ligneDuButin([id, n]) {
  return creer('li.retour-gain', {}, [
    creer('img.retour-icone', { src: new URL(ficheRessource(id).icone, RACINE_DU_DEPOT).href, alt: '' }),
    texte(ZONE, 'retour.gain', { n, nom: nomDeRessource(id) }),
  ]);
}

function carteDuRetour(retour) {
  const equipe = retour.uids.map((uid) => membre(uid)?.nom).filter(Boolean).join(', ');
  const butin = Object.entries(retour.butin);
  return creer('li.retour', {}, [
    creer('p.retour-etape', { texte: texte(ZONE, 'retour.etape', { n: retour.etape, nom: nomDeLEtape(retour.etape) }) }),
    equipe ? creer('p.retour-equipe', { texte: texte(ZONE, 'retour.equipe', { noms: equipe }) }) : null,
    retour.reussite !== null ? creer('p.retour-reussite', { texte: texte(ZONE, 'retour.reussite', { n: Math.round(retour.reussite * POURCENT) }) }) : null,
    butin.length ? creer('ul.retour-butin', {}, butin.map(ligneDuButin)) : creer('p.retour-rien', { texte: texte(ZONE, 'retour.rien') }),
    retour.franchie ? creer('p.retour-franchie', { texte: texte(ZONE, 'retour.franchie') }) : null,
  ]);
}

// Une fenêtre qui attend une réponse : « Super ! », ou toucher à côté.
function monter({ retours }, signal) {
  const ok = creer('button.bouton.retour-ok', { type: 'button', texte: texte(ZONE, 'retour.ok'), 'data-reponse': true });
  surTap(ok, fermerPanneau, signal);
  return creer('div.absence-carte.retour-carte', {}, [
    creer('h2.absence-titre', { texte: texte(ZONE, retours.length > 1 ? 'retour.titre_plusieurs' : 'retour.titre') }),
    creer('ul.retour-liste', {}, retours.map(carteDuRetour)),
    ok,
  ]);
}

// Montre les retours en attente, en un seul écran ; un écran de retour déjà ouvert est remplacé.
function montrer() {
  const retours = aMontrer;
  aMontrer = [];
  if (!retours.length) return;
  if (panneauOuvert() === PANNEAU_DU_RETOUR) fermerPanneau();
  ouvrirPanneau(PANNEAU_DU_RETOUR, { retours });
}

function retourRecupere({ id, etape, butin }) {
  const connu = enRoute.get(id) ?? { uids: [], reussite: null };
  enRoute.delete(id);
  if (capitaineAgit()) {
    if (Object.keys(butin).length) afficherMessage(ZONE, 'retour.capitaine', { butin: texteDuLot(butin) });
    return;
  }
  aMontrer.push({ etape, butin, uids: connu.uids, reussite: connu.reussite, franchie: false });
  // Récupérer tout d'un coup envoie plusieurs événements de suite : on attend la fin pour un seul écran.
  if (aMontrer.length === 1) setTimeout(montrer, 0);
}

// L'étape est franchie au moment même où son expédition est récupérée.
function etapeFranchie({ numero }) {
  const retour = aMontrer.find((r) => r.etape === numero);
  if (retour) retour.franchie = true;
}

declarerPanneau(PANNEAU_DU_RETOUR, monter);
ecouter('expedition_partie', ({ id, uids }) => enRoute.set(id, { uids: [...uids], reussite: null }));
ecouter('expedition_revenue', ({ id, reussite }) => enRoute.set(id, { ...(enRoute.get(id) ?? { uids: [] }), reussite }));
ecouter('expedition_recuperee', retourRecupere);
ecouter('etape_franchie', etapeFranchie);
