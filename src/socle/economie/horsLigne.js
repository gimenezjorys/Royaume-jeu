// Gains hors ligne (A6) : rendement dégressif par tranche, plafond en heures, et jamais plus que la place du stock.
// Chaque zone qui produit seule déclare un producteur ; l'économie additionne.
// Phase 7 (mission Paulin 3) : un producteur peut donner ses ateliers un par un, avec ce qu'ils consomment. Pendant
// l'absence, un atelier qui transforme (le magasin : blé → or) prend ses matières au stock, sans en prendre plus qu'il
// n'y en a (partagées entre les ateliers qui prennent la même) ni plus que ce que sa sortie peut garder (V3-R1) ; le
// bilan dit ce que chaque atelier a gagné et ce que le trop-plein vendu seul a rapporté.
// Chiffres : data/socle/economie/equilibrage.json, clé horsLigne.

import { lireDonnees } from '../noyau/noyau.js';
import { encaisser, plafond, quantite, retirer } from './stock.js';
import { ficheRessource } from './ressources.js';
import { niveauDuBatiment } from '../rendu/batiments.js';

const ZONE = 'socle/economie';
const PAS_MAX = 240; // pas du rejeu de l'absence : assez fin pour les chaînes blé → farine → pain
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

// La part (0 à 1) qu'un atelier peut faire en régime établi, avec ce que les autres produisent (la fiche d'un bâtiment dit
// ce qu'il reçoit vraiment, V3-R1), et la matière qui la limite (null si rien ne manque) : { part, manque }.
// consomme : sa consommation à lire (un autre niveau, « avec toi ») ; l'atelier est ajouté s'il n'est pas encore bâti.
export function partEnRegime(idAtelier, consomme) {
  const liste = ateliers().filter((atelier) => atelier.id !== idAtelier).concat([{ id: idAtelier, produit: {}, consomme }]);
  const produit = {};
  const demande = {};
  for (const atelier of liste) {
    ajouterAuLot(produit, atelier.produit);
    ajouterAuLot(demande, atelier.consomme);
  }
  const part = partPossible(consomme, produit, demande);
  const manque = part < 1 ? Object.keys(consomme).find((id) => consomme[id] > 0 && (produit[id] || 0) / demande[id] <= part) : null;
  return { part, manque: manque ?? null };
}

// La part (0 à 1) d'un atelier que ses matières permettent : la plus petite, pour chacune, de produit sur demande.
function partPossible(consomme, produit, demande) {
  let part = 1;
  for (const [id, n] of Object.entries(consomme)) {
    if (n > 0 && demande[id] > 0) part = Math.min(part, (produit[id] || 0) / demande[id]);
  }
  return part;
}

// Le plafond de l'absence, en heures : plus court tant que le manoir est petit (premiersJours, A28).
function plafondEnHeures(reglages) {
  const { niveauDuManoir, plafondHeures } = reglages.premiersJours;
  return niveauDuBatiment('manoir') < niveauDuManoir ? Math.min(plafondHeures, reglages.plafondHeures) : reglages.plafondHeures;
}

// Minutes de production créditées pour une absence : rien avant le délai minimal, puis un rendement par tranche.
export function minutesCrediteesHorsLigne(secondesAbsent) {
  const reglages = lireDonnees(ZONE).horsLigne;
  const heures = Math.min(secondesAbsent / SECONDES_PAR_HEURE, plafondEnHeures(reglages));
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

// L'absence se rejoue par petits pas, sur une copie du stock (V3-R1, C-D1). À chaque pas, les ateliers qui ne prennent
// rien (la ferme, la scierie) produisent, et ce qui dépasse le plafond se vend seul (le trop-plein, C-D6) ; puis ceux
// qui transforment tournent à la part que permettent la place de leur sortie et leurs matières, partagées au prorata
// entre ceux qui prennent la même. Un atelier ne prend donc jamais une matière pour un produit qui ne tiendrait pas.
// Renvoie { depart, stock, vendu } ; chaque atelier note ce qu'il a fait (fait) et pris (prend).
function rejouerLAbsence(liste, minutes) {
  const copie = { depart: {}, stock: {}, vendu: {} };
  const pas = Math.max(1, Math.min(PAS_MAX, Math.ceil(minutes)));
  const duree = minutes / pas;
  const primaires = liste.filter((a) => !Object.values(a.consomme).some((n) => n > 0));
  const transformeurs = liste.filter((a) => !primaires.includes(a));
  for (let tour = 0; tour < pas; tour += 1) {
    for (const atelier of primaires) produireSeul(copie, atelier, duree);
    transformer(copie, transformeurs, duree);
  }
  return copie;
}

function lire(copie, id) {
  if (!(id in copie.stock)) copie.stock[id] = copie.depart[id] = quantite(id);
  return copie.stock[id];
}

function produireSeul(copie, atelier, duree) {
  for (const [id, n] of Object.entries(atelier.produit)) {
    const produit = n * duree;
    const avant = lire(copie, id);
    const garde = Math.min(produit, Math.max(0, plafond(id) - avant));
    atelier.fait[id] = (atelier.fait[id] || 0) + produit;
    copie.stock[id] = avant + garde;
    if (produit > garde) copie.vendu[id] = (copie.vendu[id] || 0) + produit - garde;
  }
}

// La part (0 à 1) que chacun peut avoir de chaque ressource : dispo / demande de tous, au plus 1.
function partage(demandes, dispo) {
  const total = {};
  for (const lot of demandes) ajouterAuLot(total, lot);
  return Object.fromEntries(Object.entries(total).map(([id, n]) => [id, n > 0 ? Math.min(1, Math.max(0, dispo(id)) / n) : 1]));
}

const plusPetite = (lot, parts) => Math.min(1, ...Object.keys(lot).map((id) => parts[id]));

// Un pas des ateliers qui transforment : chacun lit le même stock, puis tout entre et sort ensemble.
function transformer(copie, liste, duree) {
  const sorties = liste.map((a) => fois(a.produit, duree));
  const place = partage(sorties, (id) => plafond(id) - lire(copie, id));
  const partsDeSortie = sorties.map((lot) => plusPetite(lot, place));
  const entrees = liste.map((a, rang) => fois(a.consomme, duree * partsDeSortie[rang]));
  const assez = partage(entrees, (id) => lire(copie, id));
  liste.forEach((atelier, rang) => {
    const part = plusPetite(entrees[rang], assez);
    for (const [id, n] of Object.entries(entrees[rang])) {
      copie.stock[id] = lire(copie, id) - n * part;
      atelier.prend[id] = (atelier.prend[id] || 0) + n * part;
    }
    for (const [id, n] of Object.entries(sorties[rang])) {
      const fait = n * partsDeSortie[rang] * part;
      copie.stock[id] = lire(copie, id) + fait;
      atelier.fait[id] = (atelier.fait[id] || 0) + fait;
    }
  });
}

// Une part du gain d'une ressource revient à chaque atelier qui la produit, selon ce qu'il a produit ; le reste des
// arrondis va au premier.
function partagerLeGain(liste, id, gain) {
  const producteursDeLaRessource = liste.filter((atelier) => atelier.fait[id] > 0);
  const total = producteursDeLaRessource.reduce((somme, atelier) => somme + atelier.fait[id], 0);
  let reste = gain;
  for (const atelier of producteursDeLaRessource) {
    const part = Math.floor(gain * atelier.fait[id] / total);
    atelier.gagne[id] = part;
    reste -= part;
  }
  if (reste > 0 && producteursDeLaRessource.length) producteursDeLaRessource[0].gagne[id] += reste;
}

const entiers = (lot) => Object.fromEntries(Object.entries(lot).map(([id, n]) => [id, Math.floor(n + 1e-6)]).filter(([, n]) => n > 0));

// Le trop-plein vendu seul : { lot, or } (or : la moitié de la valeur, data horsLigne.tropPlein.facteurDePrix).
function venteDuTropPlein(vendu) {
  const lot = entiers(vendu);
  const facteur = lireDonnees(ZONE).horsLigne.tropPlein.facteurDePrix;
  const or = Math.floor(Object.entries(lot).reduce((somme, [id, n]) => somme + n * (ficheRessource(id).valeur || 0) * facteur, 0));
  return { lot, or };
}

// Ce que le royaume a fait pendant l'absence, sans rien changer :
// { ateliers: [{ id, nom, gagne, pris, produit }], gagne, pris, prisAuStock, tropPlein: { lot, or }, perdu } ;
// gagne : ce qui entre au stock (jamais plus que sa place) ; pris : les matières que chaque atelier a transformées ;
// prisAuStock : ce que le stock du départ a perdu au bout du compte (le reste a été pris sur la production) ;
// tropPlein : ce que les ateliers ont produit au-delà du plafond, vendu seul (son or entre avec les gains) ;
// perdu : toujours vide depuis V3-R1 (gardé pour les anciens lecteurs). Les lots sont en nombres entiers.
export function bilanHorsLigne(secondesAbsent) {
  const minutes = minutesCrediteesHorsLigne(secondesAbsent);
  const liste = ateliers().map((atelier) => ({ ...atelier, fait: {}, prend: {}, gagne: {} }));
  const copie = rejouerLAbsence(liste, minutes);
  const bilan = { ateliers: [], gagne: {}, pris: {}, prisAuStock: {}, tropPlein: venteDuTropPlein(copie.vendu), perdu: {} };
  for (const [id, fin] of Object.entries(copie.stock)) {
    const ecart = fin - copie.depart[id];
    if (Math.floor(ecart) > 0) {
      bilan.gagne[id] = Math.floor(ecart);
      partagerLeGain(liste, id, bilan.gagne[id]);
    } else if (Math.floor(-ecart) > 0) bilan.prisAuStock[id] = Math.floor(-ecart);
  }
  for (const atelier of liste) {
    atelier.pris = entiers(atelier.prend);
    atelier.produit = entiers(atelier.fait);
    ajouterAuLot(bilan.pris, atelier.pris);
  }
  // Un producteur dont tout a été transformé (la ferme pour le magasin) garde sa ligne, avec ce qu'il a produit (T1, bug 5).
  const aFait = (a) => Object.keys(a.gagne).length || Object.keys(a.pris).length || Object.keys(a.produit).length;
  bilan.ateliers = liste.filter(aFait).map(({ id, nom, gagne, pris, produit }) => ({ id, nom, gagne, pris, produit }));
  return bilan;
}

// Ce que le royaume a gagné pendant l'absence : { idRessource: nombre }, déjà limité à la place libre du stock.
// Ne change rien : l'écran « pendant ton absence » l'affiche, puis encaisserLeBilan le fait entrer.
export function gainsHorsLigne(secondesAbsent) {
  return bilanHorsLigne(secondesAbsent).gagne;
}

// Fait entrer un bilan : les matières prises sortent du stock (autant qu'il en reste), puis les gains entrent.
// Renvoie ce qui est vraiment entré.
// Seul ce qui venait du stock du départ en sort (prisAuStock) : le reste a été pris sur la production, déjà déduite des
// gains ; ce qui est entré entre-temps (le butin des nuits) reste au joueur.
// L'or du trop-plein vendu entre avec les gains.
export function encaisserLeBilan({ pris, prisAuStock = pris, gagne, tropPlein = { or: 0 } }) {
  for (const [id, n] of Object.entries(prisAuStock)) retirer(id, Math.min(n, quantite(id)));
  const lot = { ...gagne };
  if (tropPlein.or > 0) lot.or = (lot.or || 0) + tropPlein.or;
  return encaisser(lot);
}
