// La progression vue par les autres zones : tous les noms de docs/contrats.md, section socle/progression.
// On importe toujours depuis ce fichier, jamais depuis les autres fichiers du dossier :
//   import { objectifEnCours } from '../socle/progression/progression.js';
// Charger ce fichier branche les carnets sur les événements du jeu et déclare le panneau des quêtes.
// L'état est etat.socle.progression : { carnet, serie, route, quetes, calendrier, saison, tutoriel, premieres,
// accelerateursPromis, rang, devoiles, pages, actes, renommee, couronnement, defi } (devoiles : V1, mission B2, devoilement.js ; rang : B1, rang.js ; pages et actes : B3, pages.js et actes.js ; renommee, couronnement et defi : B5, renommee.js, couronnement.js et defisDeRoi.js ; premieres et accelerateursPromis : phase 8, mission Jorys 1). Le nom du royaume est dans le
// noyau (nommerLeRoyaume, nomDuRoyaume) ; une ancienne partie peut encore avoir royaume { nom } ici, que le noyau relit.
// Phase 8 (mission Jorys 6) : l'onglet Histoire (le carnet en chapitres, en premier dans le panneau des quêtes), le bandeau
// qui l'ouvre, les fenêtres de fin de chapitre et du calendrier (fenetres.js), les récompenses en accélérateurs.
// Phase 9 (mission Jorys 9-1, partie commune) : quêtes, carnet, calendrier, route et saison sont communs. Ils avancent là
// où la partie avance (en solo et chez le meneur : un suiveur ne compte rien) ; chaque récompense se prend par un geste
// déclaré (agir), une seule fois pour tous. Le tutoriel est celui du créateur (tutoriel.js), l'arrivée de ceux qui
// rejoignent est dans arrivee.js.

import { declarerPartieNeuve, lireDonnees, texte } from '../noyau/noyau.js';
import { brancherCarnets, carnetNeuf, migrerLeCarnet, objectifEnCours as objectifDuCarnet } from './carnets.js';
import { brancherLeRang, butDuRang, rangNeuf } from './rang.js';
import { brancherLaRenommee, renommeeNeuve } from './renommee.js';
import { brancherLeCouronnement, couronnementNeuf, estCouronne, migrerLeCouronnement } from './couronnement.js';
import { brancherLesDefis, butDuDefi, defiNeuf } from './defisDeRoi.js';
import { actesNeufs, brancherLesActes, migrerLesActes } from './actes.js';
import { brancherLesPages, migrerLesPages, pagesNeuves } from './pages.js';
import { routeNeuve } from './route.js';
import { quetesNeuves } from './quetes.js';
import { brancherLeQuotidien, calendrierNeuf } from './quotidien.js';
import { serieVide } from './serie.js';
import { brancherLesSaisons, joursRestantsDeLaSaison, paliersDeLaSaison, pointsDeSaison, saisonNeuve } from './saisons.js';
import { brancherLeTutoriel, migrerLeTutoriel, tutorielDUneAnciennePartie, tutorielNeuf } from './tutoriel.js';
import { brancherLesPremieresFois, premieresNeuves } from './premieresFois.js';
import { brancherLAide } from './aide.js';
import { brancherLAttente } from './attente.js';
import './panneauQuetes.js';
import './ongletDuJour.js';
import { brancherLeBandeau } from './ongletHistoire.js';
import './ongletSaison.js';
import './ongletSucces.js';
import { brancherLesSucces, succesNeufs } from './succes.js';
import { brancherLesTrouvailles, trouvaillesNeuves } from './trouvailles.js';
import { brancherLeColporteur, colporteurNeuf } from './colporteur.js';
import { brancherLaDynastie, dynastie, dynastieNeuve } from './dynastie.js';
import { brancherLesTrophees } from './trophees.js';
import { brancherLesFenetres } from './fenetres.js';
import { brancherLArrivee } from './arrivee.js';
import { brancherLeDevoilement, devoilesNeufs, toutDevoile } from './devoilement.js';
import { brancherLePlacementDuGuidage } from './placementDuGuidage.js';

export { evenementsDuCarnet, declarerOrigineDeLaRecompense, chapitresDuCarnet } from './carnets.js';
export { rangDuJoueur, rangSuivant, contreesLiberees } from './rang.js';
export { renommee, gagnerDeLaRenommee } from './renommee.js';
export { estCouronne } from './couronnement.js';
export { defiDuRoi, reclamerLeDefi } from './defisDeRoi.js';
export { bannieresDuJoueur } from './fenetreDeSaison.js';
export { listeDesPages, pagesTrouvees, bonusDesPages } from './pages.js';
export { listeDesActes, acteEnCours, jouerLaReplique } from './actes.js';
export { ouvrirLHistoire } from './ongletHistoire.js';
export { lotEnIcones, barreDeProgression } from './cartes.js';
export { montrer } from './montrer.js';
export { mentor, tutorielEnCours, tutorielIci, tutorielGuide, guidageEnCours, etapeDuTutoriel, passerLeTutoriel, rejouerLeTutoriel } from './tutoriel.js';
export { conseilsDuMoment } from './conseils.js';
export { estDevoile, systemesDeLInterface } from './devoilement.js';
export { ouvrirLAide } from './aide.js';
export { paliersDeLaRoute, paliersPrets, reclamerPalier, prochainPalier } from './route.js';
export { listeDesSucces, succesPrets, reclamerLeSucces, recordsDuRoyaume } from './succes.js';
export { quetesPretes } from './quetes.js';
export { calendrierPret, joursDuCalendrier, reclamerCalendrier, reclamerQueteDuJour, changerQueteDuJour, bonusDuJour } from './quotidien.js';
export { NOM_DU_PANNEAU } from './panneauQuetes.js';
export { numeroDeLaSaison, factionDeLaSaison, joursRestantsDeLaSaison, pointsDeSaison, paliersDeLaSaison, paliersDeSaisonPrets, reclamerPalierDeSaison } from './saisons.js';

const ZONE = 'socle/progression';

// Le but du bandeau du haut : l'objectif du carnet, et quand il n'y en a plus, le défi de roi (B5) ou le prochain pas vers
// le rang suivant (B1). Un Roi a toujours quelque chose à viser (V2, mission S) : son défi, puis sa dynastie à fonder,
// puis le prochain palier de la saison, et quand tout est pris, tenir jusqu'à la saison suivante.
export function objectifEnCours() {
  return objectifDuCarnet() ?? butDuDefi() ?? butDuRegne() ?? butDuRang();
}

function butDuRegne() {
  if (!estCouronne()) return null;
  const icone = lireDonnees(ZONE).carnets.icone;
  const forme = { chapitre: null, titreDuChapitre: '', recompense: {}, icone };
  if (dynastie().etat === 'pret') {
    return { ...forme, id: 'dynastie', texte: texte(ZONE, 'regne.but.dynastie'), note: texte(ZONE, 'regne.note.dynastie'), avancee: 0, cible: 1, recompense: dynastie().suivante.lot ?? {}, montrer: { fenetre: 'trophees' } };
  }
  const montrer = { fenetre: 'quetes', onglet: 'saison' };
  const palier = paliersDeLaSaison().find((p) => p.etat !== 'recu');
  if (palier) {
    return { ...forme, id: 'saison', texte: texte(ZONE, 'regne.but.saison', { n: palier.rang + 1 }), note: texte(ZONE, 'regne.note.saison'), avancee: Math.min(palier.points, pointsDeSaison()), cible: palier.points, recompense: palier.recompense ?? {}, montrer };
  }
  const jours = lireDonnees(ZONE).saisons.joursParSaison;
  return { ...forme, id: 'saison_suivante', texte: texte(ZONE, 'regne.but.attente', { n: joursRestantsDeLaSaison() }), note: texte(ZONE, 'regne.note.attente'), avancee: jours - joursRestantsDeLaSaison(), cible: jours, montrer };
}

function partieNeuve() {
  return { succes: succesNeufs(), trouvailles: trouvaillesNeuves(), colporteur: colporteurNeuf(), dynastie: dynastieNeuve(), carnet: carnetNeuf(), serie: serieVide(), route: routeNeuve(), quetes: quetesNeuves(), calendrier: calendrierNeuf(), saison: saisonNeuve(), tutoriel: tutorielNeuf(), premieres: premieresNeuves(), accelerateursPromis: {}, rang: rangNeuf(), devoiles: devoilesNeufs(), pages: pagesNeuves(), actes: actesNeufs(), renommee: renommeeNeuve(), couronnement: couronnementNeuf(), defi: defiNeuf() };
}

// Sauvegarde : complète une ancienne partie avec ce qui lui manque (par exemple carnet.vus, ajouté après coup).
// Phase 7 (mission Jorys 1) : une partie d'avant le tutoriel l'a « fini » : il lui sera proposé une fois, jamais imposé.
// Phase 8 (mission Jorys 1) : une partie arrêtée sur une étape qui a changé de forme reprend à la suivante (sans forme
// notée, la partie est d'avant ce changement) ; une partie d'avant les premières rencontres n'a pas de bulle pour les
// ressources qu'elle connaît déjà (aCompleter, relu au chargement).
// Phase 8 (mission Jorys 6) : le carnet a une forme (chapitres réécrits) ; d'une autre forme, il reprend au début des
// nouveaux chapitres avec ses vus et rattrape au chargement ce qu'elle a déjà fait (migrerLeCarnet) ; le calendrier reçoit
// fenetreLe (-1).
// V1 (mission B2) : une partie d'avant le dévoilement (sans devoiles) a tout de dévoilé, elle ne rejoue rien.
// V1 (mission B3) : une partie d'avant les pages reçoit des listes vides ; pages.js et actes.js rattrapent au chargement.
// V1 (mission B5) : une partie d'avant la renommée la reçoit au chargement (renommee.js, une seule fois, d'après ce qu'elle a déjà
// fait) ; elle reçoit aussi un couronnement et un défi à faire (une partie déjà Roi est couronnée au chargement).
export function migrer(partieAncienne = {}) {
  const neuve = partieNeuve();
  const tutoriel = partieAncienne.tutoriel ? migrerLeTutoriel({ ...neuve.tutoriel, forme: undefined, ...partieAncienne.tutoriel }) : tutorielDUneAnciennePartie();
  const premieres = partieAncienne.premieres ? { ...neuve.premieres, ...partieAncienne.premieres } : { ...neuve.premieres, aCompleter: true };
  return { ...neuve, ...partieAncienne, premieres, accelerateursPromis: { ...partieAncienne.accelerateursPromis }, rang: { ...neuve.rang, ...partieAncienne.rang }, carnet: migrerLeCarnet(partieAncienne.carnet), serie: { ...neuve.serie, ...partieAncienne.serie }, route: { ...neuve.route, ...partieAncienne.route }, quetes: { ...neuve.quetes, ...partieAncienne.quetes }, calendrier: { ...neuve.calendrier, ...partieAncienne.calendrier }, saison: { ...neuve.saison, ...partieAncienne.saison }, tutoriel, devoiles: partieAncienne.devoiles ?? toutDevoile(), pages: migrerLesPages(partieAncienne.pages), actes: migrerLesActes(partieAncienne.actes), renommee: { ...neuve.renommee, ...partieAncienne.renommee }, couronnement: migrerLeCouronnement(partieAncienne.couronnement), defi: { ...neuve.defi, ...partieAncienne.defi } };
}

declarerPartieNeuve(ZONE, partieNeuve);
brancherCarnets();
brancherLeQuotidien();
brancherLesSaisons();
brancherLesSucces();
brancherLesTrouvailles();
brancherLeColporteur();
brancherLaDynastie();
brancherLesTrophees();
brancherLeTutoriel();
brancherLesPremieresFois();
brancherLAide();
brancherLAttente();
brancherLeBandeau();
brancherLeRang();
brancherLaRenommee();
brancherLeCouronnement();
brancherLesDefis();
brancherLesPages();
brancherLesActes();
brancherLesFenetres();
brancherLArrivee();
brancherLeDevoilement();
brancherLePlacementDuGuidage();
