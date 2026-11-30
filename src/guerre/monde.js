// Le monde à libérer (V1, mission A5 ; conception §12.2) : 4 contrées, chacune avec 3 villages pris et la place forte de
// son seigneur (une ville de villes.js), puis la capitale du Régent. Un village pris s'attaque par un combat normal,
// sans murs (préparation, étoiles) ; le libérer est définitif : son butin, un coffre, de la renommée, et ses villageois
// rejoignent le royaume. On peut le rejouer pour ses étoiles. Verrous : les contrées dans l'ordre (la place forte de la
// précédente est tombée), les villages d'une contrée l'un après l'autre, la place forte après villagesPourLaPlaceForte
// villages libres, la capitale après les 4 places fortes. Une place forte qui tombe libère les villages encore pris de
// sa contrée. Ancienne partie : les villages d'une contrée dont la place forte est déjà tombée sont dus (etat.js) et
// libérés au chargement, avec leurs récompenses.
// Réglages : data/guerre/equilibrage.json, clé monde. État : etat.guerre.monde = { villages: { id: true }, dus: [ids] }.
// Les étoiles d'un village sont celles du lieu village:<id> (lieux.js). Événement émis : village_libere.

import { ecouter, emettre, jeMene, texte } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { donnerUnCoffre } from '../ville/ville.js';
import { ZONE, donnees, entrees, partie } from './etat.js';
import { membre } from './heros.js';
import { lotConnu, membresOccupes, texteDuLot } from './expeditions.js';
import { combatEnCours, commencerCombatDeVillage, declarerSuiteDuCombat } from './combat.js';
import { etoilesDuLieu } from './lieux.js';
import { declarerContributionDuSiege, declarerVerrouDeVille, etatDeLaVille, nomDeLaVille } from './villes.js';
import { nomDuSeigneur, seigneurEnTreve } from './diplomatie.js';

function reglages() {
  return donnees().monde;
}

function etat() {
  return partie().monde;
}

export function listeDesContrees() {
  return reglages().contrees;
}

export function ficheDuVillage(id) {
  const fiche = reglages().villages[id];
  if (!fiche || id.startsWith('_')) throw new Error(`village inconnu : ${id}`);
  return fiche;
}

export function nomDuVillage(id) {
  return texte(ZONE, `village.${id}.nom`);
}

export function villagesDeLaContree(idContree) {
  return entrees(reglages().villages).filter((fiche) => fiche.contree === idContree);
}

// La contrée dont cette ville est la place forte, ou null.
export function contreeDeLaVille(idVille) {
  return listeDesContrees().find((contree) => contree.placeForte === idVille) || null;
}

function tombee(idVille) {
  return etatDeLaVille(idVille).prise;
}

// Une contrée s'ouvre quand la place forte de la précédente est tombée (la première est ouverte).
export function contreeOuverte(idContree) {
  const rang = listeDesContrees().findIndex((contree) => contree.id === idContree);
  return rang === 0 || (rang > 0 && tombee(listeDesContrees()[rang - 1].placeForte));
}

function estLibre(id) {
  return Boolean(etat().villages[id]);
}

// 'libere', 'pris' (on peut l'attaquer) ou 'ferme' (sa contrée est fermée, ou le village d'avant est encore pris).
export function etatDuVillage(id) {
  if (estLibre(id)) return 'libere';
  const { contree } = ficheDuVillage(id);
  if (!contreeOuverte(contree)) return 'ferme';
  const voisins = villagesDeLaContree(contree);
  const precedent = voisins[voisins.findIndex((fiche) => fiche.id === id) - 1];
  return !precedent || estLibre(precedent.id) ? 'pris' : 'ferme';
}

export function etoilesDuVillage(id) {
  return etoilesDuLieu(`village:${id}`);
}

// Le nom que les autres voies utilisent (la carte du monde) : [{ id, contree, etat, etoiles, x, y }].
export function villagesDuMonde() {
  return entrees(reglages().villages).map(({ id, contree, x, y }) => ({ id, contree, etat: etatDuVillage(id), etoiles: etoilesDuVillage(id), x, y }));
}

function villagesLibres(idContree) {
  return villagesDeLaContree(idContree).filter((fiche) => estLibre(fiche.id)).length;
}

// Les contrées libérées : les places fortes tombées, plus la capitale (le rang du joueur les compte : 5 fait un roi).
export function contreesLiberees() {
  return listeDesContrees().filter((contree) => tombee(contree.placeForte)).length + Number(tombee(reglages().capitale));
}

// Le verrou d'une ville du monde (villes.js) : null si elle est ouverte, { cle, variables } du texte qui dit pourquoi
// elle est fermée, undefined si elle n'est pas du monde (son étape de la carte décide alors).
function verrouDeLaVille(idVille) {
  const contrees = listeDesContrees();
  if (idVille === reglages().capitale) {
    return contrees.every((contree) => tombee(contree.placeForte)) ? null : { cle: 'ville.fermee.capitale', variables: { n: contrees.length } };
  }
  const rang = contrees.findIndex((contree) => contree.placeForte === idVille);
  if (rang < 0) return undefined;
  if (!contreeOuverte(contrees[rang].id)) return { cle: 'ville.fermee.contree', variables: { nom: nomDeLaVille(contrees[rang - 1].placeForte) } };
  if (seigneurEnTreve(contrees[rang].id)) return { cle: 'ville.fermee.treve', variables: {} }; // trêve signée (diplomatie.js, B6)
  const n = reglages().villagesPourLaPlaceForte;
  const libres = villagesLibres(contrees[rang].id);
  return libres >= n ? null : { cle: 'ville.fermee.villages', variables: { n, libres } };
}

// Pourquoi on ne peut pas attaquer ce village : 'ferme', 'treve' (trêve avec le seigneur de sa contrée), 'parfait' (libre avec toutes ses étoiles), 'combat' (un autre
// est en cours), 'equipe', ou null.
export function raisonDeNePasAttaquerLeVillage(id, uids) {
  const ici = etatDuVillage(id);
  if (ici === 'ferme') return 'ferme';
  if (ici === 'pris' && seigneurEnTreve(ficheDuVillage(id).contree)) return 'treve'; // trêve signée (diplomatie.js, B6)
  if (ici === 'libere' && etoilesDuVillage(id) >= reglages().etoilesMax) return 'parfait';
  if (combatEnCours() && !combatEnCours().issue) return 'combat';
  const occupes = membresOccupes();
  if (!uids.length || uids.length > donnees().expeditions.membresMax || uids.some((uid) => occupes.has(uid) || !membre(uid))) return 'equipe';
  return null;
}

// Lance le combat du village avec l'équipe choisie (écran de préparation, puis la scène de combat). Renvoie le combat, ou null.
export function attaquerLeVillage(id, uids) {
  const raison = raisonDeNePasAttaquerLeVillage(id, uids);
  if (raison === 'treve') afficherMessage(ZONE, 'village.refus.treve', { seigneur: nomDuSeigneur(ficheDuVillage(id).contree) });
  if (raison) return null;
  const fiche = ficheDuVillage(id);
  const { etape } = listeDesContrees().find((contree) => contree.id === fiche.contree);
  return commencerCombatDeVillage(etape, uids, fiche.ennemis, id);
}

// Libère le village, une seule fois : son butin, son coffre, sa renommée, et ses villageois partent pour le royaume
// (village_libere). avecSaPlaceForte : il est libéré par la chute de son seigneur, sans combat. Renvoie faux s'il était déjà libre.
export function libererLeVillage(id, { avecSaPlaceForte = false } = {}) {
  const fiche = ficheDuVillage(id);
  if (estLibre(id)) return false;
  etat().villages[id] = true;
  const lot = encaisser(lotConnu(fiche.butin));
  donnerUnCoffre(fiche.coffre);
  emettre('village_libere', { id, contree: fiche.contree, villageois: fiche.villageois });
  const variables = { nom: nomDuVillage(id), n: fiche.villageois, coffre: texte(ZONE, `village.coffre.${fiche.coffre}`), renommee: fiche.renommee, lot: texteDuLot(lot) };
  afficherMessage(ZONE, avecSaPlaceForte ? 'village.libere.avec' : 'village.libere', variables);
  return true;
}

function libererAvecLaPlaceForte(idVille) {
  const contree = contreeDeLaVille(idVille);
  if (!contree) return;
  for (const fiche of villagesDeLaContree(contree.id)) libererLeVillage(fiche.id, { avecSaPlaceForte: true });
}

// Ancienne partie : les villages dus par la migration sont libérés, là où la partie avance.
function libererLesVillagesDus() {
  if (!jeMene()) return;
  for (const id of etat().dus.splice(0)) if (reglages().villages[id]) libererLeVillage(id, { avecSaPlaceForte: true });
}

export function brancherLeMonde() {
  declarerVerrouDeVille(verrouDeLaVille);
  declarerSuiteDuCombat('village', ({ village, issue }) => { if (village && issue === 'victoire') libererLeVillage(village); });
  declarerContributionDuSiege('apresLaPrise', libererAvecLaPlaceForte);
  ecouter('partie_chargee', libererLesVillagesDus);
}
