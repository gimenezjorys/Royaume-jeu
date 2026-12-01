// Les images des combattants de la guerre (phase 8, mission Jorys 8, point 3) : héros, bêtes, ennemis, troupes et
// personnage du joueur passent tous par le registre d'images (imageDe de src/socle/effets, clé images de
// data/socle/effets/equilibrage.json). Ids réguliers : <genre>-<id> pour l'image en pied, <genre>-<id>-portrait pour
// le portrait ; personnage et personnage-portrait pour le joueur. Sans ligne au registre, l'ancienne image s'affiche :
// l'ancien SVG en pied, et l'image en pied pour le portrait.
// Le joueur a aussi ses directions (personnage-dos, personnage-gauche, personnage-droite) et ses visages
// (personnage-visage-<n>, n : le rang du visage choisi dans data/socle/noyau, clé joueur.visages, à partir de 1).

// Le registre lu à la source (comme socle/economie/ressources.js) : ce module reste une feuille, que l'album de
// socle/economie peut lire sans boucle d'imports.
import { imageDe } from '../socle/effets/images.js';
import { joueur, lireDonnees } from '../socle/noyau/noyau.js';

const DOSSIER = 'assets/guerre';
const ANCIEN_PERSONNAGE = 'assets/socle/rendu/personnage.svg';
const DIRECTIONS = ['face', 'dos', 'gauche', 'droite'];

// L'image d'un engin de siège (engin-<id>) ou d'une ville ennemie (ville-<id>) : au registre, sinon l'ancien SVG.
export function imageDeLEngin(id) {
  return imageDe(`engin-${id}`, `${DOSSIER}/engin-${id}.svg`);
}

// apparence (fiche de la ville) : la ville dont elle prend l'image tant que la sienne manque (la capitale).
export function imageDeLaVille(id) {
  const apparence = lireDonnees('guerre').villes?.[id]?.apparence;
  return imageDe(`ville-${id}`, apparence ? imageDeLaVille(apparence) : `${DOSSIER}/ville-${id}.svg`);
}

// Un village ou la capitale, pris ou libre (planche « villages » de la V1, mission A5) : en attendant, l'image d'une
// ville ennemie (ancienne : celle de sa place forte, ou la sienne), que la vue réduit et marque d'un drapeau.
export function imageDuVillage(libre, ancienne) {
  return imageDe(libre ? 'village-libere' : 'village-pris', ancienne);
}

// Le poste d'une route (V1, mission A7) : tenu, ou repris par les brigands ; ancienne : le repère de la carte.
export function imageDuPosteDeRoute(reprise, ancienne) {
  return imageDe(reprise ? 'route-poste-repris' : 'route-poste-tenu', ancienne);
}

export function imageDeLaCapitale(libre, ancienne) {
  return imageDe(libre ? 'capitale-liberee' : 'capitale-prise', ancienne);
}

// L'étoile d'une note (la même que celle des héros, planche stats de la V1) : null tant qu'elle manque (le rapport écrit alors ★).
export function imageDeLEtoile() {
  return imageDe('etoile-de-heros', null);
}

// L'icône d'une capacité de combat (capacite-<id>, planche « competences » de la V1) : null tant qu'elle manque.
export function imageDeLaCapacite(id) {
  return imageDe(`capacite-${id}`, null);
}

// genre : 'heros', 'bete', 'ennemi' ou 'troupe'.
// Un monstre du dehors (V1, mission A6) dont l'image manque au registre prend celle de sa fiche (monstres.fiches.<id>.enAttendant).
export function imageDuCombattant(genre, id) {
  const ancienne = `${DOSSIER}/${genre}-${id}.svg`;
  const enAttendant = genre === 'ennemi' ? lireDonnees('guerre').monstres?.fiches?.[id]?.enAttendant : null;
  return imageDe(`${genre}-${id}`, enAttendant ? imageDe(enAttendant, ancienne) : ancienne);
}

export function portraitDuCombattant(genre, id) {
  return imageDe(`${genre}-${id}-portrait`, imageDuCombattant(genre, id));
}

// Le corps du personnage suit le visage choisi (retour de Paulin, 30 nov. 2026) : le visage de rang n a ses images
// personnage-v<n>, personnage-v<n>-<direction> et personnage-v<n>-<direction>-pas<k> au registre ; tant que son image de
// face n'y est pas (et pour le premier visage), ce sont les images d'origine, sans numéro.
function debutDesImagesDuPersonnage() {
  const rang = lireDonnees('socle/noyau').joueur.visages.indexOf(joueur().visage) + 1;
  return rang > 1 && imageDe(`personnage-v${rang}`, null) ? `personnage-v${rang}` : 'personnage';
}

// Le personnage en pied, de face ; ou dans une autre direction ('dos', 'gauche', 'droite') : null tant que son image
// n'est pas au registre (la scène garde alors la face, retournée vers la gauche s'il le faut).
export function imageDuPersonnage(direction = 'face') {
  const debut = debutDesImagesDuPersonnage();
  if (direction === 'face') return imageDe(debut, ANCIEN_PERSONNAGE);
  return imageDe(`${debut}-${direction}`, null);
}

// Les quatre directions d'un coup : { face, dos, gauche, droite } (chemins, ou null).
export function imagesDuPersonnage() {
  return { ...Object.fromEntries(DIRECTIONS.map((direction) => [direction, imageDuPersonnage(direction)])), marche: imagesDeMarcheDuPersonnage() };
}

// Les images de marche du personnage (atelier, lot 6, 30 nov. 2026) : pour une direction, ses deux pas (jambe gauche
// puis jambe droite en avant), ou rien tant que les deux ne sont pas au registre : { face: [chemin, chemin], … }.
export function imagesDeMarcheDuPersonnage() {
  const marche = {};
  for (const direction of DIRECTIONS) {
    const pas = [1, 2].map((n) => imageDe(`${debutDesImagesDuPersonnage()}-${direction}-pas${n}`, null));
    if (pas.every(Boolean)) marche[direction] = pas;
  }
  return marche;
}

// L'image d'un visage du personnage (un id de data/socle/noyau, clé joueur.visages ; par défaut, celui du joueur), ou
// null tant qu'elle n'est pas au registre.
// V2 FIN : la peau choisie prend sa version peinte (personnage-visage-<n>-brune|noire, lot 6 « peaux ») selon
// joueur.peauxPeintes (data/socle/noyau : couleur de peau -> suffixe) ; sans suffixe, le visage d'origine.
export function imageDuVisage(visage = joueur().visage, peau = joueur().couleurs?.peau) {
  const { visages, peauxPeintes } = lireDonnees('socle/noyau').joueur;
  const rang = visages.indexOf(visage);
  if (rang < 0) return null;
  const suffixe = peauxPeintes?.[peau];
  return (suffixe ? imageDe(`personnage-visage-${rang + 1}-${suffixe}`, null) : null) ?? imageDe(`personnage-visage-${rang + 1}`, null);
}

// Vrai si ce visage a le corps à zones (le premier, ou un visage sans corps à lui) : ses cheveux et sa tenue prennent
// les couleurs choisies (socle/rendu, personnage.js).
export function corpsAZones(visage = joueur().visage) {
  const rang = lireDonnees('socle/noyau').joueur.visages.indexOf(visage) + 1;
  return rang <= 1 || !imageDe(`personnage-v${rang}`, null);
}

// Le portrait du joueur (blason, profil) : le visage qu'il a choisi s'il a son image, sinon personnage-portrait, sinon
// l'image en pied.
export function portraitDuPersonnage() {
  return imageDuVisage() ?? imageDe('personnage-portrait', imageDuPersonnage());
}
