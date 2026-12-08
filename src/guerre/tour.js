// La tour sans fin (V3, mission JA5 ; conception §3.14) : des étages tirés au hasard avec la graine de la course (la même
// graine rejoue la même course), de plus en plus durs, sans dernier étage. Après chaque étage gagné, un bonus parmi trois ;
// les bonus se cumulent pendant la course et se perdent à sa fin. Une défaite finit la course et ne coûte rien (ni blessure,
// ni perte). Le record reste : il paie par jour réel (réclamé à la porte) et donne des paliers une seule fois.
// Réglages : data/guerre/equilibrage.json, clé tour (les bonus des donjons sont repris de la clé donjons).
// État : etat.guerre.tour = { record, course, dernierJour, paliers } ; la course (graine, étage, équipe, bonus, vie) survit
// à un rechargement ; le combat d'un étage, lui, se rejoue.
// Le combat d'un étage est un combat de donjon (combat.js), renforcé ici avant l'écran de préparation.
// Événements émis : tour_etage_gagne, tour_record.

import { ecouter, emettre, jeMene, numeroDuJour } from '../socle/noyau/noyau.js';
import { GEMME, encaisser } from '../socle/economie/economie.js';
import { donnerUnCoffre, estDebloque } from '../ville/ville.js';
import { creerGenerateur } from './simulation.js';
import { donnees, partie } from './etat.js';
import { donnerDeLExperience, membre } from './heros.js';
import { membresOccupes } from './expeditions.js';
import { combatEnCours, commencerCombatDeDonjon } from './combat.js';
import { donjonsOuverts } from './donjons.js';
import { enCommune } from './commun.js';

const OR = 'or';
const MELANGE = 7919;

// Le combat d'étage en cours (en mémoire : un rechargement le rejoue).
let combatDeLaTour = null;
// La dernière nouvelle de la course, pour la fenêtre : { sorte: 'fin', etage } ou { sorte: 'souffle' }, ou null.
let nouvelle = null;

export function derniereNouvelle() {
  return nouvelle;
}

export function oublierLaNouvelle() {
  nouvelle = null;
}

function reglages(g = donnees()) {
  return g.tour;
}

export function etatDeLaTour() {
  return partie().tour;
}

export function courseEnCours() {
  return etatDeLaTour().course;
}

export function recordDeLaTour() {
  return etatDeLaTour().record;
}

// ----- L'étage, pur : (numéro, graine) → toujours le même étage -----

function tirerDansLaListe(aleatoire, liste) {
  return liste[Math.floor(aleatoire() * liste.length)];
}

// La force d'un étage : croissance^(n − 1), sans plafond.
export function forceDeLEtage(n, g = donnees()) {
  return Math.pow(reglages(g).croissance, Math.max(0, n - 1));
}

// L'étage n de la course de cette graine : { numero, faction, ennemis: [{ id, nombre }], force, boss }.
export function etageDeLaTour(n, graine, g = donnees()) {
  const r = reglages(g);
  const aleatoire = creerGenerateur((Number(graine) || 0) * MELANGE + n);
  const faction = tirerDansLaListe(aleatoire, r.factions);
  const fiches = Object.entries(g.ennemis).filter(([id, f]) => !id.startsWith('_') && f.faction === faction).map(([id, f]) => ({ id, ...f }));
  const rangMax = Math.min(r.rangMax, 1 + Math.floor((n - 1) / r.etagesParRang));
  const candidats = fiches.filter((f) => !f.boss && f.rang <= rangMax);
  const boss = n % r.bossTousLes === 0 ? fiches.filter((f) => f.boss).sort((a, b) => a.rang - b.rang)[0] : null;
  const ennemis = boss ? [{ id: boss.id, nombre: 1 }] : [];
  let unites = ennemis.length;
  // Le boss prend sa part du budget de l'étage : un étage de boss n'est pas un mur.
  let reste = Math.min(r.budgetMax, r.budgetDeBase + r.budgetParEtage * (n - 1)) - (boss ? boss.menace : 0);
  while (reste > 0 && unites < r.unitesMax && candidats.length) {
    const fiche = tirerDansLaListe(aleatoire, candidats);
    const [minimum, maximum] = fiche.groupe;
    const voulu = minimum + Math.floor(aleatoire() * (maximum - minimum + 1));
    const nombre = Math.max(1, Math.min(voulu, Math.floor(reste / fiche.menace), r.unitesMax - unites));
    const deja = ennemis.find((e) => e.id === fiche.id);
    if (deja) deja.nombre += nombre;
    else ennemis.push({ id: fiche.id, nombre });
    unites += nombre;
    reste -= nombre * fiche.menace;
  }
  return { numero: n, faction, ennemis, force: forceDeLEtage(n, g), boss: Boolean(boss) };
}

// ----- Les bonus -----

// La fiche d'un bonus de la tour : celle de la liste de la tour, complétée par celle des donjons (même id).
export function ficheDuBonusDeLaTour(id, g = donnees()) {
  const entree = reglages(g).bonus.find((b) => b.id === id);
  if (!entree) return null;
  return { ...g.donjons.bonus.find((b) => b.id === id), ...entree };
}

// Les bonus proposés après l'étage n : bonusProposes différents, tirés selon leur rareté (même graine, même tirage).
export function tirerLesBonus(n, graine, pris = [], g = donnees()) {
  const r = reglages(g);
  const aleatoire = creerGenerateur((Number(graine) || 0) * MELANGE + n + r.bonus.length * MELANGE);
  let restants = r.bonus.filter((b) => !(b.unique && pris.includes(b.id)));
  const tires = [];
  while (tires.length < r.bonusProposes && restants.length) {
    const total = restants.reduce((somme, b) => somme + (r.raretes[b.rarete] ?? 1), 0);
    let tirage = aleatoire() * total;
    const bonus = restants.find((b) => (tirage -= r.raretes[b.rarete] ?? 1) < 0) || restants[restants.length - 1];
    tires.push(bonus.id);
    restants = restants.filter((b) => b.id !== bonus.id);
  }
  return tires;
}

const produit = (fiches, type, signe = 1) => fiches.filter((b) => b.type === type).reduce((total, b) => total * (1 + signe * b.valeur), 1);

// Ce que les bonus pris font à l'équipe : { attaque, defense, vitesse } (multiplicateurs), selon la faction de l'étage.
export function modificateursDeLaTour(bonus, faction, g = donnees()) {
  const fiches = bonus.map((id) => ficheDuBonusDeLaTour(id, g)).filter(Boolean);
  const contre = fiches.filter((b) => b.type === 'faction' && b.faction === faction);
  return { attaque: produit(fiches, 'attaque') * produit(contre, 'faction'), defense: produit(fiches, 'defense'), vitesse: produit(fiches, 'vitesse') };
}

// Renforce un combat préparé (ses unités : { equipe, ennemis }) pour l'étage : la force de l'étage sur les ennemis, puis
// les bonus qui ne passent pas par les modificateurs (vie, recharge, jauge, ennemis affaiblis). Pur : le banc d'essai
// l'appelle aussi.
export function renforcerLEtage(c, etage, bonus, g = donnees()) {
  const r = reglages(g);
  const fiches = bonus.map((id) => ficheDuBonusDeLaTour(id, g)).filter(Boolean);
  const f = etage.force;
  const vieEnnemie = f * produit(fiches, 'vieEnnemie', -1);
  const attaqueEnnemie = f * produit(fiches, 'affaiblir', -1);
  const defenseEnnemie = (1 + (f - 1) * r.partDeDefense) * produit(fiches, 'armure', -1);
  for (const u of c.ennemis) {
    // Un boss de la tour n'a que partDuBoss de sa vie et de son attaque (il vient seul de son rang, chaque dizaine d'étages).
    const boss = g.ennemis[u.id]?.boss ? r.partDuBoss : 1;
    Object.assign(u, { vieMax: Math.max(1, Math.round(u.vieMax * vieEnnemie * boss)), vie: Math.max(1, Math.round(u.vie * vieEnnemie * boss)), attaque: u.attaque * attaqueEnnemie * boss, defense: u.defense * defenseEnnemie });
  }
  const vie = produit(fiches, 'vie');
  const recharge = fiches.filter((b) => b.type === 'recharge').reduce((total, b) => total * (1 - b.valeur), 1);
  const jauge = Math.min(1, fiches.filter((b) => b.type === 'jauge').reduce((total, b) => total + b.valeur, 0)) * g.combat.ultime.jauge;
  for (const u of c.equipe) {
    Object.assign(u, { vieMax: Math.round(u.vieMax * vie), vie: Math.max(1, Math.round(u.vie * vie)), rechargeMax: u.rechargeMax * recharge, recharge: u.recharge * recharge });
    if (u.ultime) u.jauge = Math.max(u.jauge || 0, jauge);
  }
  return c;
}

// ----- Ouvrir, entrer, combattre -----

// La tour ouvre avec les donjons (même condition, clé tour.ouvreAvec).
export function tourOuverte() {
  return estDebloque(reglages().ouvreAvec) || donjonsOuverts();
}

// Pourquoi on ne peut pas entrer : 'ferme', 'commune' (un suiveur d'une partie commune), 'course' (déjà en cours),
// 'equipe', ou null.
export function raisonDeNePasEntrerDansLaTour(uids) {
  if (!tourOuverte()) return 'ferme';
  if (enCommune() && !jeMene()) return 'commune';
  if (courseEnCours()) return 'course';
  const occupes = membresOccupes();
  if (!uids.length || uids.length > donnees().expeditions.membresMax || uids.some((uid) => occupes.has(uid) || !membre(uid))) return 'equipe';
  return null;
}

export function entrerDansLaTour(uids) {
  if (raisonDeNePasEntrerDansLaTour(uids)) return null;
  const graine = Math.floor(Math.random() * 1e9);
  nouvelle = null;
  etatDeLaTour().course = { graine, etage: 0, uids: [...uids], bonus: [], vies: Object.fromEntries(uids.map((uid) => [uid, 1])), propositions: [], phase: 'salle', souffle: false };
  return courseEnCours();
}

// L'étage à combattre (le suivant de ceux gagnés), ou null.
export function etageACombattre() {
  const course = courseEnCours();
  return course ? etageDeLaTour(course.etage + 1, course.graine) : null;
}

// Les membres de la course qui peuvent se battre maintenant (pas partis ailleurs entre deux étages).
export function membresDeLaCourse() {
  const occupes = membresOccupes();
  return (courseEnCours()?.uids || []).filter((uid) => membre(uid) && !occupes.has(uid));
}

// Pourquoi l'étage ne peut pas se combattre : 'course' (pas de course, ou un bonus à choisir), 'combat', 'equipe', ou null.
export function raisonDeNePasCombattre() {
  const course = courseEnCours();
  if (!course || course.phase !== 'salle') return 'course';
  if (combatEnCours() && !combatEnCours().issue) return 'combat';
  if (!membresDeLaCourse().length) return 'equipe';
  return null;
}

// Le numéro de l'étape qui prête au combat d'étage son décor de donjon (le premier donjon de la carte).
function etapeDuDecor() {
  return donnees().carte.etapes.find((etape) => etape.etages)?.numero ?? 1;
}

// Lance le combat de l'étage. Renvoie le combat, ou null.
export function combattreLEtageDeLaTour() {
  if (raisonDeNePasCombattre()) return null;
  const course = courseEnCours();
  const etage = etageACombattre();
  const uids = membresDeLaCourse();
  const combat = commencerCombatDeDonjon(etapeDuDecor(), uids, etage.ennemis, modificateursDeLaTour(course.bonus, etage.faction), course.vies);
  if (!combat) return null;
  renforcerLEtage(combat, etage, course.bonus);
  // Ni étoiles ni lieu appris (la tour n'est pas un donjon de la carte), ni blessure (une défaite ne coûte rien).
  combat.lieu = null;
  combat.options.sansBlessure = true;
  combatDeLaTour = combat.cle;
  return combat;
}

// ----- Après le combat -----

function bonusDuType(type) {
  return courseEnCours().bonus.map((id) => ficheDuBonusDeLaTour(id)).filter((b) => b?.type === type);
}

function soigner(part) {
  const course = courseEnCours();
  for (const uid of course.uids) course.vies[uid] = Math.min(1, (course.vies[uid] ?? 1) + part);
}

// Ce que les bonus butin et expérience ajoutent à ce que l'étage a rapporté.
function ajouterLesBonusDeLEtage(butin, experience, uids) {
  const part = bonusDuType('butin').reduce((total, b) => total + b.valeur, 0);
  if (part > 0) encaisser(Object.fromEntries(Object.entries(butin || {}).map(([id, n]) => [id, Math.floor(n * part)]).filter(([, n]) => n > 0)));
  const sagesse = bonusDuType('experience').reduce((total, b) => total + b.valeur, 0);
  if (sagesse > 0 && experience > 0) for (const uid of uids) donnerDeLExperience(uid, Math.round(experience * sagesse));
}

// Le record monte : l'événement, puis les paliers jamais payés jusqu'au nouveau record.
function noterLeRecord(etage) {
  const tour = etatDeLaTour();
  if (etage <= tour.record) return;
  const avant = tour.record;
  tour.record = etage;
  emettre('tour_record', { record: etage, avant });
  payerLesPaliers();
}

// Le contenu d'un palier (multiple de paliers.tous) : { gemmes, coffre } (coffre : une rareté, ou null).
export function contenuDuPalier(palier) {
  const { gemmes, coffres } = reglages().paliers;
  return { gemmes, coffre: coffres.find((c) => palier % c.tous === 0)?.rarete ?? null };
}

// Le prochain palier à atteindre (au-dessus du record).
export function prochainPalier() {
  const { tous } = reglages().paliers;
  return (Math.floor(recordDeLaTour() / tous) + 1) * tous;
}

function payerLesPaliers() {
  const tour = etatDeLaTour();
  const { tous } = reglages().paliers;
  for (let palier = tour.paliers + tous; palier <= tour.record; palier += tous) {
    const { gemmes, coffre } = contenuDuPalier(palier);
    encaisser({ [GEMME]: gemmes });
    if (coffre) donnerUnCoffre(coffre);
    tour.paliers = palier;
  }
}

function apresLeCombat({ issue, butin, experience, cle, distant }) {
  const course = courseEnCours();
  if (distant || !course || cle !== combatDeLaTour) return;
  combatDeLaTour = null;
  const uids = membresDeLaCourse();
  if (issue !== 'victoire') {
    if (bonusDuType('souffle').length && !course.souffle) {
      course.souffle = true;
      course.vies = Object.fromEntries(course.uids.map((uid) => [uid, 1]));
      nouvelle = { sorte: 'souffle' };
      return;
    }
    nouvelle = { sorte: 'fin', etage: course.etage };
    finirLaCourse();
    return;
  }
  const vies = combatEnCours()?.equipe || [];
  for (const u of vies) if (u.uid && course.uids.includes(u.uid)) course.vies[u.uid] = Math.max(0, u.vie / u.vieMax);
  course.etage += 1;
  ajouterLesBonusDeLEtage(butin, experience, uids);
  soigner(bonusDuType('soinParEtage').reduce((total, b) => total + b.valeur, 0));
  noterLeRecord(course.etage);
  emettre('tour_etage_gagne', { etage: course.etage, record: recordDeLaTour() });
  course.propositions = tirerLesBonus(course.etage, course.graine, course.bonus);
  course.phase = 'choix';
}

export function choisirLeBonusDeLaTour(id) {
  const course = courseEnCours();
  if (!course || course.phase !== 'choix' || !course.propositions.includes(id)) return false;
  const fiche = ficheDuBonusDeLaTour(id);
  if (fiche.type === 'soin') soigner(fiche.valeur);
  course.bonus.push(id);
  course.propositions = [];
  course.phase = 'salle';
  return true;
}

// Fin de la course (défaite ou abandon) : les bonus se perdent, le record reste. Rien d'autre ne change.
export function finirLaCourse() {
  if (combatEnCours() && !combatEnCours().issue && combatEnCours().cle === combatDeLaTour) return false;
  etatDeLaTour().course = null;
  return true;
}

// ----- La récompense du jour -----

// Ce que le record paie aujourd'hui : { or, experience } (par héros), ou null (déjà réclamée, ou pas de record).
export function recompenseDuJour() {
  const tour = etatDeLaTour();
  if (!tour.record || tour.dernierJour === numeroDuJour()) return null;
  const { orParEtage, experienceParEtage } = reglages().jour;
  return { or: tour.record * orParEtage, experience: tour.record * experienceParEtage };
}

export function reclamerLaRecompenseDuJour() {
  const recompense = recompenseDuJour();
  if (!recompense || (enCommune() && !jeMene())) return null;
  etatDeLaTour().dernierJour = numeroDuJour();
  const butin = encaisser({ [OR]: recompense.or });
  for (const heros of partie().heros) donnerDeLExperience(heros.uid, recompense.experience);
  return { ...recompense, or: butin[OR] ?? recompense.or };
}

export function brancherLaTour() {
  ecouter('combat_termine', apresLeCombat);
}
