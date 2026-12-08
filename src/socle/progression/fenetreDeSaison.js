// Les fenêtres de la saison (V3, mission JB3) : quand une saison finit, ses points, ses paliers reçus, ce qui a été donné
// d'office et la bannière gagnée au dernier palier, avec une célébration ; puis la saison qui arrive : sa faction, ses dates.
// fenetres.js les ouvre au bon moment (après « Pendant ton absence », jamais par-dessus une autre fenêtre), l'une après
// l'autre, une fois chacune : les annonces sont dans l'état (saisons.js), elles attendent donc le retour du joueur.
// La bannière d'une faction est dessinée en code (décision 16) ; le profil la montre (bannieresDuJoueur).

import { formatDeLaLangue, texte } from '../noyau/noyau.js';
import { creer, declarerPanneau, fermerPanneau, surTap } from '../interface/interface.js';
import { celebrer } from '../effets/effets.js';
import { ficheDeLaFaction, nomDeLaFaction } from '../../guerre/guerre.js';
import { chargerLeStyleDesQuetes, lotEnIcones } from './cartes.js';
import { bannieresDeSaison, prendreUneAnnonceDeSaison } from './saisons.js';

const ZONE = 'socle/progression';
const FIN_DE_SAISON = 'fin_de_saison';
const DEBUT_DE_SAISON = 'debut_de_saison';
const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

export function couleurDeLaFaction(faction) {
  return ficheDeLaFaction(faction)?.couleur ?? '';
}

// La bannière d'une faction : un fanion à queue d'aronde, à sa couleur, bordé d'or, avec l'initiale de la faction.
export function banniereDeLaFaction(faction) {
  chargerLeStyleDesQuetes();
  const nom = nomDeLaFaction(faction);
  return creer('div.saison-banniere', { 'data-faction': faction, style: `--saison-couleur: ${couleurDeLaFaction(faction)}`, title: nom }, [
    creer('span.saison-banniere-tissu', {}, [creer('span', { texte: nom.charAt(0).toUpperCase() })]),
  ]);
}

// Les bannières gagnées (une par faction), pour le profil ; null tant qu'aucune ne l'est.
export function bannieresDuJoueur() {
  const bannieres = bannieresDeSaison();
  if (!bannieres.length) return null;
  return creer('div.saison-bannieres', {}, [
    creer('span', { texte: texte(ZONE, 'saison.bannieres') }),
    creer('div.saison-bannieres-liste', {}, bannieres.map(banniereDeLaFaction)),
  ]);
}

function date(jour) {
  return new Date(jour * MS_PAR_JOUR).toLocaleDateString(formatDeLaLangue(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

function bouton(contenu, nom, signal) {
  const element = creer('button.bouton.fenetre-progression-bouton', { type: 'button', 'data-reponse': '', texte: contenu });
  surTap(element, () => fermerPanneau(nom), signal);
  return element;
}

function monterLaFin(annonce, signal) {
  const faction = { faction: nomDeLaFaction(annonce.faction) };
  return creer('section.saison-annonce', { 'data-genre': 'fin', style: `--saison-couleur: ${couleurDeLaFaction(annonce.faction)}` }, [
    creer('h2', { texte: texte(ZONE, 'saison.fin.titre', faction) }),
    creer('p.fin-de-chapitre-nom', { texte: texte(ZONE, 'saison.fin.points', { n: annonce.points }) }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'saison.fin.paliers', { n: annonce.recus, total: annonce.total }) }),
    annonce.donnes ? creer('h3.jour-titre', { texte: texte(ZONE, 'saison.fin.donnes') }) : null,
    annonce.donnes ? creer('div.fin-de-chapitre-lot', {}, [lotEnIcones(annonce.lot)]) : null,
    annonce.banniere ? banniereDeLaFaction(annonce.banniere) : null,
    annonce.banniere ? creer('p.quetes-explication', { texte: texte(ZONE, 'saison.fin.banniere', faction) }) : null,
    bouton(texte(ZONE, 'saison.fin.continuer'), FIN_DE_SAISON, signal),
  ]);
}

function monterLeDebut(annonce, signal) {
  const faction = { faction: nomDeLaFaction(annonce.faction) };
  return creer('section.saison-annonce', { 'data-genre': 'debut', style: `--saison-couleur: ${couleurDeLaFaction(annonce.faction)}` }, [
    banniereDeLaFaction(annonce.faction),
    creer('h2', { texte: texte(ZONE, 'saison.debut.titre', faction) }),
    creer('p.fin-de-chapitre-nom', { texte: texte(ZONE, 'saison.debut.dates', { debut: date(annonce.debut), fin: date(annonce.fin) }) }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'saison.debut.phrase', faction) }),
    bouton(texte(ZONE, 'saison.debut.continuer'), DEBUT_DE_SAISON, signal),
  ]);
}

// Ouvre la prochaine annonce avec la fonction d'ouverture des fenêtres de la progression ; la fin a sa célébration.
export function montrerUneAnnonceDeSaison(ouvrir) {
  const annonce = prendreUneAnnonceDeSaison();
  if (!annonce) return;
  if (annonce.genre === 'fin') celebrer('rang');
  ouvrir(annonce.genre === 'fin' ? FIN_DE_SAISON : DEBUT_DE_SAISON, annonce);
}

export function declarerLesFenetresDeSaison() {
  declarerPanneau(FIN_DE_SAISON, monterLaFin);
  declarerPanneau(DEBUT_DE_SAISON, monterLeDebut);
}
