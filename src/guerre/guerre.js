// La guerre vue par les autres zones : tous les noms de docs/contrats.md, section guerre.
// On importe toujours depuis ce fichier, jamais depuis les autres fichiers du dossier :
//   import { statistique } from '../../guerre/guerre.js';
// L'état est etat.guerre : { personnage, batiments, heros, betes, offerts, prochainNumero }. La puissance globale se recalcule
// à partir des niveaux. Phase 3 : héros, bêtes, armurerie, camp d'entraînement, ménagerie, carte en étapes, expéditions, coffre,
// combats auto contre les camps, donjons jouables. Phase 4 : factions et rangs des ennemis, attaques de nuit,
// remparts, tours, pièges et tour de guet, camps qui grossissent et contre-attaques. Phase 5 : villes ennemies et sièges, troupes et engins, conquête, factions revenants et rouages.
// Phase 9 (mission Jorys 9-1) : la partie commune (commun.js ; gestes par agir, combats joués sur le téléphone qui les lance).

import { surChaqueTic } from '../socle/noyau/noyau.js';
import { avancerLesChantiers } from './batiments.js';
import { brancherLesHeros } from './heros.js';
import { brancherLesPanneaux } from './panneaux.js';
import { brancherLesExpeditions } from './expeditions.js';
import { brancherLesRoutes } from './routes.js';
import { brancherLaVueDesExpeditions } from './expeditionsVue.js';
import { avancerLeCombat } from './combat.js';
import { brancherLesDonjons } from './donjons.js';
import { brancherLaTour } from './tour.js';
import { brancherLaVueDeLaTour } from './tourVue.js';
import { brancherLesFactions } from './factions.js';
import { brancherLesNuits } from './nuits.js';
import { brancherLInterception } from './interception.js';
import { brancherLesDefenses } from './defenses.js';
import { brancherLaVueDesDefenses } from './defensesVue.js';
import { brancherLesGemmesDeLaGuerre } from './gemmesDeLaGuerre.js';
import { brancherLesCamps } from './camps.js';
import { brancherLesVilles } from './villes.js';
import { brancherLaVueDesVilles } from './villesVue.js';
import { brancherLeMonde } from './monde.js';
import { brancherLesMonstres } from './monstres.js';
import { brancherLeBouclier } from './bouclier.js';
import { brancherLesVoisins } from './voisins.js';
import { brancherLaDiplomatie } from './diplomatie.js';
import { brancherLesLieuxDuMonde } from './lieuxDuMonde.js';
import { brancherLesTroupes } from './troupes.js';
import { brancherLaVueDeLArmee } from './troupesVue.js';
import { brancherLaConquete } from './conquete.js';
import { brancherLaVueDeLaConquete } from './conqueteVue.js';
import { brancherPuissance } from './puissance.js';
import { brancherLesZones } from './zones.js';
import { brancherLaRevelation } from './revelation.js';
import { brancherLaGuerreCommune } from './commun.js';
import { brancherLeCombatCommun } from './combat.js';

export { declarerFacteurDeGuerre } from './bonus.js';
export { declarerMembresOccupes } from './expeditions.js';
export { texteCourtDuPillage } from './pillageCourt.js';
export { migrer } from './etat.js';
export { statistique, statistiquesDuPersonnage, emplacementsDEquipement, uniteDuPersonnage } from './personnage.js';
export { imageDeLaVille, imageDeLEngin, imageDuCombattant, portraitDuCombattant, imageDuPersonnage, imagesDuPersonnage, imageDuVisage, corpsAZones, portraitDuPersonnage } from './images.js';
export { puissanceGlobale, nomDeLaPuissance } from './puissance.js';
export { infosDuBatiment, ameliorer, rattraperLesChantiers, nomDuBatiment } from './batiments.js';
export { GROUPE_DES_CHANTIERS, finirEnGemmes } from './gemmesDeLaGuerre.js';
export {
  listeDesHeros, herosDe, ficheDuHeros, statistiquesDuHeros, niveauMaxDesHeros, recruterHeros, tirerUnHerosAuHasard,
  coutDEntrainement, raisonDeNePasEntrainer, entrainer, campDEntrainementOuvert, offrirLeHeros,
  niveauMaxDeLaRarete, experiencePourMonter, experienceDesEnnemis, experienceDeLExpedition, donnerDeLExperience,
  ficheDEquipement, equipementsConnus, raisonDeNePasEquiper, equiper, desequiper,
  equipementsAFabriquer, raisonDeNePasFabriquerLEquipement, fabriquerLEquipement,
  listeDesBetes, fichesDesBetes, beteDe, ficheDeLaBete, statistiquesDeLaBete, placesDeLaMenagerie, raisonDeNePasAdopter, adopter,
  membre, listeDesMembres,
  accueillirUnHeros, etoilesDuHeros, etoilesMax, statsAPlacer, pointsAPlacer, placerUnPoint, repartirPourMoi, toutReplacer,
} from './heros.js';
// V3-JA4 : la salle d'armes (le niveau partagé par les meneurs).
export { niveauPartage, meneurs, niveauDeCombat, estPorte } from './salleDArmes.js';
export { PANNEAU_DU_CAMP, PANNEAU_DE_LA_MENAGERIE, PANNEAU_DE_L_ARMURERIE } from './panneaux.js';
export { ceQuiManqueAuxHeros } from './cheminDesHeros.js';
export { potionDe, donnerPotion, reprendrePotion } from './potions.js';
export {
  etapes, etapeNumero, etapesFranchies, etapesDeLaCarte, forceDuMembre, forceDeLEquipe, reussitePrevue,
  membresLibres, membresOccupes,
  contenuDuCoffre, secondesDuCoffre, ouvrirLeCoffre, raisonDeNePasFouiller, fouillerLaRuine,
} from './expeditions.js';
export {
  routes, revenuDesRoutes, revenuAToucher, joursCumules, encaisserLesRoutes, nomDeLaRoute, niveauTenu, etatDuNiveau, ficheDuNiveau, raisonDeNePasJouer, jouerLeNiveau, passerLeNiveau,
} from './routes.js';
export { PANNEAU_DES_EXPEDITIONS } from './expeditionsVue.js';
export {
  combatEnCours, raisonDeNePasAttaquer, commencerCombat, lancerCapacite, lancerUltime, fuir, oublierLeCombat, lieuDuCombat, mettreEnPause,
  combatALEcran,
} from './combat.js';
export { ouvrirLeCombat } from './combatVue.js';
export { monterLesCartesDuCombat } from './combatCartes.js';
export { COULOIRS } from './formation.js';
export { etoilesDuLieu } from './lieux.js';
export { ouvrirLaPreparation, familleDuMembre, bonusDesFamillesDe, pastilleDeFamille, texteDesFamilles } from './preparation.js';
export { masquerLesBarres, montrerLesBarres } from '../socle/interface/places.js';
export {
  descenteEnCours, raisonDeNePasEntrer, entrerDansLeDonjon, etagesDuDonjon, modificateurs, combattreLEtage, choisirBonus, sortirDuDonjon, oublierLaDescente, ficheDuBonus,
} from './donjons.js';
export { ouvrirLeDonjon } from './donjonVue.js';
export { recordDeLaTour, courseEnCours, etageDeLaTour, tourOuverte } from './tour.js';
export { PANNEAU_DE_LA_TOUR } from './tourVue.js';
export {
  niveauxDeLaBranche, brancheLaPlusFaible, defenseDeLaBranche, preavisSecondes, preparerUneAttaque, resoudreUneAttaque,
  imposerLaProchaineAttaque, derniereAttaque, attaqueEnCours, attaqueAnnoncee, declarerContribution,
  groupesDeLAttaque, avancementDeLAttaque, forceRestante, attaquesPermises,
  cibleDeLaNuit, nomDeLaCible, avancementDuGroupe, pillageEnCasDeDefaite, partDuPillage, texteDuPillage,
  nuitsRepoussees, nuitsRepousseesCompletes,
} from './nuits.js';
export { equipeDInterception, raisonDeNePasIntercepter, intercepter, interceptePar } from './interception.js';
export { quiCombatAvec } from './commun.js';
export { DEFENSES, detailDeLaDefense, defenseGenerale } from './defenses.js';
export {
  listeDesZones, zoneLiberee, zonesLiberees, zoneDuBatiment, sousLeBrouillard, ruineOccupee, ruinesOccupees, ennemisDe, equipeDeLiberation, placesDeLiberation,
  raisonDeNePasLiberer, libererLaZone, raisonDeLaZone, batimentOccupe, liberer, herosPropose, accueillirLeHerosPropose, ennemisDesZones,
} from './zones.js';
export { estRevele, emplacementsReveles, estGarde, rayonDeRevelation, revelerParLHistoire, revelerCeQueCacheLHistoire } from './revelation.js';
export { ennemisDeLaBande, combattreLaBande } from './apprentissage.js';
export { PANNEAU_DES_DEFENSES } from './defensesVue.js';
export { croissanceDuCamp, ennemisDuCamp, factionDuCamp, forceDuCamp } from './camps.js';
export {
  listeDesVilles, ficheDeLaVille, nomDeLaVille, etatDeLaVille, villeOuverte, partDesMurs, garnisonDeLaVille, raisonDeNePasAssieger, assieger,
  degatsAuxMurs, abandonnerLeSiege, donnerLAssaut, villeDeLAssaut, declarerContributionDuSiege, fermetureDeLaVille,
} from './villes.js';
export {
  villagesDuMonde, contreesLiberees, libererLeVillage, listeDesContrees, villagesDeLaContree, etatDuVillage, etoilesDuVillage, nomDuVillage,
  raisonDeNePasAttaquerLeVillage, attaquerLeVillage,
} from './monde.js';
export { PANNEAU_DES_VILLES, ouvrirLesVilles } from './villesVue.js';
export { monstresAutour, nomDuMonstre, forceDuMonstre, raisonDeNePasAttaquerLeMonstre, attaquerLeMonstre } from './monstres.js';
export { bouclierRestant, poserUnBouclier } from './bouclier.js';
export { blessureDe, herosBlesses, dureeDeLaBlessure, soignerLeHeros } from './blessures.js';
import { brancherLesBlessures } from './blessures.js';
export { copieDeMonRoyaume, voisinsDuMonde, essaisRestants, attaquerLaCopie, raisonDeNePasAttaquerLaCopie, revoirLAttaque, subirLesRapports } from './voisins.js';
export { relationAvec, changerLaRelation, raisonDeNePasChangerLaRelation, blocDeDiplomatie, tributDuSeigneur, joursDeTreveRestants, nomDuSeigneur } from './diplomatie.js';
export {
  typesDeTroupes, typesDEngins, nomDeLaTroupe, nomDeLEngin, troupes, nombreDeSoldats, placesDesTroupes, coutDesSoldats, raisonDeNePasFormer, former,
  engins, enginsLibres, raisonDeNePasFabriquer, fabriquer, bonusDeCommandement,
} from './troupes.js';
export { PANNEAU_DE_L_ARMEE, ouvrirLArmee } from './troupesVue.js';
export {
  garnisonDuJoueur, soldatsEnGarnison, forceDeLaGarnison, forceDeReprise, deplacerGarnison, occupationRestante, villeGardee, villeRapporte, villesGardees,
} from './conquete.js';
export { listeDesFactions, factionsPresentes, ficheDeLaFaction, nomDeLaFaction, rangDesEnnemis, rangDuBoss, ennemisDeLaFaction, bossDeLaFaction } from './factions.js';

brancherPuissance();
brancherLesHeros();
brancherLesPanneaux();
brancherLesExpeditions(surChaqueTic);
brancherLesRoutes(surChaqueTic);
brancherLaVueDesExpeditions();
brancherLesDonjons();
brancherLaTour();
brancherLaVueDeLaTour();
brancherLesFactions();
brancherLesNuits(surChaqueTic);
brancherLInterception();
brancherLesDefenses();
brancherLaVueDesDefenses();
brancherLesGemmesDeLaGuerre();
brancherLesCamps();
brancherLesVilles(surChaqueTic);
brancherLaVueDesVilles();
brancherLeMonde();
brancherLesMonstres(surChaqueTic);
brancherLeBouclier(surChaqueTic);
brancherLesBlessures();
brancherLesVoisins();
brancherLaDiplomatie(surChaqueTic);
brancherLesLieuxDuMonde();
brancherLesTroupes();
brancherLaVueDeLArmee();
brancherLaConquete(surChaqueTic);
brancherLaVueDeLaConquete();
brancherLesZones();
brancherLaRevelation();
surChaqueTic(avancerLeCombat);
surChaqueTic(avancerLesChantiers);
brancherLeCombatCommun();
brancherLaGuerreCommune();
