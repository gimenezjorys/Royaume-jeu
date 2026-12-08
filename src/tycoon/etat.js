// La partie tycoon de l'état : { batiments: { id: { niveau, chantier, reserve, rayon, bonusJusqua, postes, recette, etal, etalAttente, engraisJusqua, boostJusqua } }, commandes, reputation, marche, villes }.
// villes : la spécialité de chaque ville gardée ({ idVille: idSpecialite }, specialites.js).
// recette : la fabrication choisie (fiche à recettes), null = la première. etal : le butin posé à l'étal du magasin
// ({ idRessource: nombre }), etalAttente : secondes de jeu avant la prochaine vente. engraisJusqua : temps de jeu où finit l'engrais.
// boostJusqua : temps de jeu où finit le boost de production payé en gemmes (gemmesDuTycoon.js).
// reserve : ce que le bâtiment a produit et qu'on n'a pas encore récolté. rayon : ce qu'on y a mis en vente
// ({ idRessource: nombre } ; au magasin, un rayon par produit depuis V3-R3 : une ancienne partie garde son blé, le premier rayon).
// bonusJusqua : temps de jeu où finit le bonus de travail à la main. postes : l'état des postes de sa pièce (champs).
// achetes, verses (V1, Romain R2) : les postes achetés sur leur dalle et l'or déjà versé sur une dalle (postesAchetes.js).
// forge (V1.2, Romain R3) : forge.file : la pièce en cours au forgeron ({ piece, qualite, reste } ou null), une seule à la fois (forge.js).
// commandes (V3-R4) : liste (chaque commande : sorte, echeance en temps de jeu, doublee), piste (livraisons du jour réel,
// piste.js), pubs (pubs du jour pour doubler). Une ancienne partie garde ses commandes et sa réputation (qui donne son
// rang) ; une commande sans échéance la reçoit à son premier tic (commandes.js).
// Seul le tycoon la modifie ; les autres zones la lisent.

import { declarerPartieNeuve, lireDonnees, partieDe } from '../socle/noyau/noyau.js';
import { ficheDuMagasin } from './rayons.js';

export const ZONE = 'tycoon';

// Les postes d'une pièce qui s'achètent sur leur dalle (interieurs.<id>.aAcheter), marqués achetés.
function postesDejaLa(idBatiment) {
  const liste = lireDonnees(ZONE).interieurs?.[idBatiment]?.aAcheter || [];
  return Object.fromEntries(liste.map((a) => [a.poste, true]));
}

// Les clés qui commencent par « _ » sont des notes dans les données, pas des fiches.
export function fiches() {
  return Object.entries(lireDonnees(ZONE).batiments).filter(([cle]) => !cle.startsWith('_')).map(([, fiche]) => fiche);
}

// La recette en cours d'un bâtiment qui en a plusieurs (clé recettes de sa fiche), ou null.
export function recetteDe(idBatiment) {
  const { recettes } = ficheDe(idBatiment);
  if (!recettes) return null;
  const choisie = partieDe(ZONE)?.batiments?.[idBatiment]?.recette;
  return recettes.find((recette) => recette.id === choisie) || recettes[0];
}

// La fiche telle qu'elle produit en ce moment : celle des données, avec la production, la consommation,
// le rayon et la réserve de la recette choisie. Le magasin (fiche à rayons, V3-R3) : le produit qu'il vend en ce moment
// et la place de tous ses rayons ouverts (rayons.js).
export function ficheActive(idBatiment) {
  const fiche = ficheDe(idBatiment);
  if (fiche.rayons) return ficheDuMagasin(fiche);
  const recette = recetteDe(idBatiment);
  if (!recette) return fiche;
  const { productionDeBase, consommationDeBase, rayonDeBase, reserveDeBase } = recette;
  return { ...fiche, productionDeBase, consommationDeBase, rayonDeBase, reserveDeBase };
}

export function ficheDe(idBatiment) {
  const fiche = lireDonnees(ZONE).batiments[idBatiment];
  if (!fiche || idBatiment.startsWith('_')) throw new Error(`bâtiment inconnu du tycoon : ${idBatiment}`);
  return fiche;
}

function batimentNeuf(fiche) {
  return { niveau: fiche.niveauDeDepart, chantier: null, reserve: { ...fiche.reserveDeDepart }, rayon: {}, bonusJusqua: 0, postes: {}, recette: null, etal: {}, etalAttente: 0, engraisJusqua: 0, boostJusqua: 0, achetes: {}, verses: {}, dernierRush: null };
}

function commandesNeuves() {
  const { intervalleSecondes, auDebut } = lireDonnees(ZONE).commandes;
  return { liste: [], prochaineDans: auDebut?.intervalleSecondes ?? intervalleSecondes, numero: 0, jourDuRefus: 0, refusDuJour: 0, piste: null, pubs: null };
}

// Le marché : la commande spéciale du jour et la caravane en route (ou null).
function marcheNeuf() {
  return { speciale: null, caravane: null, voisins: null };
}

// La forge au repos : aucune pièce en cours.
function forgeNeuve() {
  return { file: null };
}

function partieNeuve() {
  const batiments = {};
  for (const fiche of fiches()) batiments[fiche.id] = batimentNeuf(fiche);
  return { batiments, commandes: commandesNeuves(), reputation: 0, marche: marcheNeuf(), villes: {}, forge: forgeNeuve() };
}

declarerPartieNeuve(ZONE, partieNeuve);

// Migration de ma partie de la sauvegarde : une ancienne partie garde tout ce qu'elle a (niveaux compris),
// ce qui manque prend la valeur de départ. Un bâtiment ajouté depuis arrive à son niveau de départ.
export function migrer(partieAncienne = {}) {
  const neuve = partieNeuve();
  const batiments = {};
  for (const [id, neuf] of Object.entries(neuve.batiments)) {
    const ancien = partieAncienne.batiments?.[id];
    batiments[id] = { ...neuf, ...ancien };
    // V1 (Romain R2) : une partie d'avant les dalles avait tous ses postes ; ils restent là.
    if (ancien && !ancien.achetes) batiments[id].achetes = postesDejaLa(id);
  }
  return { ...neuve, ...partieAncienne, batiments, commandes: { ...neuve.commandes, ...partieAncienne.commandes }, marche: { ...neuve.marche, ...partieAncienne.marche }, villes: { ...partieAncienne.villes }, forge: { ...neuve.forge, ...partieAncienne.forge } };
}

export function partie() {
  return partieDe(ZONE);
}

export function batiment(idBatiment) {
  return partie().batiments[ficheDe(idBatiment).id];
}
