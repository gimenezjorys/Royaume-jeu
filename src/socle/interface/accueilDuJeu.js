// La page d'accueil du jeu (phase 8, mission Paulin 1, faite à la demande de Jorys ; retours T1, T6). À chaque ouverture,
// après la fenêtre de connexion (joueur sans compte), une page plein écran sur le sol peint, avec le manoir :
// - Continuer (ou Jouer, s'il n'y a pas encore de partie) ; Nouvelle partie ; Charger une partie ;
// - Solo ou Multijoueur : Multijoueur lance la partie et ouvre le village partagé (qui propose de se connecter) ;
// - le compte : connecté (pseudo, Se déconnecter, Changer de compte) ou non (Se connecter, Créer un compte) ;
// - Paramètres (parametres.js).
// Phase 8, mission Paulin 2 : plusieurs parties (emplacements, socle/noyau). Continuer reprend le dernier emplacement
// joué. Charger une partie montre les emplacements (résumé de chaque partie, celles du compte en ligne comprises) : on
// joue une partie, on en supprime une (en tapant le nom de son royaume), un emplacement vide propose Nouvelle partie.
// Nouvelle partie prend un emplacement libre ; s'il n'y en a pas, on choisit celle à remplacer, avec la même
// confirmation. La partie du dernier emplacement est déjà chargée derrière la page (le jeu ne démarre qu'au choix du
// joueur) : se déconnecter peut l'envoyer au serveur avant. Réglages : data/socle/interface, clé accueilDuJeu ; textes :
// accueil.*, parties.* et confirmation.*.
// Phase 9 (mission Paulin 9-1) : Multijoueur ouvre son panneau (multijoueur.js) : Créer une partie commune, Rejoindre une
// partie, ou Village des joueurs (l'ancien choix : le village partagé après la partie). Un emplacement qui tient une
// partie commune porte son code ; l'avis d'une partie commune qui n'a pas pu s'ouvrir s'affiche sous le titre.
// V3-PA3 (décision 2 : un seul « Jouer ») : un seul gros bouton, Jouer (sans partie) ou Continuer ; Solo et
// Multijoueur, Nouvelle partie, Charger et le compte passent derrière « Autres choix », replié. Sur un portail, à la
// première visite (aucune partie), il n'y a pas d'accueil du tout : demarrage.js lance le jeu (accueilAPasser).

import { ecouter, effacerLEmplacement, emplacementEnCours, lireDonnees, noterLeDernierJoue, partiesEnLigne, pseudoConnecte, resumeDeLaPartie, resumesDesEmplacements, serveurConnu, surUnPortail, texte } from '../noyau/noyau.js';
import { changerDeCompte, connecterDepuisLAccueil, seDeconnecterDuJeu } from './compte.js';
import { creer } from './elements.js';
import { creerLaSceneDAccueil } from './sceneDAccueil.js';
import { demander, multijoueurARouvrir, ouvrirLeMultijoueur, texteDuRefus } from './multijoueur.js';
import { exigerLeNouveauMotDePasse } from './monCompte.js';
import { PANNEAU_DE_MON_COMPTE, PANNEAU_DE_NOUVELLE_PARTIE, PANNEAU_DES_PARAMETRES, PANNEAU_DES_PARTIES } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import './parametres.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const RACINE = new URL('../../../', import.meta.url);

function adresse(chemin) {
  return new URL(chemin, RACINE).href;
}

function bouton(classe, contenu, auTap, attributs = {}, signal) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: contenu, ...attributs });
  if (auTap) surTap(element, auTap, signal);
  return element;
}

// ----- Les emplacements -----

// Un résumé de partie gardée en ligne par un jeu d'avant les emplacements (sans résumé) : la date seulement.
function resumeEnLigne(partie) {
  return partie.resume ?? { royaume: '', personnage: '', manoir: null, jour: null, date: partie.moment };
}

// Les emplacements, du premier au dernier : { emplacement, resume, commune } (resume null : libre ; commune : le code de
// la partie commune qu'il tient, ou null). Avec un compte, une partie en ligne que ce téléphone n'a pas (ou plus récente
// que la sienne, sur un emplacement vide ici) occupe aussi sa place.
async function lesEmplacements() {
  const enLigne = (await partiesEnLigne().catch(() => null)) ?? [];
  return resumesDesEmplacements().map(({ emplacement, resume, commune }) => {
    if (resume) return { emplacement, resume, commune };
    const enPlus = enLigne.find((p) => p.emplacement === emplacement && !p.vide && p.revision > p.connue);
    return { emplacement, resume: enPlus ? resumeEnLigne(enPlus) : null, enLigne: Boolean(enPlus) };
  });
}

function nomDuRoyaume(resume) {
  return resume.royaume || texte(ZONE, 'parties.sans_nom');
}

// La ligne du résumé : partie commune (son code), personnage, manoir, jour, date de la dernière partie (ce qui est connu).
function detailsDe(resume, enLigne, commune) {
  const morceaux = [];
  if (commune) morceaux.push(texte(ZONE, 'commune.badge', { code: commune }));
  if (resume.personnage) morceaux.push(resume.personnage);
  if (resume.manoir !== null && resume.manoir !== undefined) morceaux.push(texte(ZONE, 'parties.manoir', { n: resume.manoir }));
  if (resume.jour) morceaux.push(texte(ZONE, 'parties.jour', { n: resume.jour }));
  if (resume.date) morceaux.push(texte(ZONE, 'parties.date', { date: new Date(resume.date).toLocaleDateString(texte(ZONE, 'parties.langue'), { day: 'numeric', month: 'short' }) }));
  if (enLigne) morceaux.push(texte(ZONE, 'parties.en_ligne'));
  return morceaux.join(texte(ZONE, 'parties.separateur'));
}

// ----- La confirmation forte : taper le nom du royaume -----

function normaliser(mot) {
  return String(mot ?? '').trim().toLocaleLowerCase();
}

// donnees : { mode ('supprimer' ou 'remplacer'), resume, auBout(oui) }. Sans nom de royaume, on tape le mot de confirmation.
function monterLaConfirmation({ mode, resume, auBout }, signal) {
  const attendu = resume.royaume || texte(ZONE, 'confirmation.mot');
  const finir = (reponse) => {
    auBout(reponse);
    fermerPanneau(PANNEAU_DE_NOUVELLE_PARTIE);
  };
  const champ = creer('input.village-champ.confirmation-champ', { type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'none' });
  const oui = bouton('confirmation-oui', texte(ZONE, `confirmation.${mode}.oui`), () => finir(true), { disabled: true }, signal);
  const non = bouton('secondaire.confirmation-non', texte(ZONE, 'confirmation.non'), () => finir(false), { 'data-reponse': '' }, signal);
  champ.addEventListener('input', () => { oui.disabled = normaliser(champ.value) !== normaliser(attendu); }, { signal });
  const pseudo = pseudoConnecte();
  return creer('section.nouvelle-partie', {}, [
    creer('h2', { texte: texte(ZONE, `confirmation.${mode}.titre`) }),
    creer('p', { texte: texte(ZONE, `confirmation.${mode}.explication`, { royaume: nomDuRoyaume(resume) }) }),
    pseudo ? creer('p.nouvelle-compte', { texte: texte(ZONE, 'confirmation.compte', { pseudo }) }) : null,
    creer('p', { texte: texte(ZONE, 'confirmation.taper', { mot: attendu }) }),
    champ,
    creer('div.nouvelle-boutons', {}, [non, oui]),
  ]);
}

// ----- Charger une partie -----

// La carte d'un emplacement. agir(choix) : le joueur a choisi ; supprimer() : la partie a été supprimée.
function carteDe({ emplacement, resume, enLigne, commune }, { remplacer, agir, supprimer }, signal) {
  const titre = texte(ZONE, 'parties.emplacement', { n: emplacement });
  if (!resume) {
    return creer('div.partie-carte.vide', {}, [
      creer('p.partie-titre', { texte: titre }),
      bouton('partie-nouvelle', texte(ZONE, 'accueil.nouvelle'), () => agir({ action: 'nouvelle', emplacement }), {}, signal),
    ]);
  }
  const confirmer = (mode) => demander(PANNEAU_DE_NOUVELLE_PARTIE, { mode, resume });
  const actions = remplacer
    ? [bouton('partie-remplacer', texte(ZONE, 'parties.remplacer'), async () => { if (await confirmer('remplacer')) agir({ action: 'nouvelle', emplacement }); }, {}, signal)]
    : [
      bouton('secondaire.partie-supprimer', texte(ZONE, 'parties.supprimer'), async () => { if (await confirmer('supprimer')) supprimer(emplacement); }, {}, signal),
      bouton('partie-jouer', texte(ZONE, 'parties.jouer'), () => agir({ action: 'charger', emplacement }), {}, signal),
    ];
  const enCours = emplacement === emplacementEnCours();
  return creer(`div.partie-carte${enCours ? '.en-cours' : ''}${commune ? '.commune' : ''}`, {}, [
    creer('p.partie-titre', { texte: enCours ? texte(ZONE, 'parties.en_cours', { titre }) : titre }),
    creer('p.partie-royaume', { texte: nomDuRoyaume(resume) }),
    creer('p.partie-details', { texte: detailsDe(resume, enLigne, commune) }),
    creer('div.partie-boutons', {}, actions),
  ]);
}

// donnees : { remplacer (vrai : toutes les places sont prises, on choisit celle de la nouvelle partie), auBout(choix) }.
function monterLesParties({ remplacer = false, auBout }, signal) {
  const liste = creer('div.parties-liste', {}, [creer('p.parties-attente', { texte: texte(ZONE, 'accueil.attente') })]);
  const agir = (choix) => {
    auBout(choix);
    fermerPanneau(PANNEAU_DES_PARTIES);
  };
  const remplir = async () => {
    const emplacements = await lesEmplacements();
    if (signal.aborted) return;
    liste.replaceChildren(...emplacements.map((place) => carteDe(place, { remplacer, agir, supprimer }, signal)));
  };
  // La partie en cours (chargée derrière l'accueil) supprimée : la page recharge, sur une autre partie s'il y en a.
  const supprimer = async (emplacement) => {
    await effacerLEmplacement(emplacement, 'supprimee').catch(() => false);
    if (emplacement !== emplacementEnCours()) return remplir();
    const autre = resumesDesEmplacements().find((place) => place.resume);
    if (autre) noterLeDernierJoue(autre.emplacement);
    window.location.reload();
  };
  remplir();
  return creer('section.parties', {}, [
    creer('h2', { texte: texte(ZONE, remplacer ? 'parties.titre_remplacer' : 'parties.titre') }),
    creer('p.parties-explication', { texte: texte(ZONE, remplacer ? 'parties.explication_remplacer' : 'parties.explication') }),
    liste,
  ]);
}

// ----- Le compte -----

function remplirLeCompte(bloc) {
  const pseudo = pseudoConnecte();
  const occupe = (oui) => bloc.querySelectorAll('button').forEach((b) => { b.disabled = oui; });
  const attendre = (action) => async () => {
    occupe(true);
    bloc.querySelector('.accueil-statut').textContent = texte(ZONE, 'accueil.attente');
    await action();
    remplirLeCompte(bloc);
  };
  if (pseudo) {
    bloc.replaceChildren(
      creer('p.accueil-statut', { texte: texte(ZONE, 'accueil.connecte', { pseudo }) }),
      creer('div.accueil-compte-boutons', {}, [
        bouton('secondaire.accueil-secondaire.accueil-deconnexion', texte(ZONE, 'accueil.se_deconnecter'), attendre(seDeconnecterDuJeu)),
        bouton('secondaire.accueil-secondaire.accueil-changer', texte(ZONE, 'accueil.changer'), attendre(changerDeCompte)),
        bouton('secondaire.accueil-secondaire.accueil-mon-compte', texte(ZONE, 'accueil.mon_compte'), () => ouvrirPanneau(PANNEAU_DE_MON_COMPTE)),
      ]),
    );
    // Un mot de passe posé par un administrateur : la fenêtre de changement s'ouvre d'elle-même.
    exigerLeNouveauMotDePasse();
    return;
  }
  const statut = serveurConnu() ? 'accueil.sans_compte' : 'accueil.hors_ligne';
  bloc.replaceChildren(
    creer('p.accueil-statut', { texte: texte(ZONE, statut) }),
    serveurConnu() ? creer('div.accueil-compte-boutons', {}, [
      bouton('secondaire.accueil-secondaire.accueil-connexion', texte(ZONE, 'accueil.se_connecter'), attendre(connecterDepuisLAccueil)),
      bouton('secondaire.accueil-secondaire.accueil-inscription', texte(ZONE, 'accueil.creer'), attendre(connecterDepuisLAccueil)),
    ]) : null,
  );
}

// ----- La page -----

function choixDuMode() {
  const solo = bouton('secondaire.accueil-mode-bouton.choisi', texte(ZONE, 'accueil.solo'), null, { 'aria-pressed': 'true' });
  const multi = bouton('secondaire.accueil-mode-bouton', texte(ZONE, 'accueil.multi'), null, { 'aria-pressed': 'false' });
  return { solo, multi, element: creer('div.accueil-mode', {}, [solo, multi]) };
}

// Le gros bouton : Continuer (avec le nom du royaume et le jour de la partie en cours), ou Jouer.
function boutonPrincipal(partieExiste) {
  const principal = bouton('accueil-principal', texte(ZONE, partieExiste ? 'accueil.continuer' : 'accueil.jouer'), null);
  if (!partieExiste) return principal;
  const resume = resumeDeLaPartie();
  principal.append(creer('span.accueil-resume', { texte: texte(ZONE, 'accueil.resume', { royaume: nomDuRoyaume(resume), jour: resume.jour }) }));
  return principal;
}

// L'avis d'une partie commune qui n'a pas pu s'ouvrir ({ raison, createur }) prend la place du sous-titre.
function sousTitre(avis) {
  if (!avis?.raison) return creer('p.accueil-sous-titre', { texte: texte(ZONE, 'accueil.sous_titre') });
  return creer('p.accueil-avis', { role: 'status', texte: texteDuRefus(avis.raison, { createur: avis.createur ?? '' }) });
}

// « Autres choix » : un petit bouton qui déplie le reste (mode, Nouvelle partie s'il y a déjà une partie, Charger, compte).
function autresChoix(partieExiste, mode) {
  const nouvelle = partieExiste ? bouton('secondaire.accueil-secondaire.accueil-nouvelle', texte(ZONE, 'accueil.nouvelle'), null) : null;
  const charger = bouton('secondaire.accueil-secondaire.accueil-charger', texte(ZONE, 'accueil.charger'), null);
  const compte = creer('div.accueil-compte');
  remplirLeCompte(compte);
  const bloc = creer('div.accueil-autres', {}, [mode.element, creer('div.accueil-ligne', {}, [nouvelle, charger]), compte]);
  const deplier = creer('button.accueil-autres-bouton', { type: 'button', 'aria-expanded': 'false', texte: texte(ZONE, 'accueil.autres') });
  const montrer = (ouvert) => {
    bloc.hidden = !ouvert;
    deplier.setAttribute('aria-expanded', String(ouvert));
    deplier.textContent = texte(ZONE, ouvert ? 'accueil.moins' : 'accueil.autres');
  };
  surTap(deplier, () => montrer(bloc.hidden));
  montrer(false);
  return { deplier, bloc, nouvelle, charger, montrer };
}

function fabriquerLaPage(partieExiste, avis) {
  const { fond } = lireDonnees(ZONE).accueilDuJeu;
  const principal = boutonPrincipal(partieExiste);
  const parametres = creer('button.accueil-parametres', { type: 'button', 'aria-label': texte(ZONE, 'accueil.parametres'), texte: texte(ZONE, 'parametres.icone') });
  surTap(parametres, () => ouvrirPanneau(PANNEAU_DES_PARAMETRES, { enPartie: false }));
  const mode = choixDuMode();
  const autres = autresChoix(partieExiste, mode);
  // L'avis d'une partie commune refusée : les autres choix sont dépliés (le joueur réessaie ou fait autre chose).
  if (avis?.raison) autres.montrer(true);
  const page = creer('div.accueil-jeu', { style: `--accueil-fond: url("${adresse(fond)}")` }, [
    creerLaSceneDAccueil(partieExiste ? resumeDeLaPartie()?.manoir ?? null : null),
    creer('div.accueil-colonne', {}, [
      creer('h1.accueil-titre', { texte: texte(ZONE, 'accueil.titre') }),
      sousTitre(avis),
      principal,
      autres.deplier,
      autres.bloc,
    ]),
    parametres,
  ]);
  return { page, principal, nouvelle: autres.nouvelle, charger: autres.charger, mode, autres };
}

// Vrai quand le jeu démarre sans page d'accueil : sur un portail de jeux, à la première visite (aucune partie ici).
export function accueilAPasser(partieExiste) {
  return surUnPortail() && !partieExiste;
}

// Nouvelle partie : le premier emplacement libre ; s'il n'y en a pas, le joueur choisit celle à remplacer (ou rien).
async function choisirLaPlaceDeLaNouvelle() {
  const libre = (await lesEmplacements()).find((place) => !place.resume);
  if (libre) return { action: 'nouvelle', emplacement: libre.emplacement };
  return demander(PANNEAU_DES_PARTIES, { remplacer: true });
}

// Montre la page et attend le choix du joueur : { action, emplacement, multijoueur }. action : 'continuer' (la partie
// déjà chargée, celle de l'emplacement en cours ; une neuve s'il n'y en a pas), 'charger' (la partie de cet emplacement)
// ou 'nouvelle' (une partie neuve dans cet emplacement, l'ancienne, s'il y en avait une, confirmée) ; pour une partie
// commune (multijoueur.js), 'commune_creer' ({ emplacement, code }) ou 'commune_rejoindre' ({ emplacement, code,
// tutoriel }). multijoueur : Village des joueurs choisi (le village partagé s'ouvre avec la partie). partieExiste :
// l'emplacement en cours a une partie (sinon, le gros bouton dit Jouer). avis : pourquoi une partie commune n'a pas
// pu s'ouvrir ({ raison, createur }), ou null.
export function afficherLAccueilDuJeu({ partieExiste, avis = null }) {
  return new Promise((resoudre) => {
    const { page, principal, nouvelle, charger, mode, autres } = fabriquerLaPage(partieExiste, avis);
    let multijoueur = false;
    const choisirLeMode = (multi) => {
      multijoueur = multi;
      mode.solo.classList.toggle('choisi', !multi);
      mode.multi.classList.toggle('choisi', multi);
      mode.solo.setAttribute('aria-pressed', String(!multi));
      mode.multi.setAttribute('aria-pressed', String(multi));
    };
    let parti = false;
    const partir = (choix) => {
      if (!choix || parti) return;
      parti = true;
      page.remove();
      resoudre({ ...choix, multijoueur });
    };
    // Multijoueur : une partie commune à créer ou à rejoindre part tout de suite ; Village des joueurs marque le mode, puis
    // Continuer, Nouvelle partie ou Charger, comme avant.
    const ouvrirMultijoueur = async () => {
      const choix = await ouvrirLeMultijoueur(choisirLaPlaceDeLaNouvelle);
      if (choix?.village) choisirLeMode(true);
      else partir(choix);
    };
    surTap(mode.solo, () => choisirLeMode(false));
    surTap(mode.multi, ouvrirMultijoueur);
    surTap(principal, () => partir({ action: 'continuer' }));
    if (nouvelle) surTap(nouvelle, async () => partir(await choisirLaPlaceDeLaNouvelle()));
    surTap(charger, async () => partir(await demander(PANNEAU_DES_PARTIES)));
    document.getElementById('interface').append(page);
    if (multijoueurARouvrir()) {
      autres.montrer(true);
      ouvrirMultijoueur();
    }
  });
}

// Une partie commune s'ouvre (connexion au serveur, état du meneur) : la page d'accueil reste peinte avec « Connexion à
// la partie commune… », jusqu'au démarrage du jeu (partie_chargee) ; un échec recharge la page.
export function afficherLaConnexionALaCommune() {
  const { fond } = lireDonnees(ZONE).accueilDuJeu;
  const attente = creer('div.accueil-jeu.commune-attente', { style: `--accueil-fond: url("${adresse(fond)}")` }, [
    creer('p.commune-attente-texte', { role: 'status', texte: texte(ZONE, 'commune.connexion') }),
  ]);
  document.getElementById('interface').append(attente);
  const arreter = ecouter('partie_chargee', () => {
    arreter();
    attente.remove();
  });
}

declarerPanneau(PANNEAU_DE_NOUVELLE_PARTIE, monterLaConfirmation);
declarerPanneau(PANNEAU_DES_PARTIES, monterLesParties);
