// Les villageois (document §3.2) : ils arrivent tant que le royaume a de quoi les loger, et chacun peut avoir
// un métier, c'est-à-dire un poste dans un bâtiment (fermier à la ferme, vendeur au magasin).
// Chaque villageois au travail ajoute un bonus à la production de son bâtiment (data/socle/economie), plus ou moins
// grand selon son aptitude pour le métier (aptitudes.js) : un bon fermier ajoute plus qu'un fermier moyen.
// Un villageois est { id, metier, aptitudes, genre, nom, visage, couleurs, arrive } : metier est l'id du bâtiment où il
// travaille, ou null ; aptitudes donne son niveau pour chaque aptitude ({ agriculture: 'bon', … }) ; nom, visage et
// jour d'arrivée en font une personne (personnes.js, V3-PA5). Le joueur choisit qui travaille où (changerDeMetier),
// ou va vite : + place le plus doué des villageois sans métier, − retire le moins doué du bâtiment.
// L'état est etat.ville.villageois : { liste, prochaineArrivee } (secondes de jeu avant le prochain), prochainId (le
// numéro du prochain villageois), villagesAccueillis (les villages libérés, qui ajoutent des places), et enAttente :
// les villageois d'un village libéré (V1, mission Paulin 5) qui attendent un logement, logés un par un dès qu'il y a
// de la place, sans attendre le bonheur : ils rentrent chez eux.

import { ecouter, emettre, gesteCommun, jeMene, jourDeJeu, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { estUnePersonne, personneNeuve } from './personnes.js';
import { ficheDe, niveauDe } from './batiments.js';
import { aptitudesCompletees, aptitudesNeuves, facteurDAptitude, listeDesAptitudes } from './aptitudes.js';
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
// id : son numéro ; dejaPris : les personnes déjà là (leurs noms sont évités) ; arrive : son jour d'arrivée.
export function villageoisNeuf(aleatoire = Math.random, { id = 0, dejaPris = [], arrive = 1 } = {}) {
  return { id, metier: null, aptitudes: aptitudesNeuves(aleatoire), ...personneNeuve(aleatoire, dejaPris), arrive };
}

export function villageoisDeDepart() {
  const liste = [];
  for (let i = 0; i < reglages().populationDeDepart; i += 1) liste.push(villageoisNeuf(Math.random, { id: i + 1, dejaPris: liste }));
  return { liste, prochaineArrivee: reglages().secondesParArrivee, enAttente: [], prochainId: liste.length + 1, villagesAccueillis: [] };
}

// Tous les villageois, logés ou en attente : les noms déjà portés.
function toutLeMonde() {
  return [...etat().liste, ...(etat().enAttente ?? [])];
}

// Un villageois neuf, numéroté, arrivé aujourd'hui.
function villageoisQuiArrive() {
  const id = etat().prochainId;
  etat().prochainId += 1;
  return villageoisNeuf(Math.random, { id, dejaPris: toutLeMonde(), arrive: jourDeJeu() });
}

export function population() {
  return etat().liste.length;
}

// Combien de villageois logent les logements à ce niveau (V3-PA5 : la place monte plus vite, 38 au niveau 10).
export function logesDesLogements(niveau) {
  const table = ficheDe('logements').logesSelonLeNiveau;
  return table[Math.max(0, Math.min(niveau, table.length - 1))] ?? 0;
}

// Les places qu'offrent les villages libérés (V3-PA5, décision 15) : quelques-unes par village.
function placesDesVillages() {
  return (etat().villagesAccueillis?.length ?? 0) * lireDonnees(ZONE).villagesLiberes.placesParVillage;
}

// Combien de villageois le royaume peut loger : le manoir, les logements selon leur niveau et les villages libérés.
export function capaciteDeLogement() {
  return reglages().logesParLeManoir + logesDesLogements(niveauDe('logements')) + placesDesVillages();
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

function copie(villageois) {
  return villageois ? { ...villageois, aptitudes: { ...villageois.aptitudes }, couleurs: { ...villageois.couleurs } } : null;
}

// Les villageois, dans l'ordre d'arrivée : des copies, pour lire qui ils sont, où ils travaillent et ce qu'ils savent faire.
export function listeDesVillageois() {
  return etat().liste.map(copie);
}

// Un villageois par son numéro (une copie), ou null.
export function villageoisParId(id) {
  return copie(etat().liste.find((villageois) => villageois.id === id));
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

// Le villageois sans métier qu'un toucher sur « Le meilleur disponible » enverrait dans ce bâtiment (une copie), ou null.
export function meilleurDisponible(idBatiment) {
  return copie(leMeilleurLibre(idBatiment));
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

// Un villageois change de métier (V3-PA5) : idBatiment, ou null pour le laisser sans métier. Il faut une place libre.
function changerDeMetierIci(id, idBatiment) {
  const villageois = etat().liste.find((v) => v.id === id);
  const cible = idBatiment ?? null;
  if (!villageois || villageois.metier === cible) return false;
  if (cible !== null && villageoisAffectes(cible) >= placesDeTravail(cible)) return false;
  const avant = villageois.metier;
  villageois.metier = cible;
  for (const idBat of [avant, cible].filter(Boolean)) emettre('villageois_affecte', { id: idBat, nombre: villageoisAffectes(idBat) });
  return true;
}

const changerDeMetierCommun = gesteCommun('ville.changerDeMetier', changerDeMetierIci, {
  raison: (id, idBatiment) => texte(ZONE, 'villageois.refus.complet', { n: idBatiment ? placesDeTravail(idBatiment) : 0 }),
});

export function changerDeMetier(id, idBatiment) {
  return changerDeMetierCommun(id, idBatiment ?? null);
}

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
// V3-PA5 : un villageois d'avant les personnes reçoit un numéro, un nom et un visage, arrivé au jour 1 ; il garde son
// métier et ses aptitudes. Les villages déjà libérés sont repris de la guerre au chargement (villagesAccueillis null).
export function migrerLesVillageois(anciens, aleatoire = Math.random) {
  const depart = villageoisDeDepart();
  const liste = Array.isArray(anciens?.liste) ? anciens.liste : depart.liste;
  const file = Array.isArray(anciens?.enAttente) ? anciens.enAttente : [];
  const ids = [...liste, ...file].map((v) => v?.id).filter(Number.isInteger);
  let prochainId = Math.max(Number(anciens?.prochainId) || 0, ...ids.map((id) => id + 1), 1);
  const personnes = [];
  const enPersonne = (villageois, metier) => {
    const base = { metier, aptitudes: aptitudesCompletees(villageois?.aptitudes, aleatoire) };
    if (estUnePersonne(villageois)) return personnes[personnes.push({ ...villageois, ...base }) - 1];
    const id = Number.isInteger(villageois?.id) ? villageois.id : prochainId++;
    return personnes[personnes.push({ id, ...base, ...personneNeuve(aleatoire, personnes), arrive: Number(villageois?.arrive) || 1 }) - 1];
  };
  return {
    ...depart,
    ...anciens,
    liste: liste.map((villageois) => enPersonne(villageois, villageois?.metier ?? null)),
    enAttente: file.map((villageois) => enPersonne(villageois, null)),
    prochainId,
    villagesAccueillis: Array.isArray(anciens?.villagesAccueillis) ? anciens.villagesAccueillis : null,
  };
}

function accueillir() {
  etat().liste.push(villageoisQuiArrive());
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
  if (!etat().villagesAccueillis) etat().villagesAccueillis = [];
  if (id && !etat().villagesAccueillis.includes(id)) etat().villagesAccueillis.push(id);
  const nombre = Math.max(0, Math.floor(Number(villageois) || 0));
  const aptitude = aptitudeDuVillage(id, contree);
  for (let i = 0; i < nombre; i += 1) {
    const neuf = villageoisQuiArrive();
    neuf.aptitudes[aptitude] = lireDonnees(ZONE).villagesLiberes.niveauFort;
    etat().enAttente.push(neuf);
  }
  return nombre;
}

// Ce que vaut un villageois pour la relève (V3-PA5, D1) : la somme des facteurs de ses aptitudes, et d'abord celui de
// son métier s'il en a un. Avant, la relève additionnait les noms des niveaux (« bon », « faible ») : la comparaison
// devenait alphabétique et c'était le meilleur qui repartait.
function valeurPourLaReleve(villageois) {
  const somme = listeDesAptitudes().reduce((total, id) => total + facteurDAptitude(villageois, id), 0);
  return [villageois.metier ? facteurDuVillageois(villageois, villageois.metier) : 0, somme];
}

// Celui que relève le premier de la file : le moins doué des sans-métier, sinon le moins doué dans son métier.
function leReleve() {
  const sansMetier = etat().liste.filter((villageois) => !villageois.metier);
  const moinsBon = (a, b) => { const [ma, sa] = valeurPourLaReleve(a); const [mb, sb] = valeurPourLaReleve(b); return ma < mb || (ma === mb && sa < sb); };
  return (sansMetier.length ? sansMetier : etat().liste).reduce((pire, villageois) => (moinsBon(villageois, pire) ? villageois : pire));
}

// Une partie d'avant V3-PA5 reprend les villages déjà libérés (la guerre les garde) : leurs places s'ouvrent.
ecouter('partie_chargee', () => {
  if (!jeMene() || Array.isArray(etat()?.villagesAccueillis)) return;
  etat().villagesAccueillis = Object.keys(partieDe('guerre')?.monde?.villages ?? {}).filter((id) => partieDe('guerre').monde.villages[id]);
});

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
    const releve = leReleve();
    const neuf = etat().enAttente.shift();
    neuf.metier = releve.metier ?? null;
    neuf.arrive = jourDeJeu();
    etat().liste[etat().liste.indexOf(releve)] = neuf;
    emettre('villageois_arrive', { population: population() });
    return;
  }
  avantLeProchainDeLaFile = lireDonnees(ZONE).villagesLiberes.secondesEntreArrivees;
  const neuf = etat().enAttente.shift();
  neuf.arrive = jourDeJeu();
  etat().liste.push(neuf);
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
