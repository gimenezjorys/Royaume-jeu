// Le village partagé à 1-4 joueurs (phase 5, document §3.6 ; B16 en coopération) : les rôles et les votes, côté ville.
// Le serveur garde qui tient quel rôle et les votes ouverts (serveur/village.js) ; ce fichier les lit et les présente.
// Chaque rôle a son gérant (data/ville, clé village.roles) : tant qu'aucun joueur présent ne tient le rôle, le gérant
// travaille ; dès qu'un joueur le prend, ce gérant se met en pause sur tous les téléphones du village.
// Au village à plusieurs, le manoir monte par un vote proposé par le maire (ville.js fait les travaux s'il passe).
// La ville branche aussi le stock partagé de socle/economie sur le lien du village (declarerTransport).
// Rien n'est sauvegardé ici : sans serveur, le jeu reste en solo et tous les gérants travaillent.

import { ecouter, envoyerAuVillage, etatDuVillage, lireDonnees, pseudoConnecte } from '../socle/noyau/noyau.js';
import { declarerTransport } from '../socle/economie/economie.js';

const ZONE = 'ville';
let retirerLeTransport = null;

function reglages() {
  return lireDonnees(ZONE).village;
}

function joueursPresents() {
  return etatDuVillage()?.joueurs ?? [];
}

// Le pseudo qui tient ce rôle s'il est présent au village, sinon null (le rôle est alors tenu par son gérant).
export function joueurDuRole(role) {
  const titulaire = etatDuVillage()?.roles?.[role] ?? null;
  return titulaire && joueursPresents().includes(titulaire) ? titulaire : null;
}

// Les rôles du village, prêts à afficher : [{ id, joueur, moi, gerant }] (gerant : le type de gérant qui le tient sans joueur).
export function rolesDuVillage() {
  const moi = pseudoConnecte();
  return Object.entries(reglages().roles)
    .filter(([id]) => !id.startsWith('_'))
    .map(([id, { gerant }]) => {
      const joueur = joueurDuRole(id);
      return { id, joueur, moi: Boolean(joueur) && joueur === moi, gerant };
    });
}

export function mesRoles() {
  return rolesDuVillage().filter((role) => role.moi).map((role) => role.id);
}

// Vrai si un joueur présent tient le rôle de ce type de gérant : le gérant ne fait alors rien.
export function gerantEnPause(typeDeGerant) {
  return rolesDuVillage().some((role) => role.gerant === typeDeGerant && role.joueur);
}

// Au village à plusieurs (au moins joueursPourVoter présents), le manoir monte par un vote.
export function manoirParVote() {
  return joueursPresents().length >= reglages().joueursPourVoter;
}

export function votesOuverts() {
  return etatDuVillage()?.votes ?? [];
}

// Prendre un rôle libre se fait tout de suite ; un rôle tenu par un autre joueur présent ouvre un vote.
export function prendreLeRole(role) {
  return envoyerAuVillage({ type: 'prendre_role', role });
}

export function quitterLeRole(role) {
  return envoyerAuVillage({ type: 'quitter_role', role });
}

export function voterAuVillage(idVote, oui) {
  return envoyerAuVillage({ type: 'voter', vote: idVote, oui });
}

// Le maire propose de monter le manoir au niveau donné ; seul le serveur décide s'il est bien maire.
export function proposerLeManoir(niveau) {
  return envoyerAuVillage({ type: 'proposer_manoir', niveau });
}

// Le stock partagé : les opérations de ce téléphone partent au village, celles des autres arrivent par operations_village.
function brancherLeStock({ village }) {
  if (village && !retirerLeTransport) {
    retirerLeTransport = declarerTransport({
      envoyer: (operations) => envoyerAuVillage({ type: 'operations', operations }),
      recevoir: (appliquer) => ecouter('operations_village', ({ operations }) => appliquer(operations)),
    });
  }
  if (!village && retirerLeTransport) {
    retirerLeTransport();
    retirerLeTransport = null;
  }
}

export function brancherLeVillage() {
  ecouter('village_change', brancherLeStock);
}
