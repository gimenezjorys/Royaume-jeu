// La pièce de la taverne (moule commun de socle/rendu) : des villageois entrent et attendent au comptoir.
// Les servir donne une « soirée animée » : du bonheur en plus pendant un moment (travail à la main).
// Le tableau des gérants ouvre leur recrutement, l'avis de recrutement celui des héros (panneaux de l'interface).
// Forme de la pièce : data/ville/equilibrage.json, clé interieurs.taverne. Chiffres du bonus : clé bonheur.

import { emettre, gesteCommun, jeMene, lireDonnees, partieDe, tempsDeJeu, texte } from '../socle/noyau/noyau.js';
import { declarerTypeDePoste, declarerVieDInterieur } from '../socle/rendu/rendu.js';
import { PANNEAU_DES_GERANTS, PANNEAU_DES_HEROS, ouvrirPanneau } from '../socle/interface/interface.js';
import { recrutementOuvert } from './herosALaTaverne.js';
import { imageDe } from '../socle/effets/effets.js';

const ZONE = 'ville';
const TAVERNE = 'taverne';
const COMPTOIR = 'assets/ville/poste-comptoir-taverne.svg';
const TABLEAU = 'assets/ville/poste-tableau-gerants.svg';
const TABLE = 'assets/ville/poste-table.svg';
const VILLAGEOIS = 'assets/ville/villageois.svg';
const AVIS = 'assets/ville/poste-avis-heros.svg';

const SECONDE_DE_VISITE = 1;
const MS = 1000;
let visite = null;

// L'image peinte du villageois (registre d'images) ; l'ancien SVG en repli.
function imageDuVillageois() {
  return imageDe('villageois', VILLAGEOIS);
}

function piece() {
  return lireDonnees(ZONE).interieurs[TAVERNE];
}

function bonheurEtat() {
  return partieDe(ZONE).bonheur;
}

// Secondes de jeu qui restent de la soirée animée.
export function soireeRestante() {
  return Math.max(0, (bonheurEtat().soireeJusqua ?? 0) - tempsDeJeu());
}

// La soirée animée commence (ou repart de zéro) : un geste (gesteCommun du noyau), joué chez le meneur dans une partie
// commune (phase 9, mission Paulin 9-2) ; la visite elle-même ne se joue que sur ce téléphone.
const animerLaSoiree = gesteCommun('ville.soireeALaTaverne', () => {
  bonheurEtat().soireeJusqua = tempsDeJeu() + lireDonnees(ZONE).bonheur.soireeSecondes;
  emettre('soiree_animee', {});
  return true;
});

function servir(client) {
  animerLaSoiree();
  client.etat = 'servi';
  const tables = piece().tables;
  const table = tables[Math.floor(Math.random() * tables.length)];
  client.visiteur.allerVers(table.colonne, table.ligne, () => faireSortir(client));
}

function faireSortir(client) {
  const { entree } = visite?.piece ?? {};
  if (!entree) return;
  client.etat = 'part';
  client.visiteur.allerVers(entree.colonne, entree.ligne, () => {
    client.visiteur.retirer();
    if (visite?.client === client) visite.client = null;
  });
}

function clientQuiAttend() {
  return visite?.client?.etat === 'attend' ? visite.client : null;
}

function actionDuComptoir() {
  const client = clientQuiAttend();
  if (!client) return { texte: texte(ZONE, 'poste.comptoir.attente'), possible: false };
  return { texte: texte(ZONE, 'poste.comptoir.servir'), possible: true, agir: () => servir(client) };
}

function actionDuTableau() {
  return { texte: texte(ZONE, 'poste.tableau.voir'), possible: true, agir: () => ouvrirPanneau(PANNEAU_DES_GERANTS) };
}

// L'avis de recrutement des héros : il ouvre leur écran quand le recrutement est ouvert (grille du manoir, « heros »).
function actionDeLAvis() {
  if (!recrutementOuvert()) return null;
  return { texte: texte(ZONE, 'poste.avis.voir'), possible: true, agir: () => ouvrirPanneau(PANNEAU_DES_HEROS) };
}

function faireEntrer() {
  const client = { etat: 'arrive', patience: piece().patienceSecondes, visiteur: visite.piece.ajouterVisiteur(imageDuVillageois()) };
  const { attente } = piece();
  client.visiteur.allerVers(attente.colonne, attente.ligne, () => { if (client.etat === 'arrive') client.etat = 'attend'; });
  visite.client = client;
}

// À chaque tic, pendant la visite : un villageois à la fois ; s'il attend trop, il repart.
export function avancerLaTaverne(secondes) {
  if (!visite) return;
  const client = clientQuiAttend();
  if (client) {
    client.patience -= secondes;
    if (client.patience <= 0) faireSortir(client);
  }
  if (visite.client) return;
  visite.prochainDans -= secondes;
  if (visite.prochainDans > 0) return;
  visite.prochainDans = piece().visiteurSecondes;
  faireEntrer();
}

function bonus() {
  const reste = soireeRestante();
  if (reste <= 0) return null;
  return texte(ZONE, 'taverne.bonus', { n: lireDonnees(ZONE).bonheur.soiree, s: Math.ceil(reste) });
}

// À appeler une fois, au démarrage, quand le rendu est chargé (la taverne et le rendu s'importent l'un l'autre
// par la ville : déclarer au chargement du module arriverait trop tôt).
export function brancherLaTaverne() {
  declarerTypeDePoste('comptoir_taverne', { images: [COMPTOIR], image: () => COMPTOIR, action: actionDuComptoir });
  declarerTypeDePoste('tableau_gerants', { images: [TABLEAU], image: () => TABLEAU, action: actionDuTableau });
  declarerTypeDePoste('table', { images: [TABLE], image: () => TABLE, action: () => null });
  declarerTypeDePoste('avis_heros', { images: [AVIS], image: () => AVIS, action: actionDeLAvis });

  declarerVieDInterieur(TAVERNE, {
    images: [imageDuVillageois()],
    bonus,
    ouvrir: (pieceOuverte) => {
      visite = { piece: pieceOuverte, client: null, prochainDans: 1 };
      // Chez un suiveur d'une partie commune, l'horloge ne tourne pas : la visite avance en temps réel, ici seulement.
      const minuterie = setInterval(() => { if (!jeMene()) avancerLaTaverne(SECONDE_DE_VISITE); }, SECONDE_DE_VISITE * MS);
      return () => {
        clearInterval(minuterie);
        visite = null;
      };
    },
  });
}
