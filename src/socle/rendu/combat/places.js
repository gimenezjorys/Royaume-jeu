// Les places des combattants et le cadre de la caméra (V3-R5, « le combat plein » ; scène : ../combat.js).
// Le champ va du haut de l'écran aux cartes du bas, et du bord gauche à la colonne des commandes (margeDroitePx).
// Chaque couloir (haut, milieu, bas) a sa hauteur ; notre ligne avant près du centre, l'arrière derrière elle, les
// ennemis en face. Seuls les combattants debout ont une place : quand l'un tombe, les suivants avancent. Une case (une
// ligne dans un couloir) montre au plus colonnes.parCase unités ; les autres se rangent en pile derrière la dernière,
// avec leur nombre : on ne rapetisse personne. Réglages : data/socle/rendu, clé combat (colonnes, camera).

// Le haut et le bas des centres des combattants, et la largeur du champ.
export function bandeDuChamp(r, largeur, hauteur) {
  return { haut: r.hautDuChampPx + r.taillePx / 2, bas: hauteur - r.hauteurDesCartesPx - r.taillePx / 2, champ: largeur - r.margeDroitePx };
}

// Les places : { places: Map cle → { x, y, pile }, piles: [{ cle, x, y, nombre }] }. pile : 0 pour une unité à sa place,
// sinon son rang dans la pile (1 : juste derrière la dernière visible). couloirs : la liste des couloirs, de haut en bas.
export function placesDuChamp(combat, r, largeur, hauteur, couloirs) {
  const { colonnes } = r;
  const { haut, bas, champ } = bandeDuChamp(r, largeur, hauteur);
  const places = new Map();
  const piles = [];
  const hauteurDu = (couloir) => haut + ((bas - haut) * Math.max(0, couloirs.indexOf(couloir))) / Math.max(1, couloirs.length - 1);
  const poser = (unites, xDeDepart, sens) => {
    const debout = unites.filter((u) => u.vie > 0);
    const cases = new Map();
    for (const unite of debout) {
      const cle = `${unite.ligne === 'arriere' ? 'arriere' : 'avant'}|${unite.couloir}`;
      cases.set(cle, [...(cases.get(cle) || []), unite]);
    }
    const profondeur = Math.max(0, ...[...cases].filter(([cle]) => cle.startsWith('avant')).map(([, liste]) => Math.min(liste.length, colonnes.parCase)));
    for (const [cle, liste] of cases) {
      const derriere = cle.startsWith('arriere') && profondeur > 0;
      const depart = derriere ? xDeDepart + sens * (profondeur * colonnes.pas + colonnes.ecartDesLignes) : xDeDepart;
      liste.forEach((unite, rang) => {
        const colonne = Math.min(rang, colonnes.parCase - 1);
        const pile = Math.max(0, rang - colonnes.parCase + 1);
        const x = (depart + sens * colonne * colonnes.pas) * champ + sens * Math.min(pile, colonnes.pile.visibles) * colonnes.pile.decalagePx;
        places.set(unite.cle, { x, y: hauteurDu(unite.couloir) + (colonne % 2 ? colonnes.decalagePx : 0), pile });
      });
      const enPile = liste.length - colonnes.parCase;
      if (enPile > 0) {
        const derniere = places.get(liste[colonnes.parCase - 1].cle);
        piles.push({ cle: `${sens}|${cle}`, x: derniere.x + sens * (Math.min(enPile, colonnes.pile.visibles) * colonnes.pile.decalagePx + r.taillePx * 0.3), y: derniere.y - r.taillePx / 2 - colonnes.pile.ecartPx, nombre: enPile });
      }
    }
  };
  poser(combat.equipe, colonnes.avant, -1);
  poser(combat.ennemis, colonnes.ennemis, 1);
  return { places, piles };
}

// Le cadre de la caméra, resserré sur la mêlée : { x, y, zoom }, où (x, y) est le point du champ au centre de l'écran.
// Toutes les places tiennent dans la partie libre de l'écran (hors cartes et commandes), avec camera.margePx autour.
export function cadreDeLaMelee(places, r, largeur, hauteur) {
  const libre = { largeur: largeur - r.margeDroitePx, hauteur: hauteur - r.hauteurDesCartesPx };
  const demi = r.taillePx / 2;
  const points = [...places.values()];
  if (!points.length) return { x: largeur / 2, y: hauteur / 2, zoom: 1 };
  const gauche = Math.min(...points.map((p) => p.x)) - demi - r.camera.margePx;
  const droite = Math.max(...points.map((p) => p.x)) + demi + r.camera.margePx;
  const dessus = Math.min(...points.map((p) => p.y)) - demi - r.barre.ecartPx - r.barre.hauteurPx - r.camera.margePx / 2;
  const dessous = Math.max(...points.map((p) => p.y)) + demi + r.camera.margePx / 2;
  const zoom = Math.max(1, Math.min(r.camera.zoomMax, libre.largeur / (droite - gauche), libre.hauteur / (dessous - dessus)));
  // Le milieu de la mêlée doit tomber au milieu de la partie libre, pas au milieu de l'écran.
  const x = (gauche + droite) / 2 - (libre.largeur / 2 - largeur / 2) / zoom;
  const y = (dessus + dessous) / 2 - (libre.hauteur / 2 - hauteur / 2) / zoom;
  const borner = (valeur, taille) => Math.min(taille - taille / (2 * zoom), Math.max(taille / (2 * zoom), valeur));
  return { x: borner(x, largeur), y: borner(y, hauteur), zoom };
}
