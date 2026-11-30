// L'onglet Saison du panneau des quêtes : la faction mise en avant, les jours restants, les points, la renommée, le défi de
// roi (après le couronnement, V1 mission B5) et les paliers, chacun dans une carte (cartes.js, phase 7 mission Jorys 5).

import { texte } from '../noyau/noyau.js';
import { creer } from '../interface/interface.js';
import { factionsPresentes, nomDeLaFaction } from '../../guerre/guerre.js';
import { amenerALaVue, carteDeQuete, etatEcrit } from './cartes.js';
import { boutonDeCarte, declarerOnglet } from './panneauQuetes.js';
import { defiDuRoi, reclamerLeDefi } from './defisDeRoi.js';
import { renommee } from './renommee.js';
import { rangDuJoueur } from './rang.js';
import { factionDeLaSaison, joursRestantsDeLaSaison, paliersDeLaSaison, pointsDeSaison, reclamerPalierDeSaison } from './saisons.js';

const ZONE = 'socle/progression';

function actionsDuPalier(palier, rafraichir, signal) {
  if (palier.etat === 'recu') return [etatEcrit(texte(ZONE, 'route.reclame'))];
  if (palier.etat === 'pret') return [boutonDeCarte('carte-reclamer', texte(ZONE, 'route.reclamer'), reclamerPalierDeSaison, signal, rafraichir)];
  return [etatEcrit(texte(ZONE, 'saison.encore', { n: Math.max(0, palier.points - pointsDeSaison()) }))];
}

function carteDuPalier(palier, rafraichir, signal) {
  return carteDeQuete({
    rang: palier.rang + 1, titre: texte(ZONE, 'saison.seuil', { n: palier.points }), fait: Math.min(pointsDeSaison(), palier.points), cible: palier.points,
    recompense: palier.recompense, etat: { recu: 'recue', pret: 'prete', verrouille: 'verrouillee' }[palier.etat], actions: actionsDuPalier(palier, rafraichir, signal),
  });
}

// Le défi de roi : sa carte, avec « Réclamer » quand il est fini (la couronne en pastille).
function actionsDuDefi(defi, rafraichir, signal) {
  if (defi.etat === 'recu') return [etatEcrit(texte(ZONE, 'route.reclame'))];
  if (defi.etat === 'pret') return [boutonDeCarte('carte-reclamer', texte(ZONE, 'route.reclamer'), reclamerLeDefi, signal, rafraichir)];
  return [etatEcrit(texte(ZONE, 'defi.encore', { n: defi.cible - defi.avance }))];
}

function carteDuDefi(defi, rafraichir, signal) {
  return carteDeQuete({
    rang: texte(ZONE, 'defi.pastille'), titre: defi.titre, note: defi.note, fait: defi.avance, cible: defi.cible, recompense: defi.recompense,
    etat: { en_cours: 'en_cours', pret: 'prete', recu: 'recue' }[defi.etat], actions: actionsDuDefi(defi, rafraichir, signal), id: 'defi',
  });
}

function blocDuDefi(rafraichir, signal) {
  const defi = defiDuRoi();
  if (!defi) return [];
  return [
    creer('h3.jour-titre', { texte: texte(ZONE, 'defi.titre') }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'defi.explication') }),
    creer('ol.carte-liste', {}, [carteDuDefi(defi, rafraichir, signal)]),
  ];
}

function remplirLaSaison(conteneur, rafraichir, signal) {
  const liste = creer('ol.carte-liste', {}, paliersDeLaSaison().map((palier) => carteDuPalier(palier, rafraichir, signal)));
  conteneur.replaceChildren(
    creer('p.route-puissance', { texte: texte(ZONE, 'saison.points', { n: pointsDeSaison() }) }),
    creer('p.route-puissance', { texte: texte(ZONE, 'saison.renommee', { n: renommee(), rang: rangDuJoueur().nom }) }),
    ...blocDuDefi(rafraichir, signal),
    creer('p.quetes-explication', { texte: texte(ZONE, 'saison.renommee.explication') }),
    creer('p.quetes-explication', { texte: texte(ZONE, factionsPresentes().includes(factionDeLaSaison()) ? 'saison.explication' : 'saison.explication.absente', { faction: nomDeLaFaction(factionDeLaSaison()), jours: joursRestantsDeLaSaison() }) }),
    liste,
  );
  amenerALaVue(conteneur.querySelector('.carte-prete, .carte-verrouillee'));
}

declarerOnglet({
  id: 'saison',
  remplir: remplirLaSaison,
  evenements: ['saison_palier_reclame', 'saison_commencee', 'combat_gagne', 'attaque_terminee', 'donjon_termine', 'ville_prise', 'ville_tenue', 'ville_gardee', 'renommee_gagnee', 'couronnement', 'defi_de_roi_reclame', 'etoiles_gagnees'],
});
