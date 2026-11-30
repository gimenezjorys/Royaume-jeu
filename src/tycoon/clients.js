// Clients du magasin, repris de Fort Boutique : des types avec patience, panier, pourboire et paie,
// qui arrivent à partir d'un certain jour. Fiches dans data/tycoon/equilibrage.json (clients).
// Ils entrent dans la pièce du magasin (interieurMagasin.js) et attendent d'être servis au comptoir.

import { lireDonnees } from '../socle/noyau/noyau.js';

// Types de clients possibles un jour donné.
export function typesDisponibles(numeroDuJour) {
  const clients = lireDonnees('tycoon').clients;
  return Object.entries(clients)
    .filter(([, fiche]) => numeroDuJour >= fiche.desLeJour)
    .map(([id, fiche]) => ({ id, ...fiche }));
}

// Tire un type de client selon sa part, avec un générateur aléatoire fourni (0 à 1).
export function tirerClient(numeroDuJour, aleatoire = Math.random) {
  const types = typesDisponibles(numeroDuJour);
  const total = types.reduce((somme, type) => somme + type.part, 0);
  let seuil = aleatoire() * total;
  for (const type of types) {
    seuil -= type.part;
    if (seuil <= 0) return type;
  }
  return types[0];
}

// Ce que paie un client servi à la main : prix × articles × sa paie, plus son pourboire.
// pourboireFois : multiplicateur du pourboire (1,5 pendant un rush). Le résultat n'est pas arrondi : le stock garde
// les fractions, l'affichage les cache.
export function montantPaye(type, prix, articles = 1, pourboireFois = 1) {
  return prix * articles * type.paie * (1 + type.pourboire * pourboireFois);
}
