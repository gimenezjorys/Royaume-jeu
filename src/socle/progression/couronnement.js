// Le couronnement (V1, mission Jorys B5) : quand le rang Roi est atteint (la capitale du Régent est prise), le joueur est
// couronné, une seule fois : un grand lot (data/socle/progression, clé couronnement, donné en plus du lot du rang), de la
// renommée, l'événement couronnement. Puis, au premier moment libre (fenetres.js) : une scène courte (trois phrases du mentor,
// dialogues.fr.json couronnement.scene.*) et la fenêtre « Tu es Roi ». Le règne continue avec un défi de roi par saison
// (defisDeRoi.js).
// État : etat.socle.progression.couronnement = { fait, scene, fenetre, lot } (lot : tout ce que le couronnement a donné, pour
// la fenêtre). Une partie qui est déjà Roi sans être couronnée l'est au chargement.

import { ecouter, emettre, jeMene, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { afficherDialogue, fermerDialogue } from '../interface/interface.js';
import { replique } from './donneesDuTutoriel.js';
import { donnerLeLot, reunirLesLots } from './recompenses.js';
import { rangDuJoueur } from './rang.js';
import { gagnerDeLaRenommee } from './renommee.js';
import { mentor } from './tutoriel.js';

const ZONE = 'socle/progression';
const PHRASES = [1, 2, 3];

export function couronnementNeuf() {
  return { fait: false, scene: false, fenetre: false, lot: {} };
}

// Sauvegarde : complète une ancienne partie (sans couronnement) avec un couronnement à faire.
export function migrerLeCouronnement(ancien) {
  return { ...couronnementNeuf(), ...ancien, lot: { ...ancien?.lot } };
}

function reglages() {
  return lireDonnees(ZONE).couronnement;
}

function etat() {
  return partieDe(ZONE).couronnement;
}

// Le joueur a-t-il été couronné ? (Le défi de roi et le but du bandeau en dépendent.)
export function estCouronne() {
  return etat().fait;
}

// Le rang Roi est atteint : le couronnement a lieu, une seule fois. Il donne le grand lot ; la fenêtre dit le tout (lot du rang
// compris, déjà donné par rang.js).
function couronnerSiMerite() {
  if (!jeMene() || etat().fait || rangDuJoueur().id !== reglages().rang) return;
  etat().fait = true;
  const donne = donnerLeLot(reglages().lot);
  const lotDuRang = lireDonnees(ZONE).rangs.find((fiche) => fiche.id === reglages().rang)?.lot ?? {};
  etat().lot = reunirLesLots(lotDuRang, donne);
  gagnerDeLaRenommee(lireDonnees(ZONE).renommee.bareme.couronnement, 'couronnement');
  emettre('couronnement', { lot: etat().lot });
}

// La scène ou la fenêtre attendent-elles leur moment ? (fenetres.js le demande au premier moment libre.)
export function couronnementAMontrer() {
  return etat().fait && !etat().fenetre;
}

// Tout ce que le couronnement a donné, pour la fenêtre.
export function lotDuCouronnement() {
  return etat().lot;
}

// La fenêtre « Tu es Roi » s'ouvre : elle ne se rouvrira pas seule.
export function noterLaFenetreDuCouronnement() {
  etat().fenetre = true;
}

// Joue la scène (les phrases du mentor, Suite puis D'accord), puis appelle `apres` (la fenêtre). Une scène déjà jouée passe
// directement à `apres`.
export function jouerLaSceneDuCouronnement(apres) {
  if (etat().scene) return apres();
  etat().scene = true;
  const phrases = PHRASES.map((n) => replique(`couronnement.scene.${n}`));
  let rang = 0;
  const suivante = () => {
    if (rang >= phrases.length) {
      fermerDialogue();
      return apres();
    }
    const dit = phrases[rang];
    rang += 1;
    const derniere = rang >= phrases.length;
    afficherDialogue({
      ...mentor(),
      nom: texte(ZONE, 'couronnement.nom'),
      texte: dit,
      boutons: [{ texte: replique(derniere ? 'bouton.daccord' : 'bouton.suite'), action: suivante }],
    });
  };
  suivante();
  return undefined;
}

// À appeler une fois (progression.js le fait en se chargeant).
export function brancherLeCouronnement() {
  ecouter('rang_gagne', couronnerSiMerite);
  ecouter('partie_chargee', couronnerSiMerite);
}
