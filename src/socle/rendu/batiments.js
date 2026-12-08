// Ce que le rendu sait d'un bâtiment, quel que soit son domaine : sa fiche, son niveau, son image.
// Fiche : data/<zone>/equilibrage.json, clé batiments (docs/contrats.md). Niveau : partieDe(zone).batiments[id].niveau,
// 0 ou absent = en ruine. Images (charte) : assets/<zone>/<id>-ruine.svg et <id>-<niveau du visuel>.svg.

import { lireDonnees, partieDe } from '../noyau/noyau.js';

const ZONE = 'socle/rendu';
const DOMAINES = ['tycoon', 'ville', 'guerre'];

// La fiche d'un bâtiment, cherchée dans les trois domaines ; null s'il n'en a pas.
export function ficheDuBatiment(idBatiment) {
  for (const zone of DOMAINES) {
    const fiche = lireDonnees(zone).batiments?.[idBatiment];
    if (fiche && !idBatiment.startsWith('_')) return fiche;
  }
  return null;
}

// Le niveau actuel d'un bâtiment : 0 tant qu'il est en ruine.
export function niveauDuBatiment(idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  if (!fiche) return 0;
  return partieDe(fiche.zone).batiments?.[idBatiment]?.niveau ?? 0;
}

// L'image d'un visuel : celle du registre des images peintes (data, clé ville.images) si elle existe, sinon le SVG
// de la zone. echelle et origineY disent comment la poser (1 et 0.5 pour un SVG : un carré centré sur sa case).
// variante (mission Jorys 8, défenses de la bordure) : une image peinte à part, <visuel>-<variante> (les pans de
// rempart des côtés : cote), prise si le registre l'a ; sinon le visuel lui-même.
function visuel(fiche, suffixe, variante = null) {
  const images = lireDonnees(ZONE).ville.images?.[fiche.id];
  if (variante && images?.[`${suffixe}-${variante}`]) return visuel(fiche, `${suffixe}-${variante}`);
  const peinte = images?.[suffixe];
  const cle = `batiment-${fiche.id}-${suffixe}`;
  if (peinte) return { cle, chemin: peinte.chemin, echelle: peinte.echelle ?? 1, origineY: peinte.origineY ?? 0.5, peinte: true };
  return { cle, chemin: `assets/${fiche.zone}/${fiche.id}-${suffixe}.svg`, echelle: 1, origineY: 0.5, peinte: false };
}

// Toutes les images d'un bâtiment, à charger avant d'ouvrir la vue : { cle, chemin } (variantes peintes comprises).
export function visuelsDuBatiment(idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  const suffixes = ['ruine', ...lireDonnees(ZONE).ville.niveauxDesVisuels].map(String);
  const variantes = Object.keys(lireDonnees(ZONE).ville.images?.[fiche.id] ?? {}).filter((cle) => suffixes.some((suffixe) => cle.startsWith(`${suffixe}-`)));
  const vus = new Map([...suffixes, ...variantes].map((suffixe) => visuel(fiche, suffixe)).map((v) => [v.cle, v]));
  return [...vus.values()];
}

// Les seules images à charger pour un bâtiment : celles de son niveau actuel (une par variante peinte). Les autres
// niveaux se chargent quand le bâtiment les atteint (visuelPret) : tout charger d'avance prenait 160 Mo de mémoire dans
// une ville avancée et arrêtait le jeu sur téléphone (29 nov. 2026).
export function visuelsActuels(idBatiment) {
  const variantes = new Set(Object.keys(lireDonnees(ZONE).ville.images?.[idBatiment] ?? {}).map((cle) => cle.split('-').slice(1).join('-')).filter(Boolean));
  const vus = new Map([null, ...variantes].map((variante) => visuelActuel(idBatiment, variante)).map((v) => [v.cle, v]));
  return [...vus.values()];
}

// Vrai si l'image du visuel est déjà dans la scène. Sinon elle est demandée (charger : la fonction de la scène) et
// « apres » est rappelé à son arrivée : en attendant, le bâtiment garde son image d'avant.
export function visuelPret(scene, visuel, charger, apres) {
  if (scene.textures.exists(visuel.cle)) return true;
  scene.textures.once(`addtexture-${visuel.cle}`, apres);
  charger(visuel);
  if (!scene.load.isLoading()) scene.load.start();
  return false;
}

// Retire de la mémoire les images des autres niveaux d'un bâtiment, si plus rien ne les montre.
export function libererLesAnciensVisuels(scene, idBatiment) {
  const gardees = new Set(visuelsActuels(idBatiment).map((v) => v.cle));
  const anciennes = visuelsDuBatiment(idBatiment).map((v) => v.cle).filter((cle) => !gardees.has(cle) && scene.textures.exists(cle));
  if (!anciennes.length) return;
  const montrees = new Set();
  for (const ouverte of scene.game.scene.getScenes(false)) for (const objet of ouverte.children.list) if (objet.texture) montrees.add(objet.texture.key);
  for (const cle of anciennes) if (!montrees.has(cle)) scene.textures.remove(cle);
}

// L'image à montrer pour le niveau actuel : la ruine, ou le dernier visuel atteint (niveaux 1, 4, 7, 10) ; variante :
// celle de ce visuel si le registre l'a.
export function visuelActuel(idBatiment, variante = null) {
  const niveau = niveauDuBatiment(idBatiment);
  const atteints = lireDonnees(ZONE).ville.niveauxDesVisuels.filter((palier) => niveau >= palier);
  return visuel(ficheDuBatiment(idBatiment), atteints.length ? atteints[atteints.length - 1] : 'ruine', variante);
}

// Le nom du visuel du niveau actuel : 'ruine', ou le dernier palier atteint ('1', '4', '7', '10') ; les places en parts
// de l'image (fenêtres, ailes du moulin : V3-R7) se donnent par visuel.
export function nomDuVisuel(idBatiment) {
  const niveau = niveauDuBatiment(idBatiment);
  const atteints = lireDonnees(ZONE).ville.niveauxDesVisuels.filter((palier) => niveau >= palier);
  return atteints.length ? String(atteints[atteints.length - 1]) : 'ruine';
}

// L'image d'un bâtiment à un niveau donné (V2, mission M : le village d'un autre joueur, visite.js) : la ruine à 0, sinon
// le dernier visuel atteint.
export function visuelAuNiveau(idBatiment, niveau) {
  const atteints = lireDonnees(ZONE).ville.niveauxDesVisuels.filter((palier) => niveau >= palier);
  return visuel(ficheDuBatiment(idBatiment), atteints.length ? atteints[atteints.length - 1] : 'ruine');
}

// Le chemin de l'image peinte du niveau actuel d'un bâtiment (registre ville.images), ou null tant qu'il n'a que son SVG.
export function imagePeinteDuBatiment(idBatiment) {
  const actuel = visuelActuel(idBatiment);
  return actuel.peinte ? actuel.chemin : null;
}
