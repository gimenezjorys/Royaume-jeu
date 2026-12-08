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

// Tire un type de client selon sa part, avec un générateur aléatoire fourni (0 à 1). partDesRiches (0 à 1, le rang
// de marchand : rangs.js) : les clients qui prennent le plus cher font au moins cette part des arrivées.
export function tirerClient(numeroDuJour, aleatoire = Math.random, partDesRiches = 0) {
  const types = avecLesRiches(typesDisponibles(numeroDuJour), partDesRiches);
  const total = types.reduce((somme, type) => somme + type.part, 0);
  let seuil = aleatoire() * total;
  for (const type of types) {
    seuil -= type.part;
    if (seuil <= 0) return type;
  }
  return types[0];
}

// Les parts, relevées pour que les clients riches (prendLePlusCher) fassent au moins partDesRiches des arrivées.
function avecLesRiches(types, partDesRiches) {
  const riches = types.filter((type) => type.prendLePlusCher);
  const autres = types.reduce((somme, type) => somme + (type.prendLePlusCher ? 0 : type.part), 0);
  const voulu = Math.min(partDesRiches, 0.9);
  if (!riches.length || !(voulu > 0) || !(autres > 0)) return types;
  const partVoulue = (voulu / (1 - voulu)) * autres / riches.length;
  return types.map((type) => (type.prendLePlusCher ? { ...type, part: Math.max(type.part, partVoulue) } : type));
}

// Ce que paie un client servi à la main : prix × articles × sa paie, plus son pourboire.
// pourboireFois : multiplicateur du pourboire (1,5 pendant un rush). Le résultat n'est pas arrondi : le stock garde
// les fractions, l'affichage les cache.
export function montantPaye(type, prix, articles = 1, pourboireFois = 1) {
  return prix * articles * type.paie * (1 + type.pourboire * pourboireFois);
}

// ----- V3 (mission Romain R3) : le client demande un produit, et servir soi-même grandit avec le magasin -----

function reglages() {
  return lireDonnees('tycoon').clientsDuMagasin;
}

// Le panier d'un client au niveau du magasin, jusqu'à ce que les mains portent (panierMax).
export function panierDuNiveau(type, niveau) {
  const { parNiveau, panierMax } = reglages();
  return Math.max(1, Math.min(Math.max(panierMax, type.panier), Math.floor(type.panier * (1 + parNiveau.panier * (niveau - 1)))));
}

// Ce que le niveau du magasin ajoute à ce que paie un client servi à la main.
export function facteurDePrixDuNiveau(niveau) {
  return 1 + reglages().parNiveau.prix * (niveau - 1);
}

// Le produit qu'un client vient chercher parmi ceux des rayons ouverts. prix(id) : son prix ; garni(id) : vrai s'il y
// en a en rayon. Le client riche (prendLePlusCher) prend le plus cher disponible ; les autres choisissent le plus
// souvent (partEnRayon) parmi ce qui est en rayon.
export function produitDemande(type, ouverts, { prix, garni }, aleatoire = Math.random) {
  const garnis = ouverts.filter(garni);
  if (type.prendLePlusCher) return (garnis.length ? garnis : ouverts).reduce((cher, id) => (prix(id) > prix(cher) ? id : cher));
  const choix = garnis.length && aleatoire() < reglages().partEnRayon ? garnis : ouverts;
  return choix[Math.floor(aleatoire() * choix.length)];
}
