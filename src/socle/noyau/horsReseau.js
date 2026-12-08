// Le jeu sans réseau (phase 7, mission Paulin 4) : au démarrage, le noyau enregistre le service worker (sw.js, à la
// racine), qui garde les fichiers du jeu pour l'ouvrir sans réseau et reçoit les notifications, jeu fermé.
// En développement (localhost, 127.0.0.1), il ne s'enregistre jamais sans ?sw=1 : il ne doit jamais y servir une
// ancienne version ; un service worker resté d'un essai y est retiré, et la page se recharge une fois sans lui.
// Avec ?debug=1, il s'enregistre, mais va d'abord au réseau pour cette page : un essai voit toujours la dernière version.
// Une nouvelle version s'installe en arrière-plan (sw.js) : la partie en cours ne change pas. Au lancement suivant, une
// version en attente prend la main tout de suite et la page se recharge une fois, avant la partie (V3-PA7) : après une
// publication, le jeu n'ouvre jamais l'ancienne version deux fois de suite (le défaut qui avait fait retirer sw.js).

const ADRESSE_DU_SW = new URL('../../../sw.js', import.meta.url);
const PARAMETRES = new URLSearchParams(window.location.search);
const CLE_RECHARGEE = 'jeu-du-royaume.sans-service-worker';
const CLE_MISE_A_JOUR = 'jeu-du-royaume.version-prise';
const PREFIXE_DES_CACHES = 'royaume-';

let enregistrement = Promise.resolve(null);

function possible() {
  return 'serviceWorker' in navigator;
}

// Cet ordinateur, celui du développement.
export function enDeveloppement() {
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
}

function voulu() {
  return !enDeveloppement() || PARAMETRES.get('sw') === '1';
}

// Vrai si le service worker est (ou sera) enregistré sur cette page.
export function serviceWorkerVoulu() {
  return possible() && voulu();
}

// Retire un service worker resté d'un essai (?sw=1) et ses caches. Si la page vient de lui, elle se recharge une fois.
async function retirer() {
  const anciens = await navigator.serviceWorker.getRegistrations();
  if (!anciens.length) return;
  await Promise.all(anciens.map((ancien) => ancien.unregister()));
  for (const nom of await caches.keys()) if (nom.startsWith(PREFIXE_DES_CACHES)) await caches.delete(nom);
  if (!navigator.serviceWorker.controller || dejaRechargee()) return;
  window.location.reload();
}

// Vrai si la page s'est déjà rechargée pour ça (une seule fois par onglet) ; sinon le note.
function dejaRechargee() {
  try {
    if (window.sessionStorage.getItem(CLE_RECHARGEE)) return true;
    window.sessionStorage.setItem(CLE_RECHARGEE, '1');
    return false;
  } catch {
    return true;
  }
}

// Une seule fois par onglet : la page se recharge quand la nouvelle version a pris la main.
function rechargerALaBascule() {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    try {
      if (window.sessionStorage.getItem(CLE_MISE_A_JOUR)) return;
      window.sessionStorage.setItem(CLE_MISE_A_JOUR, '1');
    } catch {
      return;
    }
    window.location.reload();
  });
}

// Au lancement : une version publiée depuis la dernière fois attend ; elle prend la main (seulement si une ancienne
// sert déjà cette page : au tout premier lancement, il n'y a rien à remplacer).
function prendreLaVersionEnAttente(fait) {
  if (!fait.waiting || !navigator.serviceWorker.controller) return;
  rechargerALaBascule();
  fait.waiting.postMessage({ type: 'prendre' });
}

async function enregistrer() {
  const fait = await navigator.serviceWorker.register(ADRESSE_DU_SW, { updateViaCache: 'none' });
  prendreLaVersionEnAttente(fait);
  fait.update().catch(() => {});
  return fait;
}

// À appeler une fois, au démarrage. Sans service worker (navigateur trop ancien, refus), le jeu marche comme avant.
export function brancherLeHorsReseau() {
  if (!possible()) return;
  if (!serviceWorkerVoulu()) {
    retirer().catch(() => {});
    return;
  }
  enregistrement = enregistrer().catch(() => null);
}

// L'enregistrement du service worker (pour les notifications), ou null s'il n'y en a pas.
export function serviceWorkerDuJeu() {
  return enregistrement;
}
