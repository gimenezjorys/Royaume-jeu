// Les bâtiments de la guerre (armurerie, camp d'entraînement, ménagerie) : améliorer, et ce que chaque niveau apporte.
// Même forme que ceux du tycoon et de la ville (docs/contrats.md) : infosDuBatiment, ameliorer. Les formules viennent de
// socle/economie, le verrou de la grille du manoir vient de la ville. Événements émis : chantier_lance, batiment_ameliore.

import { emettre, texte } from '../socle/noyau/noyau.js';
import { avancerChantier, coutDuNiveau, dureeDuNiveau, lancerChantier, raisonDuRefus } from '../socle/economie/economie.js';
import { avecLaRenovation, estDebloque, etapeDeRenovation, raisonDeLaRenovation, renoverUneEtape, texteDuVerrou } from '../ville/ville.js';
import { ZONE, batiment, donnees, ficheDuBatimentDeGuerre, fichesDesBatiments } from './etat.js';
import { raisonDeLaZone } from './zones.js';
import { finirEnGemmes } from './gemmesDeLaGuerre.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { refusDuGeste } from './commun.js';

// Ce que chaque bâtiment apporte, en un nombre : rang d'équipement, niveau max des héros, places de bêtes.
export function valeurDuNiveau(idBatiment, niveau) {
  if (idBatiment === 'camp_entrainement') {
    const { niveauMaxSansCamp, niveauMaxParNiveauDuCamp } = donnees().progression;
    return niveau > 0 ? niveau * niveauMaxParNiveauDuCamp : niveauMaxSansCamp;
  }
  if (idBatiment === 'tour_de_guet') return niveau * donnees().defenses.preavisParNiveauDeLaTour;
  if (donnees().defenses[idBatiment]?.parNiveau) return niveau * donnees().defenses[idBatiment].parNiveau;
  return niveau;
}

export function niveauDe(idBatiment) {
  return batiment(idBatiment)?.niveau ?? 0;
}

// Le nom d'un bâtiment à un niveau (une ruine prend celui du niveau 1) : un niveau peut avoir son propre nom (texte
// batiment.<id>.nom.niveau<n> : la palissade est le niveau 1 des remparts, phase 8), sinon le nom du bâtiment.
export function nomDuBatiment(idBatiment, niveau = niveauDe(idBatiment)) {
  const cle = `batiment.${idBatiment}.nom.niveau${Math.max(1, niveau)}`;
  const propre = texte(ZONE, cle);
  return propre === cle ? texte(ZONE, `batiment.${idBatiment}.nom`) : propre;
}

function effetDuNiveau(idBatiment, niveau) {
  if (niveau <= 0) return texte(ZONE, 'effet.ruine');
  return texte(ZONE, `effet.${idBatiment}`, { n: valeurDuNiveau(idBatiment, niveau) });
}

// Une ruine se juge sur son étape de rénovation en cours (ville).
export function raisonDuBlocage(idBatiment) {
  if (!estDebloque(idBatiment)) return 'verrouille';
  if (batiment(idBatiment).niveau <= 0 && raisonDeLaZone(idBatiment)) return raisonDeLaZone(idBatiment);
  if (etapeDeRenovation(idBatiment)) return raisonDeLaRenovation(idBatiment);
  return raisonDuRefus(ficheDuBatimentDeGuerre(idBatiment), batiment(idBatiment));
}

function texteDuBlocage(idBatiment, raison) {
  if (!raison) return null;
  return raison === 'verrouille' ? texteDuVerrou(idBatiment) : texte(ZONE, `blocage.${raison}`);
}

// Les boutons propres aux bâtiments de la guerre, sous eux sur la ville (phase 7, mission Paulin 2 ; docs/contrats.md,
// socle/interface) : chaque panneau de la guerre déclare le sien (Entraîner au camp, Bêtes à la ménagerie, Fabriquer à
// l'armurerie, Expéditions à la porte, Défenses à la tour de guet et aux défenses de la bordure).
// action : { id, auTap, toujours } ; son mot est le texte action.<id>, son icône dans les données (clé actions.icones) ;
// toujours : il est là même en ruine (les défenses à construire).
const actions = new Map(); // idBatiment → [action]
export function declarerAction(idBatiment, action) {
  actions.set(idBatiment, [...(actions.get(idBatiment) || []).filter((autre) => autre.id !== action.id), action]);
}

function actionsDe(idBatiment, niveau) {
  return (actions.get(idBatiment) || []).filter((action) => niveau > 0 || action.toujours).map((action) => ({
    id: action.id, icone: donnees().actions.icones[action.id], texte: texte(ZONE, `action.${action.id}`), possible: true, raison: null, auTap: action.auTap,
  }));
}

// Tout ce que montrent les actions d'un bâtiment et ses fenêtres (même forme que infosDuBatiment du tycoon) ; pour une
// ruine, le coût et la durée de l'étape de rénovation en cours, et renovation { rang, total, etape } (ville). Pendant un
// chantier, finir : son prix en gemmes et ce qui ouvre l'écran des gemmes (phase 8, gemmesDeLaGuerre.js).
export function infosDuBatiment(idBatiment) {
  const fiche = ficheDuBatimentDeGuerre(idBatiment);
  const { niveau, chantier } = batiment(idBatiment);
  const auMax = niveau >= fiche.niveauMax;
  const raison = raisonDuBlocage(idBatiment);
  return avecLaRenovation({
    id: idBatiment,
    niveau,
    niveauMax: fiche.niveauMax,
    effet: effetDuNiveau(idBatiment, niveau),
    effetSuivant: auMax ? null : effetDuNiveau(idBatiment, niveau + 1),
    cout: auMax ? null : coutDuNiveau(fiche, niveau + 1),
    duree: auMax ? null : dureeDuNiveau(fiche, niveau + 1),
    chantier: chantier ? { ...chantier } : null,
    finir: finirEnGemmes(idBatiment),
    blocage: raison,
    texteDuBlocage: texteDuBlocage(idBatiment, raison),
    actions: actionsDe(idBatiment, niveau),
  });
}

// Lance l'amélioration vers le niveau suivant, ou l'étape en cours de la rénovation d'une ruine (ville).
function ameliorerIci(idBatiment) {
  if (raisonDuBlocage(idBatiment)) return false;
  if (etapeDeRenovation(idBatiment)) return renoverUneEtape(idBatiment, batiment(idBatiment));
  lancerChantier(ficheDuBatimentDeGuerre(idBatiment), batiment(idBatiment));
  const { niveau, duree } = batiment(idBatiment).chantier;
  emettre('chantier_lance', { id: idBatiment, niveau, duree });
  return true;
}

// À chaque tic : les chantiers avancent ; un chantier fini monte le niveau et prévient les autres zones.
// Une étape de rénovation finie laisse la ruine au niveau 0 : rien n'est encore amélioré.
export function avancerLesChantiers(secondes) {
  for (const fiche of fichesDesBatiments()) {
    if (!avancerChantier(batiment(fiche.id), secondes) || batiment(fiche.id).niveau <= 0) continue;
    emettre('batiment_ameliore', { id: fiche.id, niveau: batiment(fiche.id).niveau });
  }
}

// Au retour du joueur (phase 7, mission Paulin 3) : les chantiers avancent du temps de l'absence ; renvoie ceux qui
// ont fini, [{ id, niveau }] (niveau 0 : une étape de rénovation finie, la ruine attend la suivante).
export function rattraperLesChantiers(secondes) {
  const enCours = fichesDesBatiments().filter((fiche) => batiment(fiche.id).chantier).map((fiche) => fiche.id);
  avancerLesChantiers(secondes);
  return enCours.filter((id) => !batiment(id).chantier).map((id) => ({ id, niveau: batiment(id).niveau }));
}

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque geste passe par agir (socle/effets/gestes.js) : joué
// ici en solo et chez le meneur, envoyé au meneur chez un suiveur. -----

export function ameliorer(...args) {
  return faireUnGeste('guerre.ameliorer', ...args);
}
declarerUnGeste('guerre.ameliorer', ameliorerIci, { raison: refusDuGeste });
