// Dans la carte d'une ville tombée (panneau des villes) : l'occupation ou la ville gardée, sa garnison et sa force contre
// une reprise, son revenu, et les boutons pour envoyer ou rappeler des soldats.

import { texte } from '../socle/noyau/noyau.js';
import { creer, surTap } from '../socle/interface/interface.js';
import { ZONE, donnees } from './etat.js';
import { texteDuLot } from './expeditions.js';
import { nomDeLaTroupe, troupes, typesDeTroupes } from './troupes.js';
import { etatDeLaVille, ficheDeLaVille } from './villes.js';
import { declarerBlocDeVille } from './villesVue.js';
import {
  deplacerGarnison, forceDeLaGarnison, forceDeReprise, garnisonDuJoueur, occupationRestante, soldatsEnGarnison, villeGardee, villeRapporte,
} from './conquete.js';

const SECONDES_PAR_MINUTE = 60;

function ligne(cle, variables, classe = '') {
  return creer(`span.guerre-detail${classe}`, { texte: texte(ZONE, cle, variables) });
}

function texteDeLaGarnison(id) {
  const liste = Object.entries(garnisonDuJoueur(id)).filter(([, n]) => n > 0).map(([type, n]) => `${n} × ${nomDeLaTroupe(type)}`);
  return liste.length ? liste.join(', ') : texte(ZONE, 'armee.aucun');
}

function boutonsDeGarnison(id, rafraichir, signal) {
  const lot = donnees().conquete.lot;
  return creer('div.armee-actions', {}, typesDeTroupes().flatMap((t) => [[lot, 'conquete.envoyer', troupes()[t.id] || 0], [-lot, 'conquete.rappeler', garnisonDuJoueur(id)[t.id] || 0]].map(([n, cle, disponibles]) => {
    const element = creer('button.bouton.secondaire.fenetre-bouton.guerre-action', { type: 'button', texte: texte(ZONE, cle, { n: lot, nom: nomDeLaTroupe(t.id) }), disabled: disponibles <= 0 });
    surTap(element, () => { deplacerGarnison(id, t.id, n); rafraichir(); }, signal);
    return element;
  })));
}

function blocDeLaConquete(id, rafraichir, signal) {
  if (!etatDeLaVille(id).prise) return [];
  const lignes = [];
  if (villeGardee(id)) {
    lignes.push(ligne('conquete.etat.gardee', {}));
    lignes.push(villeRapporte(id)
      ? ligne('conquete.rapporte', { lot: texteDuLot(ficheDeLaVille(id).revenuParJour) })
      : ligne('conquete.trop_peu', { n: donnees().conquete.garnisonMin }, '.defense-raison'));
  } else {
    lignes.push(ligne('conquete.etat.occupee', { n: Math.ceil(occupationRestante(id) / SECONDES_PAR_MINUTE) }));
    const tient = forceDeLaGarnison(id) >= forceDeReprise(id);
    lignes.push(ligne('conquete.menace', { defense: forceDeLaGarnison(id), force: forceDeReprise(id) }, tient ? '' : '.defense-raison'));
  }
  lignes.push(ligne('conquete.garnison', { liste: texteDeLaGarnison(id), n: soldatsEnGarnison(id) }));
  lignes.push(boutonsDeGarnison(id, rafraichir, signal));
  return lignes;
}

export function brancherLaVueDeLaConquete() {
  declarerBlocDeVille(blocDeLaConquete);
}
