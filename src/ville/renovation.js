// Rénovation d'une ruine (phase 6, mission Paulin 4 ; V4-J1, décision V4-1) : une ruine (bâtiment au niveau 0) se retape
// en une seule fois : un bouton « Retaper », un paiement (le coût du niveau 1), un chantier (la durée du niveau 1) vers le
// niveau 1, que son domaine fait avancer avec le moteur de chantier de socle/economie et finit par le chemin habituel
// (le domaine émet batiment_ameliore, que suivent le carnet, les sons, les conseils et la révélation).
// Une ancienne partie a pu payer une ou deux des trois étapes d'avant (nettoyer, retaper, ajouter) : son chantier en
// cours finit tel quel (au niveau 0), puis « Retaper » propose le reste (la part non payée, data/ville, clé
// renovation.anciennesEtapes), en une fois. Rien de perdu, rien payé deux fois.
// Chaque bâtiment sorti de ruine rapporte des gemmes, et chaque zone (quartier) dont tous les bâtiments révélés sont
// rénovés aussi ; une seule fois chacun. Les verrous (grille du manoir, zone libérée) restent ceux des domaines.
// Ce fichier n'importe ni le tycoon ni la guerre : leurs domaines lui passent l'état de leur bâtiment (ameliorer), et
// la révélation est lue dans le module de la guerre, déclaré à domaines.js.
// État : etat.ville.renovation = { idBatiment: étapes payées (forme d'avant V4 : 1 à 3 ; le chantier « Retaper » écrit
// le nombre des anciennes étapes, tout est payé) } ;
// etat.ville.gemmesDeRenovation = { batiments: { id: true }, zones: { id: true } } (gemmes déjà données).
// Événements émis : chantier_lance (au lancement), batiment_renove, zone_renovee.

import { ecouter, emettre, lireDonnees, partieDe, texte } from '../socle/noyau/noyau.js';
import { GEMME, coutDuNiveau, dureeDuNiveau, encaisser, payer, peutPayer } from '../socle/economie/economie.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { ficheDe, niveauDe, nomDe, toutesLesFiches } from './batiments.js';
import { domaine } from './domaines.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).renovation;
}

function etapesPayees() {
  return partieDe(ZONE).renovation;
}

function gemmesDejaDonnees() {
  return partieDe(ZONE).gemmesDeRenovation;
}

// Partie neuve : rien de payé, aucune gemme donnée.
export function renovationDeDepart() {
  return { renovation: {}, gemmesDeRenovation: { batiments: {}, zones: {} } };
}

// Ancienne partie (D18) : ce qui a déjà un niveau reste tel quel (rénové, donc libéré) et aucune ruine ne revient ;
// les étapes déjà payées d'une ruine restent (partQuiReste les lit). Pas de gemmes pour ce qui était rénové avant :
// seules les rénovations finies à partir de maintenant en donnent.
// Relancée à chaque chargement, elle ne change plus rien une fois faite.
export function migrerLaRenovation(partieAncienne = {}) {
  const dejaDonnees = partieAncienne.gemmesDeRenovation;
  return {
    renovation: { ...partieAncienne.renovation },
    gemmesDeRenovation: { batiments: { ...dejaDonnees?.batiments }, zones: { ...dejaDonnees?.zones } },
  };
}

// L'état d'un bâtiment dans son domaine ({ niveau, chantier }), à lire seulement ; null s'il n'existe pas.
function etatDuBatiment(idBatiment) {
  const fiche = ficheDe(idBatiment);
  return fiche ? partieDe(fiche.zone)?.batiments?.[idBatiment] ?? null : null;
}

// La part d'un lot { idRessource: nombre } : chaque quantité arrondie, sans les ressources qui tombent à zéro.
function partDuLot(lot, part) {
  return Object.fromEntries(Object.entries(lot).map(([id, n]) => [id, Math.round(n * part)]).filter(([, n]) => n > 0));
}

// La part du niveau 1 qui reste à payer : tout, sauf pour une ancienne partie qui a payé des étapes d'avant (leurs parts).
function partQuiReste(idBatiment) {
  const payees = etapesPayees()[idBatiment] || 0;
  const payee = reglages().anciennesEtapes.slice(0, payees).reduce((somme, part) => somme + part, 0);
  return Math.max(0, 1 - payee);
}

// La rénovation d'une ruine : { etape: 'retaper', cout, duree (secondes de jeu) }, le reste à payer pour une ancienne
// partie ; null pour un bâtiment qui n'est pas en ruine.
export function etapeDeRenovation(idBatiment) {
  const batiment = etatDuBatiment(idBatiment);
  if (!batiment || batiment.niveau > 0) return null;
  const fiche = ficheDe(idBatiment);
  const part = batiment.chantier?.niveau > 0 ? 1 : partQuiReste(idBatiment);
  return { etape: 'retaper', cout: partDuLot(coutDuNiveau(fiche, 1), part), duree: Math.round(dureeDuNiveau(fiche, 1) * part) };
}

// Pourquoi la rénovation ne peut pas être lancée : 'chantier' (un chantier travaille encore), 'cout', ou null.
// Les domaines la demandent pour une ruine, après leurs verrous (grille du manoir, zone).
export function raisonDeLaRenovation(idBatiment) {
  const etape = etapeDeRenovation(idBatiment);
  if (!etape) return null;
  if (etatDuBatiment(idBatiment).chantier) return 'chantier';
  return peutPayer(etape.cout) ? null : 'cout';
}

// Ce que montrent les actions d'un bâtiment et ses fenêtres (infosDuBatiment d'un domaine), avec la rénovation : pour
// une ruine, le coût et la durée qui restent et renovation { etape } ; sinon renovation vaut null.
export function avecLaRenovation(infos) {
  const etape = etapeDeRenovation(infos.id);
  if (!etape) return { ...infos, renovation: null };
  return { ...infos, cout: etape.cout, duree: etape.duree, renovation: { etape: etape.etape } };
}

// Retape une ruine : la paie, ouvre son chantier vers le niveau 1 et le dit. batiment : l'état du bâtiment
// ({ niveau, chantier }), que son domaine passe depuis son ameliorer, après ses verrous ; sans lui, la demande passe par
// ameliorer(id) du domaine. Renvoie faux, sans rien changer, si c'est impossible.
export function renover(idBatiment, batiment = null) {
  const etape = etapeDeRenovation(idBatiment);
  if (!etape) return false;
  if (!batiment) return Boolean(domaine(ficheDe(idBatiment).zone)?.ameliorer(idBatiment));
  if (raisonDeLaRenovation(idBatiment) || !payer(etape.cout)) return false;
  const niveau = batiment.niveau + 1;
  batiment.chantier = { niveau, duree: etape.duree, reste: etape.duree };
  etapesPayees()[idBatiment] = reglages().anciennesEtapes.length;
  emettre('chantier_lance', { id: idBatiment, niveau, duree: etape.duree });
  return true;
}

// Vrai si tous les bâtiments révélés de la zone (son quartier) sont sortis de ruine.
function zoneRenovee(zone) {
  const estRevele = domaine('guerre')?.estRevele ?? (() => true);
  return toutesLesFiches().filter((fiche) => fiche.quartier === zone && estRevele(fiche.id)).every((fiche) => niveauDe(fiche.id) > 0);
}

// Les gemmes entrent dans le stock (elles s'envolent vers leur compteur) et un message dit pourquoi.
function donnerDesGemmes(nombre, cle, variables) {
  if (nombre <= 0) return;
  encaisser({ [GEMME]: nombre });
  afficherMessage(ZONE, cle, { ...variables, n: nombre });
}

// Un bâtiment sort de ruine (niveau 1) : ses gemmes, puis celles de sa zone si elle est toute rénovée.
function apresUneAmelioration({ id, niveau }) {
  const fiche = ficheDe(id);
  if (niveau !== 1 || !fiche || gemmesDejaDonnees().batiments[id]) return;
  const { gemmes } = reglages();
  gemmesDejaDonnees().batiments[id] = true;
  donnerDesGemmes(gemmes.batiment, 'renovation.gemmes.batiment', { batiment: nomDe(id) });
  emettre('batiment_renove', { id });
  if (!fiche.quartier || gemmesDejaDonnees().zones[fiche.quartier] || !zoneRenovee(fiche.quartier)) return;
  gemmesDejaDonnees().zones[fiche.quartier] = true;
  donnerDesGemmes(gemmes.zone, 'renovation.gemmes.zone', { zone: texte(ZONE, `quartier.${fiche.quartier}.nom`) });
  emettre('zone_renovee', { zone: fiche.quartier });
}

export function brancherLaRenovation() {
  ecouter('batiment_ameliore', apresUneAmelioration);
}
