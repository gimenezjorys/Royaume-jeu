// L'heure réelle, celle du téléphone, pour ce qui dépend du vrai temps : durée d'une absence, jour qui change.
// À ne pas confondre avec le temps de jeu de l'horloge, qui n'avance que quand le jeu est ouvert.
// Repris de Fort Boutique : tout le jeu demande l'heure ici, ce qui permet de l'avancer en test.

const MS_PAR_SECONDE = 1000;
const MS_PAR_MINUTE = 60 * MS_PAR_SECONDE;
const MS_PAR_HEURE = 60 * MS_PAR_MINUTE;
const MS_PAR_JOUR = 24 * MS_PAR_HEURE;

let decalage = 0;

// L'heure réelle en millisecondes, comme Date.now().
export function maintenant() {
  return Date.now() + decalage;
}

// Pour les tests : fait comme si ce temps s'était écoulé (« horloge + 1 jour »).
export function avancerLHeure(millisecondes) {
  decalage += millisecondes;
}

// Numéro du jour, le même pour tous les joueurs. Il change à minuit en temps universel,
// soit à 1 h ou 2 h du matin en France, comme dans Fort Boutique.
export function numeroDuJour(instant = maintenant()) {
  return Math.floor(instant / MS_PAR_JOUR);
}

export function tempsAvantJourSuivant(instant = maintenant()) {
  return (numeroDuJour(instant) + 1) * MS_PAR_JOUR - instant;
}

// Découpe une durée en millisecondes pour l'afficher : { jours, heures, minutes, secondes }.
export function decouperDuree(millisecondes) {
  const duree = Math.max(0, millisecondes);
  return {
    jours: Math.floor(duree / MS_PAR_JOUR),
    heures: Math.floor((duree % MS_PAR_JOUR) / MS_PAR_HEURE),
    minutes: Math.floor((duree % MS_PAR_HEURE) / MS_PAR_MINUTE),
    secondes: Math.floor((duree % MS_PAR_MINUTE) / MS_PAR_SECONDE),
  };
}
