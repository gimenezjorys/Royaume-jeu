// Les factions d'ennemis (document §3.5, B11 : recommandation A ; phase 5 : revenants et rouages) et leurs 5 rangs, du faible
// au boss. Une faction de la phase 5 n'attaque la nuit qu'à partir de sa puissance d'apparition (champ apparition).
// Le rang des ennemis suit la puissance globale ; le rang du boss ne vient que les nuits de boss.
// Données : data/guerre/equilibrage.json, clés factions, rangs, ennemis (champ faction et rang).
// V3 (mission JA3) : la capacité de chaque faction joue en combat (capacitesEnnemies.js, par simulation.js) ; quand elle
// joue (capacite_ennemie), la scène du combat (socle/rendu) écrit son mot en haut du champ.
// Événements émis : rang_des_ennemis_change, faction_apparue.

import { emettre, ecouter, texte } from '../socle/noyau/noyau.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { ZONE, donnees, entrees } from './etat.js';
import { puissanceGlobale } from './puissance.js';

let rangConnu = null;
let presentesConnues = null;

export function listeDesFactions() {
  return entrees(donnees().factions);
}

export function ficheDeLaFaction(id) {
  const fiche = donnees().factions[id];
  if (!fiche || id.startsWith('_')) throw new Error(`faction inconnue : ${id}`);
  return fiche;
}

export function nomDeLaFaction(id) {
  return texte(ZONE, `faction.${id}.nom`);
}

// Les factions qui attaquent déjà : celles dont la puissance d'apparition est atteinte.
export function factionsPresentes(puissance = puissanceGlobale()) {
  return listeDesFactions().filter((fiche) => (fiche.apparition ?? 0) <= puissance).map((fiche) => fiche.id);
}

// Le rang des ennemis en ce moment : le plus haut palier de puissance atteint (1 à 4).
export function rangDesEnnemis(puissance = puissanceGlobale()) {
  return donnees().rangs.paliers.filter((palier) => puissance >= palier.puissance).reduce((rang, palier) => Math.max(rang, palier.rang), 1);
}

export function rangDuBoss() {
  return donnees().rangs.rangDuBoss;
}

// Les fiches d'ennemis d'une faction jusqu'à un rang ; avecBoss : le rang du boss compris.
export function ennemisDeLaFaction(idFaction, rangMax, avecBoss = false) {
  return entrees(donnees().ennemis)
    .filter((fiche) => fiche.faction === idFaction)
    .filter((fiche) => fiche.rang <= rangMax || (avecBoss && fiche.rang === rangDuBoss()))
    .sort((a, b) => a.rang - b.rang);
}

// Le boss d'une faction (son ennemi du rang le plus haut).
export function bossDeLaFaction(idFaction) {
  return entrees(donnees().ennemis).filter((fiche) => fiche.faction === idFaction && fiche.rang === rangDuBoss())[0] || null;
}

function suivreLeRang() {
  const rang = rangDesEnnemis();
  if (rangConnu !== null && rang !== rangConnu) {
    emettre('rang_des_ennemis_change', { rang, ancien: rangConnu });
    if (rang > rangConnu && donnees().rangs.messageAChaqueRang) afficherMessage(ZONE, 'rang.monte', { n: rang });
  }
  rangConnu = rang;
  suivreLesFactions();
}

function suivreLesFactions() {
  const presentes = factionsPresentes();
  for (const id of presentes.filter((f) => presentesConnues && !presentesConnues.includes(f))) {
    emettre('faction_apparue', { faction: id });
    afficherMessage(ZONE, 'faction.apparue', { faction: nomDeLaFaction(id) });
  }
  presentesConnues = presentes;
}

export function brancherLesFactions() {
  ecouter('partie_chargee', () => { rangConnu = rangDesEnnemis(); presentesConnues = factionsPresentes(); });
  // Partie commune (phase 9) : ce téléphone prend la main en direct ; le rang qu'il connaissait date de son arrivée.
  ecouter('meneur_change', ({ passation }) => { if (passation) { rangConnu = rangDesEnnemis(); presentesConnues = factionsPresentes(); } });
  ecouter('puissance_changee', suivreLeRang);
}
