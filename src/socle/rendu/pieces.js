// Le moule commun des intérieurs, côté données : une pièce est décrite dans les données du domaine du bâtiment
// (data/<zone>/equilibrage.json, clé interieurs), et chaque domaine déclare ici ce que font ses postes
// et ce qui vit dans ses pièces (clients, villageois). Ajouter un intérieur = ajouter des données.
//
// Pièce : { colonnes, lignes, sol, entree: { colonne, ligne }, attente?: { colonne, ligne }, postes: [{ id, type, colonne, ligne }] }.
// Pièce toute faite : un bâtiment de production n'écrit que « interieur »: "production" dans sa fiche ;
// son domaine déclare une fois son atelier (declarerAtelier) et les postes de production.js font le reste.
// Type de poste : { images: [chemins], image(contexte) → chemin, action(contexte) → { texte, possible, agir, auto } | null,
// signe(contexte) → vrai s'il y a quelque chose à y faire (facultatif), etat(contexte) → un mot qui choisit son image peinte
// (facultatif, mission Jorys 8 : postesPeints.js) }. auto : l'action simple (récolter, prendre, poser)
// se fait toute seule quand le personnage arrive au poste ; sans auto, un bouton l'attend au-dessus du poste. Sans signe,
// un poste voisin de la case d'attente bat quand un visiteur y attend.
// Vie d'une pièce : { images: [chemins], bonus() → texte | null, ouvrir(piece) → fermer }.
// contexte : { idBatiment, poste, pile }. piece : { idBatiment, entree, ajouterVisiteur(chemin) }.
// Textes (phase 7) : le nom d'un poste, poste.<type>.nom, et la consigne de la pièce, interieur.<idBatiment>.consigne
// (sinon interieur.<modèle>.consigne), sont cherchés dans les textes du domaine du bâtiment, puis dans ceux de socle/rendu.

import { lireDonnees, texte } from '../noyau/noyau.js';
import { ficheDuBatiment, niveauDuBatiment } from './batiments.js';

const types = new Map();
const vies = new Map();

export function declarerTypeDePoste(type, comportement) {
  types.set(type, comportement);
}

export function declarerVieDInterieur(idBatiment, vie) {
  vies.set(idBatiment, vie);
}

export function typeDePoste(type) {
  const comportement = types.get(type);
  if (!comportement) throw new Error(`type de poste non déclaré : ${type}`);
  return comportement;
}

export function vieDInterieur(idBatiment) {
  return vies.get(idBatiment) || null;
}

// Ce que le domaine d'un bâtiment de production sait faire dans la pièce toute faite « production » :
// zone → { aUneEntree(id), aRecolter(id), recolter(id), aApporter(id), apporter(id), travailler(id), bonus(id),
// manqueDeMatieres(id) (facultatif : vrai quand le bâtiment s'arrête faute de matières) }.
const ateliers = new Map();

export function declarerAtelier(zone, atelier) {
  ateliers.set(zone, atelier);
}

export function atelierDe(idBatiment) {
  const atelier = ateliers.get(ficheDuBatiment(idBatiment)?.zone);
  if (!atelier) throw new Error(`aucun atelier déclaré pour ${idBatiment}`);
  return atelier;
}

// La boucle tycoon d'une pièce (V4-J4, décision V4-3) : chaque poste produit seul, à un rythme écrit au-dessus de lui ;
// ce qu'il produit s'empile, on le ramasse en passant ; se tenir à un poste, c'est y travailler (boost). Le domaine d'un
// bâtiment la déclare : zone → { gainParMinute(id, idPoste?) → { ressource, parMinute, arret } | null,
// boosts(id) → [{ source, part, actif, reste?, texte }], pile(id, idPoste) → { ressource, nombre } | null, ramasser(id, idPoste),
// travailler(id, idPoste) → vrai si l'on travaille à ce poste, alimenter(id) (les matières viennent du stock),
// partDuTravail(id) → de 0 à 1 }. Sans boucle, la pièce reste comme avant (boucle.js ne dessine rien).
const boucles = new Map();

export function declarerBoucle(zone, boucle) {
  boucles.set(zone, boucle);
}

export function boucleDe(idBatiment) {
  return boucles.get(ficheDuBatiment(idBatiment)?.zone) || null;
}

// Une pièce toute faite (data/socle/rendu, clé modeles), sans les postes que ce bâtiment n'a pas.
// modele : son nom ; sans : les conditions (si) des postes qu'il n'a pas.
function pieceDuModele(idBatiment, modele) {
  const piece = lireDonnees('socle/rendu').modeles[modele];
  if (!piece) throw new Error(`pièce toute faite inconnue : ${modele}`);
  const garder = (poste) => !poste.si || (poste.si === 'entree' && atelierDe(idBatiment).aUneEntree(idBatiment));
  const sans = [...new Set(piece.postes.filter((poste) => !garder(poste)).map((poste) => poste.si))];
  return { ...piece, postes: piece.postes.filter(garder), modele, sans };
}

// La description de la pièce d'un bâtiment, ou null s'il n'a pas d'intérieur : la sienne (clé interieurs
// des données de son domaine), ou une pièce toute faite si sa fiche le demande (« interieur »: "production").
export function pieceDuBatiment(idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  if (!fiche) return null;
  const propre = lireDonnees(fiche.zone).interieurs?.[idBatiment];
  if (propre) return propre;
  return fiche.interieur ? pieceDuModele(idBatiment, fiche.interieur) : null;
}

// On peut entrer dans un bâtiment rénové qui a une pièce.
export function aUnInterieur(idBatiment) {
  return Boolean(pieceDuBatiment(idBatiment)) && niveauDuBatiment(idBatiment) > 0;
}

// Le premier de ces textes qui existe, cherché dans les textes du domaine du bâtiment, puis dans ceux de socle/rendu
// (les postes des pièces toutes faites) ; null s'il n'y en a aucun.
export function texteDeLaPiece(idBatiment, ...cles) {
  const zones = [ficheDuBatiment(idBatiment)?.zone, 'socle/rendu'].filter(Boolean);
  for (const cle of cles) {
    for (const zone of zones) {
      const trouve = texte(zone, cle);
      if (trouve !== cle) return trouve;
    }
  }
  return null;
}

// La consigne de la pièce, « quoi faire ici » : la sienne, ou celle de sa pièce toute faite (avec .sans_<condition>
// quand il lui manque des postes, comme un atelier qui ne prend pas de matières) ; null s'il n'y en a pas.
export function consigneDeLaPiece(idBatiment) {
  const piece = pieceDuBatiment(idBatiment);
  const duModele = piece?.modele ? [`interieur.${piece.modele}.consigne${piece.sans.map((si) => `.sans_${si}`).join('')}`] : [];
  return texteDeLaPiece(idBatiment, `interieur.${idBatiment}.consigne`, ...duModele);
}

// Toutes les images à charger pour cette pièce : ses postes et ceux qui y vivent.
export function imagesDeLaPiece(idBatiment) {
  const postes = pieceDuBatiment(idBatiment).postes.flatMap((poste) => typeDePoste(poste.type).images);
  return [...new Set([...postes, ...(vieDInterieur(idBatiment)?.images || [])])];
}

// ----- Les postes qui s'achètent (V1, mission Romain R2 : les cases à prix) -----
// Une pièce peut lister aAcheter : [{ poste (id d'un de ses postes), prix (or), niveau (du bâtiment qui ouvre la dalle) }].
// Tant qu'il n'est pas acheté, ce poste n'est pas posé : sa case porte sa dalle, si le bâtiment a le niveau demandé.
// Le domaine du bâtiment déclare ses achats : zone → { estAchete(idBatiment, idPoste), verse(idBatiment, idPoste) → or déjà
// versé, verser(idBatiment, idPoste, montant) → promesse de l'or vraiment pris (le poste est acheté quand tout est versé) }.
const achats = new Map();

export function declarerAchats(zone, achat) {
  achats.set(zone, achat);
}

function achatsDe(idBatiment) {
  return achats.get(ficheDuBatiment(idBatiment)?.zone) || null;
}

function estAchete(idBatiment, idPoste) {
  const achat = achatsDe(idBatiment);
  return !achat || achat.estAchete(idBatiment, idPoste);
}

// Les postes posés dans la pièce : tous, sauf ceux qui attendent d'être achetés.
export function postesPoses(idBatiment) {
  const piece = pieceDuBatiment(idBatiment);
  const enAttente = new Set((piece.aAcheter || []).filter((a) => !estAchete(idBatiment, a.poste)).map((a) => a.poste));
  return piece.postes.filter((poste) => !enAttente.has(poste.id));
}

// Les dalles ouvertes : les postes pas encore achetés dont le bâtiment a le niveau. { poste, prix, niveau, verse(), verser(n) }.
export function dallesOuvertes(idBatiment) {
  const piece = pieceDuBatiment(idBatiment);
  const achat = achatsDe(idBatiment);
  if (!achat) return [];
  const niveau = niveauDuBatiment(idBatiment);
  return (piece.aAcheter || [])
    .filter((a) => a.niveau <= niveau && !achat.estAchete(idBatiment, a.poste))
    .map((a) => ({
      ...a,
      poste: piece.postes.find((poste) => poste.id === a.poste),
      verse: () => achat.verse(idBatiment, a.poste),
      verser: (montant) => achat.verser(idBatiment, a.poste, montant),
      achete: () => achat.estAchete(idBatiment, a.poste),
    }));
}
