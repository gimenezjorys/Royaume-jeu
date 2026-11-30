// Gains hors ligne (A6) : rendement dégressif par tranche, plafond en heures, et jamais plus que la place du stock.
// Chaque zone qui produit seule déclare un producteur ; l'économie additionne.
// Phase 7 (mission Paulin 3) : un producteur peut donner ses ateliers un par un, avec ce qu'ils consomment. Pendant
// l'absence, un atelier qui transforme (le magasin : blé → or) prend ses matières au stock, sans en prendre plus qu'il
// n'y en a (partagées entre les ateliers qui prennent la même) ; le bilan dit ce que chaque atelier a gagné et ce que
// l'entrepôt plein a fait perdre.
// Chiffres : data/socle/economie/equilibrage.json, clé horsLigne.

import { lireDonnees } from '../noyau/noyau.js';
import { encaisser, plafond, quantite, retirer } from './stock.js';

const ZONE = 'socle/economie';
const SECONDES_PAR_HEURE = 3600;
const MINUTES_PAR_HEURE = 60;

const producteurs = new Map();

// Une zone déclare ce qu'elle produit sans le joueur. La fonction renvoie { idRessource: quantité par minute }, ou la
// liste de ses ateliers [{ id, nom, produit, consomme }] (par minute ; consomme est pris au stock pendant l'absence).
// À appeler une fois, au chargement du module. Renvoie une fonction qui retire le producteur.
export function declarerProducteur(nom, fonction) {
  producteurs.set(nom, fonction);
  return () => producteurs.delete(nom);
}

function ajouterAuLot(total, lot) {
  for (const [id, n] of Object.entries(lot)) total[id] = (total[id] || 0) + n;
}

function fois(lot, facteur) {
  return Object.fromEntries(Object.entries(lot).map(([id, n]) => [id, n * facteur]));
}

// Les ateliers de tous les producteurs : [{ id, nom, produit, consomme }], par minute.
function ateliers() {
  const liste = [];
  for (const [nom, fonction] of producteurs) {
    const rendu = fonction();
    if (!Array.isArray(rendu)) liste.push({ id: nom, nom, produit: rendu, consomme: {} });
    else for (const atelier of rendu) liste.push({ nom: atelier.id, consomme: {}, ...atelier });
  }
  return liste;
}

// La somme de tout ce que les ateliers produisent, par minute.
export function productionTotaleParMinute() {
  const total = {};
  for (const { produit } of ateliers()) ajouterAuLot(total, produit);
  return total;
}

// Ce que les ateliers produisent en une heure de jeu pour cette ressource, arrondi (0 si rien ne la produit) :
// la production à l'heure des capsules de ressources (phase 8, DEMANDE de Jorys pour sa mission 9).
export function productionParHeure(idRessource) {
  return Math.round((productionTotaleParMinute()[idRessource] || 0) * MINUTES_PAR_HEURE);
}

// La production nette à l'heure d'une ressource, en régime établi (phase 8, mission Jorys 9) : un atelier qui transforme
// ne tourne qu'à la part que permettent ses matières (ce que les autres ateliers en produisent, sans compter le stock),
// et ce qu'il consomme est retiré. Le magasin sans assez de blé ne compte que pour l'or qu'il peut vraiment faire.
export function productionNetteParHeure(idRessource) {
  const liste = ateliers();
  const produit = {};
  const demande = {};
  for (const atelier of liste) {
    ajouterAuLot(produit, atelier.produit);
    ajouterAuLot(demande, atelier.consomme);
  }
  let net = 0;
  for (const atelier of liste) {
    const part = partPossible(atelier.consomme, produit, demande);
    net += ((atelier.produit[idRessource] || 0) - (atelier.consomme[idRessource] || 0)) * part;
  }
  return Math.max(0, Math.round(net * MINUTES_PAR_HEURE));
}

// La part (0 à 1) d'un atelier que ses matières permettent : la plus petite, pour chacune, de produit sur demande.
function partPossible(consomme, produit, demande) {
  let part = 1;
  for (const [id, n] of Object.entries(consomme)) {
    if (n > 0 && demande[id] > 0) part = Math.min(part, (produit[id] || 0) / demande[id]);
  }
  return part;
}

// Minutes de production créditées pour une absence : rien avant le délai minimal, puis un rendement par tranche.
export function minutesCrediteesHorsLigne(secondesAbsent) {
  const reglages = lireDonnees(ZONE).horsLigne;
  const heures = Math.min(secondesAbsent / SECONDES_PAR_HEURE, reglages.plafondHeures);
  if (heures * MINUTES_PAR_HEURE < reglages.minutesAvantGains) return 0;
  let minutes = 0;
  let debut = 0;
  for (const tranche of reglages.tranches) {
    const fin = Math.min(heures, tranche.jusquaHeures);
    if (fin > debut) minutes += (fin - debut) * MINUTES_PAR_HEURE * tranche.rendement;
    debut = tranche.jusquaHeures;
  }
  return minutes;
}

// La part de son travail que chaque atelier a pu faire : les matières du stock sont partagées entre ceux qui les prennent.
function partsDesAteliers(liste) {
  const besoins = {};
  for (const { besoin } of liste) ajouterAuLot(besoins, besoin);
  const assez = Object.fromEntries(Object.entries(besoins).map(([id, n]) => [id, n > 0 ? Math.min(1, quantite(id) / n) : 1]));
  return liste.map(({ besoin }) => Math.min(1, ...Object.keys(besoin).map((id) => assez[id])));
}

// Une part du gain d'une ressource revient à chaque atelier qui la produit, selon ce qu'il a produit ; le reste des
// arrondis va au premier.
function partagerLeGain(liste, id, gain) {
  const total = liste.reduce((somme, atelier) => somme + (atelier.produit[id] || 0), 0);
  const producteursDeLaRessource = liste.filter((atelier) => atelier.produit[id] > 0);
  let reste = gain;
  for (const atelier of producteursDeLaRessource) {
    const part = Math.floor(gain * atelier.produit[id] / total);
    atelier.gagne[id] = part;
    reste -= part;
  }
  if (reste > 0 && producteursDeLaRessource.length) producteursDeLaRessource[0].gagne[id] += reste;
}

// Ce que le royaume a fait pendant l'absence, sans rien changer :
// { ateliers: [{ id, nom, gagne, pris }], gagne, pris, perdu } ; gagne : ce qui entrera au stock (limité à sa place,
// celle que libèrent les matières prises comprise), pris : les matières que les ateliers qui transforment prennent au
// stock, perdu : ce que le plafond de l'entrepôt a coupé. Les lots sont en nombres entiers.
export function bilanHorsLigne(secondesAbsent) {
  const minutes = minutesCrediteesHorsLigne(secondesAbsent);
  const liste = ateliers().map((atelier) => ({ ...atelier, besoin: fois(atelier.consomme, minutes), gagne: {}, pris: {} }));
  const parts = partsDesAteliers(liste);
  const bilan = { ateliers: [], gagne: {}, pris: {}, perdu: {} };
  const produit = {};
  liste.forEach((atelier, rang) => {
    atelier.produit = fois(atelier.produit, minutes * parts[rang]);
    for (const [id, n] of Object.entries(atelier.besoin)) if (Math.floor(n * parts[rang]) > 0) atelier.pris[id] = Math.floor(n * parts[rang]);
    ajouterAuLot(produit, atelier.produit);
    ajouterAuLot(bilan.pris, atelier.pris);
  });
  for (const [id, n] of Object.entries(produit)) {
    const place = Math.max(0, plafond(id) - (quantite(id) - (bilan.pris[id] || 0)));
    const gain = Math.min(place, Math.floor(n));
    if (gain > 0) {
      bilan.gagne[id] = gain;
      partagerLeGain(liste, id, gain);
    }
    if (Math.floor(n) > gain) bilan.perdu[id] = Math.floor(n) - gain;
  }
  bilan.ateliers = liste.filter((a) => Object.keys(a.gagne).length || Object.keys(a.pris).length).map(({ id, nom, gagne, pris }) => ({ id, nom, gagne, pris }));
  return bilan;
}

// Ce que le royaume a gagné pendant l'absence : { idRessource: nombre }, déjà limité à la place libre du stock.
// Ne change rien : l'écran « pendant ton absence » l'affiche, puis encaisserLeBilan le fait entrer.
export function gainsHorsLigne(secondesAbsent) {
  return bilanHorsLigne(secondesAbsent).gagne;
}

// Fait entrer un bilan : les matières prises sortent du stock (autant qu'il en reste), puis les gains entrent.
// Renvoie ce qui est vraiment entré.
export function encaisserLeBilan({ pris, gagne }) {
  for (const [id, n] of Object.entries(pris)) retirer(id, Math.min(n, quantite(id)));
  return encaisser(gagne);
}
