// La partie commune vue par le joueur (phase 9, mission Paulin 9-1 ; le noyau : src/socle/noyau/commune.js).
// - Page d'accueil, Multijoueur (PANNEAU_DU_MULTIJOUEUR) : Créer une partie commune, Rejoindre une partie, Village des
//   joueurs (l'ancien village partagé). Il demande d'abord au serveur s'il connaît les parties communes : un serveur pas
//   encore à jour le dit, et seul le village reste possible ; sans compte, Créer et Rejoindre ouvrent la connexion
//   (la page recharge, puis ce panneau se rouvre).
// - Créer : une place pour la partie (comme Nouvelle partie), puis le code à partager (PANNEAU_DU_CODE : Copier,
//   Commencer). Rejoindre (PANNEAU_DE_REJOINDRE) : le code, puis une place, puis le tutoriel (PANNEAU_DU_TUTORIEL_COMMUN :
//   complet, dans une partie d'entraînement, ou version courte). Le choix revient à l'accueil (accueilDuJeu.js), que le
//   noyau ouvre (demarrage.js).
// - En partie : la liste des joueurs dans les Paramètres (sectionDeLaCommune), les annonces (arrivées, départs, meneur,
//   actions refusées, partie fermée), et dans l'entraînement la fin (PANNEAU_DE_FIN_D_ENTRAINEMENT).
// - Renvoyer un joueur (Paulin 9-2, question F2) : chez le créateur, un bouton Renvoyer sur la ligne de chaque autre
//   joueur, en deux touchers (le second dans les confirmerMs, data/socle/interface clé commune).
// Les pseudos et les noms venus des autres joueurs sont toujours posés en texte (creer … texte), jamais en HTML.
// Réglages : data/socle/noyau clé communes (code, joueurs, tutorielJusqua) ; textes : multi.*, commune.*.

import { communesPossibles, creerUneCommune, ecouter, finirLEntrainement, lireDonnees, modeDeLaPartie, partieCommune, personnageDe, peutRenvoyer, pseudoConnecte, rejoindreUneCommune, renvoyerUnJoueur, resumesDesEmplacements, texte } from '../noyau/noyau.js';
import { connecterDepuisLAccueil } from './compte.js';
import { creer } from './elements.js';
import { afficherMessage } from './messages.js';
import { PANNEAU_DE_FIN_D_ENTRAINEMENT, PANNEAU_DE_REJOINDRE, PANNEAU_DU_CODE, PANNEAU_DU_MULTIJOUEUR, PANNEAU_DU_TUTORIEL_COMMUN } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const CLE_ROUVRIR = 'jeu-du-royaume.multijoueur'; // sessionStorage : rouvrir Multijoueur après la connexion
// localStorage : « pseudo|code » des parties rejointes d'ici où ce compte n'est pas encore entré (le serveur le dit
// alors déjà membre, deja : sans cette liste, une page rechargée avant le choix de la place n'offrirait plus le tutoriel).
const CLE_REJOINTES = 'jeu-du-royaume.rejointes';
const REJOINTES_MAX = 12;
const MS = 1000;

function reglages() {
  return lireDonnees('socle/noyau').communes;
}

function bouton(classe, contenu, auTap, signal, attributs = {}) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: contenu, ...attributs });
  surTap(element, auTap, signal);
  return element;
}

// Ouvre une fenêtre qui répond une fois (auBout) et attend sa réponse ; fermée sans réponse (croix, voile, Retour) : null.
export function demander(panneau, donnees = {}) {
  return new Promise((resoudre) => {
    let repondu = false;
    const repondre = (reponse) => {
      if (repondu) return;
      repondu = true;
      arreter();
      resoudre(reponse);
    };
    const arreter = ecouter('fenetre_fermee', ({ nom }) => { if (nom === panneau) repondre(null); });
    if (!ouvrirPanneau(panneau, { ...donnees, auBout: repondre })) repondre(null);
  });
}

// La clé du texte d'un refus (du serveur, ou de l'ouverture d'une partie) : commune.refus.<raison>, sinon
// compte.expulse.<raison>, sinon une phrase générale.
function cleDuRefus(raison) {
  for (const cle of [`commune.refus.${raison}`, `compte.expulse.${raison}`]) if (texte(ZONE, cle) !== cle) return cle;
  return 'commune.refus.erreur';
}

// Le texte d'un refus ; variables : { n (joueurs au plus), createur } ; longueur : celle d'un code.
export function texteDuRefus(raison, variables = {}) {
  return texte(ZONE, cleDuRefus(raison), { n: reglages().joueursMax, longueur: reglages().codeLongueur, ...variables });
}

// Copie le code ; sans presse-papiers (page sans https, navigateur ancien), il est sélectionné pour être copié à la main.
async function copier(code, element) {
  try {
    await navigator.clipboard.writeText(code);
    afficherMessage(ZONE, 'commune.code.copie');
  } catch {
    const plage = document.createRange();
    plage.selectNodeContents(element);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(plage);
  }
}

// ----- Après la connexion, Multijoueur se rouvre -----

function garderLaReouverture(oui) {
  try {
    if (oui) window.sessionStorage.setItem(CLE_ROUVRIR, '1');
    else window.sessionStorage.removeItem(CLE_ROUVRIR);
  } catch {
    // Pas de stockage : l'accueil s'ouvrira simplement.
  }
}

// Vrai une fois si la page vient de recharger après une connexion demandée par Multijoueur.
export function multijoueurARouvrir() {
  try {
    const oui = window.sessionStorage.getItem(CLE_ROUVRIR) === '1';
    window.sessionStorage.removeItem(CLE_ROUVRIR);
    return oui;
  } catch {
    return false;
  }
}

async function seConnecterPourJouerAPlusieurs() {
  garderLaReouverture(true);
  const reponse = await connecterDepuisLAccueil();
  if (reponse !== 'connecte') garderLaReouverture(false);
}

// ----- Multijoueur (page d'accueil) -----

// La carte d'un choix : son bouton, et ce qu'il fait, dessous.
function carte(bouton, explication) {
  return creer('div.multi-carte', {}, [bouton, creer('p.multi-explication', { texte: explication })]);
}

// Le choix part à l'accueil, puis les fenêtres de la partie commune se ferment.
function finirLeChoix(auBout, choix) {
  auBout(choix);
  for (const nom of [PANNEAU_DU_TUTORIEL_COMMUN, PANNEAU_DE_REJOINDRE, PANNEAU_DU_CODE, PANNEAU_DU_MULTIJOUEUR]) fermerPanneau(nom);
}

// donnees : { auBout(choix), choisirLaPlace() } ; choisirLaPlace rend { emplacement } (une place libre, ou celle que le
// joueur remplace) ou null. Choix rendus : { action: 'commune_creer', emplacement, code }, { action: 'commune_rejoindre',
// emplacement, code, tutoriel }, { action: 'charger', emplacement } (la partie est déjà sur ce téléphone), { village: true }.
function monterLeMultijoueur({ auBout, choisirLaPlace }, signal) {
  const avis = creer('p.multi-avis', { role: 'status', texte: texte(ZONE, 'accueil.attente') });
  let possible = null;
  let occupe = false;
  const finir = (choix) => finirLeChoix(auBout, choix);
  // Le serveur connaît-il les parties communes ? (relu après une panne : le joueur réessaie en touchant.)
  const verifier = async () => {
    possible = await communesPossibles();
    if (signal.aborted) return;
    const avisDe = { oui: '', sans_compte: texte(ZONE, 'multi.sans_compte'), ancien: texteDuRefus('serveur_ancien') };
    avis.textContent = avisDe[possible] ?? texteDuRefus('hors_ligne');
    compte.hidden = possible !== 'sans_compte';
    creerUne.disabled = possible === 'ancien';
    rejoindre.disabled = possible === 'ancien';
  };
  const enTour = (action) => async () => {
    if (occupe || possible === null) return;
    occupe = true;
    try {
      if (possible === 'hors_ligne') {
        avis.textContent = texte(ZONE, 'accueil.attente');
        await verifier();
      }
      if (possible === 'sans_compte') await seConnecterPourJouerAPlusieurs();
      else if (possible === 'oui') await action();
    } finally {
      occupe = false;
    }
  };
  const rejoindreLaPartie = async () => {
    const choix = await demander(PANNEAU_DE_REJOINDRE, { choisirLaPlace });
    if (choix) finir(choix);
  };
  const creerLaPartie = async () => {
    const place = await choisirLaPlace();
    if (!place || signal.aborted) return;
    avis.textContent = texte(ZONE, 'accueil.attente');
    const cree = await creerUneCommune();
    if (signal.aborted) return;
    if (!cree.ok) {
      avis.textContent = texteDuRefus(cree.raison);
      return;
    }
    avis.textContent = '';
    const commencer = await demander(PANNEAU_DU_CODE, { code: cree.code, joueursMax: cree.joueursMax });
    if (commencer) finir({ action: 'commune_creer', emplacement: place.emplacement, code: cree.code });
  };
  const creerUne = bouton('multi-creer', texte(ZONE, 'multi.creer'), enTour(creerLaPartie), signal, { disabled: true });
  const rejoindre = bouton('multi-rejoindre', texte(ZONE, 'multi.rejoindre'), enTour(rejoindreLaPartie), signal, { disabled: true });
  const village = bouton('secondaire.multi-village', texte(ZONE, 'multi.village'), () => finir({ village: true }), signal);
  // Sans compte, l'avis le dit, et un bouton le crée là, tout de suite (V3-PA2, B18).
  const compte = bouton('multi-compte', texte(ZONE, 'accueil.creer'), enTour(async () => {}), signal);
  compte.hidden = true;
  verifier();
  return creer('section.multi', {}, [
    creer('h2', { texte: texte(ZONE, 'multi.titre') }),
    creer('div.multi-choix', {}, [
      carte(creerUne, texte(ZONE, 'multi.creer_explication')),
      carte(rejoindre, texte(ZONE, 'multi.rejoindre_explication')),
      carte(village, texte(ZONE, 'multi.village_explication')),
    ]),
    avis,
    compte,
  ]);
}

// Ouvre Multijoueur et attend le choix du joueur (voir monterLeMultijoueur), ou null s'il ferme la fenêtre.
export function ouvrirLeMultijoueur(choisirLaPlace) {
  return demander(PANNEAU_DU_MULTIJOUEUR, { choisirLaPlace });
}

// ----- Le code à partager -----

// donnees : { code, joueursMax, auBout(vrai) } : Commencer répond vrai.
function monterLeCode({ code, joueursMax, auBout }, signal) {
  const affiche = creer('p.commune-code', { texte: code });
  return creer('section.commune-partage', {}, [
    creer('h2', { texte: texte(ZONE, 'commune.code.titre') }),
    affiche,
    creer('p.commune-explication', { texte: texte(ZONE, 'commune.code.explication', { n: joueursMax ?? reglages().joueursMax }) }),
    creer('div.commune-boutons', {}, [
      bouton('secondaire.commune-copier', texte(ZONE, 'commune.code.copier'), () => copier(code, affiche), signal),
      bouton('commune-commencer', texte(ZONE, 'commune.code.commencer'), () => { auBout(true); fermerPanneau(PANNEAU_DU_CODE); }, signal),
    ]),
  ]);
}

// ----- Rejoindre -----

function lireLesRejointes() {
  try {
    const lues = JSON.parse(window.localStorage.getItem(CLE_REJOINTES) ?? '[]');
    return Array.isArray(lues) ? lues.filter((cle) => typeof cle === 'string') : [];
  } catch {
    return [];
  }
}

// Note (oui) ou oublie la partie de ce code parmi celles rejointes d'ici, pas encore entrées.
function noterLaRejointe(code, oui) {
  const cle = `${pseudoConnecte()}|${code}`;
  const autres = lireLesRejointes().filter((deja) => deja !== cle);
  try {
    window.localStorage.setItem(CLE_REJOINTES, JSON.stringify((oui ? [...autres, cle] : autres).slice(-REJOINTES_MAX)));
  } catch {
    // Pas de stockage : un ancien membre a la version courte.
  }
}

function rejointeIci(code) {
  return lireLesRejointes().includes(`${pseudoConnecte()}|${code}`);
}

// Le code tel qu'on le tape : en majuscules, sans ce qui n'est pas une lettre permise (espaces, tirets, I, L, O, 0, 1).
function codePropre(valeur) {
  const { lettres, codeLongueur } = reglages();
  return [...String(valeur).toUpperCase()].filter((lettre) => lettres.includes(lettre)).join('').slice(0, codeLongueur);
}

// Le serveur a accepté : la partie est déjà ici (on la reprend), sinon une place, puis le tutoriel (pas pour un ancien
// membre entré d'ailleurs, qui a déjà son personnage).
async function apresLAccord(reponse, { choisirLaPlace, auBout }) {
  const ici = resumesDesEmplacements().find((place) => place.commune === reponse.code);
  if (ici) return auBout({ action: 'charger', emplacement: ici.emplacement });
  if (!reponse.deja) noterLaRejointe(reponse.code, true);
  const place = await choisirLaPlace();
  if (!place) return;
  const tutoriel = rejointeIci(reponse.code) ? await demander(PANNEAU_DU_TUTORIEL_COMMUN) : 'court';
  if (!tutoriel) return;
  noterLaRejointe(reponse.code, false);
  auBout({ action: 'commune_rejoindre', emplacement: place.emplacement, code: reponse.code, tutoriel });
}

function monterRejoindre({ choisirLaPlace, auBout }, signal) {
  const longueur = reglages().codeLongueur;
  const champ = creer('input.village-champ.commune-champ', {
    type: 'text', maxlength: String(longueur), autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off',
    spellcheck: 'false', enterkeyhint: 'go', placeholder: texte(ZONE, 'commune.rejoindre.champ'), 'aria-label': texte(ZONE, 'commune.rejoindre.champ'),
  });
  const avis = creer('p.commune-avis', { role: 'status' });
  let occupe = false;
  const valider = bouton('commune-rejoindre', texte(ZONE, 'commune.rejoindre.bouton'), () => essayer(), signal, { disabled: true });
  const montrer = () => { valider.disabled = occupe || champ.value.length !== longueur; };
  async function essayer() {
    if (valider.disabled) return;
    occupe = true;
    montrer();
    avis.textContent = texte(ZONE, 'accueil.attente');
    try {
      const reponse = await rejoindreUneCommune(champ.value);
      if (signal.aborted) return;
      if (!reponse.ok) {
        avis.textContent = texteDuRefus(reponse.raison, { n: reponse.joueursMax });
        return;
      }
      avis.textContent = '';
      await apresLAccord(reponse, { choisirLaPlace, auBout });
    } finally {
      occupe = false;
      if (!signal.aborted) montrer();
    }
  }
  champ.addEventListener('input', () => {
    const propre = codePropre(champ.value);
    if (propre !== champ.value) champ.value = propre;
    avis.textContent = '';
    montrer();
  }, { signal });
  champ.addEventListener('keydown', (evenement) => { if (evenement.key === 'Enter') essayer(); }, { signal });
  return creer('section.commune-rejoindre-panneau', {}, [
    creer('h2', { texte: texte(ZONE, 'commune.rejoindre.titre') }),
    creer('p.commune-explication', { texte: texte(ZONE, 'commune.rejoindre.explication', { longueur }) }),
    creer('div.commune-ligne', {}, [champ, valider]),
    avis,
  ]);
}

// ----- Le tutoriel de celui qui rejoint (décision F3) -----
// Complet : la partie d'entraînement (noyau, entrainement.js), puis la partie commune avec son personnage. Court : la partie
// commune tout de suite ; la présentation du mentor y viendra avec Jorys 9-1 (partie_chargee, arrivee 'court').

function monterLeTutorielCommun({ auBout }, signal) {
  const choisir = (tutoriel) => { auBout(tutoriel); fermerPanneau(PANNEAU_DU_TUTORIEL_COMMUN); };
  return creer('section.multi', {}, [
    creer('h2', { texte: texte(ZONE, 'commune.tutoriel.titre') }),
    creer('div.multi-choix', {}, [
      carte(bouton('commune-tutoriel-complet', texte(ZONE, 'commune.tutoriel.complet'), () => choisir('complet'), signal), texte(ZONE, 'commune.tutoriel.complet_explication')),
      carte(bouton('secondaire.commune-tutoriel-court', texte(ZONE, 'commune.tutoriel.court'), () => choisir('court'), signal), texte(ZONE, 'commune.tutoriel.court_explication')),
    ]),
  ]);
}

// ----- En partie : la liste des joueurs (Paramètres, et l'onglet Paramètres du profil) -----

// Le renvoi qui attend son second toucher : { pseudo, jusqua } (gardé ici : la liste peut se redessiner entre les deux).
let renvoiDemande = null;

function renvoiAConfirmer(pseudo) {
  return renvoiDemande?.pseudo === pseudo && Date.now() < renvoiDemande.jusqua;
}

function montrerLeRenvoi(element, pseudo) {
  const sur = renvoiAConfirmer(pseudo);
  element.toggleAttribute('data-confirmer', sur);
  element.textContent = texte(ZONE, sur ? 'commune.renvoi.confirmer' : 'commune.renvoi.bouton');
}

// Premier toucher : le bouton demande « Sûr ? » ; second toucher (dans les confirmerMs) : le joueur est renvoyé.
async function renvoyer(pseudo, element) {
  if (!renvoiAConfirmer(pseudo)) {
    const delai = lireDonnees(ZONE).commune.confirmerMs;
    renvoiDemande = { pseudo, jusqua: Date.now() + delai };
    montrerLeRenvoi(element, pseudo);
    setTimeout(() => { for (const bouton of document.querySelectorAll('.commune-renvoyer[data-confirmer]')) montrerLeRenvoi(bouton, bouton.closest('[data-pseudo]')?.dataset.pseudo); }, delai);
    return;
  }
  renvoiDemande = null;
  montrerLeRenvoi(element, pseudo);
  element.disabled = true;
  const reponse = await renvoyerUnJoueur(pseudo);
  element.disabled = false;
  if (reponse.ok) afficherMessage(ZONE, 'commune.renvoi.fait', { pseudo });
  else if (reponse.raison === 'serveur_ancien') afficherMessage(ZONE, 'commune.renvoi.ancien');
  else afficherMessage(ZONE, cleDuRefus(reponse.raison));
}

function ligneDuJoueur({ pseudo, enLigne }, { meneur, moi }, signal) {
  const nom = personnageDe(pseudo)?.nom;
  const qui = [nom, pseudo === moi ? texte(ZONE, 'commune.joueurs.toi') : null].filter(Boolean).join(' ');
  let renvoi = null;
  if (peutRenvoyer() && pseudo !== moi) {
    renvoi = creer('button.bouton.secondaire.commune-renvoyer', { type: 'button' });
    montrerLeRenvoi(renvoi, pseudo);
    surTap(renvoi, () => renvoyer(pseudo, renvoi), signal);
  }
  return creer(`li.commune-joueur${enLigne ? '.en-ligne' : ''}`, { 'data-pseudo': pseudo }, [
    creer(`span.commune-pastille${enLigne ? '.en-ligne' : ''}`, { 'aria-hidden': 'true' }),
    creer('span.commune-qui', {}, [creer('strong.commune-pseudo', { texte: pseudo }), qui ? creer('span.commune-perso', { texte: qui }) : null]),
    creer('span.commune-etat', { texte: texte(ZONE, enLigne ? 'commune.joueurs.en_ligne' : 'commune.joueurs.hors_ligne') }),
    pseudo === meneur ? creer('span.commune-mene', { texte: texte(ZONE, 'commune.joueurs.mene') }) : null,
    renvoi,
  ]);
}

// La liste ne se redessine que si ce qu'elle montre a changé (elle suit chaque état reçu, une fois par seconde).
function remplirLaListe(liste, signal) {
  const commune = partieCommune();
  if (!commune || (!liste.isConnected && liste.dataset.signature)) return;
  const noms = commune.membres.map((m) => personnageDe(m.pseudo)?.nom ?? '');
  const signature = JSON.stringify([commune.membres, commune.meneur, noms, peutRenvoyer()]);
  if (liste.dataset.signature === signature) return;
  liste.dataset.signature = signature;
  liste.replaceChildren(...commune.membres.map((membre) => ligneDuJoueur(membre, commune, signal)));
}

// Les éléments à poser dans les Paramètres en partie : en commune, le code (Copier) et les joueurs ; en entraînement,
// Entrer dans la partie commune ; rien en solo.
export function sectionDeLaCommune(signal) {
  const mode = modeDeLaPartie();
  if (mode === 'entrainement') {
    return [
      creer('h3', { texte: texte(ZONE, 'commune.entrainement.titre') }),
      creer('p.parametres-note', { texte: texte(ZONE, 'commune.entrainement.explication') }),
      bouton('commune-entrer', texte(ZONE, 'commune.entrainement.entrer'), finirLEntrainement, signal),
    ];
  }
  const commune = partieCommune();
  if (mode !== 'commune' || !commune) return [];
  const code = creer('strong.commune-code-petit', { texte: commune.code });
  const liste = creer('ul.commune-joueurs');
  // La section s'arrête avec sa fenêtre, ou dès qu'elle quitte la page (un autre onglet du profil, même fenêtre).
  const arret = new AbortController();
  signal?.addEventListener('abort', () => arret.abort(), { once: true });
  let montree = false;
  remplirLaListe(liste, arret.signal);
  const redessiner = () => {
    if (montree && !liste.isConnected) return arret.abort();
    montree = liste.isConnected;
    remplirLaListe(liste, arret.signal);
  };
  for (const nom of ['joueur_rejoint', 'joueur_parti', 'meneur_change', 'etat_synchronise']) {
    const arreter = ecouter(nom, redessiner);
    arret.signal.addEventListener('abort', arreter);
  }
  // Chez le meneur, aucun état n'arrive : la présence (en ligne, hors ligne) se relit chaque seconde.
  const minuterie = setInterval(redessiner, MS);
  arret.signal.addEventListener('abort', () => clearInterval(minuterie));
  return [
    creer('h3', { texte: texte(ZONE, 'commune.joueurs.titre') }),
    creer('div.commune-ligne-code', {}, [
      creer('span', { texte: texte(ZONE, 'commune.joueurs.code') }), code,
      bouton('secondaire.commune-copier', texte(ZONE, 'commune.code.copier'), () => copier(commune.code, code), arret.signal),
    ]),
    liste,
  ];
}

// ----- La fin de l'entraînement -----

function monterLaFinDeLEntrainement(donnees, signal) {
  return creer('section.commune-fin', {}, [
    creer('h2', { texte: texte(ZONE, 'commune.entrainement.fini') }),
    creer('p.commune-explication', { texte: texte(ZONE, 'commune.entrainement.fini_explication') }),
    creer('div.commune-boutons', {}, [
      bouton('secondaire.commune-continuer', texte(ZONE, 'commune.entrainement.continuer'), () => fermerPanneau(PANNEAU_DE_FIN_D_ENTRAINEMENT), signal),
      bouton('commune-entrer', texte(ZONE, 'commune.entrainement.entrer'), finirLEntrainement, signal),
    ]),
  ]);
}

// Dans l'entraînement, à l'étape communes.tutorielJusqua (ou le tutoriel fini, ou passé) : l'essentiel est vu.
function brancherLaFinDeLEntrainement() {
  const montrer = () => { if (modeDeLaPartie() === 'entrainement') ouvrirPanneau(PANNEAU_DE_FIN_D_ENTRAINEMENT); };
  afficherMessage(ZONE, 'commune.entrainement.debut');
  ecouter('tutoriel_etape', ({ id }) => { if (id === reglages().tutorielJusqua) montrer(); });
  ecouter('tutoriel_termine', montrer);
}

// ----- Les annonces en partie -----

// Le pseudo du meneur connu en dernier (pas null) : « Tu mènes la partie » ne se dit que si la main vient d'un autre.
let dernierMeneur = null;

function annoncerLeMeneur({ meneur }) {
  const commune = partieCommune();
  if (!commune || meneur === null) return;
  if (meneur === commune.moi && dernierMeneur !== null && dernierMeneur !== commune.moi) afficherMessage(ZONE, 'commune.tu_menes');
  dernierMeneur = meneur;
}

// Au démarrage du jeu (demarrage.js), dans une partie commune ou d'entraînement ; rien en solo.
export function brancherLesAnnoncesDeLaCommune() {
  const mode = modeDeLaPartie();
  if (mode === 'entrainement') return brancherLaFinDeLEntrainement();
  if (mode !== 'commune') return;
  dernierMeneur = partieCommune()?.meneur ?? null;
  ecouter('joueur_rejoint', ({ pseudo }) => afficherMessage(ZONE, 'commune.arrive', { nom: personnageDe(pseudo)?.nom || pseudo }));
  ecouter('joueur_parti', ({ pseudo }) => afficherMessage(ZONE, 'commune.parti', { pseudo }));
  ecouter('meneur_change', annoncerLeMeneur);
  ecouter('action_refusee', ({ raison }) => {
    if (raison) afficherMessage(ZONE, 'commune.refusee', { raison });
    else afficherMessage(ZONE, 'commune.refusee_sans_raison');
  });
  ecouter('expulse_commune', ({ raison }) => afficherMessage(ZONE, cleDuRefus(raison)));
}

declarerPanneau(PANNEAU_DU_MULTIJOUEUR, monterLeMultijoueur);
declarerPanneau(PANNEAU_DU_CODE, monterLeCode);
declarerPanneau(PANNEAU_DE_REJOINDRE, monterRejoindre);
declarerPanneau(PANNEAU_DU_TUTORIEL_COMMUN, monterLeTutorielCommun);
declarerPanneau(PANNEAU_DE_FIN_D_ENTRAINEMENT, monterLaFinDeLEntrainement);
