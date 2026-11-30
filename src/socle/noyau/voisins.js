// Royaumes voisins (V1, mission Paulin 7 ; serveur/cloudflare/voisins.js ; data/socle/noyau clé voisins) : la copie de
// son royaume déposée sur le serveur, les voisins de renommée proche, les rapports d'attaque, le classement de renommée.
// Sans compte ou hors ligne, rien ne part : voisins() rend une liste vide et la guerre prend ses bots.

import { lireDonnees } from './donnees.js';
import { maintenant } from './calendrier.js';
import { appelerLeServeur, pseudoConnecte } from './serveur.js';

let derniereCopie = 0;

function reglages() {
  return lireDonnees('socle/noyau').voisins;
}

// La copie (A8, guerre), le rang et la renommée (B5, socle/progression), lus à l'envoi : ces modules sont chargés bien
// avant, et les lire au moment de l'envoi évite un import croisé au démarrage.
async function copieRangEtRenommee() {
  const [{ copieDeMonRoyaume }, { rangDuJoueur, renommee }] = await Promise.all([import('../../guerre/guerre.js'), import('../progression/progression.js')]);
  return { copie: copieDeMonRoyaume(), rang: rangDuJoueur().id, renommee: Math.max(0, Math.floor(renommee())) };
}

// Dépose la copie de son royaume, au plus toutes les copieSecondes (forcer : sans attendre). Une renommée montée au-dessus
// du plafond du jour est renvoyée au plus haut permis. Rend { ok } ou { ok: false, raison }.
export async function envoyerMaCopie({ forcer = false } = {}) {
  if (!pseudoConnecte()) return { ok: false, raison: 'pas_connecte' };
  if (!forcer && maintenant() - derniereCopie < reglages().copieSecondes * 1000) return { ok: false, raison: 'trop_tot' };
  const corps = await copieRangEtRenommee();
  let reponse = await appelerLeServeur('/voisins/copie', { methode: 'PUT', avecJeton: true, corps });
  if (!reponse.ok && reponse.raison === 'renommee' && Number.isInteger(reponse.permis)) {
    reponse = await appelerLeServeur('/voisins/copie', { methode: 'PUT', avecJeton: true, corps: { ...corps, renommee: reponse.permis } });
  }
  if (reponse.ok) derniereCopie = maintenant();
  return reponse;
}

// [{ pseudo, rang, renommee, copie }] : jamais soi-même ni un membre de sa partie commune ; [] sans compte ou hors ligne.
export async function voisins() {
  if (!pseudoConnecte()) return [];
  const reponse = await appelerLeServeur('/voisins', { methode: 'GET', avecJeton: true });
  return reponse.ok ? reponse.voisins : [];
}

// rapport : { pour (pseudo du royaume attaqué), ...le reste, gardé tel quel }. Rend { ok } ou { ok: false, raison }.
export async function envoyerUnRapport(rapport) {
  if (!pseudoConnecte()) return { ok: false, raison: 'pas_connecte' };
  const { pour, ...contenu } = rapport ?? {};
  return appelerLeServeur('/voisins/rapport', { avecJeton: true, corps: { pour, rapport: contenu } });
}

// Les attaques subies, la plus récente d'abord : [{ id, de, moment, rapport }] ; [] sans compte ou hors ligne.
export async function rapportsDAttaque() {
  if (!pseudoConnecte()) return [];
  const reponse = await appelerLeServeur('/voisins/rapports', { methode: 'GET', avecJeton: true });
  return reponse.ok ? reponse.rapports : [];
}

// { liste: [{ pseudo, rang, renommee }], moi: { pseudo, renommee, place } }, ou null sans compte ou hors ligne.
export async function classementDeRenommee() {
  if (!pseudoConnecte()) return null;
  const reponse = await appelerLeServeur('/voisins/classement', { methode: 'GET', avecJeton: true });
  return reponse.ok ? { liste: reponse.liste, moi: reponse.moi } : null;
}
