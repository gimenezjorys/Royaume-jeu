// Les gemmes (phase 6, document §3.7) : une ressource rare (fiche « gemme » : ni volée, ni vendue), gagnée en jeu,
// qui sert à aller plus vite. Chaque zone déclare ses offres en gemmes (finir un chantier, booster une production…) ;
// l'économie les réunit, vérifie le prix, fait payer et prévient. Dépenser des gemmes demande toujours une
// confirmation à l'écran (§5 : monnaie rare) : c'est l'écran des gemmes (gemmesVue.js) qui la demande.
// AUCUN paiement réel : crediterDesGemmes est le seul point d'entrée prévu pour un achat futur, et rien ne l'appelle
// (questions B14 et D9 ; vérifications à faire avant tout branchement : document §3.7).
// Réglages : data/socle/economie/equilibrage.json, clé gemmes. Événements émis : gemmes_depensees, gemmes_creditees.

import { emettre, lireDonnees, montrerUnePub, numeroDuJour, partieDe, pubPossible, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource, ressourcesVues } from './ressources.js';
import { ajouter, placeLibre, quantite, retirer } from './stock.js';
import { declarerGeste, faire } from './gestes.js';
import { bonusDeSerie } from '../progression/serie.js';

const ZONE = 'socle/economie';
export const GEMME = 'gemme';
const SECONDES_PAR_MINUTE = 60;

// nom du groupe → { onglet, fonctions } : plusieurs domaines peuvent déclarer le même groupe (les chantiers du tycoon,
// de la ville et de la guerre) sans s'écraser (phase 8, mission Romain 3).
const groupes = new Map();

function reglages() {
  return lireDonnees(ZONE).gemmes;
}

export function gemmes() {
  return Math.floor(quantite(GEMME));
}

// Le prix pour gagner ce temps de jeu : tant de gemmes par minute, arrondi au-dessus, jamais moins que le minimum.
export function coutPourFinir(secondesRestantes) {
  const { gemmesParMinute, coutMinimum } = reglages();
  return Math.max(coutMinimum, Math.ceil((Math.max(0, secondesRestantes) / SECONDES_PAR_MINUTE) * gemmesParMinute));
}

// L'onglet de l'écran des gemmes où va un groupe qui n'en dit rien (data/socle/economie, gemmes.onglets).
function ongletParDefaut(nom) {
  const { groupes: parGroupe, parDefaut } = reglages().onglets;
  return parGroupe[nom] ?? parDefaut;
}

// Une zone déclare ses offres : la fonction renvoie [{ id, titre, detail, cout, possible, acheter() }].
// possible : faux si l'offre ne sert à rien maintenant (elle est alors grisée). acheter : ce qui se passe une fois payé.
// Une offre de chantier (groupe chantiers) ajoute reste (secondes de jeu) et accelerer(secondes), pour les accélérateurs.
// options.onglet : l'onglet de l'écran des gemmes (accelerer, booster, acheter). Plusieurs zones peuvent déclarer le
// même groupe. À appeler une fois, au chargement du module. Renvoie une fonction qui retire cette déclaration.
export function declarerOffres(nom, fonction, options = {}) {
  if (!groupes.has(nom)) groupes.set(nom, { onglet: options.onglet ?? null, fonctions: new Set() });
  const groupe = groupes.get(nom);
  if (options.onglet) groupe.onglet = options.onglet;
  groupe.fonctions.add(fonction);
  return () => {
    groupe.fonctions.delete(fonction);
    if (!groupe.fonctions.size) groupes.delete(nom);
  };
}

// Toutes les offres du moment : [{ groupe, onglet, id, titre, detail, cout, possible, abordable, ... }].
export function offresEnGemmes() {
  const liste = [];
  for (const [groupe, { onglet, fonctions }] of groupes) {
    for (const fonction of fonctions) {
      for (const offre of fonction()) liste.push({ ...offre, groupe, onglet: onglet ?? ongletParDefaut(groupe), possible: offre.possible !== false, abordable: gemmes() >= offre.cout });
    }
  }
  return liste;
}

// Une offre précise du moment, ou null.
export function offreEnGemmes(groupe, id) {
  return offresEnGemmes().find((o) => o.groupe === groupe && o.id === id) ?? null;
}

// Pourquoi on ne peut pas prendre cette offre : 'inconnue', 'inutile', 'gemmes', ou null si on peut.
export function raisonDeNePasAccepter(groupe, id) {
  const offre = offreEnGemmes(groupe, id);
  if (!offre) return 'inconnue';
  if (!offre.possible) return 'inutile';
  if (!offre.abordable) return 'gemmes';
  return null;
}

// Paie l'offre et l'applique. Renvoie faux, sans rien changer, si c'est impossible.
function jouerAccepterOffre(groupe, id) {
  if (raisonDeNePasAccepter(groupe, id)) return false;
  const offre = offreEnGemmes(groupe, id);
  if (!retirer(GEMME, offre.cout)) return false;
  offre.acheter();
  emettre('gemmes_depensees', { groupe, id, nombre: offre.cout });
  return true;
}

// POINT DE BRANCHEMENT VIDE (document §3.7) : des gemmes venues de l'extérieur du jeu. Rien ne l'appelle aujourd'hui ;
// aucun paiement n'est codé. Renvoie ce qui est vraiment entré.
export function crediterDesGemmes(nombre, origine) {
  if (!Number.isFinite(nombre) || nombre <= 0) return 0;
  const entre = ajouter(GEMME, Math.floor(nombre));
  if (entre > 0) emettre('gemmes_creditees', { nombre: entre, origine: origine ?? null });
  return entre;
}

// ----- Les offres de l'économie : acheter un lot de ressources -----

// Le prix d'un lot : sa valeur en or, convertie en gemmes.
function coutDuLot(idRessource, nombre) {
  return Math.max(reglages().coutMinimum, Math.ceil((nombre * ficheRessource(idRessource).valeur) / reglages().achats.orParGemme));
}

// Un lot tient compte de la place du stock (phase 8) : on achète ce qui entre, au plus le lot des données ; il n'est
// grisé que si le stock de cette ressource est plein.
function offresDAchat() {
  const { lots } = reglages().achats;
  return ressourcesVues().filter((fiche) => lots[fiche.id]).map((fiche) => {
    const nombre = Math.max(0, Math.min(lots[fiche.id], Math.floor(placeLibre(fiche.id))));
    return {
      id: fiche.id,
      titre: texte(ZONE, 'gemmes.achat.titre', { n: nombre || lots[fiche.id], ressource: nomDeRessource(fiche.id).toLowerCase() }),
      detail: texte(ZONE, nombre > 0 ? 'gemmes.achat.detail' : 'gemmes.achat.plein', { n: Math.floor(quantite(fiche.id)) }),
      cout: coutDuLot(fiche.id, nombre || lots[fiche.id]),
      possible: nombre > 0,
      acheter: () => ajouter(fiche.id, nombre),
    };
  });
}

declarerOffres('achats', offresDAchat);

// ----- Mission R4 (V1.2) : convertir, compléter, clés des coffres, cadeau du jour (données : clé conversion) -----

function conversion() {
  return lireDonnees(ZONE).conversion;
}

// Le prix en gemmes d'un lot { ressource: nombre } : sa valeur en or divisée par orParGemme, arrondi au-dessus, au moins 1.
export function prixEnGemmes(lot) {
  const valeur = Object.entries(lot).reduce((somme, [id, n]) => somme + Math.max(0, n) * ficheRessource(id).valeur, 0);
  return Math.max(1, Math.ceil(valeur / conversion().completer.orParGemme));
}

// Ce qui manque pour payer un coût { ressource: nombre } : un lot, vide si l'on a tout.
export function lotManquant(cout) {
  const manque = {};
  for (const [id, n] of Object.entries(cout)) if (quantite(id) < n) manque[id] = Math.ceil(n - quantite(id));
  return manque;
}

// Raison de ne pas compléter : 'vide' (rien ne manque), 'gemmes' (pas assez), 'place' (le stock ne peut pas tout prendre), ou null.
export function raisonDeNePasCompleter(lotManquantAuMoment) {
  if (!Object.keys(lotManquantAuMoment).length) return 'vide';
  if (gemmes() < prixEnGemmes(lotManquantAuMoment)) return 'gemmes';
  if (Object.entries(lotManquantAuMoment).some(([id, n]) => placeLibre(id) < n)) return 'place';
  return null;
}

// Paie ce qui manque en gemmes et le met au stock. Renvoie faux, sans rien changer, si c'est impossible.
function jouerCompleter(lotManquantAuMoment) {
  if (raisonDeNePasCompleter(lotManquantAuMoment)) return false;
  const nombre = prixEnGemmes(lotManquantAuMoment);
  if (!retirer(GEMME, nombre)) return false;
  for (const [id, n] of Object.entries(lotManquantAuMoment)) ajouter(id, n);
  emettre('gemmes_depensees', { groupe: 'completer', id: Object.keys(lotManquantAuMoment).join('+'), nombre });
  return true;
}

export function completerEnGemmes(lotManquantAuMoment) {
  return faire('economie.completerEnGemmes', lotManquantAuMoment);
}
declarerGeste('economie.completerEnGemmes', jouerCompleter, { unique: true, raison: (lot) => { const raison = raisonDeNePasCompleter(lot); return raison ? texte(ZONE, raison === 'gemmes' ? 'refus.gemmes' : 'refus.offre') : null; } });

// L'onglet Convertir : des gemmes contre de l'or, du bois, de la pierre, à taux fixe (un lot = gemmesParLot gemmes).
// V2 FIN, décision de Jorys : le taux suit le niveau du manoir (croissanceParManoir par niveau au-dessus du premier),
// pour que convertir reste utile toute la partie.
function facteurDuManoir() {
  const niveau = partieDe('ville')?.batiments?.manoir?.niveau ?? 1;
  return Math.pow(conversion().croissanceParManoir ?? 1, Math.max(0, niveau - 1));
}

function offresDeConversion() {
  const { taux: tauxDeBase, gemmesParLot } = conversion();
  const facteur = facteurDuManoir();
  const taux = Object.fromEntries(Object.entries(tauxDeBase).map(([id, n]) => [id, Math.round(n * facteur)]));
  return Object.entries(taux).map(([id, parGemme]) => {
    const nombre = Math.max(0, Math.min(parGemme * gemmesParLot, Math.floor(placeLibre(id))));
    return {
      id,
      titre: texte(ZONE, 'gemmes.conversion.titre', { n: nombre || parGemme * gemmesParLot, ressource: nomDeRessource(id).toLowerCase() }),
      detail: texte(ZONE, nombre > 0 ? 'gemmes.conversion.detail' : 'gemmes.achat.plein', { a: Math.floor(quantite(id)), n: Math.floor(quantite(id)) }),
      cout: gemmesParLot,
      possible: nombre > 0,
      acheter: () => ajouter(id, nombre),
    };
  });
}

// Les trois clés des coffres (cle_commune, cle_rare, cle_epique) : leur prix est dans conversion.cles ; les dépenser est
// l'affaire des coffres (mission P3).
function offresDeCles() {
  return Object.entries(conversion().cles).map(([id, cout]) => ({
    id,
    titre: `1 ${nomDeRessource(id).toLowerCase()}`,
    detail: texte(ZONE, 'gemmes.cle.detail', { a: Math.floor(quantite(id)) }),
    cout,
    possible: true,
    acheter: () => ajouter(id, 1),
  }));
}

declarerOffres('conversion', offresDeConversion);
declarerOffres('cles', offresDeCles);

// ----- Cadeau du jour : gratuit, une fois par jour réel, plus gros avec la série de jours, plafonné -----

function etatDuCadeau() {
  const economie = partieDe(ZONE);
  if (!economie.cadeau) economie.cadeau = { dernierJour: -1 };
  return economie.cadeau;
}

// Le montant du cadeau d'aujourd'hui : base + parJourDeSerie par jour de série, au plus plafond.
export function montantDuCadeau() {
  const { base, parJourDeSerie, plafond } = conversion().cadeau;
  const jours = partieDe('socle/progression')?.serie?.jours ?? 0;
  return Math.min(plafond, Math.floor(base + parJourDeSerie * jours));
}

export function cadeauDuJourPret() {
  return etatDuCadeau().dernierJour < numeroDuJour();
}

// La récompense « offerte » : le cadeau du jour, et les gemmes d'une pub regardée sur un portail. Renvoie ce qui est entré.
export function recompenseOfferte(nombre, origine) {
  return crediterDesGemmes(nombre, origine);
}

// Prend le cadeau du jour. Renvoie le nombre de gemmes reçues, ou 0 s'il a déjà été pris aujourd'hui.
function jouerCadeau() {
  if (!cadeauDuJourPret()) return 0;
  const recu = recompenseOfferte(montantDuCadeau(), 'cadeau_du_jour');
  etatDuCadeau().dernierJour = numeroDuJour();
  return recu;
}

export function prendreLeCadeauDuJour() {
  return faire('economie.cadeauDuJour');
}
declarerGeste('economie.cadeauDuJour', jouerCadeau, { unique: true });

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function accepterOffre(...args) {
  return faire('economie.accepterOffre', ...args);
}
declarerGeste('economie.accepterOffre', jouerAccepterOffre, {
  unique: true, raison: (groupe, id) => { const raison = raisonDeNePasAccepter(groupe, id); return raison ? texte(ZONE, raison === 'gemmes' ? 'refus.gemmes' : 'refus.offre') : null; },
});

// ----- Pub récompensée (portails de jeux, 1er déc. 2026 : B14 levée) : le joueur choisit de regarder une pub -----

function etatDesPubs() {
  const economie = partieDe(ZONE);
  if (!economie.pubs || economie.pubs.jour !== numeroDuJour()) economie.pubs = { jour: numeroDuJour(), vues: 0 };
  return economie.pubs;
}

// Les pubs récompensées qui restent aujourd'hui, 0 hors portail (aucune pub sur le lien du jeu).
export function pubsRestantes() {
  if (!pubPossible()) return 0;
  return Math.max(0, conversion().pub.parJour - etatDesPubs().vues);
}

export function gemmesDUnePub() {
  return conversion().pub.gemmes;
}

// Montre la pub ; vue jusqu'au bout, elle donne ses gemmes. Renvoie le nombre de gemmes reçues (0 si rien).
export async function regarderUnePub() {
  if (pubsRestantes() <= 0) return 0;
  const vue = await montrerUnePub('rewarded');
  if (!vue) return 0;
  etatDesPubs().vues += 1;
  return recompenseOfferte(gemmesDUnePub(), 'pub');
}
