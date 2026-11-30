// Écran du village partagé (phase 5, document §3.6) : compte et connexion, puis les joueurs présents, les rôles
// (maire, général, trésorier, espion : tenu par toi, par un autre joueur ou par son gérant) et les votes ouverts.
// Il s'ouvre depuis l'écran du manoir. Ce qu'il montre vient du noyau (compte, lien) et de la ville (rôles, votes).
// Sans serveur, il le dit et le jeu continue en solo. Phase 9 (mission Paulin 9-1) : dans une partie commune ou
// d'entraînement, le village partagé est fermé, l'écran le dit seulement.

import { auVillage, ecouter, inscrire, lireDonnees, modeDeLaPartie, pseudoConnecte, quitterLeVillage, rejoindreLeVillage, seConnecter, seDeconnecter, texte } from '../noyau/noyau.js';
import { prendreLeRole, quitterLeRole, rolesDuVillage, voterAuVillage, votesOuverts } from '../../ville/ville.js';
import { creer } from './elements.js';
import { PANNEAU_DES_MESSAGES, PANNEAU_DU_CLASSEMENT, PANNEAU_DU_VILLAGE } from './noms.js';
import { declarerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';
import { afficherMessage } from './messages.js';
import { texteDeDuree } from './duree.js';

const ZONE = 'socle/interface';
const VILLE = 'ville';
let recuLe = Date.now(); // moment du dernier état du village reçu : le temps restant des votes en part

function bouton(classe, contenu, signal, auTap) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: contenu });
  surTap(element, auTap, signal);
  return element;
}

// Hors connexion : pseudo, mot de passe, « Se connecter » ou « Créer un compte » (qui connecte aussitôt).
function blocDuCompte(signal, rafraichir) {
  const pseudo = creer('input.village-champ', { type: 'text', name: 'pseudo', autocomplete: 'username', placeholder: texte(ZONE, 'village.pseudo') });
  const motDePasse = creer('input.village-champ', { type: 'password', name: 'mot_de_passe', autocomplete: 'current-password', placeholder: texte(ZONE, 'village.mot_de_passe') });
  const avis = creer('p.village-avis');
  const essayer = async (creerLeCompte) => {
    avis.textContent = texte(ZONE, 'village.attente');
    if (creerLeCompte) {
      const compte = await inscrire(pseudo.value, motDePasse.value);
      if (!compte.ok) { avis.textContent = texte(ZONE, `village.refus.${compte.raison}`, { proche: compte.proche }); return; }
    }
    const resultat = await seConnecter(pseudo.value, motDePasse.value);
    if (!resultat.ok) { avis.textContent = texte(ZONE, `village.refus.${resultat.raison}`); return; }
    rafraichir();
  };
  return [
    creer('p.village-explication', { texte: texte(ZONE, 'village.explication') }),
    pseudo,
    motDePasse,
    creer('p.compte-regles', { texte: texte(ZONE, 'compte.regles') }),
    bouton('village-connexion', texte(ZONE, 'village.se_connecter'), signal, () => essayer(false)),
    bouton('village-inscription', texte(ZONE, 'village.creer_compte'), signal, () => essayer(true)),
    avis,
  ];
}

// Connecté mais pas au village : le rejoindre, ou se déconnecter.
function blocDeLEntree(signal, rafraichir) {
  const avis = creer('p.village-avis');
  const rejoindre = () => {
    const resultat = rejoindreLeVillage();
    avis.textContent = texte(ZONE, resultat.ok ? 'village.attente' : `village.refus.${resultat.raison}`);
    // Le serveur ne répond pas (ou refuse : déjà connecté ailleurs, village plein) : on le dit au bout d'un moment.
    if (resultat.ok) setTimeout(() => { if (!auVillage() && avis.isConnected) avis.textContent = texte(ZONE, 'village.refus.injoignable'); }, lireDonnees(ZONE).village.attenteMs);
  };
  return [
    creer('p.village-pseudo', { texte: texte(ZONE, 'village.connecte', { pseudo: pseudoConnecte() }) }),
    bouton('village-rejoindre', texte(ZONE, 'village.rejoindre'), signal, rejoindre),
    bouton('village-deconnexion', texte(ZONE, 'village.se_deconnecter'), signal, () => { seDeconnecter(); rafraichir(); }),
    avis,
  ];
}

function qui(role) {
  if (role.moi) return texte(ZONE, 'village.tenu_par_toi');
  if (role.joueur) return texte(ZONE, 'village.tenu_par', { pseudo: role.joueur });
  return texte(ZONE, 'village.tenu_par_gerant', { gerant: texte(VILLE, `gerant.type.${role.gerant}`) });
}

function ligneDuRole(role, signal) {
  let action = null;
  if (role.moi) action = bouton('village-laisser', texte(ZONE, 'village.laisser'), signal, () => quitterLeRole(role.id));
  else if (role.joueur) action = bouton('village-demander', texte(ZONE, 'village.demander'), signal, () => prendreLeRole(role.id));
  else action = bouton('village-prendre', texte(ZONE, 'village.prendre'), signal, () => prendreLeRole(role.id));
  return creer(`li.village-role${role.moi ? '.moi' : ''}`, { 'data-role': role.id }, [
    creer('div.village-role-infos', {}, [
      creer('p.village-role-nom', { texte: texte(VILLE, `role.${role.id}.nom`) }),
      creer('p.village-role-effet', { texte: texte(VILLE, `role.${role.id}.effet`) }),
      creer('p.village-role-qui', { texte: qui(role) }),
    ]),
    action,
  ]);
}

function sujetDuVote(vote) {
  if (vote.sujet === 'manoir') return texte(ZONE, 'village.vote.manoir', { par: vote.par, n: vote.niveau });
  return texte(ZONE, 'village.vote.role', { par: vote.par, pseudo: vote.pour, role: texte(VILLE, `role.${vote.role}.nom`) });
}

function compteDuVote(vote) {
  const reste = Math.max(0, vote.reste - (Date.now() - recuLe) / 1000);
  return texte(ZONE, 'village.vote.compte', { oui: vote.oui.length, non: vote.non.length, duree: texteDeDuree(reste) });
}

function ligneDuVote(vote, signal) {
  const moi = pseudoConnecte();
  const oui = bouton(`village-oui${vote.oui.includes(moi) ? '.choisi' : ''}`, texte(ZONE, 'village.oui'), signal, () => voterAuVillage(vote.id, true));
  const non = bouton(`village-non${vote.non.includes(moi) ? '.choisi' : ''}`, texte(ZONE, 'village.non'), signal, () => voterAuVillage(vote.id, false));
  return creer('li.village-vote', { 'data-vote': vote.id }, [
    creer('p.village-vote-sujet', { texte: sujetDuVote(vote) }),
    creer('p.village-vote-compte', { texte: compteDuVote(vote) }),
    creer('div.village-vote-boutons', {}, [oui, non]),
  ]);
}

// Au village : joueurs présents, rôles, votes, et « Quitter le village ».
function blocDuVillage(signal) {
  const votes = votesOuverts();
  return [
    creer('p.village-joueurs', { texte: texte(ZONE, 'village.joueurs', { liste: joueursPresents().join(', ') }) }),
    creer('div.village-social', {}, [
      bouton('village-messages', texte(ZONE, 'village.messages'), signal, () => ouvrirPanneau(PANNEAU_DES_MESSAGES)),
      bouton('village-classement', texte(ZONE, 'village.classement'), signal, () => ouvrirPanneau(PANNEAU_DU_CLASSEMENT)),
    ]),
    creer('p.village-sous-titre', { texte: texte(ZONE, 'village.roles') }),
    creer('ul.village-liste', {}, rolesDuVillage().map((role) => ligneDuRole(role, signal))),
    creer('p.village-sous-titre', { texte: texte(ZONE, 'village.votes') }),
    votes.length
      ? creer('ul.village-liste', {}, votes.map((vote) => ligneDuVote(vote, signal)))
      : creer('p.village-vide', { texte: texte(ZONE, 'village.aucun_vote') }),
    bouton('village-quitter', texte(ZONE, 'village.quitter'), signal, quitterLeVillage),
  ];
}

let joueursDuVillage = [];
function joueursPresents() {
  return joueursDuVillage;
}

function remplir(corps, signal) {
  const rafraichir = () => remplir(corps, signal);
  let contenu;
  if (!pseudoConnecte()) contenu = blocDuCompte(signal, rafraichir);
  else if (!auVillage()) contenu = blocDeLEntree(signal, rafraichir);
  else contenu = blocDuVillage(signal);
  corps.replaceChildren(...contenu);
}

function monter(parametres, signal) {
  if (modeDeLaPartie() !== 'solo') {
    return creer('section.village', {}, [creer('h2.village-titre', { texte: texte(ZONE, 'village.titre') }), creer('p.village-explication', { texte: texte(ZONE, 'commune.village_interdit') })]);
  }
  const corps = creer('div.village-corps');
  remplir(corps, signal);
  // Redessiné à chaque nouvel état du village ; entre deux, seul le temps restant des votes change (les boutons restent).
  const arreter = ecouter('village_change', () => remplir(corps, signal));
  const minuterie = setInterval(() => avancerLesComptes(corps), lireDonnees(ZONE).ecrans.rafraichissementMs * 4);
  signal.addEventListener('abort', () => { arreter(); clearInterval(minuterie); });
  return creer('section.village', {}, [creer('h2.village-titre', { texte: texte(ZONE, 'village.titre') }), corps]);
}

function avancerLesComptes(corps) {
  for (const vote of votesOuverts()) {
    const compte = corps.querySelector(`[data-vote="${vote.id}"] .village-vote-compte`);
    if (compte) compte.textContent = compteDuVote(vote);
  }
}

// Les annonces du village, même écran fermé : refus du serveur, votes terminés.
function brancherLesAnnonces() {
  ecouter('village_change', ({ village }) => { recuLe = Date.now(); joueursDuVillage = village?.joueurs ?? []; });
  ecouter('refus_village', ({ raison }) => afficherMessage(ZONE, `village.refus.${raison}`));
  ecouter('vote_termine', ({ vote, adopte }) => afficherMessage(ZONE, adopte ? 'village.vote.adopte' : 'village.vote.rejete', { sujet: sujetDuVote(vote) }));
}

declarerPanneau(PANNEAU_DU_VILLAGE, monter);
brancherLesAnnonces();
