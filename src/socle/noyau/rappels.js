// Les notifications sur le téléphone, jeu fermé (phase 7, mission Paulin 4) : le lien avec Web Push et le serveur.
// - Le joueur accepte une fois (l'interface pose la question après le tutoriel ; l'écran du manoir garde un réglage pour
//   les couper) : activerLesRappels() demande l'autorisation du navigateur, abonne le service worker avec la clé du
//   serveur et prévient le serveur du village.
// - En quittant le jeu (page cachée ou fermée), le téléphone envoie au serveur la liste des moments à venir, que
//   l'interface calcule (declarerLesMoments) : [{ type, dans (secondes), texte }]. Le serveur les envoie à l'heure, avec
//   les limites et les heures calmes de data/socle/noyau/equilibrage.json (clé notifications). Au retour du joueur
//   (page revenue, ou jeu rouvert), une liste vide annule ce qui attendait.
// - Le choix est gardé dans le navigateur : c'est un réglage de ce téléphone, pas une donnée de la partie.
// Sans service worker, sans serveur ou sans autorisation, rien ne casse et rien n'est envoyé : le résumé d'absence suffit.

import { texte } from './donnees.js';
import { serviceWorkerDuJeu, serviceWorkerVoulu } from './horsReseau.js';
import { adresseDuServeur, jetonDuCompte, serveurConnu } from './serveur.js';
import { ecrireStockage, lireStockage } from './stockage.js';

const ZONE = 'socle/noyau';
const CHOIX = 'notifications'; // 'oui' ou 'non' ; absent : jamais demandé sur ce téléphone
const ICONE = new URL('../../../assets/socle/interface/icone-192.png', import.meta.url).href;
const TYPE_DU_CORPS = 'text/plain;charset=UTF-8'; // texte simple : pas de demande préalable du navigateur (CORS)

let fabriqueDesMoments = () => [];
let abonnement = null; // l'abonnement Web Push de ce téléphone, une fois connu
let cle = null; // la clé publique du serveur
let parti = false;

// ----- Le choix du joueur -----

function apiPresentes() {
  return typeof Notification !== 'undefined' && 'PushManager' in window && 'serviceWorker' in navigator;
}

// Vrai si ce navigateur peut recevoir des notifications du serveur (sur iPhone : une fois le jeu installé).
export function rappelsPossibles() {
  return apiPresentes() && serviceWorkerVoulu() && serveurConnu();
}

// 'oui', 'non', ou null si la question n'a jamais été posée sur ce téléphone.
export function choixDesRappels() {
  return lireStockage(CHOIX);
}

// Le joueur n'a pas coupé les notifications, et le navigateur les autorise.
export function notificationsPermises() {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted' && choixDesRappels() !== 'non';
}

// Les notifications jeu fermé sont en marche sur ce téléphone.
export function rappelsActifs() {
  return notificationsPermises() && choixDesRappels() === 'oui';
}

// ----- Le serveur -----

async function demander(chemin, corps) {
  try {
    const reponse = await fetch(adresseDuServeur(chemin), corps === undefined ? {} : { method: 'POST', headers: { 'Content-Type': TYPE_DU_CORPS }, body: JSON.stringify(corps), keepalive: true });
    return reponse.ok ? await reponse.json() : null;
  } catch {
    return null;
  }
}

async function clePublique() {
  cle ??= (await demander('/push/cle'))?.cle ?? null;
  return cle;
}

// Vrai si le serveur répond et donne sa clé : la question peut être posée.
export async function rappelsDisponibles() {
  return rappelsPossibles() && Boolean(await serviceWorkerDuJeu()) && Boolean(await clePublique());
}

function enOctets(base64url) {
  const texteBrut = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(texteBrut, (lettre) => lettre.charCodeAt(0));
}

function memeCle(abonnementActuel, octets) {
  const actuelle = abonnementActuel.options?.applicationServerKey;
  if (!actuelle) return true;
  const vue = new Uint8Array(actuelle);
  return vue.length === octets.length && vue.every((octet, i) => octet === octets[i]);
}

function message(moments) {
  return {
    abonnement: abonnement.toJSON(),
    fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone,
    titre: texte(ZONE, 'notifications.titre'),
    moments,
    // V2, mission M : le compte connecté, pour être prévenu d'une attaque d'un autre joueur (dans le corps : sendBeacon
    // ne porte pas d'en-tête).
    ...(jetonDuCompte() ? { jeton: jetonDuCompte() } : {}),
  };
}

// En partant, la page peut être fermée aussitôt : sendBeacon part quand même. Sinon (ou s'il refuse), fetch keepalive.
function envoyer(moments, enPartant = false) {
  if (!abonnement) return Promise.resolve(false);
  const corps = message(moments);
  if (enPartant && navigator.sendBeacon?.(adresseDuServeur('/push/moments'), new Blob([JSON.stringify(corps)], { type: TYPE_DU_CORPS }))) return Promise.resolve(true);
  return demander('/push/moments', corps).then((reponse) => Boolean(reponse?.ok));
}

// Abonne ce téléphone (ou reprend son abonnement) et le déclare au serveur ; ce qui attendait est annulé.
async function abonner() {
  const enregistrement = await serviceWorkerDuJeu();
  if (!enregistrement || !(await clePublique())) return false;
  await navigator.serviceWorker.ready;
  const octets = enOctets(cle);
  let actuel = await enregistrement.pushManager.getSubscription();
  if (actuel && !memeCle(actuel, octets)) {
    await actuel.unsubscribe();
    actuel = null;
  }
  abonnement = actuel || (await enregistrement.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets }));
  return envoyer([]);
}

// ----- Ce que fait le joueur -----

// À appeler depuis un tap (le navigateur ne demande l'autorisation qu'après un geste du joueur).
// Renvoie { ok } ou { ok: false, raison } : 'impossible', 'refuse' (autorisation refusée), 'serveur' (pas joignable).
export async function activerLesRappels() {
  if (!rappelsPossibles()) return { ok: false, raison: 'impossible' };
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    ecrireStockage(CHOIX, 'non');
    return { ok: false, raison: 'refuse' };
  }
  ecrireStockage(CHOIX, 'oui');
  const abonne = await abonner().catch(() => false);
  return abonne ? { ok: true } : { ok: false, raison: 'serveur' };
}

// Le joueur ne veut pas de notifications (à la question, ou avec le réglage) : le serveur oublie ce téléphone.
export async function couperLesRappels() {
  ecrireStockage(CHOIX, 'non');
  const ancien = abonnement;
  abonnement = null;
  if (!ancien) return;
  await demander('/push/oubli', { endpoint: ancien.endpoint });
  await ancien.unsubscribe().catch(() => {});
}

// L'interface donne la fonction qui calcule les moments à venir : [{ type, dans (secondes), texte }].
export function declarerLesMoments(fonction) {
  fabriqueDesMoments = fonction;
}

// ----- Notification tout de suite (jeu caché mais encore ouvert) -----

// Montre une notification (par le service worker s'il est là : certains téléphones refusent new Notification).
// Rien si le joueur les a coupées ou que le navigateur ne les autorise pas.
export async function montrerUneNotification(corps, etiquette) {
  if (!notificationsPermises()) return;
  const options = { body: corps, icon: ICONE, tag: etiquette };
  try {
    const enregistrement = await serviceWorkerDuJeu();
    if (enregistrement?.active) await enregistrement.showNotification(texte(ZONE, 'notifications.titre'), options);
    else new Notification(texte(ZONE, 'notifications.titre'), options);
  } catch {
    // Le navigateur refuse : on n'insiste pas.
  }
}

// ----- Départ et retour -----

function partir() {
  if (parti || !rappelsActifs() || !abonnement) return;
  parti = true;
  let moments = [];
  try {
    moments = fabriqueDesMoments();
  } catch (erreur) {
    console.error('moments des notifications en erreur', erreur);
  }
  envoyer(moments, true);
}

function revenir() {
  if (!parti) return;
  parti = false;
  if (rappelsActifs()) envoyer([]);
}

// À appeler une fois, au démarrage : un joueur qui revient annule ce qui attendait ; en partant, il envoie ses moments.
export function brancherLesRappels() {
  if (rappelsActifs() && rappelsPossibles()) abonner().catch(() => {});
  document.addEventListener('visibilitychange', () => (document.hidden ? partir() : revenir()));
  window.addEventListener('pagehide', partir);
  window.addEventListener('pageshow', revenir);
}
