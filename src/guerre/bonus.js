// Les bonus que d'autres zones donnent à la guerre (30 nov. 2026 ; demande de B3 : les pages du journal du grand-père
// promettaient « +1 % de butin » et « +1 % d'expérience » que personne n'appliquait). Une zone déclare un facteur
// (declarerFacteurDeGuerre('butin' ou 'experience', () => 1,03)) ; le combat multiplie par leur produit.

const facteurs = { butin: [], experience: [] };

export function declarerFacteurDeGuerre(genre, fonction) {
  facteurs[genre].push(fonction);
}

export function facteurDeGuerre(genre) {
  return facteurs[genre].reduce((produit, fonction) => produit * fonction(), 1);
}
