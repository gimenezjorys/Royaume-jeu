// L'onglet « Jour » du panneau des quêtes : la série, le calendrier sur 7 jours et les 3 quêtes du jour.
// Phase 7 (mission Jorys 5) : le calendrier est une rangée de 7 cases avec la récompense de chaque jour en icônes, le
// jour en cours mis en avant ; chaque quête est une carte (cartes.js) avec « Réclamer », « Changer » et « Montrer ».
// Phase 8 (mission Jorys 6) : la carte d'une quête montre aussi son accélérateur rare ; les cases du calendrier servent
// aussi à la fenêtre du calendrier qui s'ouvre seule au premier lancement d'un nouveau jour (fenetres.js).

import { decouperDuree, lireDonnees, partieDe, tempsAvantJourSuivant, texte } from '../noyau/noyau.js';
import { creer } from '../interface/interface.js';
import { barreDeProgression, carteDeQuete, etatEcrit, lotEnIcones } from './cartes.js';
import { cibleAMontrer, iconeDe, montrer } from './montrer.js';
import { boutonDeCarte, declarerOnglet } from './panneauQuetes.js';
import { changementsRestants, coffreDuJour, ficheDeQuete } from './quetes.js';
import { bonusDuJour, changerQueteDuJour, joursDuCalendrier, ouvrirCoffreDuJour, reclamerCalendrier, reclamerQueteDuJour, recompenseDeLaQueteDuJour } from './quotidien.js';

const ZONE = 'socle/progression';

// Texte accordé : pour n = 1, la clé « .un » si elle existe (« 1 jour », « 1 bâtiment »).
function texteAccorde(cle, n) {
  if (n === 1) {
    const singulier = texte(ZONE, `${cle}.un`);
    if (singulier !== `${cle}.un`) return singulier;
  }
  return texte(ZONE, cle, { n });
}

function partie() {
  return partieDe(ZONE);
}

function blocDeLaSerie() {
  const { serie } = partie();
  const { bouclierMax } = lireDonnees(ZONE).serie;
  return creer('div.fenetre-carte.jour-serie', {}, [
    creer('p.jour-serie-titre', { texte: texteAccorde('serie.titre', serie.jours) }),
    creer('p.jour-serie-detail', { texte: `${texte(ZONE, 'serie.boucliers', { n: serie.boucliers, max: bouclierMax })} · ${texte(ZONE, 'serie.bonus', { n: Math.round(bonusDuJour() * 100) })}` }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'serie.explication') }),
  ]);
}

// L'état d'une case dans les classes communes des fenêtres (V4-J6).
const ETAT_DU_JOUR = { pret: '.prete', recu: '.passee', ouvert: '.passee' };

// Les 7 cases du calendrier. Le jour en cours est celui qu'on peut réclamer, ou sinon le prochain.
export function casesDuCalendrier() {
  const jours = joursDuCalendrier();
  const pret = jours.find((jour) => jour.etat === 'pret');
  const suivant = jours.find((jour) => jour.etat === 'a_venir') || jours[0];
  const courant = pret || suivant;
  const cases = jours.map((jour) => creer(`li.fenetre-carte.calendrier-case.calendrier-${jour.etat}${ETAT_DU_JOUR[jour.etat] ?? ''}${jour === courant ? '.calendrier-courant' : ''}`, { 'data-jour': jour.jour }, [
    creer('span.calendrier-numero', { texte: texte(ZONE, 'calendrier.jour', { n: jour.jour }) }),
    lotEnIcones(jour.recompense),
    jour.etat === 'recu' ? creer('span.calendrier-marque', { texte: texte(ZONE, 'calendrier.recu') }) : null,
  ]));
  return { liste: creer('ol.calendrier-cases', {}, cases), pret, suivant };
}

function blocDuCalendrier(rafraichir, signal) {
  const { liste, pret, suivant } = casesDuCalendrier();
  const action = pret
    ? boutonDeCarte('carte-reclamer', texte(ZONE, 'calendrier.reclamer', { n: pret.jour }), reclamerCalendrier, signal, rafraichir)
    : creer('p.quetes-explication', { texte: texte(ZONE, 'calendrier.deja', { n: suivant.jour }) });
  return creer('div.jour-calendrier', {}, [creer('h3.jour-titre', { texte: texte(ZONE, 'calendrier.titre') }), liste, action]);
}

// Les actions d'une quête : « Réclamer » quand elle est finie ; sinon « Montrer » (sa cible) et « Changer » (s'il en
// reste un aujourd'hui) ; « Reçu » une fois réclamée.
function actionsDeLaQuete(quete, fiche, rang, rafraichir, signal) {
  if (quete.reclamee) return [etatEcrit(texte(ZONE, 'quete.reclamee'))];
  if (quete.fait >= quete.cible) return [boutonDeCarte('carte-reclamer', texte(ZONE, 'quete.reclamer'), () => reclamerQueteDuJour(rang), signal, rafraichir)];
  const cible = cibleAMontrer(fiche);
  return [
    cible ? boutonDeCarte('carte-montrer', texte(ZONE, 'quete.montrer'), () => montrer(cible), signal, () => {}) : null,
    changementsRestants() > 0 ? boutonDeCarte('carte-changer', texte(ZONE, 'quete.changer'), () => changerQueteDuJour(rang), signal, rafraichir) : null,
  ];
}

function carteDeLaQuete(quete, rang, rafraichir, signal) {
  const fiche = ficheDeQuete(quete.id);
  return carteDeQuete({
    icone: iconeDe(fiche) ?? lireDonnees(ZONE).carnets.icone, titre: texteAccorde(`quete.${quete.id}.objectif`, quete.cible), fait: quete.fait, cible: quete.cible,
    recompense: recompenseDeLaQueteDuJour(quete), etat: quete.reclamee ? 'recue' : quete.fait >= quete.cible ? 'prete' : 'en_cours',
    actions: actionsDeLaQuete(quete, fiche, rang, rafraichir, signal),
  });
}

function texteDuTempsRestant() {
  const { heures, minutes } = decouperDuree(tempsAvantJourSuivant());
  return heures > 0 ? texte(ZONE, 'duree.heures', { h: heures, m: minutes }) : texte(ZONE, 'duree.minutes', { m: Math.max(1, minutes) });
}

// Le coffre du jour (V3-JB2, P2) : une barre 0/3 au-dessus des quêtes, son lot, et « Ouvrir » quand les trois sont finies.
function blocDuCoffre(rafraichir, signal) {
  const coffre = coffreDuJour();
  const action = coffre.etat === 'pret'
    ? boutonDeCarte('carte-reclamer', texte(ZONE, 'coffre_du_jour.ouvrir'), ouvrirCoffreDuJour, signal, rafraichir)
    : etatEcrit(texte(ZONE, coffre.etat === 'ouvert' ? 'coffre_du_jour.ouvert' : 'coffre_du_jour.encore', { n: coffre.cible - coffre.faites }));
  return creer(`div.fenetre-carte.jour-coffre.jour-coffre-${coffre.etat}${ETAT_DU_JOUR[coffre.etat] ?? ''}`, {}, [
    creer('span.jour-coffre-nom', { texte: texte(ZONE, 'coffre_du_jour.titre') }),
    barreDeProgression(coffre.faites, coffre.cible),
    lotEnIcones(coffre.lot),
    action,
  ]);
}

function blocDesQuetes(rafraichir, signal) {
  const liste = creer('ol.carte-liste', {}, partie().quetes.liste.map((quete, rang) => carteDeLaQuete(quete, rang, rafraichir, signal)));
  return creer('div.jour-quetes', {}, [
    creer('h3.jour-titre', { texte: texte(ZONE, 'quete.titre') }),
    blocDuCoffre(rafraichir, signal),
    liste,
    creer('p.quetes-explication', { texte: texte(ZONE, 'quete.nouvelles', { temps: texteDuTempsRestant() }) }),
  ]);
}

function remplirLeJour(conteneur, rafraichir, signal) {
  conteneur.replaceChildren(blocDesQuetes(rafraichir, signal), blocDuCalendrier(rafraichir, signal), blocDeLaSerie());
}

declarerOnglet({
  id: 'jour',
  remplir: remplirLeJour,
  evenements: ['quete_terminee', 'quete_reclamee', 'calendrier_reclame', 'quotidien_renouvele', 'ressource_changee', 'recolte_faite', 'mise_en_vente', 'commande_remplie', 'batiment_ameliore', 'chantier_lance'],
}, { enPremier: true });
