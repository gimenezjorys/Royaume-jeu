// Les décorations de la ville (V3-PA8, conception §3.15) : fontaine, statue, jardin… Chacune se gagne une fois en
// jouant (condition de sa fiche : niveau du manoir, demandes satisfaites, villages libérés, paliers de saison), se pose
// en mode « Aménager » sur un emplacement de décoration (data/socle/rendu, clé ville.amenagement.decorations), se
// déplace et se range. Posée, elle ajoute un peu de bonheur, plafonné (bonheurMax).
// État : etat.ville.decorations = { gagnees: [id], posees: { idPlace: id }, compteurs: { villages, paliers } }.
// Fiches et chiffres : data/ville/equilibrage.json, clé decorations ; noms : decoration.<id>.nom.

import { ecouter, emettre, gesteCommun, jeMene, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { niveauDe } from './batiments.js';
import { nombreDeDemandesSatisfaites } from './demandes.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).decorations;
}

export function decorationsDeDepart() {
  return { gagnees: [], posees: {}, compteurs: { villages: 0, paliers: 0 } };
}

function etat() {
  const partie = partieDe(ZONE);
  if (!partie.decorations) partie.decorations = decorationsDeDepart();
  return partie.decorations;
}

function fiche(id) {
  return reglages().liste.find((f) => f.id === id) ?? null;
}

// Les emplacements de décoration de la carte, dans les deux dispositions (portrait et paysage).
function idsDesPlaces() {
  const ville = lireDonnees('socle/rendu').ville;
  const listes = [ville.amenagement?.decorations, ville.paysage?.amenagement?.decorations].filter(Array.isArray);
  return [...new Set(listes.flat().map((place) => place.id))];
}

// Sauvegarde : une partie d'avant les décorations commence sans aucune ; ce qui ne tient plus (fiche ou emplacement
// retiré, décoration posée deux fois) est rangé, jamais perdu.
export function migrerLesDecorations(ancien) {
  const neuf = decorationsDeDepart();
  if (!ancien) return neuf;
  const gagnees = [...new Set(Array.isArray(ancien.gagnees) ? ancien.gagnees : [])].filter((id) => fiche(id));
  const posees = {};
  for (const [place, id] of Object.entries(ancien.posees ?? {})) {
    if (idsDesPlaces().includes(place) && gagnees.includes(id) && !Object.values(posees).includes(id)) posees[place] = id;
  }
  return { ...neuf, ...ancien, gagnees, posees, compteurs: { ...neuf.compteurs, ...ancien.compteurs } };
}

// Ce que vaut aujourd'hui la mesure d'une condition (manoir, demandes, villages, paliers).
function mesure(nom) {
  if (nom === 'manoir') return niveauDe('manoir');
  if (nom === 'demandes') return nombreDeDemandesSatisfaites();
  return etat().compteurs[nom] ?? 0;
}

function conditionRemplie(condition) {
  return Object.entries(condition).every(([nom, requis]) => mesure(nom) >= requis);
}

// La place où une décoration est posée, ou null si elle est rangée.
export function placeDeLaDecoration(id) {
  return Object.entries(etat().posees).find(([, posee]) => posee === id)?.[0] ?? null;
}

// La décoration posée sur un emplacement, ou null.
export function decorationPosee(idPlace) {
  return etat().posees[idPlace] ?? null;
}

// Toutes les décorations, pour le mode « Aménager » : { id, nom, bonheur, gagnee, place (ou null), condition (en clair) }.
export function listeDesDecorations() {
  return reglages().liste.map((f) => {
    const [nom, requis] = Object.entries(f.condition)[0];
    return {
      id: f.id, nom: texte(ZONE, `decoration.${f.id}.nom`), bonheur: f.bonheur, gagnee: etat().gagnees.includes(f.id),
      place: placeDeLaDecoration(f.id), condition: texte(ZONE, `decoration.condition.${nom}`, { n: requis }),
    };
  });
}

// La part des décorations dans la cible du bonheur : la somme de celles qui sont posées, plafonnée.
export function bonheurDesDecorations() {
  const total = Object.values(etat().posees).reduce((somme, id) => somme + (fiche(id)?.bonheur ?? 0), 0);
  return Math.min(reglages().bonheurMax, total);
}

// Donne les décorations dont la condition est remplie (le meneur seulement : les autres reçoivent son état).
function donnerCeQuiEstGagne() {
  if (!jeMene()) return;
  for (const f of reglages().liste) {
    if (etat().gagnees.includes(f.id) || !conditionRemplie(f.condition)) continue;
    etat().gagnees.push(f.id);
    emettre('decoration_gagnee', { id: f.id });
  }
}

// Pose une décoration gagnée sur un emplacement, ou l'y déplace ; celle qui s'y trouvait prend l'ancienne place de la
// première (ou se range). idPlace null : la décoration est rangée.
function poserIci(id, idPlace = null) {
  if (!etat().gagnees.includes(id)) return false;
  if (idPlace !== null && !idsDesPlaces().includes(idPlace)) return false;
  const ancienne = placeDeLaDecoration(id);
  if (ancienne === idPlace) return false;
  const autre = idPlace ? decorationPosee(idPlace) : null;
  if (ancienne) delete etat().posees[ancienne];
  if (idPlace) etat().posees[idPlace] = id;
  if (autre && ancienne) etat().posees[ancienne] = autre;
  emettre('decoration_posee', { id, place: idPlace, autre });
  return true;
}

const poserEnCommun = gesteCommun('ville.decorer', poserIci);

export function poserUneDecoration(id, idPlace) {
  return poserEnCommun(id, idPlace);
}

export function rangerLaDecoration(id) {
  return poserEnCommun(id, null);
}

// Remet les décorations posées comme elles l'étaient (« Annuler » du mode « Aménager »).
function remettreIci(posees) {
  const avant = JSON.stringify(etat().posees);
  etat().posees = migrerLesDecorations({ ...etat(), posees }).posees;
  if (JSON.stringify(etat().posees) !== avant) emettre('decoration_posee', { id: null, place: null, autre: null });
  return true;
}

const remettreEnCommun = gesteCommun('ville.remettreLesDecorations', remettreIci);

export function remettreLesDecorations(posees) {
  return remettreEnCommun(posees);
}

export function copieDesDecorations() {
  return { ...etat().posees };
}

function compter(nom) {
  if (!jeMene()) return;
  etat().compteurs[nom] = (etat().compteurs[nom] ?? 0) + 1;
  donnerCeQuiEstGagne();
}

// Les décorations se gagnent par des événements qui existent déjà ; à l'ouverture d'une partie, ce qui est déjà mérité
// (une ancienne partie au manoir 5) est donné.
export function brancherLesDecorations(declarerTriche) {
  ecouter('partie_chargee', donnerCeQuiEstGagne);
  ecouter('batiment_ameliore', ({ id }) => { if (id === 'manoir') donnerCeQuiEstGagne(); });
  ecouter('demande_satisfaite', donnerCeQuiEstGagne);
  ecouter('village_libere', () => compter('villages'));
  ecouter('saison_palier_reclame', () => compter('paliers'));
  declarerTriche(ZONE, 'triche.decorations', () => {
    for (const f of reglages().liste) if (!etat().gagnees.includes(f.id)) { etat().gagnees.push(f.id); emettre('decoration_gagnee', { id: f.id }); }
  });
}
