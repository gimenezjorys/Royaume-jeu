// La diplomatie en trois gestes (V1, mission B6 ; conception §12.12). Trois relations, pas une de plus : « guerre » (par
// défaut), « treve » (avec le seigneur encore debout d'une contrée ouverte) et « alliance » (avec un voisin).
// Trêve : un tribut par jour de jeu (le premier à la signature), une durée maximale ; sa faction n'attaque plus la nuit
// (si tous les seigneurs debout et ouverts de cette faction sont en trêve), ni ses villages ni sa place forte ne
// s'attaquent. Alliance : on n'attaque plus ce voisin ; une fois par jour, l'un de ses héros rejoint un combat.
// Rompre : un jour de délai, et la renommée de rupture perdue tout de suite. Une trêve finit seule à son terme, faute de
// tribut ou quand le seigneur tombe (sans perte de renommée).
// Réglages : data/guerre/equilibrage.json, clé diplomatie. État : etat.guerre.diplomatie (voir etat.js).
// Un seigneur a pour id celle de sa contrée ; un voisin, son pseudo. Événement émis : relation_changee.
// En partie commune : pas de trêve ni d'alliance avec un bot pour l'instant (refus avec une phrase).
// V2, mission M : l'alliance avec un vrai joueur est tenue par le serveur, des deux côtés (proposer, accepter, refuser,
// rompre : serveur/cloudflare/attaques.js). etat.guerre.diplomatie.enLigne en est le reflet, relu à chaque synchronisation
// (nouvelles_du_serveur) ; le serveur refuse toute attaque entre alliés. Une alliance d'avant avec un vrai joueur est
// proposée au serveur une fois (migrerLesAlliances). Événement émis en plus : alliances_changees.

import { changerLAlliance, ecouter, emettre, jeMene, jourDeJeu, numeroDuJour, partieCommune, texte } from '../socle/noyau/noyau.js';
import { nomDeRessource, payer, peutPayer } from '../socle/economie/economie.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { gagnerDeLaRenommee } from '../socle/progression/progression.js';
import { ZONE, donnees, partie } from './etat.js';
import { factionsPresentes } from './factions.js';
import { listeDesMembres } from './heros.js';
import { forceDuMembre } from './expeditions.js';
import { contreeOuverte, listeDesContrees } from './monde.js';
import { declarerContribution } from './nuits.js';
import { declarerUnRenfort } from './combat.js';
import { etatDeLaVille } from './villes.js';
import { estUnBot, voisinsDuMonde } from './voisins.js';

const CONFIRMATION_MS = 15000; // le temps pendant lequel « Confirmer la rupture » reste proposé
let aConfirmer = null; // { id, jusqua } : la rupture que le joueur vient de demander une première fois
let jourVu = 0;

function reglages() {
  return donnees().diplomatie;
}

function etat() {
  return partie().diplomatie;
}

function relations() {
  return etat().relations;
}

// ----- Qui est qui -----

function contreeDe(id) {
  return listeDesContrees().find((contree) => contree.id === id) || null;
}

function seigneurDebout(contree) {
  return !etatDeLaVille(contree.placeForte).prise;
}

// 'seigneur' pour l'id d'une contrée, 'voisin' pour un pseudo.
export function sorteDeLaRelation(id) {
  return contreeDe(id) ? 'seigneur' : 'voisin';
}

// « le seigneur des pillards » (minuscule : il se glisse dans une phrase) ; c'est la majuscule qui ouvre un titre.
export function nomDuSeigneur(idContree) {
  return contreeDe(idContree) ? texte(ZONE, `diplomatie.seigneur.${idContree}`) : '';
}

export function enTitre(mot) {
  return mot.charAt(0).toUpperCase() + mot.slice(1);
}

// Un tribut ou un lot dit en clair : « 150 or, 60 bois » (sans le « + » d'un gain).
export function texteDuTribut(lot) {
  return Object.entries(lot).map(([ressource, quantite]) => `${quantite} ${nomDeRessource(ressource).toLowerCase()}`).join(', ');
}

function nomDe(id) {
  return contreeDe(id) ? nomDuSeigneur(id) : id;
}

// ----- L'alliance tenue par le serveur (V2, mission M) -----

// Le reflet des alliances du serveur : { pseudo: { etat (signee, proposee), par } }.
function enLigne() {
  if (!etat().enLigne) etat().enLigne = {};
  return etat().enLigne;
}

// L'alliance du serveur avec ce royaume ({ etat, par }), ou null. Un bot et un seigneur n'en ont jamais.
export function allianceEnLigne(id) {
  return enLigne()[id] ?? null;
}

// Vrai pour un vrai joueur (ni un seigneur, ni un bot) : son alliance passe par le serveur.
function tenuParLeServeur(id) {
  return !contreeDe(id) && !estUnBot(id);
}

// Les alliances lues sur le serveur : le reflet est remplacé, et chaque changement est dit (une proposition reçue, une
// alliance signée ou rompue par l'autre).
function surLesNouvelles({ alliances }) {
  if (!Array.isArray(alliances) || !jeMene()) return;
  const avant = enLigne();
  const apres = Object.fromEntries(alliances.map((a) => [a.avec, { etat: a.etat, par: a.par }]));
  for (const [pseudo, a] of Object.entries(apres)) {
    const nom = pseudo.replace('#', '');
    if (a.etat === 'proposee' && a.par === pseudo && avant[pseudo]?.etat !== 'proposee') afficherMessage(ZONE, 'alliance.recue', { nom });
    if (a.etat === 'signee' && avant[pseudo]?.etat !== 'signee') afficherMessage(ZONE, 'diplomatie.signee.alliance', { nom });
  }
  for (const [pseudo, a] of Object.entries(avant)) {
    if (apres[pseudo]) continue;
    afficherMessage(ZONE, a.etat === 'signee' ? 'alliance.rompue' : a.par === pseudo ? 'alliance.retiree' : 'alliance.refusee', { nom: pseudo.replace('#', '') });
  }
  const change = JSON.stringify(avant) !== JSON.stringify(apres);
  etat().enLigne = apres;
  if (change) emettre('alliances_changees', { alliances: apres });
  migrerLesAlliances();
}

// Une partie d'avant la mission M : ses alliances avec de vrais joueurs ne vivaient que sur ce téléphone. Chacune est
// proposée au serveur (l'autre doit accepter : l'alliance a deux côtés), puis retirée d'ici. Une seule fois.
function migrerLesAlliances() {
  if (etat().migreEnLigne) return;
  etat().migreEnLigne = true;
  for (const [id, r] of Object.entries(relations())) {
    if (r.relation !== 'alliance' || !tenuParLeServeur(id)) continue;
    delete relations()[id];
    changerLAlliance('proposer', id).then((reponse) => { if (reponse.ok) poserLeReflet(reponse.alliances); });
  }
}

function poserLeReflet(alliances) {
  etat().enLigne = Object.fromEntries((alliances ?? []).map((a) => [a.avec, { etat: a.etat, par: a.par }]));
  emettre('alliances_changees', { alliances: etat().enLigne });
}

// Un geste d'alliance avec un vrai joueur : proposer, accepter, refuser (ou retirer sa proposition), rompre. Le serveur
// répond ; un refus est dit par une phrase. Renvoie une promesse de vrai si l'alliance a changé.
export async function changerLAllianceEnLigne(id, geste) {
  const reponse = await changerLAlliance(geste, id);
  const nom = id.replace('#', '');
  if (!reponse.ok) {
    afficherMessage(ZONE, texte(ZONE, `alliance.refus.${reponse.raison}`) === `alliance.refus.${reponse.raison}` ? 'alliance.refus.serveur' : `alliance.refus.${reponse.raison}`, { nom });
    return false;
  }
  poserLeReflet(reponse.alliances);
  const signee = allianceEnLigne(id)?.etat === 'signee';
  afficherMessage(ZONE, geste === 'rompre' ? 'alliance.rompue_par_moi' : geste === 'refuser' ? 'alliance.refusee_par_moi' : signee ? 'diplomatie.signee.alliance' : 'alliance.proposee', { nom, renommee: renommeeDeLaRupture('alliance') });
  return true;
}

// ----- La relation -----

// 'guerre', 'treve' ou 'alliance'. Un seigneur tombé n'a plus de relation : c'est la guerre (la trêve est effacée au prochain jour).
export function relationAvec(id) {
  if (allianceEnLigne(id)?.etat === 'signee') return 'alliance';
  const relation = relations()[id];
  if (!relation) return 'guerre';
  const contree = contreeDe(id);
  return contree && !seigneurDebout(contree) ? 'guerre' : relation.relation;
}

// Le tribut d'un jour pour ce seigneur : un lot { ressource: nombre }.
export function tributDuSeigneur(idContree) {
  return reglages().treve.tributParJour[idContree] || {};
}

function renommeeDeLaRupture(relation) {
  return reglages().rupture.renommee[relation] || 0;
}

// Les jours de jeu avant la fin de la trêve, ou null (pas de trêve).
export function joursDeTreveRestants(id) {
  const r = relations()[id];
  return r?.relation === 'treve' ? Math.max(0, r.fin - jourDeJeu()) : null;
}

// Pourquoi on ne peut pas signer cette relation : 'commune', 'inconnu', 'ferme', 'tombe', 'deja', 'ressources', ou null.
export function raisonDeNePasChangerLaRelation(id, relation) {
  if (partieCommune()) return 'commune';
  if (relation === 'treve') {
    const contree = contreeDe(id);
    if (!contree) return 'inconnu';
    if (!seigneurDebout(contree)) return 'tombe';
    if (!contreeOuverte(contree.id)) return 'ferme';
    if (relationAvec(id) !== 'guerre') return 'deja';
    return peutPayer(tributDuSeigneur(id)) ? null : 'ressources';
  }
  if (relation === 'alliance') {
    if (contreeDe(id) || !voisinsDuMonde().some((voisin) => voisin.pseudo === id)) return 'inconnu';
    return relationAvec(id) === 'guerre' ? null : 'deja';
  }
  return 'inconnu';
}

function changer(id, relation, depuis = jourDeJeu()) {
  if (relation === 'guerre') delete relations()[id];
  else relations()[id] = { relation, depuis, dernierTribut: depuis, fin: relation === 'treve' ? depuis + reglages().treve.dureeMaxJours : null, rompt: null };
  emettre('relation_changee', { id, relation });
}

function signer(id, relation) {
  const raison = raisonDeNePasChangerLaRelation(id, relation);
  if (raison) {
    afficherMessage(ZONE, `diplomatie.refus.${raison}`, { lot: texteDuTribut(tributDuSeigneur(id)) });
    return false;
  }
  if (relation === 'treve') {
    const tribut = tributDuSeigneur(id);
    payer(tribut);
    changer(id, 'treve');
    renoncerAuxAttaquesAnnoncees();
    afficherMessage(ZONE, 'diplomatie.signee.treve', { nom: nomDe(id), lot: texteDuTribut(tribut) });
  } else {
    changer(id, 'alliance');
    afficherMessage(ZONE, 'diplomatie.signee.alliance', { nom: nomDe(id) });
  }
  return true;
}

// Rompre : l'effet vient dans delaiJours jours de jeu, la renommée part tout de suite. Renvoie faux s'il n'y a rien à rompre.
function rompre(id) {
  const r = relations()[id];
  if (!r || r.rompt) return false;
  const { delaiJours } = reglages().rupture;
  const renommee = renommeeDeLaRupture(r.relation);
  r.rompt = jourDeJeu() + delaiJours;
  gagnerDeLaRenommee(-renommee, 'rupture');
  afficherMessage(ZONE, 'diplomatie.rupture.annoncee', { nom: nomDe(id), jours: delaiJours, renommee });
  return true;
}

// Change la relation : 'treve' (seigneur) ou 'alliance' (voisin) la signe ; 'guerre' la rompt (avec son délai). Un refus est
// dit par une phrase. Renvoie vrai si quelque chose a changé.
export function changerLaRelation(id, relation) {
  if (tenuParLeServeur(id)) {
    const actuelle = allianceEnLigne(id);
    changerLAllianceEnLigne(id, relation === 'guerre' ? (actuelle?.etat === 'signee' ? 'rompre' : 'refuser') : actuelle?.par === id ? 'accepter' : 'proposer');
    return true;
  }
  if (!jeMene()) return false;
  return relation === 'guerre' ? rompre(id) : signer(id, relation);
}

// ----- Les jours qui passent -----

function fois(lot, n) {
  return Object.fromEntries(Object.entries(lot).map(([ressource, quantite]) => [ressource, quantite * n]));
}

function finir(id, cle) {
  delete relations()[id];
  emettre('relation_changee', { id, relation: 'guerre' });
  if (cle) afficherMessage(ZONE, cle, { nom: nomDe(id) });
}

// Une trêve paie chaque jour de jeu écoulé (jusqu'à son dernier jour), puis finit à son terme ou à la rupture.
function avancer(id, r, jour) {
  const contree = contreeDe(id);
  if (contree && !seigneurDebout(contree)) return finir(id, null);
  if (r.relation === 'treve') {
    const borne = Math.min(jour, r.fin - 1, r.rompt ? r.rompt - 1 : Infinity);
    const tribut = tributDuSeigneur(id);
    let jours = 0;
    while (r.dernierTribut < borne) {
      if (!payer(tribut)) return finir(id, 'diplomatie.treve.impayee');
      r.dernierTribut += 1;
      jours += 1;
    }
    if (jours) afficherMessage(ZONE, 'diplomatie.tribut', { nom: nomDe(id), lot: texteDuTribut(fois(tribut, jours)) });
  }
  if (r.rompt && jour >= r.rompt) return finir(id, 'diplomatie.rupture.faite');
  if (r.relation === 'treve' && jour >= r.fin) return finir(id, 'diplomatie.treve.terme');
  return undefined;
}

// À chaque nouveau jour de jeu (et au chargement), là où la partie avance.
function verifier() {
  if (!jeMene()) return;
  const jour = jourDeJeu();
  if (jour === jourVu) return;
  jourVu = jour;
  for (const [id, r] of Object.entries(relations())) avancer(id, r, jour);
}

// ----- Ce que la diplomatie change ailleurs -----

// Une faction n'attaque pas la nuit quand tous les seigneurs debout de ses contrées ouvertes sont en trêve avec nous.
export function factionEnTreve(faction) {
  const seigneurs = listeDesContrees().filter((contree) => contree.faction === faction && seigneurDebout(contree) && contreeOuverte(contree.id));
  return seigneurs.length > 0 && seigneurs.every((contree) => relationAvec(contree.id) === 'treve');
}

// Faux quand toutes les factions qui pourraient attaquer cette nuit sont en trêve : il n'y a pas d'attaque.
function attaquePermise() {
  const candidates = factionsPresentes().filter((faction) => faction in donnees().attaques.chancesDesFactions);
  return !(candidates.length && candidates.every(factionEnTreve));
}

// Une attaque déjà annoncée par une faction qui vient de signer la trêve n'a plus lieu.
function renoncerAuxAttaquesAnnoncees() {
  const nuits = partie().nuits;
  if (nuits.annoncee && factionEnTreve(nuits.annoncee.faction)) nuits.annoncee = null;
}

// Le seigneur d'une contrée est en trêve avec nous (ses villages et sa place forte ne s'attaquent pas).
export function seigneurEnTreve(idContree) {
  return relationAvec(idContree) === 'treve';
}

// ----- Le héros prêté par un allié -----

function meilleurHeros() {
  return listeDesMembres().filter((m) => m?.genre === 'heros').sort((a, b) => forceDuMembre(b.uid) - forceDuMembre(a.uid))[0] || null;
}

// L'unité d'un héros prêté : l'allure de notre héros le plus fort, une part de ses statistiques, le nom d'un héros de l'allié.
function uniteDuHerosPrete(allie) {
  const base = meilleurHeros();
  if (!base) return null;
  const facteur = reglages().alliance.pretFacteur;
  const s = base.statistiques;
  const vieMax = Math.round(s.vie * facteur * donnees().combat.vieEnCombat);
  const heros = voisinsDuMonde().find((voisin) => voisin.pseudo === allie)?.copie?.heros?.[0];
  return {
    cote: 'equipe', cle: `allie:${allie}`, uid: `allie:${allie}`, nom: heros?.nom || texte(ZONE, 'diplomatie.pret.heros', { allie }), image: base.image, portrait: base.portrait,
    vieMax, vie: vieMax, attaque: s.attaque * facteur, defense: s.defense * facteur, vitesse: s.vitesse,
    capacite: base.capacite, rechargeDeFiche: base.recharge, esprit: (s.esprit || 0) * facteur, ultime: base.ultime, attente: Math.random() / s.vitesse,
  };
}

// Un renfort pour ce combat : une fois par jour (du calendrier), un héros de l'un de nos alliés. Appelé au début de chaque combat.
function renfortDuJour(sorte) {
  if (!jeMene() || reglages().sansPret.includes(sorte) || etat().pret === numeroDuJour()) return [];
  const allie = [...Object.keys(enLigne()), ...Object.keys(relations())].find((id) => sorteDeLaRelation(id) === 'voisin' && relationAvec(id) === 'alliance');
  const unite = allie && uniteDuHerosPrete(allie);
  if (!unite) return [];
  etat().pret = numeroDuJour();
  afficherMessage(ZONE, 'diplomatie.pret', { allie, heros: unite.nom });
  return [unite];
}

// ----- Dans la fenêtre d'un lieu -----

function jours(n) {
  return texte(ZONE, 'diplomatie.jours', { n });
}

// Le bloc de diplomatie d'un lieu (place forte, voisin) : { etat, lignes, action } à poser dans le bloc de la fenêtre du lieu
// (declarerBlocDeLieu). rouvrir() rouvre la fenêtre de ce lieu : la rupture se confirme en un second toucher.
// id : l'id de la contrée du seigneur ou le pseudo du voisin.
export function blocDeDiplomatie(id, rouvrir) {
  if (tenuParLeServeur(id)) return blocDeLAllianceEnLigne(id, rouvrir);
  const relation = relationAvec(id);
  const r = relations()[id];
  const seigneur = sorteDeLaRelation(id) === 'seigneur';
  const lignes = [];
  if (seigneur) lignes.push({ libelle: texte(ZONE, 'diplomatie.ligne.tribut'), valeur: texteDuTribut(tributDuSeigneur(id)) });
  if (relation === 'treve') lignes.push({ libelle: texte(ZONE, 'diplomatie.ligne.fin'), valeur: jours(joursDeTreveRestants(id)) });
  if (relation === 'alliance') lignes.push({ libelle: texte(ZONE, 'diplomatie.ligne.pret'), valeur: texte(ZONE, etat().pret === numeroDuJour() ? 'diplomatie.pret.fait' : 'diplomatie.pret.libre') });
  const enConfirmation = relation !== 'guerre' && aConfirmer?.id === id && aConfirmer.jusqua > Date.now();
  if (enConfirmation) lignes.push({ libelle: texte(ZONE, 'diplomatie.ligne.avertissement'), valeur: texte(ZONE, 'diplomatie.avertissement', { jours: reglages().rupture.delaiJours, renommee: renommeeDeLaRupture(relation) }) });
  const etatDuLieu = r?.rompt && relation !== 'guerre' ? texte(ZONE, 'diplomatie.etat.rupture', { jours: Math.max(0, r.rompt - jourDeJeu()) }) : texte(ZONE, `diplomatie.etat.${relation}`);
  return { etat: etatDuLieu, lignes, action: actionDeDiplomatie(id, relation, Boolean(r?.rompt), enConfirmation, seigneur, rouvrir) };
}

// Le bloc d'un vrai joueur : rien, proposée par moi (retirer), proposée par lui (accepter ou refuser), signée (rompre,
// en deux touchers, avec le coût en renommée). { etat, lignes, action, actions }.
function blocDeLAllianceEnLigne(id, rouvrir) {
  const alliance = allianceEnLigne(id);
  const geste = (cle, nom) => ({ texte: texte(ZONE, cle), faire: () => changerLAllianceEnLigne(id, nom).then(() => rouvrir?.()) });
  if (!alliance) return { etat: texte(ZONE, 'diplomatie.etat.guerre'), lignes: [], action: geste('diplomatie.proposer.alliance', 'proposer'), actions: [geste('diplomatie.proposer.alliance', 'proposer')] };
  if (alliance.etat === 'proposee' && alliance.par === id) {
    const actions = [geste('alliance.accepter', 'accepter'), geste('alliance.refuser', 'refuser')];
    return { etat: texte(ZONE, 'alliance.etat.recue'), lignes: [], action: actions[0], actions };
  }
  if (alliance.etat === 'proposee') return { etat: texte(ZONE, 'alliance.etat.envoyee'), lignes: [], action: geste('alliance.retirer', 'refuser'), actions: [geste('alliance.retirer', 'refuser')] };
  const enConfirmation = aConfirmer?.id === id && aConfirmer.jusqua > Date.now();
  const lignes = enConfirmation ? [{ libelle: texte(ZONE, 'diplomatie.ligne.avertissement'), valeur: texte(ZONE, 'alliance.avertissement', { renommee: renommeeDeLaRupture('alliance') }) }] : [];
  const action = enConfirmation
    ? { texte: texte(ZONE, 'diplomatie.confirmer'), faire: () => { aConfirmer = null; changerLAllianceEnLigne(id, 'rompre').then(() => rouvrir?.()); } }
    : { texte: texte(ZONE, 'diplomatie.rompre.alliance'), faire: () => { aConfirmer = { id, jusqua: Date.now() + CONFIRMATION_MS }; rouvrir?.(); } };
  return { etat: texte(ZONE, 'diplomatie.etat.alliance'), lignes, action, actions: [action] };
}

function actionDeDiplomatie(id, relation, rompt, enConfirmation, seigneur, rouvrir) {
  if (relation === 'guerre') {
    const geste = seigneur ? 'treve' : 'alliance';
    return { texte: texte(ZONE, `diplomatie.proposer.${geste}`), faire: () => changerLaRelation(id, geste) };
  }
  if (rompt) return null;
  if (enConfirmation) return { texte: texte(ZONE, 'diplomatie.confirmer'), faire: () => { aConfirmer = null; changerLaRelation(id, 'guerre'); } };
  return { texte: texte(ZONE, `diplomatie.rompre.${relation}`), faire: () => { aConfirmer = { id, jusqua: Date.now() + CONFIRMATION_MS }; rouvrir?.(); } };
}

export function brancherLaDiplomatie(surChaqueTic) {
  surChaqueTic(verifier);
  ecouter('partie_chargee', () => { jourVu = 0; aConfirmer = null; verifier(); });
  ecouter('nouvelles_du_serveur', surLesNouvelles);
  declarerContribution('chanceDeLaFaction', (faction, chance) => (factionEnTreve(faction) ? 0 : chance));
  declarerContribution('attaquePermise', attaquePermise);
  declarerUnRenfort(renfortDuJour);
}
