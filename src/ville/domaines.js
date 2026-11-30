// Les autres domaines qui ont des bâtiments, tels que le démarrage les déclare (docs/contrats.md) :
// zone → module avec infosDuBatiment, ameliorer, et pour le tycoon recolter, commandes, mise en vente.
// Passer par ici évite que la ville importe le tycoon, qui importe déjà la ville.

const domaines = new Map();

export function declarerDomaine(zone, module) {
  domaines.set(zone, module);
}

export function domaine(zone) {
  return domaines.get(zone) ?? null;
}
