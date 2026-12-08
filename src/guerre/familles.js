// Les familles des héros et des bêtes (V3, mission JA3 ; audit E9, P14). Pur : aucun import, ni page, ni état du jeu.
// Chaque fiche de héros ou de bête a une famille (champ famille : garde, chasseur, soigneur, bete). Dans une équipe,
// 2 membres de la même famille donnent à toute l'équipe un petit bonus, 3 un plus fort. simulation.js l'applique au début
// du combat (le jeu et le serveur font donc le même calcul) ; les écrans (préparation, équipe) l'écrivent en clair.
// Données : data/guerre/equilibrage.json, clé familles ({ statistique, paliers: { "2": part, "3": part }, couleur, texte }).

// Les champs d'une unité de combat que chaque statistique d'un membre fait grandir.
const CHAMPS = { vie: ['vieMax', 'vie'], force: ['attaque'], defense: ['defense'], agilite: ['vitesse'] };
const ARRONDIS = ['vieMax', 'vie'];

// La famille d'une fiche (genre : 'heros' ou 'bete'), ou null.
export function familleDeLaFiche(g, genre, id) {
  const fiches = genre === 'bete' ? g.betes : g.heros;
  const fiche = id && !String(id).startsWith('_') ? fiches?.[id] : null;
  return fiche?.famille && g.familles?.[fiche.famille] ? fiche.famille : null;
}

// Les bonus actifs d'une équipe, d'après la famille de chacun (null pour qui n'en a pas : personnage, troupes) :
// [{ famille, nombre, palier, statistique, part }], le palier le plus haut atteint par chaque famille réunie.
export function bonusDesFamilles(g, familles) {
  const comptes = {};
  for (const famille of familles) if (famille && g.familles?.[famille]) comptes[famille] = (comptes[famille] || 0) + 1;
  return Object.entries(comptes).flatMap(([famille, nombre]) => {
    const { statistique, paliers } = g.familles[famille];
    const palier = Object.keys(paliers).map(Number).filter((n) => n <= nombre).sort((a, b) => b - a)[0];
    return palier ? [{ famille, nombre, palier, statistique, part: paliers[palier] }] : [];
  });
}

// Au début du combat c : les bonus des familles de l'équipe s'appliquent à tous ses combattants, une seule fois
// (c.familles les garde, pour l'écran et pour ne pas les poser deux fois). Rend c.familles.
export function appliquerLesFamilles(g, c) {
  if (c.familles) return c.familles;
  c.familles = bonusDesFamilles(g, c.equipe.map((unite) => unite.famille));
  for (const { statistique, part } of c.familles) {
    for (const unite of c.equipe) {
      for (const champ of CHAMPS[statistique] || []) {
        const valeur = unite[champ] * (1 + part);
        unite[champ] = ARRONDIS.includes(champ) ? Math.round(valeur) : valeur;
      }
    }
  }
  return c.familles;
}
