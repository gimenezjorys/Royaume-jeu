// Ce que l'économie raconte dans la fenêtre « Pendant ton absence » (phase 7, mission Paulin 3) :
// - gains : ce qui entre au stock, une pastille par ressource (V3-R1) ; « Tout récupérer » les fait entrer, avec l'or
//   du trop-plein ;
// - gains encore : l'or du trop-plein vendu seul quand l'entrepôt était plein, une ligne sous les gains, avec le bouton
//   « Améliorer » (V3-R1) ;
// - monde : ce que les routes et les villages libres ont rapporté (revenuDuMonde.js, mission Romain 6), une ligne chacun ;
//   « Tout récupérer » l'encaisse ;
// - nuits : les nuits passées hors ligne, résolues au retour avant que la fenêtre s'ouvre (nuitsHorsLigne.js).
// Ce fichier est chargé par le tycoon (src/tycoon/tycoon.js), comme les nuits hors ligne : il lit l'interface et la guerre.
// Textes : data/socle/economie/textes.fr.json (absence.*) ; cible de l'entrepôt : data/socle/economie, clé horsLigne.

import { lireDonnees, texte } from '../noyau/noyau.js';
import { creer, declarerSectionDAbsence, nombreCourt } from '../interface/interface.js';
import { PANNEAU_DES_DEFENSES } from '../../guerre/guerre.js';
import { bilanHorsLigne, encaisserLeBilan } from './horsLigne.js';
import { resoudreLesNuitsHorsLigne } from './nuitsHorsLigne.js';
import { ficheRessource, nomDeRessource } from './ressources.js';
import { cumulerLeRevenuDuMonde, encaisserLeRevenuDuMonde, revenusDuMonde } from './revenuDuMonde.js';

const ZONE = 'socle/economie';
const FEUILLE_DE_STYLE = new URL('./absence.css', import.meta.url).href;

function chargerLeStyle() {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
}

// « 150 blé, 12 or » (nombres entiers, sans les zéros).
function texteDuLot(lot) {
  return Object.entries(lot).filter(([, n]) => Math.floor(n) > 0).map(([id, n]) => `${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Les gains en une ligne de pastilles, une par ressource : « +66 212 » avec l'icône de l'or (V3-R1, F9 : la fenêtre
// tient sans défiler). Le détail par atelier est dans le bilan (bilan.ateliers).
function ligneDesGains(gagne) {
  const lot = Object.entries(gagne).filter(([, n]) => n > 0).sort(([a], [b]) => (a === 'or' ? -1 : b === 'or' ? 1 : 0))
    .map(([id, n]) => ({ icone: ficheRessource(id).icone, texte: `+${nombreCourt(n)}` }));
  return lot.length ? { lot } : null;
}

// Le bilan des gains est compté une fois par retour, ici, et relu une fois par la partie du trop-plein (calculée juste
// après) ; son or entre avec les gains (encaisserLeBilan).
let bilan = null;

function partieDesGains({ secondes }) {
  bilan = bilanHorsLigne(secondes);
  const actuel = bilan;
  const ligne = ligneDesGains(actuel.gagne);
  if (!ligne && !(actuel.tropPlein.or > 0)) return null;
  return { lignes: ligne ? [ligne] : [], recuperer: () => encaisserLeBilan(actuel) };
}

function partieDuTropPlein() {
  const or = bilan?.tropPlein?.or ?? 0;
  bilan = null;
  if (or <= 0) return null;
  const cible = lireDonnees(ZONE).horsLigne.cibleDeLEntrepot;
  const bouton = { texte: texte(ZONE, 'absence.ameliorer'), faire: () => import('../progression/progression.js').then(({ montrer }) => montrer(cible)) };
  return { lignes: [{ texte: texte(ZONE, 'absence.tropPlein', { n: nombreCourt(or) }), icone: ficheRessource('or').icone, bouton }] };
}

// Le revenu du monde : le cumul rattrape l'absence (2 jours au plus), une ligne par source (absence.monde.<source>).
function partieDuMonde({ aRattraper }) {
  cumulerLeRevenuDuMonde(aRattraper);
  const revenus = revenusDuMonde();
  if (!revenus.length) return null;
  const lignes = revenus.map(({ nom, lot }) => ({ texte: texte(ZONE, `absence.monde.${nom}`, { lot: texteDuLot(lot) }), icone: ficheRessource(Object.keys(lot)[0]).icone }));
  return { lignes, recuperer: () => encaisserLeRevenuDuMonde(revenus) };
}

// Les nuits tombées pendant la part de l'absence pas encore rattrapée : résolues maintenant, une seule fois.
function partieDesNuits({ aRattraper }) {
  const nuits = resoudreLesNuitsHorsLigne(aRattraper);
  if (nuits.nuits <= 0) return null;
  const lignes = [texte(ZONE, 'absence.nuits', { n: nuits.nuits, victoires: nuits.victoires, defaites: nuits.defaites })];
  if (texteDuLot(nuits.vol)) lignes.push(texte(ZONE, 'absence.nuits.vol', { lot: texteDuLot(nuits.vol) }));
  if (texteDuLot(nuits.butin)) lignes.push(texte(ZONE, 'absence.nuits.butin', { lot: texteDuLot(nuits.butin) }));
  const actions = nuits.defaites > 0 ? [{ id: 'defenses', texte: texte(ZONE, 'absence.action.defenses'), cible: { fenetre: PANNEAU_DES_DEFENSES } }] : [];
  return { lignes, actions };
}

// À appeler une fois (le tycoon le fait en se chargeant).
export function brancherPendantLAbsence() {
  chargerLeStyle();
  declarerSectionDAbsence('gains', partieDesGains);
  declarerSectionDAbsence('gains', partieDuTropPlein);
  declarerSectionDAbsence('monde', partieDuMonde);
  declarerSectionDAbsence('nuits', partieDesNuits);
}
