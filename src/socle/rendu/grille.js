// Grille des intérieurs, reprise de Fort Boutique : des cases, certaines bloquées par les postes,
// et un chemin calculé en largeur quand on tape une case. Sert au moule commun des intérieurs (phase 1).
// Chiffres (taille des cases, dimensions) dans data/socle/rendu/equilibrage.json.

export function creerGrille(colonnes, lignes) {
  return { colonnes, lignes, bloquees: new Set() };
}

function cle(colonne, ligne) {
  return `${colonne},${ligne}`;
}

export function bloquer(grille, colonne, ligne) {
  grille.bloquees.add(cle(colonne, ligne));
}

export function estLibre(grille, colonne, ligne) {
  return colonne >= 0 && ligne >= 0 && colonne < grille.colonnes && ligne < grille.lignes && !grille.bloquees.has(cle(colonne, ligne));
}

// Chemin le plus court (4 directions) de depart à arrivee, sans la case de départ. Vide si inaccessible.
export function trouverChemin(grille, depart, arrivee) {
  if (!estLibre(grille, arrivee.colonne, arrivee.ligne)) return [];
  const precedent = new Map([[cle(depart.colonne, depart.ligne), null]]);
  const file = [depart];
  while (file.length) {
    const courant = file.shift();
    if (courant.colonne === arrivee.colonne && courant.ligne === arrivee.ligne) return remonter(precedent, courant);
    for (const [dc, dl] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const voisin = { colonne: courant.colonne + dc, ligne: courant.ligne + dl };
      const k = cle(voisin.colonne, voisin.ligne);
      if (!estLibre(grille, voisin.colonne, voisin.ligne) || precedent.has(k)) continue;
      precedent.set(k, courant);
      file.push(voisin);
    }
  }
  return [];
}

function remonter(precedent, fin) {
  const chemin = [];
  let courant = fin;
  while (precedent.get(cle(courant.colonne, courant.ligne))) {
    chemin.unshift(courant);
    courant = precedent.get(cle(courant.colonne, courant.ligne));
  }
  return chemin;
}
