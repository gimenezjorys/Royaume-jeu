// La fenêtre « Intercepter » (phase 7, mission Jorys 3 : nuits vivantes). Pendant une attaque de nuit, le joueur touche un
// groupe d'ennemis en marche sur la ville : la fenêtre dit qui est dans le groupe, sa part de la force de l'attaque, ce
// qu'il pillera s'il atteint sa cible (phase 8, retour P38 ; V3 JA1 : les 3 plus grosses ressources, puis « et N autres »), et qui part le combattre (le personnage et les héros au repos).
// Phase 8 (mission Jorys 2) : Combattre fait partir le personnage à pied depuis le manoir (attaque.js) ; la scène de
// combat s'ouvre à la rencontre. Pendant ce combat, l'attaque attend. Les règles sont à la guerre (interception.js).
// Textes : data/socle/rendu/textes.fr.json.

import { texte } from '../noyau/noyau.js';
import { afficherMessage, creer, declarerPanneau, fermerPanneau, ouvrirPanneau, surTap } from '../interface/interface.js';
import { attaqueEnCours, equipeDInterception, groupesDeLAttaque, intercepter, membre, raisonDeNePasIntercepter, texteCourtDuPillage } from '../../guerre/guerre.js';
import { enRoute, partirIntercepter } from './attaque.js';
import { chargerLeStyleDesScenes } from './sceneHtml.js';

const ZONE = 'socle/rendu';
const NOM = 'intercepter_groupe';

let combattre = () => {};

function texteDesEnnemis(groupe) {
  return groupe.ennemis.map(({ id, nombre }) => `${nombre} × ${texte('guerre', `ennemi.${id}.nom`)}`).join(', ');
}

function texteDeLEquipe() {
  return [texte('guerre', 'zones.personnage'), ...equipeDInterception().map((uid) => membre(uid)?.nom).filter(Boolean)].join(', ');
}

function refuser(raison) {
  afficherMessage(ZONE, `interception.refus.${raison}`);
}

// La rencontre : le combat commence (s'il peut encore commencer) et sa scène s'ouvre.
function auRendezVous(idGroupe) {
  const raison = raisonDeNePasIntercepter(idGroupe);
  if (raison) return refuser(raison);
  if (intercepter(idGroupe)) combattre();
}

function monter({ idGroupe }, signal) {
  chargerLeStyleDesScenes();
  const groupe = groupesDeLAttaque().find((candidat) => candidat.id === idGroupe);
  const bouton = (cle, classe, auTap) => {
    const element = creer(`button.bouton.${classe}`, { type: 'button', texte: texte(ZONE, cle) });
    surTap(element, auTap, signal);
    return element;
  };
  const lancer = () => {
    fermerPanneau();
    const raison = partirIntercepter(idGroupe, auRendezVous);
    if (raison) refuser(raison);
  };
  return creer('div.voile', {}, [creer('div.absence-carte.liberation-carte', {}, [
    creer('h2.absence-titre', { texte: texte(ZONE, 'interception.titre') }),
    creer('p', { texte: texte(ZONE, 'interception.ennemis', { liste: texteDesEnnemis(groupe) }) }),
    creer('p', { texte: texte(ZONE, 'interception.force', { n: groupe.force, total: attaqueEnCours().force }) }),
    creer('p', { texte: texteCourtDuPillage(idGroupe) }),
    creer('p', { texte: texte(ZONE, 'interception.equipe', { liste: texteDeLEquipe() }) }),
    creer('p.interception-aide', { texte: `${texte(ZONE, 'interception.marche')} ${texte(ZONE, 'interception.aide')}` }),
    creer('div.liberation-boutons', {}, [bouton('interception.combattre', 'liberation-combattre', lancer), bouton('interception.plus_tard', 'liberation-plus-tard', fermerPanneau)]),
  ])]);
}

// combattre : ce qui ouvre la scène de combat (donné par rendu.js).
export function brancherLInterception(options) {
  combattre = options.combattre;
  declarerPanneau(NOM, monter);
}

// Ouvre la fenêtre sur un groupe en marche ; s'il ne peut pas être intercepté (ou si le personnage est déjà en route), un
// message dit pourquoi.
export function ouvrirLInterception(idGroupe) {
  const raison = enRoute() ? 'route' : raisonDeNePasIntercepter(idGroupe);
  if (raison) return refuser(raison);
  ouvrirPanneau(NOM, { idGroupe });
}
