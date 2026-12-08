// Le pillage écrit court (V3, mission JA1 : E12, B14) : la phrase de texteDuPillage (nuits.js), avec les plus grosses
// ressources seulement puis « et N autres », pour la fenêtre d'un groupe et la fenêtre des défenses.

import { texte } from '../socle/noyau/noyau.js';
import { ZONE } from './etat.js';
import { texteCourtDuLot } from './expeditions.js';
import { attaqueAnnoncee, attaqueEnCours, pillageEnCasDeDefaite } from './nuits.js';

export function texteCourtDuPillage(idGroupe = null, plan = attaqueEnCours() || attaqueAnnoncee()) {
  const pillage = pillageEnCasDeDefaite(idGroupe, plan);
  if (!pillage) return '';
  const cle = `pillage.${idGroupe ? 'groupe' : 'attaque'}${Object.keys(pillage.lot).length ? '' : '.rien'}`;
  return texte(ZONE, cle, { cible: pillage.nom, lot: texteCourtDuLot(pillage.lot), pourcent: Math.round(pillage.part * 100) });
}
