// Les fenêtres que la progression ouvre d'elle-même (phase 8, mission Jorys 6), avec le modèle de fenêtre de l'interface :
// - la fin d'un chapitre du carnet : « Chapitre terminé ! », ce qu'il a débloqué, ses récompenses (déjà données à la fin
//   du chapitre, carnets.js), le titre du suivant, un son existant ;
// - une page du journal du grand-père trouvée (V1, mission B3) : sa phrase et son bonus pour toujours ;
// - le couronnement (V1, mission B5) : la scène du mentor, puis la fenêtre « Tu es Roi » avec le butin du roi ;
// - la récompense du calendrier (P29) au premier lancement d'un nouveau jour réel : les 7 cases, celle du jour qui brille,
//   « Récupérer ». Une seule fois par jour (calendrier.fenetreLe), jamais au lancement d'une partie neuve ;
// - la fin d'une saison, puis la saison qui arrive (V3, mission JB3 ; fenetreDeSaison.js).
// Elles attendent leur moment : aucune fenêtre ouverte (« Pendant ton absence » passe d'abord), aucune étape guidée du
// tutoriel, aucune boîte du mentor, ni attaque ni combat en cours, ni scène de révélation ; et jamais avant que le joueur
// soit entré dans la partie (la partie chargée derrière la page d'accueil attend : partie_chargee). Le moment est relu
// en temps réel (l'horloge du jeu s'arrête pendant la fenêtre d'absence). Réglages : data/socle/progression, clés fenetres et carnets.sonDeFin.

import { ecouter, jeMene, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { creer, declarerPanneau, dialogueOuvert, fermerPanneau, ouvrirPanneau, panneauOuvert, surTap } from '../interface/interface.js';
import { celebrer, imageDe, jouerSon } from '../effets/effets.js';
import { revelationEnCours } from '../rendu/rendu.js';
import { attaqueEnCours, combatEnCours } from '../../guerre/guerre.js';
import { adresse, chargerLeStyleDesQuetes, lotEnIcones } from './cartes.js';
import { chapitresAMontrer, chapitresDuCarnet, prendreUnChapitreAMontrer } from './carnets.js';
import { casesDuCalendrier } from './ongletDuJour.js';
import { phraseDuPasse } from './ongletHistoire.js';
import { fenetreDuCalendrierAOuvrir, noterLaFenetreDuCalendrier, reclamerCalendrier } from './quotidien.js';
import { guidageEnCours } from './tutoriel.js';
import { feteEnAttente, prendreUneFete } from './rang.js';
import { pageEnAttente, phraseDuBonus, prendreUnePage } from './pages.js';
import { jouerLaScene, sceneAMontrer } from './actes.js';
import { declarerLesFenetresDeSaison, montrerUneAnnonceDeSaison } from './fenetreDeSaison.js';
import { annonceDeSaison } from './saisons.js';
import { couronnementAMontrer, jouerLaSceneDuCouronnement, lotDuCouronnement, noterLaFenetreDuCouronnement } from './couronnement.js';

const ZONE = 'socle/progression';
const FIN_DE_CHAPITRE = 'fin_de_chapitre';
const CALENDRIER = 'calendrier_du_jour';
const FETE_DU_RANG = 'fete_du_rang';
const PAGE_DU_JOURNAL = 'page_du_journal';
const COURONNEMENT = 'couronnement';
const MS_PAR_SECONDE = 1000;

function reglages() {
  return lireDonnees(ZONE).fenetres;
}

let calendrierAProposer = false;
let dansLaPartie = false; // le joueur a quitté la page d'accueil : la partie a démarré (partie_chargee)

// Vrai quand rien d'autre ne demande l'attention du joueur.
function momentLibre() {
  return dansLaPartie && !panneauOuvert() && !dialogueOuvert() && !guidageEnCours() && !attaqueEnCours() && !combatEnCours() && !revelationEnCours();
}

function ouvrir(nom, donnees) {
  chargerLeStyleDesQuetes();
  ouvrirPanneau(nom, donnees, { taille: reglages().taille });
}

// Le bouton qui ferme la fenêtre (data-reponse : la fermer autrement revient à le toucher).
function boutonDeReponse(contenu, action, signal) {
  const bouton = creer('button.bouton.fenetre-progression-bouton', { type: 'button', 'data-reponse': '', texte: contenu });
  surTap(bouton, action, signal);
  return bouton;
}

// ----- Fin de chapitre -----

function monterLaFinDeChapitre({ chapitre, suivant }, signal) {
  jouerSon(lireDonnees(ZONE).carnets.sonDeFin);
  return creer('section.fin-de-chapitre', { 'data-chapitre': chapitre.id }, [
    creer('h2', { texte: texte(ZONE, 'fin_de_chapitre.titre') }),
    creer('p.fin-de-chapitre-nom', { texte: chapitre.titre }),
    creer('p.histoire-debloque', { texte: phraseDuPasse(chapitre.deblocages) }),
    creer('h3.jour-titre', { texte: texte(ZONE, 'fin_de_chapitre.recompenses') }),
    creer('div.fin-de-chapitre-lot', {}, [lotEnIcones(chapitre.recompense)]),
    suivant ? creer('p.histoire-suivant', { texte: texte(ZONE, 'fin_de_chapitre.suivant', { titre: suivant }) }) : null,
    boutonDeReponse(texte(ZONE, 'fin_de_chapitre.continuer'), () => fermerPanneau(FIN_DE_CHAPITRE), signal),
  ]);
}

function montrerUneFinDeChapitre(chapitre = prendreUnChapitreAMontrer()) {
  if (!chapitre) return;
  const titreSuivant = lireDonnees(ZONE).carnets.chapitres[chapitre.rang + 1];
  ouvrir(FIN_DE_CHAPITRE, { chapitre, suivant: titreSuivant ? texte(ZONE, `carnet.${titreSuivant.id}.titre`) : null });
}

// ----- Fête d'un rang -----

// Le blason du rang : l'image du registre (rang-<id>) ; sans elle, un écusson dessiné en CSS avec le numéro du rang.
function blasonDuRang(fete) {
  const chemin = imageDe(`rang-${fete.id}`);
  if (chemin) return creer('img.fete-blason', { src: adresse(chemin), alt: fete.nom });
  return creer('div.fete-ecusson', { 'data-rang': fete.numero }, [creer('span', { texte: String(fete.numero + 1) })]);
}

function monterLaFeteDuRang(fete, signal) {
  return creer('section.fete-du-rang', { 'data-rang': fete.id }, [
    blasonDuRang(fete),
    creer('h2', { texte: texte(ZONE, 'rang.fete.titre', { rang: fete.nom }) }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'rang.fete.phrase') }),
    Object.keys(fete.lot).length ? creer('h3.jour-titre', { texte: texte(ZONE, 'rang.fete.recompenses') }) : null,
    Object.keys(fete.lot).length ? creer('div.fin-de-chapitre-lot', {}, [lotEnIcones(fete.lot)]) : null,
    boutonDeReponse(texte(ZONE, 'rang.fete.continuer'), () => fermerPanneau(FETE_DU_RANG), signal),
  ]);
}

// ----- Une page du journal -----

// L'image de la page (registre d'images) ; sans elle, un parchemin dessiné en CSS.
function imageDeLaPage() {
  const chemin = imageDe(lireDonnees(ZONE).pagesDuJournal.image);
  return chemin ? creer('img.page-image', { src: adresse(chemin), alt: '' }) : creer('div.page-parchemin');
}

function monterLaPageDuJournal(page, signal) {
  jouerSon(lireDonnees(ZONE).pagesDuJournal.son);
  return creer('section.page-du-journal', { 'data-page': page.id }, [
    imageDeLaPage(),
    creer('h2', { texte: texte(ZONE, 'page.fenetre.titre') }),
    creer('p.page-phrase', { texte: `« ${page.texte} »` }),
    creer('p.page-bonus', {}, [creer('span', { texte: texte(ZONE, 'page.fenetre.pour_toujours') }), creer('strong', { texte: phraseDuBonus(page.bonus) })]),
    boutonDeReponse(texte(ZONE, 'page.fenetre.continuer'), () => fermerPanneau(PAGE_DU_JOURNAL), signal),
  ]);
}

function montrerUnePage() {
  const page = prendreUnePage();
  if (page) ouvrir(PAGE_DU_JOURNAL, page);
}

// ----- Le couronnement -----

// La couronne du registre d'images (planche couronnement) ; sans elle, le blason du rang Roi (B1), puis un écusson à la couronne.
function imageDuCouronnement() {
  const { image, rang } = lireDonnees(ZONE).couronnement;
  const chemin = imageDe(image);
  const trone = imageDe(lireDonnees(ZONE).couronnement.trone);
  // V2 FIN : la couronne posée au-dessus du trône (planche couronnement), quand les deux sont au registre.
  if (chemin && trone) {
    return creer('div.couronnement-scene', {}, [
      creer('img.couronnement-trone', { src: adresse(trone), alt: '' }),
      creer('img.couronnement-image', { src: adresse(chemin), alt: '' }),
    ]);
  }
  if (chemin) return creer('img.couronnement-image', { src: adresse(chemin), alt: '' });
  if (imageDe(`rang-${rang}`)) return blasonDuRang({ id: rang, nom: texte(ZONE, `rang.${rang}.nom`) });
  return creer('div.fete-ecusson', {}, [creer('span', { texte: texte(ZONE, 'couronnement.ecusson') })]);
}

// Le règne qui commence, avec la médaille de renommée (planche couronnement) devant la phrase quand elle est au registre.
function ligneDuRegne() {
  const medaille = imageDe(lireDonnees(ZONE).couronnement.medaille);
  return creer('p.quetes-explication.couronnement-regne', {}, [
    medaille ? creer('img.couronnement-medaille', { src: adresse(medaille), alt: '' }) : null,
    creer('span', { texte: texte(ZONE, 'couronnement.regne') }),
  ]);
}

function monterLeCouronnement(donnees, signal) {
  return creer('section.couronnement', {}, [
    imageDuCouronnement(),
    creer('h2', { texte: texte(ZONE, 'couronnement.titre') }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'couronnement.phrase') }),
    creer('div.fin-de-chapitre-lot', {}, [lotEnIcones(lotDuCouronnement())]),
    ligneDuRegne(),
    boutonDeReponse(texte(ZONE, 'couronnement.continuer'), () => fermerPanneau(COURONNEMENT), signal),
  ]);
}

// La scène, puis la fenêtre avec sa célébration (éclat, fanfare, vibration).
function jouerLeCouronnement() {
  jouerLaSceneDuCouronnement(() => {
    noterLaFenetreDuCouronnement();
    celebrer('couronnement');
    ouvrir(COURONNEMENT, {});
  });
}

// ----- Calendrier du jour -----

function monterLeCalendrier(donnees, signal) {
  const { liste } = casesDuCalendrier();
  const recuperer = () => {
    reclamerCalendrier();
    fermerPanneau(CALENDRIER);
  };
  return creer('section.fenetre-calendrier', { style: `--lueur: ${reglages().lueurMs}ms` }, [
    creer('h2', { texte: texte(ZONE, 'fenetre_du_calendrier.titre') }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'fenetre_du_calendrier.explication') }),
    liste,
    boutonDeReponse(texte(ZONE, 'fenetre_du_calendrier.recuperer'), recuperer, signal),
  ]);
}

function montrerLeCalendrier() {
  calendrierAProposer = false;
  if (!fenetreDuCalendrierAOuvrir()) return;
  noterLaFenetreDuCalendrier();
  ouvrir(CALENDRIER, {});
}

// ----- Chez un suiveur d'une partie commune (phase 9) -----
// Le carnet avance chez le meneur ; ici, la fin d'un chapitre se voit quand le chapitre en cours de l'état reçu avance
// (une fois sur ce téléphone, sans toucher à la liste commune des chapitres à montrer).

let chapitreVu = null;
const finsAMontrerIci = [];

function suivreLesChapitresRecus() {
  const rang = partieDe('socle/progression').carnet.chapitre;
  if (chapitreVu !== null && rang > chapitreVu) {
    const chapitres = chapitresDuCarnet();
    for (let fini = chapitreVu; fini < rang; fini += 1) if (chapitres[fini]) finsAMontrerIci.push(chapitres[fini]);
  }
  chapitreVu = rang;
}

// ----- Le bon moment -----

function verifierLeMoment() {
  if (!jeMene()) suivreLesChapitresRecus();
  else chapitreVu = null;
  if (!momentLibre()) return;
  if (!jeMene() && finsAMontrerIci.length) return montrerUneFinDeChapitre(finsAMontrerIci.shift());
  if (jeMene() && chapitresAMontrer() > 0) return montrerUneFinDeChapitre();
  if (jeMene() && pageEnAttente()) return montrerUnePage();
  if (jeMene() && couronnementAMontrer()) return jouerLeCouronnement();
  if (jeMene() && feteEnAttente()) return ouvrir(FETE_DU_RANG, prendreUneFete());
  if (jeMene() && sceneAMontrer()) return jouerLaScene(sceneAMontrer());
  if (annonceDeSaison()) return montrerUneAnnonceDeSaison(ouvrir);
  if (calendrierAProposer) montrerLeCalendrier();
}

// Un lancement (partie chargée, sauf une partie neuve, ou l'arrivée dans une partie commune : le mentor la présente) ou un
// retour sur le jeu : le calendrier peut s'ouvrir.
function proposerLeCalendrier({ nouvelle, arrivee } = {}) {
  if (!nouvelle && !arrivee) calendrierAProposer = true;
}

// À appeler une fois (progression.js le fait en se chargeant).
export function brancherLesFenetres() {
  declarerPanneau(FIN_DE_CHAPITRE, monterLaFinDeChapitre);
  declarerPanneau(CALENDRIER, monterLeCalendrier);
  declarerPanneau(FETE_DU_RANG, monterLaFeteDuRang);
  declarerPanneau(PAGE_DU_JOURNAL, monterLaPageDuJournal);
  declarerPanneau(COURONNEMENT, monterLeCouronnement);
  declarerLesFenetresDeSaison();
  ecouter('partie_chargee', (donnees) => {
    dansLaPartie = true;
    proposerLeCalendrier(donnees);
  });
  ecouter('joueur_revenu', () => proposerLeCalendrier());
  setInterval(verifierLeMoment, reglages().verificationSecondes * MS_PAR_SECONDE);
}
