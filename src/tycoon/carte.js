// Ce que le tycoon pose sur la vue ville : une bulle sur chaque bâtiment qui a quelque chose de prêt
// (récolter, encaisser, remettre en vente), et le tableau des commandes, un objet de la carte.
// Un tap sur une bulle fait l'action tout de suite.

import { lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { declarerObjetDeCarte, declarerToutRamasser, poserBulle, poserBulleDuMonde, retirerBulle, retirerBulleDuMonde } from '../socle/rendu/rendu.js';
import { declarerRevenuDuMonde, encaisserLeRevenuDuMonde, ficheRessource, joursDuMonde, revenusDuMonde } from '../socle/economie/economie.js';
import { encaisserLesRoutes, ficheDuNiveau, listeDesContrees, routes, revenuAToucher, revenuDesRoutes, villagesDuMonde } from '../guerre/guerre.js';
import { reserveMax } from './batiments.js';
import { commandesVisibles, peutRemplir } from './commandes.js';
import { ZONE, batiment, ficheActive, ficheDe, fiches } from './etat.js';
import { manqueUneMatiere, mettreEnVente, miseEnVentePossible, recoltePossible, recolter } from './production.js';
import { ouvrirTableauDesCommandes } from './tableau.js';
import { ouvrirLeMarche } from './marcheVue.js';
import { bulleDuRush } from './interieurMagasin.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';

const TABLEAU = 'tableau_des_commandes';
const RESSOURCE_DU_TABLEAU = 'or'; // la bulle du tableau montre ce que la commande rapporte

// La ressource à récolter qui mérite une bulle : la réserve a atteint sa part du maximum,
// ou le bâtiment est arrêté faute de matières et il reste quelque chose à prendre. Exportée pour l'action Ramasser.
export function ressourceARecolter(idBatiment) {
  // Pendant le tutoriel, la bulle vient tôt (il la montre) ; ensuite seulement quand la réserve est bien remplie, pour
  // ne pas couvrir la ville de bulles (retour du 30 nov. 2026).
  const tutoriel = partieDe('socle/progression')?.tutoriel;
  const { partDeLaReserve, partPendantLeTutoriel } = lireDonnees(ZONE).bulles;
  const part = tutoriel?.fini || tutoriel?.passe ? partDeLaReserve : partPendantLeTutoriel;
  const maximum = reserveMax(idBatiment);
  const arrete = Boolean(ficheActive(idBatiment).consommationDeBase) && manqueUneMatiere(idBatiment);
  const pretes = Object.entries(recoltePossible(idBatiment)).filter(([id, n]) => arrete || n >= maximum[id] * part);
  return pretes.length ? pretes[0][0] : null;
}

// La bulle du marché, toujours là une fois rénové : c'est par elle qu'on ouvre son panneau.
const RESSOURCE_DU_MARCHE = 'or';

function bulleVoulue(idBatiment) {
  if (batiment(idBatiment).niveau <= 0) return null;
  if (ficheDe(idBatiment).marche) return { idRessource: RESSOURCE_DU_MARCHE, auTap: ouvrirLeMarche };
  const aRecolter = ressourceARecolter(idBatiment);
  if (aRecolter) return { idRessource: aRecolter, auTap: () => recolter(idBatiment), nombre: recoltePossible(idBatiment)[aRecolter], recolte: true };
  if (bulleDuRush(idBatiment)) return bulleDuRush(idBatiment); // V3-R3 : le rush du magasin s'annonce sur la ville
  const aVendre = Object.keys(miseEnVentePossible(idBatiment));
  if (aVendre.length && manqueUneMatiere(idBatiment)) return { idRessource: aVendre[0], auTap: () => mettreEnVente(idBatiment) };
  return null;
}

function mettreAJourLaBulle(idEmplacement, bulle) {
  if (bulle) poserBulle(idEmplacement, bulle.idRessource, bulle.auTap, bulle.nombre ?? null);
  else retirerBulle(idEmplacement);
}

// À appeler à chaque tic et après chaque action : les bulles suivent l'état.
export function mettreAJourLesBulles() {
  for (const fiche of fiches()) mettreAJourLaBulle(fiche.id, bulleVoulue(fiche.id));
  mettreAJourLesBullesDuMonde();
  const livrable = commandesVisibles().some((commande) => peutRemplir(commande.id));
  mettreAJourLaBulle(TABLEAU, livrable ? { idRessource: RESSOURCE_DU_TABLEAU, auTap: ouvrirTableauDesCommandes } : null);
}

declarerObjetDeCarte(TABLEAU, ouvrirTableauDesCommandes);

// ----- Tout ramasser (phase 8, mission Romain 5, P19) -----

// Les bâtiments dont la bulle est une récolte (ni la vente, ni le marché, ni le tableau des commandes).
export function recoltesPretes() {
  return fiches().filter((fiche) => bulleVoulue(fiche.id)?.recolte).map((fiche) => fiche.id);
}

// Ramasse tout ce qui est prêt, par le même chemin que le toucher de chaque bulle (recolte_faite part pour chacun) ;
// ce qui ne tient pas dans l'entrepôt reste dans le bâtiment. Renvoie les bâtiments ramassés.
function jouerToutRamasser() {
  const ids = recoltesPretes();
  for (const id of ids) bulleVoulue(id)?.auTap();
  mettreAJourLesBulles();
  return ids;
}

// Le bouton se montre à partir du minimum de récoltes prêtes (data/tycoon, clé toutRamasser).
declarerToutRamasser({
  etat: () => {
    const ids = recoltesPretes();
    if (ids.length < lireDonnees(ZONE).toutRamasser.minimum) return null;
    return { texte: texte(ZONE, 'toutRamasser.bouton'), nombre: ids.length, icone: ficheRessource(ressourceARecolter(ids[0])).icone };
  },
  ramasser: toutRamasser,
});

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function toutRamasser(...args) {
  return faire('tycoon.toutRamasser', ...args);
}
declarerGeste('tycoon.toutRamasser', jouerToutRamasser, { unique: true });

// ----- Le revenu du monde (V1, mission Romain 6) : routes et villages libres, sur la carte du monde -----

// Les routes versent le lot que la guerre a cumulé jour après jour, au tarif de chaque moment (revenuAToucher, E10) ;
// chaque village libre, le lot fixe de data/tycoon (clé revenuDuMonde) par jour du monde.
function revenuDesVillages() {
  const libres = villagesDuMonde().filter((village) => village.etat === 'libere').length;
  const { village } = lireDonnees(ZONE).revenuDuMonde;
  return Object.fromEntries(Object.entries(village).map(([id, n]) => [id, n * libres]));
}

// Après l'encaissement, le cumul provisoire des routes (guerre) repart de 0 : il ne se touche pas deux fois.
declarerRevenuDuMonde('routes', revenuAToucher, () => encaisserLesRoutes(0), true);
declarerRevenuDuMonde('villages', revenuDesVillages);

function lotDuLieu(parJour) {
  const lot = {};
  for (const [id, n] of Object.entries(parJour)) if (Math.floor(n * joursDuMonde()) > 0) lot[id] = Math.floor(n * joursDuMonde());
  return lot;
}

// La part d'une route dans le lot cumulé des routes : celle de son revenu du jour dans le revenu de toutes.
function lotDeLaRoute(parJour) {
  const tout = revenuDesRoutes();
  const cumule = revenuAToucher();
  const lot = {};
  for (const [id, n] of Object.entries(parJour)) {
    const part = tout[id] > 0 ? Math.floor((cumule[id] || 0) * n / tout[id]) : 0;
    if (part > 0) lot[id] = part;
  }
  return lot;
}

// Les lieux de la carte qui ont quelque chose à prendre : { cle, sorte, id, lot }. Une route est posée sur la place forte
// de sa contrée, un village libre sur lui-même.
function lieuxARamasser() {
  const lieux = [];
  const { village } = lireDonnees(ZONE).revenuDuMonde;
  for (const v of villagesDuMonde().filter((lieu) => lieu.etat === 'libere')) lieux.push({ sorte: 'village', id: v.id, lot: lotDuLieu(village) });
  for (const route of routes()) {
    const placeForte = listeDesContrees().find((contree) => contree.id === route.contree)?.placeForte;
    if (placeForte) lieux.push({ sorte: 'placeForte', id: placeForte, lot: lotDeLaRoute(ficheDuNiveau(route.id, route.niveau)?.revenu || {}) });
  }
  return lieux.filter(({ lot }) => Object.keys(lot).length);
}

const bullesDuMonde = new Set();

// Un toucher sur une bulle du monde prend tout le revenu cumulé (un seul cumul pour tous les lieux).
export function mettreAJourLesBullesDuMonde() {
  const voulues = new Set();
  for (const { sorte, id, lot } of lieuxARamasser()) {
    const [idRessource, nombre] = Object.entries(lot)[0];
    poserBulleDuMonde(sorte, id, { idRessource, nombre, auTap: ramasserLeMonde });
    voulues.add(`${sorte}:${id}`);
  }
  for (const cle of bullesDuMonde) if (!voulues.has(cle)) retirerBulleDuMonde(...cle.split(':'));
  bullesDuMonde.clear();
  voulues.forEach((cle) => bullesDuMonde.add(cle));
}

export function ramasserLeMonde(...args) {
  return faire('tycoon.ramasserLeMonde', ...args);
}
declarerGeste('tycoon.ramasserLeMonde', () => {
  const revenus = revenusDuMonde();
  if (revenus.length) encaisserLeRevenuDuMonde(revenus);
  mettreAJourLesBulles();
}, { unique: true });

// « Tout ramasser » de la carte du monde : se montre dès qu'un lieu a quelque chose à prendre.
declarerToutRamasser({
  etat: () => {
    const lieux = lieuxARamasser();
    if (!lieux.length) return null;
    return { texte: texte(ZONE, 'toutRamasser.bouton'), nombre: lieux.length, icone: ficheRessource(Object.keys(lieux[0].lot)[0]).icone };
  },
  ramasser: ramasserLeMonde,
}, 'monde');
