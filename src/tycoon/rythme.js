// Le rythme d'un bâtiment du tycoon (V4-J4, décision V4-3) : ce qu'il produit par minute, en tout ou pour un poste de sa
// pièce, et ce qui le pousse (les boosts). Une seule source : la pièce (socle/rendu, boucle.js) et son habillage (V4-J5)
// lisent ces chiffres. Le rythme compte ce que compte la production (production.js) : niveau, villageois, bonheur, postes
// achetés, nuit, travail, engrais, gemmes, réputation.
// Part d'un poste : un poste acheté sur sa dalle apporte bonusParPosteAchete de la base (sa fiche) ; les postes qui
// produisent sans s'acheter (PRODUCTEURS) se partagent la base à parts égales. Un autre poste ne produit pas (null).
// La boucle de la pièce, déclarée au moule commun : ce que le bâtiment a produit (sa réserve) s'empile sur le poste qui
// le recueille (la sortie d'un atelier, le comptoir du magasin), sinon à côté de chaque poste qui produit (les champs) ;
// on la ramasse en passant. Les matières viennent du stock toutes seules tant qu'on est dans la pièce (alimenter).
// Réglages : data/tycoon/equilibrage.json, clés travailALaMain et batiments.<id>.bonusParPosteAchete.

import { emettre, formatDeLaLangue, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { ajouter, facteurDuMoment, nomDeRessource, placeLibre, quantite } from '../socle/economie/economie.js';
import { declarerBoucle } from '../socle/rendu/rendu.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';
import { facteurDeBonheur, travailDesVillageois } from '../ville/ville.js';
import { productionDuNiveau, reserveMax } from './batiments.js';
import { ZONE, batiment, ficheActive, ficheDe } from './etat.js';
import { bonusDeReputation, manqueUneMatiere, mettreEnVente, miseEnVentePossible } from './production.js';
import { facteurDeTravail, partDuBonus, travaillerAuPoste } from './travail.js';
import { facteurDEngrais } from './engrais.js';
import { facteurDeBoost } from './gemmesDuTycoon.js';
import { tousLesRayons } from './rayons.js';

const A_LA_MAIN = 'main';
// Les postes qui produisent (un champ, un établi, une étagère du magasin) et ceux qui recueillent toute la réserve.
const PRODUCTEURS = new Set(['champ', 'production_atelier', ...tousLesRayons().map((rayon) => rayon.type)]);
const RECUEILS = new Set(['production_sortie', 'comptoir']);
// On travaille à un poste qui produit ou qui recueille.
const DE_TRAVAIL = new Set([...PRODUCTEURS, ...RECUEILS]);

// La pièce du bâtiment : la sienne (clé interieurs), sinon la pièce toute faite de sa fiche (data/socle/rendu, modeles).
function pieceDe(idBatiment) {
  const fiche = ficheDe(idBatiment);
  return lireDonnees(ZONE).interieurs?.[idBatiment] ?? (fiche?.interieur ? lireDonnees('socle/rendu').modeles?.[fiche.interieur] : null) ?? null;
}

function ressourceProduite(idBatiment) {
  return Object.keys(ficheActive(idBatiment).productionDeBase || {})[0] ?? null;
}

// Ce qui multiplie la production en ce moment, en plus du niveau, des villageois, du bonheur et des postes.
function facteurDuJeu(idBatiment) {
  return facteurDuMoment() * facteurDeTravail(idBatiment) * facteurDEngrais(idBatiment) * facteurDeBoost(idBatiment) * bonusDeReputation(idBatiment);
}

// La part d'un poste dans la production du bâtiment (de 0 à 1), ou null s'il ne produit pas. Pour un poste pas encore
// acheté : la part qu'il ajoutera.
function partDuPoste(idBatiment, idPoste) {
  const piece = pieceDe(idBatiment);
  if (!piece) return null;
  const bonus = ficheDe(idBatiment).bonusParPosteAchete || 0;
  const aAcheter = new Set((piece.aAcheter || []).map((achat) => achat.poste));
  const facteur = 1 + bonus * Object.keys(batiment(idBatiment).achetes || {}).length;
  if (aAcheter.has(idPoste)) return bonus > 0 ? bonus / facteur : null;
  const producteurs = piece.postes.filter((poste) => !aAcheter.has(poste.id) && PRODUCTEURS.has(poste.type));
  return producteurs.some((poste) => poste.id === idPoste) ? 1 / facteur / producteurs.length : null;
}

// Pourquoi le bâtiment ne produit pas en ce moment (« Il manque du blé », « Réserve pleine »), ou null.
export function raisonDeLArret(idBatiment) {
  const ressource = ressourceProduite(idBatiment);
  if (batiment(idBatiment).niveau <= 0 || !ressource) return null;
  if (manqueUneMatiere(idBatiment)) {
    const { rayon } = batiment(idBatiment);
    const manque = Object.keys(ficheActive(idBatiment).consommationDeBase || {}).find((id) => (rayon[id] || 0) < 1 && quantite(id) < 1);
    if (manque) return texte(ZONE, 'rythme.manque', { ressource: nomDeRessource(manque).toLowerCase() });
  }
  if ((batiment(idBatiment).reserve[ressource] || 0) >= (reserveMax(idBatiment)[ressource] || 0) - 0.01) return texte(ZONE, 'rythme.plein');
  return null;
}

// Ce que le bâtiment produit par minute en ce moment, tous ses postes ou ce poste : { ressource, parMinute, arret }
// (arret : la raison de l'arrêt, ou null) ; null s'il ne produit rien, ou si ce poste ne produit pas.
export function gainParMinute(idBatiment, idPoste = null) {
  const ressource = ressourceProduite(idBatiment);
  const { niveau } = batiment(idBatiment);
  if (niveau <= 0 || !ressource) return null;
  const part = idPoste ? partDuPoste(idBatiment, idPoste) : 1;
  if (part === null) return null;
  const total = (productionDuNiveau(idBatiment, niveau)[ressource] || 0) * facteurDuJeu(idBatiment);
  return { ressource, parMinute: total * part, arret: raisonDeLArret(idBatiment) };
}

// Un nombre de boost en pour cent signé (« +100 % », « −20 % »).
function enPourCent(part) {
  const n = Math.round(part * 100);
  return `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString(formatDeLaLangue())}`;
}

// Ce qui pousse le bâtiment : [{ source, part, actif, reste?, texte }] (part : 1 = +100 %). Le travail (toi, à un poste
// ou par un geste) est toujours en tête, éteint quand il ne joue pas (une invitation), avec reste : la part de son temps
// qui reste (de 0 à 1). Les autres seulement quand ils jouent : postes achetés, villageois (et le héros posté), bonheur,
// engrais, gemmes, reputation, nuit.
export function boosts(idBatiment) {
  if (batiment(idBatiment).niveau <= 0) return [];
  const { bonusParVillageois } = lireDonnees('socle/economie').formules;
  const enTexte = (source, part) => texte(ZONE, `rythme.boost.${source}`, { n: enPourCent(part) });
  const travail = lireDonnees(ZONE).travailALaMain.bonus;
  const liste = [{ source: 'travail', part: travail, actif: facteurDeTravail(idBatiment) > 1, reste: partDuBonus(idBatiment), texte: enTexte('travail', travail) }];
  const parts = [
    ['postes', (ficheDe(idBatiment).bonusParPosteAchete || 0) * Object.keys(batiment(idBatiment).achetes || {}).length],
    ['villageois', bonusParVillageois * travailDesVillageois(idBatiment)],
    ['bonheur', facteurDeBonheur() - 1],
    ['engrais', facteurDEngrais(idBatiment) - 1],
    ['gemmes', facteurDeBoost(idBatiment) - 1],
    ['reputation', bonusDeReputation(idBatiment) - 1],
    ['nuit', facteurDuMoment() - 1],
  ];
  for (const [source, part] of parts) if (Math.abs(part) >= 0.005) liste.push({ source, part, actif: true, texte: enTexte(source, part) });
  return liste;
}

// ----- La boucle de la pièce -----

// Ce qui est empilé sur ce poste : { ressource, nombre } (nombre entier), ou null s'il ne porte pas de pile.
export function pileDuPoste(idBatiment, idPoste) {
  const piece = pieceDe(idBatiment);
  const ressource = ressourceProduite(idBatiment);
  const poste = piece?.postes.find((p) => p.id === idPoste);
  if (!poste || !ressource || batiment(idBatiment).niveau <= 0) return null;
  const recueil = piece.postes.some((p) => RECUEILS.has(p.type));
  const part = recueil ? (RECUEILS.has(poste.type) ? 1 : null) : partDuPoste(idBatiment, idPoste);
  if (part === null) return null;
  return { ressource, nombre: Math.floor((batiment(idBatiment).reserve[ressource] || 0) * part + 1e-6) };
}

// Ramasser une pile : sa part de la réserve entre dans le stock (autant qu'il y a de place). Un geste à la main
// (recolte_faite, source 'main') ; il rend ce qui est entré.
function jouerRamasser(idBatiment, nombre) {
  const ressource = ressourceProduite(idBatiment);
  const { reserve } = batiment(idBatiment);
  const voulu = Math.min(Math.floor(nombre), Math.floor(reserve[ressource] || 0), Math.floor(placeLibre(ressource)));
  if (!(voulu > 0)) return 0;
  const entre = ajouter(ressource, voulu);
  reserve[ressource] -= entre;
  if (entre > 0) emettre('recolte_faite', { id: idBatiment, lot: { [ressource]: entre }, source: A_LA_MAIN });
  return entre;
}
declarerGeste('tycoon.ramasserLaPile', jouerRamasser);

function ramasser(idBatiment, idPoste) {
  const pile = pileDuPoste(idBatiment, idPoste);
  return pile?.nombre > 0 ? faire('tycoon.ramasserLaPile', idBatiment, pile.nombre) : 0;
}

// Se tenir à un poste qui produit ou recueille, c'est y travailler : le bonus de travail tient tant qu'on y reste.
// Rend vrai si l'on travaille à ce poste.
function travailler(idBatiment, idPoste) {
  const poste = pieceDe(idBatiment)?.postes.find((p) => p.id === idPoste);
  if (!poste || !DE_TRAVAIL.has(poste.type) || batiment(idBatiment).niveau <= 0) return false;
  travaillerAuPoste(idBatiment);
  return true;
}

// Les matières vont du stock aux rayons toutes seules (plus d'apport à la main) ; sans matière, le bâtiment s'arrête
// et le dit (raisonDeLArret).
function alimenter(idBatiment) {
  if (Object.keys(miseEnVentePossible(idBatiment)).length) mettreEnVente(idBatiment, A_LA_MAIN);
}

declarerBoucle(ZONE, { gainParMinute, boosts, pile: pileDuPoste, ramasser, travailler, alimenter, partDuTravail: partDuBonus });
