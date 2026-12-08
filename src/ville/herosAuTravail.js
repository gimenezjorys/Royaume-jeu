// Les héros vivent en ville (V1, mission P4, conception §12.3 point 3). Chaque héros a un métier (data/guerre, clé metier
// de sa fiche) ; posté dans un bâtiment de ce métier (data/ville, clé herosAuTravail), il ajoute du travail au bâtiment,
// compté comme celui des villageois, plus fort avec ses étoiles. Un héros posté est occupé pour la guerre : il ne part
// pas au combat ; un héros déjà parti ne peut pas être posté.
// Le manoir fixe combien de héros travaillent en tout (placesParManoir : plus au manoir 6, V3-PA4).
// Poster ou retirer un héros est un geste de la partie commune (joué chez le meneur, D14) ; la guerre est jointe par
// son domaine, jamais importée (piège 43).
// L'état est etat.ville.herosAuTravail : { idBatiment: uid } (une place de héros par bâtiment).

import { emettre, gesteCommun, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { niveauDe } from './batiments.js';
import { domaine } from './domaines.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).herosAuTravail;
}

function postes() {
  return partieDe(ZONE).herosAuTravail;
}

function guerre() {
  return domaine('guerre');
}

export function herosAuTravailDeDepart() {
  return {};
}

// Une ancienne partie n'a aucun héros posté.
export function migrerLesHerosAuTravail(anciens) {
  return { ...anciens };
}

// Le métier d'un héros (« champs »), ou null.
export function metierDuHeros(uid) {
  const heros = guerre()?.herosDe(uid);
  return heros ? guerre().ficheDuHeros(heros.id).metier ?? null : null;
}

// Les bâtiments où un héros de ce métier peut être posté.
export function batimentsDuMetier(metier) {
  return reglages().batiments[metier] ?? [];
}

// Le métier de héros dont ce bâtiment a besoin, ou null.
export function metierDeHerosDuBatiment(idBatiment) {
  return Object.keys(reglages().batiments).find((metier) => batimentsDuMetier(metier).includes(idBatiment)) ?? null;
}

// L'uid du héros posté dans ce bâtiment, ou null (un héros qui n'existe plus ne compte pas).
export function herosPosteA(idBatiment) {
  const uid = postes()[idBatiment] ?? null;
  return uid && guerre()?.herosDe(uid) ? uid : null;
}

// Le bâtiment où travaille ce héros, ou null.
export function posteDuHeros(uid) {
  return Object.keys(postes()).find((id) => herosPosteA(id) === uid) ?? null;
}

// Le travail qu'ajoute un héros posté, compté en villageois moyens (étoiles d'A3 ; absentes : 0).
export function travailDuHeros(uid) {
  const etoiles = guerre()?.etoilesDuHeros?.(uid) ?? 0;
  return reglages().travail + reglages().parEtoile * etoiles;
}

// Le travail du héros posté dans ce bâtiment, 0 s'il n'y en a pas : il s'ajoute à celui des villageois.
export function travailDuHerosPoste(idBatiment) {
  const uid = herosPosteA(idBatiment);
  return uid ? travailDuHeros(uid) : 0;
}

function herosPostes() {
  return Object.keys(postes()).map(herosPosteA).filter(Boolean);
}

// Les héros libres qui peuvent travailler ici : du bon métier, non postés, ni partis au combat. Le plus étoilé d'abord.
export function herosPostables(idBatiment) {
  const metier = metierDeHerosDuBatiment(idBatiment);
  if (!metier || niveauDe(idBatiment) <= 0 || !guerre()) return [];
  const occupes = guerre().membresOccupes();
  return guerre().listeDesHeros()
    .filter((heros) => metierDuHeros(heros.uid) === metier && !occupes.has(heros.uid))
    .map((heros) => heros.uid)
    .sort((a, b) => travailDuHeros(b) - travailDuHeros(a));
}

// Combien de héros peuvent travailler en ville, selon le niveau du manoir.
export function placesDeHeros() {
  const manoir = niveauDe('manoir');
  return Object.entries(reglages().placesParManoir)
    .filter(([niveau]) => manoir >= Number(niveau))
    .reduce((places, [, n]) => Math.max(places, n), 0);
}

export function nombreDeHerosAuTravail() {
  return herosPostes().length;
}

// Pourquoi on ne peut pas poster de héros ici, en clair, ou null : toutes les places de la ville sont prises.
export function raisonDeNePasPoster(idBatiment) {
  if (herosPosteA(idBatiment) || nombreDeHerosAuTravail() < placesDeHeros()) return null;
  return texte(ZONE, 'heros_au_travail.complet', { n: nombreDeHerosAuTravail(), max: placesDeHeros() });
}

function posterIci(idBatiment, choisi = null) {
  const uid = choisi ?? herosPostables(idBatiment)[0];
  if (herosPosteA(idBatiment) || !uid || raisonDeNePasPoster(idBatiment) || !herosPostables(idBatiment).includes(uid)) return false;
  postes()[idBatiment] = uid;
  emettre('heros_poste', { id: idBatiment, uid });
  return true;
}

function retirerIci(idBatiment) {
  const uid = herosPosteA(idBatiment);
  delete postes()[idBatiment];
  if (!uid) return false;
  emettre('heros_poste', { id: idBatiment, uid: null });
  return true;
}

const gestes = {
  poster: gesteCommun('ville.posterUnHeros', posterIci, { unique: true, raison: (idBatiment) => raisonDeNePasPoster(idBatiment) }),
  retirer: gesteCommun('ville.retirerLeHeros', retirerIci, { unique: true }),
};

// Poste un héros dans ce bâtiment (le meilleur libre si uid manque). Renvoie faux si c'est impossible.
export function posterUnHeros(idBatiment, uid = herosPostables(idBatiment)[0]) {
  return gestes.poster(idBatiment, uid);
}

// Retire le héros de ce bâtiment : il redevient libre pour se battre. Renvoie faux s'il n'y en a pas.
export function retirerLeHeros(idBatiment) {
  return gestes.retirer(idBatiment);
}

// Branché quand la guerre est déclarée (par son domaine) : les héros postés sont occupés pour elle.
export function brancherLesHerosAuTravail() {
  guerre()?.declarerMembresOccupes?.(herosPostes);
}
