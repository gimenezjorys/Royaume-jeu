// Camps de la carte qui grossissent et contre-attaques (document §3.5). Un camp pas encore rasé grossit à chaque nouveau jour :
// ses ennemis sont plus nombreux. Le raser (combat gagné) déclenche une contre-attaque de sa faction la nuit suivante, plus forte.
// Réglages : data/guerre/equilibrage.json, clé camps. État : etat.guerre.camps = { numero: croissance }.
// Événements émis : camp_grossit, contre_attaque_preparee.

import { emettre, ecouter, jeMene, texte } from '../socle/noyau/noyau.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { ZONE, donnees, partie } from './etat.js';
import { etapeNumero, etapes, etapesFranchies } from './expeditions.js';
import { imposerLaProchaineAttaque } from './nuits.js';
import { nomDeLaFaction } from './factions.js';

function reglages() {
  return donnees().camps;
}

function camps() {
  return partie().camps;
}

export function croissanceDuCamp(numero) {
  return camps()[numero] || 0;
}

// Les ennemis d'un camp, avec sa croissance : chaque groupe compte parCroissance de plus par point (arrondi au-dessus).
export function ennemisDuCamp(numero) {
  const facteur = 1 + reglages().parCroissance * croissanceDuCamp(numero);
  return etapeNumero(numero).ennemis.map(({ id, nombre }) => ({ id, nombre: Math.ceil(nombre * facteur) }));
}

// La force d'un camp avec sa croissance : la force de son étape, fois ce que pèse la vie de ses ennemis grossis sur celle
// de ses ennemis de départ. Le capitaine la compare à son équipe avant d'attaquer (etape.force ne grossit pas).
export function forceDuCamp(numero) {
  const etape = etapeNumero(numero);
  if (!etape?.ennemis) return etape?.force ?? 0;
  const poids = (ennemis) => ennemis.reduce((total, { id, nombre }) => total + nombre * donnees().ennemis[id].vie, 0);
  return Math.round((etape.force * poids(ennemisDuCamp(numero))) / poids(etape.ennemis));
}

export function factionDuCamp(numero) {
  return donnees().ennemis[etapeNumero(numero).ennemis[0].id].faction;
}

function nomDuCamp(numero) {
  return texte(ZONE, `etape.${etapeNumero(numero).id}.nom`);
}

// Chaque nouveau jour : les camps pas encore rasés grossissent (jusqu'au maximum). Seul le prochain camp à franchir
// est annoncé par un message, pour ne pas en mettre partout.
function fairGrossirLesCamps() {
  const { croissanceParJour, croissanceMax } = reglages();
  for (const etape of etapes().filter((e) => e.type === 'camp' && e.numero > etapesFranchies())) {
    const avant = croissanceDuCamp(etape.numero);
    const apres = Math.min(croissanceMax, avant + croissanceParJour);
    if (apres === avant) continue;
    camps()[etape.numero] = apres;
    emettre('camp_grossit', { numero: etape.numero, croissance: apres });
    const prochainCamp = etapes().find((e) => e.type === 'camp' && e.numero > etapesFranchies());
    if (prochainCamp?.numero === etape.numero) afficherMessage(ZONE, 'camp.grossit.message', { nom: nomDuCamp(etape.numero) });
  }
}

// Un camp rasé : sa faction prépare une contre-attaque pour la nuit suivante, d'autant plus forte qu'il avait grossi.
function preparerLaContreAttaque({ etape: numero }) {
  if (!jeMene() || etapeNumero(numero)?.type !== 'camp') return; // chez un suiveur, le meneur la prépare (phase 9)
  const { type, facteur, bonusParCroissance } = reglages().contreAttaque;
  const faction = factionDuCamp(numero);
  imposerLaProchaineAttaque({ faction, type, facteur: facteur + bonusParCroissance * croissanceDuCamp(numero), origine: 'contre_attaque' });
  delete camps()[numero];
  emettre('contre_attaque_preparee', { numero, faction });
  afficherMessage(ZONE, 'camp.contre_attaque', { faction: nomDeLaFaction(faction), nom: nomDuCamp(numero) });
}

export function brancherLesCamps() {
  ecouter('jour_commence', fairGrossirLesCamps);
  ecouter('combat_gagne', preparerLaContreAttaque);
}
