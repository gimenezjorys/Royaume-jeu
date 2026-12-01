// La part du grand livre dans la partie du noyau (livre.js), sans aucun import : la partie neuve et la migration la lisent.
// { dernier : id de la dernière ligne du grand livre jouée ; ouvert : le serveur tient les gemmes de cette partie ;
// gagne : cumul des gemmes gagnées en jeu depuis l'ouverture ; vu : cumul déjà déclaré ; depenses : file à valider ;
// dette : gemmes d'une dépense refusée, à rembourser }.

export function livreNeuf() {
  return { dernier: 0, ouvert: false, gagne: 0, vu: 0, depenses: [], dette: 0 };
}

// La partie du livre dans l'état, complétée si elle manque (une partie d'avant la mission M) : sans effet la fois suivante.
export function migrerLeLivre(partie) {
  const ancien = partie.livre && typeof partie.livre === 'object' ? partie.livre : {};
  partie.livre = { ...livreNeuf(), ...ancien, depenses: Array.isArray(ancien.depenses) ? ancien.depenses : [] };
  return partie;
}

