// L'entonnoir du début (V3-PA3, décision 5 : savoir où les joueurs s'arrêtent, sans compte, sans bibliothèque).
// Une partie neuve tire un numéro au hasard, qui ne sert qu'à relier les étapes d'une même partie. Puis chaque étape du
// tutoriel atteinte pour la première fois (tutoriel_etape ; pas pendant une relecture depuis l'aide) est notée avec les
// secondes écoulées depuis l'ouverture de la page qui a commencé la partie ; « debut » marque la partie lancée,
// « termine » ou « passe » la fin du tutoriel. Rien d'autre : ni pseudo, ni compte, ni texte.
// Les étapes sont gardées sur ce téléphone (une clé par emplacement), puis envoyées au serveur par petits paquets
// (POST /entonnoir, serveur/cloudflare/entonnoir.js) ; un envoi raté repart plus tard. Le réglage « Aider à améliorer le
// jeu » (parametres.js, activé par défaut) coupe tout : la file est vidée et rien ne part. Sur un portail de jeux (pas
// de serveur), rien n'est noté : les SDK des portails n'ont pas d'outil de mesure (docs du 8 déc. 2026).
// Réglages : data/socle/noyau/equilibrage.json, clé entonnoir.

import { maintenant } from './calendrier.js';
import { lireDonnees } from './donnees.js';
import { ecouter } from './diffusion.js';
import { emplacementEnCours } from './emplacements.js';
import { surUnPortail } from './portail.js';
import { appelerLeServeur, serveurConnu } from './serveur.js';
import { ecrireStockage, effacerStockage, lireStockage } from './stockage.js';

const ZONE = 'socle/noyau';
// Le moment où la page s'est ouverte (l'heure du jeu, moins le temps depuis le chargement).
const OUVERTURE = maintenant() - Math.round(performance.now());

let permis = true;
let relecture = false;
let minuterie = null;
let envoiEnCours = false;

function reglages() {
  return lireDonnees(ZONE).entonnoir;
}

function cle() {
  return `${reglages().cle}.${emplacementEnCours()}`;
}

// La mesure de la partie en cours : { partie, debut, vues: [étapes déjà notées], file: [{ etape, secondes }] }, ou null.
function lire() {
  try {
    const mesure = JSON.parse(lireStockage(cle()) ?? 'null');
    return mesure && typeof mesure.partie === 'string' && Array.isArray(mesure.file) ? mesure : null;
  } catch {
    return null;
  }
}

function ecrire(mesure) {
  ecrireStockage(cle(), JSON.stringify(mesure));
}

function numeroAuHasard() {
  return [...crypto.getRandomValues(new Uint8Array(reglages().numeroOctets))].map((octet) => octet.toString(16).padStart(2, '0')).join('');
}

// Une étape notée une seule fois par partie ; la file part par paquet de reglages().paquet, sinon après envoiSecondes.
function noter(etape) {
  const mesure = lire();
  if (!permis || !mesure || mesure.vues.includes(etape)) return;
  const { fileMax, paquet, envoiSecondes } = reglages();
  mesure.vues.push(etape);
  mesure.file = [...mesure.file, { etape, secondes: Math.max(0, Math.round((maintenant() - mesure.debut) / 1000)) }].slice(-fileMax);
  ecrire(mesure);
  if (mesure.file.length >= paquet) envoyer();
  else if (!minuterie) minuterie = setTimeout(envoyer, envoiSecondes * 1000);
}

// Envoie la file (au plus un paquet du serveur à la fois). keepalive : la page se ferme, l'envoi doit lui survivre.
export async function envoyer({ keepalive = false } = {}) {
  clearTimeout(minuterie);
  minuterie = null;
  const mesure = lire();
  if (!permis || !mesure?.file.length || envoiEnCours || !serveurConnu()) return;
  const etapes = mesure.file.slice(0, reglages().serveur.etapesParPaquet);
  envoiEnCours = true;
  const reponse = await appelerLeServeur('/entonnoir', { corps: { partie: mesure.partie, etapes }, keepalive });
  envoiEnCours = false;
  const apres = lire();
  // Un paquet refusé pour sa forme (statut 400) ne repartira pas mieux : il est retiré comme un paquet reçu.
  if ((!reponse.ok && reponse.statut !== 400) || !apres || apres.partie !== mesure.partie) return;
  apres.file = apres.file.slice(etapes.length);
  ecrire(apres);
  if (apres.file.length) minuterie = setTimeout(envoyer, reglages().envoiSecondes * 1000);
}

// Le réglage « Aider à améliorer le jeu » : coupé, la file de chaque emplacement est vidée et rien ne part plus.
export function reglerLEntonnoir(oui) {
  permis = oui !== false;
  if (permis) return;
  clearTimeout(minuterie);
  minuterie = null;
  for (let n = 1; n <= lireDonnees(ZONE).parties.emplacements; n += 1) effacerStockage(`${reglages().cle}.${n}`);
}

// Une partie neuve commence sa mesure (un numéro tiré au hasard) ; une partie reprise garde la sienne.
function commencer({ nouvelle }) {
  if (!permis || !nouvelle) return;
  ecrire({ partie: numeroAuHasard(), debut: OUVERTURE, vues: [], file: [] });
  noter(reglages().etapes.debut);
}

export function brancherLEntonnoir() {
  if (surUnPortail()) return;
  ecouter('partie_chargee', commencer);
  ecouter('tutoriel_commence', ({ rejoue }) => { relecture = Boolean(rejoue); });
  ecouter('tutoriel_etape', ({ id }) => { if (!relecture && typeof id === 'string') noter(id); });
  ecouter('tutoriel_termine', ({ passe }) => {
    if (!relecture) noter(reglages().etapes[passe ? 'passe' : 'termine']);
    relecture = false;
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') envoyer({ keepalive: true }); });
}
