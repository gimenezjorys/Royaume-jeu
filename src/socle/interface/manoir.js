// Écran « ce qui manque pour monter le manoir » : pour le niveau suivant, chaque bâtiment demandé
// (niveau actuel / demandé, et Voir, vers sa fenêtre Améliorer), chaque ressource (en stock / demandée),
// ce que ce niveau débloque, et le bouton Améliorer quand tout y est. Il s'ouvre par le bouton Besoins du manoir.
// Tout ce qu'il montre vient de la ville (besoinsDuManoir).

import { ecouter, exporterLaPartie, importerLaPartie, lireDonnees, modeDeLaPartie, texte } from '../noyau/noyau.js';
import { afficherMessage } from './messages.js';
import { nomDeRessource } from '../economie/economie.js';
import { ameliorer, besoinsDuManoir, infosDuBatiment, mesRoles, proposerLeManoir, titreAuNiveau } from '../../ville/ville.js';
import { PANNEAU_DU_MANOIR, PANNEAU_DU_VILLAGE } from './noms.js';
import { creer } from './elements.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';
import { ouvrirLAmelioration } from './amelioration.js';
import { texteDeDuree } from './duree.js';
import { boutonDesNotifications } from './notifications.js';

const ZONE = 'socle/interface';

function bouton(classe, contenu, signal, auTap) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: contenu });
  surTap(element, auTap, signal);
  return element;
}

function marque(ok) {
  return texte(ZONE, ok ? 'manoir.ok' : 'manoir.manque');
}

// La fenêtre Améliorer du bâtiment demandé se pose sur cet écran : la fermer y ramène.
function voir(idBatiment) {
  ouvrirLAmelioration(idBatiment);
}

// Une condition : un bâtiment (avec Voir, vers sa fenêtre Améliorer) ou, aux manoirs 9 et 10, un quartier (rien à ouvrir).
function ligneDuBatiment(condition, signal) {
  return creer(`li.manoir-ligne${condition.ok ? '.ok' : ''}`, { 'data-batiment': condition.id }, [
    creer('span.manoir-marque', { texte: marque(condition.ok) }),
    creer('span.manoir-nom', { texte: texte(ZONE, condition.quartier ? 'manoir.quartier' : 'manoir.batiment', { nom: condition.nom, n: condition.requis }) }),
    creer('span.manoir-compte', { texte: texte(ZONE, 'manoir.compte', { n: condition.actuel, max: condition.requis }) }),
    condition.quartier ? null : bouton('manoir-voir', texte(ZONE, 'manoir.voir'), signal, () => voir(condition.id)),
  ].filter(Boolean));
}

function ligneDeRessource(ressource) {
  return creer(`li.manoir-ligne${ressource.ok ? '.ok' : ''}`, { 'data-ressource': ressource.id }, [
    creer('span.manoir-marque', { texte: marque(ressource.ok) }),
    creer('span.manoir-nom', { texte: nomDeRessource(ressource.id) }),
    creer('span.manoir-compte', { texte: texte(ZONE, 'manoir.compte', { n: ressource.actuel, max: ressource.requis }) }),
  ]);
}

// Au village partagé à plusieurs, le manoir monte par un vote : le maire le propose, les autres attendent son vote.
function boutonPourMonter(besoins, signal) {
  if (besoins.parVote && !besoins.chantier) {
    const maire = mesRoles().includes('maire');
    const proposer = bouton('manoir-monter', texte(ZONE, maire ? 'manoir.proposer' : 'manoir.vote_du_maire'), signal, () => {
      if (proposerLeManoir(besoins.niveauVise)) fermerPanneau();
    });
    proposer.disabled = !besoins.pret || !maire;
    return proposer;
  }
  const libelle = besoins.chantier
    ? texte(ZONE, 'manoir.travaux', { duree: texteDeDuree(besoins.chantier.reste) })
    : texte(ZONE, besoins.pret ? 'manoir.monter' : 'manoir.pas_encore');
  const monter = bouton('manoir-monter', libelle, signal, () => { if (ameliorer('manoir')) fermerPanneau(); });
  monter.disabled = !besoins.pret || Boolean(besoins.chantier);
  return monter;
}

// Décision A9 : exporter la partie dans un fichier, ou en importer une, pour ne pas la perdre si le navigateur est vidé.
function exporter() {
  const lien = creer('a', { href: URL.createObjectURL(new Blob([exporterLaPartie()], { type: 'text/plain' })), download: texte(ZONE, 'sauvegarde.nom_du_fichier') });
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), lireDonnees(ZONE).ecrans.rafraichissementMs);
  afficherMessage(ZONE, 'sauvegarde.exportee');
}

function importer() {
  const choix = creer('input', { type: 'file', accept: '.txt,text/plain' });
  choix.addEventListener('change', async () => {
    const fichier = choix.files?.[0];
    if (fichier && !importerLaPartie(await fichier.text())) afficherMessage(ZONE, 'sauvegarde.illisible');
  });
  choix.click();
}

// Exporter, importer, et le réglage des notifications sur le téléphone (phase 7, Paulin 4). Hors solo (partie commune,
// entraînement), pas d'import : il remplacerait la partie de tous (phase 9, Paulin 9-1).
function boutonsDeLaSauvegarde(signal) {
  return creer('div.manoir-sauvegarde', {}, [
    bouton('manoir-village', texte(ZONE, 'sauvegarde.exporter'), signal, exporter),
    modeDeLaPartie() === 'solo' ? bouton('manoir-village', texte(ZONE, 'sauvegarde.importer'), signal, importer) : null,
    boutonDesNotifications(signal),
  ]);
}

function boutonDuVillage(signal) {
  return bouton('manoir-village', texte(ZONE, 'manoir.village'), signal, () => ouvrirPanneau(PANNEAU_DU_VILLAGE));
}

// Le titre gagné par le manoir (V3-PA4, manoir 9), ou null.
function ligneDuTitre() {
  const titre = titreAuNiveau(lireDonnees('ville').manoir.grille, infosDuBatiment('manoir').niveau);
  return titre ? creer('p.manoir-debloque', { texte: texte('ville', 'manoir.ton_titre', { titre: texte('ville', `titre.${titre}`) }) }) : null;
}

function remplir(corps, pied, signal) {
  const besoins = besoinsDuManoir();
  // Le reste des travaux change à chaque tic : il est arrondi à la seconde pour ne pas tout redessiner.
  const signature = JSON.stringify({ ...besoins, chantier: besoins?.chantier ? Math.ceil(besoins.chantier.reste) : null, roles: mesRoles() });
  if (corps.dataset.signature === signature) return;
  corps.dataset.signature = signature;
  if (!besoins) {
    corps.replaceChildren(...[ligneDuTitre(), creer('p.manoir-fin', { texte: texte(ZONE, 'manoir.fin') })].filter(Boolean));
    pied.replaceChildren(boutonDuVillage(signal), boutonsDeLaSauvegarde(signal));
    return;
  }
  corps.replaceChildren(...[
    ligneDuTitre(),
    creer('h2.manoir-titre', { texte: texte(ZONE, 'manoir.titre', { n: besoins.niveauVise }) }),
    creer('p.manoir-debloque', { texte: besoins.debloque }),
    besoins.conditions.length ? creer('p.manoir-sous-titre', { texte: texte(ZONE, 'manoir.batiments') }) : null,
    besoins.conditions.length ? creer('ul.manoir-liste', {}, besoins.conditions.map((c) => ligneDuBatiment(c, signal))) : null,
    creer('p.manoir-sous-titre', { texte: texte(ZONE, 'manoir.ressources') }),
    creer('ul.manoir-liste', {}, besoins.ressources.map(ligneDeRessource)),
  ].filter(Boolean));
  pied.replaceChildren(boutonPourMonter(besoins, signal), boutonDuVillage(signal), boutonsDeLaSauvegarde(signal));
}

function monter(parametres, signal) {
  const corps = creer('div.manoir-corps');
  const pied = creer('div.manoir-actions');
  remplir(corps, pied, signal);
  const minuterie = setInterval(() => remplir(corps, pied, signal), lireDonnees(ZONE).ecrans.rafraichissementMs * 2);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  return creer('section.manoir-manque', {}, [corps, pied]);
}

declarerPanneau(PANNEAU_DU_MANOIR, monter);
