// Le panneau « libérer » (phase 6, document §3.10 ; phase 8, mission Jorys 3) : avant le combat d'une zone sous le
// brouillard ou d'un bâtiment occupé, il dit qui l'occupe et qui part au combat (le personnage et les héros au repos),
// puis Combattre ouvre la scène de combat. Tant que le héros proposé par la guerre (herosPropose : le compagnon) n'a pas
// rejoint l'équipe, le panneau le propose : il la rejoint en un toucher (retour T19 ; le mentor explique l'équipe dans une
// bulle des premières rencontres, socle/progression). Le choix de l'équipe (corrections de la guerre, après la phase 8) :
// les héros et bêtes au repos, un portrait par membre ; un toucher l'ajoute ou le retire (placesDeLiberation au plus),
// comme l'écran de l'équipe. Par défaut, les plus forts (equipeDeLiberation) ; le dernier choix revient à la fenêtre
// suivante (après une défaite, on recommence avec la même équipe), sans ceux qui ne sont plus au repos.
// Les règles sont à la guerre (zones.js) ; liberer(id) de la guerre ouvre ce panneau (événement liberation_demandee).
// Textes : data/socle/rendu/textes.fr.json. Style : scenes.css (« Panneau libérer »).

import { ecouter, texte } from '../noyau/noyau.js';
import { afficherMessage, creer, declarerPanneau, fermerPanneau, ouvrirPanneau, surTap } from '../interface/interface.js';
import {
  accueillirLeHerosPropose, ennemisDe, equipeDeLiberation, herosPropose, libererLaZone, membre, membresLibres, placesDeLiberation,
  raisonDeNePasLiberer,
} from '../../guerre/guerre.js';
import { adresse } from './jeu.js';
import { chargerLeStyleDesScenes } from './sceneHtml.js';

const ZONE = 'socle/rendu';
const NOM = 'liberer_zone';

function nomDeLaCible(cible) {
  return cible.zone ? texte(ZONE, `quartier.${cible.zone}`) : texte(ZONE, 'liberation.ruine', { batiment: texte(cibleZone(cible), `batiment.${cible.batiment}.nom`) });
}

// La zone de données où est le nom du bâtiment (tycoon, ville ou guerre) : cherchée par le rendu.
let zoneDuNom = () => 'tycoon';
function cibleZone(cible) {
  return zoneDuNom(cible.batiment);
}

function texteDesEnnemis(cible) {
  return ennemisDe(cible).map(({ id, nombre }) => `${nombre} × ${texte('guerre', `ennemi.${id}.nom`)}`).join(', ');
}

// ----- Le choix de l'équipe -----

// Le dernier choix du joueur (uids), ou null tant qu'il n'a rien choisi dans cette partie.
let dernierChoix = null;

// L'équipe proposée à l'ouverture : le dernier choix sans ceux qui ne sont plus au repos, sinon les plus forts.
function choixDeDepart() {
  if (!dernierChoix) return equipeDeLiberation();
  const libres = new Set(membresLibres());
  return dernierChoix.filter((uid) => libres.has(uid)).slice(0, placesDeLiberation());
}

function texteDeLEquipe(uids) {
  const noms = [texte('guerre', 'zones.personnage'), ...uids.map((uid) => membre(uid)?.nom).filter(Boolean)];
  return texte(ZONE, 'liberation.equipe', { liste: noms.join(', ') });
}

// Un membre au repos : son portrait et son nom ; un toucher l'ajoute à l'équipe ou l'en retire.
function boutonDuMembre(uid, auTap, signal) {
  const m = membre(uid);
  const element = creer('button.liberation-membre', { type: 'button', 'data-uid': uid, 'aria-pressed': 'false' }, [
    creer('img.liberation-portrait', { src: adresse(m.portrait ?? m.image), alt: '' }),
    creer('span.liberation-nom', { texte: m.nom }),
  ]);
  surTap(element, () => auTap(uid), signal);
  return element;
}

// L'équipe qui part : la ligne « Au combat », les membres au repos à choisir, et le héros proposé avec son bouton (un
// toucher et il rejoint l'équipe). Rien n'est retiré sous le doigt : la proposition se cache, les boutons se grisent.
function blocDeLEquipe(bouton, signal) {
  const choisis = choixDeDepart();
  const ligne = creer('p.liberation-qui');
  const aide = creer('p.liberation-aide');
  const liste = creer('div.liberation-membres');
  const boutons = new Map();
  const basculer = (uid) => {
    const rang = choisis.indexOf(uid);
    if (rang >= 0) choisis.splice(rang, 1);
    else if (choisis.length < placesDeLiberation()) choisis.push(uid);
    dernierChoix = [...choisis];
    remplir();
  };
  function remplir() {
    for (const uid of membresLibres()) {
      if (!boutons.has(uid)) { boutons.set(uid, boutonDuMembre(uid, basculer, signal)); liste.append(boutons.get(uid)); }
    }
    const pleine = choisis.length >= placesDeLiberation();
    for (const [uid, element] of boutons) {
      const dedans = choisis.includes(uid);
      element.setAttribute('aria-pressed', String(dedans));
      element.classList.toggle('choisi', dedans);
      element.disabled = !dedans && pleine;
    }
    ligne.textContent = texteDeLEquipe(choisis);
    aide.textContent = texte(ZONE, 'liberation.choisir', { n: choisis.length, max: placesDeLiberation() });
    aide.hidden = liste.hidden = boutons.size === 0;
  }
  const enfants = [ligne, aide, liste];
  const propose = herosPropose();
  if (propose) {
    const offre = creer('div.liberation-offre', {}, [creer('p', { texte: texte(ZONE, 'liberation.propose', { nom: texte('guerre', `heros.${propose}.nom`) }) })]);
    offre.append(bouton('liberation.accueillir', 'liberation-accueillir', () => {
      const uid = accueillirLeHerosPropose();
      if (uid && choisis.length < placesDeLiberation()) choisis.push(uid);
      if (dernierChoix) dernierChoix = [...choisis]; // sans choix du joueur, les plus forts restent la règle
      offre.hidden = true;
      remplir();
    }));
    enfants.push(offre);
  }
  remplir();
  return { element: creer('div.liberation-equipe', {}, enfants), choisis };
}

function monter({ cible, combattre }, signal) {
  chargerLeStyleDesScenes();
  const bouton = (cle, classe, auTap) => {
    const element = creer(`button.bouton.${classe}`, { type: 'button', texte: texte(ZONE, cle) });
    surTap(element, auTap, signal);
    return element;
  };
  const equipe = blocDeLEquipe(bouton, signal);
  const lancer = () => {
    const uids = [...equipe.choisis];
    const raison = raisonDeNePasLiberer(cible, uids);
    fermerPanneau();
    if (raison) { afficherMessage(ZONE, `liberation.refus.${raison}`); return; }
    if (libererLaZone(cible, uids)) combattre();
  };
  return creer('div.voile', {}, [creer('div.absence-carte.liberation-carte', {}, [
    creer('h2.absence-titre', { texte: texte(ZONE, cible.zone ? 'liberation.titre.zone' : 'liberation.titre.ruine', { nom: nomDeLaCible(cible) }) }),
    creer('p.liberation-ennemis', { texte: texte(ZONE, 'liberation.ennemis', { liste: texteDesEnnemis(cible) }) }),
    equipe.element,
    creer('div.liberation-boutons', {}, [bouton('liberation.combattre', 'liberation-combattre', lancer), bouton('liberation.plus_tard', 'liberation-plus-tard', fermerPanneau)]),
  ])]);
}

// combattre : ce qui ouvre la scène de combat (donné par rendu.js) ; zoneDesTextes : la zone des textes d'un bâtiment.
export function brancherLaLiberation({ combattre, zoneDesTextes }) {
  zoneDuNom = zoneDesTextes;
  declarerPanneau(NOM, (parametres, signal) => monter({ ...parametres, combattre }, signal));
  ecouter('liberation_demandee', ({ batiment }) => ouvrirLaLiberation({ batiment }));
  ecouter('partie_chargee', () => { dernierChoix = null; });
}

export function ouvrirLaLiberation(cible) {
  ouvrirPanneau(NOM, { cible });
}
