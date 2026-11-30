// PROVISOIRE (phase 9, mission Jorys 9-1) : auteurDeLAction(), le pseudo du joueur dont l'action se joue en ce moment
// sur ce téléphone (null hors d'une action, ou pour une action de ce téléphone en solo). Nom attendu de socle/noyau
// (actions.js : jouerIci le connaît déjà) : DEMANDE à Paulin. À retirer quand noyau.js l'exporte (auteurs.js l'importera
// alors de là).
// En attendant : chez le meneur, l'action d'un autre joueur arrive dans un message du lien de la partie commune
// (WebSocket, { type: 'action', de }) et se joue pendant que ce message est distribué : window.event est alors ce message.
// Son propre geste se joue pendant un toucher (ou une touche du clavier) : il est de lui. Le temps qui passe (les images
// du navigateur) n'a pas d'auteur.

import { modeDeLaPartie, partieCommune } from '../noyau/noyau.js';

const GESTES = new Set(['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend', 'keydown', 'keyup', 'input', 'change', 'submit']);
const lus = new WeakMap();

function lire(texte) {
  if (!texte.includes('"action"')) return null;
  try {
    const message = JSON.parse(texte);
    return message?.type === 'action' && typeof message.de === 'string' ? message.de : null;
  } catch {
    return null;
  }
}

export function auteurDeLAction() {
  const evenement = typeof window === 'undefined' ? null : window.event;
  if (!evenement || modeDeLaPartie() !== 'commune') return null;
  if (GESTES.has(evenement.type)) return partieCommune()?.moi ?? null;
  if (typeof MessageEvent === 'undefined' || !(evenement instanceof MessageEvent) || typeof evenement.data !== 'string') return null;
  if (!lus.has(evenement)) lus.set(evenement, lire(evenement.data));
  return lus.get(evenement);
}
