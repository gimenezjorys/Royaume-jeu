// La partie gardée aussi sur le serveur (compte du joueur) : on la retrouve sur un autre téléphone, ou après un
// navigateur vidé. Le serveur numérote chaque envoi (révision) ; le téléphone retient sur quelle révision il s'appuie
// (localStorage, clé jeu-du-royaume.nuage). Règles :
// - au démarrage, avant le chargement : si le serveur a une partie plus récente que celle que ce téléphone connaît, elle
//   prend la place de celle du téléphone (qui est gardée en copie de secours, jamais effacée) ; un téléphone jamais relié
//   à ce compte qui a déjà sa propre partie demande au joueur laquelle garder ;
// - pendant le jeu : la partie part sur le serveur toutes les envoiSecondes si elle a changé, et quand la page est cachée ;
// - si un autre appareil a envoyé entre-temps (conflit), on n'écrase rien : le joueur est prévenu et rechargera.
// Sans compte, sans réseau ou sans serveur, rien ne change : la partie du téléphone reste la référence.
// Après une déconnexion, le lien reste : il dit à quel compte sont les parties du téléphone. Un autre compte qui se
// connecte prend alors sa propre partie (ou une neuve), sans toucher à celles de l'autre.
// Phase 8 (mission Paulin 2) : une partie par emplacement, en ligne aussi (/sauvegarde?emplacement=n), si le serveur le
// sait faire (GET /sante : emplacements ; sinon seul l'emplacement 1 va en ligne, les autres restent sur le téléphone).
// Le lien : { pseudo, revisions: { <n>: revision }, aEffacer: [n…], envoyeLe }. Un emplacement absent de revisions n'a
// jamais été relié à ce compte : il suit la règle d'un téléphone jamais relié. aEffacer : les emplacements dont la partie
// en ligne doit être effacée (une nouvelle partie ou une suppression faite hors ligne), effacés avant tout envoi.
// Un ancien lien ({ pseudo, revision }) est celui de l'emplacement 1.
// Réglages : data/socle/noyau/equilibrage.json, clé nuage.
// Phase 9 (mission Paulin 9-1) : rien ne part ni n'arrive ici pour un emplacement qui tient une partie commune, ni pour
// la partie d'entraînement ; la partie commune a son propre envoyeur (commune.js), auquel envoyerLaPartie passe la main.

import { envoyerLaCommune } from './commune.js';
import { aLaMain } from './fenetreUnique.js';
import { ecouter, emettre } from './diffusion.js';
import { lireDonnees } from './donnees.js';
import { codeDeLEmplacement, emplacementEnCours, nombreDEmplacements, oublierLeResume, resumeDe } from './emplacements.js';
import { etat } from './etat.js';
import { noter } from './journal.js';
import { modeDeLaPartie } from './meneur.js';
import { arreterLaSauvegarde, mettreLaPartieDeCote, partieLisible as deballerLaPartie, partieRangee, prendreLaPartie, texteDeLaPartie } from './sauvegarde.js';
import { appelerLeServeur, pseudoConnecte, serveurConnu, verifierLaSession } from './serveur.js';
import { envoyerMaCopie } from './voisins.js';

const ZONE = 'socle/noyau';
const CLE_LIEN = 'jeu-du-royaume.nuage';
const NON_TROUVE = 404;
let dernierEnvoye = null;
let enConflit = false;
let envoiEnCours = null; // la promesse de l'envoi en route, ou null
let minuterie = null;
let serveurAEmplacements = null; // la promesse de la réponse de GET /sante, demandée une fois

function reglages() {
  return lireDonnees(ZONE).nuage;
}

// Vrai pour une partie qui ne va pas dans /sauvegarde : une partie commune (ou l'emplacement qui en tient une), ou la
// partie d'entraînement.
function horsDuNuage() {
  return modeDeLaPartie() !== 'solo' || codeDeLEmplacement(emplacementEnCours()) !== null;
}

// Le chemin de la sauvegarde en ligne d'un emplacement (celui en cours par défaut).
function chemin(route = '/sauvegarde', n = emplacementEnCours()) {
  return `${route}?emplacement=${n}`;
}

// Vrai si le serveur garde une partie par emplacement (GET /sante : emplacements), faux pour un serveur d'avant les
// emplacements, null s'il ne répond pas (on redemandera). Demandé une fois.
async function serveurAvecEmplacements() {
  if (!serveurAEmplacements) {
    serveurAEmplacements = appelerLeServeur('/sante', { methode: 'GET', delaiMs: reglages().delaiMs }).then((r) => (r.ok ? r.emplacements === true : null));
  }
  const reponse = await serveurAEmplacements;
  if (reponse === null) serveurAEmplacements = null;
  return reponse;
}

// Vrai si la partie de cet emplacement peut aller en ligne : l'emplacement 1 toujours, les autres seulement si le
// serveur garde une partie par emplacement (un serveur d'avant les mélangerait dans le 1).
async function enLignePossible(n = emplacementEnCours()) {
  return n === 1 || (await serveurAvecEmplacements()) === true;
}

// ----- Le lien -----

function lienVide(pseudo) {
  return { pseudo, revisions: {}, aEffacer: [] };
}

// Le lien de ce téléphone avec le serveur, complet, ou null. Un lien d'avant les emplacements ({ pseudo, revision }) est
// lu comme celui de l'emplacement 1.
function lireLeLienComplet() {
  try {
    const lien = JSON.parse(window.localStorage.getItem(CLE_LIEN) ?? 'null');
    if (!lien) return null;
    if (lien.revisions) return { aEffacer: [], ...lien };
    const { revision, ...reste } = lien;
    return { ...reste, revisions: Number.isInteger(revision) ? { 1: revision } : {}, aEffacer: [] };
  } catch {
    return null;
  }
}

function ecrireLeLien(complet) {
  try {
    if (complet) window.localStorage.setItem(CLE_LIEN, JSON.stringify(complet));
    else window.localStorage.removeItem(CLE_LIEN);
  } catch {
    // Pas de stockage : la partie sera reprise du serveur au prochain démarrage.
  }
}

// Le lien vu depuis un emplacement (celui en cours par défaut) : { pseudo, revision, connu, aEffacer, envoyeLe }.
// connu : l'emplacement est déjà relié à ce compte.
function lireLeLien(n = emplacementEnCours()) {
  const lien = lireLeLienComplet();
  if (!lien) return null;
  const connu = Object.hasOwn(lien.revisions ?? {}, String(n));
  return { pseudo: lien.pseudo, revision: connu ? lien.revisions[n] : 0, connu, aEffacer: lien.aEffacer.includes(n), envoyeLe: lien.envoyeLe };
}

// Change le lien du compte pseudo (un lien neuf si c'était celui d'un autre compte) par changer(lien), qui le modifie.
function changerLeLien(pseudo, changer) {
  const avant = lireLeLienComplet();
  const lien = avant?.pseudo === pseudo ? avant : lienVide(pseudo);
  changer(lien);
  ecrireLeLien(lien);
}

// Relie un emplacement (celui en cours par défaut) à cette révision du compte ; envoyeLe, s'il est donné, est gardé.
function garderLeLien({ pseudo, revision, envoyeLe }, n = emplacementEnCours()) {
  changerLeLien(pseudo, (lien) => {
    lien.revisions = { ...lien.revisions, [n]: revision };
    if (envoyeLe !== undefined) lien.envoyeLe = envoyeLe;
  });
}

function marquerAEffacer(pseudo, n, oui) {
  changerLeLien(pseudo, (lien) => {
    lien.aEffacer = lien.aEffacer.filter((m) => m !== n);
    if (oui) lien.aEffacer.push(n);
  });
}

// Les parties de tous les autres emplacements appartiennent à l'ancien compte (gardées en ligne sur ce compte-là) :
// chacune est mise de côté (copie à part, au nom de l'autre compte), pour n'être ni écrasée ni envoyée sur le nouveau.
function mettreDeCoteLesAutres(ancienPseudo, sauf) {
  for (let n = 1; n <= nombreDEmplacements(); n += 1) if (n !== sauf) mettreLaPartieDeCote(`compte.${ancienPseudo}`, n);
}

// ----- Effacer en ligne -----

// Efface la partie en ligne d'un emplacement. En cas d'échec (hors ligne), l'emplacement est retenu « à effacer » :
// l'effacement sera refait avant le premier envoi de cet emplacement. Renvoie vrai si c'est fait.
async function effacerEnLigne(pseudo, n) {
  const reponse = await appelerLeServeur(chemin('/sauvegarde/effacer', n), { methode: 'POST', avecJeton: true, delaiMs: reglages().delaiMs });
  // Un serveur d'avant les emplacements n'a pas cette route (404) : rien à effacer, le premier envoi remplacera la partie.
  const ancienServeur = reponse.statut === NON_TROUVE;
  if (!reponse.ok && !ancienServeur) {
    marquerAEffacer(pseudo, n, true);
    return false;
  }
  marquerAEffacer(pseudo, n, false);
  if (!ancienServeur) garderLeLien({ pseudo, revision: reponse.revision }, n);
  return true;
}

// ----- Au démarrage -----

// Au démarrage, avant le chargement de la partie de l'emplacement en cours. choisir() est demandé (et attendu) quand le
// téléphone a sa propre partie dans cet emplacement, jamais reliée à ce compte, et que le compte en a une autre en ligne :
// il renvoie 'serveur' ou 'telephone'. Renvoie { recuperee } (vrai si la partie du serveur a pris la place de celle du
// téléphone).
export async function preparerLaPartieEnLigne(choisir) {
  if (!pseudoConnecte() || !serveurConnu()) return { recuperee: false };
  const avant = pseudoConnecte();
  const session = await verifierLaSession(reglages().delaiMs);
  if (!session.ok || !(await enLignePossible())) return { recuperee: false };
  const pseudo = pseudoConnecte();
  let lien = lireLeLien();
  // Un compte renommé par un administrateur reste relié à ce téléphone sous son nouveau nom.
  const memeCompte = lien?.pseudo === pseudo || lien?.pseudo === avant;
  if (lien?.pseudo && lien.pseudo !== pseudo && memeCompte) changerLeLien(lien.pseudo, (l) => { l.pseudo = pseudo; });
  // Un emplacement qui tient une partie commune ne prend rien de /sauvegarde ; mais les parties d'un autre compte (celle-ci
  // comprise) sont mises de côté comme depuis un emplacement solo (prendreCelleDuCompte).
  if (horsDuNuage() && !(lien?.pseudo && !memeCompte)) return { recuperee: false };
  // Une partie effacée hors ligne d'ici : l'effacement en ligne passe d'abord (sinon rien ne bouge).
  if (memeCompte && lien.aEffacer && !(await effacerEnLigne(pseudo, emplacementEnCours()))) return { recuperee: false };
  const enLigne = await appelerLeServeur(chemin(), { methode: 'GET', avecJeton: true, delaiMs: reglages().delaiMs });
  if (!enLigne.ok) return { recuperee: false };
  // Les parties du téléphone sont celles d'un autre compte (changement de compte, phase 8, mission Paulin 1) : elles sont
  // déjà gardées sur ce compte-là. On prend celle de ce compte, ou on en commence une neuve s'il n'en a pas encore.
  if (lien?.pseudo && !memeCompte) return prendreCelleDuCompte(enLigne, lien, pseudo);
  lien = lireLeLien();
  const relie = memeCompte && lien.connu;
  if (!enLigne.texte) return sansPartieEnLigne(enLigne, relie && enLigne.revision > lien.revision, pseudo);
  // Rien de nouveau : la partie du téléphone partira au premier envoi, sur la révision du serveur.
  if (relie && enLigne.revision <= lien.revision) return { recuperee: false };
  // Un emplacement jamais relié à ce compte, qui a déjà sa propre partie : le joueur choisit.
  if (!relie && partieRangee() && (await choisir()) === 'telephone') {
    garderLeLien({ pseudo, revision: enLigne.revision });
    return { recuperee: false };
  }
  if (!prendreLaPartie(enLigne.texte)) return { recuperee: false };
  garderLeLien({ pseudo, revision: enLigne.revision });
  return { recuperee: true };
}

// Rien en ligne pour cet emplacement. effaceeAilleurs : il était relié, et sa partie a été effacée depuis par un autre
// appareil ; celle du téléphone est alors mise de côté (jamais perdue) et l'emplacement se vide, au lieu de la renvoyer.
function sansPartieEnLigne(enLigne, effaceeAilleurs, pseudo) {
  if (effaceeAilleurs) {
    mettreLaPartieDeCote('supprimee-ailleurs');
    oublierLeResume(emplacementEnCours());
  }
  garderLeLien({ pseudo, revision: enLigne.revision });
  return { recuperee: false };
}

function prendreCelleDuCompte(enLigne, lien, pseudo) {
  mettreDeCoteLesAutres(lien.pseudo, null);
  const recuperee = Boolean(enLigne.texte) && prendreLaPartie(enLigne.texte);
  ecrireLeLien(lienVide(pseudo));
  garderLeLien({ pseudo, revision: enLigne.revision });
  return { recuperee };
}

// ----- Pendant le jeu -----

// Le serveur accepte au plus un envoi par compte toutes les secondesEntreEnvois. Un envoi régulier trop proche du
// précédent attend le suivant ; un envoi voulu (insister : avant de changer de compte ou de revenir à l'accueil) attend
// son tour. Renvoie faux si l'envoi doit attendre.
async function attendreSonTour(insister) {
  const reste = (lireLeLien()?.envoyeLe ?? 0) + reglages().secondesEntreEnvois * 1000 - Date.now();
  if (reste <= 0) return true;
  if (!insister) return false;
  await new Promise((fini) => setTimeout(fini, reste));
  return true;
}

// Envoie la partie si elle a changé depuis le dernier envoi. Renvoie vrai si elle est à jour sur le serveur.
// insister : attendre son tour si le dernier envoi est trop proche (voir attendreSonTour). Dans une partie commune,
// c'est la sauvegarde commune qui part (commune.js) ; rien pour la partie d'entraînement.
export async function envoyerLaPartie({ insister = false } = {}) {
  if (modeDeLaPartie() === 'commune') return envoyerLaCommune({ insister });
  if (horsDuNuage()) return false;
  if (!pseudoConnecte() || !serveurConnu() || enConflit) return false;
  // Un envoi est déjà en route : un envoi voulu l'attend, puis envoie ce qui a changé depuis.
  if (envoiEnCours) return insister ? envoiEnCours.then(() => envoyerLaPartie({ insister })) : false;
  envoiEnCours = envoyer(insister);
  try {
    return await envoiEnCours;
  } finally {
    envoiEnCours = null;
  }
}

async function envoyer(insister) {
  if (!aLaMain()) return false;
  if (lireLeLien()?.pseudo !== pseudoConnecte() || !(await enLignePossible())) return false;
  if (texteDeLaPartie() === dernierEnvoye) return true;
  if (lireLeLien().aEffacer && !(await effacerEnLigne(pseudoConnecte(), emplacementEnCours()))) return false;
  if (!(await attendreSonTour(insister))) return false;
  const texte = texteDeLaPartie();
  if (!texte || texte === dernierEnvoye) return true;
  const lien = lireLeLien();
  // L'heure du dernier envoi tenté est gardée avec le lien : elle vaut encore après un rechargement de la page.
  changerLeLien(lien.pseudo, (l) => { l.envoyeLe = Date.now(); });
  const reponse = await appelerLeServeur(chemin(), { methode: 'PUT', avecJeton: true, corps: { texte, base: lien.revision, resume: resumeDe(etat) } });
  if (reponse.ok) {
    dernierEnvoye = texte;
    garderLeLien({ pseudo: lien.pseudo, revision: reponse.revision, envoyeLe: Date.now() });
    // La copie du royaume pour les voisins part avec la sauvegarde (V1, Paulin 7), au plus toutes les voisins.copieSecondes.
    envoyerMaCopie().catch((erreur) => noter('copie pour les voisins non envoyée', erreur));
    return true;
  }
  // Le serveur a une version plus récente (un administrateur l'a changée, ou un autre appareil a joué) : on la reprend
  // tout de suite en rechargeant, sans renvoyer celle-ci (au démarrage, la partie du serveur est prise).
  if (reponse.raison === 'conflit') {
    // Le message « mise à jour en ligne » seulement si la page va vraiment recharger sur la partie du serveur.
    if (await reprendreLaPartieModifiee()) emettre('partie_en_conflit', {});
  }
  return false;
}

// Un compte vient de se connecter en cours de partie (depuis l'écran du village) : on relie ce téléphone. Les parties des
// autres emplacements d'un autre compte sont mises de côté. Si l'emplacement en cours n'est pas déjà relié à ce compte
// et qu'il y a une partie en ligne, choisir() décide ; 'serveur' recharge la page sur la partie du serveur (celle du
// téléphone est gardée en copie de secours).
async function relierEnCoursDePartie(choisir) {
  if (horsDuNuage()) return;
  const pseudo = pseudoConnecte();
  enConflit = false;
  dernierEnvoye = null;
  // Déconnecté : le lien reste, il dit à quel compte sont les parties du téléphone (rien ne part sans ce compte).
  if (!pseudo || !(await enLignePossible())) return;
  const enLigne = await appelerLeServeur(chemin(), { methode: 'GET', avecJeton: true });
  if (!enLigne.ok) return;
  const lien = lireLeLien();
  if (lien?.pseudo && lien.pseudo !== pseudo) {
    mettreDeCoteLesAutres(lien.pseudo, emplacementEnCours());
    ecrireLeLien(lienVide(pseudo));
  }
  const relie = lien?.pseudo === pseudo && lien.connu;
  if (relie && enLigne.revision <= lien.revision) return void envoyerLaPartie();
  if (enLigne.texte && (await choisir()) === 'serveur') {
    // Relié, sur une révision plus vieille que toutes : au rechargement, la partie du serveur est reprise sans reposer
    // la question. Rien ne part d'ici d'ici là.
    enConflit = true;
    garderLeLien({ pseudo, revision: -1 });
    window.location.reload();
    return;
  }
  garderLeLien({ pseudo, revision: enLigne.revision });
  envoyerLaPartie();
}

// À lancer une fois la partie chargée : envois réguliers, envoi quand la page est cachée, compte qui change en cours de
// partie. choisir : comme pour preparerLaPartieEnLigne.
export function brancherLeNuage(choisir) {
  const envoyerSiSolo = () => {
    if (!horsDuNuage()) envoyerLaPartie();
  };
  clearInterval(minuterie);
  minuterie = setInterval(envoyerSiSolo, reglages().envoiSecondes * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) envoyerSiSolo();
  });
  ecouter('compte_change', () => relierEnCoursDePartie(choisir));
  ecouter('partie_modifiee', reprendreLaPartieModifiee);
  // Premier envoi peu après le démarrage (une partie neuve, ou la première fois sur ce compte).
  setTimeout(envoyerSiSolo, reglages().premierEnvoiSecondes * 1000);
}

// Un administrateur a changé la partie en ligne (ressources) : on la reprend tout de suite, sans renvoyer celle-ci.
// La partie du serveur est téléchargée et rangée ici tout de suite (la sauvegarde du téléphone s'arrête, pour ne pas
// l'écraser en quittant la page), puis la page recharge dessus : le démarrage n'a plus rien à reprendre.
// Renvoie vrai si la page va recharger.
async function reprendreLaPartieModifiee() {
  if (enConflit) return false;
  enConflit = true;
  try {
    const pseudo = pseudoConnecte();
    const enLigne = horsDuNuage() || !pseudo ? null : await appelerLeServeur(chemin(), { methode: 'GET', avecJeton: true, delaiMs: reglages().delaiMs });
    // Corrigé le 25 novembre 2026 (Jorys : « se recharge en boucle ») : la page ne recharge que si la partie en ligne a
    // vraiment été reprise. Rien à reprendre (effacée en ligne, ou illisible) : le téléphone prend la révision du serveur
    // pour base et sa partie repart au prochain envoi ; avant, chaque envoi retombait sur le même conflit, sans fin.
    if (!enLigne?.ok) {
      enConflit = false;
      return false;
    }
    const lisible = Boolean(enLigne.texte) && deballerLaPartie(enLigne.texte);
    if (!lisible) {
      if (enLigne.texte) noter('partie en ligne illisible', `révision ${enLigne.revision}`);
      garderLeLien({ pseudo, revision: enLigne.revision });
      enConflit = false;
      return false;
    }
    arreterLaSauvegarde();
    prendreLaPartie(enLigne.texte);
    garderLeLien({ pseudo, revision: enLigne.revision });
  } catch (erreur) {
    noter('reprise de la partie en ligne en erreur', erreur.message);
  }
  setTimeout(() => window.location.reload(), reglages().rechargementMs);
  return true;
}

export function partieEnConflit() {
  return enConflit;
}

// ----- L'accueil -----

// Les parties du compte en ligne (accueil : Charger une partie), sans les parties elles-mêmes : une liste de
// { emplacement, revision, moment, vide, resume, connue } (resume null : partie envoyée par un jeu d'avant les
// emplacements ; connue : la révision que ce téléphone a déjà, plus petite si la partie en ligne est plus récente),
// ou null sans compte, sans réseau, ou si les parties du téléphone sont à un autre compte. Un serveur d'avant les
// emplacements : null aussi (seul l'emplacement 1 va en ligne, il se reprend au chargement).
export async function partiesEnLigne() {
  if (!pseudoConnecte() || !serveurConnu() || (await serveurAvecEmplacements()) !== true) return null;
  const lien = lireLeLienComplet();
  if (lien?.pseudo && lien.pseudo !== pseudoConnecte()) return null;
  const reponse = await appelerLeServeur('/sauvegardes', { methode: 'GET', avecJeton: true, delaiMs: reglages().delaiMs });
  if (!reponse.ok) return null;
  return reponse.emplacements.map((partie) => ({ ...partie, connue: lien?.revisions?.[partie.emplacement] ?? 0 }));
}

// La partie d'un emplacement est supprimée (ou remplacée par une neuve) : celle du téléphone est mise de côté (copie à
// part, raison donnée), et, avec un compte, celle en ligne est effacée (sa révision avance : un autre appareil qui
// s'appuyait sur l'ancienne ne la renvoie pas). Hors ligne, l'effacement en ligne est retenu et refait plus tard.
// Renvoie vrai si la partie en ligne est effacée (ou s'il n'y en a pas à effacer).
export async function effacerLEmplacement(n, raison) {
  mettreLaPartieDeCote(raison, n);
  oublierLeResume(n);
  const pseudo = pseudoConnecte();
  if (!pseudo || !serveurConnu()) return true;
  const lien = lireLeLienComplet();
  if (lien?.pseudo && lien.pseudo !== pseudo) return true;
  // Un serveur d'avant les emplacements : la nouvelle partie de l'emplacement 1 remplacera l'ancienne au premier envoi.
  if ((await serveurAvecEmplacements()) === false) return true;
  return effacerEnLigne(pseudo, n);
}
