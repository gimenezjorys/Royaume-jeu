// Le profil du joueur (phase 8, mission Paulin 3) : une fenêtre en onglets, ouverte par le blason en haut à gauche.
// - Personnage : son apparence (le dessin à ses couleurs, socle/rendu, avec en médaillon le visage choisi quand il a son
//   image peinte, mission Jorys 8), « Changer mon apparence » (l'écran de création
//   de Paulin 2, posé par-dessus), et ses statistiques (statistiquesDuPersonnage, guerre) ;
// - Ma partie : le résumé (royaume, jour, puissance, manoir, bâtiments rénovés, héros, chapitre de l'histoire, nuits
//   repoussées : nuitsRepoussees de la guerre) ;
// - Paramètres : ceux de la page d'accueil (parametres.js), avec Rejouer le tutoriel ;
// - Rang (V1, mission Paulin 6) : le rang, la renommée, et ce qui manque pour le rang suivant (contrées à libérer) ;
// - Accueil : revenir à la page d'accueil, la partie sauvegardée d'abord.
// ouvrirPanneau(PANNEAU_DU_PROFIL, { onglet }) ouvre un onglet ; sans onglet, le premier des données (profil.onglets).
// Phase 9 (mission Paulin 9-1) : chez un suiveur d'une partie commune, Personnage et Ma partie se redessinent quand l'état
// du meneur arrive (etat_synchronise) et que ce qu'ils montrent a changé (un nouveau nom se voit quand le meneur l'a joué).
// Textes : profil.* ; mise en page : interface.css (« Profil »).

import { ecouter, joueur, lireDonnees, resumeDeLaPartie, texte } from '../noyau/noyau.js';
import {
  listeDesHeros, nomDeLaPuissance, nuitsRepoussees, nuitsRepousseesCompletes, puissanceGlobale, statistiquesDuPersonnage,
} from '../../guerre/guerre.js';
import { bannieresDuJoueur, chapitresDuCarnet, contreesLiberees, rangDuJoueur, rangSuivant, recordsDuRoyaume, renommee } from '../progression/progression.js';
import { blocDuClassement } from './voisins.js';
import { niveauDuBatiment } from '../rendu/rendu.js';
import { apercuDuPersonnage } from './creation.js';
import { creer } from './elements.js';
import { nombre } from './nombres.js';
import { PANNEAU_DE_CREATION, PANNEAU_DU_PROFIL } from './noms.js';
import { declarerPanneau, ouvrirPanneau } from './panneaux.js';
import { contenuDesParametres, revenirALAccueil } from './parametres.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';

function reglages() {
  return lireDonnees(ZONE).profil;
}

// ----- Personnage -----

function ongletPersonnage(signal) {
  const apparence = joueur();
  const changer = creer('button.bouton.secondaire.fenetre-bouton.profil-apparence', { type: 'button', texte: texte(ZONE, 'profil.apparence') });
  // L'écran de création se pose par-dessus ; à sa fermeture, l'onglet se redessine (monterLeProfil, fenetre_fermee).
  surTap(changer, () => ouvrirPanneau(PANNEAU_DE_CREATION, { auBout: () => {} }), signal);
  const statistiques = statistiquesDuPersonnage().map(({ id, nom, valeur }) => creer('div.profil-ligne', { 'data-statistique': id }, [
    creer('span', { texte: nom }), creer('strong', { texte: nombre(valeur, 1) }),
  ]));
  return creer('div.profil-personnage', {}, [
    creer('div.profil-gauche', {}, [
      apercuDuPersonnage('profil-apercu', apparence).element,
      creer('p.profil-nom', { texte: apparence.nom || texte(ZONE, 'creation.nom_propose') }),
      changer,
    ]),
    creer('div.profil-droite', {}, [creer('h3', { texte: texte(ZONE, 'profil.statistiques') }), ...statistiques]),
  ]);
}

// ----- Ma partie -----

// Les bâtiments des trois domaines : { renoves, total } (un bâtiment est rénové dès son niveau 1).
function batimentsRenoves() {
  const ids = ['tycoon', 'ville', 'guerre'].flatMap((zone) => Object.keys(lireDonnees(zone).batiments || {}).filter((id) => !id.startsWith('_')));
  return { renoves: ids.filter((id) => niveauDuBatiment(id) >= 1).length, total: ids.length };
}

// Le chapitre de l'histoire en cours (ou le dernier, une fois toute l'histoire faite).
function texteDuChapitre() {
  const chapitres = chapitresDuCarnet();
  const enCours = chapitres.find((chapitre) => chapitre.etat === 'en_cours');
  if (!enCours) return texte(ZONE, 'profil.histoire_finie');
  return texte(ZONE, 'profil.chapitre', { n: enCours.rang + 1, total: chapitres.length, titre: enCours.titre });
}

// Les nuits repoussées (attaques gagnées) ; pour une partie d'avant ce compte, un minimum (« au moins »).
function texteDesNuits() {
  const n = nuitsRepoussees();
  return nuitsRepousseesCompletes() ? String(n) : texte(ZONE, 'profil.au_moins', { n });
}

function ongletPartie() {
  const resume = resumeDeLaPartie();
  const { renoves, total } = batimentsRenoves();
  const lignes = [
    ['royaume', resume.royaume || texte(ZONE, 'blason.sans_nom')],
    ['jour', String(resume.jour)],
    ['puissance', nombre(puissanceGlobale()), nomDeLaPuissance()],
    ['manoir', texte(ZONE, 'profil.niveau', { n: resume.manoir })],
    ['renoves', texte(ZONE, 'profil.sur', { n: renoves, total })],
    ['heros', String(listeDesHeros().length)],
    ['chapitre', texteDuChapitre()],
    ['nuits', texteDesNuits()],
    // Les records du royaume (30 nov. 2026) : ce que le joueur a fait depuis que les succès existent.
    ...recordsDuRoyaume().map(({ id, nom, valeur }) => [`record-${id}`, nombre(valeur), nom]),
  ];
  return creer('div.profil-partie', {}, lignes.map(([id, valeur, nom]) => creer('div.profil-ligne', { 'data-ligne': id }, [
    creer('span', { texte: nom ?? texte(ZONE, `profil.partie.${id}`) }), creer('strong', { texte: valeur }),
  ])));
}

// ----- Rang -----

function texteDuSuivant() {
  const suivant = rangSuivant();
  if (!suivant) return texte(ZONE, 'profil.rang.dernier');
  const manque = Math.max(0, suivant.contrees - contreesLiberees());
  return texte(ZONE, manque === 1 ? 'profil.rang.manque_un' : 'profil.rang.manque', { n: nombre(manque), rang: suivant.nom });
}

// Le classement lit le serveur : la signature de l'onglet ne le monte pas (avecClassement faux).
function ongletRang(signal, avecClassement = true) {
  const rang = rangDuJoueur();
  return creer('div.profil-rang', { 'data-rang': rang.id }, [
    creer('p.profil-rang-nom', { texte: rang.nom }),
    creer('div.profil-ligne', { 'data-ligne': 'renommee' }, [
      creer('span', { texte: texte(ZONE, 'profil.rang.renommee') }), creer('strong', { texte: nombre(renommee()) }),
    ]),
    creer('div.profil-ligne', { 'data-ligne': 'contrees' }, [
      creer('span', { texte: texte(ZONE, 'profil.rang.contrees') }), creer('strong', { texte: String(contreesLiberees()) }),
    ]),
    creer('p.profil-rang-suivant', { texte: texteDuSuivant() }),
    bannieresDuJoueur(), // les bannières de saison (V3, JB3)
    avecClassement ? blocDuClassement() : null,
  ]);
}

// ----- Paramètres et accueil -----

function ongletParametres(signal) {
  return creer('div.profil-parametres.parametres', {}, contenuDesParametres({ enPartie: true, fermer: PANNEAU_DU_PROFIL, avecRetour: false }, signal));
}

function ongletAccueil(signal) {
  const bouton = creer('button.bouton.fenetre-bouton.profil-retour', { type: 'button', texte: texte(ZONE, 'parametres.retour') });
  surTap(bouton, revenirALAccueil, signal);
  return creer('div.profil-accueil', {}, [creer('p', { texte: texte(ZONE, 'profil.accueil') }), bouton]);
}

const ONGLETS = { personnage: ongletPersonnage, partie: ongletPartie, rang: ongletRang, parametres: ongletParametres, accueil: ongletAccueil };

// Ce que montre un onglet qui suit l'état reçu (null : il ne se redessine pas seul ; les Paramètres suivent eux-mêmes la
// liste des joueurs, sans toucher aux curseurs).
function signatureDe(onglet) {
  if (onglet === 'personnage') return JSON.stringify([joueur(), statistiquesDuPersonnage()]);
  if (onglet === 'partie') return ongletPartie().textContent;
  if (onglet === 'rang') return ongletRang(null, false).textContent;
  return null;
}

// ----- La fenêtre -----

function monterLeProfil({ onglet } = {}, signal) {
  const ids = reglages().onglets.filter((id) => ONGLETS[id]);
  let ouvert = ids.includes(onglet) ? onglet : ids[0];
  const contenu = creer('div.profil-contenu');
  const boutons = ids.map((id) => {
    const bouton = creer('button.fenetre-onglet.profil-onglet', { type: 'button', 'data-onglet': id, texte: texte(ZONE, `profil.onglet.${id}`) });
    surTap(bouton, () => { ouvert = id; remplir(); }, signal);
    return bouton;
  });
  function remplir() {
    boutons.forEach((bouton) => {
      const actif = bouton.dataset.onglet === ouvert;
      bouton.classList.toggle('actif', actif);
      bouton.setAttribute('aria-selected', String(actif));
    });
    contenu.dataset.onglet = ouvert;
    contenu.dataset.signature = signatureDe(ouvert) ?? '';
    contenu.replaceChildren(ONGLETS[ouvert](signal));
  }
  remplir();
  // Revenu de l'écran de création : l'apparence et le nom ont pu changer.
  const arreter = ecouter('fenetre_fermee', ({ nom }) => { if (nom === PANNEAU_DE_CREATION && contenu.isConnected) remplir(); });
  signal?.addEventListener('abort', arreter);
  const suivre = ecouter('etat_synchronise', () => {
    const signature = signatureDe(ouvert);
    if (signature !== null && signature !== contenu.dataset.signature && contenu.isConnected) remplir();
  });
  signal?.addEventListener('abort', suivre);
  return creer('section.profil', {}, [
    creer('h2.fenetre-titre', { texte: texte(ZONE, 'profil.titre') }),
    creer('div.fenetre-onglets.profil-onglets', { role: 'tablist' }, boutons),
    contenu,
  ]);
}

declarerPanneau(PANNEAU_DU_PROFIL, monterLeProfil);
