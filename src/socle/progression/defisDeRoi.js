// Les défis de roi (V1, mission Jorys B5) : après le couronnement, le règne continue avec des défis par saison, tirés dans une
// liste de data/socle/progression (clé defisDeRoi) par le numéro de la saison. V3-JB2 (F11) : trois par saison, un par
// domaine (guerre, boutique, ville). Chacun avance tout seul (des événements du jeu comptés, ou le stock regardé), se réclame
// dans l'onglet Saison ; fini mais pas réclamé, il est donné d'office à la fin de la saison : rien n'est jamais perdu. Il
// rapporte son lot et de la renommée.
// État : etat.socle.progression.defi = { saison, defis: [{ id, avance, atteint, reclame }] }. Une ancienne partie (un seul
// défi : { saison, avance, atteint, reclame }) garde le sien à la place de son domaine. Événement émis : defi_de_roi_reclame.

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
  return { saison: null, defis: [] };
}

function reglages() {
  return lireDonnees(ZONE).defisDeRoi;
}

function liste() {
  return reglages().liste;
}

function ficheDe(id) {
  return liste().find((fiche) => fiche.id === id) || null;
}

// Les ids des défis d'une saison : un par domaine, les fiches du domaine tirées par le numéro de la saison.
function idsDeLaSaison(numero) {
  return reglages().domaines.map((domaine) => {
    const fiches = liste().filter((fiche) => fiche.domaine === domaine);
    return fiches.length ? fiches[numero % fiches.length].id : null;
  }).filter(Boolean);
}

function defiVierge(id) {
  return { id, avance: 0, atteint: false, reclame: false };
}

// Une ancienne partie avait un seul défi (avance, atteint, reclame à la racine, fiche liste[saison % 6]) : il prend la place
// du défi de son domaine, avec son avancée ; les deux autres commencent. La forme est reconnue, rien ne change au second passage.
function migrerLeDefi(defi) {
  if (Array.isArray(defi.defis) && !('avance' in defi)) return;
  const { saison, avance = 0, atteint = false, reclame = false } = defi;
  const defis = saison === null ? [] : idsDeLaSaison(saison).map(defiVierge);
  const ancienne = saison === null ? null : ficheDe(['etoiles', 'nuits', 'or', 'combats', 'nuits_dures', 'grand_tresor'][saison % 6]);
  const place = ancienne ? defis.findIndex((d) => ficheDe(d.id).domaine === ancienne.domaine) : -1;
  if (place >= 0) defis[place] = { id: ancienne.id, avance, atteint, reclame };
  for (const cle of ['avance', 'atteint', 'reclame']) delete defi[cle];
  defi.defis = defis;
}

function etat() {
  const defi = partieDe(ZONE).defi;
  migrerLeDefi(defi);
  return defi;
}

// Les défis de la saison en cours avec leur fiche : [{ fiche, defi }] ; vide avant le couronnement.
function defisEnCours() {
  if (!estCouronne() || etat().saison === null) return [];
  return etat().defis.map((defi) => ({ fiche: ficheDe(defi.id), defi })).filter(({ fiche }) => fiche);
}

// Où en est un défi : l'avancée comptée (événements), ou la quantité en stock.
function avancee(fiche, defi) {
  if (defi.atteint) return fiche.cible;
  return Math.min(fiche.cible, fiche.mesure === 'stock' ? quantite(fiche.ressource) : defi.avance);
}

function nombreEcrit(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_INSECABLE);
}

function aAfficher({ fiche, defi }) {
  const fait = avancee(fiche, defi);
  return {
    id: fiche.id,
    domaine: fiche.domaine,
    genre: fiche.genre,
    titre: texte(ZONE, `defi.${fiche.id}.titre`, { n: nombreEcrit(fiche.cible) }),
    note: texte(ZONE, `defi.${fiche.id}.note`),
    avance: fait,
    cible: fiche.cible,
    recompense: fiche.recompense,
    etat: defi.reclame ? 'recu' : fait >= fiche.cible ? 'pret' : 'en_cours',
  };
}

// Les défis de la saison, prêts à afficher : [{ id, domaine, genre, titre, note, avance, cible, recompense, etat
// ('en_cours', 'pret', 'recu') }], vide avant le couronnement.
export function defisDuRoi() {
  return defisEnCours().map(aAfficher);
}

// Le défi à montrer seul (onglet Saison, bandeau) : celui à réclamer, sinon le premier en cours, sinon le dernier reçu ; ou null.
export function defiDuRoi() {
  const defis = defisDuRoi();
  return defis.find((d) => d.etat === 'pret') || defis.find((d) => d.etat === 'en_cours') || defis[defis.length - 1] || null;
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

// Un défi est noté atteint dès qu'il l'est (même si le stock baisse ensuite) : il pourra se réclamer, ou être donné d'office.
function noterSiAtteint() {
  if (!jeMene()) return;
  for (const { fiche, defi } of defisEnCours()) {
    if (!defi.atteint && !defi.reclame && avancee(fiche, defi) >= fiche.cible) defi.atteint = true;
  }
}

function compter(nom, donnees = {}) {
  if (!jeMene()) return;
  for (const { fiche, defi } of defisEnCours()) {
    if (defi.reclame || fiche.mesure !== 'evenement' || fiche.evenement !== nom) continue;
    if (fiche.si && !Object.entries(fiche.si).every(([cle, valeur]) => donnees[cle] === valeur)) continue;
    // compte variation (V2 FIN, décision de Jorys) : ce qui a été gagné pendant la saison (ressource_changee positive), pas le stock.
    const pas = { etoiles: () => Math.max(0, (donnees.etoiles ?? 0) - (donnees.avant ?? 0)), variation: () => Math.max(0, donnees.variation ?? 0) }[fiche.compte];
    defi.avance += pas ? pas() : (fiche.pas ?? 1);
  }
  noterSiAtteint();
}

function verser({ fiche, defi }, daoffice) {
  defi.reclame = true;
  const recompense = donnerLeLot(fiche.recompense);
  gagnerDeLaRenommee(lireDonnees(ZONE).renommee.bareme.defi, 'defi');
  emettre('defi_de_roi_reclame', { id: fiche.id, recompense, daoffice });
  return recompense;
}

// Réclame un défi atteint (id donné, ou le premier prêt). Renvoie le lot reçu, ou null.
function reclamerLeDefiIci(id = null) {
  noterSiAtteint();
  const pret = defisEnCours().find(({ fiche, defi }) => defi.atteint && !defi.reclame && (id === null || fiche.id === id));
  return pret ? verser(pret, false) : null;
}

// Une nouvelle saison (ou le couronnement) : les défis finis de la précédente sont donnés d'office, puis les nouveaux commencent.
function suivreLaSaison() {
  if (!jeMene() || !estCouronne() || etat().saison === numeroDeLaSaison()) return;
  noterSiAtteint();
  for (const enCours of defisEnCours()) if (enCours.defi.atteint && !enCours.defi.reclame) verser(enCours, true);
  Object.assign(etat(), { saison: numeroDeLaSaison(), defis: idsDeLaSaison(numeroDeLaSaison()).map(defiVierge) });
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
