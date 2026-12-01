// Royaumes voisins (V1, mission Paulin 7 ; serveur/cloudflare/voisins.js ; data/socle/noyau clé voisins) : la copie de
// son royaume déposée sur le serveur, les voisins de renommée proche, les rapports d'attaque, le classement de renommée.
// Sans compte ou hors ligne, rien ne part : voisins() rend une liste vide et la guerre prend ses bots.

import { lireDonnees } from './donnees.js';
import { maintenant } from './calendrier.js';
import { appelerLeServeur, pseudoConnecte } from './serveur.js';
import { capacitesDuServeur, cheminDeLaPartie } from './livre.js';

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
  let reponse = await appelerLeServeur(cheminDeLaPartie('/voisins/copie'), { methode: 'PUT', avecJeton: true, corps });
  if (!reponse.ok && reponse.raison === 'renommee' && Number.isInteger(reponse.permis)) {
    reponse = await appelerLeServeur(cheminDeLaPartie('/voisins/copie'), { methode: 'PUT', avecJeton: true, corps: { ...corps, renommee: reponse.permis } });
  }
  if (reponse.ok) derniereCopie = maintenant();
  return reponse;
}

// [{ pseudo, rang, renommee, copie }] : jamais soi-même ni un membre de sa partie commune ; [] sans compte ou hors ligne.
export async function voisins() {
  if (!pseudoConnecte()) return [];
  const reponse = await appelerLeServeur(cheminDeLaPartie('/voisins'), { methode: 'GET', avecJeton: true });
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

// ----- V2, mission M : les attaques tenues par le serveur, les alliances, les fiches des royaumes -----

// Vrai si le serveur sait tenir les attaques entre joueurs (GET /sante : attaques) et qu'un compte est connecté.
export async function attaquesEnLigne() {
  return Boolean(pseudoConnecte()) && (await capacitesDuServeur()).attaques === true;
}

function demander(chemin, corps) {
  return appelerLeServeur(cheminDeLaPartie(chemin), corps === undefined ? { methode: 'GET', avecJeton: true } : { avecJeton: true, corps });
}

// Le serveur fige le combat contre ce royaume : { ok, attaque: { id, contre, graine, armee, groupes, facteur } } ou
// { ok: false, raison (soi, inconnu, equipe, allies, essais, bouclier, protege, revanche) }. revanche : l'id de l'attaque subie.
export function commencerUneAttaque(contre, revanche = null) {
  return demander('/attaques/debut', { contre, ...(revanche ? { revanche } : {}) });
}

// Les gestes du combat partent au serveur, qui le rejoue : { ok, resultat: { issue, etoiles, butin, renommee } }.
export function finirUneAttaque(id, places, gestes) {
  return demander('/attaques/fin', { id, places, gestes });
}

// { rapports: [{ id, subie, avec, moment, issue, etoiles, lot, revanche }], bouclier, restantes }, ou null.
export async function rapportsDesAttaques() {
  if (!(await attaquesEnLigne())) return null;
  const reponse = await demander('/attaques/rapports');
  return reponse.ok ? reponse : null;
}

// Le départ et les gestes d'une attaque finie, pour la revoir : { attaque, gestes, resultat, de, contre } ou null.
export async function rejeuDeLAttaque(id) {
  const reponse = await demander(`/attaques/${id}/rejeu`);
  return reponse.ok ? reponse : null;
}

// [{ avec, etat (signee, proposee), par }] ; [] sans compte ou sans serveur qui sait faire.
export async function alliancesEnLigne() {
  if (!pseudoConnecte() || !(await capacitesDuServeur()).alliances) return null;
  const reponse = await demander('/alliances');
  return reponse.ok ? reponse.alliances : null;
}

// geste : proposer, accepter, refuser, rompre. Rend { ok, alliances } ou { ok: false, raison }.
export function changerLAlliance(geste, avec) {
  return demander(`/alliances/${geste}`, { avec });
}

// Les royaumes dont le pseudo commence par ces lettres : [{ pseudo, rang, renommee, guilde }].
export async function chercherDesRoyaumes(debut) {
  const reponse = await appelerLeServeur(`${cheminDeLaPartie('/royaumes')}&q=${encodeURIComponent(debut)}`, { methode: 'GET', avecJeton: true });
  return reponse.ok ? reponse.royaumes : [];
}

// La fiche d'un royaume et sa copie publique : { pseudo, rang, renommee, copie, guilde, alliance, allies, bouclier, refus } ou null.
export async function ficheDuRoyaume(pseudo) {
  const reponse = await demander(`/royaumes/${encodeURIComponent(pseudo)}`);
  return reponse.ok ? reponse : null;
}
