// La forge du forgeron (V1.2, Romain R3) : on y forge l'arme, le plastron et le casque en trois qualités (fer, acier, royal),
// puis on améliore une pièce de + 1 à + 5 au lieu d'en empiler. Une seule pièce à la fois (état : forge.file) ; elle arrive
// dans le stock, d'où la fiche du héros l'équipe (src/guerre, clé equipements : <emplacement>_<qualite>, puis _1 à _5).
// Chiffres : data/tycoon/equilibrage.json, clé forge. Finir en gemmes : l'offre « chantiers » de l'écran des gemmes.
// Événement émis : piece_forgee.

import { emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { coutPourFinir, declarerOffres, nomDeRessource, payer, peutPayer, quantite, ajouter, retirer } from '../socle/economie/economie.js';
import { declarerGeste, faire } from '../socle/economie/gestes.js';
import { ZONE, batiment, fiches, partie } from './etat.js';

const SECONDES_PAR_MINUTE = 60;

function reglages() {
  return lireDonnees(ZONE).forge;
}

function forgeron() {
  return fiches().find((fiche) => fiche.forge)?.id ?? null;
}

function file() {
  return partie().forge.file;
}

// ----- Les pièces -----

export function emplacementsDeForge() {
  return reglages().emplacements;
}

export function qualitesDeForge() {
  return reglages().qualites;
}

export function niveauMaxDAmelioration() {
  return reglages().amelioration.niveauMax;
}

// L'id d'une pièce : <emplacement>_<qualite> pour une pièce neuve (+ 0), puis _<niveau> de 1 à 5.
export function idDePiece(emplacement, qualite, niveau = 0) {
  return niveau ? `${emplacement}_${qualite}_${niveau}` : `${emplacement}_${qualite}`;
}

// Ce que dit un id de pièce : { emplacement, qualite, niveau }, ou null si ce n'est pas une pièce de la forge.
export function decrirePiece(idPiece) {
  for (const emplacement of emplacementsDeForge()) {
    for (const { id: qualite } of qualitesDeForge()) {
      for (let niveau = 0; niveau <= niveauMaxDAmelioration(); niveau++) {
        if (idDePiece(emplacement, qualite, niveau) === idPiece) return { emplacement, qualite, niveau };
      }
    }
  }
  return null;
}

// Les pièces qu'on a en stock : [{ id, emplacement, qualite, niveau, nombre }].
export function piecesEnStock() {
  const pieces = [];
  for (const emplacement of emplacementsDeForge()) {
    for (const { id: qualite } of qualitesDeForge()) {
      for (let niveau = 0; niveau <= niveauMaxDAmelioration(); niveau++) {
        const id = idDePiece(emplacement, qualite, niveau);
        if (quantite(id) >= 1) pieces.push({ id, emplacement, qualite, niveau, nombre: Math.floor(quantite(id)) });
      }
    }
  }
  return pieces;
}

// ----- Forger -----

// Le coût d'une pièce neuve : le coût de la qualité × le facteur de l'emplacement, arrondi au-dessus.
export function coutDeForge(emplacement, qualite) {
  const fiche = qualitesDeForge().find((q) => q.id === qualite);
  const facteur = reglages().facteurDEmplacement[emplacement];
  return Object.fromEntries(Object.entries(fiche.cout).map(([id, n]) => [id, Math.ceil(n * facteur)]));
}

export function dureeDeForge(qualite) {
  return qualitesDeForge().find((q) => q.id === qualite).secondes;
}

// Pourquoi on ne peut pas forger : 'inconnu', 'niveau', 'file', 'cout' ou null.
export function raisonDeNePasForger(emplacement, qualite) {
  const fiche = qualitesDeForge().find((q) => q.id === qualite);
  if (!fiche || !emplacementsDeForge().includes(emplacement)) return 'inconnu';
  if (batiment(forgeron()).niveau < fiche.niveauMin) return 'niveau';
  if (file()) return 'file';
  return peutPayer(coutDeForge(emplacement, qualite)) ? null : 'cout';
}

function jouerForger(emplacement, qualite) {
  if (raisonDeNePasForger(emplacement, qualite)) return false;
  payer(coutDeForge(emplacement, qualite));
  partie().forge.file = { piece: idDePiece(emplacement, qualite), qualite, reste: dureeDeForge(qualite) };
  return true;
}

// ----- Améliorer -----

// Le coût pour passer d'une pièce de + n à + (n + 1).
export function coutDAmelioration(idPiece) {
  const piece = decrirePiece(idPiece);
  const { coutDeBase, croissance, facteurDeQualite } = reglages().amelioration;
  const facteur = facteurDeQualite[piece.qualite] * croissance ** piece.niveau;
  return Object.fromEntries(Object.entries(coutDeBase).map(([id, n]) => [id, Math.ceil(n * facteur)]));
}

export function dureeDAmelioration(idPiece) {
  const { secondesDeBase, secondesParNiveau } = reglages().amelioration;
  return secondesDeBase + secondesParNiveau * decrirePiece(idPiece).niveau;
}

// Pourquoi on ne peut pas améliorer cette pièce : 'inconnu', 'max', 'file', 'stock', 'cout' ou null.
export function raisonDeNePasAmeliorer(idPiece) {
  const piece = decrirePiece(idPiece);
  if (!piece) return 'inconnu';
  if (piece.niveau >= niveauMaxDAmelioration()) return 'max';
  if (file()) return 'file';
  if (quantite(idPiece) < 1) return 'stock';
  return peutPayer(coutDAmelioration(idPiece)) ? null : 'cout';
}

function jouerAmeliorer(idPiece) {
  if (raisonDeNePasAmeliorer(idPiece)) return false;
  const { emplacement, qualite, niveau } = decrirePiece(idPiece);
  payer(coutDAmelioration(idPiece));
  retirer(idPiece, 1);
  partie().forge.file = { piece: idDePiece(emplacement, qualite, niveau + 1), qualite, reste: dureeDAmelioration(idPiece) };
  return true;
}

// ----- La file -----

// La pièce en cours : { piece, qualite, reste } (secondes de jeu), ou null.
export function pieceEnForge() {
  return file();
}

// Un tic de l'horloge : la pièce avance ; finie, elle entre dans le stock et la forge se libère.
export function avancerLaForge(secondes) {
  const en = file();
  if (!en) return;
  en.reste -= secondes;
  if (en.reste > 0) return;
  ajouter(en.piece, 1);
  partie().forge.file = null;
  emettre('piece_forgee', { piece: en.piece, qualite: en.qualite });
}

// Le bouton Forge de la fiche du forgeron : il ouvre l'écran (forgeVue.js, qui donne auTap).
export function actionDeForge(idBatiment, ouvrir) {
  return { id: 'forge', icone: lireDonnees(ZONE).actions.icones.forge, texte: texte(ZONE, 'action.forge'), possible: true, raison: null, auTap: ouvrir };
}

// ----- Gemmes : finir la pièce en cours -----

function offresDeForge() {
  const en = file();
  if (!en) return [];
  return [{
    id: en.piece,
    titre: texte(ZONE, 'gemmes.forge.titre', { piece: nomDeRessource(en.piece) }),
    detail: texte(ZONE, 'gemmes.forge.detail', { m: Math.ceil(en.reste / SECONDES_PAR_MINUTE) }),
    cout: coutPourFinir(en.reste),
    reste: en.reste,
    acheter: () => { en.reste = 0; },
  }];
}

export function coutPourFinirLaForge() {
  return file() ? coutPourFinir(file().reste) : null;
}

export function brancherLaForge() {
  declarerOffres('forge', offresDeForge, { onglet: 'accelerer' });
}

// ----- Partie commune : chaque geste passe par agir (socle/economie/gestes.js) -----

export function forger(...args) {
  return faire('tycoon.forger', ...args);
}
declarerGeste('tycoon.forger', jouerForger, { unique: true, raison: () => texte(ZONE, 'refus.forge') });

export function ameliorerUnePiece(...args) {
  return faire('tycoon.ameliorerUnePiece', ...args);
}
declarerGeste('tycoon.ameliorerUnePiece', jouerAmeliorer, { unique: true, raison: () => texte(ZONE, 'refus.forge') });
