// La boîte noire (phase 8, mission Paulin 5, faite par Romain à la place de Paulin ; retour P2, un gel qui se perd).
// - Les erreurs qui échappent au jeu (événements error et unhandledrejection de la page) sont notées dans le journal
//   interne (journal.js), sans rien écrire dans la console.
// - Les dernières lignes du journal et les noms des derniers événements sont gardés sur l'appareil, à part de la
//   sauvegarde (clé boiteNoire.cle) : la forme de la partie ne change pas.
// - Un battement : la boîte noire note régulièrement que la session est ouverte ; une page cachée ou fermée la note
//   fermée. Au lancement suivant, une session restée ouverte est un arrêt anormal : le journal le dit, avec l'heure du
//   dernier battement. Rien n'est montré au joueur.
// - Un guetteur, avec sa propre minuterie : si l'horloge n'a plus d'image depuis guetteur.seuilMs alors que la page est
//   visible, la boîte noire le note et émet jeu_fige ; l'interface propose alors de recharger (gel.js).
// - rapportDuJeu(version) : le texte de « Signaler un problème » (Paramètres) ; rien n'est envoyé tout seul.
// Réglages : data/socle/noyau/equilibrage.json, clé boiteNoire ; textes : boite_noire.*.

import { lireDonnees, texte } from './donnees.js';
import { emettre, suivreLesEvenements } from './diffusion.js';
import { dernierBattement, horlogeEnMarche } from './horloge.js';
import { avertissements, noter, reprendreLeJournal } from './journal.js';
import { ecrireStockage, lireStockage } from './stockage.js';

const ZONE = 'socle/noyau';
const evenements = [];
let sessionOuverte = true;
let visibleDepuis = performance.now();
let figeSignale = false;
let enEcriture = false;

function reglages() {
  return lireDonnees(ZONE).boiteNoire;
}

function lire() {
  try {
    return JSON.parse(lireStockage(reglages().cle) ?? 'null') ?? {};
  } catch {
    return {};
  }
}

// Une écriture refusée note une ligne au journal, qui redemande une écriture : on ne s'appelle pas soi-même.
function ecrire() {
  if (enEcriture) return;
  enEcriture = true;
  try {
    const contenu = { session: { ouverte: sessionOuverte, battement: Date.now() }, lignes: avertissements(), evenements };
    ecrireStockage(reglages().cle, JSON.stringify(contenu));
  } finally {
    enEcriture = false;
  }
}

// Le nom de chaque événement émis, sauf ceux qui reviennent à chaque image (boiteNoire.evenementsIgnores).
function noterLEvenement(nom) {
  if (reglages().evenementsIgnores.includes(nom)) return;
  evenements.push(`${new Date().toTimeString().slice(0, 8)} ${nom}`);
  const maximum = reglages().evenementsGardes;
  if (evenements.length > maximum) evenements.splice(0, evenements.length - maximum);
}

function decrireLErreur(evenement) {
  const erreur = evenement.error ?? evenement.reason;
  const message = erreur?.message ?? evenement.message ?? String(erreur);
  const lieu = evenement.filename ? ` (${evenement.filename.split('/').slice(-2).join('/')}:${evenement.lineno})` : '';
  return `${message}${lieu}`;
}

function surUneErreur(evenement) {
  noter(texte(ZONE, evenement.type === 'unhandledrejection' ? 'boite_noire.promesse' : 'boite_noire.erreur'), decrireLErreur(evenement));
  evenement.preventDefault();
  ecrire();
}

// Le guetteur : l'horloge ne bat plus alors que la page est visible depuis assez longtemps.
function guetter() {
  const { seuilMs } = reglages().guetteur;
  const maintenant = performance.now();
  const battement = dernierBattement();
  if (!horlogeEnMarche() || document.hidden || battement === null || maintenant - visibleDepuis < seuilMs) return;
  const fige = maintenant - battement > seuilMs;
  if (fige && !figeSignale) {
    figeSignale = true;
    noter(texte(ZONE, 'boite_noire.fige'));
    ecrire();
    emettre('jeu_fige');
  }
  if (!fige) figeSignale = false;
}

function suivreLaPage() {
  sessionOuverte = !document.hidden;
  if (!document.hidden) visibleDepuis = performance.now();
  ecrire();
}

// À appeler une fois, tout au début du démarrage (avant le chargement de la partie).
export function brancherLaBoiteNoire() {
  const avant = lire();
  evenements.push(...(avant.evenements ?? []));
  reprendreLeJournal(avant.lignes ?? [], ecrire);
  if (avant.session?.ouverte) {
    const heure = new Date(avant.session.battement).toLocaleString();
    noter(texte(ZONE, 'boite_noire.arret_anormal'), texte(ZONE, 'boite_noire.dernier_battement', { heure }));
  }
  suivreLesEvenements(noterLEvenement);
  window.addEventListener('error', surUneErreur);
  window.addEventListener('unhandledrejection', surUneErreur);
  document.addEventListener('visibilitychange', suivreLaPage);
  window.addEventListener('pagehide', () => { sessionOuverte = false; ecrire(); });
  const { battementMs, guetteur } = reglages();
  setInterval(() => { if (!document.hidden) ecrire(); }, battementMs);
  setInterval(guetter, guetteur.intervalleMs);
  ecrire();
}

// Le rapport à copier pour l'équipe : version, appareil, navigateur, écran, puis les dernières lignes et événements.
export function rapportDuJeu(version) {
  const lignes = avertissements();
  return [
    texte(ZONE, 'boite_noire.rapport.titre'),
    texte(ZONE, 'boite_noire.rapport.version', { version }),
    texte(ZONE, 'boite_noire.rapport.date', { date: new Date().toLocaleString() }),
    texte(ZONE, 'boite_noire.rapport.appareil', { appareil: navigator.userAgentData?.platform || navigator.platform || '?' }),
    texte(ZONE, 'boite_noire.rapport.navigateur', { navigateur: navigator.userAgent }),
    texte(ZONE, 'boite_noire.rapport.ecran', { largeur: window.innerWidth, hauteur: window.innerHeight, densite: window.devicePixelRatio }),
    '',
    texte(ZONE, 'boite_noire.rapport.journal', { n: lignes.length }),
    ...(lignes.length ? lignes : [texte(ZONE, 'boite_noire.rapport.rien')]),
    '',
    texte(ZONE, 'boite_noire.rapport.evenements', { n: evenements.length }),
    ...evenements,
  ].join('\n');
}
