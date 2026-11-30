// La partie d'entraînement (phase 9, mission Paulin 9-1 ; décision F3) : celui qui rejoint une partie commune avec le
// tutoriel complet le joue d'abord dans une partie neuve, à lui seul, hors des emplacements (sauvegarde.entrainement) et
// jamais envoyée au serveur. Quand il a vu l'essentiel (étape communes.tutorielJusqua, ou plus tôt s'il le veut), la
// partie d'entraînement est jetée et il entre dans la partie commune en n'y portant que son personnage.
// Ce téléphone garde où il en est : clé entrainement du stockage = { code, emplacement, fini, personnage }.

import { nomsDe } from './coffre.js';
import { demanderLOuverture } from './commune.js';
import { codeDeLEmplacement } from './emplacements.js';
import { joueur } from './joueur.js';
import { modeDeLaPartie, poserLeStatut } from './meneur.js';
import { arreterLaSauvegarde, BASE_DE_L_ENTRAINEMENT, charger } from './sauvegarde.js';
import { ecrireStockage, effacerStockage, lireStockage } from './stockage.js';

const CLE = 'entrainement';

function lire() {
  try {
    const lu = JSON.parse(lireStockage(CLE) ?? 'null');
    return lu && typeof lu === 'object' && Number.isInteger(lu.emplacement) && typeof lu.code === 'string' ? lu : null;
  } catch {
    return null;
  }
}

function ecrire(entrainement) {
  ecrireStockage(CLE, JSON.stringify(entrainement));
}

// L'entraînement de l'emplacement n (qui tient toujours la même partie commune), ou null :
// { code, emplacement, fini, personnage } (personnage : celui à porter dans la partie commune, une fois fini).
export function entrainementDe(n) {
  const entrainement = lire();
  return entrainement && entrainement.emplacement === n && entrainement.code === codeDeLEmplacement(n) ? entrainement : null;
}

// Avant l'ouverture : l'emplacement n (déjà marqué commun) commence par un entraînement.
export function commencerLEntrainement(n, code) {
  for (const nom of nomsDe(BASE_DE_L_ENTRAINEMENT)) effacerStockage(nom);
  ecrire({ code, emplacement: n, fini: false, personnage: null });
}

// Ouvre la partie d'entraînement (neuve la première fois) : rend { nouvelle, reparee } comme charger().
export function ouvrirLEntrainement() {
  poserLeStatut({ mode: 'entrainement' });
  return charger();
}

// Le joueur a vu l'essentiel : la partie d'entraînement est jetée, son personnage gardé, et la page recharge sur la
// partie commune (qui le reçoit au démarrage). Rend faux hors d'un entraînement.
export function finirLEntrainement() {
  const entrainement = lire();
  if (modeDeLaPartie() !== 'entrainement' || !entrainement) return false;
  const { cree, royaume, ...personnage } = joueur();
  arreterLaSauvegarde();
  for (const nom of nomsDe(BASE_DE_L_ENTRAINEMENT)) effacerStockage(nom);
  ecrire({ ...entrainement, fini: true, personnage });
  demanderLOuverture({ emplacement: entrainement.emplacement });
  window.location.reload();
  return true;
}

// Le personnage est entré dans la partie commune (ou le joueur a choisi la version courte) : l'entraînement est oublié.
export function oublierLEntrainement() {
  effacerStockage(CLE);
}
