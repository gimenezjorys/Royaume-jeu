// Alerte d'attaque, rapport de combat et notifications (phase 4, document §3.5 et §5). Tout vient des événements de la
// guerre (attaque_annoncee, attaque_lancee, attaque_terminee) :
// - l'alerte (phase 7, mission Jorys 3) : un compteur en haut au centre, sous les ressources, qui ne couvre pas la ville
//   et laisse passer les taps. Orange dès l'annonce (temps avant la nuit, faction, quartier visé, bouton « Préparer » qui
//   ouvre les défenses), rouge pendant l'attaque (groupes encore en marche, à toucher pour les intercepter) ; il
//   disparaît à la fin. Il est posé une fois puis caché et remis à jour, jamais retiré (on cache, on ne retire pas : un
//   doigt peut être sur « Préparer » quand l'attaque commence) ;
// - le rapport de combat : une fenêtre à la fin de chaque attaque (issue, groupes arrêtés par le joueur, par les défenses
//   ou passés, force restante contre défense, détail des défenses, butin ou vol, et un conseil après une défaite) ; si un
//   combat est encore à l'écran, il attend que le joueur ferme son résultat (combatALEcran, combat_oublie de la guerre) ;
//   les nuits passées hors ligne sont racontées dans la fenêtre « Pendant ton absence » (phase 7, mission Paulin 3) ;
// - les notifications du navigateur, quand le jeu est caché et qu'elles sont autorisées (et pas coupées par le joueur) :
//   attaque annoncée, attaque perdue, expédition revenue ; montrées par le noyau (montrerUneNotification), par le
//   service worker quand il est là. L'autorisation vient avec les notifications jeu fermé (phase 7, Paulin 4 :
//   src/socle/interface/notifications.js).
// Réglages : data/socle/interface/equilibrage.json, clé alerte. Textes : data/socle/interface/textes.fr.json.

import { ecouter, estNuit, lireDonnees, secondesAvantChangement, surChaqueTic, texte } from '../noyau/noyau.js';
import { PANNEAU_DES_DEFENSES, combatALEcran, detailDeLaDefense, groupesDeLAttaque, nomDeLaCible, nomDeLaFaction } from '../../guerre/guerre.js';
import { benedictionDeLaNuit, ligneDeLaBenediction } from '../../ville/ville.js';
import { creer } from './elements.js';
import { listeDeRessources, nombre } from './nombres.js';
import { imageDe } from '../effets/effets.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';
import { loinDeLaVille, ouvrirVueVille } from '../rendu/rendu.js';
import { montrerUneNotification } from '../noyau/noyau.js';

const ZONE = 'socle/interface';
const RAPPORT = 'rapport_de_combat';
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

let bandeau = null; // { element, ligne, preparer, plan, enCours } : posé à la première annonce, caché entre deux attaques
let arretDuCompte = null;
let rapportEnAttente = null; // le résultat d'une attaque finie pendant qu'un combat était à l'écran

function reglages() {
  return lireDonnees(ZONE).alerte;
}

function nomDuType(plan) {
  return texte('guerre', `type.attaque.${plan.origine || plan.type}`);
}

// ----- Notifications -----

function notifier(cle, variables) {
  if (document.hidden) montrerUneNotification(texte(ZONE, cle, variables), cle);
}

// ----- Compteur d'alerte -----

function cacherLeBandeau() {
  arretDuCompte?.();
  arretDuCompte = null;
  if (!bandeau) return;
  bandeau.element.hidden = true;
  bandeau.plan = null;
  bandeau.enCours = false;
}

function bouton(classe, cle, auTap) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: texte(ZONE, cle) });
  surTap(element, auTap);
  return element;
}

// Avant la nuit : le temps qui reste ; la nuit tombée, avant l'attaque : ils arrivent ; pendant l'attaque : les groupes
// encore en marche.
function texteDuBandeau(plan, enCours) {
  const variables = { type: nomDuType(plan), faction: nomDeLaFaction(plan.faction), cible: nomDeLaCible(plan), s: Math.ceil(secondesAvantChangement()) };
  if (!enCours) return texte(ZONE, estNuit() ? 'alerte.imminente' : 'alerte.annonce', variables);
  const n = groupesDeLAttaque().filter((groupe) => groupe.etat === 'marche').length;
  return texte(ZONE, n > 1 ? 'alerte.enCours.plusieurs' : 'alerte.enCours.un', { ...variables, n });
}

function leBandeau() {
  if (bandeau) return bandeau;
  const ligne = creer('p.alerte-texte');
  const preparer = bouton('alerte-bouton', 'alerte.preparer', () => ouvrirPanneau(PANNEAU_DES_DEFENSES));
  // « Rentrer » : loin de la ville (carte du monde, pièce, ville gardée), un toucher y ramène tout de suite.
  const rentrer = bouton('alerte-bouton.alerte-rentrer', 'alerte.rentrer', () => { ouvrirVueVille(); rentrer.hidden = true; });
  // V2 FIN : la cloche peinte (planche icones-boutons, registre icone-cloche) sonne devant la phrase, quand elle est au registre.
  const chemin = imageDe('icone-cloche');
  const cloche = chemin ? creer('img.alerte-cloche', { src: new URL(chemin, RACINE_DU_DEPOT).href, alt: '' }) : null;
  const element = creer('div.alerte', { role: 'status', hidden: true }, [cloche, ligne, rentrer, preparer]);
  document.getElementById('interface').append(element);
  bandeau = { element, ligne, preparer, rentrer, plan: null, enCours: false };
  return bandeau;
}

// Orange à l'annonce, avec « Préparer » ; rouge pendant l'attaque, sans lui (caché).
function montrerLeBandeau(plan, enCours) {
  if (!plan) return;
  cacherLeBandeau();
  const { element, ligne, preparer, rentrer } = leBandeau();
  Object.assign(bandeau, { plan, enCours });
  element.classList.toggle('alerte-en-cours', enCours);
  preparer.hidden = enCours;
  rentrer.hidden = !loinDeLaVille();
  ligne.textContent = texteDuBandeau(plan, enCours);
  element.hidden = false;
  let depuis = 0;
  arretDuCompte = surChaqueTic((secondes) => {
    depuis += secondes;
    rentrer.hidden = !loinDeLaVille();
    if (depuis < reglages().rafraichissementSecondes) return;
    depuis = 0;
    ligne.textContent = texteDuBandeau(plan, enCours);
  });
}

// ----- Rapport de combat -----

// Le butin ou le vol : la liste commune des ressources (nombres.js : au-delà de six, les trois plus grosses et « et N
// autres », B14), ou la phrase « rien » quand il n'y a rien.
function blocDuLot(lot, cleDuRien) {
  const liste = listeDeRessources(lot);
  return liste.children.length ? liste : creer('p', { texte: texte(ZONE, cleDuRien) });
}

// Ce qui a fait la défense : chaque défense de la guerre contre cette faction, puis le reste (le quartier, les héros au
// repos, le temple, les villes militaires…). La bénédiction du temple (V3-PA6) a sa ligne à elle.
function detailDeLaDefenseVue(resultat) {
  const detail = detailDeLaDefense(resultat.faction);
  const benediction = benedictionDeLaNuit(resultat.jour);
  const reste = resultat.defense - detail.reduce((total, d) => total + d.valeur, 0) - benediction;
  // Deux défenses du même nom font une seule ligne (B14 : cinq lignes « Défense de la branche Centre » identiques).
  const parNom = new Map();
  for (const d of detail) parNom.set(d.nom, (parNom.get(d.nom) ?? 0) + d.valeur);
  const lignes = [...parNom].map(([nom, n]) => creer('li', { texte: texte(ZONE, 'rapport.combat.part', { nom, n: nombre(n) }) }));
  if (benediction > 0) lignes.push(creer('li', { texte: ligneDeLaBenediction(resultat.jour) }));
  if (reste > 0) lignes.push(creer('li', { texte: texte(ZONE, 'rapport.combat.reste', { n: nombre(reste) }) }));
  return creer('ul.combat-detail', {}, lignes);
}

// Ce que sont devenus les groupes de l'attaque : arrêtés par le joueur, par les défenses, ou passés. null sans groupes.
function ligneDesGroupes(resultat) {
  const groupes = resultat.groupes || [];
  if (!groupes.length) return null;
  const compte = (test) => groupes.filter(test).length;
  const variables = { toi: compte((g) => g.par === 'joueur'), defenses: compte((g) => g.par === 'defenses'), passes: compte((g) => g.etat === 'arrive') };
  return creer('p.combat-groupes', { texte: texte(ZONE, 'rapport.combat.groupes', variables) });
}

// Le conseil de la guerre après une défaite (ce qui aiderait le plus la prochaine fois), ou null.
function ligneDuConseil(resultat) {
  if (!resultat.conseil) return null;
  return creer('p.combat-conseil', { texte: texte(ZONE, 'rapport.combat.conseil', { conseil: texte('guerre', resultat.conseil.cle, resultat.conseil.variables) }) });
}

// Les rapports sont des fenêtres qui attendent une réponse : « Compris », ou toucher à côté.
function boutonCompris(signal) {
  const ok = creer('button.bouton.combat-ok', { type: 'button', texte: texte(ZONE, 'rapport.combat.ok'), 'data-reponse': true });
  surTap(ok, fermerPanneau, signal);
  return ok;
}

// Le rapport en trois lignes de la guerre (V3-JA2, A22 : resultat.lignes), plus la bénédiction du temple si elle a
// compté ; null pour un résultat sans lignes (ancienne forme) : le détail chiffré reste alors.
function resumeDeLaNuit(resultat) {
  if (!resultat.lignes?.length) return null;
  const lignes = resultat.lignes.map((ligne) => creer('li', { texte: ligne }));
  if (benedictionDeLaNuit(resultat.jour) > 0) lignes.push(creer('li', { texte: ligneDeLaBenediction(resultat.jour) }));
  return [creer('ul.combat-detail', {}, lignes)];
}

function monterLeRapport({ resultat }, signal) {
  const victoire = resultat.issue === 'victoire';
  const resume = resumeDeLaNuit(resultat);
  const lot = victoire ? resultat.butin : resultat.vol;
  const ok = boutonCompris(signal);
  // rapport-carte, pas combat-carte : ce nom est celui des cartes des combattants (guerre.css), en deux colonnes.
  return creer(`div.absence-carte.rapport-carte${victoire ? '.combat-victoire' : '.combat-defaite'}`, {}, [
    creer('h2.absence-titre', { texte: texte(ZONE, victoire ? 'rapport.combat.victoire' : 'rapport.combat.defaite') }),
    creer('p.combat-qui', { texte: texte(ZONE, 'rapport.combat.qui', { type: nomDuType(resultat), faction: nomDeLaFaction(resultat.faction), cible: nomDeLaCible(resultat) }) }),
    ...(resume ?? [
      ligneDesGroupes(resultat),
      creer('p.combat-forces', { texte: texte(ZONE, 'rapport.combat.forces', { force: resultat.force, total: resultat.forceTotale ?? resultat.force, defense: resultat.defense }) }),
      detailDeLaDefenseVue(resultat),
    ]),
    creer('p.combat-sous-titre', { texte: texte(ZONE, victoire ? 'rapport.combat.butin' : 'rapport.combat.vol') }),
    blocDuLot(lot, victoire ? 'rapport.combat.butin.rien' : 'rapport.combat.vol.rien'),
    ligneDuConseil(resultat),
    ok,
  ]);
}

// ----- Branchement -----

function surLAnnonce(plan) {
  montrerLeBandeau(plan, false);
  notifier('notification.annonce', { type: nomDuType(plan), faction: nomDeLaFaction(plan.faction), cible: nomDeLaCible(plan) });
}

// Une attaque finie pendant qu'un combat est à l'écran (une interception jouée jusqu'au matin) : son rapport attend que le
// joueur ferme le résultat du combat (combat_oublie), au lieu de s'ouvrir par-dessus.
// Un seul rapport à la fois : celui d'une nuit pas encore lu est remplacé par le nouveau (V2 T3 : en Temps ×60, ou une
// nuit passée jeu ouvert sans le lire, ils s'empilaient).
function ouvrirLeRapport(resultat) {
  fermerPanneau(RAPPORT);
  ouvrirPanneau(RAPPORT, { resultat });
}

function surLaFin(resultat) {
  if (resultat.horsLigne) return;
  cacherLeBandeau();
  if (combatALEcran()) rapportEnAttente = resultat;
  else ouvrirLeRapport(resultat);
  if (resultat.issue !== 'victoire') notifier('notification.defaite', { faction: nomDeLaFaction(resultat.faction) });
}

function apresLeCombat() {
  if (!rapportEnAttente) return;
  const resultat = rapportEnAttente;
  rapportEnAttente = null;
  ouvrirLeRapport(resultat);
}

// À appeler une fois, au démarrage.
export function brancherLAlerte() {
  declarerPanneau(RAPPORT, monterLeRapport);
  ecouter('attaque_annoncee', surLAnnonce);
  ecouter('attaque_lancee', (plan) => montrerLeBandeau(plan, true));
  ecouter('groupe_arrete', () => { if (bandeau?.enCours) montrerLeBandeau(bandeau.plan, true); });
  ecouter('attaque_terminee', surLaFin);
  ecouter('combat_oublie', apresLeCombat);
  ecouter('partie_chargee', () => { rapportEnAttente = null; cacherLeBandeau(); });
}
