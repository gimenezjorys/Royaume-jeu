// Nuits passées hors ligne (phase 4, document §3.3 et §3.5 ; B12 : recommandation C, pour ne pas punir l'absence).
// Pendant l'absence, le temps de jeu ne bouge pas : au retour, avant que la fenêtre « Pendant ton absence » s'ouvre
// (phase 7, mission Paulin 3 : pendantLAbsence.js), on compte les nuits tombées pendant l'absence réelle et on les
// résout une à une par les défenses (règles de la guerre : preparerUneAttaque, resoudreUneAttaque hors ligne). Une
// défaite ne vole que la part hors ligne du stock non protégé. Le bilan s'affiche dans la fenêtre.
// Ce fichier est chargé par le tycoon (src/tycoon/tycoon.js) : il lit la guerre.
// Réglages : data/socle/economie/equilibrage.json, clés nuitsHorsLigne, horsLigne.plafondHeures et minutesAvantGains.
// Événement émis : nuits_hors_ligne_resolues.

import { dureeDUneJournee, emettre, jourDeJeu, lireDonnees } from '../noyau/noyau.js';
import { preparerUneAttaque, resoudreUneAttaque } from '../../guerre/guerre.js';

const ZONE = 'socle/economie';
const SECONDES_PAR_HEURE = 3600;
const SECONDES_PAR_MINUTE = 60;

// Le nombre de nuits à résoudre pour une absence : aucune avant le délai minimal des gains (la fenêtre « Pendant ton
// absence » ne s'ouvre pas pour une absence plus courte : pas de nuit qu'on ne raconterait pas), puis une par journée
// entière, absence plafonnée comme les gains, et jamais plus que nuitsMax.
export function nuitsDeLAbsence(secondesAbsent) {
  const { plafondHeures, minutesAvantGains } = lireDonnees(ZONE).horsLigne;
  if (secondesAbsent < minutesAvantGains * SECONDES_PAR_MINUTE) return 0;
  const absence = Math.min(secondesAbsent, plafondHeures * SECONDES_PAR_HEURE);
  return Math.min(lireDonnees(ZONE).nuitsHorsLigne.nuitsMax, Math.floor(absence / dureeDUneJournee()));
}

function ajouterAuLot(total, lot) {
  for (const [id, n] of Object.entries(lot)) total[id] = (total[id] || 0) + n;
}

// Résout les nuits de l'absence, de la plus ancienne à la plus récente. Elles prennent les jours qui suivent le jour
// en cours (vagues et boss tombent comme si le temps avait coulé) ; l'attaque de ce soir reste à venir.
// Renvoie le bilan { nuits, victoires, defaites, vol, butin } (vide si aucune nuit).
export function resoudreLesNuitsHorsLigne(secondesAbsent, aleatoire = Math.random) {
  const bilan = { nuits: nuitsDeLAbsence(secondesAbsent), victoires: 0, defaites: 0, vol: {}, butin: {} };
  if (bilan.nuits <= 0) return bilan;
  const jour = jourDeJeu();
  for (let n = 1; n <= bilan.nuits; n++) {
    const resultat = resoudreUneAttaque(preparerUneAttaque(jour + n, {}, aleatoire), true);
    if (resultat.issue === 'victoire') bilan.victoires++;
    else bilan.defaites++;
    ajouterAuLot(bilan.vol, resultat.vol);
    ajouterAuLot(bilan.butin, resultat.butin);
  }
  emettre('nuits_hors_ligne_resolues', bilan);
  return bilan;
}
