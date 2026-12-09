// L'onglet Saison du panneau des quêtes : la faction mise en avant, les jours restants, les points, la renommée, le défi de
// roi (après le couronnement, V1 mission B5) et les paliers, chacun dans une carte (cartes.js, phase 7 mission Jorys 5).
// V3 (mission JB3) : le prochain palier, ce qui rapporte des points aujourd'hui, la bannière du dernier palier, et la couleur
// de la faction de la saison (variable --saison-couleur de la page : l'onglet et l'en-tête la prennent).

import { ecouter, texte } from '../noyau/noyau.js';
import { creer } from '../interface/interface.js';
import { factionsPresentes, nomDeLaFaction } from '../../guerre/guerre.js';
import { amenerALaVue, carteDeQuete, etatEcrit } from './cartes.js';
import { boutonDeCarte, declarerOnglet } from './panneauQuetes.js';
import { defiDuRoi, defisDuRoi, reclamerLeDefi } from './defisDeRoi.js';
import { renommee } from './renommee.js';
import { rangDuJoueur } from './rang.js';
import { factionDeLaSaison, joursRestantsDeLaSaison, paliersDeLaSaison, pointsDeSaison, reclamerPalierDeSaison, sourcesDePoints } from './saisons.js';
import { banniereDeLaFaction, couleurDeLaFaction } from './fenetreDeSaison.js';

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
    note: palier.banniere ? texte(ZONE, 'saison.banniere.palier', { faction: nomDeLaFaction(factionDeLaSaison()) }) : undefined,
  });
}

// Le défi de roi : sa carte, avec « Réclamer » quand il est fini (la couronne en pastille).
function actionsDuDefi(defi, rafraichir, signal) {
  if (defi.etat === 'recu') return [etatEcrit(texte(ZONE, 'route.reclame'))];
  if (defi.etat === 'pret') return [boutonDeCarte('carte-reclamer', texte(ZONE, 'route.reclamer'), () => reclamerLeDefi(defi.id), signal, rafraichir)];
  return [etatEcrit(texte(ZONE, 'defi.encore', { n: defi.cible - defi.avance }))];
}

// principal : le défi que montre aussi le bandeau du haut (defiDuRoi) ; sa carte garde l'id « defi ».
function carteDuDefi(defi, rafraichir, signal, principal = true) {
  return carteDeQuete({
    rang: texte(ZONE, 'defi.pastille'), titre: defi.titre, note: defi.note, fait: defi.avance, cible: defi.cible, recompense: defi.recompense,
    etat: { en_cours: 'en_cours', pret: 'prete', recu: 'recue' }[defi.etat], actions: actionsDuDefi(defi, rafraichir, signal), id: principal ? 'defi' : `defi-${defi.id}`,
  });
}

function blocDuDefi(rafraichir, signal) {
  // Les trois défis de la saison ensemble (V3-JB2), dans leur ordre.
  const defis = defisDuRoi();
  if (!defis.length) return [];
  const principal = defiDuRoi();
  return [
    creer('h3.jour-titre', { texte: texte(ZONE, 'defi.titre') }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'defi.explication') }),
    creer('ol.carte-liste', {}, defis.map((defi) => carteDuDefi(defi, rafraichir, signal, defi.id === principal?.id))),
  ];
}

// L'en-tête : la bannière de la faction, les points et le prochain palier.
function enTete() {
  const prochain = paliersDeLaSaison().find((palier) => palier.etat !== 'recu');
  const suite = prochain ? texte(ZONE, 'saison.prochain', { n: prochain.points, reste: Math.max(0, prochain.points - pointsDeSaison()) }) : texte(ZONE, 'saison.prochain.fini');
  return creer('div.fenetre-carte.saison-tete', {}, [
    banniereDeLaFaction(factionDeLaSaison()),
    creer('div', {}, [
      creer('p.route-puissance', { texte: texte(ZONE, 'saison.points', { n: pointsDeSaison() }) }),
      creer('p.saison-prochain', { texte: suite }),
    ]),
  ]);
}

// Ce qui rapporte des points aujourd'hui : une pastille par source (data saisons.points), plus la renommée.
function blocDesSources() {
  const pastilles = sourcesDePoints().map(({ nom, n }) => creer('li.fenetre-pastille', {}, [creer('span', { texte: texte(ZONE, `saison.gagne.${nom}`) }), creer('strong', { texte: `+${n}` })]));
  pastilles.push(creer('li.fenetre-pastille', {}, [creer('span', { texte: texte(ZONE, 'saison.gagne.renommee') }), creer('strong', { texte: '+1' })]));
  return [creer('h3.jour-titre', { texte: texte(ZONE, 'saison.gagner.titre') }), creer('ul.saison-sources', {}, pastilles)];
}

function remplirLaSaison(conteneur, rafraichir, signal) {
  const liste = creer('ol.carte-liste', {}, paliersDeLaSaison().map((palier) => carteDuPalier(palier, rafraichir, signal)));
  conteneur.replaceChildren(
    enTete(),
    creer('p.route-puissance', { texte: texte(ZONE, 'saison.renommee', { n: renommee(), rang: rangDuJoueur().nom }) }),
    ...blocDuDefi(rafraichir, signal),
    creer('p.quetes-explication', { texte: texte(ZONE, 'saison.renommee.explication') }),
    creer('p.quetes-explication', { texte: texte(ZONE, factionsPresentes().includes(factionDeLaSaison()) ? 'saison.explication' : 'saison.explication.absente', { faction: nomDeLaFaction(factionDeLaSaison()), jours: joursRestantsDeLaSaison() }) }),
    ...blocDesSources(),
    liste,
  );
  amenerALaVue(conteneur.querySelector('.carte-prete, .carte-verrouillee'));
}

// La couleur de la faction de la saison, posée sur la page : l'onglet Saison et ses fenêtres la prennent.
function poserLaCouleur() {
  document.documentElement.style.setProperty('--saison-couleur', couleurDeLaFaction(factionDeLaSaison()));
}
ecouter('partie_chargee', poserLaCouleur);
ecouter('saison_commencee', poserLaCouleur);

declarerOnglet({
  id: 'saison',
  remplir: remplirLaSaison,
  evenements: ['saison_palier_reclame', 'saison_commencee', 'quete_reclamee', 'commande_remplie', 'commande_speciale_remplie', 'batiment_ameliore', 'combat_gagne', 'attaque_terminee', 'donjon_termine', 'ville_prise', 'ville_tenue', 'ville_gardee', 'renommee_gagnee', 'couronnement', 'defi_de_roi_reclame', 'etoiles_gagnees'],
});
