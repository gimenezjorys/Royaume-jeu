// Le jeu publié sur un portail de jeux web (CrazyGames, GameDistribution, itch.io). Préparé le 1er déc. 2026.
// La version « portail » est fabriquée par « npm run portail » (outils/portail.js) : sa page porte
// <meta name="portail" content="crazygames|gamedistribution|itch">. Sans cette balise (GitHub Pages, local), rien ne change.
// Sur un portail :
// - le jeu accepte d'être dans le cadre du site du portail (c'est ainsi que les portails montrent les jeux) ;
// - pas de compte ni de jeu en ligne (règle des portails : pas de connexion extérieure) : serveurConnu() répond non ;
// - le SDK du portail est chargé : début de partie, et les pubs (décision de Jorys, 1er déc. 2026 : B14 levée) ;
// - sur CrazyGames, la partie est aussi gardée par le module de données du SDK (V3-PA1, audit F1) : il devient le second
//   rangement du stockage (stockage.js), et la sauvegarde s'accorde avec lui au lancement (sauvegarde.js).
// Les pubs : une pub récompensée que le joueur choisit (des gemmes, écran des gemmes), et une pub de pause après un
// combat, au plus une toutes les minutesEntrePubs (data/socle/noyau, clé portail). Pendant une pub, le temps du jeu
// s'arrête (raison 'pub') et le son se coupe (événements pub_commencee et pub_finie).

import { ecouter, emettre } from './diffusion.js';
import { lireDonnees } from './donnees.js';
import { mettreEnPause, reprendre } from './horloge.js';
import { brancherLeSecondRangement, debrancherLeSecondRangement, secondRangementBranche } from './stockage.js';

const ZONE = 'socle/noyau';
const SDK_CRAZYGAMES = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const SDK_GAMEDISTRIBUTION = 'https://html5.api.gamedistribution.com/main.min.js';

let portail = null;
let crazy = null; // le SDK de CrazyGames, une fois prêt
let gd = false; // le SDK de GameDistribution est prêt
let derniereRecompenseGD = false;
let finDeLaDernierePub = 0;
let branchement = Promise.resolve(); // le SDK du portail en train de se brancher
let garderLeNom = () => false; // les noms que le module de données reçoit (sauvegarde.js le dit)
let rangementTardif = null; // à appeler si le module de données n'arrive qu'après le lancement

// Le nom du portail, ou null hors portail.
export function quelPortail() {
  return globalThis.document?.querySelector('meta[name="portail"]')?.content || null;
}

export function surUnPortail() {
  return quelPortail() !== null;
}

function reglages() {
  return lireDonnees(ZONE).portail;
}

function chargerLeScript(adresse, id) {
  return new Promise((resoudre, refuser) => {
    const script = document.createElement('script');
    script.src = adresse;
    if (id) script.id = id;
    script.onload = resoudre;
    script.onerror = refuser;
    document.head.append(script);
  });
}

// Un appel au SDK qui ne casse jamais le jeu : un portail absent ou en panne laisse jouer.
function essayer(appel) {
  try {
    return appel();
  } catch {
    return undefined;
  }
}

// ----- Pendant une pub : le temps s'arrête, le son se coupe -----

function pubCommencee() {
  mettreEnPause('pub');
  emettre('pub_commencee', {});
}

function pubFinie() {
  reprendre('pub');
  finDeLaDernierePub = Date.now();
  emettre('pub_finie', {});
}

// ----- CrazyGames -----

// Le module de données (docs.crazygames.com/sdk/data, lu le 8 déc. 2026) : les gestes de localStorage, déjà chargé quand
// init() répond ; 1 Mo en tout ; il lève dataModuleDisabled tant que « Progress Save » n'est pas coché à la soumission.
function brancherLesDonneesDeCrazyGames(sdk) {
  const donnees = essayer(() => sdk.data);
  if (!donnees || typeof donnees.getItem !== 'function') return;
  brancherLeSecondRangement({
    lire: (cle) => donnees.getItem(cle),
    ecrire: (cle, texte) => donnees.setItem(cle, texte),
    effacer: (cle) => donnees.removeItem(cle),
  }, (nom) => garderLeNom(nom));
  if (rangementTardif) essayer(rangementTardif);
}

async function brancherCrazyGames() {
  await chargerLeScript(SDK_CRAZYGAMES);
  const sdk = window.CrazyGames?.SDK;
  if (!sdk) return;
  await sdk.init();
  crazy = sdk;
  brancherLesDonneesDeCrazyGames(sdk);
  essayer(() => sdk.game.loadingStart());
  ecouter('partie_chargee', () => essayer(() => {
    sdk.game.loadingStop();
    sdk.game.gameplayStart();
  }));
}

function pubCrazyGames(sorte) {
  return new Promise((resoudre) => {
    let commencee = false;
    const fin = (vue) => {
      if (commencee) pubFinie();
      resoudre(vue);
    };
    const lancee = essayer(() => {
      crazy.ad.requestAd(sorte, {
        adStarted: () => {
          commencee = true;
          pubCommencee();
        },
        adFinished: () => fin(true),
        adError: () => fin(false),
      });
      return true;
    });
    if (!lancee) resoudre(false);
  });
}

// ----- GameDistribution -----

// Le SDK de GameDistribution veut ses réglages avant d'être chargé ; il prévient du début et de la fin de chaque pub.
async function brancherGameDistribution() {
  const id = document.querySelector('meta[name="portail-id"]')?.content;
  if (!id) return;
  window.GD_OPTIONS = {
    gameId: id,
    onEvent: (evenement) => {
      if (evenement.name === 'SDK_READY') gd = true;
      if (evenement.name === 'SDK_GAME_PAUSE') pubCommencee();
      if (evenement.name === 'SDK_GAME_START') pubFinie();
      if (evenement.name === 'SDK_REWARDED_WATCH_COMPLETE') derniereRecompenseGD = true;
    },
  };
  await chargerLeScript(SDK_GAMEDISTRIBUTION, 'gamedistribution-jssdk');
}

async function pubGameDistribution(sorte) {
  derniereRecompenseGD = false;
  try {
    await window.gdsdk.showAd(sorte === 'rewarded' ? 'rewarded' : undefined);
  } catch {
    return false;
  }
  return sorte === 'rewarded' ? derniereRecompenseGD : true;
}

// ----- Ce que le jeu appelle -----

// Vrai quand une pub peut être demandée (portail avec SDK prêt, pubs permises par le portail).
export function pubPossible() {
  if (crazy) return essayer(() => crazy.environment) !== 'disabled';
  return gd && typeof window.gdsdk !== 'undefined';
}

// Demande une pub ('rewarded' ou 'midgame'). Renvoie vrai si elle a été vue jusqu'au bout. Jamais d'erreur.
export async function montrerUnePub(sorte) {
  if (!pubPossible()) return false;
  if (crazy) return pubCrazyGames(sorte);
  return pubGameDistribution(sorte);
}

// La pub de pause, à un moment calme (après un combat) : au plus une toutes les minutesEntrePubs.
function pubDePause() {
  const attente = reglages().minutesEntrePubs * 60 * 1000;
  if (Date.now() - finDeLaDernierePub < attente) return;
  finDeLaDernierePub = Date.now();
  montrerUnePub('midgame');
}

// Attend, au lancement, que le module de données du portail soit prêt à rendre la partie du joueur : au plus
// attenteDuSdkSecondes (data/socle/noyau, clé portail), pour qu'un SDK lent ou absent ne retienne jamais le jeu.
// garder(nom) : les noms que le portail reçoit. tardif : appelé si le module n'arrive qu'après l'attente.
// Rend vrai si le module est prêt. Hors CrazyGames : faux, tout de suite.
export function attendreLesDonneesDuPortail(garder, tardif) {
  if (quelPortail() !== 'crazygames') return Promise.resolve(false);
  garderLeNom = garder;
  let minuteur = null;
  const attente = new Promise((resoudre) => {
    minuteur = setTimeout(() => {
      rangementTardif = tardif;
      resoudre(false);
    }, reglages().attenteDuSdkSecondes * 1000);
  });
  return Promise.race([branchement.then(() => secondRangementBranche()), attente]).then((pret) => {
    clearTimeout(minuteur);
    if (pret) rangementTardif = null;
    return pret;
  });
}

// Appelé au lancement du jeu (demarrage.js). Hors portail : rien.
export function brancherLePortail() {
  branchement = brancher();
  return branchement;
}

async function brancher() {
  portail = quelPortail();
  if (!portail) return;
  document.documentElement.classList.add('portail');
  finDeLaDernierePub = Date.now(); // pas de pub de pause dans les premières minutes
  ecouter('combat_termine', pubDePause);
  try {
    if (portail === 'crazygames') await brancherCrazyGames();
    if (portail === 'gamedistribution') await brancherGameDistribution();
  } catch {
    // Pas de SDK (réseau, bloqueur de pubs) : le jeu se joue quand même, sans pub.
    crazy = null;
    gd = false;
    debrancherLeSecondRangement();
  }
}
