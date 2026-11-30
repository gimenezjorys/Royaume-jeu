// Le manoir joue le rôle de mairie : son niveau débloque les bâtiments, et il ne monte que si les autres bâtiments
// ont un niveau minimum (docs/conception.md §3.1). Repris de Fort Boutique, où le niveau du joueur débloquait
// les meubles et plafonnait leur niveau ; chez nous, c'est la grille du manoir qui joue ce rôle.
// La grille est une liste de lignes { niveau, conditions: { idBatiment: niveauMinimum }, quartiers: { idQuartier: niveauMinimum },
// debloque: [idBatiment] } (quartiers : manoir 9 et 10, « tous les quartiers au niveau N »),
// rangée dans data/ville/equilibrage.json (clé manoir.grille). Elle se remplit en phase 1.

// Les bâtiments débloqués par le manoir jusqu'à ce niveau.
export function batimentsDebloques(grille, niveauDuManoir) {
  return grille.filter((ligne) => ligne.niveau <= niveauDuManoir).flatMap((ligne) => ligne.debloque);
}

// Ce qui manque pour monter le manoir à ce niveau : une liste de { id, niveauRequis, niveauActuel } (avec quartier: id
// pour une condition de quartier). Liste vide : le manoir peut monter. null : ce niveau n'existe pas dans la grille.
// niveaux donne le niveau actuel de chaque bâtiment : { ferme: 2, magasin: 1 } ; quartiers, celui de chaque quartier.
export function conditionsManquantes(grille, niveauVise, niveaux, quartiers = {}) {
  const ligne = grille.find((candidate) => candidate.niveau === niveauVise);
  if (!ligne) return null;
  return toutesLesConditions(ligne, niveaux, quartiers).filter((condition) => condition.niveauActuel < condition.niveauRequis);
}

// Toutes les conditions d'une ligne, remplies ou non : bâtiments puis quartiers.
export function toutesLesConditions(ligne, niveaux, quartiers = {}) {
  const batiments = Object.entries(ligne.conditions || {}).map(([id, niveauRequis]) => ({ id, niveauRequis, niveauActuel: niveaux[id] || 0 }));
  const desQuartiers = Object.entries(ligne.quartiers || {}).map(([quartier, niveauRequis]) => ({ id: `quartier.${quartier}`, quartier, niveauRequis, niveauActuel: quartiers[quartier] || 0 }));
  return [...batiments, ...desQuartiers];
}

// Le niveau d'un quartier : la moyenne, arrondie vers le bas, des niveaux de ses bâtiments déjà débloqués.
// fiches : [{ id, quartier }] ; debloques : les ids que le manoir a débloqués (ou que la grille ne cite pas).
export function niveauDuQuartier(quartier, fiches, niveaux, estDebloque) {
  const ids = fiches.filter((fiche) => fiche.quartier === quartier && estDebloque(fiche.id)).map((fiche) => fiche.id);
  if (!ids.length) return 0;
  return Math.floor(ids.reduce((total, id) => total + (niveaux[id] || 0), 0) / ids.length);
}
