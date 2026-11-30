// Qui fait tourner la partie (phase 9, mission Paulin 9-1). En solo et dans la partie d'entraînement, ce téléphone :
// jeMene() est vrai, partieCommune() est null, rien ne change. Dans une partie commune, le serveur désigne le meneur
// (commune.js) : seul son téléphone avance l'horloge, joue les actions et écrit la partie ; les autres la suivent.
// Ce fichier n'importe rien : l'horloge, la sauvegarde, les emplacements et le serveur le lisent sans cycle d'imports.

// mode : 'solo', 'commune' ou 'entrainement' ; code : celui de la partie commune ; moi : le pseudo de ce téléphone ;
// meneur : le pseudo du meneur (null : personne, ou pas encore connu) ; membres : [{ pseudo, enLigne, version }] ;
// synchro : vrai quand ce téléphone a reçu l'état complet du meneur (ou mène).
const statut = { mode: 'solo', code: null, moi: null, meneur: null, createur: null, membres: [], synchro: false };

// Le mode de la partie en cours : 'solo', 'commune' ou 'entrainement'.
export function modeDeLaPartie() {
  return statut.mode;
}

// Vrai en solo, en entraînement et chez le meneur : seul ce téléphone avance l'horloge et écrit la partie.
export function jeMene() {
  return statut.mode !== 'commune' || (statut.meneur !== null && statut.meneur === statut.moi);
}

// null hors d'une partie commune ; sinon une copie { code, membres: [{ pseudo, enLigne }], meneur, moi, createur }.
export function partieCommune() {
  if (statut.mode !== 'commune') return null;
  const membres = statut.membres.map(({ pseudo, enLigne }) => ({ pseudo, enLigne }));
  return { code: statut.code, membres, meneur: statut.meneur, moi: statut.moi, createur: statut.createur };
}

// Le pseudo de ce téléphone dans la partie commune, null hors d'une partie commune.
export function moiDansLaCommune() {
  return statut.mode === 'commune' ? statut.moi : null;
}

// Vrai quand l'état du meneur est arrivé en entier (ou que ce téléphone mène).
export function communeSynchronisee() {
  return statut.synchro;
}

// Le statut tel quel (lecture seule, pour le noyau).
export function statutDeLaCommune() {
  return statut;
}

// Réservé au noyau (commune.js, entrainement.js) : change le statut.
export function poserLeStatut(changements) {
  Object.assign(statut, changements);
}

// Réservé au noyau : retour au solo (ouverture ratée d'une partie commune).
export function revenirAuSolo() {
  poserLeStatut({ mode: 'solo', code: null, moi: null, meneur: null, createur: null, membres: [], synchro: false });
}
