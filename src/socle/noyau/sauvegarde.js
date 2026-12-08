// La sauvegarde de la partie : tout l'état, rangé dans le coffre avec un numéro de version.
// Au chargement, chaque zone convertit sa partie avec sa fonction migrer(partieAncienne, versionAncienne),
// puis ce qui manque encore est complété par la partie neuve : une ancienne sauvegarde s'ouvre toujours.
// Si la forme d'une partie change : on augmente VERSION et la zone concernée adapte son migrer.
// Phase 8 (mission Paulin 2) : une partie par emplacement (emplacements.js) ; tout ici vaut pour l'emplacement en cours.
// Version 2 : le personnage du joueur et le nom du royaume dans la partie du noyau (joueur.js).
// Phase 9 (mission Paulin 9-1) : dans une partie commune, seul le meneur compte l'absence et écrit l'heure de la partie ;
// un suiveur ne garde que la copie de l'état reçu du meneur, et rien tant qu'il ne l'a pas reçu en entier. La partie
// d'entraînement a sa propre sauvegarde (sauvegarde.entrainement), hors des emplacements.

import { maintenant } from './calendrier.js';
import { aLaMain } from './fenetreUnique.js';
import { deballer, dejaDansLeCoffre, emballer, garderACote, nomsDe, ranger, retrouver } from './coffre.js';
import { ecouter, emettre } from './diffusion.js';
import { lireDonnees, ZONES } from './donnees.js';
import { baseDe, emplacementEnCours, nombreDEmplacements, noterLeResume, oublierLaMarqueCommune, oublierLeResume, resumeDe } from './emplacements.js';
import { etat, nouvellePartie, partieDe, partieNeuveDe, poserPartie } from './etat.js';
import { noter } from './journal.js';
import { communeSynchronisee, jeMene, modeDeLaPartie } from './meneur.js';
import { completer } from './reparation.js';
import { ecrireAuSecondRangement, ecrireStockage, effacerStockage, lireLeSecondRangement, lireStockage, secondRangementBranche } from './stockage.js';

export const VERSION = 2;

const ZONE = 'socle/noyau';
const MILLISECONDES_PAR_SECONDE = 1000;

// La sauvegarde de la partie d'entraînement (entrainement.js), à part des emplacements.
export const BASE_DE_L_ENTRAINEMENT = 'sauvegarde.entrainement';

// Le nom de la sauvegarde de l'emplacement en cours (ou de l'entraînement), et d'une de ses copies à part (base.future,
// base.avant-nuage…).
function base() {
  return modeDeLaPartie() === 'entrainement' ? BASE_DE_L_ENTRAINEMENT : baseDe(emplacementEnCours());
}

// Vrai pour une partie solo (ni commune, ni entraînement).
function enSolo() {
  return modeDeLaPartie() === 'solo';
}

function aPart(nom) {
  return `${base()}.${nom}`;
}

const migrations = new Map();
let arretee = false;

// Le démarrage donne ici la fonction migrer de chaque zone.
export function declarerMigration(zone, migrer) {
  migrations.set(zone, migrer);
}

// La partie d'une zone dans un état relu : 'tycoon' est ancien.tycoon, 'socle/economie' est ancien.socle.economie.
function partieRelue(ancien, zone) {
  const [premier, second] = zone.split('/');
  return second ? ancien.socle?.[second] : ancien[premier];
}

// Convertit la partie d'une zone. Si son migrer échoue, on garde quand même ce que le joueur avait. migrer reçoit aussi
// tout l'état relu (le noyau y reprend le nom du royaume rangé par socle/progression).
function convertir(zone, ancienne, version, ancien) {
  const migrer = migrations.get(zone);
  try {
    return completer(migrer ? migrer(ancienne, version, ancien) : ancienne, partieNeuveDe(zone));
  } catch (erreur) {
    noter('migration en erreur', `${zone} : ${erreur.message}`);
    return completer(ancienne, partieNeuveDe(zone));
  }
}

function commencerUnePartie() {
  nouvellePartie();
  return { nouvelle: true, reparee: false };
}

// Une sauvegarde écrite par une version plus récente du jeu n'est jamais lue de travers : on la met de côté.
function mettreDeCote(partie) {
  noter('sauvegarde d\'une version inconnue, mise de côté', partie.version);
  ecrireStockage(aPart('future'), JSON.stringify(partie));
}

function versionLisible(partie) {
  return Number.isInteger(partie.version) && partie.version >= 1 && partie.version <= VERSION && partie.etat;
}

// Ajoute à l'absence en attente le temps réel passé depuis la dernière écriture.
// secondes (V2, mission M) : l'absence dite par le serveur pour une partie commune (il ne la donne qu'une fois, au
// meneur) ; sans elle, c'est l'heure de ce téléphone qui compte, comme en solo.
export function compterLAbsence(secondes = null) {
  const noyau = partieDe(ZONE);
  noyau.absenceSecondes += Number.isFinite(secondes) ? Math.max(0, secondes) : Math.max(0, (maintenant() - noyau.vueLe) / MILLISECONDES_PAR_SECONDE);
  noyau.vueLe = maintenant();
}

// Relit la partie de l'emplacement en cours, ou en commence une neuve. Renvoie { nouvelle, reparee }
// (reparee : une copie de secours a servi). Au démarrage, avant que le jeu ne tourne (on peut le rappeler après avoir
// changé d'emplacement).
export function charger() {
  const trouvee = retrouver(base());
  if (!trouvee) return commencerUnePartie();
  if (!versionLisible(trouvee.partie)) {
    mettreDeCote(trouvee.partie);
    return commencerUnePartie();
  }
  const { version, etat: ancien } = trouvee.partie;
  for (const zone of ZONES) poserPartie(zone, convertir(zone, partieRelue(ancien, zone), version, ancien));
  if (jeMene()) compterLAbsence();
  return { nouvelle: false, reparee: trouvee.reparee };
}

// Chez un suiveur d'une partie commune (commune.js) : pose l'état reçu du meneur, zone par zone (seulement les zones du
// jeu, chacune convertie comme au chargement). Renvoie les noms des zones posées.
export function poserUnEtat(zones) {
  if (!zones || typeof zones !== 'object') return [];
  const recues = ZONES.filter((zone) => Object.hasOwn(zones, zone) && zones[zone] && typeof zones[zone] === 'object' && !Array.isArray(zones[zone]));
  const ancien = { socle: {} };
  for (const zone of ZONES) {
    const [premier, second] = zone.split('/');
    const partie = recues.includes(zone) ? zones[zone] : partieDe(zone);
    if (second) ancien.socle[second] = partie;
    else ancien[premier] = partie;
  }
  for (const zone of recues) poserPartie(zone, convertir(zone, zones[zone], VERSION, ancien));
  return recues;
}

// Écrit la partie tout de suite, et son résumé dans l'index des emplacements. Les zones peuvent l'appeler après un moment
// important. Partie commune : un suiveur n'écrit rien tant qu'il n'a pas l'état complet du meneur, puis n'en garde
// qu'une copie (sans toucher l'heure de la partie) ; l'entraînement n'a pas de résumé.
export function sauvegarder() {
  if (arretee || !aLaMain()) return;
  if (!jeMene() && !communeSynchronisee()) return;
  if (jeMene()) partieDe(ZONE).vueLe = maintenant();
  ranger({ version: VERSION, etat }, base());
  if (modeDeLaPartie() !== 'entrainement') noterLeResume(emplacementEnCours(), resumeDe(etat));
}

// Plus aucune écriture jusqu'au rechargement de la page (la page recharge sur une autre partie).
export function arreterLaSauvegarde() {
  arretee = true;
}

// Le résumé de la partie en cours (contrat : docs/contrats.md, socle/noyau) : { emplacement, royaume, personnage,
// manoir, jour, date } (date : heure réelle de la dernière écriture, en millisecondes).
export function resumeDeLaPartie() {
  return { emplacement: emplacementEnCours(), ...resumeDe(etat) };
}

// L'absence réelle, en secondes, dont les gains n'ont pas encore été récupérés.
export function absenceEnAttente() {
  return partieDe(ZONE).absenceSecondes;
}

// La part de l'absence en attente que les zones n'ont pas encore rattrapée (leurs chantiers, leurs gérants, leurs
// expéditions, leurs nuits) : une absence n'est rattrapée qu'une fois, même si ses gains attendent encore.
export function absenceARattraper() {
  const noyau = partieDe(ZONE);
  return Math.max(0, noyau.absenceSecondes - noyau.absenceRattrapee);
}

// À appeler quand les zones ont rattrapé toute l'absence en attente.
export function marquerLAbsenceRattrapee() {
  partieDe(ZONE).absenceRattrapee = partieDe(ZONE).absenceSecondes;
}

// À appeler quand les gains de l'absence sont récupérés, ou qu'il n'y avait rien à gagner.
export function absenceVue() {
  partieDe(ZONE).absenceSecondes = 0;
  partieDe(ZONE).absenceRattrapee = 0;
}

// Prévient l'interface qu'il y a une absence à montrer (seulement sur le téléphone qui mène).
export function signalerLeRetour() {
  if (jeMene() && absenceEnAttente() > 0) emettre('joueur_revenu', { secondesAbsent: absenceEnAttente() });
}

// Page cachée : on écrit tout de suite (le téléphone peut fermer la page sans prévenir).
// Page revenue : le temps passé cachée compte comme une absence.
function suivreLaPage() {
  if (!jeMene()) return;
  if (document.hidden) return sauvegarder();
  compterLAbsence();
  signalerLeRetour();
}

// Demande au navigateur de ne pas effacer la sauvegarde quand il manque de place, dès la première amélioration.
function demanderUnStockageDurable() {
  const arreter = ecouter('batiment_ameliore', () => {
    arreter();
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  });
}

// Écrit la partie régulièrement, et à chaque fois que la page est cachée ou fermée.
export function lancerLaSauvegardeAutomatique() {
  setInterval(sauvegarder, lireDonnees(ZONE).sauvegarde.intervalleSecondes * MILLISECONDES_PAR_SECONDE);
  document.addEventListener('visibilitychange', suivreLaPage);
  window.addEventListener('pagehide', sauvegarder);
  demanderUnStockageDurable();
}

// Décision A9 : la partie s'exporte dans un fichier (texte avec sa somme de contrôle), pour ne pas la perdre si le
// navigateur est vidé. Renvoie le texte du fichier.
export function exporterLaPartie() {
  sauvegarder();
  return emballer({ version: VERSION, etat });
}

// Relit un fichier exporté : s'il est lisible (somme de contrôle et version), il remplace la partie en place, qui est
// d'abord gardée en copie de secours, puis la page recharge. Renvoie faux si le fichier n'est pas une partie du jeu, ou
// hors d'une partie solo (une partie commune ne se remplace pas par un fichier).
export function importerLaPartie(texte) {
  if (!enSolo()) return false;
  const partie = deballer(texte);
  if (!partie || !versionLisible(partie)) return false;
  sauvegarder();
  arretee = true;
  ranger(partie, base());
  noterLeResume(emplacementEnCours(), resumeDe(partie.etat));
  window.location.reload();
  return true;
}

// Le texte de la partie telle qu'elle est rangée maintenant (après une écriture), pour l'envoyer au serveur ; null avant
// la première écriture.
export function texteDeLaPartie() {
  sauvegarder();
  return lireStockage(base());
}

// Vrai si l'emplacement en cours a déjà une partie rangée.
export function partieRangee() {
  return retrouver(base()) !== null;
}

// Avant le chargement (au démarrage) : met à la place de la partie du téléphone celle reçue du serveur (texte du coffre).
// La partie du téléphone n'est jamais perdue : elle glisse dans les copies de secours, et une copie à part est gardée
// (<sauvegarde de l'emplacement>.avant-nuage). Renvoie faux (rien n'a changé) si le texte n'est pas une partie lisible par ce jeu.
// Vrai si ce texte (reçu du serveur) est une partie que ce jeu sait ouvrir.
export function partieLisible(texte) {
  const partie = deballer(texte);
  return Boolean(partie && versionLisible(partie));
}

export function prendreLaPartie(texte) {
  const partie = deballer(texte);
  if (!partie || !versionLisible(partie)) return false;
  const enPlace = lireStockage(base());
  if (enPlace !== null && enPlace !== texte) ecrireStockage(aPart('avant-nuage'), enPlace);
  ranger(partie, base());
  noterLeResume(emplacementEnCours(), resumeDe(partie.etat));
  return true;
}

// Avant le chargement (Nouvelle partie dans un emplacement pris, suppression d'une partie ; ou un compte qui n'a pas
// encore de partie, sur un téléphone dont les parties sont à un autre compte) : la partie de l'emplacement (le n donné,
// sinon celui en cours) est mise de côté (une copie à part : <sauvegarde de l'emplacement>.<nom>), puis retirée avec ses
// copies de secours, pour que le chargement en commence une neuve.
export function mettreLaPartieDeCote(nom = 'avant-nouvelle', n = emplacementEnCours()) {
  const noms = nomsDe(baseDe(n));
  // La plus récente encore lisible (la principale peut être abîmée), sinon la principale telle quelle.
  const textes = noms.map((cle) => lireStockage(cle));
  const enPlace = textes.find((texte) => deballer(texte) !== null) ?? textes[0];
  if (enPlace !== null) ecrireStockage(`${noms[0]}.${nom}`, enPlace);
  for (const copie of noms) effacerStockage(copie);
  oublierLeResume(n);
}

// Renvoyé d'une partie commune (phase 9, Paulin 9-2 ; question F2) : le joueur garde sa copie de la partie en solo, dans
// l'emplacement que la partie commune laisse libre. La dernière copie reçue est écrite, son personnage devient celui de
// la partie (les personnages des autres s'en vont), la marque commune s'en va ; plus rien n'est écrit avant que la page
// ne recharge. Sans copie (jamais synchronisé), l'emplacement se vide.
export function garderLaCopieEnSolo(n, moi) {
  if (n === emplacementEnCours() && modeDeLaPartie() === 'commune') sauvegarder();
  arretee = true;
  const partie = retrouver(baseDe(n))?.partie;
  const noyau = partie?.etat?.socle?.noyau;
  if (!noyau) {
    oublierLeResume(n);
    return false;
  }
  const sien = noyau.joueurs && Object.hasOwn(noyau.joueurs, moi) ? noyau.joueurs[moi] : null;
  if (sien) noyau.joueur = { ...sien, royaume: noyau.joueur?.royaume ?? '' };
  delete noyau.joueurs;
  ranger(partie, baseDe(n));
  oublierLaMarqueCommune(n);
  noterLeResume(n, { ...resumeDe(partie.etat), personnage: noyau.joueur?.nom ?? '' });
  return true;
}

// Pour les tests : fait comme si le joueur revenait après cette absence.
export function simulerUneAbsence(secondes) {
  partieDe(ZONE).absenceSecondes += secondes;
  signalerLeRetour();
}

// Pour les tests : efface la sauvegarde et recharge la page sur une partie neuve (en solo seulement : dans une partie
// commune, il retirerait la marque de l'emplacement).
export function recommencer() {
  if (!enSolo()) return;
  arretee = true;
  for (const nom of nomsDe(base())) effacerStockage(nom);
  oublierLeResume(emplacementEnCours());
  window.location.reload();
}

// ----- La partie gardée aussi par le portail (V3-PA1, audit F1) -----
// Sur un portail qui a un module de données (portail.js le branche comme second rangement du stockage), la partie de
// chaque emplacement, l'index des emplacements et les autres clés nommées par les données (portail.clesGardees) sont
// écrits aux deux endroits. Au lancement, avant de charger : pour chaque emplacement, la partie écrite le plus tard
// (son heure réelle, vueLe) est gardée aux deux endroits ; l'autre est mise de côté dans le navigateur
// (<sauvegarde de l'emplacement>.autre-appareil), jamais supprimée.

const A_PART_DE_L_AUTRE_APPAREIL = 'autre-appareil';
const gelees = new Set(); // les sauvegardes du portail écrites par une version plus récente du jeu : on n'y écrit pas

// Les noms que le portail garde : la sauvegarde de chaque emplacement (pas ses copies de secours, ni ses mises de côté :
// le portail compte la place) et les clés nommées par les données. Une sauvegarde gelée n'est jamais remplacée.
export function nomGardeParLePortail(nom) {
  if (gelees.has(nom)) return false;
  if (lireDonnees(ZONE).portail.clesGardees.includes(nom)) return true;
  return Array.from({ length: nombreDEmplacements() }, (_, i) => baseDe(i + 1)).includes(nom);
}

function ecriteLe(partie) {
  const date = partie?.etat?.socle?.noyau?.vueLe;
  return Number.isFinite(date) ? date : 0;
}

function prendreCelleDuPortail(n, partie) {
  ranger(partie, baseDe(n));
  noterLeResume(n, resumeDe(partie.etat));
  return true;
}

// Accorde un emplacement ; rend vrai si la partie du navigateur a été remplacée par celle du portail. gardeeIci : la
// partie de cet emplacement est en train d'être jouée, elle ne change pas sous les pieds du joueur (le SDK du portail
// est arrivé après le lancement).
function accorderLEmplacement(n, gardeeIci) {
  const base = baseDe(n);
  const texteDuPortail = lireLeSecondRangement(base);
  const duPortail = deballer(texteDuPortail);
  if (duPortail && !versionLisible(duPortail)) {
    noter('sauvegarde du portail d\'une version inconnue, laissée en place', duPortail.version);
    gelees.add(base);
    return false;
  }
  const ici = retrouver(base)?.partie ?? null;
  const texteDIci = ici ? emballer(ici) : null;
  if (!duPortail) {
    if (texteDIci !== null) ecrireAuSecondRangement(base, texteDIci);
    return false;
  }
  if (!ici) return prendreCelleDuPortail(n, duPortail);
  if (texteDIci === texteDuPortail) return false;
  if (ecriteLe(duPortail) > ecriteLe(ici) && !gardeeIci) {
    garderACote(base, A_PART_DE_L_AUTRE_APPAREIL, texteDIci);
    noter('partie du portail plus récente, reprise', base);
    return prendreCelleDuPortail(n, duPortail);
  }
  // Celle du portail est plus ancienne : la nôtre d'il y a un instant (elle est encore dans nos copies), ou celle d'un
  // autre appareil, qu'on garde de côté.
  if (!dejaDansLeCoffre(base, texteDuPortail)) garderACote(base, A_PART_DE_L_AUTRE_APPAREIL, texteDuPortail);
  ecrireAuSecondRangement(base, texteDIci);
  return false;
}

// Une clé gardée qui n'est pas une partie (index des emplacements, héritage d'une dynastie) : absente du navigateur,
// elle revient du portail ; sinon c'est celle du navigateur qui vaut.
function accorderLaCle(nom) {
  const ici = lireStockage(nom);
  const auPortail = lireLeSecondRangement(nom);
  if (ici === null && auPortail !== null) ecrireStockage(nom, auPortail);
  else if (ici !== null && ici !== auPortail) ecrireAuSecondRangement(nom, ici);
  return ici === null && auPortail !== null;
}

// À appeler au lancement, avant la migration des emplacements et le chargement ; ou plus tard si le SDK du portail n'a
// répondu qu'après (enJeu : une partie est déjà ouverte, celle de l'emplacement en cours ne change pas). Rend vrai si
// le navigateur a reçu quelque chose du portail (une partie, l'index) : ce qui a été lu avant est alors à relire.
// Sans second rangement : rien. Ne lance jamais d'erreur.
export function accorderAvecLePortail({ enJeu = false } = {}) {
  if (!secondRangementBranche()) return false;
  let recu = false;
  try {
    for (const nom of lireDonnees(ZONE).portail.clesGardees) recu = accorderLaCle(nom) || recu;
    for (let n = 1; n <= nombreDEmplacements(); n += 1) recu = accorderLEmplacement(n, enJeu && enSolo() && n === emplacementEnCours()) || recu;
  } catch (erreur) {
    noter('accord avec le portail en erreur', erreur.message);
  }
  return recu;
}
