// Le compte du joueur (en ligne) : la fenêtre de connexion à l'arrivée, et le choix de la partie à garder.
// - Connexion à l'arrivée : un joueur sans compte qui ouvre le jeu (et qui n'a pas choisi « Jouer sans compte ») voit
//   d'abord cette fenêtre : se connecter, créer son compte (qui connecte aussitôt), ou jouer sans compte. Avec un compte,
//   sa partie est gardée sur le serveur (socle/noyau, nuage.js) et il peut rejoindre le village partagé.
// - Choix de la partie : ce téléphone a sa propre partie et le compte en a une autre en ligne. Fermer la fenêtre sans
//   choisir reprend la partie en ligne (celle du téléphone reste en copie de secours, la partie en ligne n'est jamais
//   écrasée sans que le joueur l'ait demandé).
// Les annonces du compte (connecté ailleurs, expulsé, partie reprise, conflit) sont des messages courts.

import { ecouter, envoyerLaPartie, inscrire, jeuEnLocal, lireDonnees, pseudoConnecte, seConnecter, seDeconnecter, serveurJoignable, texte } from '../noyau/noyau.js';
import { creer } from './elements.js';
import { PANNEAU_DU_CHOIX_DE_PARTIE, PANNEAU_DU_COMPTE } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';
import { afficherMessage } from './messages.js';

const ZONE = 'socle/interface';
const CLE_SANS_COMPTE = 'jeu-du-royaume.sans-compte';

function bouton(classe, contenu, signal, auTap, attributs = {}) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: contenu, ...attributs });
  surTap(element, auTap, signal);
  return element;
}

function sansCompteChoisi() {
  try {
    return window.localStorage.getItem(CLE_SANS_COMPTE) === '1';
  } catch {
    return false;
  }
}

function oublierSansCompte() {
  try {
    window.localStorage.removeItem(CLE_SANS_COMPTE);
  } catch {
    // Pas de stockage : rien à oublier.
  }
}

export function retenirSansCompte() {
  try {
    window.localStorage.setItem(CLE_SANS_COMPTE, '1');
  } catch {
    // Pas de stockage : la question reviendra au prochain lancement.
  }
}

// Vrai si la fenêtre de connexion doit s'ouvrir avant la partie : pas de compte, pas de « Jouer sans compte », et un
// serveur. En ligne, toujours. En local (npm start), seulement avec ?compte=1 dans l'adresse et un serveur local qui
// répond (npm run serveur) : un essai en local ne demande rien, et sa console reste propre sans serveur.
export async function compteADemander() {
  if (pseudoConnecte() || sansCompteChoisi()) return false;
  if (jeuEnLocal() && !new URLSearchParams(window.location.search).has('compte')) return false;
  return serveurJoignable(lireDonnees('socle/noyau').nuage.sondeMs);
}

// ----- Connexion à l'arrivée -----

function monterLeCompte({ auBout }, signal) {
  const pseudo = creer('input.village-champ.compte-champ', { type: 'text', name: 'pseudo', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', placeholder: texte(ZONE, 'village.pseudo') });
  const motDePasse = creer('input.village-champ.compte-champ', { type: 'password', name: 'mot_de_passe', autocomplete: 'current-password', placeholder: texte(ZONE, 'compte.mot_de_passe') });
  const avis = creer('p.compte-avis', { role: 'status' });
  const boutons = [];
  const occupe = (oui) => boutons.forEach((b) => { b.disabled = oui; });
  const essayer = async (creerLeCompte) => {
    occupe(true);
    avis.textContent = texte(ZONE, 'village.attente');
    if (creerLeCompte) {
      const compte = await inscrire(pseudo.value.trim(), motDePasse.value);
      if (!compte.ok) {
        avis.textContent = texte(ZONE, `village.refus.${compte.raison}`, { proche: compte.proche });
        return occupe(false);
      }
    }
    const resultat = await seConnecter(pseudo.value.trim(), motDePasse.value);
    if (!resultat.ok) {
      avis.textContent = texte(ZONE, `village.refus.${resultat.raison}`);
      return occupe(false);
    }
    auBout('connecte');
    fermerPanneau(PANNEAU_DU_COMPTE);
  };
  const sansCompte = bouton('compte-sans', texte(ZONE, 'compte.sans_compte'), signal, () => {
    retenirSansCompte();
    auBout('sans_compte');
    fermerPanneau(PANNEAU_DU_COMPTE);
  }, { 'data-reponse': '' });
  boutons.push(
    bouton('compte-connexion', texte(ZONE, 'village.se_connecter'), signal, () => essayer(false)),
    bouton('compte-inscription', texte(ZONE, 'compte.creer'), signal, () => essayer(true)),
    sansCompte,
  );
  motDePasse.addEventListener('keydown', (evenement) => { if (evenement.key === 'Enter') essayer(false); }, { signal });
  return creer('section.compte', {}, [
    creer('h2', { texte: texte(ZONE, 'compte.titre') }),
    creer('p.compte-explication', { texte: texte(ZONE, 'compte.explication') }),
    creer('div.compte-champs', {}, [pseudo, motDePasse]),
    creer('p.compte-regles', { texte: texte(ZONE, 'compte.regles') }),
    creer('div.compte-boutons', {}, boutons.slice(0, 2)),
    avis,
    sansCompte,
  ]);
}

// Ouvre la fenêtre de connexion et attend la réponse : 'connecte' ou 'sans_compte'.
export function demanderLeCompte() {
  return new Promise((resoudre) => {
    let repondu = false;
    const auBout = (reponse) => {
      if (repondu) return;
      repondu = true;
      resoudre(reponse);
    };
    ouvrirPanneau(PANNEAU_DU_COMPTE, { auBout });
  });
}

// ----- Depuis la page d'accueil (phase 8, mission Paulin 1) -----
// La partie doit être chargée : elle part d'abord sur le serveur (on attend au plus attenteEnvoiMs), pour que rien ne
// soit perdu en changeant de compte.

function envoyerAvantDePartir() {
  const attente = lireDonnees(ZONE).accueilDuJeu.attenteEnvoiMs;
  return Promise.race([envoyerLaPartie({ insister: true }).catch(() => false), new Promise((fini) => setTimeout(fini, attente))]);
}

// Se déconnecter : la partie reste sur ce téléphone, et on joue sans compte jusqu'à la prochaine connexion.
export async function seDeconnecterDuJeu() {
  await envoyerAvantDePartir();
  seDeconnecter();
}

// Changer de compte : déconnexion, puis la page recharge sur la fenêtre de connexion. L'autre compte retrouve sa propre
// partie (ou en commence une) ; celle de ce compte reste gardée sur son compte (nuage.js).
export async function changerDeCompte() {
  await envoyerAvantDePartir();
  seDeconnecter();
  oublierSansCompte();
  window.location.reload();
}

// Se connecter ou créer son compte depuis l'accueil : la fenêtre de connexion ; connecté, la page recharge pour reprendre
// la partie de ce compte. Renvoie 'connecte' ou 'sans_compte'. La fenêtre fermée rend son entrée d'historique au tour
// suivant (un pas en arrière, panneaux.js), qui annulerait un rechargement demandé avant : il attend donc ce tour.
export async function connecterDepuisLAccueil() {
  const reponse = await demanderLeCompte();
  if (reponse === 'connecte') setTimeout(() => window.location.reload());
  return reponse;
}

// ----- Choix de la partie -----

function monterLeChoix({ auBout }, signal) {
  const finir = (reponse) => {
    auBout(reponse);
    fermerPanneau(PANNEAU_DU_CHOIX_DE_PARTIE);
  };
  return creer('section.compte', {}, [
    creer('h2', { texte: texte(ZONE, 'compte.choix.titre') }),
    creer('p.compte-explication', { texte: texte(ZONE, 'compte.choix.explication', { pseudo: pseudoConnecte() ?? '' }) }),
    creer('div.compte-boutons', {}, [
      bouton('compte-serveur', texte(ZONE, 'compte.choix.serveur'), signal, () => finir('serveur'), { 'data-reponse': '' }),
      bouton('compte-telephone', texte(ZONE, 'compte.choix.telephone'), signal, () => finir('telephone')),
    ]),
    creer('p.compte-avis', { texte: texte(ZONE, 'compte.choix.prudence') }),
  ]);
}

// Demande quelle partie garder : 'serveur' (la partie en ligne) ou 'telephone' (celle de ce téléphone).
export function choisirLaPartie() {
  return new Promise((resoudre) => {
    let repondu = false;
    ouvrirPanneau(PANNEAU_DU_CHOIX_DE_PARTIE, {
      auBout: (reponse) => {
        if (repondu) return;
        repondu = true;
        resoudre(reponse);
      },
    });
  });
}

// ----- Annonces -----

export function brancherLesAnnoncesDuCompte({ recuperee }) {
  if (recuperee) afficherMessage(ZONE, 'compte.recuperee');
  ecouter('expulse_village', ({ raison }) => afficherMessage(ZONE, `compte.expulse.${raison}`));
  ecouter('partie_en_conflit', () => afficherMessage(ZONE, 'compte.conflit'));
  ecouter('depense_refusee', ({ cout, dette }) => afficherMessage(ZONE, 'gemmes.depense_refusee', { n: cout, dette }));
  ecouter('partie_modifiee', () => afficherMessage(ZONE, 'compte.modifiee'));
}

declarerPanneau(PANNEAU_DU_COMPTE, monterLeCompte);
declarerPanneau(PANNEAU_DU_CHOIX_DE_PARTIE, monterLeChoix);
