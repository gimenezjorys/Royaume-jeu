// Point d'entrée du jeu, chargé par index.html.
// Les données sont déjà lues quand ce fichier s'exécute (voir donnees.js).
// Importer le fichier d'une zone suffit à la brancher : elle déclare sa partie de l'état et s'abonne à l'horloge
// et aux événements. Il reste à relire la sauvegarde, donner à l'écran son format, ouvrir la vue ville
// et lancer l'horloge. Avant tout cela (jeu en ligne) : la fenêtre de connexion pour un joueur sans compte, puis la
// partie gardée sur le serveur, qui prend la place de celle du téléphone si elle est plus récente (nuage.js).
// Puis la page d'accueil (phase 8, mission Paulin 1) : la partie est chargée derrière elle, mais le jeu (vue ville,
// horloge, scène d'arrivée) ne démarre qu'au choix du joueur : Continuer, Nouvelle partie (la partie du téléphone est
// mise de côté, une neuve commence) ou Multijoueur (la partie, puis le village partagé).
// Phase 8 (mission Paulin 2) : plusieurs parties, une par emplacement (emplacements.js). La partie unique d'avant devient
// l'emplacement 1 ; le dernier emplacement joué est chargé derrière la page d'accueil, qui peut en charger un autre ou
// mettre une nouvelle partie dans un emplacement. Une partie neuve passe par l'arrivée (Jorys 5) ; depuis V3-PA3, le
// personnage s'y choisit plus tard (creation.js), sauf dans une partie commune.
// Phase 9 (mission Paulin 9-1) : un emplacement peut tenir une partie commune (commune.js) : créée ou rejointe depuis
// l'accueil, reprise par Continuer ou Jouer ; celui qui la rejoint avec le tutoriel complet passe d'abord par la partie
// d'entraînement (entrainement.js). Une partie commune qui ne peut pas s'ouvrir ramène à l'accueil, qui dit pourquoi.

import { agir, brancherLeNuage, emettre, lireDonnees, noter, partieRangee, preparerLaPartieEnLigne, revenirAuVillage, texte, vitesseDuTemps } from './noyau.js';
import { demarrerHorloge, figerLHorlogePourEssai } from './horloge.js';
import { brancherLaBoiteNoire } from './boiteNoire.js';
import { accorderAvecLePortail, charger, declarerMigration, lancerLaSauvegardeAutomatique, nomGardeParLePortail, recommencer, signalerLeRetour, simulerUneAbsence } from './sauvegarde.js';
import { choisirLEmplacement, codeDeLEmplacement, emplacementEnCours, marquerLEmplacementCommun, migrerLesEmplacements, noterLeDernierJoue } from './emplacements.js';
import { aSonPersonnage, migrerLeNoyau } from './joueur.js';
import { effacerLEmplacement } from './nuage.js';
import { montrerOuverteAilleurs, ouverteAilleurs, prendreLaMain } from './fenetreUnique.js';
import { modeDeLaPartie, moiDansLaCommune } from './meneur.js';
import { avisDuDemarrage, brancherLaCommune, ouvertureDemandee, ouvrirLaCommune, retournerALAccueil } from './commune.js';
import { commencerLEntrainement, entrainementDe, oublierLEntrainement, ouvrirLEntrainement } from './entrainement.js';
import { creerLePersonnage, proposerLePersonnagePlusTard } from '../interface/creation.js';
import * as economie from '../economie/economie.js';
import * as progression from '../progression/progression.js';
import * as tycoon from '../../tycoon/tycoon.js';
import * as guerre from '../../guerre/guerre.js';
import * as ville from '../../ville/ville.js';
import '../effets/effets.js';
import { mesurerLEcran, ouvrirVueVille } from '../rendu/rendu.js';
import { brancherLAbsence } from '../interface/absence.js';
import { brancherLAlerte } from '../interface/alerte.js';
import { afficherAccueil, poserLeMessageDeRotation } from '../interface/accueil.js';
import { accueilAPasser, afficherLaConnexionALaCommune, afficherLAccueilDuJeu } from '../interface/accueilDuJeu.js';
import { brancherLesAnnoncesDeLaCommune } from '../interface/multijoueur.js';
import { appliquerLesPreferences } from '../interface/parametres.js';
import { PANNEAU_DU_VILLAGE } from '../interface/noms.js';
import { ouvrirPanneau } from '../interface/panneaux.js';
import { afficherBarres } from '../interface/barres.js';
import { brancherLesChantiersDAbsence, declarerBatimentsDe } from '../interface/domaines.js';
import { brancherLesActions } from '../interface/actions.js';
import { migrer as migrerLInterface } from '../interface/equipe.js';
import { afficherMessage } from '../interface/messages.js';
import { afficherTriches, declarerTriche } from '../interface/triches.js';
import { brancherLeHorsReseau } from './horsReseau.js';
import { brancherLesRappels } from './rappels.js';
import { brancherLeLivre } from './livre.js';
import { brancherLEntonnoir } from './entonnoir.js';
import { brancherLesGuildes } from './guildes.js';
import { brancherLesNotifications } from '../interface/notifications.js';
import { attendreLesDonneesDuPortail, brancherLePortail, surUnPortail } from './portail.js';
import { brancherLesAnnoncesDuCompte, choisirLaPartie, compteADemander, demanderLeCompte } from '../interface/compte.js';

const ZONE = 'socle/noyau';
const SECONDES_PAR_HEURE = 3600;

// Chaque zone convertit sa propre partie d'une ancienne sauvegarde (docs/contrats.md).
function declarerLesMigrations() {
  declarerMigration('socle/noyau', migrerLeNoyau);
  declarerMigration('socle/economie', economie.migrer);
  declarerMigration('socle/progression', progression.migrer);
  declarerMigration('tycoon', tycoon.migrer);
  declarerMigration('guerre', guerre.migrer);
  declarerMigration('ville', ville.migrer);
  declarerMigration('socle/interface', migrerLInterface);
}

// Les triches du noyau (panneau de test, adresse avec ?debug=1) : accélérer le temps, simuler une absence (une courte,
// une assez longue pour l'accueil du mentor), recommencer.
function declarerLesTriches() {
  const { vitesses, absenceHeures } = lireDonnees(ZONE).triches;
  for (const vitesse of vitesses) declarerTriche(ZONE, 'triche.vitesse', () => vitesseDuTemps(vitesse), { n: vitesse });
  for (const heures of absenceHeures) declarerTriche(ZONE, 'triche.absence', () => simulerUneAbsence(heures * SECONDES_PAR_HEURE), { n: heures });
  declarerTriche(ZONE, 'triche.recommencer', recommencer);
  // La boîte noire (phase 8, mission Paulin 5) : une erreur qui échappe au jeu, et une horloge qui ne bat plus.
  declarerTriche(ZONE, 'triche.erreur', () => setTimeout(() => { throw new Error(texte(ZONE, 'triche.erreur_message')); }));
  declarerTriche(ZONE, 'triche.gel', figerLHorlogePourEssai);
}

// Les domaines qui ont des bâtiments décrivent eux-mêmes leurs actions et ce que montrent leurs fenêtres (docs/contrats.md) ;
// les gérants de la ville agissent sur ceux du tycoon, et la taverne recrute les héros de la guerre, par le même module.
function declarerLesFiches() {
  declarerBatimentsDe('tycoon', tycoon);
  declarerBatimentsDe('ville', ville);
  declarerBatimentsDe('guerre', guerre);
  ville.brancherLeTempleEtLHopital(guerre);
  ville.declarerDomaine('tycoon', tycoon);
  ville.declarerDomaine('guerre', guerre);
  ville.brancherLaTaverne();
  ville.brancherLeVillage();
}

// arrivee : 'court' ou 'complet' à la première ouverture d'une partie commune rejointe (version courte, ou après la
// partie d'entraînement), sinon null ; partie_chargee le dit (décision F3 : Jorys 9-1 y branche le mentor).
function demarrer({ recuperee, nouvelle, reparee, arrivee = null }) {
  ouvrirVueVille();
  afficherBarres();
  declarerLesFiches();
  brancherLesActions();
  brancherLesChantiersDAbsence();
  afficherAccueil();
  brancherLAbsence();
  brancherLAlerte();
  brancherLesNotifications();
  brancherLeLivre();
  brancherLesGuildes();
  declarerLesTriches();
  afficherTriches();
  demarrerHorloge();
  emettre('partie_chargee', { nouvelle, arrivee });
  if (reparee) afficherMessage(ZONE, 'sauvegarde.reparee');
  lancerLaSauvegardeAutomatique();
  signalerLeRetour();
  brancherLesRappels();
  brancherLeNuage(choisirLaPartie);
  brancherLesAnnoncesDuCompte({ recuperee });
  brancherLesAnnoncesDeLaCommune();
  revenirAuVillage();
}

// Le compte avant la partie. Une panne ici (réseau, serveur) ne bloque jamais le jeu : la partie du téléphone s'ouvre.
async function preparerLeCompte() {
  try {
    if (await compteADemander()) await demanderLeCompte();
    return (await preparerLaPartieEnLigne(choisirLaPartie)).recuperee;
  } catch (erreur) {
    noter('compte en ligne en erreur', erreur.message);
    return false;
  }
}

// Le choix de l'accueil dans un autre emplacement : charger sa partie (reprise d'abord du serveur si elle y est plus
// récente), ou y commencer une partie neuve (l'ancienne, s'il y en a une, est mise de côté et effacée en ligne).
async function allerALEmplacement({ action, emplacement }, enPlace) {
  if (action === 'nouvelle') {
    choisirLEmplacement(emplacement);
    await effacerLEmplacement(emplacement, 'avant-nouvelle').catch(() => false);
    return { recuperee: false, ...charger() };
  }
  if (emplacement === emplacementEnCours()) return enPlace;
  choisirLEmplacement(emplacement);
  const recuperee = await preparerLeCompte();
  return { recuperee, ...charger() };
}

// La partie commune de l'emplacement n (ou son entraînement, pas fini) ; le personnage fait dans l'entraînement y entre.
// Rend la partie à démarrer, ou null : elle ne peut pas s'ouvrir, la page recharge sur l'accueil, qui dit pourquoi.
async function ouvrirLaCommuneDe(n, partie, { neuve = false, arrivee = null } = {}) {
  const entrainement = entrainementDe(n);
  if (entrainement && !entrainement.fini) return { recuperee: false, ...ouvrirLEntrainement() };
  afficherLaConnexionALaCommune();
  const ouverte = await ouvrirLaCommune(n, { neuve });
  if (!ouverte.ok) {
    retournerALAccueil({ raison: ouverte.raison, createur: ouverte.createur ?? null });
    return null;
  }
  // La clé de l'entraînement n'est retirée qu'une fois le personnage entré (sinon, il entrera au démarrage suivant).
  const apporte = entrainement?.fini ? entrainement.personnage : null;
  if (apporte) agir('noyau.personnage', apporte).then((reponse) => { if (reponse.ok) oublierLEntrainement(); });
  return { ...partie, nouvelle: ouverte.nouvelle, recuperee: ouverte.recuperee, apporte: Boolean(apporte), arrivee: apporte ? 'complet' : arrivee };
}

// Le choix de l'accueil (ou l'ouverture directe demandée avant un rechargement) : une partie commune à créer, à rejoindre
// ou à reprendre, sinon comme avant (allerALEmplacement).
async function ouvrirLaPartie(choix, enPlace) {
  const { action, emplacement: n } = choix;
  if (action === 'commune_creer') {
    choisirLEmplacement(n);
    await effacerLEmplacement(n, 'avant-commune').catch(() => false);
    marquerLEmplacementCommun(n, choix.code);
    return ouvrirLaCommuneDe(n, { recuperee: false, ...charger() }, { neuve: true });
  }
  if (action === 'commune_rejoindre') {
    choisirLEmplacement(n);
    if (!choix.dejaIci) {
      await effacerLEmplacement(n, 'avant-commune').catch(() => false);
      marquerLEmplacementCommun(n, choix.code);
    }
    // La partie neuve en mémoire : celle chargée derrière l'accueil n'y est plus.
    const partie = { recuperee: false, ...charger() };
    if (choix.tutoriel === 'complet') commencerLEntrainement(n, choix.code);
    else if (entrainementDe(n)) oublierLEntrainement();
    return ouvrirLaCommuneDe(n, partie, { arrivee: 'court' });
  }
  const cible = action === 'continuer' ? emplacementEnCours() : n;
  if (action !== 'nouvelle' && cible && codeDeLEmplacement(cible)) {
    if (cible === emplacementEnCours()) return ouvrirLaCommuneDe(cible, enPlace);
    choisirLEmplacement(cible);
    return ouvrirLaCommuneDe(cible, { recuperee: false, ...charger() });
  }
  return n ? allerALEmplacement(choix, enPlace) : enPlace;
}

// La place de la page vue par le CSS (--place-largeur, --place-hauteur d'interface.css) est posée en px depuis la même
// mesure que format.js (innerWidth, innerHeight) : sinon 100vw / 100dvh peuvent différer sur iPhone écran d'accueil, et
// le cadre du jeu ne remplit plus la page (bandes vertes de chaque côté).
function mesurerLaPlace() {
  const style = document.documentElement.style;
  style.setProperty('--place-largeur', `${window.innerWidth}px`);
  style.setProperty('--place-hauteur', `${window.innerHeight}px`);
  mesurerLEcran();
}

// Remesure l'écran à la prochaine image puis après chaque délai des données (la taille peut n'être stable qu'un peu après).
function remesurerBientot() {
  requestAnimationFrame(mesurerLaPlace);
  for (const delai of lireDonnees(ZONE).mesureDeLEcran.delaisMs) setTimeout(mesurerLaPlace, delai);
}

// format.js n'écoute que 'resize' : un iPhone lancé depuis l'écran d'accueil peut mesurer une taille pas encore stable
// au démarrage ou après une rotation, sans 'resize' ensuite. On remesure aussi sur ces signaux (sans coût : format.js
// ne prévient que d'un changement).
function suivreLaTailleDeLEcran() {
  window.addEventListener('resize', mesurerLaPlace);
  window.addEventListener('orientationchange', remesurerBientot);
  window.visualViewport?.addEventListener('resize', mesurerLaPlace);
  window.addEventListener('pageshow', remesurerBientot);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') remesurerBientot(); });
  remesurerBientot();
}

// Le SDK du portail n'a répondu qu'après l'attente du lancement (V3-PA1). Encore à l'accueil : si le portail tenait une
// partie que ce navigateur n'avait pas (ou une plus récente), la page recharge pour la lire ; sans cela, « Commencer »
// ouvrirait une partie neuve par-dessus celle du joueur. Une partie déjà ouverte reste celle qu'on joue : celle du
// portail, si elle diffère, est mise de côté.
let partieOuverte = false;

function accorderEnRetard() {
  if (partieOuverte) accorderAvecLePortail({ enJeu: true });
  else if (accorderAvecLePortail()) window.location.reload();
}

async function lancer() {
  brancherLaBoiteNoire();
  brancherLePortail();
  mesurerLaPlace();
  suivreLaTailleDeLEcran();
  poserLeMessageDeRotation();
  appliquerLesPreferences();
  // Dès le lancement, avant l'accueil : une version publiée en attente prend la main ici (V3-PA7, horsReseau.js).
  brancherLeHorsReseau();
  brancherLEntonnoir();
  if (ouverteAilleurs()) return montrerOuverteAilleurs();
  prendreLaMain();
  // Sur un portail qui garde les parties (CrazyGames) : la partie la plus récente, du navigateur ou du portail, est
  // posée avant toute lecture (V3-PA1). Ailleurs, ou si le SDK tarde : rien n'attend.
  if (await attendreLesDonneesDuPortail(nomGardeParLePortail, accorderEnRetard)) accorderAvecLePortail();
  migrerLesEmplacements();
  declarerLesMigrations();
  const recuperee = await preparerLeCompte();
  const partieExiste = partieRangee();
  const enPlace = { recuperee, ...charger() };
  // Après un rechargement voulu (partie commune à reprendre, entraînement fini), la partie s'ouvre sans l'accueil ;
  // après un échec, l'accueil dit pourquoi (avis).
  const directe = ouvertureDemandee();
  const avis = avisDuDemarrage();
  // V3-PA3 : sur un portail, à la première visite, pas d'accueil : le jeu démarre.
  let choix = directe ? { action: 'charger', ...directe } : null;
  if (!choix) choix = accueilAPasser(partieExiste) ? { action: 'continuer' } : await afficherLAccueilDuJeu({ partieExiste, avis });
  const partie = await ouvrirLaPartie(choix, enPlace);
  if (!partie) return;
  partieOuverte = true;
  noterLeDernierJoue();
  const commune = modeDeLaPartie() === 'commune';
  // V3-PA3 : une partie solo neuve part avec un personnage tiré au hasard (joueur.js) ; la fiche est proposée quand le
  // manoir est libéré (creation.js). Dans une partie commune, chacun fait le sien en entrant, comme avant.
  if (commune && !aSonPersonnage(moiDansLaCommune()) && !partie.apporte) await creerLePersonnage();
  demarrer(partie);
  if (commune) brancherLaCommune();
  else proposerLePersonnagePlusTard();
  if (choix.multijoueur && modeDeLaPartie() === 'solo') ouvrirPanneau(PANNEAU_DU_VILLAGE);
}

// V2, mission C : le jeu ne tourne pas dans le cadre d'un autre site (un cadre invisible ferait toucher au joueur ce qu'il
// ne voit pas). GitHub Pages ne permet pas d'en-tête : la page le vérifie elle-même, et ne démarre pas.
// Exception : la version faite pour un portail de jeux (portail.js), que le portail montre dans son cadre.
function dansLeCadreDUnAutreSite() {
  if (window.top === window.self || surUnPortail()) return false;
  try {
    return window.top.location.origin !== window.location.origin;
  } catch {
    return true;
  }
}

if (dansLeCadreDUnAutreSite()) document.documentElement.hidden = true;
else lancer();
