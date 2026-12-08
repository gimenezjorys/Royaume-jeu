// Les places des bâtiments dans la ville (V3-PA8, conception §3.15 « Aménager la ville »).
// Une place porte l'id du bâtiment que les données y posent (data/socle/rendu, clé ville.emplacements). Le joueur
// déplace un bâtiment vers une autre place du même quartier : celui qui l'occupe (bâti ou pas encore) prend la sienne,
// ils échangent. Les places d'un quartier restent donc toujours les mêmes, et chacune a un seul occupant : chemins,
// brouillard et remparts restent justes. Une place « libre » est celle d'un bâtiment que la ville n'a pas encore.
// L'état ne garde que les écarts : etat.ville.places = { idBatiment: idPlace } (vide tant que rien n'a bougé).
// Réglages : data/ville/equilibrage.json, clé amenagement (fixes : ce qui ne bouge jamais).

import { emettre, gesteCommun, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';

const ZONE = 'ville';
const DOMAINES = ['tycoon', 'ville', 'guerre'];

function reglages() {
  return lireDonnees(ZONE).amenagement;
}

function ecarts() {
  const partie = partieDe(ZONE);
  if (!partie.places) partie.places = {};
  return partie.places;
}

// La fiche d'un bâtiment, quel que soit son domaine, ou null.
function ficheDe(idBatiment) {
  if (!idBatiment || idBatiment.startsWith('_')) return null;
  for (const zone of DOMAINES) {
    const fiche = lireDonnees(zone).batiments?.[idBatiment];
    if (fiche) return fiche;
  }
  return null;
}

// Les bâtiments qui ont une place sur la carte (les objets de la carte et les défenses de la bordure n'en ont pas).
function idsDesPlaces() {
  return lireDonnees('socle/rendu').ville.emplacements.filter((e) => e.id && !e.objet && ficheDe(e.id)).map((e) => e.id);
}

export function quartierDe(idBatiment) {
  return ficheDe(idBatiment)?.quartier ?? null;
}

// Vrai si ce bâtiment peut changer de place (le manoir ne bouge pas ; remparts, tours et portes n'ont pas de place).
export function peutBouger(idBatiment) {
  return Boolean(quartierDe(idBatiment)) && !reglages().fixes.includes(idBatiment) && idsDesPlaces().includes(idBatiment);
}

// Les places d'un quartier où l'on peut poser un bâtiment (celles de ses bâtiments qui bougent).
export function placesDuQuartier(quartier) {
  return idsDesPlaces().filter((id) => quartierDe(id) === quartier && peutBouger(id));
}

// La place actuelle d'un bâtiment : l'id de son emplacement (le sien tant que le joueur n'a rien bougé).
export function placeDe(idBatiment) {
  return partieDe(ZONE).places?.[idBatiment] ?? idBatiment;
}

// Le bâtiment qui occupe une place (bâti ou non), ou null si l'id n'est pas une place.
export function occupantDe(idPlace) {
  const quartier = quartierDe(idPlace);
  return (quartier ? placesDuQuartier(quartier) : []).find((id) => placeDe(id) === idPlace) ?? null;
}

// Vrai si le joueur a déplacé au moins un bâtiment.
export function villeAmenagee() {
  return Object.keys(partieDe(ZONE).places ?? {}).length > 0;
}

function chantierEnCours(idBatiment) {
  const fiche = ficheDe(idBatiment);
  const chantier = fiche ? partieDe(fiche.zone).batiments?.[idBatiment]?.chantier : null;
  return Boolean(chantier && chantier.reste > 0);
}

// Pourquoi ce bâtiment ne peut pas aller à cette place : 'fixe', 'quartier', 'meme', 'chantier' (le sien ou celui de
// l'occupant de la place), ou null si le déplacement est permis. Sans place : la raison de ne pas le prendre en main.
export function raisonDeNePasDeplacer(idBatiment, idPlace = null) {
  if (!peutBouger(idBatiment)) return 'fixe';
  if (chantierEnCours(idBatiment)) return 'chantier';
  if (idPlace === null) return null;
  if (!placesDuQuartier(quartierDe(idBatiment)).includes(idPlace)) return 'quartier';
  if (placeDe(idBatiment) === idPlace) return 'meme';
  if (chantierEnCours(occupantDe(idPlace))) return 'chantier';
  return null;
}

// La raison en clair (bouton du mode « Aménager », refus d'un geste venu d'un autre joueur).
export function texteDeLaRaison(raison) {
  return raison ? texte(ZONE, `amenagement.raison.${raison}`) : '';
}

function ecrire(idBatiment, idPlace) {
  if (idPlace === idBatiment) delete ecarts()[idBatiment];
  else ecarts()[idBatiment] = idPlace;
}

function deplacerIci(idBatiment, idPlace) {
  if (raisonDeNePasDeplacer(idBatiment, idPlace)) return false;
  const autre = occupantDe(idPlace);
  const ancienne = placeDe(idBatiment);
  ecrire(idBatiment, idPlace);
  if (autre) ecrire(autre, ancienne);
  emettre('batiment_deplace', { id: idBatiment, place: idPlace, autre });
  return true;
}

const deplacerEnCommun = gesteCommun('ville.deplacer', deplacerIci, { raison: (id, place) => texteDeLaRaison(raisonDeNePasDeplacer(id, place)) });

// Déplace un bâtiment vers une place de son quartier ; l'occupant de la place prend la sienne. Faux si c'est impossible
// (vrai chez un suiveur d'une partie commune : la demande est partie au meneur).
export function deplacer(idBatiment, idPlace) {
  return deplacerEnCommun(idBatiment, idPlace);
}

// Des écarts tenus pour justes : chaque bâtiment qui bouge, sur une place de son quartier, une place par bâtiment. Un
// quartier dont les écarts ne tiennent pas debout (fiche retirée, place prise deux fois) revient aux places des données.
function ecartsJustes(anciens) {
  const justes = {};
  if (!anciens || typeof anciens !== 'object') return justes;
  const quartiers = new Set(idsDesPlaces().map(quartierDe));
  for (const quartier of quartiers) {
    const places = placesDuQuartier(quartier);
    const voulues = places.map((id) => (places.includes(anciens[id]) ? anciens[id] : id));
    if (new Set(voulues).size !== places.length) continue;
    places.forEach((id, rang) => { if (voulues[rang] !== id) justes[id] = voulues[rang]; });
  }
  return justes;
}

// Remet les places d'avant (« Annuler » du mode « Aménager ») : les écarts gardés à l'entrée du mode.
function remettreIci(anciens) {
  const partie = partieDe(ZONE);
  const avant = JSON.stringify(partie.places ?? {});
  partie.places = ecartsJustes(anciens);
  if (JSON.stringify(partie.places) !== avant) emettre('batiment_deplace', { id: null, place: null, autre: null });
  return true;
}

const remettreEnCommun = gesteCommun('ville.remettreLesPlaces', remettreIci);

export function remettreLesPlaces(anciens) {
  return remettreEnCommun(anciens);
}

// Les écarts du moment, en copie (à garder pour « Annuler »).
export function copieDesPlaces() {
  return { ...(partieDe(ZONE).places ?? {}) };
}

// Sauvegarde : une partie d'avant l'aménagement n'a aucun écart ; des écarts qui ne tiennent plus sont retirés.
export function migrerLesPlaces(anciens) {
  return ecartsJustes(anciens);
}
