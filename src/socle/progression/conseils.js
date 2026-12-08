// Les conseils du mentor (phase 7, mission Jorys 6 ; document §3.9 : « mentor permanent »).
// Le mentor dit la chose la plus utile à faire maintenant, selon l'état réel de la partie. Il n'a aucune règle de jeu à
// lui : chaque conseil lit l'état par les noms de docs/contrats.md (stock et plafonds, conditions du manoir, nuit et
// attaque, zones et révélation, quêtes, expéditions, héros, chantiers).
// Les règles sont des données (data/socle/progression/equilibrage.json, clé conseils) : une liste par priorité ; chaque
// règle nomme sa mesure (une lecture de l'état, ci-dessous), ses seuils, et la cible de « Montre-moi » quand elle est
// toujours la même. Sa phrase est dans dialogues.fr.json (conseil.<id>).
// Une mesure renvoie null (rien à dire), ou { variables (de la phrase), cle (une autre phrase), montrer (une cible) }.

import { decouperDuree, ecouter, estNuit, lireDonnees, secondesAvantChangement, tempsDeJeu, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource, plafond, quantite, ressourcesVues } from '../economie/economie.js';
import { ficheDuBatiment, positionDeLaBulle } from '../rendu/rendu.js';
import {
  PANNEAU_DES_DEFENSES, attaqueEnCours, emplacementsReveles, equipementsConnus, estRevele, groupesDeLAttaque, infosDuBatiment as infosDeLaGuerre,
  listeDesHeros, listeDesZones, membre, raisonDeNePasEquiper, ruinesOccupees, zoneDuBatiment, zoneLiberee,
} from '../../guerre/guerre.js';
import {
  batimentsAvecMetier, besoinsDuManoir, bonheur, estDebloque, herosCandidats, infosDuBatiment as infosDeLaVille, peutAffecter, population, recrutementOuvert,
  villageoisSansMetier,
} from '../../ville/ville.js';
import { commandesVisibles, infosDuBatiment as infosDuTycoon, peutRemplir } from '../../tycoon/tycoon.js';
import { objectifEnCours } from './carnets.js';
import { replique } from './donneesDuTutoriel.js';
import { recolteDeLaVilleFaite } from './premieresFois.js';
import { quetesPretes } from './quetes.js';
import { calendrierPret } from './quotidien.js';
import { paliersPrets } from './route.js';

const ZONE = 'socle/progression';
const MILLISECONDES_PAR_SECONDE = 1000;
const INFOS = { tycoon: infosDuTycoon, ville: infosDeLaVille, guerre: infosDeLaGuerre };

function reglages() {
  return lireDonnees(ZONE).conseils;
}

function nomDuBatiment(idBatiment) {
  return texte(ficheDuBatiment(idBatiment).zone, `batiment.${idBatiment}.nom`);
}

function nomDuQuartier(idQuartier) {
  return texte('socle/rendu', `quartier.${idQuartier}`);
}

function minuscule(phrase) {
  return phrase.charAt(0).toLowerCase() + phrase.slice(1);
}

// « 2 j et 3 h », « 2 j », « 1 h 20 min », « 5 h », « 12 min », « 40 s » : jamais de zéro à la fin.
export function dureeEnClair(secondes) {
  const { jours, heures, minutes, secondes: reste } = decouperDuree(secondes * MILLISECONDES_PAR_SECONDE);
  if (jours > 0) return replique(heures > 0 ? 'aide.duree.jours' : 'aide.duree.jours_ronds', { j: jours, h: heures });
  if (heures > 0) return replique(minutes > 0 ? 'aide.duree.heures' : 'aide.duree.heures_rondes', { h: heures, m: minutes });
  if (minutes > 0) return replique('aide.duree.minutes', { m: minutes });
  return replique('aide.duree.secondes', { s: Math.max(1, reste) });
}

// Ce que montre la fiche d'un bâtiment (niveau, coût, chantier, blocage), lu dans son domaine.
function infosDe(idBatiment) {
  return INFOS[ficheDuBatiment(idBatiment).zone](idBatiment);
}

// Les bâtiments que le joueur voit sur la carte, avec ce que dit leur fiche.
function batimentsVisibles() {
  return emplacementsReveles().filter((id) => ficheDuBatiment(id)).map((id) => ({ id, infos: infosDe(id) }));
}

// Où trouver une ressource : le bâtiment qui la produit, ou les expéditions pour le butin.
function sourceDe(idRessource) {
  const origine = ficheRessource(idRessource).produitPar;
  if (ficheDuBatiment(origine)) return { texte: replique('conseil.source.batiment', { batiment: nomDuBatiment(origine) }), montrer: { batiment: origine } };
  if (origine === 'butin') return { texte: replique('conseil.source.butin'), montrer: { batiment: 'porte_des_expeditions' } };
  return { texte: replique('conseil.source.autre'), montrer: null };
}

// Le dernier chantier fini : le mentor le dit pendant quelques secondes de jeu.
let dernierChantier = null;

// ----- Les mesures : une lecture de l'état par nom de contrat -----

const MESURES = {
  attaque_en_cours() {
    const plan = attaqueEnCours();
    if (!plan || !groupesDeLAttaque().some((groupe) => groupe.etat === 'marche')) return null;
    return { variables: { quartier: nomDuQuartier(plan.branche) }, montrer: { quartier: plan.branche } };
  },
  nuit_proche(regle) {
    if (estNuit() || secondesAvantChangement() > regle.seuilSecondes) return null;
    const defenses = estDebloque('remparts');
    return {
      variables: { s: Math.ceil(secondesAvantChangement()) },
      cle: defenses ? null : 'conseil.nuit_proche.sans_defense',
      montrer: defenses ? { fenetre: PANNEAU_DES_DEFENSES } : null,
    };
  },
  quete_a_reclamer: () => (quetesPretes() > 0 || calendrierPret() ? {} : null),
  palier_a_reclamer: () => (paliersPrets() > 0 ? {} : null),
  // Phase 8 (mission Jorys 1, P18) : tant que le joueur n'a jamais ramassé une récolte depuis la ville, l'aide montre la
  // première bulle « prêt » à l'écran.
  bulle_a_ramasser() {
    if (recolteDeLaVilleFaite()) return null;
    const id = emplacementsReveles().find((emplacement) => positionDeLaBulle(emplacement));
    return id ? { montrer: { batiment: id } } : null;
  },
  chantier_termine(regle) {
    if (!dernierChantier || tempsDeJeu() - dernierChantier.quand > regle.secondes || !ficheDuBatiment(dernierChantier.id)) return null;
    return { variables: { batiment: nomDuBatiment(dernierChantier.id), n: dernierChantier.niveau }, montrer: estRevele(dernierChantier.id) ? { batiment: dernierChantier.id } : null };
  },
  stock_plein(regle) {
    const part = (r) => quantite(r.id) / plafond(r.id);
    const pleines = ressourcesVues().filter((r) => Number.isFinite(plafond(r.id)) && plafond(r.id) > 0 && part(r) >= regle.part);
    if (!pleines.length) return null;
    const [pire] = pleines.sort((a, b) => part(b) - part(a));
    return {
      variables: { ressource: nomDeRessource(pire.id).toLowerCase(), n: Math.floor(quantite(pire.id)), max: plafond(pire.id) },
      montrer: { batiment: estRevele('entrepot') ? 'entrepot' : 'magasin' },
    };
  },
  commande_possible: () => (commandesVisibles().some((commande) => peutRemplir(commande.id)) ? {} : null),
  villageois_sans_metier() {
    const n = villageoisSansMetier();
    if (n <= 0 || !batimentsAvecMetier().some((id) => peutAffecter(id))) return null;
    return { variables: { n }, cle: n === 1 ? 'conseil.villageois_sans_metier.un' : null };
  },
  bonheur_bas(regle) {
    if (population() <= 0 || bonheur() >= regle.seuil) return null;
    return { variables: { n: Math.round(bonheur()) }, montrer: { batiment: estRevele('taverne') ? 'taverne' : 'ferme' } };
  },
  manoir_pret() {
    const besoins = besoinsDuManoir();
    return besoins && besoins.pret && !besoins.chantier ? { variables: { n: besoins.niveauVise } } : null;
  },
  manoir_batiment() {
    const besoins = besoinsDuManoir();
    const manque = besoins && !besoins.chantier ? besoins.conditions.find((condition) => !condition.ok && !condition.quartier) : null;
    if (!manque) return null;
    return { variables: { n: besoins.niveauVise, batiment: manque.nom, requis: manque.requis }, montrer: estRevele(manque.id) ? { batiment: manque.id } : null };
  },
  manoir_ressource() {
    const besoins = besoinsDuManoir();
    const manque = besoins && !besoins.chantier ? besoins.ressources.find((ressource) => !ressource.ok) : null;
    if (!manque) return null;
    const source = sourceDe(manque.id);
    return { variables: { manque: manque.requis - manque.actuel, ressource: nomDeRessource(manque.id).toLowerCase(), source: source.texte }, montrer: source.montrer };
  },
  zone_a_liberer() {
    const zone = listeDesZones().find((id) => !zoneLiberee(id) && emplacementsReveles().some((emplacement) => zoneDuBatiment(emplacement) === id));
    return zone ? { variables: { quartier: nomDuQuartier(zone) }, montrer: { quartier: zone } } : null;
  },
  ruine_occupee() {
    const id = ruinesOccupees().find((ruine) => estRevele(ruine));
    return id ? { variables: { batiment: nomDuBatiment(id) }, montrer: { batiment: id } } : null;
  },
  heros_a_recruter: (regle) => (recrutementOuvert() && herosCandidats().length > 0 && listeDesHeros().length < regle.herosVoulus ? {} : null),
  heros_a_equiper() {
    for (const heros of listeDesHeros()) {
      const fiche = equipementsConnus().find((equipement) => !heros.equipement[equipement.emplacement] && !raisonDeNePasEquiper(heros.uid, equipement.id));
      if (fiche) return { variables: { heros: membre(heros.uid).nom, equipement: texte('guerre', `equipement.${fiche.id}.nom`) } };
    }
    return null;
  },
  renovation_possible() {
    const pret = batimentsVisibles().find(({ infos }) => infos.niveau <= 0 && infos.cout && !infos.chantier && !infos.blocage);
    return pret ? { variables: { batiment: nomDuBatiment(pret.id) }, montrer: { batiment: pret.id } } : null;
  },
  amelioration_possible() {
    const pret = batimentsVisibles().find(({ infos }) => infos.niveau > 0 && infos.cout && !infos.chantier && !infos.blocage);
    return pret ? { variables: { batiment: nomDuBatiment(pret.id) }, montrer: { batiment: pret.id } } : null;
  },
  chantier_en_cours() {
    const enCours = batimentsVisibles().find(({ infos }) => infos.chantier);
    return enCours ? { variables: { batiment: nomDuBatiment(enCours.id), duree: dureeEnClair(enCours.infos.chantier.reste) }, montrer: { batiment: enCours.id } } : null;
  },
  objectif() {
    const objectif = objectifEnCours();
    return objectif ? { variables: { objectif: minuscule(objectif.texte) }, montrer: objectif.montrer } : { cle: 'conseil.rien' };
  },
};

function conseilDe(regle) {
  const mesure = MESURES[regle.mesure]?.(regle);
  if (!mesure) return null;
  return { id: regle.id, texte: replique(mesure.cle || `conseil.${regle.id}`, mesure.variables), montrer: mesure.montrer !== undefined ? mesure.montrer : regle.montrer ?? null };
}

// Les conseils du moment, du plus utile au moins utile : [{ id, texte, montrer }] (montrer : la cible de « Montre-moi »,
// ou null). Jamais vide : à défaut de mieux, l'objectif du carnet.
export function conseilsDuMoment() {
  const { regles, nombre } = reglages();
  const conseils = [];
  for (const regle of regles) {
    if (conseils.length >= nombre) break;
    const conseil = conseilDe(regle);
    if (conseil) conseils.push(conseil);
  }
  return conseils.length ? conseils : [{ id: 'rien', texte: replique('conseil.rien'), montrer: null }];
}

export function brancherLesConseils() {
  ecouter('batiment_ameliore', ({ id, niveau }) => { dernierChantier = { id, niveau, quand: tempsDeJeu() }; });
  ecouter('partie_chargee', () => { dernierChantier = null; });
}
