// La dynastie (demandée par le propriétaire du compte le 30 nov. 2026 ; idée « dynastie » de journal/demandes.md).
// Un roi couronné peut fonder une dynastie : son royaume reste gardé tel quel dans son emplacement (rien n'est perdu, il
// peut y rejouer), et un héritage attend sur le téléphone. La prochaine partie neuve lancée depuis l'accueil le reçoit :
// la génération suivante, un bonus de production pour toujours (parGeneration par génération, jusqu'à max) et un lot de
// départ (gemmes, accélérateurs, coffre : rien que le stock de départ refuserait).
// - Dans la partie : etat.socle.progression.dynastie = { generation (1 sans héritage), ancetre (nom du royaume d'avant, ou
//   null), fondee (ce roi a déjà transmis) }.
// - Sur le téléphone, hors de la partie : la clé heritage (stockage du noyau), { generation, ancetre }, retirée quand une
//   partie neuve la prend. Une partie commune ne fonde ni ne reçoit (elle n'a pas un seul roi).
// Réglages : data/socle/progression, clé dynastie ; textes : dynastie.*.

import { ecouter, emettre, jeMene, lireDonnees, nomDuRoyaume, partieCommune, partieDe, texte } from '../noyau/noyau.js';
import { ecrireStockage, effacerStockage, lireStockage } from '../noyau/stockage.js';
import { declarerFacteurDeProduction } from '../economie/economie.js';
import { afficherMessage } from '../interface/interface.js';
import { estCouronne } from './couronnement.js';
import { donnerLeLot } from './recompenses.js';

const ZONE = 'socle/progression';

export function dynastieNeuve() {
  return { generation: 1, ancetre: null, fondee: false };
}

function reglages() {
  return lireDonnees(ZONE).dynastie;
}

function etat() {
  const partie = partieDe(ZONE);
  if (!partie.dynastie) partie.dynastie = dynastieNeuve();
  return partie.dynastie;
}

function heritageEnAttente() {
  try {
    return JSON.parse(lireStockage(reglages().cle) ?? 'null');
  } catch {
    return null;
  }
}

// Le bonus de production d'une génération : rien à la première, parGeneration de plus à chaque suivante, jusqu'à max.
export function bonusDeLaGeneration(generation = etat().generation) {
  const { parGeneration, max } = reglages().production;
  return Math.min(max, Math.max(0, generation - 1) * parGeneration);
}

// Ce que la salle des trophées montre : { generation, ancetre, bonus (part), etat, suivante: { generation, bonus, lot } }
// avec etat 'ferme' (pas encore roi), 'pret' (il peut fonder), 'transmis' (l'héritage attend une partie neuve),
// 'fondee' (déjà transmis et pris), 'commune' (partie commune).
export function dynastie() {
  const { generation, ancetre, fondee } = etat();
  const attente = heritageEnAttente();
  let etape = 'ferme';
  if (partieCommune()) etape = 'commune';
  else if (fondee) etape = attente ? 'transmis' : 'fondee';
  else if (estCouronne()) etape = 'pret';
  return { generation, ancetre, bonus: bonusDeLaGeneration(generation), etat: etape, suivante: { generation: generation + 1, bonus: bonusDeLaGeneration(generation + 1), lot: reglages().lot } };
}

// Fonde la dynastie : l'héritage est posé sur le téléphone, ce royaume est marqué. Renvoie faux si ce n'est pas possible.
export function fonderLaDynastie() {
  if (dynastie().etat !== 'pret' || !jeMene()) return false;
  ecrireStockage(reglages().cle, JSON.stringify({ generation: etat().generation + 1, ancetre: nomDuRoyaume() || texte(ZONE, 'dynastie.sans_nom') }));
  etat().fondee = true;
  emettre('dynastie_fondee', { generation: etat().generation + 1 });
  return true;
}

// Une partie neuve en solo prend l'héritage qui attend : sa génération, son ancêtre, son lot de départ.
function recevoirLHeritage({ nouvelle } = {}) {
  if (!nouvelle || !jeMene() || partieCommune()) return;
  const heritage = heritageEnAttente();
  if (!heritage?.generation) return;
  effacerStockage(reglages().cle);
  Object.assign(etat(), { generation: heritage.generation, ancetre: heritage.ancetre ?? null, fondee: false });
  const lot = donnerLeLot(reglages().lot);
  emettre('heritage_recu', { generation: heritage.generation, lot });
  afficherMessage(ZONE, 'dynastie.recu', { n: heritage.generation, ancetre: heritage.ancetre, p: Math.round(bonusDeLaGeneration(heritage.generation) * 100) });
}

export function brancherLaDynastie() {
  // Avant qu'une partie soit chargée, il n'y a pas de génération : facteur 1.
  declarerFacteurDeProduction(() => 1 + bonusDeLaGeneration(partieDe(ZONE)?.dynastie?.generation ?? 1));
  ecouter('partie_chargee', recevoirLHeritage);
}
