// Les villageois (document §3.2) : ils arrivent tant que le royaume a de quoi les loger, et chacun peut avoir
// un métier, c'est-à-dire un poste dans un bâtiment (fermier à la ferme, vendeur au magasin).
// Chaque villageois au travail ajoute un bonus à la production de son bâtiment (data/socle/economie), plus ou moins
// grand selon son aptitude pour le métier (aptitudes.js) : un bon fermier ajoute plus qu'un fermier moyen.
// Un villageois est { metier, aptitudes } : metier est l'id du bâtiment où il travaille, ou null ;
// aptitudes donne son niveau pour chaque aptitude ({ agriculture: 'bon', … }).
// Le joueur ne choisit pas encore qui travaille où (fiche enrichie de la phase 7) : + place le plus doué des
// villageois sans métier, − retire le moins doué du bâtiment.
// L'état est etat.ville.villageois : { liste, prochaineArrivee } (secondes de jeu avant le prochain), et enAttente :
// les villageois d'un village libéré (V1, mission Paulin 5) qui attendent un logement, logés un par un dès qu'il y a
// de la place, sans attendre le bonheur : ils rentrent chez eux.

import { emettre, gesteCommun, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { ficheDe, niveauDe } from './batiments.js';
import { aptitudesCompletees, aptitudesNeuves, facteurDAptitude } from './aptitudes.js';
import { travailDuHerosPoste } from './herosAuTravail.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).villageois;
}

function metiers() {
  return lireDonnees(ZONE).metiers;
}

function etat() {
  return partieDe(ZONE).villageois;
}

// Un villageois qui arrive : sans métier, avec ses aptitudes tirées au hasard. Ne lit jamais l'état : la partie
// neuve l'appelle au chargement du module.
export function villageoisNeuf(aleatoire = Math.random) {
  return { metier: null, aptitudes: aptitudesNeuves(aleatoire) };
}

export function villageoisDeDepart() {
  return { liste: Array.from({ length: reglages().populationDeDepart }, () => villageoisNeuf()), prochaineArrivee: reglages().secondesParArrivee, enAttente: [] };
}

export function population() {
  return etat().liste.length;
}

// Combien de villageois le royaume peut loger : le manoir, plus les logements selon leur niveau.
export function capaciteDeLogement() {
  return reglages().logesParLeManoir + ficheDe('logements').logesParNiveau * niveauDe('logements');
}

// Les bâtiments qui emploient des villageois (clé metiers des données), dans l'ordre des données.
export function batimentsAvecMetier() {
  return Object.keys(metiers()).filter((id) => !id.startsWith('_') && ficheDe(id));
}

// Le nom du métier d'un bâtiment (« fermier »), ou null s'il n'emploie personne.
export function metierDe(idBatiment) {
  return metiers()[idBatiment]?.metier ?? null;
}

// Places de travail d'un bâtiment : elles grandissent avec son niveau ; aucune tant qu'il est en ruine.
export function placesDeTravail(idBatiment) {
  const metier = metiers()[idBatiment];
  return metier && ficheDe(idBatiment) ? metier.placesParNiveau * niveauDe(idBatiment) : 0;
}

// L'aptitude à laquelle le métier d'un bâtiment fait appel (« agriculture »), ou null.
export function aptitudeDuMetier(idBatiment) {
  return metiers()[idBatiment]?.aptitude ?? null;
}

// Ce que vaut un villageois dans ce bâtiment : 1 pour un villageois moyen, plus s'il est doué pour le métier, moins sinon.
export function facteurDuVillageois(villageois, idBatiment) {
  return facteurDAptitude(villageois, aptitudeDuMetier(idBatiment));
}

// Combien de villageois travaillent dans ce bâtiment : un nombre entier de têtes.
export function villageoisAffectes(idBatiment) {
  return etat().liste.filter((villageois) => villageois.metier === idBatiment).length;
}

// Le travail fourni par les villageois d'un bâtiment, compté en villageois moyens : c'est ce nombre, et non le
// nombre de têtes, qui entre dans la production (un bon fermier et un fermier faible valent 1,5 + 0,5 = 2).
// Le héros posté dans le bâtiment (herosAuTravail.js, V1 P4) y ajoute son travail.
export function travailDesVillageois(idBatiment) {
  return etat().liste
    .filter((villageois) => villageois.metier === idBatiment)
    .reduce((somme, villageois) => somme + facteurDuVillageois(villageois, idBatiment), travailDuHerosPoste(idBatiment));
}

// Les villageois, dans l'ordre d'arrivée : des copies, pour lire qui travaille où et avec quelles aptitudes.
export function listeDesVillageois() {
  return etat().liste.map((villageois) => ({ metier: villageois.metier, aptitudes: { ...villageois.aptitudes } }));
}

export function villageoisSansMetier() {
  return etat().liste.filter((villageois) => villageois.metier === null).length;
}

export function peutAffecter(idBatiment) {
  return villageoisSansMetier() > 0 && villageoisAffectes(idBatiment) < placesDeTravail(idBatiment);
}

// Le villageois sans métier le plus doué pour ce bâtiment ; à égalité, le plus ancien.
function leMeilleurLibre(idBatiment) {
  let meilleur = null;
  for (const villageois of etat().liste) {
    if (villageois.metier !== null) continue;
    if (!meilleur || facteurDuVillageois(villageois, idBatiment) > facteurDuVillageois(meilleur, idBatiment)) meilleur = villageois;
  }
  return meilleur;
}

// Le villageois de ce bâtiment le moins doué pour son métier ; à égalité, le dernier arrivé.
function leMoinsDoue(idBatiment) {
  let choisi = null;
  for (const villageois of etat().liste) {
    if (villageois.metier !== idBatiment) continue;
    if (!choisi || facteurDuVillageois(villageois, idBatiment) <= facteurDuVillageois(choisi, idBatiment)) choisi = villageois;
  }
  return choisi;
}

function affecterIci(idBatiment) {
  if (!peutAffecter(idBatiment)) return false;
  leMeilleurLibre(idBatiment).metier = idBatiment;
  emettre('villageois_affecte', { id: idBatiment, nombre: villageoisAffectes(idBatiment) });
  return true;
}

function libererIci(idBatiment) {
  const villageois = leMoinsDoue(idBatiment);
  if (!villageois) return false;
  villageois.metier = null;
  emettre('villageois_affecte', { id: idBatiment, nombre: villageoisAffectes(idBatiment) });
  return true;
}

// Partie commune (phase 9, mission Paulin 9-2) : + et − sont des gestes (gesteCommun du noyau), joués chez le meneur.
const affecterUnVillageois = gesteCommun('ville.affecter', affecterIci, {
  raison: (idBatiment) => texte(ZONE, villageoisSansMetier() > 0 ? 'villageois.refus.complet' : 'villageois.refus.aucun_libre', { n: placesDeTravail(idBatiment) }),
});
const libererUnVillageois = gesteCommun('ville.liberer', libererIci, { raison: () => texte(ZONE, 'villageois.refus.personne') });

// Donne un métier dans ce bâtiment au villageois sans métier le plus doué pour lui. Renvoie faux si c'est impossible.
export function affecter(idBatiment) {
  return affecterUnVillageois(idBatiment);
}

// Rend libre de son métier le villageois le moins doué de ce bâtiment. Renvoie faux s'il n'y en a pas.
export function liberer(idBatiment) {
  return libererUnVillageois(idBatiment);
}

// Un bâtiment qui perd des places (jamais en jeu normal, mais possible après un changement des données)
// rend ses villageois en trop : personne ne travaille sans poste.
function rendreLesVillageoisEnTrop() {
  for (const id of new Set(etat().liste.map((villageois) => villageois.metier).filter(Boolean))) {
    while (villageoisAffectes(id) > placesDeTravail(id)) liberer(id);
  }
}

// Secondes de jeu avant le prochain villageois, ou null si les logements sont pleins.
export function prochaineArrivee() {
  return population() < capaciteDeLogement() ? etat().prochaineArrivee : null;
}

export function logementsPleins() {
  return population() >= capaciteDeLogement();
}

// Un villageois quitte le royaume : d'abord un sans métier, sinon le dernier arrivé dans son métier.
export function faireUnDepart() {
  const liste = etat().liste;
  const libre = liste.findLastIndex((villageois) => villageois.metier === null);
  liste.splice(libre >= 0 ? libre : liste.length - 1, 1);
  emettre('villageois_parti', { population: population() });
}

// Sauvegarde : les villageois d'une ancienne partie ({ metier, talent }) gardent leur métier et reçoivent leurs
// aptitudes, au moins neutres. Un villageois qui a déjà ses aptitudes ne change pas : la migration repasse à chaque
// chargement. Une liste illisible est remplacée par les villageois de départ.
export function migrerLesVillageois(anciens, aleatoire = Math.random) {
  const depart = villageoisDeDepart();
  const liste = Array.isArray(anciens?.liste) ? anciens.liste : depart.liste;
  return {
    ...depart,
    ...anciens,
    liste: liste.map((villageois) => ({ metier: villageois?.metier ?? null, aptitudes: aptitudesCompletees(villageois?.aptitudes, aleatoire) })),
    enAttente: Array.isArray(anciens?.enAttente) ? anciens.enAttente.map((villageois) => ({ metier: null, aptitudes: aptitudesCompletees(villageois?.aptitudes, aleatoire) })) : [],
  };
}

function accueillir() {
  etat().liste.push(villageoisNeuf());
  emettre('villageois_arrive', { population: population() });
}

// ----- Les villageois des villages libérés (V1, mission Paulin 5) -----

let avantLeProchainDeLaFile = 0;

// Combien de villageois d'un village libéré attendent un logement.
export function villageoisEnAttente() {
  return etat().enAttente?.length ?? 0;
}

// L'aptitude forte d'un village : la sienne dans les données, sinon celle de sa contrée, sinon celle par défaut.
export function aptitudeDuVillage(id, contree) {
  const r = lireDonnees(ZONE).villagesLiberes;
  return r.parVillage?.[id] ?? r.parContree?.[contree] ?? r.parDefaut;
}

// Un village libéré envoie ses villageois : ils entrent dans la file, chacun avec l'aptitude forte de son village.
export function recevoirLesVillageois({ id, contree, villageois } = {}) {
  const nombre = Math.max(0, Math.floor(Number(villageois) || 0));
  const aptitude = aptitudeDuVillage(id, contree);
  for (let i = 0; i < nombre; i += 1) {
    const neuf = villageoisNeuf();
    neuf.aptitudes[aptitude] = lireDonnees(ZONE).villagesLiberes.niveauFort;
    etat().enAttente.push(neuf);
  }
  return nombre;
}

// Loge le premier de la file s'il y a une place ; un toutes les secondesEntreArrivees, pour qu'on les voie arriver en file.
function logerLaFile(secondes) {
  avantLeProchainDeLaFile -= secondes;
  if (!villageoisEnAttente() || avantLeProchainDeLaFile > 0) return;
  if (population() >= capaciteDeLogement()) {
    // Logements au maximum et pleins : la file n'aurait jamais de place (retour de Paulin, 29 nov. 2026 : « 2 villageois
    // attendent et ne partent pas »). Le premier de la file relève alors le villageois le moins doué, qui repart vivre
    // au village libéré ; il reprend son métier. Le royaume n'y perd jamais.
    if (niveauDe('logements') < ficheDe('logements').niveauMax || !etat().liste.length) return;
    avantLeProchainDeLaFile = lireDonnees(ZONE).villagesLiberes.secondesEntreArrivees;
    const somme = (villageois) => Object.values(villageois.aptitudes ?? {}).reduce((total, n) => total + n, 0);
    const sansMetier = etat().liste.filter((villageois) => !villageois.metier);
    const releve = (sansMetier.length ? sansMetier : etat().liste).reduce((pire, villageois) => (somme(villageois) < somme(pire) ? villageois : pire));
    const neuf = etat().enAttente.shift();
    neuf.metier = releve.metier ?? null;
    etat().liste[etat().liste.indexOf(releve)] = neuf;
    emettre('villageois_arrive', { population: population() });
    return;
  }
  avantLeProchainDeLaFile = lireDonnees(ZONE).villagesLiberes.secondesEntreArrivees;
  etat().liste.push(etat().enAttente.shift());
  emettre('villageois_arrive', { population: population() });
}

// Un tic de l'horloge : un villageois arrive à chaque intervalle, tant qu'il reste de la place
// et que le bonheur le permet (accueil, donné par la ville). Ceux de la file passent d'abord.
export function avancerLesVillageois(secondes, accueil = true) {
  rendreLesVillageoisEnTrop();
  logerLaFile(secondes);
  if (population() >= capaciteDeLogement() || !accueil) {
    etat().prochaineArrivee = reglages().secondesParArrivee;
    return;
  }
  etat().prochaineArrivee -= secondes;
  if (etat().prochaineArrivee > 0) return;
  etat().prochaineArrivee += reglages().secondesParArrivee;
  accueillir();
}
