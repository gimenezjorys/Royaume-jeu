// Le jeu publié sur un portail de jeux web (CrazyGames, itch.io). Préparé le 1er déc. 2026 pour la publication sur les portails.
// La version « portail » est fabriquée par « npm run portail » (outils/portail.js) : sa page porte
// <meta name="portail" content="crazygames"> (ou "itch"). Sans cette balise (GitHub Pages, local), ce fichier ne fait rien.
// Sur un portail :
// - le jeu accepte d'être dans le cadre du site du portail (c'est ainsi que les portails montrent les jeux) ;
// - pas de compte ni de jeu en ligne (règle des portails : pas de connexion extérieure) : serveurConnu() répond non ;
// - CrazyGames : son SDK est chargé et apprend quand le joueur commence à jouer (gameplayStart), seul appel exigé
//   pour un lancement « Basic » de CrazyGames. Aucune pub : B14 tient (docs/conception/10-decisions.md).

import { ecouter } from './diffusion.js';

const SDK_CRAZYGAMES = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

let sdk = null;

// Le nom du portail ('crazygames'), ou null hors portail.
export function quelPortail() {
  return globalThis.document?.querySelector('meta[name="portail"]')?.content || null;
}

export function surUnPortail() {
  return quelPortail() !== null;
}

function chargerLeScript(adresse) {
  return new Promise((resoudre, refuser) => {
    const script = document.createElement('script');
    script.src = adresse;
    script.onload = resoudre;
    script.onerror = refuser;
    document.head.append(script);
  });
}

// Un appel au SDK qui ne casse jamais le jeu : un portail absent ou en panne laisse jouer.
function auSdk(appel) {
  try {
    appel(sdk);
  } catch {
    // Le jeu continue sans le portail.
  }
}

async function brancherCrazyGames() {
  await chargerLeScript(SDK_CRAZYGAMES);
  sdk = window.CrazyGames?.SDK ?? null;
  if (!sdk) return;
  await sdk.init();
  auSdk((s) => s.game.loadingStart());
  ecouter('partie_chargee', () => auSdk((s) => {
    s.game.loadingStop();
    s.game.gameplayStart();
  }));
}

// Appelé au lancement du jeu (demarrage.js). Hors portail : rien.
export async function brancherLePortail() {
  const portail = quelPortail();
  if (!portail) return;
  document.documentElement.classList.add('portail');
  try {
    if (portail === 'crazygames') await brancherCrazyGames();
  } catch {
    // Pas de SDK (réseau, bloqueur de pubs) : le jeu se joue quand même.
    sdk = null;
  }
}
