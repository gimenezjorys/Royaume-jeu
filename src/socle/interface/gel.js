// Le jeu ne répond plus, et Signaler un problème (phase 8, mission Paulin 5, faite par Romain à la place de Paulin).
// - À jeu_fige (la boîte noire du noyau voit que l'horloge ne bat plus, page visible) : une fenêtre le dit et propose
//   Recharger ; la partie est sauvegardée d'abord (si le jeu le peut encore), puis la page recharge.
// - « Signaler un problème » (Paramètres) : le rapport de la boîte noire (rapportDuJeu : version, appareil,
//   navigateur, dernières lignes du journal et derniers événements) et un bouton Copier. Rien n'est envoyé tout seul.
// Textes : gel.* et signaler.* ; mise en page : interface.css (« Boîte noire »).

import { ecouter, lireDonnees, noter, rapportDuJeu, sauvegarder, texte } from '../noyau/noyau.js';
import { creer } from './elements.js';
import { PANNEAU_DU_GEL, PANNEAU_DU_RAPPORT } from './noms.js';
import { declarerPanneau, ouvrirPanneau, panneauOuvert } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';

function recharger() {
  try {
    sauvegarder();
  } catch (erreur) {
    noter('sauvegarde avant de recharger impossible', erreur?.message);
  }
  window.location.reload();
}

function monterLeGel(donnees, signal) {
  const bouton = creer('button.bouton.gel-recharger', { type: 'button', texte: texte(ZONE, 'gel.recharger'), 'data-reponse': '' });
  surTap(bouton, recharger, signal);
  return creer('section.gel', {}, [creer('h2', { texte: texte(ZONE, 'gel.titre') }), creer('p', { texte: texte(ZONE, 'gel.texte') }), bouton]);
}

// Copie le texte : le presse-papiers du navigateur, sinon la sélection du champ (anciens navigateurs).
async function copier(champ, message) {
  try {
    await navigator.clipboard.writeText(champ.value);
  } catch {
    champ.select();
    document.execCommand?.('copy');
  }
  message.textContent = texte(ZONE, 'signaler.copie');
}

function monterLeRapport(donnees, signal) {
  const champ = creer('textarea.rapport-texte', { readonly: true, rows: '8', 'aria-label': texte(ZONE, 'signaler.titre') });
  champ.value = rapportDuJeu(lireDonnees(ZONE).accueilDuJeu.version);
  const message = creer('p.rapport-message');
  const bouton = creer('button.bouton.rapport-copier', { type: 'button', texte: texte(ZONE, 'signaler.copier') });
  surTap(bouton, () => copier(champ, message), signal);
  return creer('section.rapport', {}, [
    creer('h2', { texte: texte(ZONE, 'signaler.titre') }),
    creer('p', { texte: texte(ZONE, 'signaler.explication') }),
    champ,
    creer('div.rapport-pied', {}, [bouton, message]),
  ]);
}

// La ligne des Paramètres : une phrase et le bouton qui ouvre le rapport.
export function ligneSignalerUnProbleme(signal) {
  const bouton = creer('button.bouton.secondaire.parametres-signaler', { type: 'button', texte: texte(ZONE, 'signaler.bouton') });
  surTap(bouton, () => ouvrirPanneau(PANNEAU_DU_RAPPORT), signal);
  return [creer('h3', { texte: texte(ZONE, 'signaler.titre') }), creer('p.parametres-note', { texte: texte(ZONE, 'signaler.note') }), bouton];
}

declarerPanneau(PANNEAU_DU_GEL, monterLeGel);
declarerPanneau(PANNEAU_DU_RAPPORT, monterLeRapport);
ecouter('jeu_fige', () => { if (panneauOuvert() !== PANNEAU_DU_GEL) ouvrirPanneau(PANNEAU_DU_GEL); });
