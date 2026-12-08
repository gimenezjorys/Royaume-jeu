// Le marché (document §3.1) : des prix qui changent chaque heure réelle et suivent une tendance de quelques heures
// (V3-R1, C-D9), une commande spéciale par heure, et une caravane qui emporte un lot et revient plus tard avec plus d'or
// qu'une vente directe.
// Chiffres : data/tycoon/equilibrage.json, clé marche. État : etat.tycoon.marche = { speciale, caravane }.
// Offres des voisins (V1.4) : état etat.tycoon.marche.voisins = { jour, pris } ; la caravane peut porter un lot à rapporter (recoit).
// Événements émis : vente_au_marche, commande_speciale_remplie, caravane_partie, caravane_revenue.

import { emettre, jourDeJeu, lireDonnees, maintenant, texte } from '../socle/noyau/noyau.js';
import { ajouter, ficheRessource, payer, peutPayer, quantite, retirer, ressourcesVues } from '../socle/economie/economie.js';
import { produitsCommandables, quantiteDeLaSpeciale } from './commandes.js';
import { ajouterDeLaReputation } from './rangs.js';
import { ZONE, batiment, partie } from './etat.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';
import { listeDesContrees, nomDuSeigneur, relationAvec, voisinsDuMonde } from '../guerre/guerre.js';

const MARCHE = 'marche';
const GRAINE_DU_JOUR = 7919;
const POUR_CENT = 100;
const MS_PAR_SECONDE = 1000;

function reglages() {
  return lireDonnees(ZONE).marche;
}

function etat() {
  return partie().marche;
}

export function niveauDuMarche() {
  return batiment(MARCHE).niveau;
}

// Un nombre entre 0 et 1, toujours le même pour une graine donnée : les prix d'un jour ne bougent pas d'un tap à l'autre.
function aleatoireFixe(graine) {
  let x = (graine * 2654435761) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13; x = Math.imul(x, 3266489917) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// Ce que le marché achète : toutes les ressources déjà vues, sauf l'or.
export function ressourcesDuMarche() {
  return ressourcesVues().filter((fiche) => fiche.id !== 'or' && fiche.vendable !== false);
}

// La période des prix : une heure réelle (prix.secondesParPeriode), lue sur l'heure du noyau (maintenant), pas sur le
// jour de jeu qui ne dure que 5 minutes (C-D9).
export function periodeDuMarche() {
  return Math.floor(maintenant() / (reglages().prix.secondesParPeriode * MS_PAR_SECONDE));
}

// Les secondes réelles avant les prix suivants (et la commande spéciale suivante).
export function secondesAvantLesPrixSuivants() {
  const duree = reglages().prix.secondesParPeriode * MS_PAR_SECONDE;
  return Math.ceil((duree - (maintenant() % duree)) / MS_PAR_SECONDE);
}

// Un repère tiré pour une ressource, toutes les periodesParTendance périodes (entre facteurMin et facteurMax).
function repere(rang, numero) {
  const { facteurMin, facteurMax } = reglages().prix;
  return facteurMin + (facteurMax - facteurMin) * aleatoireFixe(numero * GRAINE_DU_JOUR + rang);
}

// Le facteur d'une période : le prix glisse d'un repère au suivant, il a donc une tendance qui dure quelques heures.
function facteurDuJour(idRessource, periode = periodeDuMarche()) {
  const rang = Object.keys(lireDonnees('socle/economie').ressources).indexOf(idRessource);
  const longueur = reglages().prix.periodesParTendance;
  const numero = Math.floor(periode / longueur);
  const avance = (periode - numero * longueur) / longueur;
  return repere(rang, numero) * (1 - avance) + repere(rang, numero + 1) * avance;
}

function bonusDuNiveau() {
  return 1 + reglages().prix.bonusDePrixParNiveau * Math.max(0, niveauDuMarche() - 1);
}

// Le prix d'une unité pendant cette période (ou une autre), en or.
export function prixDuJour(idRessource, periode = periodeDuMarche()) {
  return ficheRessource(idRessource).valeur * facteurDuJour(idRessource, periode) * bonusDuNiveau();
}

// Le prix de la période d'avant, que l'écran montre à côté.
export function prixDAvant(idRessource) {
  return prixDuJour(idRessource, periodeDuMarche() - 1);
}

// La tendance : vrai si le prix monte vers la période suivante (il continue tant que dure la tendance).
export function prixEnHausse(idRessource) {
  const periode = periodeDuMarche();
  return facteurDuJour(idRessource, periode + 1) >= facteurDuJour(idRessource, periode);
}

export function bonusDePrixEnPourCent(niveau = niveauDuMarche()) {
  return Math.round(reglages().prix.bonusDePrixParNiveau * Math.max(0, niveau - 1) * POUR_CENT);
}

// Vend un lot (au plus ce que le stock contient) au prix du jour. Renvoie l'or gagné.
function jouerVendre(idRessource, nombre = reglages().prix.lot) {
  const vendu = Math.min(nombre, Math.floor(quantite(idRessource)));
  if (niveauDuMarche() <= 0 || vendu <= 0 || !retirer(idRessource, vendu)) return 0;
  const or = Math.round(vendu * prixDuJour(idRessource));
  ajouter('or', or);
  emettre('vente_au_marche', { id: idRessource, nombre: vendu, or });
  return or;
}

// La commande spéciale de la période : un gros lot d'un produit déjà connu, tirée une fois par heure réelle (C-D9).
// Une ancienne commande (rangée au jour de jeu) a jour mais pas periode : elle est remplacée.
function fabriquerLaSpeciale(periode) {
  const produits = produitsCommandables();
  if (!produits.length) return null;
  const id = produits[Math.floor(aleatoireFixe(periode) * produits.length)];
  const { quantite: fois, primeDePrix, reputation } = reglages().commandeSpeciale;
  const nombre = quantiteDeLaSpeciale(id, fois);
  return { periode, demande: { [id]: nombre }, or: Math.round(nombre * ficheRessource(id).valeur * primeDePrix), reputation, livree: false };
}

export function commandeSpeciale() {
  const periode = periodeDuMarche();
  if (etat().speciale?.periode !== periode) etat().speciale = fabriquerLaSpeciale(periode);
  return etat().speciale;
}

export function peutLivrerLaSpeciale() {
  const speciale = commandeSpeciale();
  return niveauDuMarche() > 0 && Boolean(speciale) && !speciale.livree && peutPayer(speciale.demande);
}

function jouerLivrerLaSpeciale() {
  if (!peutLivrerLaSpeciale()) return false;
  const speciale = commandeSpeciale();
  payer(speciale.demande);
  ajouter('or', speciale.or);
  ajouterDeLaReputation(speciale.reputation);
  speciale.livree = true;
  emettre('commande_speciale_remplie', { or: speciale.or, reputation: speciale.reputation });
  return true;
}

export function capaciteDeLaCaravane(niveau = niveauDuMarche()) {
  return reglages().caravane.capaciteParNiveau * niveau;
}

export function caravane() {
  return etat().caravane;
}

// Ce qu'une caravane emporterait de cette ressource : au plus sa capacité.
export function lotDeCaravane(idRessource) {
  return Math.min(capaciteDeLaCaravane(), Math.floor(quantite(idRessource)));
}

// Envoie la caravane avec un lot d'une ressource ; l'or de son retour est fixé au départ, au prix du jour.
function jouerEnvoyerLaCaravane(idRessource) {
  const nombre = lotDeCaravane(idRessource);
  if (niveauDuMarche() <= 0 || caravane() || nombre <= 0 || !retirer(idRessource, nombre)) return false;
  const { dureeSecondes, primeDePrix } = reglages().caravane;
  etat().caravane = { id: idRessource, nombre, reste: dureeSecondes, or: Math.round(nombre * prixDuJour(idRessource) * primeDePrix) };
  emettre('caravane_partie', { id: idRessource, nombre, duree: dureeSecondes });
  return true;
}

// À chaque tic : la caravane avance ; à son arrivée, son or attend d'être récupéré.
export function avancerLaCaravane(secondes) {
  const enRoute = caravane();
  if (!enRoute || enRoute.reste <= 0) return;
  enRoute.reste = Math.max(0, enRoute.reste - secondes);
  if (enRoute.reste === 0) emettre('caravane_revenue', { or: enRoute.or });
}

export function caravaneRevenue() {
  return Boolean(caravane()) && caravane().reste <= 0;
}

function jouerRecupererLaCaravane() {
  if (!caravaneRevenue()) return 0;
  const { or, recoit } = caravane();
  if (or > 0) ajouter('or', or);
  if (recoit) ajouter(recoit.id, recoit.nombre);
  etat().caravane = null;
  return or + (recoit?.nombre || 0);
}

// ----- Les offres des voisins (V1.4, R7) -----

function reglagesVoisins() {
  return reglages().voisins;
}

function graineDe(texteDeLId) {
  return [...texteDeLId].reduce((somme, lettre) => somme * 31 + lettre.charCodeAt(0), 7) % 100003;
}

// Qui marchande : chaque seigneur en trêve et chaque allié (rien en guerre). [{ id, nom, relation }]
function partenaires() {
  const seigneurs = listeDesContrees().map(({ id }) => ({ id, nom: nomDuSeigneur(id).replace(/^./, (l) => l.toUpperCase()), relation: relationAvec(id) }));
  const voisins = voisinsDuMonde().map(({ pseudo }) => ({ id: pseudo, nom: pseudo, relation: relationAvec(pseudo) }));
  return [...seigneurs, ...voisins].filter(({ relation }) => relation !== 'guerre');
}

function ressourcesDeTypes(types) {
  return ressourcesDuMarche().filter((fiche) => types.includes(fiche.type));
}

function ressourcesAVendre() {
  const groupe = reglagesVoisins().typesVendus.find((types) => ressourcesDeTypes(types).length);
  return groupe ? ressourcesDeTypes(groupe) : [];
}

function uneOffre(partenaire, sorte, jour) {
  const choix = sorte === 'vend' ? ressourcesAVendre() : ressourcesDeTypes(reglagesVoisins().typesAchetes);
  if (!choix.length) return null;
  const graine = jour * GRAINE_DU_JOUR + graineDe(partenaire.id) * 3 + (sorte === 'vend' ? 1 : 2);
  const { id, valeur } = choix[Math.floor(aleatoireFixe(graine) * choix.length)];
  const nombre = Math.max(1, Math.min(capaciteDeLaCaravane(Math.max(1, niveauDuMarche())), Math.round(reglagesVoisins().valeurDuLot / valeur)));
  const or = Math.round(nombre * valeur * reglagesVoisins().prix[sorte][partenaire.relation]);
  return { cle: `${partenaire.id}:${sorte}`, voisin: partenaire.nom, relation: partenaire.relation, sorte, ressource: id, nombre, or };
}

function offresPrises(jour) {
  if (etat().voisins?.jour !== jour) etat().voisins = { jour, pris: [] };
  return etat().voisins.pris;
}

// Les deux offres du jour de chaque voisin en paix : il vend une ressource moins cher, ou en achète une plus cher que le marché.
// Rend [] en guerre. Chaque offre : { cle, voisin, relation, sorte, ressource, nombre, or, prise }.
export function offresDesVoisins() {
  const jour = jourDeJeu();
  const pris = offresPrises(jour);
  return partenaires().flatMap((p) => ['vend', 'achete'].map((sorte) => uneOffre(p, sorte, jour))).filter(Boolean).map((offre) => ({ ...offre, prise: pris.includes(offre.cle) }));
}

export function peutAccepterUneOffre(offre) {
  if (!offre || offre.prise || niveauDuMarche() <= 0 || caravane()) return false;
  return offre.sorte === 'vend' ? peutPayer({ or: offre.or }) : quantite(offre.ressource) >= offre.nombre;
}

// Accepter : la caravane existante part. Offre « vend » : l'or part, le lot revient. Offre « achète » : le lot part, l'or revient.
function jouerAccepterUneOffre(cle) {
  const offre = offresDesVoisins().find((o) => o.cle === cle);
  if (!peutAccepterUneOffre(offre)) return false;
  const { dureeSecondes } = reglages().caravane;
  if (offre.sorte === 'vend') {
    payer({ or: offre.or });
    etat().caravane = { id: offre.ressource, nombre: 0, reste: dureeSecondes, or: 0, voisin: offre.voisin, recoit: { id: offre.ressource, nombre: offre.nombre } };
  } else {
    retirer(offre.ressource, offre.nombre);
    etat().caravane = { id: offre.ressource, nombre: offre.nombre, reste: dureeSecondes, or: offre.or, voisin: offre.voisin };
  }
  etat().voisins.pris.push(cle);
  emettre('caravane_partie', { id: offre.ressource, nombre: offre.nombre, duree: dureeSecondes });
  return true;
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function vendre(...args) {
  return faire('tycoon.vendre', ...args);
}
// Une vente de 0 (plus rien à vendre, marché fermé) est refusée chez le suiveur ; en solo, vendre rend toujours l'or gagné.
declarerGeste('tycoon.vendre', jouerVendre, { refus: (or) => !(or > 0), raison: () => texte(ZONE, 'refus.vente') });

export function livrerLaSpeciale(...args) {
  return faire('tycoon.livrerLaSpeciale', ...args);
}
declarerGeste('tycoon.livrerLaSpeciale', jouerLivrerLaSpeciale, { unique: true, raison: () => texte(ZONE, 'refus.speciale') });

export function envoyerLaCaravane(...args) {
  return faire('tycoon.envoyerLaCaravane', ...args);
}
declarerGeste('tycoon.envoyerLaCaravane', jouerEnvoyerLaCaravane, { unique: true, raison: () => texte(ZONE, 'refus.caravane') });

export function accepterUneOffre(...args) {
  return faire('tycoon.accepterUneOffre', ...args);
}
declarerGeste('tycoon.accepterUneOffre', jouerAccepterUneOffre, { unique: true, raison: () => texte(ZONE, 'refus.offre') });

export function recupererLaCaravane(...args) {
  return faire('tycoon.recupererLaCaravane', ...args);
}
declarerGeste('tycoon.recupererLaCaravane', jouerRecupererLaCaravane, { unique: true, refus: (or) => !(or > 0), raison: () => texte(ZONE, 'refus.caravane.retour') });
