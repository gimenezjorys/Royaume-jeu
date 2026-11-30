// Les aptitudes des villageois (document §3.2, phase 6) : chaque villageois est plus ou moins doué pour chaque
// aptitude (agriculture, artisanat, commerce, construction), et chaque métier fait appel à l'une d'elles.
// Un villageois moyen compte comme un villageois d'avant (le bonus de data/socle/economie) ; un villageois doué
// compte plus, un autre moins : c'est le facteur de son niveau (data/ville, clé villageois.aptitudes).
// Les aptitudes d'un villageois s'écrivent { idAptitude: idNiveau }, par exemple { agriculture: 'bon', commerce: 'faible' }.
// Les talents de la question B1 sont devenus ces aptitudes. Villageois et héros restent deux familles séparées
// (question D6, recommandation A) : rien ici ne touche à la guerre.

import { lireDonnees } from '../socle/noyau/noyau.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).villageois.aptitudes;
}

// Les aptitudes du jeu, dans l'ordre des données.
export function listeDesAptitudes() {
  return reglages().liste;
}

function niveauDe(idNiveau) {
  return reglages().niveaux.find((niveau) => niveau.id === idNiveau) ?? null;
}

// Ce que vaut au travail un villageois sans aptitude connue : exactement un villageois d'avant les aptitudes.
function facteurNeutre() {
  return niveauDe(reglages().niveauNeutre).facteur;
}

// Ce que vaut un villageois pour cette aptitude. Une aptitude absente ou inconnue (ancienne partie, métier sans
// aptitude) compte comme neutre : la production ne dépend jamais d'une donnée manquante.
export function facteurDAptitude(villageois, idAptitude) {
  return niveauDe(villageois?.aptitudes?.[idAptitude])?.facteur ?? facteurNeutre();
}

// Tire un niveau selon les poids des données. auMoinsNeutre écarte les niveaux sous le niveau neutre.
function tirerUnNiveau(aleatoire, auMoinsNeutre) {
  const possibles = reglages().niveaux.filter((niveau) => !auMoinsNeutre || niveau.facteur >= facteurNeutre());
  let reste = aleatoire() * possibles.reduce((somme, niveau) => somme + niveau.poids, 0);
  for (const niveau of possibles) {
    reste -= niveau.poids;
    if (reste < 0) return niveau.id;
  }
  return possibles[possibles.length - 1].id;
}

// Les aptitudes d'un villageois qui arrive : un niveau tiré pour chacune.
export function aptitudesNeuves(aleatoire = Math.random) {
  return Object.fromEntries(listeDesAptitudes().map((id) => [id, tirerUnNiveau(aleatoire, false)]));
}

// Complète les aptitudes d'un villageois d'une ancienne partie : celles qu'il a déjà sont gardées telles quelles,
// celles qui manquent sont tirées au moins neutres. Il ne vaut donc jamais moins qu'avant, quel que soit son métier
// (question D18), et repasser ici ne change plus rien : la sauvegarde appelle la migration à chaque chargement.
export function aptitudesCompletees(anciennes, aleatoire = Math.random) {
  const connues = anciennes && typeof anciennes === 'object' ? anciennes : {};
  return Object.fromEntries(listeDesAptitudes().map((id) => [id, niveauDe(connues[id]) ? connues[id] : tirerUnNiveau(aleatoire, true)]));
}
