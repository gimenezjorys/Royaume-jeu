// Ce que l'économie raconte dans la fenêtre « Pendant ton absence » (phase 7, mission Paulin 3) :
// - gains : ce que chaque atelier a produit (le magasin compris, avec les matières qu'il a prises au stock) ;
//   « Tout récupérer » les fait entrer ;
// - place : ce que l'entrepôt plein a fait perdre, avec l'action « améliore-le » ;
// - monde : ce que les routes et les villages libres ont rapporté (revenuDuMonde.js, mission Romain 6), une ligne chacun ;
//   « Tout récupérer » l'encaisse ;
// - nuits : les nuits passées hors ligne, résolues au retour avant que la fenêtre s'ouvre (nuitsHorsLigne.js).
// Ce fichier est chargé par le tycoon (src/tycoon/tycoon.js), comme les nuits hors ligne : il lit l'interface et la guerre.
// Textes : data/socle/economie/textes.fr.json (absence.*) ; cible de l'entrepôt : data/socle/economie, clé horsLigne.

import { lireDonnees, texte } from '../noyau/noyau.js';
import { declarerSectionDAbsence } from '../interface/interface.js';
import { PANNEAU_DES_DEFENSES } from '../../guerre/guerre.js';
import { bilanHorsLigne, encaisserLeBilan } from './horsLigne.js';
import { resoudreLesNuitsHorsLigne } from './nuitsHorsLigne.js';
import { ficheRessource, nomDeRessource } from './ressources.js';
import { cumulerLeRevenuDuMonde, encaisserLeRevenuDuMonde, revenusDuMonde } from './revenuDuMonde.js';

const ZONE = 'socle/economie';

// « 150 blé, 12 or » (nombres entiers, sans les zéros).
function texteDuLot(lot) {
  return Object.entries(lot).filter(([, n]) => Math.floor(n) > 0).map(([id, n]) => `${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Une ligne par ressource gagnée ; la première dit aussi les matières que l'atelier a prises au stock.
function lignesDeLAtelier({ nom, gagne, pris, produit = {} }) {
  const matieres = texteDuLot(pris);
  if (!Object.keys(gagne).length) {
    return Object.entries(produit).filter(([, n]) => Math.floor(n) > 0).map(([id, n]) => ({
      texte: texte(ZONE, 'absence.gain.transforme', { batiment: nom, n: Math.floor(n), ressource: nomDeRessource(id).toLowerCase() }),
      icone: ficheRessource(id).icone,
    }));
  }
  return Object.entries(gagne).map(([id, n], rang) => ({
    texte: texte(ZONE, matieres && rang === 0 ? 'absence.gain.matieres' : 'absence.gain', { batiment: nom, n, ressource: nomDeRessource(id).toLowerCase(), matieres }),
    icone: ficheRessource(id).icone,
  }));
}

// Le bilan des gains est compté une fois par retour, ici, et relu une fois par la partie de la place perdue (calculée
// juste après).
let bilan = null;

function partieDesGains({ secondes }) {
  bilan = bilanHorsLigne(secondes);
  const actuel = bilan;
  const lignes = actuel.ateliers.flatMap(lignesDeLAtelier);
  if (!lignes.length) return null;
  return { lignes, recuperer: () => encaisserLeBilan(actuel) };
}

function partieDeLaPlace() {
  const perdu = Object.entries(bilan?.perdu ?? {});
  bilan = null;
  if (!perdu.length) return null;
  const lignes = perdu.map(([id, n]) => ({ texte: texte(ZONE, 'absence.perdu', { n, ressource: nomDeRessource(id).toLowerCase() }), icone: ficheRessource(id).icone }));
  const action = { id: 'entrepot', texte: texte(ZONE, 'absence.action.entrepot'), cible: lireDonnees(ZONE).horsLigne.cibleDeLEntrepot };
  return { lignes, actions: [action] };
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
  declarerSectionDAbsence('gains', partieDesGains);
  declarerSectionDAbsence('place', partieDeLaPlace);
  declarerSectionDAbsence('monde', partieDuMonde);
  declarerSectionDAbsence('nuits', partieDesNuits);
}
