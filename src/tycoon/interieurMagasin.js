// La pièce du magasin (moule commun de socle/rendu) : la réserve, des étagères, le comptoir, et des clients.
// On remplit le rayon à la réserve, on prend des articles sur une étagère, on sert le client qui attend au comptoir :
// il paie mieux que la vente seule (son type, son pourboire) et le service donne le bonus de travail.
// Prendre sur une étagère se fait tout seul en arrivant ; remplir le rayon et servir attendent le bouton du poste.
// Les signes suivent la chaîne : la réserve bat quand le rayon est vide et que le stock a du blé, le comptoir quand un
// client attend, une étagère quand il attend et qu'on n'a pas de quoi le servir. Ces gestes comptent pour les objectifs
// (mise_en_vente, recolte_faite de l'or payé, source 'main'). Phase 8 (Romain 2, P13) : le client qui attend a une bulle
// au-dessus de lui (l'article, combien, ce qu'il paie, son pourboire).
// Forme de la pièce : data/tycoon/equilibrage.json, clé interieurs.magasin. Chiffres : clés clientsDuMagasin et clients.

import { dureeDUneJournee, emettre, formatDeLaLangue, jourDeJeu, lireDonnees, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { ajouter, ficheRessource, nomDeRessource } from '../socle/economie/economie.js';
import { declarerTypeDePoste, declarerVieDInterieur } from '../socle/rendu/rendu.js';
import { montantPaye, tirerClient } from './clients.js';
import { ZONE, batiment, ficheDe } from './etat.js';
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

function article() {
  return reglages().ressourceVendue;
}

// L'image peinte du client (registre d'images, id client-<type>) ; l'ancien SVG en repli.
function imageDuClient(idType) {
  return imageDe(`client-${idType}`, `assets/tycoon/client-${idType}.svg`);
}

function enRayon() {
  return Math.floor(batiment(MAGASIN).rayon[article()] || 0);
}

// Le prix d'un article au magasin : ce que la vente seule rapporte, réputation comprise.
function prixDeLArticle() {
  const fiche = ficheDe(MAGASIN);
  return (fiche.productionDeBase.or / fiche.consommationDeBase[article()]) * bonusDeReputation(MAGASIN);
}

function actionDeLaReserve() {
  const possible = Object.keys(miseEnVentePossible(MAGASIN)).length > 0;
  return { texte: texte(ZONE, possible ? 'poste.reserve.remplir' : 'poste.reserve.rien'), possible, agir: () => mettreEnVente(MAGASIN, A_LA_MAIN) };
}

function reserveAttendue() {
  return enRayon() <= 0 && Object.keys(miseEnVentePossible(MAGASIN)).length > 0;
}

// Prend sur l'étagère autant d'articles que les mains peuvent en porter. Partie commune : le rayon est commun (une
// action), les mains sont à ce téléphone.
function prendreSurLEtagere(pile) {
  const voulu = Math.min(pile.place(), enRayon());
  faireEtAttendre('tycoon.prendreSurLEtagere', voulu).then((pris) => { if (pris > 0) pile.ajouter(article(), pris); });
}

function jouerPrendreSurLEtagere(voulu) {
  const pris = Math.max(0, Math.min(voulu, enRayon()));
  batiment(MAGASIN).rayon[article()] -= pris;
  return pris;
}
declarerGeste('tycoon.prendreSurLEtagere', jouerPrendreSurLEtagere);

function actionDeLEtagere({ pile }) {
  if (enRayon() <= 0) return { texte: texte(ZONE, 'poste.etagere.vide'), possible: false };
  if (pile.place() <= 0) return { texte: texte(ZONE, 'poste.mains_pleines'), possible: false };
  return { texte: texte(ZONE, 'poste.etagere.prendre'), possible: true, auto: true, agir: () => prendreSurLEtagere(pile) };
}

function clientQuiAttend() {
  return visite?.clients.find((client) => client.etat === 'attend') || null;
}

// ----- Le rush (V1, mission Romain R8) : à certaines heures, cinq clients d'un coup, pourboire × 1,5 à la main -----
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
  element.textContent = texte(ZONE, cle);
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
    emettre('rush_du_magasin', { phase: 'annonce' });
    return;
  }
  batiment(MAGASIN).dernierRush = moment.cle;
  annoncerLeRush('rush.debut');
  emettre('rush_du_magasin', { phase: 'debut', clients: rush().clients });
  for (let n = 0; n < rush().clients; n += 1) faireEntrerUnClient(true);
}

// Un client attend, on n'a pas de quoi le servir, et le rayon en a.
function etagereAttendue({ pile }) {
  const client = clientQuiAttend();
  return Boolean(client) && enRayon() > 0 && pile.place() > 0 && pile.compter(article()) < client.type.panier;
}

// Servir est une vente faite à la main : l'or payé entre dans le stock, comme une récolte du magasin. Partie commune :
// le client et les mains sont à ce téléphone, l'or au stock commun (une action, avec ce que le client paie).
function servir(client, pile) {
  const montant = montantPaye(client.type, prixDeLArticle(), client.type.panier, pourboireFois(client)) * reglages().primeDeService;
  faireEtAttendre('tycoon.servir', montant).then((paye) => {
    if (paye === null) return;
    pile.retirer(article(), client.type.panier);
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
  const libelle = texte(ZONE, 'poste.comptoir.servir', { n: client.type.panier, ressource: nomDeRessource(article()).toLowerCase() });
  return { texte: libelle, possible: pile.compter(article()) >= client.type.panier, agir: () => servir(client, pile) };
}

// La bulle du client qui attend (P13) : l'article, combien, ce qu'il paie et son pourboire, servi à la main.
function bulleDuClient(client) {
  const { type } = client;
  const base = prixDeLArticle() * type.panier * type.paie * reglages().primeDeService;
  const prix = Math.round(montantPaye(type, prixDeLArticle(), type.panier, pourboireFois(client)) * reglages().primeDeService);
  const pourboire = (Math.round(base * type.pourboire * pourboireFois(client) * 10) / 10).toLocaleString(formatDeLaLangue(), { maximumFractionDigits: 1 });
  const cle = type.pourboire > 0 ? 'client.bulle.pourboire' : 'client.bulle';
  return { icone: ficheRessource(article()).icone, texte: texte(ZONE, cle, { n: type.panier, prix, pourboire }) };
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
  const type = tirerClient(jourDeJeu());
  const client = { type, etat: 'arrive', patience: type.patience, rush: pendantUnRush, visiteur: visite.piece.ajouterVisiteur(imageDuClient(type.id)) };
  const attente = caseLibre();
  client.place = attente;
  client.visiteur.allerVers(attente.colonne, attente.ligne, () => {
    client.etat = 'attend';
    client.visiteur.bulle?.(bulleDuClient(client));
  });
  visite.clients.push(client);
}

// À chaque tic, pendant la visite : un client à la fois ; celui qui attend trop longtemps s'en va.
export function avancerLesClients(secondes) {
  if (!visite) return;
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
// etat : pour l'image peinte de l'étal (mission Jorys 8, socle/rendu postesPeints.js) : poste-etal-pleine-… ou -vide-….
declarerTypeDePoste('etagere', {
  images: [ETAGERE, ETAGERE_VIDE], image: () => (enRayon() > 0 ? ETAGERE : ETAGERE_VIDE), action: actionDeLEtagere, signe: etagereAttendue,
  etat: () => (enRayon() > 0 ? 'pleine' : 'vide'),
});
declarerTypeDePoste('comptoir', { images: [COMPTOIR], image: () => COMPTOIR, action: actionDuComptoir, signe: () => Boolean(clientQuiAttend()) });

declarerVieDInterieur(MAGASIN, {
  images: Object.keys(lireDonnees(ZONE).clients).map(imageDuClient),
  bonus: () => texteDuBonus(MAGASIN),
  ouvrir: ouvrirLaVisite,
  // Partie commune (phase 9) : chez un suiveur, la pièce fait avancer ses clients elle-même (pas d'horloge).
  avancer: avancerLesClients,
});
