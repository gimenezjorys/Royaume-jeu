// Messages entre joueurs du village et classement (phase 5, document §3.6).
// B17 non tranchée, faite selon la recommandation A : seulement des messages prédéfinis (data/socle/interface, clé
// discussion), jamais de texte libre ; avec blocage et signalement, comme le demande la mission. Le serveur refuse
// tout autre message et ne livre pas ceux d'un joueur bloqué ; un signalement bloque aussi le joueur.
// Classement : la puissance du royaume (puissance_changee de la guerre) est envoyée au serveur ; l'écran montre les premiers.
// Les deux écrans s'ouvrent depuis l'écran du village. Rien n'est sauvegardé : les messages reçus restent en mémoire.

import { auVillage, ecouter, envoyerAuVillage, etatDuVillage, formatDeLaLangue, lireDonnees, pseudoConnecte, texte } from '../noyau/noyau.js';
import { creer } from './elements.js';
import { PANNEAU_DES_MESSAGES, PANNEAU_DU_CLASSEMENT } from './noms.js';
import { declarerPanneau, panneauOuvert } from './panneaux.js';
import { surTap } from './tap.js';
import { afficherMessage } from './messages.js';

const ZONE = 'socle/interface';
let recus = []; // [{ de, id, moment }], le plus récent en premier
let bloques = [];
let puissance = null;
let dernierEnvoi = 0;
let envoiPrevu = null;
let classementRecu = null;

function reglages() {
  return lireDonnees(ZONE).discussion;
}

function bouton(classe, contenu, signal, auTap) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: contenu });
  surTap(element, auTap, signal);
  return element;
}

function texteDuMessage(id) {
  return texte(ZONE, `discussion.message.${id}`);
}

function heure(moment) {
  return new Date(moment).toLocaleTimeString(formatDeLaLangue(), { hour: '2-digit', minute: '2-digit' });
}

// Les autres joueurs : présents au village, plus ceux bloqués (pour pouvoir les débloquer).
function autresJoueurs() {
  const moi = pseudoConnecte();
  const presents = etatDuVillage()?.joueurs ?? [];
  return [...new Set([...presents, ...bloques])].filter((pseudo) => pseudo !== moi);
}

// Signaler demande deux taps : le premier change le bouton en « Confirmer ».
function boutonSignaler(pseudo, signal) {
  const element = bouton('discussion-signaler', texte(ZONE, 'discussion.signaler'), signal, () => {
    if (element.dataset.confirmer) envoyerAuVillage({ type: 'signaler', joueur: pseudo });
    else { element.dataset.confirmer = '1'; element.textContent = texte(ZONE, 'discussion.confirmer'); }
  });
  return element;
}

function ligneDuJoueur(pseudo, signal) {
  const bloque = bloques.includes(pseudo);
  return creer(`li.discussion-joueur${bloque ? '.bloque' : ''}`, { 'data-joueur': pseudo }, [
    creer('span.discussion-pseudo', { texte: bloque ? texte(ZONE, 'discussion.pseudo_bloque', { pseudo }) : pseudo }),
    bouton('discussion-bloquer', texte(ZONE, bloque ? 'discussion.debloquer' : 'discussion.bloquer'), signal, () => envoyerAuVillage({ type: 'bloquer', joueur: pseudo, oui: !bloque })),
    bloque ? null : boutonSignaler(pseudo, signal),
  ].filter(Boolean));
}

function ligneDuMessage(message) {
  const moi = message.de === pseudoConnecte();
  return creer(`li.discussion-message${moi ? '.moi' : ''}`, {}, [
    creer('span.discussion-de', { texte: texte(ZONE, 'discussion.de', { de: message.de, heure: heure(message.moment) }) }),
    creer('span.discussion-texte', { texte: texteDuMessage(message.id) }),
  ]);
}

function remplirLesMessages(corps, signal) {
  if (!auVillage()) {
    corps.replaceChildren(creer('p.discussion-vide', { texte: texte(ZONE, 'discussion.hors_village') }));
    return;
  }
  const visibles = recus.filter((m) => !bloques.includes(m.de));
  const joueurs = autresJoueurs();
  corps.replaceChildren(...[
    creer('p.discussion-explication', { texte: texte(ZONE, 'discussion.explication') }),
    creer('p.discussion-sous-titre', { texte: texte(ZONE, 'discussion.joueurs') }),
    joueurs.length ? creer('ul.discussion-liste', {}, joueurs.map((p) => ligneDuJoueur(p, signal))) : creer('p.discussion-vide', { texte: texte(ZONE, 'discussion.seul') }),
    creer('p.discussion-sous-titre', { texte: texte(ZONE, 'discussion.recus') }),
    visibles.length ? creer('ul.discussion-liste', {}, visibles.map(ligneDuMessage)) : creer('p.discussion-vide', { texte: texte(ZONE, 'discussion.aucun') }),
  ]);
}

function monterLesMessages(parametres, signal) {
  const corps = creer('div.discussion-corps');
  const choix = creer('div.discussion-choix', {}, reglages().messages.map((id) =>
    bouton('discussion-envoyer', texteDuMessage(id), signal, () => envoyerAuVillage({ type: 'message', id }))));
  const redessiner = () => remplirLesMessages(corps, signal);
  redessiner();
  const arrets = ['message_recu', 'bloques_change', 'village_change'].map((nom) => ecouter(nom, redessiner));
  signal.addEventListener('abort', () => arrets.forEach((arreter) => arreter()));
  return creer('section.discussion', {}, [
    creer('h2.discussion-titre', { texte: texte(ZONE, 'discussion.titre') }),
    corps,
    auVillage() ? choix : null,
  ].filter(Boolean));
}

function ligneDuClassement(ligne) {
  const moi = ligne.pseudo === pseudoConnecte();
  return creer(`li.classement-ligne${moi ? '.moi' : ''}`, {}, [
    creer('span.classement-rang', { texte: texte(ZONE, 'classement.rang', { n: ligne.rang }) }),
    creer('span.classement-pseudo', { texte: ligne.pseudo }),
    creer('span.classement-score', { texte: texte(ZONE, 'classement.score', { n: ligne.score }) }),
  ]);
}

function remplirLeClassement(corps) {
  if (!auVillage()) return corps.replaceChildren(creer('p.discussion-vide', { texte: texte(ZONE, 'classement.hors_village') }));
  if (!classementRecu) return corps.replaceChildren(creer('p.discussion-vide', { texte: texte(ZONE, 'classement.attente') }));
  const { liste, moi } = classementRecu;
  const dansLaListe = liste.some((ligne) => ligne.pseudo === pseudoConnecte());
  corps.replaceChildren(...[
    creer('p.discussion-explication', { texte: texte(ZONE, 'classement.explication') }),
    liste.length ? creer('ol.classement-liste', {}, liste.map(ligneDuClassement)) : creer('p.discussion-vide', { texte: texte(ZONE, 'classement.vide') }),
    moi && !dansLaListe ? creer('p.classement-moi', { texte: texte(ZONE, 'classement.ma_place', { rang: moi.rang, n: moi.score }) }) : null,
  ].filter(Boolean));
}

function monterLeClassement(parametres, signal) {
  const corps = creer('div.discussion-corps');
  classementRecu = null;
  envoyerLeScore(true);
  envoyerAuVillage({ type: 'classement' });
  remplirLeClassement(corps);
  const arreter = ecouter('classement_recu', () => remplirLeClassement(corps));
  signal.addEventListener('abort', arreter);
  return creer('section.discussion', {}, [
    creer('h2.discussion-titre', { texte: texte(ZONE, 'classement.titre') }),
    corps,
  ]);
}

// La puissance du royaume part au classement à l'arrivée au village, puis au plus une fois par scoreSecondes.
// Une hausse arrivée trop tôt n'est pas perdue : elle part à la fin de la période.
function envoyerLeScore(force = false) {
  if (puissance === null || !auVillage()) return;
  const attente = reglages().scoreSecondes * 1000 - (Date.now() - dernierEnvoi);
  if (!force && attente > 0) {
    if (!envoiPrevu) envoiPrevu = setTimeout(() => { envoiPrevu = null; envoyerLeScore(true); }, attente);
    return;
  }
  dernierEnvoi = Date.now();
  envoyerAuVillage({ type: 'score', score: puissance });
}

// Un message reçu est gardé (gardes au plus) et annoncé par un message court si l'écran des messages est fermé.
function recevoir(message) {
  recus = [message, ...recus].slice(0, reglages().gardes);
  if (message.de !== pseudoConnecte() && panneauOuvert() !== PANNEAU_DES_MESSAGES) {
    afficherMessage(ZONE, 'discussion.recu', { de: message.de, texte: texteDuMessage(message.id) });
  }
}

function brancherLaDiscussion() {
  ecouter('message_recu', recevoir);
  ecouter('bloques_change', (d) => { bloques = d.bloques ?? []; });
  ecouter('classement_recu', (d) => { classementRecu = d; });
  ecouter('puissance_changee', (d) => { puissance = d.puissance; envoyerLeScore(); });
  ecouter('village_change', ({ village }) => { if (village) envoyerLeScore(true); else recus = []; });
}

declarerPanneau(PANNEAU_DES_MESSAGES, monterLesMessages);
declarerPanneau(PANNEAU_DU_CLASSEMENT, monterLeClassement);
brancherLaDiscussion();
