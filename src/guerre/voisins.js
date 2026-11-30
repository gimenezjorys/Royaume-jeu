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
  ecouter, emettre, envoyerUnRapport, jeMene, numeroDuJour, partieCommune, pseudoConnecte, rapportsDAttaque, texte, voisins as voisinsDuServeur,
} from '../socle/noyau/noyau.js';
import { encaisser, piller, volPossible } from '../socle/economie/economie.js';
import { afficherMessage, declarerTriche } from '../socle/interface/interface.js';
import { declarerLieuDuMonde, niveauDuBatiment, ouvrirSceneDeCombat } from '../socle/rendu/rendu.js';
import { gagnerDeLaRenommee, rangDuJoueur } from '../socle/progression/progression.js';
import { relationAvec } from './diplomatie.js';
import { ZONE, donnees, partie } from './etat.js';
import { niveauDe, valeurDuNiveau } from './batiments.js';
import { membre } from './heros.js';
import { forceDuMembre, lotConnu, membresLibres, texteDuLot } from './expeditions.js';
import { combatEnCours, commencerCombatDeVoisin, declarerSuiteDuCombat } from './combat.js';
import { DEFENSES } from './defenses.js';
import { bouclierRestant, casserLeBouclier, poserUnBouclier } from './bouclier.js';

const SORTE = 'voisin';
let lus = []; // les voisins venus du serveur : [{ pseudo, rang, renommee, copie }]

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
export function copieDeMonRoyaume() {
  const defenses = DEFENSES.filter((id) => niveauDe(id) > 0).map((id) => ({ id, niveau: niveauDe(id) }));
  const heros = herosDeGarde().map((uid) => ({ nom: membre(uid).nom, niveau: membre(uid).niveau ?? 1, force: forceDuMembre(uid) }));
  const force = defenses.reduce((total, { id, niveau }) => total + valeurDuNiveau(id, niveau), 0) + heros.reduce((total, h) => total + h.force, 0);
  return { manoir: niveauDuBatiment('manoir') || 0, defenses, heros, force: Math.round(force), stock: volPossible(1) };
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
  if (partieCommune()) return [];
  const vrais = lus.filter((v) => v?.pseudo && v.copie).slice(0, reglages().nombre);
  return [...vrais, ...bots(reglages().nombre - vrais.length).filter((bot) => !vrais.some((v) => v.pseudo === bot.pseudo))];
}

async function lireLesVoisins() {
  try {
    lus = pseudoConnecte() && !partieCommune() ? await voisinsDuServeur() : [];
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
  const { garnisons, facteurMin, facteurMax } = reglages();
  const force = Number(copie.force) || 0;
  const garnison = [...garnisons].reverse().find((g) => g.force <= force) ?? garnisons[0];
  return { groupes: garnison.groupes, facteur: Math.min(facteurMax, Math.max(facteurMin, force / garnison.force)) };
}

// L'équipe d'attaque : les membres au repos les plus forts.
function equipeDAttaque() {
  return [...membresLibres()].sort((a, b) => forceDuMembre(b) - forceDuMembre(a)).slice(0, donnees().expeditions.membresMax);
}

// Pourquoi on ne peut pas attaquer ce voisin : 'commune', 'alliance', 'essais', 'combat', 'equipe', ou null.
export function raisonDeNePasAttaquerLaCopie(voisin) {
  if (partieCommune()) return 'commune';
  if (voisin?.pseudo && relationAvec(voisin.pseudo) === 'alliance') return 'alliance'; // alliance signée (diplomatie.js, B6)
  if (!voisin?.pseudo || essaisRestants(voisin) <= 0) return 'essais';
  if (combatEnCours() && !combatEnCours().issue) return 'combat';
  return equipeDAttaque().length ? null : 'equipe';
}

// Attaque la copie de ce voisin ({ pseudo, copie }) : un essai du jour est pris, son propre bouclier tombe, et le combat
// s'ouvre sur l'écran de préparation. Un refus est dit par une phrase. Renvoie le combat, ou null.
export function attaquerLaCopie(voisin) {
  const raison = raisonDeNePasAttaquerLaCopie(voisin);
  if (raison) {
    afficherMessage(ZONE, `voisin.refus.${raison}`, { nom: voisin?.pseudo ?? '', n: reglages().essaisParJour });
    return null;
  }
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

// La part du stock exposé que valent ces étoiles (0 à 3) : perteMax au plus.
function partDesEtoiles(etoiles) {
  const { perteMax, partParEtoile } = reglages();
  return perteMax * (partParEtoile[Math.min(Math.max(0, Math.floor(etoiles) || 0), partParEtoile.length - 1)] ?? 0);
}

function enListe(lot) {
  return Object.entries(lot).map(([ressource, quantite]) => ({ ressource, quantite }));
}

function estUnBot(pseudo) {
  return bots(reglages().bots.variations.length).some((bot) => bot.pseudo === pseudo) && !lus.some((v) => v.pseudo === pseudo);
}

// La fin du combat, là où la partie avance : seule une note meilleure que celle du jour rapporte (le butin et la renommée
// de ce qu'elle ajoute). Un vrai joueur reçoit le rapport de l'attaque.
function apresLeCombat({ voisin: pseudo, issue, etoiles }) {
  if (!pseudo) return;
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
  if (estUnBot(pseudo) || (issue === 'victoire' && !gagne)) return;
  const perte = gagne ? enListe(lotConnu(Object.fromEntries(Object.entries(fiche.stock).map(([id, n]) => [id, n * partDesEtoiles(etoiles)])))) : [];
  const rapport = { pour: pseudo, resultat: gagne ? 'perdu' : 'tenu', etoiles: gagne ? etoiles : 0, perte, bouclierHeures: gagne ? reglages().bouclierHeures : 0 };
  envoyerUnRapport(rapport).catch(() => {});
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

async function lireLesRapports() {
  if (!pseudoConnecte() || partieCommune()) return;
  try {
    subirLesRapports(await rapportsDAttaque());
  } catch {
    // hors ligne : les rapports seront lus à la prochaine connexion
  }
}

// ----- À l'écran -----

function lieuxDeLaCarte() {
  const { emplacements, image } = reglages();
  return voisinsDuMonde().slice(0, emplacements.length).map(({ pseudo }, rang) => ({ id: pseudo, x: emplacements[rang][0], y: emplacements[rang][1], image, texte: pseudo }));
}

function aLaConnexion() {
  declarerLieuDuMonde(SORTE, lieuxDeLaCarte);
  lireLesVoisins();
  lireLesRapports();
}

// La triche : un bot nous a battus pendant notre absence (3 étoiles).
function simulerUneAttaqueSubie() {
  return subirLesRapports([{ id: etat().dernierRapport + 1, de: texte(ZONE, 'voisin.bot.1.nom'), rapport: { resultat: 'perdu', etoiles: reglages().partParEtoile.length - 1 } }]);
}

export function brancherLesVoisins() {
  declarerSuiteDuCombat(SORTE, apresLeCombat);
  ecouter('partie_chargee', aLaConnexion);
  ecouter('joueur_revenu', () => { lireLesVoisins(); lireLesRapports(); });
  declarerTriche(ZONE, 'triche.voisin', simulerUneAttaqueSubie);
}
