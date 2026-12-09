// Le royaume se dévoile peu à peu (phase 7, mission Jorys 2 ; docs/archives/missions/phase7/jorys-2-revelation.md).
// Au départ, seuls quelques emplacements sont révélés (le manoir, la ferme, le magasin) ; le reste est sous le brouillard.
// Un emplacement est révélé si :
//   - il est révélé au départ (données, clé revelation.revelesAuDepart) ;
//   - le manoir a atteint le niveau qui le débloque (grille du manoir, data/ville) ;
//   - il a déjà un niveau (ancienne partie : rien de ce qu'elle voyait ne disparaît) ;
//   - l'histoire l'a révélé (tutoriel : revelerParLHistoire).
// Phase 8 (mission Jorys 5) : dans une partie qui commence par l'histoire (etat.guerre.histoire), les emplacements de
// cachesParLHistoire (la ferme, le magasin, le tableau des commandes) restent cachés tant que l'histoire ne les a pas
// révélés, même avec un niveau.
// Un objet de la carte (tableau des commandes, poteau de la carte…) suit le bâtiment qui lui sert (clé revelation.objets).
// Révélé ne veut pas dire libre : un emplacement révélé dans un quartier encore sous les ennemis est « gardé » (zones.js) ;
// un combat libère le quartier. Ce fichier écrit seulement les règles ; le dessin du brouillard est dans socle/rendu.
// État : etat.guerre.revelation = { reveles: { id: true }, grille } (ce que l'histoire a révélé, ou ce que l'ancienne grille
// du manoir montrait : le reste se déduit ; grille : la forme de la grille du manoir que la partie a rattrapée).
// Événement émis : emplacement_revele (id, cause : 'manoir' ou 'histoire').

import { ecouter, emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { ficheDuBatiment, niveauDuBatiment } from '../socle/rendu/rendu.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { estDebloque, niveauQuiDebloque } from '../ville/ville.js';
import { ZONE, donnees, partie } from './etat.js';
import { sousLeBrouillard } from './zones.js';

const MANOIR = 'manoir';

function reglages() {
  return donnees().revelation;
}

function etat() {
  const p = partie();
  if (!p.revelation) p.revelation = { reveles: {} };
  if (p.revelation.grille !== reglages().grille) rattraperLaGrilleDAvant(p.revelation);
  return p.revelation;
}

// V4-J7 : la grille du manoir a changé de forme (data/ville). Une partie d'une autre forme garde révélé ce que l'ancienne
// grille lui montrait déjà à son niveau du manoir (revelation.ouverturesDAvant) : rien ne se recache. Une partie neuve
// (manoir au plus bas) prend la forme sans rien révéler.
function rattraperLaGrilleDAvant(revelation) {
  const { grille, ouverturesDAvant = {} } = reglages();
  const niveau = niveauDuBatiment(MANOIR);
  for (const [id, avant] of Object.entries(ouverturesDAvant)) if (niveau >= avant) revelation.reveles[id] = true;
  revelation.grille = grille;
}

// Les ids des emplacements de la carte, dans les deux dispositions (portrait et paysage) : un id n'apparaît qu'une fois.
function idsDesEmplacements() {
  const ville = lireDonnees('socle/rendu').ville;
  const listes = [ville.emplacements, ville.paysage?.emplacements].filter(Array.isArray);
  return [...new Set(listes.flat().map((emplacement) => emplacement.id).filter(Boolean))];
}

// Le bâtiment qu'un objet de la carte suit, ou null.
function batimentDeLObjet(idObjet) {
  return reglages().objets[idObjet] ?? null;
}

// Vrai si un bâtiment est révélé par le manoir, par son niveau, par l'histoire ou dès le départ.
function batimentRevele(idBatiment) {
  if (reglages().revelesAuDepart.includes(idBatiment) || etat().reveles[idBatiment]) return true;
  if (!ficheDuBatiment(idBatiment)) return false;
  return niveauDuBatiment(idBatiment) > 0 || estDebloque(idBatiment);
}

// Vrai si l'histoire cache encore cet emplacement (partie neuve, avant la libération du manoir).
function cacheParLHistoire(idEmplacement) {
  return partie().histoire === true && (reglages().cachesParLHistoire || []).includes(idEmplacement) && !etat().reveles[idEmplacement];
}

// Vrai si l'emplacement (bâtiment ou objet de la carte) est révélé.
export function estRevele(idEmplacement) {
  if (cacheParLHistoire(idEmplacement)) return false;
  if (reglages().revelesAuDepart.includes(idEmplacement) || etat().reveles[idEmplacement]) return true;
  const suivi = batimentDeLObjet(idEmplacement);
  return suivi ? batimentRevele(suivi) : batimentRevele(idEmplacement);
}

// Les emplacements révélés, dans l'ordre des données.
export function emplacementsReveles() {
  return idsDesEmplacements().filter(estRevele);
}

// Vrai si l'emplacement est révélé mais dans un quartier encore tenu par les ennemis : il faut le libérer par un combat.
export function estGarde(idEmplacement) {
  return estRevele(idEmplacement) && Boolean(ficheDuBatiment(idEmplacement)) && sousLeBrouillard(idEmplacement);
}

// Le terrain qui sort du brouillard autour d'un emplacement révélé, en cases (pour le dessin).
export function rayonDeRevelation() {
  return reglages().rayonCases;
}

// L'histoire (tutoriel) révèle un emplacement avant que le manoir ne le débloque. Renvoie faux s'il l'était déjà.
export function revelerParLHistoire(idEmplacement) {
  if (estRevele(idEmplacement)) return false;
  etat().reveles[idEmplacement] = true;
  emettre('emplacement_revele', { id: idEmplacement, cause: 'histoire' });
  return true;
}

// Révèle tout ce que l'histoire cache encore (le tutoriel passé avant la fin de l'histoire : rien ne reste caché).
export function revelerCeQueCacheLHistoire() {
  for (const id of reglages().cachesParLHistoire || []) revelerParLHistoire(id);
}

function nomDuBatiment(idBatiment) {
  return texte(ficheDuBatiment(idBatiment).zone, `batiment.${idBatiment}.nom`);
}

// Le manoir vient de monter : les emplacements que ce niveau débloque sortent du brouillard (ceux qui ne l'étaient pas déjà
// par l'histoire), puis les objets de la carte qui les suivent. Un message les nomme.
function apresLeManoir({ id }) {
  if (id !== MANOIR) return;
  const niveau = niveauDuBatiment(MANOIR);
  const nouveaux = idsDesEmplacements().filter((idEmplacement) => {
    const batiment = batimentDeLObjet(idEmplacement) ?? idEmplacement;
    return niveauQuiDebloque(batiment) === niveau && !etat().reveles[idEmplacement] && !reglages().revelesAuDepart.includes(idEmplacement);
  });
  for (const idEmplacement of nouveaux) emettre('emplacement_revele', { id: idEmplacement, cause: 'manoir' });
  const noms = nouveaux.filter((idEmplacement) => ficheDuBatiment(idEmplacement)).map(nomDuBatiment);
  if (noms.length) afficherMessage(ZONE, 'revelation.manoir', { liste: noms.join(', ') });
}

export function brancherLaRevelation() {
  ecouter('batiment_ameliore', apresLeManoir);
}
