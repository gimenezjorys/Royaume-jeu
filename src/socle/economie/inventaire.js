// Inventaire générique, repris de l'idée de Fort Boutique (une seule réserve pour tout) et élargi :
// or, blé, bois, épées, matériaux rares sont tous des ressources dans le même tableau { idRessource: nombre }.
// Ces fonctions travaillent sur n'importe quel tableau de ce genre ; le stock du royaume est dans stock.js.

export function quantiteDans(reserve, idRessource) {
  return reserve[idRessource] || 0;
}

// Ajoute, en respectant un plafond facultatif. Renvoie ce qui a vraiment été ajouté.
export function ajouterDans(reserve, idRessource, nombre, plafond = Infinity) {
  const avant = quantiteDans(reserve, idRessource);
  const apres = Math.max(avant, Math.min(plafond, avant + Math.max(0, nombre)));
  reserve[idRessource] = apres;
  return apres - avant;
}

// Retire si la réserve suffit ; renvoie faux sinon, sans rien changer.
export function retirerDe(reserve, idRessource, nombre) {
  if (nombre < 0 || quantiteDans(reserve, idRessource) < nombre) return false;
  reserve[idRessource] -= nombre;
  return true;
}

// Vrai si tout un lot { idRessource: nombre } est disponible.
export function contient(reserve, lot) {
  return Object.entries(lot).every(([id, nombre]) => quantiteDans(reserve, id) >= nombre);
}
