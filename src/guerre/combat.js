// Combat auto (document §3.4, B8 : statistiques + capacités ; phase 8, mission Jorys 4 : T32 à T37, P32, P37, E5, E11).
// Un combat à la fois, qui dure 60 à 90 s de jeu quand le joueur l'a lancé (V1, mission A2 : clé combat.longueur). Chaque unité frappe selon sa vitesse ; chacun a une place (2 lignes,
// 3 couloirs : formation.js, V1 mission A1) et frappe d'abord l'ennemi de son couloir, la ligne avant avant l'arrière,
// puis le couloir voisin (adversaires). Chaque membre de l'équipe
// a une compétence à recharge et un ultime, lancé quand sa jauge est pleine (elle se remplit en frappant et en
// encaissant) ; Auto les lance tout seul. Le joueur peut accélérer (×2), fuir et garder une part du butin, ou passer
// (le combat se joue tout de suite en auto, même calcul). Une défaite ne fait rien perdre.
// V1, mission A2 : toucher un ennemi le marque (marquerLaCible) et toute l'équipe le vise ; une victoire jouée jusqu'au
// bout sans Auto ni Passer double le butin (« Mené par toi », clé combat.meneParLeJoueur).
// V1, mission A4 : une défaite d'un combat d'attaque rapporte combat.partEnCasDeDefaite du butin prévu, avec un conseil d'après le
// couloir du premier tombé et Rejouer (rejouerLeCombat) ; une victoire vaut 1 à 3 étoiles gardées par lieu (lieux.js) ;
// l'ennemi renforce le couloir le plus chargé de la dernière attaque du lieu (combat.appris, dit par la préparation).
// Préparer : un combat d'attaque lancé par le joueur (zone, camp, donjon, siège) attend l'écran de préparation
// (preparer : vrai ; preparation.js) avant de commencer ; on y place chacun (placerDansLaCase), puis lancerLaBataille.
// Réglages : data/guerre/equilibrage.json, clés combat, ennemis, capacites ; les camps sont des étapes de la carte (clé carte).
// Le combat vit en mémoire (il ne se sauvegarde pas : s'il est interrompu, rien n'est perdu ni gagné) ; la formation,
// Auto et les sortes déjà jouées sont gardés dans etat.guerre.combat (formation.js).
// Événements émis : combat_commence, coup_porte, capacite_ennemie (simulation.js), capacite_lancee, competence_lancee, combat_joue, competence_prete, ultime_pret, ultime_lance,
// combat_termine, combat_gagne, combat_oublie, combat_prepare.
// Phase 9 (mission Jorys 9-1, partie commune ; commun.js) : le combat se joue sur le téléphone qui le lance. Son issue
// devient un résultat (resultatDuCombat) que la partie joue là où elle avance : tout de suite en solo et chez le meneur,
// sinon par l'action guerre.combat.resultat (appliquerLeResultat chez le meneur). Ce qui suit l'issue selon la sorte
// (zone libérée, groupe arrêté, ville prise) est déclaré par sa zone (declarerSuiteDuCombat) et lit le résultat, jamais le
// combat en mémoire du meneur. combat_termine porte aussi sorte, cle et distant (vrai chez le meneur pour le combat d'un
// autre : ce qui ne regarde que le combat de ce téléphone, comme la descente d'un donjon, l'ignore).

import { agir, declarerAction, emettre, jeMene, maintenant, texte } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { avecLAuteur } from '../socle/effets/auteurs.js';
import { ZONE, donnees, partie } from './etat.js';
import { creerSimulation, delaiDuPremierCoup as delaiPur, dureeMaxDeJoute, pasDeJoute, poserLesPlaces, preparerLaJoute } from './simulation.js';
import { facteurDeGuerre } from './bonus.js';
import { familleDeLaFiche } from './familles.js';
import { donnerDeLExperience, experienceDesEnnemis, membre } from './heros.js';
import { blesserLesTombes } from './blessures.js';
import { etapeNumero, franchir, lotConnu, membresOccupes } from './expeditions.js';
import { ennemisDuCamp } from './camps.js';
import { boireLesPotions, potionDe } from './potions.js';
import { UID_DU_PERSONNAGE } from './personnage.js';
import { couloirAppris, etoilesDeLaVictoire, noterLAttaque } from './lieux.js';
import { imageDuCombattant, portraitDuCombattant } from './images.js';
import {
  ARRIERE, COULOIRS, LIGNES, autoActif, garderLaPlace, noterLaSorte, ordonner, placerLEquipe, placerLesEnnemis, sorteDejaVue,
} from './formation.js';
import {
  assurerLeBattement, brancherLaFinDeMesCombats, brancherLaLiberation, brancherLeCombatSansHorloge, combatsAEcrire, combatsEnCours, dejaJoue, enCommune,
  moi, noterCommeJoue, noterUnCombatLocal, nouvelleCle, oublierUnCombatLocal,
} from './commun.js';

let combat = null;

// Le triangle des troupes (troupes.js) : le type d'un ennemi, et le multiplicateur de dégâts d'une unité contre une autre.
let typeDeLEnnemi = () => null;
let multiplicateurDeContre = () => 1;
export function declarerTypeDesUnites(type, multiplicateur) {
  typeDeLEnnemi = type;
  multiplicateurDeContre = multiplicateur;
}

function reglages() {
  return donnees().combat;
}

export function combatEnCours() {
  return combat;
}

function ficheDeLEnnemi(id) {
  const fiche = donnees().ennemis[id];
  if (!fiche || id.startsWith('_')) throw new Error(`ennemi inconnu : ${id}`);
  return fiche;
}

// La fiche d'une capacité, ou null (un bataillon de troupes n'en a pas).
function ficheDeCapacite(id) {
  return id && !id.startsWith('_') ? donnees().capacites[id] || null : null;
}

function delaiDuPremierCoup(vitesse) {
  return delaiPur(donnees(), vitesse, Math.random);
}

// modificateurs (donjons) : { attaque, defense, vitesse } multiplient les statistiques ; vies : { uid: part de vie de départ }.
function uniteDeLEquipe(uid, modificateurs = {}, vies = {}) {
  const m = membre(uid);
  const s = m.statistiques;
  const vieMax = Math.round(s.vie * reglages().vieEnCombat);
  const vitesse = s.vitesse * (modificateurs.vitesse ?? 1);
  return {
    cote: 'equipe', cle: uid, uid, nom: m.nom, image: m.image, portrait: m.portrait, vieMax, vie: Math.max(1, Math.round(vieMax * (vies[uid] ?? 1))),
    attaque: s.attaque * (modificateurs.attaque ?? 1), defense: s.defense * (modificateurs.defense ?? 1), vitesse,
    capacite: m.capacite, rechargeDeFiche: m.recharge, esprit: s.esprit || 0, ultime: m.ultime, attente: delaiDuPremierCoup(vitesse),
    famille: familleDeLaFiche(donnees(), m.genre, m.id),
  };
}

// renfort (sièges) : { attaque, defense } multiplient les statistiques des ennemis (les murs encore debout).
// sorte : la vie des ennemis est réglée par sorte de combat (clé combat.vieDesEnnemis), pour que chacun dure 15 à 30 s ;
// vieDeLaSorte la remplace (une bande d'apprentissage qui a la sienne) ; la fiche d'un ennemi peut ajouter la sienne pour
// une sorte (vieParSorte : les petits des nuées, à trois par groupe les premières nuits, tombaient en 8 s).
function uniteEnnemie(id, rang, renfort = {}, sorte = 'camp', vieDeLaSorte = reglages().vieDesEnnemis[sorte] ?? 1) {
  const f = ficheDeLEnnemi(id);
  const vie = Math.round(f.vie * reglages().vieEnCombat * vieDeLaSorte * (f.vieParSorte?.[sorte] ?? 1));
  return {
    cote: 'ennemi', cle: `ennemi${rang}`, id, nom: texte(ZONE, `ennemi.${id}.nom`), image: imageDuCombattant('ennemi', f.apparence ?? id), portrait: portraitDuCombattant('ennemi', f.apparence ?? id), vieMax: vie, vie,
    attaque: f.attaque * (renfort.attaque ?? 1), defense: f.defense * (renfort.defense ?? 1), vitesse: f.vitesse, butin: f.butin, attente: delaiDuPremierCoup(f.vitesse), type: typeDeLEnnemi(id),
  };
}

// Compétence à recharge et jauge d'ultime de chaque membre de l'équipe (pas pour un bataillon de troupes).
function armerLUnite(unite) {
  const competence = ficheDeCapacite(unite.capacite);
  unite.competence = competence ? unite.capacite : null;
  unite.ultime = ficheDeCapacite(unite.ultime) ? unite.ultime : null;
  // La recharge : celle de la fiche du héros (sinon celle de la capacité), raccourcie par son esprit (0 sans la stat).
  unite.rechargeMax = competence ? (unite.rechargeDeFiche ?? competence.recharge) / (1 + (unite.esprit || 0) * reglages().rechargeParEsprit) : 0;
  unite.recharge = unite.rechargeMax * reglages().rechargeAuDepart;
  unite.pretDepuis = 0;
  unite.jauge = 0;
}

// La longueur du combat (clé combat.longueur, par sorte) multiplie la vie des deux camps et la durée la plus longue.
function longueurDe(sorte, options) {
  return options.apprentissage ? 1 : reglages().longueur?.[sorte] ?? 1;
}

function allonger(unites, longueur) {
  for (const unite of unites) Object.assign(unite, { vieMax: Math.round(unite.vieMax * longueur), vie: Math.round(unite.vie * longueur) });
}

// Pourquoi on ne peut pas attaquer : 'etape' (pas un camp ouvert), 'equipe', 'combat' (un autre est en cours), ou null.
export function raisonDeNePasAttaquer(numero, uids) {
  const etape = etapeNumero(numero);
  if (combat && !combat.issue) return 'combat';
  if (!etape?.ennemis || etape.numero > donnees().carte.etapes.length) return 'etape';
  const occupes = membresOccupes();
  if (!uids.length || uids.length > donnees().expeditions.membresMax || uids.some((uid) => occupes.has(uid) || !membre(uid))) return 'equipe';
  return null;
}

// sorte : zone, camp, donjon, nuit ou siege. options.preparer : le combat attend l'écran Préparer (lancerLaBataille).
// options.cle : celle du combat dans la partie commune (une descente de donjon garde la sienne pour tous ses étages).
function demarrer(numero, uids, groupes, sorte, options) {
  const depart = options.preparer && reglages().rejouer.includes(sorte) ? { numero, uids: [...uids], groupes, sorte, options: copier(options) } : null;
  const ennemis = groupes.flatMap(({ id, nombre }) => Array.from({ length: nombre }, () => id)).map((id, rang) => uniteEnnemie(id, rang, options.renfort, sorte, options.vieDesEnnemis));
  const equipe = [...uids.map((uid) => uniteDeLEquipe(uid, options.modificateurs, options.vies)), ...(options.unitesEnPlus || []), ...renforts.flatMap((renfort) => renfort(sorte, options) || [])];
  const potions = uids.filter((uid) => potionDe(uid));
  boireLesPotions(equipe);
  equipe.forEach(armerLUnite);
  allonger([...equipe, ...ennemis], longueurDe(sorte, options));
  placerLEquipe(equipe);
  placerLesEnnemis(ennemis);
  const lieu = lieuDe(sorte, numero, options);
  const appris = renforcerLeCouloirAppris(ennemis, sorte, options, lieu);
  combat = {
    etape: numero, sorte, lieu, appris, depart, temps: 0, equipe, ennemis, protection: null, issue: null, butin: null, options, cle: options.cle || nouvelleCle(),
    enPreparation: Boolean(options.preparer && reglages().preparer.includes(sorte)), enPause: false, acceleration: reglages().accelerations[0],
    marque: null, mene: !options.auto && !options.apprentissage && !reglages().meneSaufSortes.includes(sorte),
  };
  marquerLeCombat(combat, uids, potions);
  emettre('combat_commence', { etape: numero, uids: [...uids] });
  if (combat.enPreparation) emettre('combat_prepare', { lieu: lieuDeLAttaque() });
  return combat;
}

// ----- Partie commune : le combat marqué pour tous, son résultat joué par le meneur -----

// Le combat commence sur ce téléphone : ses membres sont marqués « en combat » (et les potions bues retirées) là où la
// partie avance. Chez un suiveur, un refus du meneur (un membre déjà pris par un autre joueur) annule le combat.
function marquerLeCombat(nouveau, uids, potions) {
  if (!enCommune()) return;
  noterUnCombatLocal(nouveau.cle);
  const { cle, sorte, etape, options } = nouveau;
  const marque = { cle, sorte, etape, uids: [...uids], groupe: options.nuit?.groupe ?? null, potions };
  agir('guerre.combat.commencer', marque).then((reponse) => {
    if (!reponse.ok && combat === nouveau && !combat.issue) annulerLeCombat();
  });
  assurerLeBattement();
}

// Le combat n'a pas pu commencer pour tous : il est oublié, sans rien gagner ni perdre (la scène se referme seule).
function annulerLeCombat() {
  const { etape, cle } = combat;
  combat = null;
  oublierUnCombatLocal(cle);
  emettre('combat_oublie', { etape, aLEcran: false });
}

// Des renforts qu'une autre zone fait venir au début d'un combat (V1, mission B6 : le héros qu'un allié prête) :
// (sorte, options) → [unités en plus], ajoutées à l'équipe.
const renforts = [];
export function declarerUnRenfort(fonction) {
  renforts.push(fonction);
}

// Les suites d'un combat terminé, par sorte (zone, nuit, siege) : jouées là où la partie avance, avec le résultat.
const suites = new Map();
export function declarerSuiteDuCombat(sorte, fonction) {
  suites.set(sorte, [...(suites.get(sorte) || []), fonction]);
}

// L'issue du combat de ce téléphone, en données simples : ce que le meneur joue.
function resultatDuCombat(issue) {
  const { options } = combat;
  const mene = issue === 'victoire' && encoreMene();
  const butin = butinDeLIssue(issue);
  const attaque = attaqueLancee(combat.sorte, options);
  const pertes = combat.equipe.filter((u) => u.vie <= 0).length;
  return {
    cle: combat.cle, sorte: combat.sorte, etape: combat.etape, issue, meneParLeJoueur: mene,
    attaque, lieu: attaque && !options.voisin ? combat.lieu : null, // un voisin ne garde ni étoiles ni couloir appris (voisins.js)
    charge: attaque ? couloirLePlusCharge() : null,
    etoiles: attaque && issue === 'victoire' ? etoilesDeLaVictoire(combat.temps, pertes, longueurDe(combat.sorte, options), mene) : 0,
    chute: attaque && issue === 'defaite' ? couloirDeLaChute() : null,
    uids: combat.equipe.filter((u) => u.uid && !u.troupe).map((u) => u.uid),
    // Les héros tombés (V2, mission M) : le meneur d'une partie commune les blesse quand le combat s'est joué ailleurs.
    chutes: options.apprentissage ? [] : combat.equipe.filter((u) => u.vie <= 0 && u.uid && !u.troupe).map((u) => ({ uid: u.uid, nom: u.nom })),
    tombes: combat.ennemis.filter((u) => u.vie <= 0).map((u) => u.id),
    butin: mene ? fois(butin, reglages().meneParLeJoueur) : butin,
    franchir: Boolean(options.franchir), zone: options.zone ?? null, groupe: options.nuit?.groupe ?? null, ville: options.ville ?? null, village: options.village ?? null, route: options.route ?? null, monstre: options.monstre ?? null, voisin: options.voisin ?? null,
    joute: options.joute ? { id: options.joute.id, places: options.joute.places ?? {}, gestes: options.joute.gestes } : null,
    troupes: combat.equipe.filter((u) => u.troupe).map(({ troupe, nombre, vie, vieMax }) => ({ troupe, nombre, vie, vieMax })),
    garder: combat.sorte === 'donjon', // la descente garde ses membres jusqu'à sa sortie
  };
}

// Joue le résultat d'un combat : le butin, l'expérience, la sorte vue, puis ses suites et les événements. distant : le
// combat s'est joué sur le téléphone d'un autre joueur. Renvoie { butin, experience }.
export function appliquerLeResultat(resultat, distant = false) {
  if (dejaJoue(resultat.cle)) return { butin: {}, experience: 0 };
  noterCommeJoue(resultat.cle);
  noterLaSorte(resultat.sorte);
  const butin = encaisser(lotConnu(resultat.butin || {}));
  const experience = Math.round(experienceDesEnnemis(resultat.tombes || []) * facteurDeGuerre('experience'));
  for (const uid of resultat.uids || []) donnerDeLExperience(uid, experience);
  // Le combat d'un suiveur : ses héros tombés sont blessés ici, là où la partie avance (chez lui, terminer ne blesse pas).
  if (distant && resultat.chutes?.length) blesserLesTombes({ options: {}, equipe: resultat.chutes.map(({ uid, nom }) => ({ uid, nom, vie: 0 })) });
  const { cle, sorte, etape, issue } = resultat;
  emettre('combat_termine', { etape, issue, butin, experience, sorte, cle, distant });
  emettre('combat_joue', { gagne: issue === 'victoire', meneParLeJoueur: Boolean(resultat.meneParLeJoueur) });
  const { gemmes } = resultat.attaque ? noterLAttaque(resultat) : { gemmes: 0 };
  for (const suite of suites.get(sorte) || []) suite(resultat);
  if (issue === 'victoire' && resultat.franchir) {
    emettre('combat_gagne', { etape });
    franchir(etape);
  }
  if (!resultat.garder) finirLaMarque(cle);
  return { butin, experience, gemmes };
}

// La marque du combat est retirée (et le groupe de la nuit qu'il prenait, s'il marche encore, est relâché).
const relacher = [];
export function declarerLeRelachement(fonction) {
  relacher.push(fonction);
}

export function finirLaMarque(cle) {
  const marque = combatsEnCours()[cle];
  if (!marque) return false;
  delete combatsAEcrire()[cle];
  for (const fonction of relacher) fonction(marque);
  return true;
}

// Chez un suiveur : le résultat part au meneur ; il est renvoyé si le lien ou le meneur a manqué (le meneur ne le joue
// qu'une fois : combatsFinis).
const ESSAIS = 4;
const ATTENTE_MS = 2000;
function envoyerLeResultat(resultat, essai = 1) {
  agir('guerre.combat.resultat', resultat).then((reponse) => {
    if (!reponse.ok && essai < ESSAIS) setTimeout(() => envoyerLeResultat(resultat, essai + 1), ATTENTE_MS);
  });
}

function declarerLesActionsDuCombat() {
  declarerAction('guerre.combat.commencer', (marque, auteur) => {
    const pris = new Set(Object.entries(combatsEnCours()).filter(([cle]) => cle !== marque.cle).flatMap(([, c]) => c.uids || []));
    if ((marque.uids || []).some((uid) => pris.has(uid))) return { ok: false, raison: texte(ZONE, 'commune.refus.en_combat') };
    for (const fonction of commencements) {
      const raison = avecLAuteur(auteur, () => fonction(marque, auteur));
      if (raison) return { ok: false, raison: texte(ZONE, `commune.refus.${raison}`) };
    }
    const ancienne = combatsEnCours()[marque.cle];
    combatsAEcrire()[marque.cle] = { pseudo: auteur, uids: [...(marque.uids || [])], sorte: marque.sorte, etape: marque.etape, groupe: marque.groupe ?? null, depuis: ancienne?.depuis ?? maintenant() };
    for (const uid of marque.potions || []) delete partie().potions?.[uid];
    return { ok: true };
  });
  declarerAction('guerre.combat.resultat', (resultat, auteur) => {
    avecLAuteur(auteur, () => appliquerLeResultat(resultat, true));
    return { ok: true };
  });
  declarerAction('guerre.combat.fin', ({ cle }, auteur) => {
    avecLAuteur(auteur, () => finirLaMarque(cle));
    return { ok: true };
  });
}

// Ce que le commencement d'une sorte doit vérifier et marquer chez le meneur (le groupe d'une nuit) : (marque, auteur)
// → raison du refus (texte commune.refus.<raison> de la guerre), ou null.
const commencements = [];
export function declarerLeCommencement(fonction) {
  commencements.push(fonction);
}

export function brancherLeCombatCommun() {
  declarerLesActionsDuCombat();
  brancherLeCombatSansHorloge(() => combat, avancerLeCombat);
  brancherLaLiberation((cle) => finirLaMarque(cle));
  brancherLaFinDeMesCombats((cle) => agir('guerre.combat.fin', { cle }));
}

// preparer : vrai quand le joueur lance le combat depuis la carte (pas pour le capitaine des gérants). auto : les
// compétences et les ultimes partent tout seuls, quel que soit Auto (le capitaine se bat sans scène ni joueur).
export function commencerCombat(numero, uids, { preparer = false, auto = false } = {}) {
  if (raisonDeNePasAttaquer(numero, uids)) return null;
  return demarrer(numero, uids, ennemisDuCamp(numero), 'camp', { franchir: true, prime: true, preparer, auto });
}

// Un combat d'étage de donjon (donjons.js) : ses ennemis, les bonus de l'équipe, la vie restante ; il ne franchit rien
// et n'ajoute pas la prime de l'étape (c'est le donjon entier qui rapporte).
// cle : celle de la descente (partie commune : ses membres restent marqués d'un étage à l'autre).
export function commencerCombatDeDonjon(numero, uids, groupes, modificateurs, vies, cle = null) {
  if (combat && !combat.issue) return null;
  return demarrer(numero, uids, groupes, 'donjon', { franchir: false, prime: false, modificateurs, vies, preparer: true, cle });
}

// L'assaut d'une ville assiégée (villes.js) : sa garnison, renforcée par les murs encore debout ; unitesEnPlus : les troupes
// (même forme que les unités de l'équipe, sans capacité). numero : l'étape qui ouvre la ville (pour le butin rare).
// ville : l'id de la ville assiégée (son résultat le porte jusqu'au meneur).
export function commencerCombatDeSiege(numero, uids, groupes, renfort, unitesEnPlus = [], ville = null) {
  if (combat && !combat.issue) return null;
  return demarrer(numero, uids, groupes, 'siege', { franchir: false, prime: false, renfort, unitesEnPlus, siege: true, ville, preparer: true });
}

// L'attaque d'un village pris (monde.js, V1 mission A5) : ses ennemis, sans murs ni prime ; il ne franchit rien.
// village : son id (le résultat le porte jusqu'au meneur, qui le libère).
export function commencerCombatDeVillage(numero, uids, groupes, village) {
  if (combat && !combat.issue) return null;
  return demarrer(numero, uids, groupes, 'village', { franchir: false, prime: false, village, preparer: true });
}

// Un niveau d'une route (routes.js, V1 mission A7) : ses ennemis, sans murs ni prime ; il ne franchit rien.
// route : « idDeLaRoute:niveau » (le résultat le porte jusqu'au meneur). preparer faux : Passer, sans écran ni étoiles.
export function commencerCombatDeRoute(numero, uids, groupes, route, preparer = true) {
  if (combat && !combat.issue) return null;
  return demarrer(numero, uids, groupes, 'route', { franchir: false, prime: false, route, preparer });
}

// Le combat contre un monstre du dehors (monstres.js, V1 mission A6) : un seul ennemi fort, le personnage du joueur
// (unitesEnPlus) et les membres choisis ; court, sans écran Préparer (comme l'interception), sans prime, il ne franchit
// rien. monstre : son id (le résultat le porte jusqu'au meneur, qui le retire s'il est battu) ; facteur : ce que le rang du
// joueur ajoute à sa vie, son attaque et sa défense.
export function commencerCombatDeMonstre(numero, uids, groupes, unitesEnPlus, monstre, facteur = 1) {
  if (combat && !combat.issue) return null;
  const vieDesEnnemis = (reglages().vieDesEnnemis.monstre ?? 1) * facteur;
  return demarrer(numero, uids, groupes, 'monstre', { franchir: false, prime: false, unitesEnPlus, monstre, renfort: { attaque: facteur, defense: facteur }, vieDesEnnemis });
}

// L'attaque de la copie d'un royaume voisin (voisins.js, V1 mission A8) : sa garnison, d'autant plus forte que la copie
// l'est (facteur : vie, attaque et défense) ; écran Préparer et étoiles, sans prime, il ne franchit rien.
// voisin : son pseudo (le résultat le porte jusqu'au meneur, qui compte le butin et la renommée).
export function commencerCombatDeVoisin(numero, uids, groupes, voisin, facteur = 1) {
  if (combat && !combat.issue) return null;
  const vieDesEnnemis = (reglages().vieDesEnnemis.voisin ?? 1) * facteur;
  return demarrer(numero, uids, groupes, 'voisin', { franchir: false, prime: false, voisin, renfort: { attaque: facteur, defense: facteur }, vieDesEnnemis, preparer: true });
}

// Un combat entre joueurs (V2, mission M) : le serveur a figé le départ ({ id, graine, armee, groupes, facteur }) ; le
// combat est préparé par simulation.js, comme le serveur le rejouera, puis habillé (noms, images). Il attend l'écran de
// préparation ; ses gestes sont notés (options.joute) et partent au serveur à la fin (voisins.js).
export function commencerCombatDeJoute(numero, depart, voisin, rejeu = null) {
  if (combat && !combat.issue) return null;
  const prepare = preparerLaJoute(donnees(), depart);
  for (const unite of prepare.equipe) {
    const { genre, id } = depart.armee.find((m) => m.uid === unite.uid);
    Object.assign(unite, { nom: texte(ZONE, `${genre === 'bete' ? 'bete' : 'heros'}.${id}.nom`), image: imageDuCombattant(genre, id), portrait: portraitDuCombattant(genre, id) });
  }
  for (const unite of prepare.ennemis) {
    const apparence = ficheDeLEnnemi(unite.id).apparence ?? unite.id;
    Object.assign(unite, { nom: texte(ZONE, `ennemi.${unite.id}.nom`), image: imageDuCombattant('ennemi', apparence), portrait: portraitDuCombattant('ennemi', apparence), type: typeDeLEnnemi(unite.id) });
  }
  // rejeu : { places, gestes } d'un combat déjà joué, qu'on regarde (rien n'est gagné, perdu ni envoyé).
  const joute = { id: depart.id, gestes: [], places: null, pas: 0, reste: 0, auto: false, rejeu: rejeu ? { file: [...rejeu.gestes], auto: false } : null };
  const options = { franchir: false, prime: false, voisin, preparer: !rejeu, joute };
  const uids = prepare.equipe.map((u) => u.uid);
  combat = {
    ...prepare, etape: numero, sorte: 'voisin', lieu: null, appris: null, depart: null, butin: null, options, cle: options.cle || nouvelleCle(),
    enPreparation: !rejeu, enPause: false, acceleration: reglages().accelerations[0], mene: false,
  };
  if (rejeu) poserLesPlaces(combat, rejeu.places);
  else marquerLeCombat(combat, uids, []);
  emettre('combat_commence', { etape: numero, uids: rejeu ? [] : [...uids] });
  if (combat.enPreparation) emettre('combat_prepare', { lieu: lieuDeLAttaque() });
  return combat;
}

// Vrai pendant qu'on regarde un combat déjà joué : les gestes du joueur n'y changent rien.
function enRejeu() {
  return Boolean(combat?.options.joute?.rejeu);
}

// Le combat d'une zone sous le brouillard ou d'une ruine occupée (zones.js) : ses ennemis, le personnage du joueur
// (unitesEnPlus) et les membres choisis ; il ne franchit rien et n'ajoute pas de prime. zone : { zone } ou { batiment }.
export function commencerCombatDeZone(numero, uids, groupes, unitesEnPlus, zone) {
  if (combat && !combat.issue) return null;
  return demarrer(numero, uids, groupes, 'zone', { franchir: false, prime: false, unitesEnPlus, zone, preparer: true });
}

// L'interception d'un groupe pendant une attaque de nuit (interception.js) : les ennemis du groupe, le personnage du
// joueur (unitesEnPlus) et les membres au repos ; il ne franchit rien et n'ajoute pas de prime. nuit : { groupe }.
// Pas d'écran Préparer : l'interception part tout de suite.
export function commencerCombatDeNuit(numero, uids, groupes, unitesEnPlus, nuit) {
  if (combat && !combat.issue) return null;
  return demarrer(numero, uids, groupes, 'nuit', { franchir: false, prime: false, unitesEnPlus, nuit });
}

// Un combat d'apprentissage du début de l'histoire (apprentissage.js, phase 8, mission Jorys 5) : pas d'écran Préparer,
// pas de Passer, pas de butin. auto : les compétences et l'ultime partent tout seuls (la démonstration) ; jauges :
// { personnage, heros } la part de la jauge d'ultime remplie au départ ; vieDesEnnemis : celle de la bande, à la place de
// combat.vieDesEnnemis.apprentissage (undefined : celle-ci).
export function commencerCombatDApprentissage(numero, uids, groupes, unitesEnPlus, { auto = false, jauges = {}, vieDesEnnemis } = {}) {
  if (combat && !combat.issue) return null;
  const nouveau = demarrer(numero, uids, groupes, 'apprentissage', { franchir: false, prime: false, unitesEnPlus, apprentissage: true, auto, vieDesEnnemis });
  const { jauge } = reglages().ultime;
  for (const unite of nouveau.equipe) {
    const part = unite.uid === UID_DU_PERSONNAGE ? jauges.personnage : jauges.heros;
    if (unite.ultime && part) unite.jauge = Math.min(jauge - 1, Math.round(jauge * part));
  }
  return nouveau;
}

// Le terrain où se joue le combat (clé combat.lieux) : route, camp, rempart, donjon ou interieur.
export function lieuDuCombat() {
  if (!combat) return null;
  const sorte = combat.options.zone?.batiment ? 'ruine' : combat.sorte;
  return reglages().lieux[sorte] || reglages().lieux.camp;
}

// Le lieu attaqué, en un id : sorte:identifiant (camp:3, zone:<zone ou bâtiment>, ville:<id>, donjon:<étape>).
export function lieuDeLAttaque() {
  return combat ? combat.lieu : null;
}

function lieuDe(sorte, etape, { zone, ville, village, route, voisin }) {
  return `${sorte === 'siege' ? 'ville' : sorte}:${zone?.zone ?? zone?.batiment ?? ville ?? village ?? route ?? voisin ?? etape}`;
}

// Un combat d'attaque : lancé par le joueur depuis l'écran de préparation (pas la nuit, pas le capitaine des gérants).
function attaqueLancee(sorte, options) {
  return Boolean(options.preparer) && reglages().preparer.includes(sorte);
}

// Une copie à neuf des options d'un combat (ses unités en plus ne portent alors rien du combat joué).
function copier(options) {
  return JSON.parse(JSON.stringify(options));
}

// L'ennemi apprend (V1, mission A4) : le couloir le plus chargé de la dernière attaque du lieu est renforcé (attaque et défense
// de ceux qui y sont, combat.renfortAppris). Renvoie ce couloir, ou null s'il n'y a rien appris ou personne dedans.
function renforcerLeCouloirAppris(ennemis, sorte, options, lieu) {
  const couloir = attaqueLancee(sorte, options) && reglages().apprend.includes(sorte) ? couloirAppris(lieu) : null;
  const gardiens = ennemis.filter((u) => u.couloir === couloir);
  const { attaque, defense } = reglages().renfortAppris;
  for (const unite of gardiens) Object.assign(unite, { attaque: unite.attaque * attaque, defense: unite.defense * defense });
  return gardiens.length ? couloir : null;
}

// Le couloir où l'équipe est la plus chargée (le plus de combattants, puis le plus de force).
function couloirLePlusCharge() {
  const poids = (couloir) => combat.equipe.filter((u) => u.couloir === couloir);
  const force = (couloir) => poids(couloir).reduce((total, u) => total + u.attaque, 0);
  return COULOIRS.reduce((a, b) => ((poids(b).length - poids(a).length || force(b) - force(a)) > 0 ? b : a));
}

// Le couloir du premier combattant tombé : là où l'ennemi était trop fort.
function couloirDeLaChute() {
  return combat.equipe.filter((u) => u.tombeA !== undefined).sort((a, b) => a.tombeA - b.tombeA)[0]?.couloir ?? null;
}

// La part de vie restante de chaque membre de l'équipe à la fin du combat : { uid: 0 à 1 }.
export function viesRestantes() {
  return Object.fromEntries((combat?.equipe || []).map((u) => [u.uid, u.vie / u.vieMax]));
}

const enVie = (unites) => unites.filter((u) => u.vie > 0);

// Le calcul du combat (dégâts, cibles, capacités, Auto) est dans simulation.js, pur, que le serveur rejoue pour un
// combat entre joueurs (V2, mission M). Ici, la simulation du combat en cours : elle émet les événements du combat et
// passe par terminer quand l'issue tombe.
let simulation = null;
function sim() {
  if (simulation?.combat !== combat) {
    const duree = combat.options.joute ? dureeMaxDeJoute(donnees()) : reglages().dureeMax * longueurDe(combat.sorte, combat.options);
    simulation = { combat, gestes: creerSimulation(donnees(), combat, { signaler: emettre, contre: (source, cible) => multiplicateurDeContre(source, cible), dureeMax: duree, finir: terminer }) };
  }
  return simulation.gestes;
}

// La clé de l'ennemi marqué, s'il est encore debout ; sinon null.
export function cibleMarquee() {
  return combat?.ennemis.some((u) => u.cle === combat.marque && u.vie > 0) ? combat.marque : null;
}

// Toucher un ennemi le marque : toute l'équipe le vise. Le retoucher enlève la marque. Renvoie la marque.
export function marquerLaCible(cle) {
  if (!combat || combat.issue || combat.enPreparation || enRejeu()) return null;
  if (!combat.ennemis.some((u) => u.cle === cle && u.vie > 0)) return cibleMarquee();
  noterLeGeste('m', cle);
  combat.marque = combat.marque === cle ? null : cle;
  return combat.marque;
}

// Vrai tant que le combat peut encore être « Mené par toi » : montré au joueur, jamais en Auto, pas passé.
export function encoreMene() {
  return Boolean(combat?.mene && combat.aLEcran);
}

export function competencePrete(unite) {
  return Boolean(unite.competence) && unite.recharge <= 0 && unite.vie > 0;
}

export function ultimePret(unite) {
  return Boolean(unite.ultime) && unite.jauge >= reglages().ultime.jauge && unite.vie > 0;
}

// Le geste d'un combat entre joueurs, noté avec le pas où il tombe : le serveur le rejouera au même instant.
function noterLeGeste(sorte, cible) {
  const joute = combat?.options.joute;
  if (joute && !combat.issue) joute.gestes.push([joute.pas, sorte, cible]);
}

// Lance la compétence d'un membre de l'équipe ; elle revient après sa recharge.
export function lancerCapacite(uid) {
  if (!combat || combat.issue || combat.enPreparation || enRejeu()) return false;
  const avant = combat.options.joute?.gestes.length;
  noterLeGeste('c', uid);
  const lancee = sim().lancerCapacite(uid);
  if (!lancee && avant !== undefined) combat.options.joute.gestes.length = avant;
  return lancee;
}

// Lance l'ultime d'un membre de l'équipe, quand sa jauge est pleine ; elle repart de zéro.
export function lancerUltime(uid) {
  if (!combat || combat.issue || combat.enPreparation || enRejeu()) return false;
  const avant = combat.options.joute?.gestes.length;
  noterLeGeste('u', uid);
  const lance = sim().lancerUltime(uid);
  if (!lance && avant !== undefined) combat.options.joute.gestes.length = avant;
  return lance;
}

function additionner(lots) {
  const total = {};
  for (const lot of lots) for (const [id, n] of Object.entries(lot)) total[id] = (total[id] || 0) + n;
  return total;
}

function fois(lot, facteur) {
  return Object.fromEntries(Object.entries(lot).map(([id, n]) => [id, n * facteur]));
}

// Le butin de l'issue, avec les bonus des autres zones (les pages du journal : bonus.js).
function butinDeLIssue(issue) {
  return fois(butinSansBonus(issue), facteurDeGuerre('butin'));
}

function butinSansBonus(issue) {
  if (combat.options.apprentissage) return {};
  const tombes = additionner(combat.ennemis.filter((u) => u.vie <= 0).map((u) => u.butin));
  if (issue === 'victoire' && combat.options.prime) return additionner([tombes, fois(etapeNumero(combat.etape).butinParHeure, reglages().primeDeVictoire)]);
  if (issue === 'victoire') return tombes;
  if (issue === 'fuite') return fois(tombes, reglages().partDeLaFuite);
  if (issue === 'defaite' && attaqueLancee(combat.sorte, combat.options)) return fois(butinPrevu(), reglages().partEnCasDeDefaite);
  return {};
}

// Le butin que rapporterait une victoire (tous les ennemis tombés, plus la prime d'un camp) : la part d'une défaite s'y mesure.
function butinPrevu() {
  const tous = additionner(combat.ennemis.map((u) => u.butin));
  return combat.options.prime ? additionner([tous, fois(etapeNumero(combat.etape).butinParHeure, reglages().primeDeVictoire)]) : tous;
}

// L'expérience du combat (phase 7, mission Jorys 4) : chaque héros de l'équipe en reçoit pour les ennemis tombés, quelle
// que soit l'issue (appliquerLeResultat).

// La fin du combat de ce téléphone. Là où la partie avance (solo, meneur), son résultat se joue tout de suite. Chez un
// suiveur, le butin et l'expérience montrés sont ceux du calcul, les événements ne servent qu'à ce téléphone (scène,
// effets, descente), et le résultat part au meneur.
function terminer(issue) {
  // Un combat qu'on regarde : son issue s'affiche, rien n'est joué (ni butin, ni expérience, ni blessure, ni envoi).
  if (enRejeu()) {
    Object.assign(combat, { issue, enPreparation: false, butin: {}, experience: 0, etoiles: 0, chute: null, meneParLeJoueur: false });
    return;
  }
  const resultat = resultatDuCombat(issue);
  combat.issue = issue;
  combat.enPreparation = false;
  combat.meneParLeJoueur = resultat.meneParLeJoueur;
  Object.assign(combat, { etoiles: resultat.etoiles, chute: resultat.chute });
  if (jeMene()) {
    blesserLesTombes(combat);
    // Dans une partie commune, le meneur dit que c'est son combat (les autres en ont le message court).
    Object.assign(combat, avecLAuteur(moi(), () => appliquerLeResultat(resultat)));
    if (!resultat.garder) oublierUnCombatLocal(combat.cle);
    return;
  }
  combat.butin = lotConnu(resultat.butin);
  combat.experience = Math.round(experienceDesEnnemis(resultat.tombes) * facteurDeGuerre('experience'));
  emettre('combat_termine', { etape: combat.etape, issue, butin: combat.butin, experience: combat.experience, sorte: combat.sorte, cle: combat.cle, distant: false });
  if (issue === 'victoire' && combat.options.franchir) emettre('combat_gagne', { etape: combat.etape });
  if (!resultat.garder) oublierUnCombatLocal(combat.cle);
  envoyerLeResultat(resultat);
}

function verifierLaFin() {
  sim().verifierLaFin();
}

export function fuir() {
  if (!combat || combat.issue) return false;
  noterLeGeste('f', null);
  terminer('fuite');
  return true;
}

// Le combat terminé est oublié quand le joueur a vu le résultat.
export function oublierLeCombat() {
  if (!combat?.issue) return;
  const { etape, aLEcran } = combat;
  combat = null;
  emettre('combat_oublie', { etape, aLEcran: Boolean(aLEcran) });
}

// Rejouer (V1, mission A4) : après une défaite d'attaque, le même combat recommence tout de suite, équipe et ennemis à neuf,
// avec l'écran de préparation. Renvoie le nouveau combat, ou null. Le combat perdu est oublié sans combat_oublie : un rapport
// de nuit qui attend s'ouvre à la fin du combat recommencé.
export function peutRejouer() {
  return combat?.issue === 'defaite' && Boolean(combat.depart);
}

export function rejouerLeCombat() {
  if (!peutRejouer()) return null;
  const { numero, uids, groupes, sorte, options } = combat.depart;
  combat = null;
  return demarrer(numero, uids, groupes, sorte, copier(options));
}

// Vrai quand le combat en cours est montré au joueur (la scène de combat l'a ouvert : monterLesCartesDuCombat) et pas
// encore oublié : ce qui s'ouvrirait par-dessus son résultat (le rapport d'une nuit) attend combat_oublie.
export function combatALEcran() {
  return Boolean(combat?.aLEcran);
}

// ----- Préparer, Auto, ×2, Passer -----

// Préparation : pose un combattant (sa cle) dans une case (ligne, couloir). Gardé au lancement de la bataille.
export function placerDansLaCase(cle, ligne, couloir) {
  const unite = combat?.enPreparation && combat.equipe.find((u) => u.cle === cle);
  if (!unite || !LIGNES.includes(ligne) || !COULOIRS.includes(couloir)) return false;
  Object.assign(unite, { ligne, couloir });
  ordonner(combat.equipe);
  return true;
}

// « Comme la dernière fois » : chacun reprend sa place gardée (ou celle par défaut).
export function reprendreLesPlacesGardees() {
  if (!combat?.enPreparation) return false;
  placerLEquipe(combat.equipe);
  return true;
}

// « À l'assaut » : les places sont gardées pour les combats suivants (la nuit et l'interception les reprennent), et la
// bataille commence (fin de l'écran de préparation).
export function lancerLaBataille() {
  if (!combat?.enPreparation) return false;
  combat.equipe.forEach(garderLaPlace);
  // Un combat entre joueurs : les places choisies partent au serveur, et l'armée reprend l'ordre qu'il rejouera.
  if (combat.options.joute) {
    combat.options.joute.places = Object.fromEntries(combat.equipe.map((u) => [u.cle, [u.ligne, u.couloir]]));
    poserLesPlaces(combat, combat.options.joute.places);
  }
  combat.enPreparation = false;
  return true;
}

// La scène met le combat en pause pendant qu'une bulle du mentor parle.
export function mettreEnPause(pause) {
  if (combat) combat.enPause = Boolean(pause);
}

// ×2 : passe à la vitesse suivante (clé combat.accelerations). Renvoie la nouvelle vitesse.
export function changerLaVitesse() {
  if (!combat) return 1;
  const vitesses = reglages().accelerations;
  combat.acceleration = vitesses[(vitesses.indexOf(combat.acceleration) + 1) % vitesses.length];
  return combat.acceleration;
}

// Passer (P37) : pas pour le premier combat de chaque sorte, ni pour un combat d'apprentissage (Jorys 5).
export function peutPasser() {
  return Boolean(combat && !combat.issue && !combat.options.apprentissage && sorteDejaVue(combat.sorte));
}

// Le combat se joue tout de suite en auto, avec le même calcul, jusqu'à son issue (au plus dureeMax).
export function passerLeCombat() {
  if (!peutPasser()) return false;
  lancerLaBataille();
  combat.mene = false;
  while (!combat.issue) {
    if (combat.options.joute) avancerLaJoute(pasDeJoute(donnees()), true);
    else avancer(reglages().pasDuPasser, true);
  }
  return true;
}

// Le combat avance de secondes : chacun frappe quand son attente est écoulée (simulation.js). Auto : l'ultime dès que
// la jauge est pleine ; la compétence retardAuto secondes après qu'elle est prête.
function avancer(secondes, auto = autoActif()) {
  sim().avancer(secondes, auto);
}

// Les gestes notés d'un combat qu'on regarde, rejoués au pas où ils sont tombés (comme rejouerLaJoute de simulation.js).
function rejouerLesGestes(joute) {
  const { rejeu } = joute;
  while (rejeu.file.length && rejeu.file[0][0] <= joute.pas && !combat.issue) {
    const [, sorte, cible] = rejeu.file.shift();
    if (sorte === 'c') sim().lancerCapacite(cible);
    else if (sorte === 'u') sim().lancerUltime(cible);
    else if (sorte === 'm') { if (combat.ennemis.some((u) => u.cle === cible && u.vie > 0)) combat.marque = combat.marque === cible ? null : cible; }
    else if (sorte === 'a') rejeu.auto = Boolean(cible);
    else if (sorte === 'f') terminer('fuite');
  }
}

// Un combat entre joueurs avance par pas fixes (pasDeJoute), les mêmes que le serveur rejouera ; un changement d'Auto
// est un geste noté. Le temps qui ne remplit pas un pas attend le tic suivant.
function avancerLaJoute(secondes, auto) {
  const { joute } = combat.options;
  const pas = pasDeJoute(donnees());
  joute.reste += secondes;
  while (joute.reste >= pas && !combat.issue) {
    if (joute.rejeu) rejouerLesGestes(joute);
    else if (auto !== joute.auto) {
      noterLeGeste('a', auto);
      joute.auto = auto;
    }
    if (combat.issue) break;
    joute.reste -= pas;
    sim().avancer(pas, joute.rejeu ? joute.rejeu.auto : auto);
    if (!combat.issue) joute.pas += 1;
  }
}

// À chaque tic de l'horloge (pas pendant Préparer ni pendant une bulle du mentor), à la vitesse choisie (×2).
export function avancerLeCombat(secondes) {
  if (!combat || combat.issue || combat.enPreparation || combat.enPause) return;
  if (autoActif()) combat.mene = false;
  if (combat.options.joute) avancerLaJoute(secondes * combat.acceleration, autoActif());
  else avancer(secondes * combat.acceleration, autoActif() || Boolean(combat.options.auto));
}
