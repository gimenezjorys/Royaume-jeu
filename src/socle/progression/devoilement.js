// Le dévoilement (V1, mission B2 ; conception §12.4 « un système à la fois ») : chaque bouton ou système de l'interface
// apparaît à son moment, jamais avant. La table est dans data/socle/progression/equilibrage.json (devoilement.systemes :
// id → { selecteur, etape }) : un système est dévoilé quand le tutoriel atteint son étape (ou est fini, ou ne se joue
// pas ici). Une fois dévoilé, il le reste (même quand on rejoue le tutoriel) ; à ce moment, l'événement systeme_devoile
// ({ id }) part : une bulle des premières rencontres (premiere.devoile.<id>) dit la phrase d'Aubin hors du guidage.
// État : etat.socle.progression.devoiles = [ids]. Une ancienne partie a tout de dévoilé (toutDevoile, migration).
// L'interface (src/socle/interface/devoilement.js) cache, sans le retirer, ce qui n'est pas dévoilé.
// V3 (mission JB1, A5) : les onglets Jour, Route, Succès et Saison des Quêtes se dévoilent après le tutoriel. Ils sont
// posés quand la fenêtre s'ouvre, après les événements que suit l'interface : ce qui apparaît pendant le tutoriel et
// n'est pas encore dévoilé reçoit ici la même classe (cacherCeQuiApparait).

import { ecouter, emettre, jeMene, lireDonnees, partieDe } from '../noyau/noyau.js';
import { etapeAtteinte } from './tutoriel.js';

const ZONE = 'socle/progression';

function systemes() {
  return lireDonnees(ZONE).devoilement.systemes;
}

function devoiles() {
  return partieDe(ZONE)?.devoiles ?? [];
}

// Une partie neuve : rien n'est encore dévoilé.
export function devoilesNeufs() {
  return [];
}

// Une ancienne partie (sans liste) : tout est dévoilé, elle ne rejoue rien.
export function toutDevoile() {
  return Object.keys(systemes());
}

// Vrai quand ce bouton ou ce système peut être à l'écran. Un id que la table ne connaît pas l'est toujours.
export function estDevoile(id) {
  const fiche = systemes()[id];
  if (!fiche || devoiles().includes(id)) return true;
  return etapeAtteinte(fiche.etape);
}

// Les systèmes de la table, avec leur sélecteur et s'ils sont dévoilés (pour l'interface).
export function systemesDeLInterface() {
  return Object.entries(systemes()).map(([id, fiche]) => ({ id, selecteur: fiche.selecteur, devoile: estDevoile(id) }));
}

// Note ce qui vient d'être dévoilé et l'annonce (là où la partie avance).
function relire() {
  const partie = partieDe(ZONE);
  if (!partie || !jeMene()) return;
  partie.devoiles ??= [];
  for (const id of Object.keys(systemes())) {
    if (partie.devoiles.includes(id) || !estDevoile(id)) continue;
    partie.devoiles.push(id);
    emettre('systeme_devoile', { id });
  }
}

// Un élément posé après coup (une fenêtre qui s'ouvre) et pas encore dévoilé est caché tout de suite. Rien à faire une
// fois tout dévoilé (le tutoriel fini).
const CLASSE = 'pas-devoile';
function cacherCeQuiApparait() {
  if (!partieDe(ZONE)) return;
  for (const [id, fiche] of Object.entries(systemes())) {
    if (estDevoile(id)) continue;
    for (const element of document.querySelectorAll(fiche.selecteur)) element.classList.add(CLASSE);
  }
}

export function brancherLeDevoilement() {
  for (const nom of ['partie_chargee', 'tutoriel_etape', 'tutoriel_termine']) ecouter(nom, relire);
  new MutationObserver(cacherCeQuiApparait).observe(document.getElementById('interface') ?? document.body, { childList: true, subtree: true });
}
