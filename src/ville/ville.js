// La ville vue par les autres zones : tous les noms de docs/contrats.md, section ville.
// On importe toujours depuis ce fichier, jamais depuis les autres fichiers du dossier :
//   import { estDebloque, villageoisAffectes } from '../ville/ville.js';
// Charger ce fichier branche la ville sur l'horloge. L'état est etat.ville :
// { batiments: { id: { niveau, chantier } }, villageois: { liste, prochaineArrivee }, bonheur, demandes, gerants, herosALaTaverne,
// gouverneurs: { idVille: { gerant } ou { joueur } }, renovation, gemmesDeRenovation (rénovation en étapes, renovation.js) }.
// Le manoir joue le rôle de mairie : son niveau débloque les bâtiments (grille, data/ville), et il ne monte
// que si les autres bâtiments ont le niveau demandé. Les logements accueillent les villageois.

import { declarerPartieNeuve, emettre, gesteCommun, lireDonnees, partieDe, surChaqueTic, texte } from '../socle/noyau/noyau.js';
import { avancerChantier, coutDuNiveau, dureeDuNiveau, lancerChantier, nomDeRessource, payer, peutPayer, quantite, raisonDuRefus } from '../socle/economie/economie.js';
import { ficheDe, niveauDe, niveauxDesBatiments, nomDe, toutesLesFiches } from './batiments.js';
import { batimentsDebloques, conditionsManquantes, niveauDuQuartier as niveauDuQuartierSelonLaGrille, toutesLesConditions } from './manoir.js';
import { avancerLesVillageois, villageoisDeDepart, migrerLesVillageois, recevoirLesVillageois, logesDesLogements } from './villageois.js';
import { avancerLeBonheur, bonheurDeDepart, bonheurPermetLesArrivees, decalerLeBonheur, feterLaLiberation } from './bonheur.js';
import { avancerLesDemandes, demandesDeDepart } from './demandes.js';
import { avancerLesGerants, efficacite as efficaciteDuGerant, gerantsDeDepart, migrerLesGerants } from './gerants.js';
import { brancherLesGouverneurs, gouverneursDeDepart } from './gouverneurs.js';
import { declarerDomaine as declarerLeDomaine, domaine } from './domaines.js';
import { brancherLesHerosAuTravail, herosAuTravailDeDepart, migrerLesHerosAuTravail } from './herosAuTravail.js';
import { avancerLaTaverne } from './taverne.js';
import { avancerLeRecrutement, declarerLeVerrouDesHeros, herosALaTaverneDeDepart, recrutementOuvert } from './herosALaTaverne.js';
import { avancerLesCoffres, brancherLesCoffres, coffresDeDepart, coffresOuverts, migrerLesCoffres } from './coffres.js';
import { PANNEAU_DES_HABITANTS, PANNEAU_DES_HEROS, PANNEAU_DU_MANOIR, declarerTriche, ouvrirPanneau } from '../socle/interface/interface.js';
import { aUnePiece, nettoyerALaMain, poserBulle, retirerBulle } from '../socle/rendu/rendu.js';
import { benir, raisonDeNePasBenir } from './temple.js';
import { raisonDeNePasSoigner, soigner } from './hopital.js';
import { ecouter, pseudoConnecte } from '../socle/noyau/noyau.js';
import { manoirParVote } from './village.js';
import { actionAccelerer, brancherLesGemmesDeLaVille, finirEnGemmes } from './gemmesDeLaVille.js';
import { migrerLesPlaces } from './places.js';
import { brancherLesDecorations, decorationsDeDepart, migrerLesDecorations } from './decorations.js';
import { avecLaRenovation, brancherLaRenovation, etapeDeRenovation, migrerLaRenovation, raisonDeLaRenovation, renovationDeDepart, renoverUneEtape } from './renovation.js';

export { batimentsDebloques, conditionsManquantes, titreAuNiveau } from './manoir.js';
export {
  population, capaciteDeLogement, prochaineArrivee, batimentsAvecMetier, metierDe, placesDeTravail,
  villageoisAffectes, villageoisSansMetier, peutAffecter, affecter, liberer, logementsPleins,
  aptitudeDuMetier, facteurDuVillageois, travailDesVillageois, listeDesVillageois, villageoisEnAttente, aptitudeDuVillage,
  villageoisParId, meilleurDisponible, changerDeMetier,
} from './villageois.js';
export { nomDuVillageois, apparenceDuVillageois } from './personnes.js';
export { listeDesAptitudes } from './aptitudes.js';
export { bonheur, cibleDuBonheur, termesDeLaCible, facteurDeBonheur, bonheurPermetLesArrivees, ceQuiManqueAuBonheur } from './bonheur.js';
export { demandeEnCours } from './demandes.js';
export {
  herosPosteA, posteDuHeros, metierDuHeros, metierDeHerosDuBatiment, herosPostables, travailDuHeros, travailDuHerosPoste, posterUnHeros, retirerLeHeros, raisonDeNePasPoster, placesDeHeros,
} from './herosAuTravail.js';
export {
  emplacementsDeGerant, gerantsEmbauches, candidats, secondesAvantNouveauxCandidats, gerantsPayes, salaireParHeure,
  efficacite, raisonDeNePasEmbaucher, embaucher, renvoyer, gerantsSurLesPlaces, rattraperLAbsence, relancerParUnePub,
  consignesDuCapitaine, changerConsigne,
} from './gerants.js';
export { soireeRestante, brancherLaTaverne } from './taverne.js';
export {
  gouverneursOuverts, villesAGouverner, gouverneurDe, villesSansGouverneur, raisonDeNePasGouverner, gouvernerSoiMeme, rendreLaVille, texteDuGouverneur,
} from './gouverneurs.js';
export { bonusEnSiege, facteurDeSoin, brancherLeTempleEtLHopital, benedictionDeLaNuit, ligneDeLaBenediction } from './temple.js';
export { rechargeDuSoin } from './hopital.js';
export { revenuDuBureau, bureauPret } from './manoir.js';
export { recrutementOuvert, herosCandidats, secondesAvantNouveauxHeros, recruterALaTaverne } from './herosALaTaverne.js';
export {
  raretesDesCoffres, coffresOuverts, coffresPossedes, clesPossedees, coffreEnAttente, dureeDAttente, chancesDuCoffre,
  ouverturesAvantLaGarantie, raisonDeNePasOuvrir, ouvrirUnCoffre, lancerLAttente, donnerUnCoffre,
} from './coffres.js';
export {
  rolesDuVillage, mesRoles, joueurDuRole, gerantEnPause, manoirParVote, votesOuverts, prendreLeRole, quitterLeRole,
  voterAuVillage, proposerLeManoir, brancherLeVillage,
} from './village.js';
export { PANNEAU_DES_GERANTS, PANNEAU_DU_MANOIR, PANNEAU_DES_HEROS } from '../socle/interface/interface.js';
export { etapeDeRenovation, raisonDeLaRenovation, avecLaRenovation, renoverUneEtape } from './renovation.js';
export { placeDe, occupantDe, quartierDe, peutBouger, placesDuQuartier, raisonDeNePasDeplacer, texteDeLaRaison, deplacer, remettreLesPlaces, copieDesPlaces, villeAmenagee } from './places.js';
export { listeDesDecorations, decorationPosee, placeDeLaDecoration, poserUneDecoration, rangerLaDecoration, remettreLesDecorations, copieDesDecorations, bonheurDesDecorations } from './decorations.js';

const ZONE = 'ville';
const MANOIR = 'manoir';

function grille() {
  return lireDonnees(ZONE).manoir.grille;
}

function ligneDeLaGrille(niveau) {
  return grille().find((ligne) => ligne.niveau === niveau) ?? null;
}

// Additionne deux lots { idRessource: nombre }.
function additionner(a, b) {
  const total = { ...a };
  for (const [id, n] of Object.entries(b)) total[id] = (total[id] || 0) + n;
  return total;
}

// Tout ce que coûte la montée du manoir à ce niveau : l'or de sa fiche et les ressources de la grille (bois, pierre).
function coutDuManoir(niveau) {
  return additionner(coutDuNiveau(ficheDeLaVille(MANOIR), niveau), ligneDeLaGrille(niveau)?.ressources ?? {});
}

// Les fiches des bâtiments de la ville (les clés qui commencent par « _ » sont des notes).
function fiches() {
  return Object.entries(lireDonnees(ZONE).batiments).filter(([cle]) => !cle.startsWith('_')).map(([, fiche]) => fiche);
}

function ficheDeLaVille(idBatiment) {
  const fiche = lireDonnees(ZONE).batiments[idBatiment];
  if (!fiche || idBatiment.startsWith('_')) throw new Error(`bâtiment inconnu de la ville : ${idBatiment}`);
  return fiche;
}

// Les gestes à la main du manoir, du temple et de l'hôpital (V3-PA6) : le dernier jour réel où le bureau a été ramassé,
// la bénédiction ({ jour, valeur }) et l'heure de jeu du prochain soin. Une ancienne partie les reçoit par migrer.
function gestesDeDepart() {
  return { bureauJour: null, benediction: null, soinPretA: 0 };
}

function partieNeuve() {
  const batiments = {};
  for (const fiche of fiches()) batiments[fiche.id] = { niveau: fiche.niveauDeDepart, chantier: null };
  return { batiments, villageois: villageoisDeDepart(), bonheur: bonheurDeDepart(), demandes: demandesDeDepart(), gerants: gerantsDeDepart(), herosALaTaverne: herosALaTaverneDeDepart(), coffres: coffresDeDepart(), herosAuTravail: herosAuTravailDeDepart(), gouverneurs: gouverneursDeDepart(), places: {}, decorations: decorationsDeDepart(), gestes: gestesDeDepart(), ...renovationDeDepart() };
}

// Sauvegarde : complète une ancienne partie avec ce qui lui manque. Une partie d'avant la phase 2 n'a ni logements
// ni villageois : les logements arrivent en ruine, et les villageois de départ s'installent. Le bonheur part de 50
// et les demandes commencent au début de la liste. Les villageois d'avant les aptitudes (phase 6) reçoivent les leurs.
// Les coffres de la taverne (V1) arrivent avec ceux du départ. Aucun héros n'y est posté en ville (V1, P4).
// La rénovation en étapes (phase 6) commence sans étape payée, sans rien changer aux niveaux (renovation.js).
export function migrer(partieAncienne = {}) {
  const neuve = partieNeuve();
  const batiments = {};
  for (const [id, neuf] of Object.entries(neuve.batiments)) batiments[id] = { ...neuf, ...partieAncienne.batiments?.[id] };
  const villageois = migrerLesVillageois(partieAncienne.villageois);
  const bonheur = { ...neuve.bonheur, ...partieAncienne.bonheur };
  const demandes = { ...neuve.demandes, ...partieAncienne.demandes };
  const gerants = migrerLesGerants(partieAncienne.gerants);
  const herosALaTaverne = { ...neuve.herosALaTaverne, ...partieAncienne.herosALaTaverne };
  const coffres = migrerLesCoffres(partieAncienne.coffres);
  const herosAuTravail = migrerLesHerosAuTravail(partieAncienne.herosAuTravail);
  // V3-PA8 : une partie d'avant l'aménagement n'a ni bâtiment déplacé ni décoration.
  const places = migrerLesPlaces(partieAncienne.places);
  const decorations = migrerLesDecorations(partieAncienne.decorations);
  const gestes = { ...neuve.gestes, ...partieAncienne.gestes };
  return { ...neuve, ...partieAncienne, batiments, villageois, bonheur, demandes, gerants, herosALaTaverne, coffres, herosAuTravail, places, decorations, gestes, ...migrerLaRenovation(partieAncienne) };
}

declarerPartieNeuve(ZONE, partieNeuve);

function etatDe(idBatiment) {
  return partieDe(ZONE).batiments[ficheDeLaVille(idBatiment).id];
}

// Le niveau du manoir qui débloque ce bâtiment, ou null s'il n'est dans aucune ligne de la grille.
export function niveauQuiDebloque(idBatiment) {
  return grille().find((ligne) => ligne.debloque.includes(idBatiment))?.niveau ?? null;
}

// Vrai si le niveau actuel du manoir débloque ce bâtiment (ou si la grille ne le cite pas).
export function estDebloque(idBatiment) {
  const niveau = niveauQuiDebloque(idBatiment);
  return niveau === null || niveauDe(MANOIR) >= niveau;
}

// Le niveau d'un quartier (economie, vie, militaire) : moyenne, arrondie vers le bas, de ses bâtiments déjà débloqués.
export function niveauDuQuartier(quartier) {
  return niveauDuQuartierSelonLaGrille(quartier, toutesLesFiches().filter((fiche) => fiche.id !== MANOIR), niveauxDesBatiments(), estDebloque);
}

// Le niveau de chaque quartier cité par la grille : { economie: 6, vie: 5, militaire: 7 }.
function niveauxDesQuartiers() {
  const quartiers = new Set(grille().flatMap((ligne) => Object.keys(ligne.quartiers || {})));
  return Object.fromEntries([...quartiers].map((quartier) => [quartier, niveauDuQuartier(quartier)]));
}

// Le manoir ne monte que si les autres bâtiments (et, aux niveaux 9 et 10, les quartiers) ont le niveau demandé par la grille.
function raisonPourLeManoir() {
  const { niveau } = etatDe(MANOIR);
  const manque = conditionsManquantes(grille(), niveau + 1, niveauxDesBatiments(), niveauxDesQuartiers());
  if (niveau < ficheDeLaVille(MANOIR).niveauMax && manque === null) return 'grille';
  if (manque?.length) return 'conditions';
  if (niveau < ficheDeLaVille(MANOIR).niveauMax && !etatDe(MANOIR).chantier && !peutPayer(coutDuManoir(niveau + 1))) return 'cout';
  return null;
}

// Pourquoi un bâtiment de la ville ne peut pas monter : 'verrouille' (le manoir ne le débloque pas encore),
// 'grille' et 'conditions' (manoir seulement), 'niveau_max', 'chantier', 'cout', ou null s'il le peut.
// Une ruine se juge sur son étape de rénovation en cours (renovation.js).
// Au village partagé à plusieurs, le manoir ne monte que par un vote (raison 'vote' quand tout le reste y est).
export function raisonDuBlocage(idBatiment = MANOIR) {
  const raison = raisonSansLeVote(idBatiment);
  return raison || (idBatiment === MANOIR && manoirParVote() ? 'vote' : null);
}

function raisonSansLeVote(idBatiment) {
  if (!estDebloque(idBatiment)) return 'verrouille';
  // Phase 7 (Jorys 2) : une ruine dans un quartier encore sous le brouillard, ou occupée, attend un combat (la guerre le dit).
  const zone = etatDe(idBatiment).niveau <= 0 ? domaine('guerre')?.raisonDeLaZone?.(idBatiment) : null;
  if (zone) return zone;
  const raison = idBatiment === MANOIR ? raisonPourLeManoir() : null;
  if (raison) return raison;
  if (etapeDeRenovation(idBatiment)) return raisonDeLaRenovation(idBatiment);
  return raisonDuRefus(ficheDeLaVille(idBatiment), etatDe(idBatiment));
}

// Lance l'amélioration d'un bâtiment de la ville, ou l'étape en cours de sa rénovation, sur ce téléphone. Renvoie faux si
// c'est impossible.
function ameliorerIci(idBatiment = MANOIR) {
  if (raisonDuBlocage(idBatiment)) return false;
  if (etapeDeRenovation(idBatiment)) return renoverUneEtape(idBatiment, etatDe(idBatiment));
  return lancer(idBatiment);
}

// Le vote du village pour le manoir est passé : le téléphone du maire qui l'a proposé fait les travaux.
function apresLeVote({ vote, adopte }) {
  if (!adopte || vote.sujet !== 'manoir' || vote.par !== pseudoConnecte()) return;
  if (vote.niveau !== etatDe(MANOIR).niveau + 1 || raisonSansLeVote(MANOIR)) return;
  lancer(MANOIR);
}

function lancer(idBatiment) {
  const etatDuBatiment = etatDe(idBatiment);
  // Le manoir paie d'abord les ressources de la grille ; le chantier paie ensuite l'or de sa fiche.
  if (idBatiment === MANOIR) payer(ligneDeLaGrille(etatDuBatiment.niveau + 1)?.ressources ?? {});
  lancerChantier(ficheDeLaVille(idBatiment), etatDuBatiment);
  const { niveau, duree } = etatDuBatiment.chantier;
  emettre('chantier_lance', { id: idBatiment, niveau, duree });
  return true;
}

// Une étape de rénovation finie laisse la ruine au niveau 0 : rien n'est encore amélioré.
function avancerLesChantiers(secondes) {
  for (const fiche of fiches()) {
    const etatDuBatiment = etatDe(fiche.id);
    if (avancerChantier(etatDuBatiment, secondes) && etatDuBatiment.niveau > 0) emettre('batiment_ameliore', { id: fiche.id, niveau: etatDuBatiment.niveau });
  }
}

// Au retour du joueur (phase 7, mission Paulin 3) : les chantiers avancent du temps de l'absence ; renvoie ceux qui
// ont fini, [{ id, niveau }] (niveau 0 : une étape de rénovation finie, la ruine attend la suivante).
export function rattraperLesChantiers(secondes) {
  const enCours = fiches().filter((fiche) => etatDe(fiche.id).chantier).map((fiche) => fiche.id);
  avancerLesChantiers(secondes);
  return enCours.filter((id) => !etatDe(id).chantier).map((id) => ({ id, niveau: etatDe(id).niveau }));
}

// Ce qu'un niveau du manoir débloque, en clair : les bâtiments qui existent déjà dans le jeu, et ce qui n'est pas
// un bâtiment mais a un texte (debloque.<id>, par exemple « les héros »).
function nouveautesDuNiveau(niveau) {
  const ligne = grille().find((candidate) => candidate.niveau === niveau);
  return (ligne?.debloque || []).map((id) => (ficheDe(id) ? nomDe(id) : texteDeNouveaute(id))).filter(Boolean);
}

function texteDeNouveaute(id) {
  const cle = `debloque.${id}`;
  const libelle = texte(ZONE, cle);
  return libelle === cle ? null : libelle;
}

// Ce qu'un niveau du manoir débloque : les nouveautés de la grille, et la place de gérant qu'il ouvre.
function ceQueDebloqueLeManoir(niveau) {
  const noms = nouveautesDuNiveau(niveau);
  if (lireDonnees(ZONE).gerants.emplacements.includes(niveau)) noms.push(texte(ZONE, 'manoir.effet.gerant', { n: 1 }));
  return noms;
}

// L'effet d'un niveau, en clair : « Débloque : Entrepôt » pour le manoir, « Loge 4 villageois » pour les logements.
function effetDuNiveau(idBatiment, niveau) {
  if (idBatiment === 'logements') return texte(ZONE, 'logements.effet', { n: logesDesLogements(niveau) });
  if (idBatiment === 'taverne') return texte(ZONE, 'taverne.effet', { n: Math.min(lireDonnees(ZONE).bonheur.taverneMax, ficheDeLaVille(idBatiment).bonheurParNiveau * niveau) });
  if (idBatiment === 'temple' || idBatiment === 'hopital') return effetDuTempleOuDeLHopital(idBatiment, niveau);
  const noms = ceQueDebloqueLeManoir(niveau);
  if (noms.length) return texte(ZONE, 'manoir.effet.debloque', { liste: noms.join(', ') });
  return texte(ZONE, niveau <= ficheDeLaVille(MANOIR).niveauDeDepart ? 'manoir.effet.depart' : 'manoir.effet.rien');
}

// « Bonheur +3 · défense +15 pendant les attaques », « Bonheur +2 · héros soignés 15 % plus vite ».
function effetDuTempleOuDeLHopital(idBatiment, niveau) {
  const fiche = ficheDeLaVille(idBatiment);
  const n = Math.min(lireDonnees(ZONE).bonheur[`${idBatiment}Max`], fiche.bonheurParNiveau * niveau);
  if (idBatiment === 'temple') return texte(ZONE, 'temple.effet', { n, d: fiche.defenseEnSiegeParNiveau * niveau });
  return texte(ZONE, 'hopital.effet', { n, p: Math.round(fiche.soinParNiveau * niveau * 100) });
}

// Le texte à montrer pour un bâtiment encore verrouillé : « Demande le manoir niveau 2 ».
export function texteDuVerrou(idBatiment) {
  return texte(ZONE, 'blocage.verrouille', { n: niveauQuiDebloque(idBatiment) });
}

function texteDuBlocage(idBatiment, raison, niveau) {
  if (!raison) return null;
  if (raison === 'verrouille') return texteDuVerrou(idBatiment);
  if (raison !== 'conditions') return texte(ZONE, `blocage.${raison}`);
  const liste = conditionsManquantes(grille(), niveau + 1, niveauxDesBatiments(), niveauxDesQuartiers())
    .map(({ id, quartier, niveauRequis }) => texte(ZONE, 'blocage.condition', { batiment: quartier ? texte(ZONE, `quartier.${quartier}.nom`) : nomDe(id), n: niveauRequis }))
    .join(', ');
  return texte(ZONE, 'blocage.conditions', { liste });
}

// Tout ce que montrent les actions d'un bâtiment et ses fenêtres (même forme que infosDuBatiment du tycoon,
// docs/contrats.md) ; pour une ruine, le coût et la durée de l'étape de rénovation en cours, et renovation { rang, total,
// etape }. Le manoir dit ce que son niveau suivant débloque (debloque, le même texte que son effet suivant).
export function infosDuBatiment(idBatiment = MANOIR) {
  const fiche = ficheDeLaVille(idBatiment);
  const { niveau, chantier } = etatDe(idBatiment);
  const raison = raisonDuBlocage(idBatiment);
  const plusHaut = niveau >= fiche.niveauMax || raison === 'grille';
  return avecLaRenovation({
    id: idBatiment,
    niveau,
    niveauMax: fiche.niveauMax,
    effet: niveau > 0 ? effetDuNiveau(idBatiment, niveau) : texte(ZONE, 'effet.ruine'),
    effetSuivant: plusHaut ? null : effetDuNiveau(idBatiment, niveau + 1),
    debloque: idBatiment === MANOIR && !plusHaut && ceQueDebloqueLeManoir(niveau + 1).length ? effetDuNiveau(MANOIR, niveau + 1) : null,
    cout: plusHaut ? null : (idBatiment === MANOIR ? coutDuManoir(niveau + 1) : coutDuNiveau(fiche, niveau + 1)),
    duree: plusHaut ? null : dureeDuNiveau(fiche, niveau + 1),
    chantier: chantier ? { ...chantier } : null,
    finir: finirEnGemmes(idBatiment),
    blocage: raison,
    texteDuBlocage: texteDuBlocage(idBatiment, raison, niveau),
    actions: actionsDuBatiment(idBatiment, plusHaut),
  });
}

// Un bouton propre au bâtiment qui ouvre un écran de l'interface : son icône vient des données (clé actions).
function action(id, panneau, donnees) {
  return { id, icone: lireDonnees(ZONE).actions.icones[id], texte: texte(ZONE, `action.${id}`), possible: true, raison: null, auTap: () => ouvrirPanneau(panneau, donnees) };
}

function texteDuCout(lot) {
  return Object.entries(lot).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Nettoyer à la main, comme au tycoon (E2, recommandation C) : sous une ruine de la ville qui a une pièce (la taverne) et
// dont l'étape en cours est « nettoyer », quand rien d'autre que le coût ne la bloque. On entre dans la pièce sale ;
// quand tout est propre, l'étape se fait par le chemin habituel (ameliorer : elle se paie) et finit tout de suite. null sinon.
function actionDeNettoyage(idBatiment) {
  const etape = etapeDeRenovation(idBatiment);
  const raison = raisonDuBlocage(idBatiment);
  if (etape?.etape !== 'nettoyer' || !aUnePiece(idBatiment) || (raison && raison !== 'cout')) return null;
  const pourquoi = raison ? texte(ZONE, 'action.raison.nettoyer.cout', { cout: texteDuCout(etape.cout) }) : null;
  const auTap = () => nettoyerALaMain(idBatiment, { rang: niveauQuiDebloque(idBatiment) ?? 1, finir: () => finirLeNettoyage.attendre(idBatiment) });
  return { id: 'nettoyer', icone: lireDonnees(ZONE).actions.icones.nettoyer, texte: texte(ZONE, 'action.nettoyer'), possible: !raison, raison: pourquoi, auTap };
}

// Tout est propre : l'étape « nettoyer » est lancée comme par son bouton, et son court chantier finit au tic suivant
// (mêmes événements). Renvoie faux si elle n'a pas pu être lancée (il manque de quoi payer).
function finirLeNettoyageIci(idBatiment) {
  if (!ameliorerIci(idBatiment)) return false;
  etatDe(idBatiment).chantier.reste = 0;
  return true;
}

// Les boutons propres au bâtiment, sous lui sur la ville (docs/contrats.md, socle/interface) : ce qui manque pour monter
// le manoir, les héros à recruter à la taverne, les habitants aux logements ; Accélérer en premier pendant un chantier (phase 8) ;
// Nettoyer à la main sous une ruine qui a une pièce.
function actionsDuBatiment(idBatiment, plusHaut) {
  return [
    actionAccelerer(idBatiment),
    actionDeNettoyage(idBatiment),
    idBatiment === MANOIR && !plusHaut && action('manque', PANNEAU_DU_MANOIR),
    // La salle des trophées (socle/progression, trophees.js), une fois le manoir rénové.
    idBatiment === MANOIR && etatDe(MANOIR).niveau > 0 && action('trophees', 'trophees'),
    idBatiment === 'taverne' && recrutementOuvert() && action('heros', PANNEAU_DES_HEROS),
    idBatiment === 'taverne' && coffresOuverts() && action('coffres', PANNEAU_DES_HEROS, { onglet: 'coffres' }),
    idBatiment === 'logements' && action('habitants', PANNEAU_DES_HABITANTS),
    idBatiment === 'temple' && actionDuGeste('temple', 'benir', benir, raisonDeNePasBenir),
    idBatiment === 'hopital' && actionDuGeste('hopital', 'soigner', soigner, raisonDeNePasSoigner),
  ].filter(Boolean);
}

// ----- Les gestes du temple et de l'hôpital (V3-PA6, P12) : un bouton sous le bâtiment, et une bulle quand c'est prêt -----

const GESTES = [
  { idBatiment: 'temple', faire: benir, raison: raisonDeNePasBenir, bulle: () => ficheDeLaVille('temple').benediction.bulle },
  { idBatiment: 'hopital', faire: soigner, raison: raisonDeNePasSoigner, bulle: () => ficheDeLaVille('hopital').soin.bulle },
];

// Le bouton d'un geste, sous un bâtiment rénové ; grisé avec sa raison quand il n'est pas prêt.
function actionDuGeste(idBatiment, id, faire, raison) {
  if (etatDe(idBatiment).niveau <= 0) return null;
  const pourquoi = raison();
  const auTap = () => { faire(); mettreAJourLesBullesDesGestes(); };
  return { id, icone: lireDonnees(ZONE).actions.icones[id], texte: texte(ZONE, `action.${id}`), possible: !pourquoi, raison: pourquoi, auTap };
}

// Sur la ville, temple et hôpital portent une bulle quand leur geste est prêt (comme une récolte) ; la toucher fait le geste.
function mettreAJourLesBullesDesGestes() {
  for (const { idBatiment, faire, raison, bulle } of GESTES) {
    if (raison()) retirerBulle(idBatiment);
    else poserBulle(idBatiment, bulle(), () => { faire(); mettreAJourLesBullesDesGestes(); });
  }
}

// Ce qu'il faut pour monter le manoir au niveau suivant, prêt à afficher (écran « ce qui manque ») :
// { niveauVise, conditions: [{ id, quartier (ou null), nom, requis, actuel, ok }], ressources: [{ id, requis, actuel, ok }], debloque, pret,
// chantier ({ reste } pendant les travaux, sinon null) },
// ou null si le niveau suivant n'est pas encore écrit dans la grille.
export function besoinsDuManoir() {
  const niveauVise = etatDe(MANOIR).niveau + 1;
  const ligne = ligneDeLaGrille(niveauVise);
  if (!ligne || niveauVise > ficheDeLaVille(MANOIR).niveauMax) return null;
  const conditions = toutesLesConditions(ligne, niveauxDesBatiments(), niveauxDesQuartiers()).map(({ id, quartier, niveauRequis: requis, niveauActuel: actuel }) => {
    const nom = quartier ? texte(ZONE, `quartier.${quartier}.nom`) : (ficheDe(id) ? nomDe(id) : id);
    return { id, quartier: quartier || null, nom, requis, actuel, ok: actuel >= requis };
  });
  const ressources = Object.entries(coutDuManoir(niveauVise)).map(([id, requis]) => {
    const actuel = Math.floor(quantite(id));
    return { id, requis, actuel, ok: actuel >= requis };
  });
  const chantier = etatDe(MANOIR).chantier ? { reste: etatDe(MANOIR).chantier.reste } : null;
  return { niveauVise, conditions, ressources, debloque: effetDuNiveau(MANOIR, niveauVise), pret: !raisonSansLeVote(MANOIR), parVote: manoirParVote(), chantier };
}

// Les bâtiments débloqués par le niveau actuel du manoir.
export function debloquesAujourdhui() {
  return batimentsDebloques(grille(), niveauDe(MANOIR));
}

// ----- Partie commune (phase 9, mission Paulin 9-2) : les gestes de la ville passent par agir (gesteCommun du noyau) -----
// En solo et chez le meneur, ils se jouent tout de suite, comme avant ; chez un suiveur, ils partent au meneur.

// Pourquoi ce bâtiment ne peut pas monter, en clair (le refus que voit le joueur dont l'action vient d'ailleurs).
function texteDuRefus(idBatiment = MANOIR) {
  return texteDuBlocage(idBatiment, raisonDuBlocage(idBatiment), etatDe(idBatiment).niveau);
}

const ameliorerLaVille = gesteCommun('ville.ameliorer', ameliorerIci, { unique: true, raison: texteDuRefus });
const finirLeNettoyage = gesteCommun('ville.finirLeNettoyage', finirLeNettoyageIci, { unique: true, raison: texteDuRefus });

// Lance l'amélioration d'un bâtiment de la ville, ou l'étape en cours de sa rénovation. Renvoie faux si c'est impossible
// (vrai chez un suiveur : la demande est partie au meneur).
export function ameliorer(idBatiment = MANOIR) {
  return ameliorerLaVille(idBatiment);
}

// Une demande des habitants n'est proposée que si son bâtiment peut être monté (V3-PA5, D2) : débloqué par le manoir,
// et hors du brouillard ou des ennemis tant qu'il est en ruine (la guerre le dit).
function demandePossible(idBatiment) {
  return estDebloque(idBatiment) && !(niveauDe(idBatiment) <= 0 && domaine('guerre')?.raisonDeLaZone?.(idBatiment));
}

function unTic(secondes) {
  avancerLesChantiers(secondes);
  avancerLeBonheur(secondes);
  avancerLesVillageois(secondes, bonheurPermetLesArrivees());
  avancerLesDemandes(secondes, demandePossible);
  avancerLesGerants(secondes);
  avancerLaTaverne(secondes);
  avancerLeRecrutement(secondes);
  avancerLesCoffres(secondes);
  mettreAJourLesBullesDesGestes();
}

// Triches de la ville (panneau de test, adresse avec ?debug=1) : faire monter ou descendre le bonheur.
function declarerLesTriches() {
  const pas = lireDonnees(ZONE).triches.bonheurPas;
  declarerTriche(ZONE, 'triche.bonheur.plus', () => decalerLeBonheur(pas), { n: pas });
  declarerTriche(ZONE, 'triche.bonheur.moins', () => decalerLeBonheur(-pas), { n: pas });
}

surChaqueTic(unTic);
brancherLesGouverneurs(efficaciteDuGerant);
declarerLesTriches();
declarerLeDomaine(ZONE, { infosDuBatiment, ameliorer });

// Le démarrage déclare les autres domaines ici (docs/contrats.md) ; quand c'est la guerre, ses héros postés en ville
// lui sont déclarés occupés (herosAuTravail.js).
export function declarerDomaine(zone, module) {
  declarerLeDomaine(zone, module);
  if (zone === 'guerre') brancherLesHerosAuTravail();
}
brancherLaRenovation();
brancherLesGemmesDeLaVille();
brancherLesCoffres(declarerTriche);
brancherLesDecorations(declarerTriche);
declarerLeVerrouDesHeros(() => estDebloque('heros'));
ecouter('vote_termine', apresLeVote);

// Un village libéré par la guerre (V1, missions A5 et Paulin 5) : ses villageois rentrent, et la ville fait la fête.
ecouter('village_libere', (donnees) => {
  recevoirLesVillageois(donnees);
  feterLaLiberation();
});
