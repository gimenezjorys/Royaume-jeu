// Les monstres autour du royaume (V1, mission A6 ; conception §12.9) : jusqu'à 3 rôdent entre le royaume et les villages. On
// en touche un sur la carte du monde, on le bat en un combat court (le personnage et les meilleurs membres au repos, sans
// écran Préparer, comme l'interception) et son butin entre au stock ; parfois un lot rare en plus. Un nouveau revient avec
// le temps, plus fort quand le rang du joueur monte (vie, attaque et défense).
// Réglages : data/guerre/equilibrage.json, clés monstres (fiches du dehors) et ennemis (leurs stats et leur butin).
// État : etat.guerre.monstres = { liste: [{ id, sorte, x, y, rang }], prochain } (secondes de jeu avant le prochain).
// Arrivée à l'écran : declarerLieuDuMonde('monstre') pour la carte (socle/rendu) et declarerBlocDeLieu('monstre') pour la
// fenêtre du lieu (socle/interface), comme les villages. Aucun événement émis.

import { ecouter, jeMene, texte } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { afficherMessage, declarerBlocDeLieu, declarerTriche } from '../socle/interface/interface.js';
import { declarerLieuDuMonde, ouvrirSceneDeCombat } from '../socle/rendu/rendu.js';
import { rangDuJoueur } from '../socle/progression/progression.js';
import { ZONE, donnees, nouvelUid, partie } from './etat.js';
import { estRevele } from './revelation.js';
import { forceDeLEquipe, forceDuMembre, lotConnu, membresLibres, texteDuLot } from './expeditions.js';
import { combatEnCours, commencerCombatDeMonstre, declarerSuiteDuCombat } from './combat.js';
import { imageDuCombattant } from './images.js';
import { statistique, uniteDuPersonnage } from './personnage.js';

const SORTE = 'monstre';

function reglages() {
  return donnees().monstres;
}

function etat() {
  return partie().monstres;
}

function ficheDuMonstre(sorte) {
  const fiche = reglages().fiches[sorte];
  if (!fiche || sorte.startsWith('_')) throw new Error(`monstre inconnu : ${sorte}`);
  return fiche;
}

export function nomDuMonstre(sorte) {
  return texte(ZONE, `monstre.${sorte}.nom`);
}

function monstre(id) {
  return etat().liste.find((m) => m.id === id) ?? null;
}

// Les monstres du moment : le nom que les autres voies utilisent (la carte du monde).
export function monstresAutour() {
  return etat().liste.map(({ id, sorte, x, y }) => ({ id, sorte, x, y }));
}

// Ce que le rang où le monstre est apparu ajoute à sa vie, son attaque et sa défense.
function facteurDeRang(rang) {
  return 1 + reglages().plusFortParRang * rang;
}

// La force affichée d'un monstre (celle de sa fiche, suivant son rang), à comparer à celle de l'équipe.
export function forceDuMonstre(id) {
  const m = monstre(id);
  return m ? Math.round(ficheDuMonstre(m.sorte).force * facteurDeRang(m.rang)) : 0;
}

// Le butin affiché : celui de l'ennemi (les ressources que le combat rapporte), dans l'ordre des données.
function butinDuMonstre(id) {
  const m = monstre(id);
  return m ? Object.entries(lotConnu(donnees().ennemis[m.sorte].butin)).map(([ressource, quantite]) => ({ ressource, quantite })) : [];
}

// ----- Apparition -----

function rangDuMoment() {
  return rangDuJoueur().numero;
}

// La sorte du prochain monstre : au hasard, au poids, parmi les fiches dont le palier est atteint.
function tirerUneSorte(rang, aleatoire = Math.random) {
  const possibles = Object.values(reglages().fiches).filter((fiche) => fiche?.id && fiche.palier <= rang);
  let reste = aleatoire() * possibles.reduce((total, fiche) => total + fiche.poids, 0);
  return (possibles.find((fiche) => (reste -= fiche.poids) < 0) ?? possibles[possibles.length - 1]).id;
}

// Un emplacement libre, au hasard, ou null s'il n'y en a plus.
function emplacementLibre(aleatoire = Math.random) {
  const libres = reglages().emplacements.filter(([x, y]) => !etat().liste.some((m) => m.x === x && m.y === y));
  return libres.length ? libres[Math.floor(aleatoire() * libres.length)] : null;
}

// Fait apparaître un monstre (s'il y a de la place). Renvoie le monstre, ou null.
export function faireApparaitre() {
  const place = emplacementLibre();
  if (!place || etat().liste.length >= reglages().maximum) return null;
  const rang = rangDuMoment();
  const nouveau = { id: nouvelUid('m'), sorte: tirerUneSorte(rang), x: place[0], y: place[1], rang };
  etat().liste.push(nouveau);
  afficherMessage(ZONE, 'monstre.apparait', { nom: nomDuMonstre(nouveau.sorte) });
  return nouveau;
}

// À chaque tic : tant qu'il y a de la place et que le dehors est ouvert, le prochain monstre se rapproche, puis arrive.
function unTic(secondes) {
  if (etat().liste.length >= reglages().maximum || !estRevele(reglages().revelePar)) return;
  etat().prochain -= secondes;
  if (etat().prochain > 0) return;
  etat().prochain = reglages().intervalleSecondes;
  faireApparaitre();
}

// ----- Le combat -----

// Ceux qui accompagnent le personnage : les membres au repos les plus forts (membresEnPlus au plus).
export function equipeContreUnMonstre() {
  return [...membresLibres()].sort((a, b) => forceDuMembre(b) - forceDuMembre(a)).slice(0, reglages().membresEnPlus);
}

// La force du personnage, comptée comme celle d'un membre (data guerre, clé force).
function forceDuPersonnage() {
  const poids = donnees().force;
  return Math.round(statistique('vie') * poids.vie + statistique('force') * poids.attaque * statistique('agilite') + statistique('defense') * poids.defense);
}

// Pourquoi on ne peut pas attaquer ce monstre : 'monstre' (il n'est plus là), 'combat' (un autre est en cours), ou null.
export function raisonDeNePasAttaquerLeMonstre(id) {
  if (!monstre(id)) return 'monstre';
  return combatEnCours() && !combatEnCours().issue ? 'combat' : null;
}

// Lance le combat contre ce monstre (le personnage, plus l'équipe donnée ou la plus forte au repos) et ouvre sa scène.
// Renvoie le combat, ou null.
export function attaquerLeMonstre(id, uids = equipeContreUnMonstre()) {
  if (raisonDeNePasAttaquerLeMonstre(id)) return null;
  const { sorte, rang } = monstre(id);
  const combat = commencerCombatDeMonstre(reglages().etapeDuCombat, uids, [{ id: sorte, nombre: 1 }], [uniteDuPersonnage()], id, facteurDeRang(rang));
  if (combat) ouvrirSceneDeCombat();
  return combat;
}

// Une victoire : le monstre part (son butin est déjà entré avec le combat) ; parfois un lot rare en plus. Là où la partie avance.
function apresLeCombat({ monstre: id, issue }) {
  const m = id && monstre(id);
  if (!m || issue !== 'victoire') return;
  etat().liste = etat().liste.filter((autre) => autre.id !== id);
  if (Math.random() >= reglages().chanceDuRare) return;
  const lot = encaisser(lotConnu(ficheDuMonstre(m.sorte).rare));
  if (Object.keys(lot).length) afficherMessage(ZONE, 'monstre.rare', { nom: nomDuMonstre(m.sorte), lot: texteDuLot(lot) });
}

// ----- À l'écran -----

function lieuxDeLaCarte() {
  return etat().liste.map(({ id, sorte, x, y }) => ({ id, x, y, image: imageDuCombattant('ennemi', sorte), texte: nomDuMonstre(sorte), etat: 'pris' }));
}

// La fenêtre du lieu (socle/interface, lieu.js) : le nom, la force du monstre et celle de l'équipe, son butin, Combattre.
function blocDuLieu(id) {
  const m = monstre(id);
  if (!m) return null;
  const tienne = forceDeLEquipe(equipeContreUnMonstre()) + forceDuPersonnage();
  return {
    nom: nomDuMonstre(m.sorte), image: imageDuCombattant('ennemi', m.sorte), etat: texte(ZONE, 'monstre.etat'),
    force: { conseillee: forceDuMonstre(id), tienne }, butin: butinDuMonstre(id),
    action: { texte: texte(ZONE, 'monstre.combattre'), faire: () => attaquerLeMonstre(id), desactivee: Boolean(raisonDeNePasAttaquerLeMonstre(id)) },
  };
}

// La carte et la fenêtre de lieu se déclarent au chargement de la partie, pas à celui du module : leurs registres sont
// dans le rendu et l'interface, pas encore prêts quand la guerre se branche (cycle d'imports).
function declarerLesLieux() {
  declarerLieuDuMonde(SORTE, lieuxDeLaCarte);
  declarerBlocDeLieu(SORTE, blocDuLieu);
}

export function brancherLesMonstres(surChaqueTic) {
  surChaqueTic(unTic);
  declarerSuiteDuCombat(SORTE, apresLeCombat);
  ecouter('partie_chargee', declarerLesLieux);
  declarerTriche(ZONE, 'triche.monstre', () => { if (jeMene()) faireApparaitre(); });
}
