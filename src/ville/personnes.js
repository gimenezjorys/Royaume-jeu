// Les villageois sont des personnes (V3-PA5, D8) : chacun a un nom, un visage et un jour d'arrivée.
// Le nom est un rang dans la liste de son genre (textes de la ville, clé villageois.noms.<genre>, noms séparés par des
// virgules) : il se lit dans la langue du joueur. Le visage est composé des éléments de la création du personnage
// (data/socle/noyau, clé joueur : visages et couleurs), sans image nouvelle (décision 16) ; il se dessine avec le
// personnage du joueur (socle/rendu, dessinDuPersonnage). Réglages : data/ville, clé villageois.personnes.
// Un villageois porte donc, en plus de { metier, aptitudes } : { id, genre, nom, visage, couleurs, arrive }.

import { lireDonnees, texte } from '../socle/noyau/noyau.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).villageois.personnes;
}

function elementsDuVisage() {
  return lireDonnees('socle/noyau').joueur;
}

function auHasard(liste, aleatoire) {
  return liste[Math.floor(aleatoire() * liste.length) % liste.length];
}

// Ce qui fait une personne : son genre, son nom (un rang), son visage et ses couleurs. Ne lit jamais l'état.
// dejaPris : les noms déjà portés ({ genre, nom }), évités tant qu'il en reste de libres.
export function personneNeuve(aleatoire = Math.random, dejaPris = []) {
  const genre = auHasard(reglages().genres, aleatoire);
  const pris = new Set(dejaPris.filter((p) => p?.genre === genre).map((p) => p.nom));
  const libres = Array.from({ length: reglages().nomsParGenre }, (_, rang) => rang).filter((rang) => !pris.has(rang));
  const nom = libres.length ? auHasard(libres, aleatoire) : Math.floor(aleatoire() * reglages().nomsParGenre);
  const { visages, couleurs } = elementsDuVisage();
  return {
    genre,
    nom,
    visage: auHasard(visages, aleatoire),
    couleurs: { peau: auHasard(couleurs.peau, aleatoire), cheveux: auHasard(couleurs.cheveux, aleatoire), tenue: auHasard(couleurs.tenue, aleatoire) },
  };
}

// Vrai si ce villageois a déjà tout ce qui fait une personne (la migration ne le touche plus).
export function estUnePersonne(villageois) {
  return Number.isInteger(villageois?.id) && Number.isInteger(villageois?.nom) && typeof villageois?.genre === 'string'
    && typeof villageois?.visage === 'string' && Boolean(villageois?.couleurs);
}

// Le nom d'un villageois, dans la langue du joueur.
export function nomDuVillageois(villageois) {
  const noms = texte(ZONE, `villageois.noms.${villageois?.genre}`).split(',').map((nom) => nom.trim()).filter(Boolean);
  return noms.length ? noms[Math.abs(villageois?.nom ?? 0) % noms.length] : '';
}

// L'apparence à donner au dessin du personnage : { visage, couleurs }.
export function apparenceDuVillageois(villageois) {
  return { visage: villageois.visage, couleurs: { ...villageois.couleurs } };
}
