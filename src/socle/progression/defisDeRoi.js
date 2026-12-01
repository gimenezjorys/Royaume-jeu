// Les défis de roi (V1, mission Jorys B5) : après le couronnement, le règne continue avec un défi par saison, tiré dans une
// liste de data/socle/progression (clé defisDeRoi : libérer, tenir, amasser) par le numéro de la saison. Il avance tout seul
// (des événements du jeu comptés, ou le stock regardé), se réclame dans l'onglet Saison ; fini mais pas réclamé, il est donné
// d'office à la fin de la saison : rien n'est jamais perdu. Il rapporte son lot et de la renommée.
// État : etat.socle.progression.defi = { saison, avance, atteint, reclame }. Événement émis : defi_de_roi_reclame.

import { ecouter, emettre, jeMene, lireDonnees, partieDe, surChaqueTic, texte } from '../noyau/noyau.js';
import { declarerUnGeste, faireUnGeste } from '../effets/gestes.js';
import { quantite } from '../economie/economie.js';
import { estCouronne } from './couronnement.js';
import { donnerLeLot } from './recompenses.js';
import { gagnerDeLaRenommee } from './renommee.js';
import { numeroDeLaSaison } from './saisons.js';

const ZONE = 'socle/progression';
const ESPACE_INSECABLE = ' ';

export function defiNeuf() {
  return { saison: null, avance: 0, atteint: false, reclame: false };
}

function liste() {
  return lireDonnees(ZONE).defisDeRoi.liste;
}

function etat() {
  return partieDe(ZONE).defi;
}

// La fiche du défi de la saison en cours, ou null (pas couronné, ou pas encore commencé).
function ficheDuDefi() {
  if (!estCouronne() || etat().saison === null) return null;
  return liste()[etat().saison % liste().length];
}

// Où en est le défi : l'avancée comptée (événements), ou la quantité en stock.
function avancee(fiche) {
  if (etat().atteint) return fiche.cible;
  return Math.min(fiche.cible, fiche.mesure === 'stock' ? quantite(fiche.ressource) : etat().avance);
}

function nombreEcrit(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_INSECABLE);
}

// Le défi du moment, prêt à afficher : { id, genre, titre, note, avance, cible, recompense, etat ('en_cours', 'pret', 'recu') },
// ou null avant le couronnement.
export function defiDuRoi() {
  const fiche = ficheDuDefi();
  if (!fiche) return null;
  const fait = avancee(fiche);
  return {
    id: fiche.id,
    genre: fiche.genre,
    titre: texte(ZONE, `defi.${fiche.id}.titre`, { n: nombreEcrit(fiche.cible) }),
    note: texte(ZONE, `defi.${fiche.id}.note`),
    avance: fait,
    cible: fiche.cible,
    recompense: fiche.recompense,
    etat: etat().reclame ? 'recu' : fait >= fiche.cible ? 'pret' : 'en_cours',
  };
}

// Le but du bandeau du haut pour un Roi : son défi tant qu'il n'est pas réclamé (de la forme de objectifEnCours()).
export function butDuDefi() {
  const defi = defiDuRoi();
  if (!defi || defi.etat === 'recu') return null;
  return {
    id: 'defi', chapitre: null, titreDuChapitre: '', texte: texte(ZONE, 'defi.but', { titre: defi.titre }), note: texte(ZONE, 'defi.but.note'),
    avancee: defi.avance, cible: defi.cible, recompense: defi.recompense, icone: lireDonnees(ZONE).carnets.icone, montrer: { fenetre: 'quetes', onglet: 'saison' },
  };
}

// Le défi est noté atteint dès qu'il l'est (même si le stock baisse ensuite) : il pourra se réclamer, ou être donné d'office.
function noterSiAtteint() {
  const fiche = ficheDuDefi();
  if (!jeMene() || !fiche || etat().atteint || etat().reclame) return;
  if (avancee(fiche) >= fiche.cible) etat().atteint = true;
}

function compter(nom, donnees = {}) {
  const fiche = ficheDuDefi();
  if (!jeMene() || !fiche || etat().reclame || fiche.mesure !== 'evenement' || fiche.evenement !== nom) return;
  if (fiche.si && !Object.entries(fiche.si).every(([cle, valeur]) => donnees[cle] === valeur)) return;
  // compte variation (V2 FIN, décision de Jorys) : ce qui a été gagné pendant la saison (ressource_changee positive), pas le stock.
  const pas = { etoiles: () => Math.max(0, (donnees.etoiles ?? 0) - (donnees.avant ?? 0)), variation: () => Math.max(0, donnees.variation ?? 0) }[fiche.compte];
  etat().avance += pas ? pas() : (fiche.pas ?? 1);
  noterSiAtteint();
}

function verser(daoffice) {
  const fiche = ficheDuDefi();
  etat().reclame = true;
  const recompense = donnerLeLot(fiche.recompense);
  gagnerDeLaRenommee(lireDonnees(ZONE).renommee.bareme.defi, 'defi');
  emettre('defi_de_roi_reclame', { id: fiche.id, recompense, daoffice });
  return recompense;
}

function reclamerLeDefiIci() {
  noterSiAtteint();
  if (!ficheDuDefi() || !etat().atteint || etat().reclame) return null;
  return verser(false);
}

// Une nouvelle saison (ou le couronnement) : le défi fini de la précédente est donné d'office, puis le nouveau commence.
function suivreLaSaison() {
  if (!jeMene() || !estCouronne() || etat().saison === numeroDeLaSaison()) return;
  noterSiAtteint();
  if (ficheDuDefi() && etat().atteint && !etat().reclame) verser(true);
  Object.assign(etat(), { saison: numeroDeLaSaison(), avance: 0, atteint: false, reclame: false });
}

// Partie commune : la réclamation passe par agir (une seule fois pour tous), comme les paliers de la saison.
export function reclamerLeDefi(...args) {
  return faireUnGeste('progression.defiDeRoi', ...args);
}
declarerUnGeste('progression.defiDeRoi', reclamerLeDefiIci, { raison: () => texte(ZONE, 'commune.refus.recompense') });

// À appeler une fois (progression.js le fait en se chargeant).
export function brancherLesDefis() {
  const evenements = new Set(liste().filter((fiche) => fiche.mesure === 'evenement').map((fiche) => fiche.evenement));
  for (const nom of evenements) ecouter(nom, (donnees) => compter(nom, donnees));
  for (const nom of ['partie_chargee', 'saison_commencee', 'couronnement']) ecouter(nom, suivreLaSaison);
  surChaqueTic(noterSiAtteint);
}
