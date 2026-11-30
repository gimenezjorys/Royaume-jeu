// L'onglet Succès du panneau des quêtes (30 nov. 2026) : une carte par succès, ceux à réclamer d'abord, puis ceux en
// cours (les plus avancés devant), puis les finis. Fiches et règles : succes.js.

import { texte } from '../noyau/noyau.js';
import { creer, ouvrirPanneau, surTap } from '../interface/interface.js';
import { amenerALaVue, carteDeQuete, etatEcrit } from './cartes.js';
import { boutonDeCarte, declarerOnglet } from './panneauQuetes.js';
import { listeDesSucces, reclamerLeSucces } from './succes.js';

const ZONE = 'socle/progression';
const ORDRE = { pret: 0, en_cours: 1, fini: 2 };

function carte(succes, rafraichir, signal) {
  const actions = succes.etat === 'pret'
    ? [boutonDeCarte('carte-reclamer', texte(ZONE, 'route.reclamer'), () => reclamerLeSucces(succes.id), signal, rafraichir)]
    : succes.etat === 'fini' ? [etatEcrit(texte(ZONE, 'succes.fini'))] : [];
  return carteDeQuete({
    rang: texte(ZONE, 'succes.palier', { n: succes.palier, max: succes.paliers }), titre: succes.titre, fait: succes.fait, cible: succes.cible,
    recompense: succes.recompense, etat: { pret: 'prete', en_cours: 'en_cours', fini: 'recue' }[succes.etat], actions, id: `succes-${succes.id}`,
  });
}

function remplir(conteneur, rafraichir, signal) {
  const liste = listeDesSucces().sort((a, b) => ORDRE[a.etat] - ORDRE[b.etat] || b.fait / b.cible - a.fait / a.cible);
  const recus = liste.reduce((somme, succes) => somme + succes.palier, 0);
  const enTout = liste.reduce((somme, succes) => somme + succes.paliers, 0);
  const salle = creer('button.bouton.secondaire.succes-salle', { type: 'button', texte: texte(ZONE, 'trophees.ouvrir') });
  surTap(salle, () => ouvrirPanneau('trophees'), signal);
  conteneur.replaceChildren(
    creer('p.route-puissance', { texte: texte(ZONE, 'succes.compte', { n: recus, max: enTout }) }),
    salle,
    creer('p.quetes-explication', { texte: texte(ZONE, 'succes.explication') }),
    creer('ol.carte-liste', {}, liste.map((succes) => carte(succes, rafraichir, signal))),
  );
  amenerALaVue(conteneur.querySelector('.carte-prete'));
}

declarerOnglet({ id: 'succes', remplir, evenements: ['succes_reclame', 'succes_atteint'] });
