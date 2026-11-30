// Le colporteur (deuxième vague du 30 nov. 2026 ; idées « marchand ambulant » et « caravane qui vient vendre » de
// journal/demandes.md) : chaque matin du jeu, un marchand de passage s'arrête au royaume avec quelques échanges
// (du blé contre de l'or, de l'or contre une clé, des gemmes contre un coffre…), puis repart. Un échange par offre.
// Un bouton à sa place réservée (placeDansLaBarre('colporteur')) n'est là que pendant sa visite ; il ouvre sa fenêtre.
// L'état est etat.socle.progression.colporteur : { present: { jusqua (secondes de jeu), offres: [{ id, cout, lot, prise }] }
// ou null, visites }. Offres et durée : clé colporteur ; textes : colporteur.*. Jamais d'argent réel (B14).
// Partie commune : le meneur fait venir le colporteur, l'échange passe par un geste.

import { ecouter, emettre, jeMene, lireDonnees, partieDe, surChaqueTic, tempsDeJeu, texte } from '../noyau/noyau.js';
import { nomDeRessource, payer, peutPayer, quantite } from '../economie/economie.js';
import { declarerUnGeste, faireUnGeste } from '../effets/gestes.js';
import { afficherMessage, creer, declarerPanneau, ouvrirPanneau, placeDansLaBarre, surTap } from '../interface/interface.js';
import { niveauDuBatiment } from '../rendu/rendu.js';
import { donnerLeLot } from './recompenses.js';

const ZONE = 'socle/progression';
const PANNEAU = 'colporteur';

export function colporteurNeuf() {
  return { present: null, visites: 0 };
}

function reglages() {
  return lireDonnees(ZONE).colporteur;
}

function etat() {
  const partie = partieDe(ZONE);
  if (!partie.colporteur) partie.colporteur = colporteurNeuf();
  return partie.colporteur;
}

function tutorielPasse() {
  const { tutoriel } = partieDe(ZONE);
  return Boolean(tutoriel?.fini || tutoriel?.passe);
}

// Les quantités suivent le manoir (des deux côtés : le prix reste le même), sauf gemmes, clés, coffres et accélérateurs.
function aLEchelle(lot) {
  const facteur = 1 + reglages().parNiveauDuManoir * Math.max(0, niveauDuBatiment('manoir') - 1);
  const fixe = (id) => reglages().fixes.some((debut) => id.startsWith(debut));
  return Object.fromEntries(Object.entries(lot).map(([id, n]) => [id, fixe(id) ? n : Math.round(n * facteur)]));
}

// Les offres du jour : tirées parmi celles dont le joueur connaît déjà ce qu'on lui demande (il en a, ou c'est de l'or).
function tirerLesOffres() {
  const possibles = reglages().offres.filter((offre) => Object.keys(offre.cout).every((id) => id === 'or' || quantite(id) > 0));
  const tirees = [];
  while (tirees.length < reglages().nombre && possibles.length) tirees.push(...possibles.splice(Math.floor(Math.random() * possibles.length), 1));
  return tirees.map((offre) => ({ id: offre.id, cout: aLEchelle(offre.cout), lot: aLEchelle(offre.lot), prise: false }));
}

function arriver() {
  if (!jeMene() || !tutorielPasse() || etat().present) return;
  const offres = tirerLesOffres();
  if (!offres.length) return;
  Object.assign(etat(), { present: { jusqua: tempsDeJeu() + reglages().dureeSecondes, offres }, visites: etat().visites + 1 });
  emettre('colporteur_arrive', {});
  afficherMessage(ZONE, 'colporteur.arrive');
}

function repartirSIlEstTemps() {
  const { present } = etat();
  if (!jeMene() || !present || tempsDeJeu() < present.jusqua) return;
  etat().present = null;
  emettre('colporteur_parti', {});
}

function echangerIci(id) {
  const offre = etat().present?.offres.find((autre) => autre.id === id && !autre.prise);
  if (!offre || !peutPayer(offre.cout)) return null;
  payer(offre.cout);
  const lot = donnerLeLot(offre.lot);
  offre.prise = true;
  emettre('echange_fait', { id, lot });
  return lot;
}

export function echanger(...args) {
  return faireUnGeste('progression.echange', ...args);
}
declarerUnGeste('progression.echange', echangerIci);

// ----- La fenêtre -----

function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => {
    if (id.startsWith('coffre_')) return texte(ZONE, `colporteur.${id}`);
    if (id.startsWith('accelerateur_')) return texte(ZONE, 'colporteur.accelerateur', { n, minutes: id.split('_')[1] });
    return `${n} ${nomDeRessource(id).toLowerCase()}`;
  }).join(', ');
}

// Une ligne par offre, posée une fois : ensuite seuls son état et son bouton changent (on ne retire jamais un bouton
// qui peut être sous le doigt, docs/pieges.md 21).
function ligne(offre, signal) {
  const bouton = creer('button.bouton.colporteur-echanger', { type: 'button' });
  const element = creer('div.chantiers-ligne', {}, [
    creer('span.chantiers-textes', {}, [
      creer('strong', { texte: texte(ZONE, 'colporteur.recois', { lot: texteDuLot(offre.lot) }) }),
      creer('span', { texte: texte(ZONE, 'colporteur.donne', { lot: texteDuLot(offre.cout) }) }),
    ]),
    bouton,
  ]);
  const relire = () => {
    const possible = !offre.prise && peutPayer(offre.cout);
    bouton.disabled = !possible;
    bouton.textContent = texte(ZONE, offre.prise ? 'colporteur.pris' : 'colporteur.echanger');
    element.dataset.etat = offre.prise ? 'bloque' : possible ? 'pret' : 'manque';
  };
  surTap(bouton, () => { echanger(offre.id); relire(); }, signal);
  return { element, relire };
}

function monter(_options, signal) {
  const reste = creer('p.quetes-explication');
  const lignes = (etat().present?.offres ?? []).map((offre) => ligne(offre, signal));
  const rafraichir = () => {
    const { present } = etat();
    reste.textContent = present ? texte(ZONE, 'colporteur.reste', { s: Math.max(0, Math.ceil(present.jusqua - tempsDeJeu())) }) : texte(ZONE, 'colporteur.parti');
    for (const { element, relire } of lignes) { relire(); element.hidden = !present; }
  };
  rafraichir();
  const minuterie = setInterval(rafraichir, 1000);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  return creer('section.chantiers', {}, [creer('h2', { texte: texte(ZONE, 'colporteur.titre') }), creer('p.quetes-explication', { texte: texte(ZONE, 'colporteur.phrase') }), reste, creer('div.chantiers-liste', {}, lignes.map(({ element }) => element))]);
}

let boutonPose = false;
function poserLeBouton() {
  if (boutonPose) return;
  boutonPose = true;
  const bouton = creer('button.bouton.secondaire.colporteur-bouton', { type: 'button', hidden: true, 'aria-label': texte(ZONE, 'colporteur.titre'), texte: texte(ZONE, 'colporteur.bouton') });
  surTap(bouton, () => ouvrirPanneau(PANNEAU));
  placeDansLaBarre('colporteur', bouton);
  const relire = () => { bouton.hidden = !partieDe(ZONE)?.colporteur?.present; };
  relire();
  for (const nom of ['colporteur_arrive', 'colporteur_parti', 'partie_chargee', 'etat_synchronise']) ecouter(nom, relire);
}

export function brancherLeColporteur() {
  declarerPanneau(PANNEAU, monter);
  ecouter('jour_commence', arriver);
  ecouter('partie_chargee', poserLeBouton);
  surChaqueTic(repartirSIlEstTemps);
}
