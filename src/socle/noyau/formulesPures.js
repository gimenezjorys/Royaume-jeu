// Les formules de l'économie : la seule source du calcul (V2, G3+), sans aucun import ni accès au jeu. Chaque fonction
// reçoit les réglages qu'elle lit (data/socle/economie/equilibrage.json). Le jeu les appelle par
// src/socle/economie/formules.js (mêmes noms qu'avant pour toutes les zones) ; le serveur
// (serveur/cloudflare/vraisemblance.js) les appelle avec le même fichier de données, pour borner ce qu'une partie
// annonce. Une formule se change ici, et nulle part ailleurs.

// Coût du niveau N = coût de base × croissance^(N−1), pour chaque ressource du coût. Une fiche avec hautsNiveaux
// ({ apresNiveau, croissance }, V3-R6) ralentit la hausse au-delà de apresNiveau : chaque niveau de plus coûte
// croissance fois le précédent, pour que les niveaux 11 à 25 restent à la portée du revenu du moment.
export function coutDuNiveauPur(regles, fiche, niveau) {
  const croissance = fiche.croissanceDuCout ?? regles.formules.croissanceDuCout;
  const haut = fiche.hautsNiveaux;
  const facteur = haut && niveau > haut.apresNiveau
    ? Math.pow(croissance, haut.apresNiveau - 1) * Math.pow(haut.croissance, niveau - haut.apresNiveau)
    : Math.pow(croissance, niveau - 1);
  const cout = {};
  for (const [id, base] of Object.entries(fiche.coutDeBase)) cout[id] = Math.round(base * facteur);
  return cout;
}

// La durée « d'aujourd'hui » vers le niveau N (base × croissance^(N−1)), jamais plus que le plafond.
function dureeDeLaFormule(regles, base, niveau) {
  const { croissance, plafondSecondes } = regles.duree;
  return Math.min(plafondSecondes, base * Math.pow(croissance, niveau - 1));
}

// Durée de l'amélioration vers le niveau N, en secondes de jeu (phase 8, mission Romain 4 : un début rapide).
// - Les premiers niveaux suivent la table premiersNiveaux (niveau 1 = la rénovation, niveau 2 = 30 s pour la gemme du
//   tutoriel, 5 s…) ;
// - au-delà, la durée monte en pente douce jusqu'à rejoindre, au niveau rejoindreAuNiveau, la formule d'aujourd'hui,
//   qui vaut ensuite pour les hauts niveaux ;
// - une fiche peut être un cran plus lente (decalageDuRythme, le manoir), avoir sa propre durée de rénovation
//   (dureeDeRenovation, plus longue pour les bâtiments débloqués plus tard), ou garder sa propre base (dureeDeBase,
//   l'ancienne formule ; 0 = toujours immédiat). 0 seconde : le chantier finit au tic suivant.
export function dureeDuNiveauPure(regles, fiche, niveau) {
  const { baseSecondes, premiersNiveaux, rejoindreAuNiveau } = regles.duree;
  if (fiche.dureeDeBase !== undefined) return Math.round(dureeDeLaFormule(regles, fiche.dureeDeBase, niveau));
  if (niveau <= 1 && fiche.dureeDeRenovation !== undefined) return fiche.dureeDeRenovation;
  const rang = niveau + (fiche.decalageDuRythme ?? 0);
  const longueur = premiersNiveaux.length;
  if (rang <= longueur) return premiersNiveaux[Math.max(0, rang - 1)];
  const derniere = premiersNiveaux[longueur - 1];
  const cible = dureeDeLaFormule(regles, baseSecondes, rejoindreAuNiveau);
  if (rang >= rejoindreAuNiveau || derniere <= 0) return Math.round(dureeDeLaFormule(regles, baseSecondes, rang));
  return Math.round(derniere * Math.pow(cible / derniere, (rang - longueur) / (rejoindreAuNiveau - longueur)));
}

// Paliers : la production d'un poste est multipliée à chaque niveau de la liste atteint.
export function multiplicateurDePalierPur(regles, niveau) {
  const { niveaux, multiplicateur } = regles.paliers;
  return Math.pow(multiplicateur, niveaux.filter((palier) => niveau >= palier).length);
}

// Production = base × niveau × (1 + bonus × villageois) × bonheur × paliers, par minute, pour chaque ressource produite.
export function productionParMinutePure(regles, fiche, niveau, villageois = 0, bonheur = 1) {
  const palier = fiche.paliers ? multiplicateurDePalierPur(regles, niveau) : 1;
  const facteur = niveau * (1 + regles.formules.bonusParVillageois * villageois) * bonheur * palier;
  const production = {};
  for (const [id, base] of Object.entries(fiche.productionDeBase ?? {})) production[id] = base * facteur; // sans production : rien
  return production;
}
