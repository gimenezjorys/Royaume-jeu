// Ce que le personnage porte dans un intérieur : quelques cases, un article par case (les 4 cases d'inventaire du bas).
// La pile ne vit que le temps de la visite ; ce qui reste en sortant retourne au stock.

export function creerPile(cases) {
  const articles = []; // un idRessource par case occupée

  return {
    cases,
    contenu: () => [...articles],
    place: () => cases - articles.length,
    compter: (idRessource) => articles.filter((id) => id === idRessource).length,
    // Ajoute jusqu'à remplir les cases. Renvoie ce qui a vraiment été pris.
    ajouter(idRessource, nombre) {
      const pris = Math.max(0, Math.min(nombre, cases - articles.length));
      for (let i = 0; i < pris; i++) articles.push(idRessource);
      return pris;
    },
    // Retire jusqu'à ce nombre d'articles de cette ressource. Renvoie ce qui a vraiment été retiré.
    retirer(idRessource, nombre) {
      let retires = 0;
      while (retires < nombre && articles.includes(idRessource)) {
        articles.splice(articles.lastIndexOf(idRessource), 1);
        retires++;
      }
      return retires;
    },
    // Vide la pile et renvoie son contenu en lot { idRessource: nombre }.
    vider() {
      const lot = {};
      for (const id of articles.splice(0)) lot[id] = (lot[id] || 0) + 1;
      return lot;
    },
  };
}
