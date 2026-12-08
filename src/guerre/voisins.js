// Les royaumes des autres (V1, mission A8 ; conception §12.12) : sur la carte du monde, des royaumes voisins. Ce sont les
// copies des royaumes de vrais joueurs (voisins() du noyau), complétées par des bots de son rang (tous des bots sans compte
// ou hors ligne). On attaque une copie : sa garnison est d'autant plus forte que la copie l'est (défenses et héros de
// garde) ; écran Préparer, étoiles. essaisParJour essais par jour et par voisin, le meilleur compte : le butin est créé
// d'après le stock exposé de la copie (rien n'est pris sur l'heure à l'autre joueur), la renommée suit les étoiles, et
// attaquer casse son propre bouclier. L'attaqué l'apprend à sa connexion (rapportsDAttaque) : il perd au plus perteMax de
// son stock exposé (piller : jamais un bâtiment, un niveau ni un héros), une seule fois par lecture, et reçoit un bouclier.
// En partie commune : pas de voisins pour l'instant (refus avec une phrase).
// Réglages : data/guerre/equilibrage.json, clé voisins (et les 3 fiches d'ennemis de la garnison).
// État : etat.guerre.voisins = { essais: { pseudo: { jour, faits, etoiles, stock } }, dernierRapport }.
// Événement émis : attaque_subie. La fiche du voisin est celle de l'interface (declarerBlocDeLieu('voisin'), mission P8).

import {
  attaquesEnLigne, commencerUneAttaque, ecouter, lireDonnees, emettre, envoyerMaCopie, etat as etatDuJeu, finirUneAttaque, jeMene, lireLeGrandLivre, maintenant, nomDuRoyaume, numeroDuJour, partieCommune,
  pseudoConnecte, rapportsDAttaque, rejeuDeLAttaque, texte, voisins as voisinsDuServeur,
} from '../socle/noyau/noyau.js';
import { encaisser, piller, volPossible } from '../socle/economie/economie.js';
import { afficherMessage, declarerTriche } from '../socle/interface/interface.js';
import { declarerLieuDuMonde, niveauDuBatiment, ouvrirSceneDeCombat } from '../socle/rendu/rendu.js';
import { gagnerDeLaRenommee, rangDuJoueur } from '../socle/progression/progression.js';
import { relationAvec } from './diplomatie.js';
import { ZONE, donnees, partie } from './etat.js';
import { forcePure, garnisonPure, partDesEtoilesPure } from './simulation.js';
import { niveauDe, valeurDuNiveau } from './batiments.js';
import { membre, statistiquesDuHeros } from './heros.js';
import { forceDuMembre, lotConnu, membresLibres, texteDuLot } from './expeditions.js';
import { combatEnCours, commencerCombatDeJoute, commencerCombatDeVoisin, declarerSuiteDuCombat } from './combat.js';
import { DEFENSES } from './defenses.js';
import { bouclierRestant, casserLeBouclier, poserUnBouclier } from './bouclier.js';

const SORTE = 'voisin';
let lus = []; // les voisins venus du serveur : [{ pseudo, rang, renommee, copie, bouclier, allie, guilde }]
let enLigne = false; // vrai si le serveur tient les attaques entre joueurs (GET /sante : attaques)

function reglages() {
  return donnees().voisins;
}

function etat() {
  return partie().voisins;
}

// ----- La copie de mon royaume -----

// Les héros au repos les plus forts gardent le royaume (gardeMax au plus).
function herosDeGarde() {
  const heros = new Set(partie().heros.map((h) => h.uid));
  return membresLibres().filter((uid) => heros.has(uid)).sort((a, b) => forceDuMembre(b) - forceDuMembre(a)).slice(0, reglages().gardeMax);
}

// L'instantané compact que les autres joueurs attaquent (forme dans docs/contrats/guerre.md) : { manoir, defenses:
// [{ id, niveau }], heros: [{ nom, niveau, force }], force, stock: { ressource: nombre exposé } }. Le rang et la renommée
// sont ajoutés par le noyau à l'envoi (envoyerMaCopie).
function forceDeGarde(uid) {
  return forcePure(donnees(), statistiquesDuHeros(uid));
}

export function copieDeMonRoyaume() {
  const defenses = DEFENSES.filter((id) => niveauDe(id) > 0).map((id) => ({ id, niveau: niveauDe(id) }));
  // V3-JA4 : niveau et force d'un héros de garde sont ceux où il combat (la salle d'armes) ; le serveur fait le même
  // calcul d'après la sauvegarde (statistiquesDuControle, serveur/cloudflare/attaques.js).
  const heros = herosDeGarde().map((uid) => ({ uid, nom: membre(uid).nom, niveau: membre(uid).niveau ?? 1, force: forceDeGarde(uid) }));
  const force = defenses.reduce((total, { id, niveau }) => total + valeurDuNiveau(id, niveau), 0) + heros.reduce((total, h) => total + h.force, 0);
  return { manoir: niveauDuBatiment('manoir') || 0, defenses, heros, force: Math.round(force), stock: volPossible(1), armee: armeeDAttaque(), batiments: niveauxDesBatiments(), nom: nomDuRoyaume() || '' };
}

// V2, mission M : qui part quand ce royaume attaque (les membres au repos les plus forts ; leurs statistiques, le serveur
// les calcule lui-même d'après la sauvegarde), et le niveau de chaque bâtiment (zone.id), pour qu'un autre joueur visite
// le village.
function armeeDAttaque() {
  return equipeDAttaque().map((uid) => ({ uid, genre: membre(uid).genre, id: membre(uid).id }));
}

function niveauxDesBatiments() {
  const niveaux = {};
  for (const zone of ['tycoon', 'ville', 'guerre']) {
    for (const [id, batiment] of Object.entries(etatDuJeu[zone]?.batiments ?? {})) if (batiment?.niveau > 0) niveaux[`${zone}.${id}`] = batiment.niveau;
  }
  return niveaux;
}

// ----- Les bots -----

// La copie d'un bot : celle de son rang (bots.parRang), plus ou moins forte selon sa variation.
function copieDuBot(numeroDuRang, variation) {
  const { parRang } = reglages().bots;
  const modele = parRang[Math.min(numeroDuRang, parRang.length - 1)];
  const niveau = (n) => Math.max(1, Math.round(n * variation));
  return {
    manoir: modele.manoir,
    defenses: DEFENSES.slice(0, modele.defenses.length).map((id, rang) => ({ id, niveau: niveau(modele.defenses[rang]) })),
    heros: modele.heros.map((n, rang) => ({ nom: texte(ZONE, `voisin.bot.heros.${rang + 1}`), niveau: niveau(n) })),
    force: Math.round(modele.force * variation),
    stock: Object.fromEntries(Object.entries(modele.stock).map(([id, n]) => [id, Math.round(n * variation)])),
  };
}

// Les bots du moment, du rang du joueur : les mêmes tant que le rang ne change pas. combien : ceux qu'il faut.
function bots(combien) {
  const { id, numero } = rangDuJoueur();
  const { variations, parRang } = reglages().bots;
  const { renommee } = parRang[Math.min(numero, parRang.length - 1)];
  return variations.slice(0, Math.max(0, combien)).map((variation, rang) => ({
    pseudo: texte(ZONE, `voisin.bot.${rang + 1}.nom`), rang: id, renommee: Math.round(renommee * variation), copie: copieDuBot(numero, variation), bot: true,
  }));
}

// Les voisins du moment : ceux du serveur, complétés par des bots (le nom que la carte et l'interface peuvent lire).
// [{ pseudo, rang, renommee, copie, bot }] ; vide en partie commune.
export function voisinsDuMonde() {
  const vrais = lus.filter((v) => v?.pseudo && v.copie).slice(0, reglages().nombre);
  if (partieCommune()) return vrais; // une partie commune attaque les vrais royaumes (V2, mission M), pas les bots
  return [...vrais, ...bots(reglages().nombre - vrais.length).filter((bot) => !vrais.some((v) => v.pseudo === bot.pseudo))];
}

// Les vrais royaumes ne sont proposés que si le serveur tient les attaques (sinon : les bots, comme sans compte).
async function lireLesVoisins() {
  try {
    enLigne = await attaquesEnLigne();
    lus = enLigne ? await voisinsDuServeur() : [];
  } catch {
    lus = []; // hors ligne : les bots
  }
}

// ----- Les essais du jour -----

// La fiche du jour de ce voisin (remise à neuf quand le jour change), créée si creer est vrai.
function essaisDuJour(pseudo, creer = false) {
  const jour = numeroDuJour();
  const fiche = etat().essais[pseudo];
  if (fiche?.jour === jour) return fiche;
  if (!creer) return { jour, faits: 0, etoiles: 0, stock: {} };
  for (const autre of Object.keys(etat().essais)) if (etat().essais[autre].jour !== jour) delete etat().essais[autre];
  return (etat().essais[pseudo] = { jour, faits: 0, etoiles: 0, stock: {} });
}

// Les essais qu'il reste aujourd'hui contre ce voisin ({ pseudo } ou son pseudo) ; 0 en partie commune.
export function essaisRestants(voisin) {
  const pseudo = voisin?.pseudo ?? voisin;
  if (!pseudo || partieCommune()) return 0;
  return Math.max(0, reglages().essaisParJour - essaisDuJour(pseudo).faits);
}

// ----- L'attaque d'une copie -----

// La copie à attaquer : celle du voisin connu, sinon celle qu'on nous donne, sinon (la Revanche contre un inconnu) un
// bot de son rang.
function copieDe(voisin) {
  return voisinsDuMonde().find((v) => v.pseudo === voisin.pseudo)?.copie ?? voisin.copie ?? copieDuBot(rangDuJoueur().numero, 1);
}

// La garnison qui défend une copie de cette force : la plus forte des garnisons qu'elle atteint, renforcée de ce qui dépasse.
function garnisonDe(copie) {
  return garnisonPure(donnees(), copie.force);
}

// L'équipe d'attaque : les membres au repos les plus forts.
function equipeDAttaque() {
  return [...membresLibres()].sort((a, b) => forceDuMembre(b) - forceDuMembre(a)).slice(0, donnees().expeditions.membresMax);
}

// Pourquoi on ne peut pas attaquer ce voisin : 'commune', 'alliance', 'bouclier', 'essais', 'combat', 'equipe', ou null.
// Pour un vrai royaume, le serveur a le dernier mot (essais du jour, protection des débutants) au moment d'attaquer.
export function raisonDeNePasAttaquerLaCopie(voisin) {
  if (!voisin?.pseudo) return 'essais';
  if (combatEnCours() && !combatEnCours().issue) return 'combat';
  if (estUnBot(voisin.pseudo)) {
    if (partieCommune()) return 'commune';
    if (essaisRestants(voisin) <= 0) return 'essais';
  } else {
    if (voisin.allie || relationAvec(voisin.pseudo) === 'alliance') return 'alliance'; // alliance signée (diplomatie.js, B6)
    if ((voisin.bouclier ?? 0) > maintenant() && !voisin.revanche) return 'bouclier';
  }
  return equipeDAttaque().length ? null : 'equipe';
}

// Attaque ce voisin ({ pseudo, copie }). Un bot : sa copie se joue ici, comme avant. Un vrai royaume (V2, mission M) : le
// serveur fige le combat (armée, garnison, graine), le jeu le joue, et seuls les gestes repartent. Un refus est dit par
// une phrase. revanche : l'id de l'attaque subie qu'on venge. Renvoie le combat (un bot), une promesse du combat, ou null.
export function attaquerLaCopie(voisin, { revanche = null } = {}) {
  const raison = raisonDeNePasAttaquerLaCopie({ ...voisin, revanche });
  if (raison) {
    afficherMessage(ZONE, `voisin.refus.${raison}`, { nom: voisin?.pseudo ?? '', n: reglages().essaisParJour });
    return null;
  }
  return estUnBot(voisin.pseudo) ? attaquerLeBot(voisin) : attaquerUnJoueur(voisin.pseudo, revanche);
}

function attaquerLeBot(voisin) {
  const copie = copieDe(voisin);
  const { groupes, facteur } = garnisonDe(copie);
  const combat = commencerCombatDeVoisin(reglages().etapeDuCombat, equipeDAttaque(), groupes, voisin.pseudo, facteur);
  if (!combat) return null;
  const fiche = essaisDuJour(voisin.pseudo, true);
  fiche.faits += 1;
  fiche.stock = lotConnu(copie.stock || {});
  if (casserLeBouclier()) afficherMessage(ZONE, 'voisin.bouclier_casse');
  ouvrirSceneDeCombat();
  return combat;
}

let demande = null; // une attaque demandée au serveur, pas encore revenue

// L'étape d'un combat entre joueurs : 0, pour qu'aucun butin d'étape ne soit tiré par le jeu (le butin vient du serveur).
const ETAPE_DE_JOUTE = 0;

async function attaquerUnJoueur(pseudo, revanche) {
  if (demande) return null;
  // La copie du moment d'abord : le serveur fige l'armée qu'il y lit (un refus de cadence garde la précédente).
  demande = envoyerMaCopie({ forcer: true }).catch(() => null).then(() => commencerUneAttaque(pseudo, revanche));
  const reponse = await demande.finally(() => { demande = null; });
  if (!reponse.ok) {
    const heures = reponse.jusqua ? Math.max(1, Math.ceil((reponse.jusqua - maintenant()) / 3600000)) : 0;
    afficherMessage(ZONE, texte(ZONE, `joute.refus.${reponse.raison}`) === `joute.refus.${reponse.raison}` ? 'joute.refus.serveur' : `joute.refus.${reponse.raison}`, { nom: pseudo, n: reponse.n ?? donnees().joutes.attaquesParJour, h: heures });
    return null;
  }
  const combat = commencerCombatDeJoute(ETAPE_DE_JOUTE, reponse.attaque, pseudo);
  if (!combat) return null;
  if (casserLeBouclier()) afficherMessage(ZONE, 'voisin.bouclier_casse');
  ouvrirSceneDeCombat();
  return combat;
}

// La fin d'un combat entre joueurs, sur le téléphone qui l'a joué : ses gestes partent au serveur, qui rejoue et écrit le
// résultat au grand livre des deux royaumes ; le butin arrive par le grand livre, jamais d'ici.
async function finirLaJoute(joute, essai = 1) {
  const reponse = await finirUneAttaque(joute.id, joute.places ?? {}, joute.gestes);
  if (!reponse.ok && reponse.raison === 'hors_ligne' && essai < 4) return void setTimeout(() => finirLaJoute(joute, essai + 1), 3000 * essai);
  if (!reponse.ok) return void afficherMessage(ZONE, 'joute.refus.serveur', { nom: '' });
  emettre('joute_finie', { id: joute.id, resultat: reponse.resultat });
  lireLeGrandLivre();
}

// Revoir une attaque finie (subie ou menée) : le même départ, la même graine, les mêmes gestes. Rien n'est joué.
export async function revoirLAttaque(id) {
  if (combatEnCours() && !combatEnCours().issue) return null;
  const rejeu = await rejeuDeLAttaque(id);
  if (!rejeu) return null;
  const combat = commencerCombatDeJoute(ETAPE_DE_JOUTE, rejeu.attaque, rejeu.contre, rejeu.gestes);
  if (combat) ouvrirSceneDeCombat();
  return combat;
}

// La part du stock exposé que valent ces étoiles (0 à 3) : perteMax au plus.
function partDesEtoiles(etoiles) {
  return partDesEtoilesPure(donnees(), etoiles);
}

function enListe(lot) {
  return Object.entries(lot).map(([ressource, quantite]) => ({ ressource, quantite }));
}

export function estUnBot(pseudo) {
  return bots(reglages().bots.variations.length).some((bot) => bot.pseudo === pseudo) && !lus.some((v) => v.pseudo === pseudo);
}

// La fin du combat, là où la partie avance : seule une note meilleure que celle du jour rapporte (le butin et la renommée
// de ce qu'elle ajoute). Un vrai joueur reçoit le rapport de l'attaque.
function apresLeCombat({ voisin: pseudo, issue, etoiles, joute }) {
  if (!pseudo || joute) return; // un combat entre joueurs : tout vient du serveur (finirLaJoute, surLeGrandLivre)
  const fiche = essaisDuJour(pseudo, true);
  const avant = fiche.etoiles;
  const gagne = issue === 'victoire' && etoiles > avant;
  if (gagne) {
    fiche.etoiles = etoiles;
    const part = partDesEtoiles(etoiles) - partDesEtoiles(avant);
    const lot = encaisser(lotConnu(Object.fromEntries(Object.entries(fiche.stock).map(([id, n]) => [id, n * part]))));
    const renommee = reglages().renommeeParEtoile * (etoiles - avant);
    gagnerDeLaRenommee(renommee, 'voisin');
    afficherMessage(ZONE, 'voisin.victoire', { nom: pseudo, etoiles, renommee, lot: texteDuLot(lotConnu(lot)) || texte(ZONE, 'voisin.sans_butin') });
  } else if (issue === 'victoire') afficherMessage(ZONE, 'voisin.pas_mieux', { nom: pseudo, etoiles: avant });
}

// ----- L'attaque subie -----

// Joue les rapports d'attaque pas encore lus ([{ id, de, rapport: { resultat, etoiles } }], P7), là où la partie avance :
// une seule perte par lecture (le plus récent des rapports perdus), plafonnée à perteMax du stock exposé, puis un bouclier.
// Sous un bouclier, rien n'est perdu. Jamais un bâtiment, un niveau ni un héros. Renvoie ce qui est parti, ou null.
export function subirLesRapports(rapports) {
  if (!jeMene() || partieCommune()) return null;
  const nouveaux = (rapports ?? []).filter((r) => r?.id > etat().dernierRapport);
  if (!nouveaux.length) return null;
  etat().dernierRapport = Math.max(...nouveaux.map((r) => r.id));
  const perdu = nouveaux.filter((r) => r.rapport?.resultat === 'perdu').sort((a, b) => b.id - a.id)[0];
  if (!perdu || bouclierRestant() > 0) return null;
  const vol = piller(Math.min(reglages().perteMax, partDesEtoiles(perdu.rapport.etoiles ?? reglages().partParEtoile.length - 1)), SORTE);
  poserUnBouclier(reglages().bouclierHeures, 'defaite');
  emettre('attaque_subie', { par: perdu.de, perte: enListe(vol) });
  afficherMessage(ZONE, 'voisin.subie', { nom: perdu.de, lot: texteDuLot(vol).replaceAll('+', '-') || texte(ZONE, 'voisin.sans_butin') });
  return vol;
}

// Les rapports d'avant la mission M : seulement si le serveur ne tient pas encore les attaques (sinon tout arrive par le
// grand livre, surLeGrandLivre).
async function lireLesRapports() {
  if (!pseudoConnecte() || partieCommune() || enLigne) return;
  try {
    subirLesRapports(await rapportsDAttaque());
  } catch {
    // hors ligne : les rapports seront lus à la prochaine connexion
  }
}

// Une ligne du grand livre vient d'être jouée par le noyau (les ressources sont déjà entrées ou sorties) : ce qui regarde
// la guerre suit. butin : la renommée et la phrase ; perte : la renommée perdue, le bouclier, attaque_subie ; defense :
// une attaque repoussée ; rupture : la renommée d'une alliance rompue.
function surLeGrandLivre({ sorte, bouge, de, detail }) {
  const nom = String(de ?? '').replace('#', '');
  if (sorte === 'butin') {
    gagnerDeLaRenommee(detail?.renommee ?? 0, 'voisin');
    afficherMessage(ZONE, 'voisin.victoire', { nom, etoiles: detail?.etoiles ?? 0, renommee: detail?.renommee ?? 0, lot: texteDuLot(lotConnu(bouge)) || texte(ZONE, 'voisin.sans_butin') });
  } else if (sorte === 'perte') {
    const perdu = Object.fromEntries(Object.entries(bouge ?? {}).map(([id, n]) => [id, -n]));
    gagnerDeLaRenommee(detail?.renommee ?? 0, 'rupture');
    poserUnBouclier(reglages().bouclierHeures, 'defaite');
    emettre('attaque_subie', { par: nom, perte: enListe(perdu), attaque: detail?.attaque ?? null, etoiles: detail?.etoiles ?? 0, bouclier: detail?.bouclier ?? 0 });
    afficherMessage(ZONE, 'voisin.subie', { nom, lot: texteDuLot(perdu).replaceAll('+', '-') || texte(ZONE, 'voisin.sans_butin') });
  } else if (sorte === 'defense') afficherMessage(ZONE, 'joute.defense_tenue', { nom });
  else if (sorte === 'rupture') gagnerDeLaRenommee(detail?.renommee ?? 0, 'rupture');
}

// ----- À l'écran -----

// Le numéro d'un rang (0 à 5) : le serveur et les bots donnent son id (« heritier »), la carte attend le numéro (T4, bug 1).
function numeroDuRang(rang) {
  if (typeof rang === 'number') return rang;
  return Math.max(0, (lireDonnees('socle/progression').rangs ?? []).findIndex((fiche) => fiche.id === rang));
}

function lieuxDeLaCarte() {
  const { emplacements, image } = reglages();
  // guilde et alliance : les deux champs que la carte du monde dessine en bannières (blason de la guilde, signe de l'alliance).
  // V2, G3+ : rang (la carte montre un village à son niveau) et etat, lisible sans texte (allie, bouclier, guerre : une
  // revanche est due, ou guerre de guildes).
  return voisinsDuMonde().slice(0, emplacements.length).map((voisin, place) => {
    const { pseudo, guilde, allie } = voisin;
    const alliance = Boolean(allie) || relationAvec(pseudo) === 'alliance';
    // guerre : une revanche est due, ou nos guildes sont en guerre (guerreDeGuilde, du serveur ; V2 FIN, T4 bug 2).
    const enGuerre = Boolean(voisin.revanche || voisin.guerreDeGuilde);
    const etat = alliance ? 'allie' : ((voisin.bouclier ?? 0) > maintenant() && !voisin.revanche ? 'bouclier' : (enGuerre ? 'guerre' : 'pris'));
    return { id: pseudo, x: emplacements[place][0], y: emplacements[place][1], image, texte: pseudo.replace('#', ''), guilde: guilde?.blason ?? null, alliance, rang: numeroDuRang(voisin.rang), etat };
  });
}

function aLaConnexion() {
  declarerLieuDuMonde(SORTE, lieuxDeLaCarte);
  lireLesVoisins().then(lireLesRapports);
}

// La triche : un bot nous a battus pendant notre absence (3 étoiles).
function simulerUneAttaqueSubie() {
  return subirLesRapports([{ id: etat().dernierRapport + 1, de: texte(ZONE, 'voisin.bot.1.nom'), rapport: { resultat: 'perdu', etoiles: reglages().partParEtoile.length - 1 } }]);
}

export function brancherLesVoisins() {
  declarerSuiteDuCombat(SORTE, apresLeCombat);
  ecouter('partie_chargee', aLaConnexion);
  ecouter('joueur_revenu', () => { lireLesVoisins(); lireLesRapports(); });
  ecouter('compte_change', lireLesVoisins);
  ecouter('alliances_changees', lireLesVoisins);
  ecouter('guilde_changee', ({ evenement }) => { if (!evenement) lireLesVoisins(); });
  ecouter('livre_applique', surLeGrandLivre);
  // La fin d'un combat entre joueurs joué sur ce téléphone (pas un combat qu'on regarde : il n'émet rien).
  ecouter('combat_termine', ({ sorte, distant }) => {
    const joute = combatEnCours()?.options.joute;
    if (sorte === SORTE && !distant && joute && !joute.rejeu && !joute.envoyee) {
      joute.envoyee = true;
      finirLaJoute(joute);
    }
  });
  declarerTriche(ZONE, 'triche.voisin', simulerUneAttaqueSubie);
}
