// Les Paramètres (phase 8, mission Paulin 1, faite à la demande de Jorys) : une fenêtre, ouverte depuis la page d'accueil
// et depuis la partie (bouton de la barre du haut).
// - Son : musique et bruitages (curseurs), vibrations (oui ou non). Ce sont des réglages de l'appareil, pas de la partie :
//   gardés sur ce téléphone (localStorage, clé jeu-du-royaume.preferences), ils valent dès la page d'accueil, pour toutes
//   les parties et tous les comptes. Ils passent par reglerLesPreferences (socle/effets).
// - Installer le jeu : le bouton quand le navigateur le permet, sinon la consigne (iPhone : Partager) ; rien de plus si
//   le jeu est déjà installé.
// - En partie seulement : rejouer le tutoriel, et revenir à la page d'accueil (la partie est d'abord sauvegardée et
//   envoyée au serveur, puis la page recharge).
// - Signaler un problème (phase 8, mission Paulin 5 : gel.js) : le rapport de la boîte noire, à copier.
// - La version du jeu.
// Phase 9 (mission Paulin 9-1) : en tête, en partie commune, son code et ses joueurs ; dans la partie d'entraînement, le
// bouton pour entrer dans la partie commune (multijoueur.js). Le retour à l'accueil d'une partie
// commune envoie la partie (chez le meneur) puis ferme le lien.

import {
  choisirLaLangue, envoyerLaPartie, LANGUES, langueDuJeu, lireDonnees, modeDeLaPartie, quitterLaCommune, sauvegarder, texte,
} from '../noyau/noyau.js';
import { reglerLesPreferences } from '../effets/effets.js';
import { reglerLEntonnoir } from '../noyau/entonnoir.js';
import { rejouerLeTutoriel } from '../progression/progression.js';
import { creer } from './elements.js';
import { ligneSignalerUnProbleme } from './gel.js';
import { reglageDesNotifications } from './notifications.js';
import { estInstalle, estIphone, peutProposer, proposerInstallation, quandInstallationChange } from './installation.js';
import { sectionDeLaCommune } from './multijoueur.js';
import { PANNEAU_DES_PARAMETRES } from './noms.js';
import { declarerPanneau, fermerPanneau } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const CLE = 'jeu-du-royaume.preferences';
const PAR_DEFAUT = { musique: 1, bruitages: 1, vibrations: true, noms: 'toujours', effetsReduits: false, economie: false, gaucher: false, grandTexte: false, mesure: true };

function reglages() {
  return lireDonnees(ZONE).accueilDuJeu;
}

export function lirePreferences() {
  try {
    return { ...PAR_DEFAUT, ...JSON.parse(window.localStorage.getItem(CLE) ?? '{}') };
  } catch {
    return { ...PAR_DEFAUT };
  }
}

function changerPreference(nom, valeur) {
  const preferences = { ...lirePreferences(), [nom]: valeur };
  try {
    window.localStorage.setItem(CLE, JSON.stringify(preferences));
  } catch {
    // Pas de stockage : le réglage vaut jusqu'à la fermeture du jeu.
  }
  reglerLesPreferences({ [nom]: valeur });
  appliquerLeConfort();
  if (nom === 'mesure') reglerLEntonnoir(valeur);
}

// Confort (V2, G3+) : « Mode gaucher » (le joystick et les boutons d'action passent de l'autre côté : la classe
// gaucher sur #interface, lue par les feuilles de style et par joystick.js) et « Grand texte » (l'unité de texte
// --ut grandit de confort.grandTexte, data/socle/interface). Gardés sur ce téléphone, comme les réglages du son.
// « Effets réduits » pose aussi la classe effets-reduits : les boutons ne rebondissent plus (interface.css, V3-PA2).
function appliquerLeConfort() {
  const interface_ = document.getElementById('interface');
  if (!interface_) return;
  const { gaucher, grandTexte, effetsReduits } = lirePreferences();
  interface_.classList.toggle('gaucher', Boolean(gaucher));
  interface_.classList.toggle('effets-reduits', Boolean(effetsReduits));
  interface_.classList.toggle('grand-texte', Boolean(grandTexte));
  interface_.style.setProperty('--grand-texte', grandTexte ? String(lireDonnees(ZONE).confort.grandTexte) : '1');
}

// Au démarrage, avant la page d'accueil : les réglages gardés sur ce téléphone.
export function appliquerLesPreferences() {
  reglerLesPreferences(lirePreferences());
  appliquerLeConfort();
  reglerLEntonnoir(lirePreferences().mesure);
}

function bouton(classe, contenu, auTap, signal) {
  const element = creer(`button.bouton.fenetre-bouton.${classe}`, { type: 'button', texte: contenu });
  surTap(element, auTap, signal);
  return element;
}

function curseur(nom, signal) {
  const crans = reglages().crans;
  const champ = creer('input.parametres-curseur', {
    type: 'range', min: '0', max: String(crans), step: '1', value: String(Math.round(lirePreferences()[nom] * crans)),
    'aria-label': texte(ZONE, `parametres.${nom}`),
  });
  champ.addEventListener('input', () => changerPreference(nom, Number(champ.value) / crans), { signal });
  return creer('label.parametres-ligne', {}, [creer('span', { texte: texte(ZONE, `parametres.${nom}`) }), champ]);
}

function interrupteurDesVibrations(signal) {
  const element = creer('button.parametres-interrupteur', { type: 'button' });
  const montrer = () => {
    const actif = lirePreferences().vibrations;
    element.textContent = texte(ZONE, actif ? 'parametres.activees' : 'parametres.coupees');
    element.classList.toggle('actif', actif);
    element.setAttribute('aria-pressed', String(actif));
  };
  surTap(element, () => { changerPreference('vibrations', !lirePreferences().vibrations); montrer(); }, signal);
  montrer();
  return creer('div.parametres-ligne', {}, [creer('span', { texte: texte(ZONE, 'parametres.vibrations') }), element]);
}

// Un réglage oui ou non (30 nov. 2026) : effetsReduits (ni secousse, ni pluie, ni oiseaux) et economie (30 images par
// seconde au prochain lancement : le téléphone chauffe moins et la batterie dure plus). Une note dit ce qu'il fait.
function interrupteur(nom, signal) {
  const element = creer('button.parametres-interrupteur', { type: 'button' });
  const montrer = () => {
    const actif = Boolean(lirePreferences()[nom]);
    element.textContent = texte(ZONE, actif ? 'parametres.oui' : 'parametres.non');
    element.classList.toggle('actif', actif);
    element.setAttribute('aria-pressed', String(actif));
  };
  surTap(element, () => { changerPreference(nom, !lirePreferences()[nom]); montrer(); }, signal);
  montrer();
  return creer('div.parametres-ligne', { title: texte(ZONE, `parametres.${nom}.note`) }, [
    creer('span', {}, [texte(ZONE, `parametres.${nom}`), creer('small.parametres-note', { texte: texte(ZONE, `parametres.${nom}.note`) })]),
    element,
  ]);
}

// Les noms des bâtiments dans la ville (mission Paulin 1 du rendu) : « toujours » ou « seulement au toucher ».
function reglageDesNoms(signal) {
  const element = creer('button.parametres-interrupteur', { type: 'button' });
  const montrer = () => {
    const toujours = lirePreferences().noms !== 'toucher';
    element.textContent = texte(ZONE, toujours ? 'parametres.nomsToujours' : 'parametres.nomsToucher');
    element.classList.toggle('actif', toujours);
    element.setAttribute('aria-pressed', String(toujours));
  };
  surTap(element, () => { changerPreference('noms', lirePreferences().noms === 'toucher' ? 'toujours' : 'toucher'); montrer(); }, signal);
  montrer();
  return creer('div.parametres-ligne', {}, [creer('span', { texte: texte(ZONE, 'parametres.noms') }), element]);
}

// La langue du jeu (2 déc. 2026) : un bouton par langue, chacune écrite dans sa langue (langue.<code>). Gardée sur ce
// téléphone par le noyau ; le jeu recharge pour tout réécrire (en partie, la partie est d'abord sauvegardée et envoyée).
function reglageDeLaLangue(enPartie, signal) {
  const boutons = Object.keys(LANGUES).map((code) => {
    const element = creer('button.parametres-interrupteur', { type: 'button', texte: texte(ZONE, `langue.${code}`) });
    const actuelle = code === langueDuJeu();
    element.classList.toggle('actif', actuelle);
    element.setAttribute('aria-pressed', String(actuelle));
    surTap(element, () => {
      if (actuelle) return;
      choisirLaLangue(code);
      if (enPartie) revenirALAccueil();
      else window.location.reload();
    }, signal);
    return element;
  });
  return creer('div.parametres-ligne', {}, [creer('span', { texte: texte(ZONE, 'parametres.langue') }), creer('div.parametres-langues', {}, boutons)]);
}

// Le bouton si le navigateur le permet, sinon la consigne ; « déjà installé » si c'est fait.
function remplirLInstallation(bloc, signal) {
  if (estInstalle()) return bloc.replaceChildren(creer('p.parametres-note', { texte: texte(ZONE, 'parametres.installe') }));
  if (peutProposer()) return bloc.replaceChildren(bouton('parametres-installer', texte(ZONE, 'installation.bouton'), proposerInstallation, signal));
  return bloc.replaceChildren(creer('p.parametres-note', { texte: texte(ZONE, estIphone() ? 'installation.iphone' : 'installation.autre') }));
}

// La partie est sauvegardée et envoyée au serveur, puis la page recharge sur l'accueil. Aussi pour le profil (Paulin 3).
export async function revenirALAccueil() {
  sauvegarder();
  const attente = reglages().attenteEnvoiMs;
  const envoi = modeDeLaPartie() === 'commune' ? quitterLaCommune() : envoyerLaPartie({ insister: true });
  await Promise.race([envoi.catch(() => false), new Promise((fini) => setTimeout(fini, attente))]);
  window.location.reload();
}

// Rejouer le tutoriel ferme la fenêtre qui montre les réglages (les Paramètres, ou le profil : fermer, son nom).
function boutonsDeLaPartie(signal, { fermer, avecRetour }) {
  return [
    creer('h3', { texte: texte(ZONE, 'parametres.partie') }),
    creer('div.parametres-boutons', {}, [
      bouton('secondaire.parametres-rejouer', texte(ZONE, 'parametres.rejouer'), () => { fermerPanneau(fermer); rejouerLeTutoriel(); }, signal),
      avecRetour ? bouton('secondaire.parametres-retour', texte(ZONE, 'parametres.retour'), revenirALAccueil, signal) : null,
    ]),
  ];
}

// Le contenu des Paramètres, sans leur titre : aussi l'onglet Paramètres du profil (phase 8, mission Paulin 3), qui
// passe fermer (son panneau) et avecRetour faux (le retour à l'accueil a son propre onglet).
export function contenuDesParametres({ enPartie = false, fermer = PANNEAU_DES_PARAMETRES, avecRetour = true }, signal) {
  const installation = creer('div.parametres-installation');
  remplirLInstallation(installation, signal);
  quandInstallationChange(() => { if (installation.isConnected) remplirLInstallation(installation, signal); });
  return [
    ...(enPartie ? sectionDeLaCommune(signal) : []),
    reglageDeLaLangue(enPartie, signal),
    creer('h3', { texte: texte(ZONE, 'parametres.son') }),
    curseur('musique', signal),
    curseur('bruitages', signal),
    interrupteurDesVibrations(signal),
    reglageDesNoms(signal),
    interrupteur('effetsReduits', signal),
    interrupteur('economie', signal),
    interrupteur('gaucher', signal),
    interrupteur('grandTexte', signal),
    interrupteur('mesure', signal),
    ...(enPartie ? reglageDesNotifications(signal) : []),
    creer('h3', { texte: texte(ZONE, 'parametres.installer') }),
    installation,
    ...(enPartie ? boutonsDeLaPartie(signal, { fermer, avecRetour }) : []),
    ...ligneSignalerUnProbleme(signal),
    creer('p.parametres-version', { texte: texte(ZONE, 'parametres.version', { version: reglages().version }) }),
  ];
}

// donnees.enPartie : vrai quand la fenêtre s'ouvre depuis la partie (rejouer le tutoriel, retour à l'accueil).
function monterLesParametres(donnees, signal) {
  return creer('section.parametres', {}, [creer('h2.fenetre-titre', { texte: texte(ZONE, 'parametres.titre') }), ...contenuDesParametres(donnees, signal)]);
}

declarerPanneau(PANNEAU_DES_PARAMETRES, monterLesParametres);
