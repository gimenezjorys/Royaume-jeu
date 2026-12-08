// L'hôpital (V3-PA6, P12) : un geste à la main, soigner tout de suite le héros le plus blessé, puis une recharge ; les
// autres guérissent plus vite comme avant (facteurDeSoin, temple.js). Les blessures sont à la guerre (src/guerre/blessures.js) :
// la ville lit herosBlesses, blessureDe et soignerLeHeros du module que le démarrage lui passe (pas d'import : cycle).
// État : etat.ville.gestes.soinPretA (temps de jeu où le prochain soin est possible). Chiffres : fiche batiments.hopital.soin.

import { afficherMessage } from '../socle/interface/interface.js';
import { gesteCommun, lireDonnees, partieDe, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { niveauDe } from './batiments.js';

const ZONE = 'ville';
const HOPITAL = 'hopital';
let guerre = null;

function reglages() {
  return lireDonnees(ZONE).batiments[HOPITAL].soin;
}

function gestes() {
  return partieDe(ZONE).gestes;
}

// Secondes de jeu avant le prochain soin (0 : prêt).
export function rechargeDuSoin() {
  return Math.max(0, Math.ceil((gestes()?.soinPretA ?? 0) - tempsDeJeu()));
}

// Le héros le plus blessé (le plus long repos), ou null.
function herosASoigner() {
  if (!guerre) return null;
  const blesses = guerre.herosBlesses();
  if (!blesses.length) return null;
  return blesses.reduce((pire, uid) => (guerre.blessureDe(uid) > guerre.blessureDe(pire) ? uid : pire));
}

// Pourquoi on ne peut pas soigner maintenant (texte), ou null.
export function raisonDeNePasSoigner() {
  if (niveauDe(HOPITAL) <= 0) return texte(ZONE, 'hopital.soin.ruine');
  if (!herosASoigner()) return texte(ZONE, 'hopital.soin.personne');
  const reste = rechargeDuSoin();
  if (reste > 0) return texte(ZONE, 'hopital.soin.recharge', { s: reste });
  return null;
}

// Soigner : un geste commun (joué chez le meneur d'une partie commune).
export const soigner = gesteCommun('ville.soigner', () => {
  if (raisonDeNePasSoigner()) return false;
  const uid = herosASoigner();
  if (!guerre.soignerLeHeros(uid)) return false;
  gestes().soinPretA = tempsDeJeu() + reglages().rechargeSecondes;
  afficherMessage(ZONE, 'hopital.soin.fait', { nom: guerre.membre(uid)?.nom ?? '' });
  return true;
}, { unique: true, raison: raisonDeNePasSoigner });

// À appeler une fois, au démarrage (temple.js), avec le module de la guerre.
export function brancherLHopital(moduleDeLaGuerre) {
  guerre = moduleDeLaGuerre;
}
