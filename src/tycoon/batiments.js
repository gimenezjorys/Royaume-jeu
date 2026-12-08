// Les bâtiments du tycoon : améliorer, et ce que chaque niveau apporte. Les formules viennent de socle/economie.
// Événements émis : chantier_lance, batiment_ameliore.

import { emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { avancerChantier, chantierAAccelerer, coutDuNiveau, ficheRessource, dureeDuNiveau, fixerPlafond, lancerChantier, multiplicateurDePalier, nomDeRessource, partEnRegime, productionParMinute, raisonDuRefus } from '../socle/economie/economie.js';
import { ZONE, batiment, ficheActive, ficheDe, fiches } from './etat.js';
import { facteurDeBonheur, travailDesVillageois } from '../ville/ville.js';
import { ouvrirLAlbum } from '../socle/economie/albumVue.js';
import { ouvrirLeMarche } from './marcheVue.js';
import { ouvrirLEtal } from './etalVue.js';
import { ouvrirTableauDesCommandes } from './tableau.js';
import { actionDeRecette } from './recettes.js';
import { actionDeForge, avancerLaForge } from './forge.js';
import { ouvrirLaForge } from './forgeVue.js';
import { actionDEngrais } from './engrais.js';
import { actionDeBoost, coutPourFinirLeChantier } from './gemmesDuTycoon.js';
import { finirOuAccelerer, ouvrirLAcceleration } from '../socle/economie/accelerationVue.js';
import { facteurAvecToi } from './travail.js';
import { bonusDePrixEnPourCent, capaciteDeLaCaravane } from './marche.js';
import { coffreDuNiveau } from './banque.js';
import { avecLaRenovation, estDebloque, etapeDeRenovation, niveauQuiDebloque, raisonDeLaRenovation, renoverUneEtape, texteDuVerrou } from '../ville/ville.js';
import { aUnePiece, nettoyerALaMain } from '../socle/rendu/rendu.js';
import { mettreAJourLesBulles, ressourceARecolter } from './carte.js';
import { recoltePossible, recolter } from './production.js';
import { raisonDeLaZone } from '../guerre/guerre.js';
import { declarerGeste, faire, faireEtAttendre } from '../socle/economie/gestes.js';

// Multiplie chaque quantité d'un lot { idRessource: nombre }.
export function fois(lot = {}, facteur) {
  return Object.fromEntries(Object.entries(lot).map(([id, nombre]) => [id, nombre * facteur]));
}

// Ce que le bâtiment produit par minute à ce niveau, avec les villageois qui y travaillent : le bonus de
// data/socle/economie pour un villageois moyen, plus ou moins selon son aptitude (travailDesVillageois de la ville),
// et le bonheur des habitants (facteurDeBonheur, de −20 % à +20 %, B2).
export function productionDuNiveau(idBatiment, niveau) {
  return fois(productionParMinute(ficheActive(idBatiment), niveau, travailDesVillageois(idBatiment), facteurDeBonheur()), facteurDesPostes(idBatiment));
}

// Chaque poste acheté sur sa dalle (un champ de la ferme) ajoute sa part de production (fiche : bonusParPosteAchete, V3-R1).
function facteurDesPostes(idBatiment) {
  const bonus = ficheDe(idBatiment).bonusParPosteAchete || 0;
  return 1 + bonus * Object.keys(batiment(idBatiment).achetes || {}).length;
}

// Ce qu'il prend dans son rayon par minute à ce niveau. Les villageois le font travailler plus vite :
// il consomme d'autant plus, pour que le prix de ce qu'il transforme ne change pas.
export function consommationDuNiveau(idBatiment, niveau) {
  const fiche = ficheActive(idBatiment);
  if (!fiche.consommationDeBase) return {};
  const consomme = productionParMinute({ ...fiche, productionDeBase: fiche.consommationDeBase }, niveau, travailDesVillageois(idBatiment), facteurDeBonheur());
  return fois(consomme, facteurDesPostes(idBatiment));
}

// La réserve et le rayon suivent le niveau et, pour une fiche à paliers, le même × 2 que la production (V3-R6) : un
// bâtiment se remplit au même rythme qu'avant son palier, au lieu de deux fois plus vite pour rien.
function tailleDuNiveau(idBatiment) {
  const { niveau } = batiment(idBatiment);
  return niveau * (ficheDe(idBatiment).paliers ? multiplicateurDePalier(niveau) : 1);
}

export function reserveMax(idBatiment) {
  return fois(ficheActive(idBatiment).reserveDeBase, tailleDuNiveau(idBatiment));
}

export function rayonMax(idBatiment) {
  return fois(ficheActive(idBatiment).rayonDeBase, tailleDuNiveau(idBatiment));
}

// Plafond du stock donné par l'entrepôt à ce niveau ; null pour un bâtiment qui ne stocke pas ou en ruine.
export function stockageDuNiveau(idBatiment, niveau) {
  const { stockage } = ficheDe(idBatiment);
  if (!stockage || niveau <= 0) return null;
  return Math.round(stockage.base * Math.pow(stockage.croissance, niveau - 1));
}

// Pourquoi on ne peut pas améliorer : 'verrouille', 'niveau_max', 'chantier', 'cout', ou null si c'est possible.
// Une ruine se juge sur son étape de rénovation en cours (ville).
export function raisonDuBlocage(idBatiment) {
  if (!estDebloque(idBatiment)) return 'verrouille';
  if (batiment(idBatiment).niveau <= 0 && raisonDeLaZone(idBatiment)) return raisonDeLaZone(idBatiment);
  if (etapeDeRenovation(idBatiment)) return raisonDeLaRenovation(idBatiment);
  return raisonDuRefus(ficheDe(idBatiment), batiment(idBatiment));
}

// Lance l'amélioration vers le niveau suivant, ou l'étape en cours de la rénovation d'une ruine (ville).
// Renvoie faux si c'est impossible.
function jouerAmeliorer(idBatiment) {
  if (raisonDuBlocage(idBatiment)) return false;
  if (etapeDeRenovation(idBatiment)) return renoverUneEtape(idBatiment, batiment(idBatiment));
  lancerChantier(ficheDe(idBatiment), batiment(idBatiment));
  const { niveau, duree } = batiment(idBatiment).chantier;
  emettre('chantier_lance', { id: idBatiment, niveau, duree });
  if (duree <= 0) avancerLesChantiers(0); // une amélioration de 0 seconde finit tout de suite (phase 8)
  return true;
}

// L'entrepôt fixe le plafond du stock ; tant qu'il est en ruine, le plafond de départ reste.
export function appliquerLeStockage() {
  for (const fiche of fiches()) {
    const plafond = stockageDuNiveau(fiche.id, batiment(fiche.id).niveau);
    if (plafond !== null) fixerPlafond(plafond);
  }
}

// À chaque tic : les chantiers avancent ; un chantier fini monte le niveau et prévient les autres zones.
// Une étape de rénovation finie laisse la ruine au niveau 0 : rien n'est encore amélioré.
export function avancerLesChantiers(secondes) {
  for (const fiche of fiches()) {
    if (!avancerChantier(batiment(fiche.id), secondes) || batiment(fiche.id).niveau <= 0) continue;
    appliquerLeStockage();
    emettre('batiment_ameliore', { id: fiche.id, niveau: batiment(fiche.id).niveau });
  }
}

// Au retour du joueur (phase 7, mission Paulin 3) : les chantiers avancent du temps de l'absence ; renvoie ceux qui
// ont fini, [{ id, niveau }] (niveau 0 : une étape de rénovation finie, la ruine attend la suivante).
// La pièce en forge avance aussi pendant l'absence (piece_forgee la signale si elle finit).
export function rattraperLesChantiers(secondes) {
  const enCours = fiches().filter((fiche) => batiment(fiche.id).chantier).map((fiche) => fiche.id);
  avancerLesChantiers(secondes);
  avancerLaForge(secondes);
  return enCours.filter((id) => !batiment(id).chantier).map((id) => ({ id, niveau: batiment(id).niveau }));
}

// « 5 farine, 3 bois » : un lot en clair, sans « par minute ».
function listeDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => `${Math.round(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

function texteDuLot(cle, lot) {
  return Object.entries(lot).map(([id, n]) => texte(ZONE, cle, { n: Math.round(n), ressource: nomDeRessource(id).toLowerCase() })).join(', ');
}

// L'effet d'un niveau, en clair : « 12 blé par minute », « Vend 20 blé par minute », « 5 farine par minute, avec 10 blé »,
// « Stock : 150 au plus », « Coffre : 80 de chaque ressource et 400 or à l'abri du pillage ». Un bâtiment qui consomme et rapporte de l'or vend ; un autre transforme.
export function effetDuNiveau(idBatiment, niveau, facteur = 1) {
  if (niveau <= 0) return texte(ZONE, 'effet.ruine');
  const fiche = ficheActive(idBatiment);
  if (fiche.stockage) return texte(ZONE, 'effet.stockage', { n: stockageDuNiveau(idBatiment, niveau) });
  if (fiche.coffre) return texte(ZONE, 'effet.coffre', { n: coffreDuNiveau(fiche, niveau, null), or: coffreDuNiveau(fiche, niveau, 'or') });
  if (fiche.marche) return texte(ZONE, 'effet.marche', { n: capaciteDeLaCaravane(niveau), p: bonusDePrixEnPourCent(niveau) });
  if (!fiche.consommationDeBase) return texteDuLot('effet.production', fois(productionDuNiveau(idBatiment, niveau), facteur));
  // Ce qu'il reçoit vraiment, pas ce qu'il pourrait prendre : la part que les autres lui laissent des matières (C-D4).
  const consommePossible = fois(consommationDuNiveau(idBatiment, niveau), facteur);
  const { part, manque } = partEnRegime(idBatiment, consommePossible);
  const produit = fois(productionDuNiveau(idBatiment, niveau), facteur * part);
  const consomme = fois(consommePossible, part);
  const effet = 'or' in produit ? texteDuLot('effet.vente', consomme) : texte(ZONE, 'effet.transformation', { sortie: listeDuLot(produit), entree: listeDuLot(consomme) });
  return manque ? `${effet} ${texte(ZONE, 'effet.manque', { ressource: nomDeRessource(manque).toLowerCase() })}` : effet;
}

// Un bâtiment où le joueur travaille de ses mains (une pièce à lui) a deux effets : avec lui, et sans lui.
function seTravailleALaMain(fiche) {
  return Boolean(fiche.interieur || lireDonnees(ZONE).interieurs?.[fiche.id]) && !fiche.stockage && !fiche.coffre && !fiche.marche;
}

function effetAvecEtSansToi(idBatiment, niveau) {
  const sans = effetDuNiveau(idBatiment, niveau);
  if (niveau <= 0 || !seTravailleALaMain(ficheActive(idBatiment))) return sans;
  const avec = effetDuNiveau(idBatiment, niveau, facteurAvecToi());
  return `${texte(ZONE, 'effet.avecToi', { effet: avec })} · ${texte(ZONE, 'effet.sansToi', { effet: sans })}`;
}

function texteDuBlocage(idBatiment, raison) {
  if (!raison) return null;
  if (raison !== 'verrouille') return texte(ZONE, `blocage.${raison}`);
  return texteDuVerrou(idBatiment);
}

// Tout ce que montrent les actions d'un bâtiment et ses fenêtres (socle/interface) : niveau, effet actuel et suivant, ce que
// le niveau suivant débloque, coût, durée, chantier (et son prix en gemmes : finir), raison du blocage, actions propres ;
// pour une ruine, le coût et la durée de l'étape de rénovation en cours, et renovation { rang, total, etape } (ville).
export function infosDuBatiment(idBatiment) {
  const fiche = ficheDe(idBatiment);
  const { niveau, chantier } = batiment(idBatiment);
  const auMax = niveau >= fiche.niveauMax;
  const raison = raisonDuBlocage(idBatiment);
  return avecLaRenovation({
    id: idBatiment,
    niveau,
    niveauMax: fiche.niveauMax,
    effet: effetAvecEtSansToi(idBatiment, niveau),
    effetSuivant: auMax ? null : effetAvecEtSansToi(idBatiment, niveau + 1),
    debloque: auMax ? null : debloqueDuNiveau(idBatiment, niveau + 1),
    cout: auMax ? null : coutDuNiveau(fiche, niveau + 1),
    duree: auMax ? null : dureeDuNiveau(fiche, niveau + 1),
    chantier: chantier ? { ...chantier } : null,
    finir: finirEnGemmes(idBatiment),
    blocage: raison,
    texteDuBlocage: texteDuBlocage(idBatiment, raison),
    actions: actionsDuBatiment(idBatiment, niveau),
  });
}

// Ce qu'un niveau débloque, en clair : les fabrications qui deviennent possibles (forgeron, alchimiste) ; null sinon.
function debloqueDuNiveau(idBatiment, niveau) {
  const nouvelles = (ficheDe(idBatiment).recettes || []).filter((recette) => recette.niveauMin === niveau);
  if (!nouvelles.length) return null;
  const noms = nouvelles.flatMap((recette) => Object.keys(recette.productionDeBase).map((id) => nomDeRessource(id).toLowerCase()));
  return texte(ZONE, 'debloque.recettes', { liste: noms.join(', ') });
}

// Pendant un chantier, le finir tout de suite en gemmes (fenêtre Améliorer) : son prix ; un toucher paie et finit s'il y
// a assez de gemmes, sinon ouvre la fenêtre Accélérer (phase 8, mission Romain 3, question E11) ; null sans chantier.
function finirEnGemmes(idBatiment) {
  const prix = coutPourFinirLeChantier(idBatiment);
  return prix === null ? null : { cout: prix, auTap: () => finirOuAccelerer(idBatiment) };
}

// Nettoyer à la main (phase 8, mission Romain 2, E2 recommandation C) : sous une ruine libérée dont l'étape en cours est
// « nettoyer » et qui a une pièce, à côté du bouton de l'étape. On entre dans la pièce sale ; quand tout est propre,
// l'étape se fait par le chemin habituel (ameliorer : elle se paie) et finit tout de suite. null sinon.
function actionDeNettoyage(idBatiment) {
  const etape = etapeDeRenovation(idBatiment);
  if (etape?.etape !== 'nettoyer' || batiment(idBatiment).chantier || !aUnePiece(idBatiment) || raisonDeLaZone(idBatiment)) return null;
  const manque = raisonDeLaRenovation(idBatiment) === 'cout';
  const raison = manque ? texte(ZONE, 'action.raison.nettoyer.cout', { cout: texteDuCout(etape.cout) }) : null;
  const auTap = () => nettoyerALaMain(idBatiment, { rang: niveauQuiDebloque(idBatiment) ?? 1, finir: () => faireEtAttendre('tycoon.finirLeNettoyage', idBatiment) });
  return { id: 'nettoyer', icone: lireDonnees(ZONE).actions.icones.nettoyer, texte: texte(ZONE, 'action.nettoyer'), possible: !manque, raison, auTap };
}

// Tout est propre : l'étape « nettoyer » est lancée comme par son bouton, puis son court chantier finit tout de suite
// (le tic suivant émet les mêmes événements). Renvoie faux si elle n'a pas pu être lancée (il manque de quoi payer).
function finirLeNettoyage(idBatiment) {
  if (!ameliorer(idBatiment)) return false;
  const chantier = chantierAAccelerer(idBatiment);
  chantier?.accelerer(chantier.reste);
  return true;
}

declarerGeste('tycoon.finirLeNettoyage', finirLeNettoyage, { unique: true, raison: (idBatiment) => texteDuBlocage(idBatiment, raisonDuBlocage(idBatiment)) });

function texteDuCout(lot) {
  return Object.entries(lot).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Ramasser (phase 8, mission Romain 5, P18) : en tête des boutons d'un bâtiment qui a une récolte prête (la même que sa
// bulle) ; null sinon.
function actionRamasser(idBatiment) {
  const idRessource = ressourceARecolter(idBatiment);
  if (!idRessource) return null;
  const n = recoltePossible(idBatiment)[idRessource] ?? 0;
  return { id: 'ramasser', icone: ficheRessource(idRessource).icone, texte: texte(ZONE, 'action.ramasser', { n }), possible: true, raison: null, auTap: () => { recolter(idBatiment); mettreAJourLesBulles(); } };
}

// Accélérer, sous un bâtiment en chantier (rénovation comprise) : la fenêtre des accélérateurs ; null sinon.
function actionAccelerer(idBatiment) {
  if (!batiment(idBatiment).chantier) return null;
  return { id: 'accelerer', icone: lireDonnees(ZONE).actions.icones.accelerer, texte: texte(ZONE, 'action.accelerer'), possible: true, raison: null, auTap: () => ouvrirLAcceleration(idBatiment) };
}

// Un bouton propre au bâtiment qui ouvre un écran : son icône vient des données (clé actions).
function action(id, auTap) {
  return { id, icone: lireDonnees(ZONE).actions.icones[id], texte: texte(ZONE, `action.${id}`), possible: true, raison: null, auTap };
}

// Les boutons propres au bâtiment, sous lui sur la ville (docs/contrats.md, socle/interface) : le marché ; les commandes
// et l'étal du butin au magasin ; l'album à l'entrepôt ; la fabrication à changer (forgeron, alchimiste) ; l'engrais à
// la ferme ; le boost en gemmes de ce qui produit ; Accélérer en premier pendant un chantier (une ruine n'a que
// celui-là).
function actionsDuBatiment(idBatiment, niveau) {
  if (niveau <= 0) return [actionAccelerer(idBatiment), actionDeNettoyage(idBatiment)].filter(Boolean);
  const fiche = ficheDe(idBatiment);
  return [
    actionRamasser(idBatiment),
    actionAccelerer(idBatiment),
    fiche.marche && action('marche', ouvrirLeMarche),
    fiche.commandes && action('commandes', ouvrirTableauDesCommandes),
    fiche.etalDuButin && action('etal', ouvrirLEtal),
    fiche.stockage && action('album', ouvrirLAlbum),
    fiche.forge && actionDeForge(idBatiment, ouvrirLaForge),
    fiche.recettes && actionDeRecette(idBatiment),
    fiche.engrais && actionDEngrais(idBatiment),
    actionDeBoost(idBatiment),
  ].filter(Boolean);
}

// ----- Partie commune (phase 9, mission Romain 9-1) : chaque geste passe par agir (socle/economie/gestes.js) -----

export function ameliorer(...args) {
  return faire('tycoon.ameliorer', ...args);
}
declarerGeste('tycoon.ameliorer', jouerAmeliorer, { unique: true, raison: (idBatiment) => texteDuBlocage(idBatiment, raisonDuBlocage(idBatiment)) });
