// Ce que la ville sait des bâtiments de tous les domaines : leur fiche, leur niveau, leur nom.
// La fiche d'un bâtiment est dans data/<zone>/equilibrage.json (clé batiments), son niveau dans
// partieDe(zone).batiments[id].niveau, son nom dans la clé batiment.<id>.nom des textes de sa zone.

import { lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';

const DOMAINES = ['tycoon', 'ville', 'guerre'];

// La fiche d'un bâtiment, ou null s'il n'existe pas encore dans le jeu (bâtiment d'une phase suivante).
export function ficheDe(idBatiment) {
  if (idBatiment.startsWith('_')) return null;
  for (const zone of DOMAINES) {
    const fiche = lireDonnees(zone).batiments?.[idBatiment];
    if (fiche) return fiche;
  }
  return null;
}

export function niveauDe(idBatiment) {
  const fiche = ficheDe(idBatiment);
  return fiche ? partieDe(fiche.zone)?.batiments?.[idBatiment]?.niveau ?? 0 : 0;
}

export function nomDe(idBatiment) {
  return texte(ficheDe(idBatiment).zone, `batiment.${idBatiment}.nom`);
}

// Le niveau actuel de chaque bâtiment qui existe dans le jeu : { ferme: 2, magasin: 1, … }.
export function niveauxDesBatiments() {
  const niveaux = {};
  for (const zone of DOMAINES) {
    for (const id of Object.keys(lireDonnees(zone).batiments || {})) if (ficheDe(id)) niveaux[id] = niveauDe(id);
  }
  return niveaux;
}

// Les fiches de tous les bâtiments qui existent dans le jeu, tous domaines confondus.
export function toutesLesFiches() {
  return DOMAINES.flatMap((zone) => Object.keys(lireDonnees(zone).batiments || {}).map(ficheDe).filter(Boolean));
}
