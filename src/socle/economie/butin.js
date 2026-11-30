// Butin rare : matériaux de donjon et équipements trouvés (document §3.3 et §3.4, B10 : fabriqué et trouvé).
// Le socle écoute les victoires de la guerre (expédition récupérée, camp gagné, donjon franchi) et tire le butin rare
// selon l'étape de la carte : plus on avance, plus ça rapporte. Réglages : data/socle/economie/equilibrage.json, clé butin.

import { ecouter, emettre, jeMene, lireDonnees } from '../noyau/noyau.js';
import { encaisser } from './stock.js';

const ZONE = 'socle/economie';

function reglages() {
  return lireDonnees(ZONE).butin;
}

function chanceDuTirage(tirage, numero, source) {
  const auDela = numero - tirage.etapeMin;
  const chance = (tirage.chance + tirage.chanceParEtape * auDela) * (reglages().sources[source] ?? 0);
  return Math.min(reglages().chanceMax, chance);
}

function nombreDuTirage(tirage, numero) {
  return Math.max(1, Math.floor(tirage.nombre + tirage.nombreParEtape * (numero - tirage.etapeMin)));
}

// Les tirages que l'étape permet.
function tiragesPossibles(numero) {
  return reglages().tirages.filter((tirage) => numero >= tirage.etapeMin);
}

// Un donjon franchi rapporte toujours au moins un matériau rare : le premier de garantiAuDonjon que l'étape permet.
function garantie(numero, lot) {
  if (Object.keys(lot).length) return lot;
  const possibles = tiragesPossibles(numero);
  const id = reglages().garantiAuDonjon.find((idRare) => possibles.some((t) => t.id === idRare));
  return id ? { [id]: nombreDuTirage(possibles.find((t) => t.id === id), numero) } : lot;
}

// Le butin rare d'une victoire, sans rien changer : { idRessource: nombre }, souvent vide.
// source : 'expedition', 'combat' ou 'donjon' ; numero : l'étape de la carte ; aleatoire : pour les essais.
export function tirerButinRare(source, numero, aleatoire = Math.random) {
  const lot = {};
  for (const tirage of tiragesPossibles(numero)) {
    if (aleatoire() < chanceDuTirage(tirage, numero, source)) lot[tirage.id] = nombreDuTirage(tirage, numero);
  }
  return source === 'donjon' ? garantie(numero, lot) : lot;
}

// Tire et fait entrer le butin rare ; émet butin_rare_trouve s'il y a quelque chose.
export function gagnerButinRare(source, numero) {
  const entre = encaisser(tirerButinRare(source, numero));
  const butin = Object.fromEntries(Object.entries(entre).filter(([, n]) => n > 0));
  if (Object.keys(butin).length) emettre('butin_rare_trouve', { source, etape: numero, butin });
  return butin;
}

function aRapporte(butin) {
  return Object.values(butin || {}).some((n) => n > 0);
}

// Les victoires de la guerre (événements de src/guerre, docs/contrats.md).
ecouter('expedition_recuperee', ({ etape, butin }) => { if (aRapporte(butin)) gagnerButinRare('expedition', etape); });
// Le butin rare se tire une seule fois, chez le meneur (en solo, toujours) : un suiveur reçoit le résultat par l'état.
ecouter('combat_termine', ({ etape, issue }) => { if (issue === 'victoire' && jeMene()) gagnerButinRare('combat', etape); });
ecouter('donjon_termine', ({ etape, issue }) => { if (issue === 'victoire') gagnerButinRare('donjon', etape); });
