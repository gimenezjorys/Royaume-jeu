// Les cinq actes de l'histoire (V1, mission Jorys B3) : un par contrée, puis la capitale du Régent. Chaque acte a un
// seigneur (un portrait, un nom, une réplique) ; le Régent Vaugrim tient le dernier. Les actes sont des données
// (data/socle/progression, clé actes) ; leurs phrases sont dans dialogues.fr.json (scène d'ouverture, réplique) et
// textes.fr.json (noms).
// L'acte courant est le premier dont la place forte n'est pas tombée. Sa scène d'ouverture (3 phrases du mentor) passe une
// seule fois, au premier moment libre (fenetres.js la demande par sceneAMontrer). La réplique du seigneur passe une seule
// fois, quand le siège de sa ville commence ; la capitale n'a pas de siège : A5 appelle jouerLaReplique.
// État : etat.socle.progression.actes = { vues, repliques } (ids des actes dont la scène, la réplique sont dites).
// Une ancienne partie ne rejoue rien du passé : les actes dont la place forte est tombée sont notés vus au chargement.

import { ecouter, jeMene, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { afficherDialogue, fermerDialogue } from '../interface/interface.js';
import { imageDe } from '../effets/effets.js';
import { etatDeLaVille, ficheDeLaVille, villeOuverte } from '../../guerre/guerre.js';
import { replique } from './donneesDuTutoriel.js';
import { guidageEnCours, mentor } from './tutoriel.js';

const ZONE = 'socle/progression';

// Une silhouette sombre dans un médaillon, tant que le portrait peint du seigneur n'est pas au registre d'images.
const SILHOUETTE = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="44" fill="#3a2a1c" stroke="#c9a24b" stroke-width="5"/><circle cx="48" cy="38" r="15" fill="#120c08"/><path d="M20 82c2-18 14-26 28-26s26 8 28 26a44 44 0 0 1-56 0z" fill="#120c08"/></svg>')}`;

export function actesNeufs() {
  return { vues: [], repliques: [] };
}

// Sauvegarde : complète une ancienne partie (sans actes) avec des listes vides.
export function migrerLesActes(ancien) {
  const neufs = actesNeufs();
  return { ...neufs, ...ancien, vues: [...(ancien?.vues ?? [])], repliques: [...(ancien?.repliques ?? [])] };
}

function etat() {
  return partieDe(ZONE).actes;
}

function fiches() {
  return lireDonnees(ZONE).actes;
}

// La place forte est-elle tombée ? Faux pour une ville que la guerre ne connaît pas encore (la capitale, avant A5).
export function villeTombee(id) {
  try {
    return Boolean(etatDeLaVille(id).prise);
  } catch {
    return false;
  }
}

// La guerre connaît-elle cette ville ? La capitale n'existe pas avant A5 : son acte n'a pas de scène avant elle.
function villeConnue(id) {
  try {
    return Boolean(ficheDeLaVille(id));
  } catch {
    return false;
  }
}

export function portraitDuSeigneur(fiche) {
  return imageDe(fiche.portrait, SILHOUETTE);
}

// L'acte vu de l'extérieur : { id, numero (à partir de 1), nom, titre, seigneur: { id, nom, portrait }, ville, repliqueDite,
// etat ('fait', 'en_cours' ou 'a_venir') }.
function acteDe(fiche, rang, courant) {
  const nom = texte(ZONE, `acte.${fiche.id}.nom`);
  return {
    id: fiche.id,
    numero: rang + 1,
    nom,
    titre: texte(ZONE, 'acte.titre', { n: rang + 1, nom }),
    seigneur: { id: fiche.seigneur, nom: texte(ZONE, `acte.${fiche.seigneur}.nom`), portrait: portraitDuSeigneur(fiche) },
    ville: fiche.ville,
    repliqueDite: etat().repliques.includes(fiche.id),
    etat: villeTombee(fiche.ville) ? 'fait' : rang === courant ? 'en_cours' : 'a_venir',
  };
}

// Le rang de l'acte courant : le premier dont la place forte tient encore (le dernier, quand tout est tombé).
function rangCourant() {
  const rang = fiches().findIndex((fiche) => !villeTombee(fiche.ville));
  return rang < 0 ? fiches().length - 1 : rang;
}

export function listeDesActes() {
  const courant = rangCourant();
  return fiches().map((fiche, rang) => acteDe(fiche, rang, courant));
}

export function acteEnCours() {
  return listeDesActes()[rangCourant()];
}

// Les trois phrases de la scène d'ouverture d'un acte.
export function phrasesDeLaScene(idActe) {
  return [1, 2, 3].map((n) => replique(`acte.${idActe}.scene.${n}`));
}

export function repliqueDuSeigneur(idActe) {
  return replique(`acte.${idActe}.replique`);
}

// L'acte dont la scène attend, ou null : l'acte courant, pas encore vu, dont la ville existe ; le premier acte s'ouvre
// quand sa contrée s'ouvre sur la carte.
export function sceneAMontrer() {
  const acte = acteEnCours();
  if (acte.etat === 'fait' || etat().vues.includes(acte.id) || !villeConnue(acte.ville)) return null;
  return acte.numero > 1 || villeOuverte(acte.ville) ? acte : null;
}

// Joue la scène : les phrases du mentor l'une après l'autre (Suite, puis D'accord).
export function jouerLaScene(acte) {
  etat().vues.push(acte.id);
  const phrases = phrasesDeLaScene(acte.id);
  let rang = 0;
  const suivante = () => {
    if (rang >= phrases.length) return fermerDialogue();
    const texteDit = phrases[rang];
    rang += 1;
    const derniere = rang >= phrases.length;
    afficherDialogue({
      ...mentor(),
      nom: acte.titre,
      texte: texteDit,
      boutons: [{ texte: replique(derniere ? 'bouton.daccord' : 'bouton.suite'), action: suivante }],
    });
  };
  suivante();
}

// La réplique du seigneur d'un acte, une seule fois ; faux si elle n'a pas pu passer (elle repassera au prochain siège).
export function jouerLaReplique(idActe) {
  const fiche = fiches().find((acte) => acte.id === idActe);
  if (!fiche || etat().repliques.includes(idActe) || guidageEnCours()) return false;
  etat().repliques.push(idActe);
  afficherDialogue({
    portrait: portraitDuSeigneur(fiche),
    nom: texte(ZONE, `acte.${fiche.seigneur}.nom`),
    texte: repliqueDuSeigneur(idActe),
    boutons: [{ texte: replique('acte.bouton.replique'), action: fermerDialogue }],
    place: 'haut',
  });
  return true;
}

// Au chargement : les actes dont la place forte est déjà tombée sont du passé, la scène et la réplique ne se rejouent pas.
function noterLePasse() {
  for (const fiche of fiches()) {
    if (!villeTombee(fiche.ville)) continue;
    if (!etat().vues.includes(fiche.id)) etat().vues.push(fiche.id);
    if (!etat().repliques.includes(fiche.id)) etat().repliques.push(fiche.id);
  }
}

// À appeler une fois (progression.js le fait en se chargeant).
export function brancherLesActes() {
  ecouter('partie_chargee', () => jeMene() && noterLePasse());
  ecouter('siege_commence', ({ ville }) => {
    const fiche = fiches().find((acte) => acte.ville === ville);
    if (fiche && jeMene()) jouerLaReplique(fiche.id);
  });
}
