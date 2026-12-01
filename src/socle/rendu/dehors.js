// Ce qui reste du dehors (V2, G3+). Depuis le 29 nov. 2026, étapes et villes ennemies ne se dessinent plus sous la ville :
// elles sont sur la carte du monde (src/guerre/lieuxDuMonde.js, monde.js), d'où tout se lance. L'ancien dessin (lieux,
// routes, bosquets, étiquettes, drapeaux) et la clé surLaCarteDuMonde qui le rallumait ont été retirés. Il reste ici :
// - le rectangle des anciennes places (data/guerre, clé carte.places), que le sol, le brouillard et la caméra de la
//   ville couvrent toujours : la vue d'ensemble de la ville ne change pas ;
// - la prochaine étape (pour « Montrer »), le lieu à revoir au retour d'un combat, les clés d'image des villes ;
// - une classe Dehors vide, qui tient les noms que la vue ville appelle (rien n'est dessiné, rien n'est touché).
// Réglages : data/socle/rendu/equilibrage.json, clé ville.dehors.

import { lireDonnees } from '../noyau/noyau.js';
import { estRevele, etapesDeLaCarte, ficheDeLaVille, imageDeLaVille, listeDesVilles } from '../../guerre/guerre.js';
import { selonLEcran } from './format.js';

const ZONE = 'socle/rendu';
const PORTE = 'porte'; // le départ de la route de la première étape

// Les événements après lesquels la vue ville refait son terrain.
export const EVENEMENTS_DU_DEHORS = ['etape_franchie', 'ville_prise', 'ville_gardee', 'ville_reprise', 'siege_commence', 'siege_leve', 'specialite_choisie'];

// Le lieu où la caméra va quand on revient sur la ville (après un combat, un donjon, une ville gardée), ou null.
let lieuAuRetour = null;

function reglages() {
  return selonLEcran(lireDonnees(ZONE).ville).dehors;
}

export function cleDeLaVille(idVille) {
  return `ville-${idVille}`;
}

export function cheminDeLaVille(idVille) {
  return imageDeLaVille(idVille);
}

// ----- Les anciennes places -----

// Une place des données (en cases depuis le milieu de la ville), ou null.
function placeDesDonnees(id) {
  const place = lireDonnees('guerre').carte?.places?.[id];
  return Array.isArray(place) ? { x: place[0], y: place[1] } : null;
}

// Un lieu sans place dans les données : au-delà de celui d'où part sa route, en s'éloignant de la ville.
function auDela(place) {
  const ecart = reglages().ecartParDefautCases;
  if (!place) return { x: 0, y: ecart };
  const longueur = Math.hypot(place.x, place.y) || 1;
  return { x: place.x + (place.x / longueur) * ecart, y: place.y + (place.y / longueur) * ecart };
}

// Les places des étapes puis des villes, en cases depuis le milieu de la ville : [{ id, place }].
function lieuxDeLaCarte() {
  const places = new Map();
  const etapes = etapesDeLaCarte().map((etape, rang, liste) => {
    const depuis = rang === 0 ? PORTE : liste[rang - 1].id;
    const place = placeDesDonnees(etape.id) || auDela(places.get(depuis));
    places.set(etape.id, place);
    return { id: etape.id, numero: etape.numero, place };
  });
  const parNumero = new Map(etapes.map((etape) => [etape.numero, etape.id]));
  const villes = listeDesVilles().map((ville) => {
    const depuis = parNumero.get(ficheDeLaVille(ville.id).etapeRequise) ?? null;
    return { id: ville.id, place: placeDesDonnees(ville.id) || auDela(places.get(depuis)) };
  });
  return [...etapes, ...villes];
}

// Le lieu à montrer quand on regarde la carte : la prochaine étape (celle qui bat), sinon la dernière franchie ; null si
// le dehors n'est pas encore ouvert.
export function prochaineEtape() {
  if (!estRevele(reglages().revelePar)) return null;
  const etapes = etapesDeLaCarte();
  const ouverte = etapes.find((etape) => etape.etat === 'ouverte');
  return (ouverte || etapes.filter((etape) => etape.etat === 'franchie').pop())?.id ?? null;
}

// Le rectangle qui contient tous les lieux du dehors et leurs clairières, en px du monde (le brouillard, le sol et le
// filtre de nuit le couvrent aussi) ; null sans lieu. centre : le milieu de la ville en px du monde.
export function rectangleDuDehors(centre, casePx) {
  const lieux = lieuxDeLaCarte();
  if (!lieux.length) return null;
  const marge = reglages().rayonCases * casePx;
  const xs = lieux.map((lieu) => centre.x + lieu.place.x * casePx);
  const ys = lieux.map((lieu) => centre.y + lieu.place.y * casePx);
  const x = Math.min(...xs) - marge;
  const y = Math.min(...ys) - marge;
  return { x, y, largeur: Math.max(...xs) + marge - x, hauteur: Math.max(...ys) + marge - y };
}

// ----- Le retour sur la ville -----

// Après un combat, un donjon ou une ville gardée, la caméra de la ville ira voir ce lieu (son id) ; null : rien à voir.
export function demanderLeLieuAuRetour(idLieu) {
  lieuAuRetour = idLieu || null;
}

// Le lieu demandé pour le retour, une seule fois.
export function lieuDemande() {
  const lieu = lieuAuRetour;
  lieuAuRetour = null;
  return lieu;
}

// ----- La classe que la vue ville appelle : plus rien n'est dessiné sous la ville -----

export class Dehors {
  constructor() {
    this.lieux = new Map();
    this.routes = [];
  }

  synchroniser() {}

  clairieres() {
    return [];
  }

  lieuTouche() {
    return null;
  }

  toucher() {}

  centreDuLieu() {
    return null;
  }

  mettreAJour() {}
}
