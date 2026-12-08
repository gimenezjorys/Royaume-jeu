// Saisons (phase 5, en solo tant que le serveur n'existe pas) : une saison dure quelques jours réels et met une faction en
// avant (elle attaque plus souvent la nuit). Les victoires rapportent des points de saison ; des paliers de récompenses se
// réclament dans l'ordre. À la fin, les paliers atteints et pas réclamés sont donnés d'office : rien n'est jamais perdu.
// V1 (mission B5) : toute renommée gagnée (renommee.js) compte aussi en points de saison, et les paliers donnent coffres et
// clés (clés coffre_<rareté> et cle_<rareté> du lot : recompenses.js).
// Réglages : data/socle/progression/equilibrage.json, clé saisons. État : etat.socle.progression.saison.
// Événements émis : saison_commencee, saison_palier_reclame, saison_terminee.
// V3 (mission JB3) : le changement de saison laisse deux annonces (la fin, puis la saison qui arrive) que fenetreDeSaison.js
// montre au bon moment, même au retour d'une absence ; le dernier palier (banniere: true) donne la bannière de la faction.

import { ecouter, emettre, jeMene, lireDonnees, numeroDuJour, partieDe, surChaqueTic, texte } from '../noyau/noyau.js';
import { declarerUnGeste, faireUnGeste } from '../effets/gestes.js';
import { declarerContribution } from '../../guerre/guerre.js';
import { donnerLeLot } from './recompenses.js';

const ZONE = 'socle/progression';

export function saisonNeuve() {
  return { numero: null, points: 0, reclames: 0, terminees: 0, annonces: [], bannieres: [] };
}

function reglages() {
  return lireDonnees(ZONE).saisons;
}

function saison() {
  return partieDe(ZONE).saison;
}

export function numeroDeLaSaison(jour = numeroDuJour()) {
  return Math.floor(jour / reglages().joursParSaison);
}

export function factionDeLaSaison(numero = numeroDeLaSaison()) {
  const factions = reglages().factions;
  return factions[numero % factions.length];
}

export function joursRestantsDeLaSaison() {
  return reglages().joursParSaison - (numeroDuJour() % reglages().joursParSaison);
}

// Ce qui rapporte des points : [{ nom (de l'événement), n }] (data saisons.points).
export function sourcesDePoints() {
  return Object.entries(reglages().points).map(([nom, n]) => ({ nom, n }));
}

export function pointsDeSaison() {
  return saison().points;
}

// Les paliers, prêts à afficher : { rang, points, recompense, etat } avec etat 'recu', 'pret' ou 'verrouille'.
export function paliersDeLaSaison() {
  const { points, reclames } = saison();
  return reglages().paliers.map((palier, rang) => {
    let etat = 'verrouille';
    if (rang < reclames) etat = 'recu';
    else if (rang === reclames && points >= palier.points) etat = 'pret';
    return { rang, points: palier.points, recompense: palier.recompense, banniere: Boolean(palier.banniere), etat };
  });
}

export function paliersDeSaisonPrets() {
  const { points, reclames } = saison();
  return reglages().paliers.slice(reclames).filter((palier) => points >= palier.points).length;
}

function reclamerPalierDeSaisonIci() {
  const s = saison();
  const palier = reglages().paliers[s.reclames];
  if (!palier || s.points < palier.points) return null;
  const recompense = donnerLeLot(palier.recompense);
  s.reclames += 1;
  const faction = factionDeLaSaison(s.numero);
  if (palier.banniere && !s.bannieres.includes(faction)) s.bannieres.push(faction);
  emettre('saison_palier_reclame', { rang: s.reclames - 1, recompense });
  return recompense;
}

// Les annonces de saison pas encore montrées (fenetreDeSaison.js) : { genre: 'fin' | 'debut', … }.
export function annonceDeSaison() {
  return jeMene() ? (saison().annonces[0] ?? null) : null;
}

export function prendreUneAnnonceDeSaison() {
  return saison().annonces.shift() ?? null;
}

export function bannieresDeSaison() {
  return saison().bannieres;
}

function ajouterAuLot(lot, ajout) {
  for (const [id, n] of Object.entries(ajout ?? {})) lot[id] = (lot[id] ?? 0) + n;
}

// La saison qui finit : ses paliers atteints sont donnés d'office, et son annonce est préparée.
function annonceDeFin(s) {
  const lot = {};
  let donnes = 0;
  for (let recu = reclamerPalierDeSaisonIci(); recu; recu = reclamerPalierDeSaisonIci()) {
    ajouterAuLot(lot, recu);
    donnes += 1;
  }
  const faction = factionDeLaSaison(s.numero);
  return { genre: 'fin', numero: s.numero, faction, points: s.points, recus: s.reclames, total: reglages().paliers.length, donnes, lot, banniere: gagneeCetteSaison(s) ? faction : null };
}

// Vrai si un palier à bannière a été reçu dans la saison en cours.
function gagneeCetteSaison(s) {
  return reglages().paliers.some((palier, rang) => palier.banniere && rang < s.reclames);
}

// Une nouvelle saison : la précédente donne ses paliers atteints, puis tout repart de zéro.
function verifierLaSaison() {
  if (!jeMene()) return; // chez un suiveur, le meneur le fait (partie commune)
  const s = saison();
  const numero = numeroDeLaSaison();
  if (s.numero === numero) return;
  if (s.numero !== null) {
    const fin = annonceDeFin(s);
    s.terminees += 1;
    emettre('saison_terminee', { numero: s.numero, points: s.points, donnes: fin.donnes });
    const jours = reglages().joursParSaison;
    s.annonces = [fin, { genre: 'debut', numero, faction: factionDeLaSaison(numero), debut: numero * jours, fin: (numero + 1) * jours - 1 }];
  }
  Object.assign(s, { numero, points: 0, reclames: 0 });
  emettre('saison_commencee', { numero, faction: factionDeLaSaison(numero) });
}

function gagnerDesPoints(nom, donnees = {}) {
  if (!jeMene()) return; // les points se comptent là où la partie avance (partie commune)
  if (nom === 'donjon_termine' && donnees.issue !== 'victoire') return;
  saison().points += reglages().points[nom];
}

// Les points de la renommée gagnée (renommee.js) : là où la partie avance, comme les autres.
export function gagnerDesPointsDeSaison(n) {
  if (jeMene()) saison().points = Math.max(0, saison().points + n); // n négatif : une perte de renommée (B6)
}

export function brancherLesSaisons() {
  ecouter('partie_chargee', verifierLaSaison);
  surChaqueTic(verifierLaSaison);
  for (const nom of Object.keys(reglages().points)) ecouter(nom, (donnees) => gagnerDesPoints(nom, donnees));
  declarerContribution('chanceDeLaFaction', (faction, chance) => (faction === factionDeLaSaison() ? chance * reglages().chanceDeLaFaction : chance));
}

// Partie commune (phase 9, mission Jorys 9-1) : la réclamation passe par agir (une seule fois pour tous).
export function reclamerPalierDeSaison(...args) {
  return faireUnGeste('progression.palierDeSaison', ...args);
}
declarerUnGeste('progression.palierDeSaison', reclamerPalierDeSaisonIci, { raison: () => texte('socle/progression', 'commune.refus.recompense') });
