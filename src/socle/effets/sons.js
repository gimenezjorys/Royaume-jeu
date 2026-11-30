// Moteur audio, repris de Fort Boutique : tout est synthétisé avec Web Audio, sans fichier son.
// Les sons sont des fiches dans data/socle/effets/equilibrage.json (clé "sons").
// Contrat (docs/contrats.md) : jouerSon(idSon). Une couche peut commencer un peu après le début du son (clé debut).

import { lireDonnees } from '../noyau/noyau.js';

let contexte = null;
let bus = null;
let derniereLecture = new Map();
let finsEnCours = [];
const tampons = new Map(); // chemin du fichier → enregistrement décodé, prêt à jouer

// Débloque l'audio au premier geste du joueur (obligatoire sur téléphone), et le coupe quand l'onglet est caché.
export function brancherDeblocage(fenetre = window) {
  const debloquer = () => demarrerContexte(fenetre);
  for (const nom of ['pointerup', 'touchend', 'click', 'keydown']) {
    fenetre.addEventListener(nom, debloquer, { capture: true, passive: true });
  }
  fenetre.document.addEventListener('visibilitychange', () => {
    if (!contexte) return;
    if (fenetre.document.hidden) contexte.suspend();
    else contexte.resume();
  });
}

// Le contexte audio et ses bus de volume, pour la musique ; null tant que le joueur n'a rien touché.
export function audio() {
  return contexte && bus ? { contexte, bus } : null;
}

function demarrerContexte(fenetre) {
  const Classe = fenetre.AudioContext || fenetre.webkitAudioContext;
  if (!Classe) return false;
  if (!contexte) {
    contexte = new Classe();
    creerBus();
    chargerLesFichiers();
  }
  if (contexte.state === 'suspended' && contexte.resume) contexte.resume();
  return true;
}

// Les réglages du joueur (Paramètres, phase 8, mission Paulin 1) : musique et bruitages de 0 à 1, vibrations oui ou
// non. Ils multiplient les volumes des données ; les bruitages règlent les bus effets et interface.
const preferences = { musique: 1, bruitages: 1, vibrations: true };
const PART_DES_BUS = { effets: 'bruitages', interface: 'bruitages', musique: 'musique' };

function volumeVoulu(nom) {
  return lireDonnees('socle/effets').volumes[nom] * preferences[PART_DES_BUS[nom]];
}

// Quatre bus de volume : principal, effets, interface, musique.
function creerBus() {
  const volumes = lireDonnees('socle/effets').volumes;
  const principal = contexte.createGain();
  principal.gain.value = volumes.principal;
  principal.connect(contexte.destination);
  bus = { principal };
  for (const nom of ['effets', 'interface', 'musique']) {
    const gain = contexte.createGain();
    gain.gain.value = volumeVoulu(nom);
    gain.connect(principal);
    bus[nom] = gain;
  }
}

export function reglerVolume(nom, valeur) {
  if (bus && bus[nom]) bus[nom].gain.setTargetAtTime(valeur, contexte.currentTime, 0.03);
}

// Applique les réglages du joueur ({ musique, bruitages, vibrations }, chacun facultatif), tout de suite et pour la suite.
export function reglerLesPreferences(nouvelles) {
  Object.assign(preferences, nouvelles);
  for (const nom of Object.keys(PART_DES_BUS)) reglerVolume(nom, volumeVoulu(nom));
}

// Les enregistrements du catalogue (clé fichiers d'un son) : chargés une fois, après le premier geste du joueur.
// Un fichier qui manque ou que le navigateur ne sait pas lire est ignoré : la synthèse du son reste son secours.
async function chargerUnFichier(chemin) {
  try {
    const reponse = await fetch(chemin);
    if (!reponse.ok) return;
    tampons.set(chemin, await contexte.decodeAudioData(await reponse.arrayBuffer()));
  } catch (erreur) {
    // le son garde ses couches synthétisées
  }
}

function chargerLesFichiers() {
  for (const fiche of Object.values(lireDonnees('socle/effets').sons)) {
    for (const chemin of fiche.fichiers || []) chargerUnFichier(chemin);
  }
}

// Un enregistrement prêt pour ce son, pris au hasard ; null s'il n'y en a pas (encore).
function enregistrementDe(fiche) {
  const prets = (fiche.fichiers || []).map((chemin) => tampons.get(chemin)).filter(Boolean);
  return prets.length ? prets[Math.floor(Math.random() * prets.length)] : null;
}

function jouerEnregistrement(tampon, sortie, debut, variation) {
  const source = contexte.createBufferSource();
  source.buffer = tampon;
  source.playbackRate.value = variation;
  source.connect(sortie);
  source.start(debut);
}

// Joue un son du catalogue. Renvoie faux si l'audio n'est pas prêt ou si le son est trop fréquent.
export function jouerSon(idSon, options = {}) {
  const reglages = lireDonnees('socle/effets');
  const fiche = reglages.sons[idSon];
  if (!contexte || !bus || !fiche) return false;

  const maintenant = performance.now();
  const ecartMinimal = 1000 / fiche.maxParSeconde;
  if (maintenant - (derniereLecture.get(idSon) || -1e9) < ecartMinimal) return false;

  finsEnCours = finsEnCours.filter((fin) => fin > contexte.currentTime);
  if (finsEnCours.length >= reglages.voixMax) return false;

  derniereLecture.set(idSon, maintenant);
  const debut = contexte.currentTime + (options.delai || 0);
  const variation = 1 + (Math.random() * 2 - 1) * reglages.variationHauteur;
  const sortie = contexte.createGain();
  sortie.gain.value = options.gain ?? 1;
  sortie.connect(bus[fiche.bus] || bus.effets);

  const tampon = enregistrementDe(fiche);
  if (tampon) jouerEnregistrement(tampon, sortie, debut, variation);
  else for (const couche of fiche.couches) jouerCouche(couche, sortie, debut, variation);
  finsEnCours.push(debut + fiche.duree + 0.1);
  return true;
}

function jouerCouche(couche, sortie, debutDuSon, variation) {
  const debut = debutDuSon + (couche.debut || 0);
  if (couche.type === 'bruit') jouerBruit(couche, sortie, debut);
  else jouerOscillateur(couche, sortie, debut, variation);
}

// Une note : oscillateur avec enveloppe simple et glissando facultatif.
function jouerOscillateur(couche, sortie, debut, variation) {
  const oscillateur = contexte.createOscillator();
  const enveloppe = contexte.createGain();
  oscillateur.type = couche.forme || 'sine';
  oscillateur.frequency.setValueAtTime(couche.frequence * variation, debut);
  if (couche.frequenceFin) {
    oscillateur.frequency.exponentialRampToValueAtTime(Math.max(20, couche.frequenceFin * variation), debut + couche.duree);
  }
  appliquerEnveloppe(enveloppe.gain, debut, couche.gain, couche.attaque || 0.005, couche.duree);
  oscillateur.connect(enveloppe);
  enveloppe.connect(sortie);
  oscillateur.start(debut);
  oscillateur.stop(debut + couche.duree + 0.05);
}

// Un souffle : bruit blanc filtré.
function jouerBruit(couche, sortie, debut) {
  const source = contexte.createBufferSource();
  source.buffer = tamponDeBruit();
  const filtre = contexte.createBiquadFilter();
  filtre.type = couche.filtre || 'bandpass';
  filtre.frequency.setValueAtTime(couche.frequence, debut);
  filtre.Q.setValueAtTime(couche.q || 1, debut);
  const enveloppe = contexte.createGain();
  appliquerEnveloppe(enveloppe.gain, debut, couche.gain, couche.attaque || 0.002, couche.duree);
  source.connect(filtre);
  filtre.connect(enveloppe);
  enveloppe.connect(sortie);
  source.start(debut);
  source.stop(debut + couche.duree + 0.05);
}

function appliquerEnveloppe(parametre, debut, gain, attaque, duree) {
  parametre.setValueAtTime(0.0001, debut);
  parametre.linearRampToValueAtTime(gain, debut + attaque);
  parametre.exponentialRampToValueAtTime(0.0001, debut + attaque + duree);
}

let tampon = null;
function tamponDeBruit() {
  if (tampon) return tampon;
  const taille = contexte.sampleRate;
  tampon = contexte.createBuffer(1, taille, contexte.sampleRate);
  const donnees = tampon.getChannelData(0);
  for (let i = 0; i < taille; i++) donnees[i] = Math.random() * 2 - 1;
  return tampon;
}

// Vrai une fois que le joueur a touché la page : avant, le navigateur refuse la vibration (et l'écrit dans la console).
// Un navigateur qui ne dit rien de ses gestes (userActivation absent) est laissé faire.
function gesteDejaFait(navigateur) {
  return navigateur.userActivation ? navigateur.userActivation.hasBeenActive : true;
}

// Petite vibration pour les moments forts, si le réglage le permet, et seulement après un premier geste (phase 8,
// mission Jorys 1 : plus de « Blocked call to navigator.vibrate » au rechargement).
export function vibrer(duree, navigateur = navigator) {
  const reglages = lireDonnees('socle/effets');
  if (!reglages.vibrationActive || !preferences.vibrations || typeof navigateur.vibrate !== 'function' || !gesteDejaFait(navigateur)) return;
  try { navigateur.vibrate(duree); } catch { /* le navigateur refuse : on ignore */ }
}
