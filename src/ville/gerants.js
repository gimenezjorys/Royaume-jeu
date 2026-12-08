// Les gérants (document §3.2, V1 §12.10) : recrutés à la taverne, ils font tourner la ville quand le joueur est ailleurs,
// à mi-vitesse du joueur (gerants.vitesse). Ils ne lancent jamais une amélioration ni une rénovation : le joueur décide.
// - l'intendant récolte la production ;
// - le trésorier remplit les commandes et met le surplus en vente ;
// - le capitaine (phase 3) attaque les camps selon les consignes du joueur ;
// - le général (phase 4) arme les héros au repos contre les factions que les armes contrent ;
// - le gouverneur (phase 5) gouverne une ville gardée de la guerre (gouverneurs.js) : un par ville, sans place de gérant.
// Chacun a une rareté, un trait et un salaire en or par heure de jeu ; non payé, il travaille à moitié.
// Question B3, ouverte, faite selon la recommandation A : chaque trait négatif vient avec un avantage.
// Les niveaux du manoir de la liste « emplacements » ouvrent chacun une place ; un seul gérant par type.
// Les candidats (V3-PA4) : trois de types différents, d'aucun type déjà embauché ; un candidat embauché n'est remplacé
// qu'au renouvellement suivant (ou tout de suite contre des gemmes, ou une pub choisie sur un portail).
// L'état est etat.ville.gerants : { embauches, candidats, prochainsCandidats, ordre, salaireDu, payes, numero, consignes }
// (ordre et consignes.reserve ne servent plus depuis la V1 ; gardés pour ne pas changer la forme de la sauvegarde).
// Chiffres et noms : data/ville/equilibrage.json, clé gerants.

import { emettre, gesteCommun, lireDonnees, montrerUnePub, partieDe, pubPossible, texte } from '../socle/noyau/noyau.js';
import { quantite, plafond, retirer } from '../socle/economie/economie.js';
import { ficheDe, niveauDe } from './batiments.js';
import { domaine } from './domaines.js';
import { recrutementOuvert } from './herosALaTaverne.js';
import { gerantEnPause } from './village.js';
import { confierAuGerant, gouverneursOuverts, oublierLeGerant, villesSansGouverneur } from './gouverneurs.js';

const ZONE = 'ville';
const SECONDES_PAR_HEURE = 3600;

function reglages() {
  return lireDonnees(ZONE).gerants;
}

function etat() {
  return partieDe(ZONE).gerants;
}

// Une ancienne partie : la consigne de durée des expéditions à minuteur (retirées par les routes) s'en va, le reste
// est gardé tel quel. Repasser ne change rien.
export function migrerLesGerants(anciens) {
  const gerants = { ...gerantsDeDepart(), ...anciens };
  const { duree, ...consignes } = { ...gerantsDeDepart().consignes, ...gerants.consignes };
  return { ...gerants, consignes };
}

export function gerantsDeDepart() {
  return { embauches: [], candidats: [], prochainsCandidats: 0, ordre: [], salaireDu: 0, payes: true, numero: 0, consignes: { ...lireDonnees(ZONE).gerants.capitaine.consignesDeDepart }, combatDuCapitaine: null };
}

// Tirage pondéré dans une liste d'objets qui ont un champ chance (ou au hasard s'ils n'en ont pas).
function tirer(liste) {
  const total = liste.reduce((somme, element) => somme + (element.chance ?? 1), 0);
  let reste = Math.random() * total;
  for (const element of liste) {
    reste -= element.chance ?? 1;
    if (reste <= 0) return element;
  }
  return liste[liste.length - 1];
}

// Le capitaine n'est proposé qu'une fois les héros débloqués, le général qu'une fois une défense débloquée :
// sans eux, ils n'auraient rien à faire.
function defensesDebloquees() {
  const guerre = domaine('guerre');
  return Boolean(guerre) && reglages().general.defenses.some((id) => guerre.infosDuBatiment(id).blocage !== 'verrouille');
}

function typesDisponibles() {
  return Object.entries(reglages().types)
    .filter(([, type]) => (!type.apresLesHeros || recrutementOuvert()) && (!type.apresLesDefenses || defensesDebloquees()))
    .filter(([, type]) => !type.apresLesVilles || (gouverneursOuverts() && villesSansGouverneur().length > 0))
    .map(([id]) => id);
}

// Les types proposés au renouvellement : disponibles, sans ceux déjà embauchés (un gouverneur par ville : il reste
// proposé tant qu'une ville en attend un).
function typesACandidater() {
  const embauches = new Set(gerantsSurLesPlaces().map((g) => g.type));
  return typesDisponibles().filter((id) => !embauches.has(id));
}

// Des types tous différents, au hasard, au plus n.
function typesAuHasard(n) {
  const reste = [...typesACandidater()];
  const choisis = [];
  while (reste.length && choisis.length < n) choisis.push(...reste.splice(Math.floor(Math.random() * reste.length), 1));
  return choisis;
}

function nouveauCandidat(type) {
  etat().numero += 1;
  return {
    id: `gerant${etat().numero}`,
    type,
    nom: tirer(reglages().noms.map((nom) => ({ nom }))).nom,
    rarete: tirer(reglages().raretes).id,
    trait: tirer(reglages().traits.filter((trait) => trait.types.includes(type))).id,
  };
}

function renouvelerLesCandidats() {
  etat().candidats = typesAuHasard(reglages().candidatsVisibles).map(nouveauCandidat);
  etat().prochainsCandidats = reglages().secondesEntreCandidats;
}

// De nouveaux candidats tout de suite, le compte à rebours repart (payé avant : gemmes ou pub). Faux sans place de gérant.
export function relancerLesCandidatsIci() {
  if (emplacementsDeGerant() <= 0) return false;
  renouvelerLesCandidats();
  return true;
}

function rarete(gerant) {
  return reglages().raretes.find((r) => r.id === gerant.rarete);
}

function trait(gerant) {
  return reglages().traits.find((t) => t.id === gerant.trait);
}

export function salaireParHeure(gerant) {
  return Math.round(rarete(gerant).salaireParHeure * trait(gerant).salaire);
}

// La vitesse de travail : mi-vitesse du joueur (vitesse) × rareté × trait, et la moitié s'il n'est pas payé.
export function efficacite(gerant) {
  const paye = etat().payes ? 1 : reglages().effetSiNonPaye;
  return reglages().vitesse * rarete(gerant).efficacite * trait(gerant).efficacite * paye;
}

function periode(gerant) {
  return reglages().types[gerant.type].periodeSecondes / efficacite(gerant);
}

// Places de gérant ouvertes par le niveau actuel du manoir.
export function emplacementsDeGerant() {
  return reglages().emplacements.filter((niveau) => niveauDe('manoir') >= niveau).length;
}

export function gerantsEmbauches() {
  return etat().embauches;
}

// Les gérants qui prennent une place (tous sauf les gouverneurs).
export function gerantsSurLesPlaces() {
  return etat().embauches.filter((g) => g.type !== 'gouverneur');
}

export function candidats() {
  return etat().candidats;
}

export function secondesAvantNouveauxCandidats() {
  return etat().prochainsCandidats;
}

export function gerantsPayes() {
  return etat().payes;
}

// Pourquoi on ne peut pas embaucher ce candidat : 'place', 'type', ou null si c'est possible.
export function raisonDeNePasEmbaucher(idCandidat) {
  const candidat = etat().candidats.find((c) => c.id === idCandidat);
  if (!candidat) return 'inconnu';
  if (candidat.type === 'gouverneur') return villesSansGouverneur().length ? null : 'ville';
  if (gerantsSurLesPlaces().length >= emplacementsDeGerant()) return 'place';
  if (etat().embauches.some((g) => g.type === candidat.type)) return 'type';
  return null;
}

function embaucherIci(idCandidat) {
  if (raisonDeNePasEmbaucher(idCandidat)) return false;
  const candidat = etat().candidats.find((c) => c.id === idCandidat);
  etat().candidats = etat().candidats.filter((c) => c.id !== idCandidat);
  etat().embauches.push({ ...candidat, prochaineAction: periode(candidat) });
  emettre('gerant_recrute', { id: candidat.id, type: candidat.type, nom: candidat.nom });
  if (candidat.type === 'gouverneur') confierAuGerant(candidat.id);
  return true;
}

// Le gérant s'en va, sans rien coûter ni rien faire perdre. Renvoie faux s'il n'était pas là.
function renvoyerIci(idGerant) {
  if (!etat().embauches.some((g) => g.id === idGerant)) return false;
  etat().embauches = etat().embauches.filter((g) => g.id !== idGerant);
  oublierLeGerant(idGerant);
  return true;
}

// L'intendant récolte tout ce qui est prêt.
function actionDeLIntendant(compte) {
  const tycoon = domaine('tycoon');
  for (const id of Object.keys(lireDonnees('tycoon').batiments).filter(ficheDe)) {
    if (Object.keys(tycoon.recoltePossible(id)).length && Object.keys(tycoon.recolter(id)).length) compte.recoltes += 1;
  }
}

// Le trésorier remplit une commande possible ; sinon il met en vente, en gardant de quoi nourrir les villageois.
function actionDuTresorier(compte, gerant) {
  const tycoon = domaine('tycoon');
  const orAvant = quantite('or');
  const commande = tycoon.commandesVisibles().find((c) => tycoon.peutRemplir(c.id));
  if (commande && tycoon.remplirCommande(commande.id)) compte.commandes += 1;
  else if (stockAuDessusDeLaReserve() && Object.keys(tycoon.mettreEnVente('magasin')).length) compte.ventes += 1;
  const gagne = quantite('or') - orAvant;
  const part = Math.floor(gagne * trait(gerant).part);
  if (part > 0 && retirer('or', part)) compte.garde += part;
  compte.or += gagne - Math.max(0, part);
}

function stockAuDessusDeLaReserve() {
  const ble = quantite('ble');
  return ble > plafond('ble') * reglages().partDuStockAGarder;
}

// ----- Capitaine -----

export function consignesDuCapitaine() {
  return etat().consignes;
}

// Les valeurs permises d'une consigne du capitaine.
function valeursDeLaConsigne(nom) {
  const { prudences } = reglages().capitaine;
  return { camps: [true, false], prudence: Object.keys(prudences) }[nom] ?? [];
}

// Change une consigne : camps (vrai ou faux), prudence (id d'une prudence).
function changerConsigneIci(nom, valeur) {
  if (!valeursDeLaConsigne(nom).includes(valeur)) return false;
  etat().consignes = { ...etat().consignes, [nom]: valeur };
  return true;
}

function prudence() {
  return reglages().capitaine.prudences[etat().consignes.prudence];
}

// Les membres libres les plus forts, autant qu'une équipe peut en compter.
function meilleureEquipe(guerre) {
  const max = lireDonnees('guerre').expeditions.membresMax;
  return [...guerre.membresLibres()].sort((a, b) => guerre.forceDuMembre(b) - guerre.forceDuMembre(a)).slice(0, max);
}

// Un combat lancé par le capitaine et terminé est oublié pour qu'un autre puisse commencer.
function oublierSonCombat(guerre) {
  const combat = guerre.combatEnCours();
  if (combat?.issue && etat().combatDuCapitaine === combat.etape) {
    guerre.oublierLeCombat();
    etat().combatDuCapitaine = null;
  }
}

// La prochaine étape est un camp et l'équipe est assez forte contre lui, croissance comprise (forceDuCamp) : il l'attaque
// (combat auto : compétences et ultimes partent tout seuls ; la guerre fait le reste).
function attaquerLeCamp(guerre, equipe, compte) {
  const numero = guerre.etapesFranchies() + 1;
  const etape = guerre.etapeNumero(numero);
  if (!etat().consignes.camps || etape?.type !== 'camp' || guerre.raisonDeNePasAttaquer(numero, equipe)) return false;
  if (guerre.forceDeLEquipe(equipe) < guerre.forceDuCamp(numero) * prudence().forceDemandee) return false;
  if (!guerre.commencerCombat(numero, equipe, { auto: true })) return false;
  etat().combatDuCapitaine = numero;
  compte.combats += 1;
  return true;
}

// Le capitaine attaque le prochain camp quand l'équipe est assez forte (les expéditions à minuteur n'existent plus
// depuis les routes, V1 mission A7 ; les routes se jouent à la main : décision du 30 nov. 2026).
// Hors ligne, il n'attaque pas : un combat se joue en temps de jeu.
function actionDuCapitaine(compte, gerant, horsLigne = false) {
  const guerre = domaine('guerre');
  if (!guerre) return;
  oublierSonCombat(guerre);
  const equipe = meilleureEquipe(guerre);
  if (!equipe.length) return;
  if (!horsLigne) attaquerLeCamp(guerre, equipe, compte);
}

// ----- Général -----

// La consigne du général : la réserve d'or qu'il ne dépense jamais (une ancienne partie prend celle de départ).
// Contre une faction que les armes du forgeron contrent, il arme les héros au repos qui n'ont pas d'arme.
function armerLesHeros(guerre, compte) {
  const armes = guerre.equipementsConnus().filter((fiche) => fiche.emplacement === 'arme');
  const armesAvant = compte.armes;
  for (const uid of guerre.membresLibres()) {
    const heros = guerre.herosDe(uid);
    if (!heros || heros.equipement.arme) continue;
    const arme = armes.find((fiche) => !guerre.raisonDeNePasEquiper(uid, fiche.id));
    if (arme && guerre.equiper(uid, arme.id)) compte.armes += 1;
  }
  return compte.armes > armesAvant;
}

// Quand une attaque est annoncée (ou en cours), il arme les héros contre les factions que les armes contrent.
function actionDuGeneral(compte, gerant, horsLigne = false) {
  const guerre = domaine('guerre');
  const attaque = guerre && !horsLigne ? guerre.attaqueAnnoncee() || guerre.attaqueEnCours() : null;
  if (attaque && reglages().general.armerContre.includes(attaque.faction)) armerLesHeros(guerre, compte);
}

// Le gouverneur n'agit pas à son rythme : sa ville rapporte chaque nouveau jour (gouverneurs.js).
const ACTIONS = { intendant: actionDeLIntendant, tresorier: actionDuTresorier, capitaine: actionDuCapitaine, general: actionDuGeneral, gouverneur: () => {} };

export function compteVide() {
  return { recoltes: 0, commandes: 0, ventes: 0, or: 0, garde: 0, combats: 0, armes: 0 };
}

export function agir(gerant, compte = compteVide(), horsLigne = false) {
  if (domaine('tycoon')) ACTIONS[gerant.type](compte, gerant, horsLigne);
  return compte;
}

// Les salaires s'accumulent et se paient en pièces entières. S'il manque de l'or, les gérants ne sont pas payés
// (ils travaillent à moitié) : la dette n'est pas gardée, rien d'autre n'est perdu. quiEstPaye : quels gérants comptent.
export function payerLesSalaires(secondes, quiEstPaye = () => true) {
  const du = etat().embauches.filter(quiEstPaye).reduce((total, g) => total + salaireParHeure(g), 0) * secondes / SECONDES_PAR_HEURE;
  etat().salaireDu += du;
  const aPayer = Math.floor(etat().salaireDu);
  if (aPayer <= 0) return 0;
  etat().salaireDu -= aPayer;
  const payes = retirer('or', aPayer);
  if (!payes && etat().payes) emettre('gerants_non_payes', {});
  etat().payes = payes;
  return payes ? aPayer : 0;
}

// Un tic : les candidats se renouvellent à leur heure (une liste vidée par les embauches attend : D6), les salaires
// courent, chaque gérant agit à son rythme.
export function avancerLesGerants(secondes) {
  if (emplacementsDeGerant() > 0) {
    etat().prochainsCandidats -= secondes;
    if (etat().prochainsCandidats <= 0) renouvelerLesCandidats();
  }
  payerLesSalaires(secondes);
  for (const gerant of etat().embauches) {
    gerant.prochaineAction -= secondes;
    if (gerant.prochaineAction > 0) continue;
    gerant.prochaineAction = periode(gerant);
    // Au village partagé, un joueur présent qui tient le rôle de ce gérant fait son travail à sa place.
    if (!gerantEnPause(gerant.type)) agir(gerant);
  }
}

// Le travail des gérants pendant une absence, en un coup, pour le rapport au retour.
// Une action par période, plafonnée ; les salaires de l'absence sont payés d'abord, à ceux qui travaillent hors ligne
// (capitaine et général n'y font rien : horsLigne faux dans leur type, D16).
export function rattraperLAbsence(secondesAbsent) {
  const secondes = Math.min(secondesAbsent, reglages().heuresHorsLigneMax * SECONDES_PAR_HEURE);
  const salaires = payerLesSalaires(secondes, (g) => reglages().types[g.type].horsLigne !== false);
  const lignes = etat().embauches.map((gerant) => {
    const tours = Math.min(reglages().actionsHorsLigneMax, Math.floor(secondes / periode(gerant)));
    const compte = compteVide();
    for (let i = 0; i < tours; i += 1) agir(gerant, compte, true);
    return { id: gerant.id, nom: gerant.nom, type: gerant.type, ...compte };
  });
  return { secondes, salaires, payes: etat().payes, lignes };
}

// ----- Partie commune (phase 9, mission Paulin 9-2) : les choix du joueur sont des gestes (gesteCommun du noyau), joués
// chez le meneur ; chez un suiveur, ils partent au meneur. -----

const gestes = {
  embaucher: gesteCommun('ville.embaucher', embaucherIci, { unique: true, raison: (id) => texte(ZONE, `gerant.refus.${raisonDeNePasEmbaucher(id) ?? 'inconnu'}`) }),
  renvoyer: gesteCommun('ville.renvoyerLeGerant', renvoyerIci, { unique: true, raison: () => texte(ZONE, 'gerant.refus.parti') }),
  consigne: gesteCommun('ville.consigneDuCapitaine', changerConsigneIci),
  relancer: gesteCommun('ville.relancerLesCandidats', relancerLesCandidatsIci),
};

// Nouveaux candidats contre une pub choisie (portails seulement, décision 17). Renvoie vrai si la pub a été vue.
export async function relancerParUnePub() {
  if (!pubPossible() || emplacementsDeGerant() <= 0) return false;
  if (!await montrerUnePub('rewarded')) return false;
  return Boolean(gestes.relancer());
}

// Embauche le candidat. Renvoie faux si c'est impossible (raisonDeNePasEmbaucher).
export function embaucher(idCandidat) {
  return gestes.embaucher(idCandidat);
}

export function renvoyer(idGerant) {
  return gestes.renvoyer(idGerant);
}

export function changerConsigne(nom, valeur) {
  return gestes.consigne(nom, valeur);
}
