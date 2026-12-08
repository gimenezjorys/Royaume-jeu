// La pièce du magasin (moule commun de socle/rendu) : la réserve, des étagères, le comptoir, et des clients.
// On remplit le rayon à la réserve, on prend des articles sur une étagère, on sert le client qui attend au comptoir :
// il paie mieux que la vente seule (son type, son pourboire) et le service donne le bonus de travail.
// Prendre sur une étagère se fait tout seul en arrivant ; remplir le rayon et servir attendent le bouton du poste.
// Les signes suivent la chaîne : la réserve bat quand le rayon est vide et que le stock a du blé, le comptoir quand un
// client attend, une étagère quand il attend et qu'on n'a pas de quoi le servir. Ces gestes comptent pour les objectifs
// (mise_en_vente, recolte_faite de l'or payé, source 'main'). Phase 8 (Romain 2, P13) : le client qui attend a une bulle
// au-dessus de lui (l'article, combien, ce qu'il paie, son pourboire).
// V3 (mission Romain R3) : un rayon par produit (rayons.js), une étagère par rayon ; le client demande un produit précis
// (le riche, le plus cher), son panier et ce qu'il paie montent avec le niveau du magasin, et le rush (pourboire × 3)
// s'annonce aussi sur la ville, par un message et une bulle sur le magasin.
// Forme de la pièce : data/tycoon/equilibrage.json, clé interieurs.magasin. Chiffres : clés clientsDuMagasin et clients.

import { dureeDUneJournee, emettre, formatDeLaLangue, jourDeJeu, lireDonnees, partieDe, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { ajouter, ficheRessource, nomDeRessource } from '../socle/economie/economie.js';
import { declarerTypeDePoste, declarerVieDInterieur, ouvrirInterieur } from '../socle/rendu/rendu.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { facteurDePrixDuNiveau, montantPaye, panierDuNiveau, produitDemande, tirerClient } from './clients.js';
import { partDesClientsRiches } from './rangs.js';
import { enRayon, placeEnRayon, prixAuMagasin, produitsOuverts, raisonDeLaFermeture, rayonDuType, tousLesRayons } from './rayons.js';
import { ZONE, batiment } from './etat.js';
import { bonusDeReputation, mettreEnVente, miseEnVentePossible } from './production.js';
import { compterUnTravail, texteDuBonus } from './travail.js';
import { declarerGeste, faireEtAttendre } from '../socle/economie/gestes.js';
import { imageDe } from '../socle/effets/effets.js';

const MAGASIN = 'magasin';
const RESERVE = 'assets/tycoon/poste-reserve.svg';
const ETAGERE = 'assets/tycoon/poste-etagere.svg';
const ETAGERE_VIDE = 'assets/tycoon/poste-etagere-vide.svg';
const COMPTOIR = 'assets/tycoon/poste-comptoir.svg';
const A_LA_MAIN = 'main';
const OR = 'or';

// Ce qui se passe dans la pièce pendant la visite : les clients présents (un seul hors rush) et le temps avant le suivant.
let visite = null;

function reglages() {
  return lireDonnees(ZONE).clientsDuMagasin;
}

// L'image peinte du client (registre d'images, id client-<type>) ; l'ancien SVG en repli.
function imageDuClient(idType) {
  return imageDe(`client-${idType}`, `assets/tycoon/client-${idType}.svg`);
}

// L'étagère d'un rayon ajouté en V3 prend l'image peinte de l'étal (pleine ou vide) ; l'ancien SVG en repli.
function imageDeLEtagere(pleine) {
  return pleine ? imageDe('poste-etal-pleine-propre', ETAGERE) : imageDe('poste-etal-vide-propre', ETAGERE_VIDE);
}

function niveau() {
  return Math.max(1, batiment(MAGASIN).niveau);
}

// Le prix d'un article au magasin : ce que la vente seule rapporte, réputation comprise.
function prixDeLArticle(idRessource) {
  return prixAuMagasin(idRessource) * bonusDeReputation(MAGASIN);
}

function actionDeLaReserve() {
  const possible = Object.keys(miseEnVentePossible(MAGASIN)).length > 0;
  return { texte: texte(ZONE, possible ? 'poste.reserve.remplir' : 'poste.reserve.rien'), possible, agir: () => mettreEnVente(MAGASIN, A_LA_MAIN) };
}

// La réserve bat quand un rayon vide peut être regarni.
function reserveAttendue() {
  return Object.keys(miseEnVentePossible(MAGASIN)).some((id) => enRayon(id) <= 0);
}

function clientQuiAttend() {
  return visite?.clients.find((client) => client.etat === 'attend') || null;
}

// Le produit qu'on prend à l'étagère d'un rayon : celui que le client attend s'il est de ce rayon, sinon le premier garni.
function produitAPrendre(rayon) {
  const produits = Object.keys(rayon.produits);
  const demande = clientQuiAttend()?.produit;
  if (produits.includes(demande)) return demande;
  return produits.find((id) => enRayon(id) > 0) ?? produits[0];
}

// Ce qu'il manque dans les mains pour servir le client qui attend ce produit (0 s'il attend autre chose).
function manquePourLeClient(pile, idRessource) {
  const client = clientQuiAttend();
  return client?.produit === idRessource ? Math.max(0, client.panier - pile.compter(idRessource)) : 0;
}

// Les mains pleines d'autre chose : ce qui n'est pas ce produit retourne dans son rayon.
function reposerLeReste(pile, idRessource) {
  const contenu = pile.vider();
  pile.ajouter(idRessource, contenu[idRessource] || 0);
  delete contenu[idRessource];
  return faireEtAttendre('tycoon.reposerEnRayon', contenu);
}

function jouerReposerEnRayon(lot) {
  const { rayon } = batiment(MAGASIN);
  for (const [id, nombre] of Object.entries(lot)) rayon[id] = (rayon[id] || 0) + Math.max(0, nombre);
  return true;
}
declarerGeste('tycoon.reposerEnRayon', jouerReposerEnRayon);

// Prend sur l'étagère ce qu'il faut pour le client qui attend ce produit, sinon autant que les mains peuvent porter.
// Partie commune : les rayons sont communs (une action), les mains sont à ce téléphone.
async function prendreSurLEtagere(pile, idRessource) {
  const manque = manquePourLeClient(pile, idRessource);
  if (manque > pile.place()) await reposerLeReste(pile, idRessource);
  const voulu = Math.min(manque || pile.place(), pile.place(), enRayon(idRessource));
  const pris = await faireEtAttendre('tycoon.prendreSurLEtagere', idRessource, voulu);
  if (pris > 0) pile.ajouter(idRessource, pris);
}

function jouerPrendreSurLEtagere(idRessource, voulu) {
  const pris = Math.max(0, Math.min(voulu, enRayon(idRessource)));
  if (pris > 0) batiment(MAGASIN).rayon[idRessource] -= pris;
  return pris;
}
declarerGeste('tycoon.prendreSurLEtagere', jouerPrendreSurLEtagere);

function actionDeLEtagere({ poste, pile }) {
  const rayon = rayonDuType(poste.type);
  if (raisonDeLaFermeture(rayon) === 'batiment') return { texte: texte(ZONE, 'poste.rayon.ferme', { batiment: texte(ZONE, `batiment.${rayon.batiment}.nom`) }), possible: false };
  const idRessource = produitAPrendre(rayon);
  if (enRayon(idRessource) <= 0) return { texte: texte(ZONE, 'poste.etagere.vide'), possible: false };
  if (pile.place() <= 0 && manquePourLeClient(pile, idRessource) <= 0) return { texte: texte(ZONE, 'poste.mains_pleines'), possible: false };
  return { texte: texte(ZONE, 'poste.etagere.prendre'), possible: true, auto: true, agir: () => prendreSurLEtagere(pile, idRessource) };
}

function etagereGarnie({ poste }) {
  return Object.keys(rayonDuType(poste.type).produits).some((id) => enRayon(id) > 0);
}

// ----- Le rush (V1, mission Romain R8) : à certaines heures, cinq clients d'un coup, pourboire × 3 à la main (V3-R3) -----
function rush() {
  return reglages().rush;
}

// Les secondes de jeu depuis le matin d'une heure de la journée (de 0 à 24).
function secondesDeLHeure(heure) {
  return (heure / 24) * dureeDUneJournee();
}

// Le rush en cours ou à venir dans annonceSecondes : { cle, annonce, enCours } ; null sinon. cle : jour et heure, pour ne le jouer qu'une fois.
function rushDuMoment() {
  const secondes = tempsDeJeu() % dureeDUneJournee();
  for (const creneau of rush().heures) {
    const debut = secondesDeLHeure(creneau.debut);
    const fin = secondesDeLHeure(creneau.fin);
    const cle = `${jourDeJeu()}-${creneau.debut}`;
    if (secondes >= debut && secondes < fin) return { cle, enCours: true };
    if (secondes < debut && secondes >= debut - rush().annonceSecondes) return { cle, enCours: false };
  }
  return null;
}

// Le pourboire est multiplié quand le client est venu pendant un rush.
function pourboireFois(client) {
  return client.rush ? rush().pourboireMultiplie : 1;
}

// Un message court au-dessus de la pièce (l'annonce du rush).
function annoncerLeRush(cle) {
  const element = document.createElement('p');
  element.className = 'interieur-resume';
  element.textContent = texte(ZONE, cle, { n: rush().pourboireMultiplie });
  document.getElementById('interface')?.append(element);
  setTimeout(() => element.remove(), rush().dureeAnnonceMs);
}

function suivreLeRush() {
  const moment = rushDuMoment();
  if (!moment || batiment(MAGASIN).dernierRush === moment.cle) return;
  if (!moment.enCours) {
    if (visite.annonce === moment.cle) return;
    visite.annonce = moment.cle;
    annoncerLeRush('rush.annonce');
    if (annonceSurLaVille !== moment.cle) emettre('rush_du_magasin', { phase: 'annonce' });
    return;
  }
  batiment(MAGASIN).dernierRush = moment.cle;
  annoncerLeRush('rush.debut');
  emettre('rush_du_magasin', { phase: 'debut', clients: rush().clients });
  for (let n = 0; n < rush().clients; n += 1) faireEntrerUnClient(true);
}

// ----- Le rush vu de la ville (V3-R3) : un message, et une bulle sur le magasin qui y fait entrer -----
let annonceSurLaVille = null; // la clé du rush déjà annoncé sur la ville

// Le rush annoncé ou en cours qui reste à jouer ; pas pendant le tutoriel (il montre la bulle du magasin).
function rushAJouer() {
  const tutoriel = partieDe('socle/progression')?.tutoriel;
  if (batiment(MAGASIN).niveau <= 0 || !(tutoriel?.fini || tutoriel?.passe)) return null;
  const moment = rushDuMoment();
  return moment && batiment(MAGASIN).dernierRush !== moment.cle ? moment : null;
}

function annoncerSurLaVille() {
  const moment = rushAJouer();
  if (!moment || annonceSurLaVille === moment.cle) return;
  annonceSurLaVille = moment.cle;
  afficherMessage(ZONE, 'rush.ville', { n: rush().pourboireMultiplie });
  emettre('rush_du_magasin', { phase: 'annonce' });
}

// La bulle du magasin pendant qu'un rush reste à jouer (carte.js) : la toucher fait entrer dans la pièce ; null sinon.
export function bulleDuRush(idBatiment) {
  if (idBatiment !== MAGASIN || !rushAJouer()) return null;
  return { idRessource: rush().ressourceDeLaBulle, auTap: () => ouvrirInterieur(MAGASIN) };
}

// Un client attend, on n'a pas de quoi le servir, et cette étagère a son produit.
function etagereAttendue({ poste, pile }) {
  const client = clientQuiAttend();
  if (!client || !(client.produit in rayonDuType(poste.type).produits)) return false;
  return enRayon(client.produit) > 0 && pile.compter(client.produit) < client.panier;
}

// Ce que paie le client servi à la main : son panier au prix du magasin, sa paie, son pourboire, la prime de service,
// et ce que le niveau du magasin y ajoute.
function montantDuClient(client) {
  return montantPaye(client.type, prixDeLArticle(client.produit), client.panier, pourboireFois(client)) * reglages().primeDeService * facteurDePrixDuNiveau(niveau());
}

// Servir est une vente faite à la main : l'or payé entre dans le stock, comme une récolte du magasin. Partie commune :
// le client et les mains sont à ce téléphone, l'or au stock commun (une action, avec ce que le client paie).
function servir(client, pile) {
  faireEtAttendre('tycoon.servir', montantDuClient(client)).then((paye) => {
    if (paye === null) return;
    pile.retirer(client.produit, client.panier);
    faireSortir(client);
  });
}

function jouerServir(montant) {
  const paye = ajouter(OR, montant);
  compterUnTravail(MAGASIN);
  if (paye > 0) emettre('recolte_faite', { id: MAGASIN, lot: { [OR]: paye }, source: A_LA_MAIN });
  return paye;
}
declarerGeste('tycoon.servir', jouerServir);

function actionDuComptoir({ pile }) {
  const client = clientQuiAttend();
  if (!client) return { texte: texte(ZONE, 'poste.comptoir.attente'), possible: false };
  const libelle = texte(ZONE, 'poste.comptoir.servir', { n: client.panier, ressource: nomDeRessource(client.produit).toLowerCase() });
  return { texte: libelle, possible: pile.compter(client.produit) >= client.panier, agir: () => servir(client, pile) };
}

// La bulle du client qui attend (P13) : son produit, combien, ce qu'il paie et son pourboire, servi à la main.
function bulleDuClient(client) {
  const { type } = client;
  const prix = Math.round(montantDuClient(client));
  const part = (type.pourboire * pourboireFois(client)) / (1 + type.pourboire * pourboireFois(client));
  const pourboire = (Math.round(montantDuClient(client) * part * 10) / 10).toLocaleString(formatDeLaLangue(), { maximumFractionDigits: 1 });
  const cle = type.pourboire > 0 ? 'client.bulle.pourboire' : 'client.bulle';
  return { icone: ficheRessource(client.produit).icone, texte: texte(ZONE, cle, { n: client.panier, prix, pourboire }) };
}

// Le client repart vers la porte, puis disparaît.
function faireSortir(client) {
  client.etat = 'part';
  client.visiteur.bulle?.(null);
  const { entree } = visite.piece;
  client.visiteur.allerVers(entree.colonne, entree.ligne, () => {
    client.visiteur.retirer();
    if (visite) visite.clients = visite.clients.filter((autre) => autre !== client);
  });
}

// La première case de la file qu'aucun client n'occupe (hors rush, c'est la case d'attente du magasin).
function caseLibre() {
  const prises = visite.clients.map((client) => client.place);
  return rush().file.find((place) => !prises.includes(place)) || rush().file[0];
}

function faireEntrerUnClient(pendantUnRush = false) {
  const type = tirerClient(jourDeJeu(), Math.random, partDesClientsRiches());
  const produit = produitDemande(type, produitsOuverts(), { prix: prixAuMagasin, garni: (id) => enRayon(id) > 0 });
  const panier = Math.max(1, Math.min(panierDuNiveau(type, niveau()), placeEnRayon(produit)));
  const client = { type, produit, panier, etat: 'arrive', patience: type.patience, rush: pendantUnRush, visiteur: visite.piece.ajouterVisiteur(imageDuClient(type.id)) };
  const attente = caseLibre();
  client.place = attente;
  client.visiteur.allerVers(attente.colonne, attente.ligne, () => {
    client.etat = 'attend';
    // Son produit n'est pas en rayon : il attend un peu, puis repart sans rien dire.
    if (enRayon(produit) <= 0) client.patience = Math.min(client.patience, reglages().patienceSansProduit);
    client.visiteur.bulle?.(bulleDuClient(client));
  });
  visite.clients.push(client);
}

// À chaque tic, pendant la visite : un client à la fois ; celui qui attend trop longtemps s'en va.
export function avancerLesClients(secondes) {
  if (!visite) { annoncerSurLaVille(); return; }
  suivreLeRush();
  visite.clients.filter((client) => client.etat === 'attend').forEach((client) => {
    client.patience -= secondes;
    if (client.patience <= 0) faireSortir(client);
  });
  if (visite.clients.length) return;
  visite.prochainDans -= secondes;
  if (visite.prochainDans > 0) return;
  visite.prochainDans = reglages().intervalleSecondes;
  faireEntrerUnClient();
}

function ouvrirLaVisite(piece) {
  visite = { piece, clients: [], annonce: null, prochainDans: reglages().intervalleSecondes };
  return () => { visite = null; };
}

declarerTypeDePoste('reserve', { images: [RESERVE], image: () => RESERVE, action: actionDeLaReserve, signe: reserveAttendue });
// Une étagère par rayon. etat : pour l'image peinte de l'étal (mission Jorys 8, socle/rendu postesPeints.js) :
// poste-etal-pleine-… ou -vide-…. L'étagère du blé garde son type (« etagere », celui que le tutoriel montre) ; celles
// des autres rayons prennent la même image peinte.
for (const rayon of tousLesRayons()) {
  const ancienne = rayon.type === 'etagere';
  declarerTypeDePoste(rayon.type, {
    images: ancienne ? [ETAGERE, ETAGERE_VIDE] : [imageDeLEtagere(true), imageDeLEtagere(false)],
    image: (contexte) => (ancienne ? (etagereGarnie(contexte) ? ETAGERE : ETAGERE_VIDE) : imageDeLEtagere(etagereGarnie(contexte))),
    action: actionDeLEtagere, signe: etagereAttendue,
    etat: (contexte) => (etagereGarnie(contexte) ? 'pleine' : 'vide'),
  });
}
declarerTypeDePoste('comptoir', { images: [COMPTOIR], image: () => COMPTOIR, action: actionDuComptoir, signe: () => Boolean(clientQuiAttend()) });

declarerVieDInterieur(MAGASIN, {
  images: Object.keys(lireDonnees(ZONE).clients).map(imageDuClient),
  bonus: () => texteDuBonus(MAGASIN),
  ouvrir: ouvrirLaVisite,
  // Partie commune (phase 9) : chez un suiveur, la pièce fait avancer ses clients elle-même (pas d'horloge).
  avancer: avancerLesClients,
});
