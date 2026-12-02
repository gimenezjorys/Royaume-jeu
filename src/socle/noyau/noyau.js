// Le noyau vu par les autres zones : tous les noms de docs/contrats.md, section socle/noyau.
// On importe toujours depuis ce fichier, jamais depuis les autres fichiers du dossier :
//   import { lireDonnees, etat, emettre } from '../socle/noyau/noyau.js';

export { choisirLaLangue, formatDeLaLangue, LANGUES, langueDuJeu, lireDonnees, texte } from './donnees.js';
export { etat, partieDe, declarerPartieNeuve } from './etat.js';
export { emettre, ecouter } from './diffusion.js';
export { tempsDeJeu, estNuit, jourDeJeu, secondesAvantChangement, dureeDUneJournee, surChaqueTic, vitesseDuTemps, mettreEnPause, reprendre, estEnPause } from './horloge.js';
export { maintenant, avancerLHeure, numeroDuJour, tempsAvantJourSuivant, decouperDuree } from './calendrier.js';
export { noter, avertissements } from './journal.js';
export { rapportDuJeu } from './boiteNoire.js';
export { sauvegarder, absenceEnAttente, absenceARattraper, marquerLAbsenceRattrapee, absenceVue, exporterLaPartie, importerLaPartie, mettreLaPartieDeCote, partieRangee, resumeDeLaPartie } from './sauvegarde.js';
export { nombreDEmplacements, emplacementEnCours, resumesDesEmplacements, noterLeDernierJoue, codeDeLEmplacement } from './emplacements.js';
export { joueur, changerLeJoueur, nommerLeRoyaume, nomDuRoyaume, personnageDe } from './joueur.js';
export { inscrire, seConnecter, seDeconnecter, rejoindreLeVillage, quitterLeVillage, revenirAuVillage, pseudoConnecte, auVillage, etatDuVillage, envoyerAuVillage, serveurConnu, serveurJoignable, jeuEnLocal, changerLeMotDePasse, supprimerSonCompte, motDePasseAChanger } from './serveur.js';
export { preparerLaPartieEnLigne, brancherLeNuage, envoyerLaPartie, partieEnConflit, partiesEnLigne, effacerLEmplacement } from './nuage.js';
export { rappelsPossibles, rappelsDisponibles, choixDesRappels, notificationsPermises, rappelsActifs, activerLesRappels, couperLesRappels, declarerLesMoments, montrerUneNotification } from './rappels.js';
// Partie commune (phase 9, mission Paulin 9-1 ; contrat commun : docs/missions/phase9/README.md).
export { agir, declarerAction, gesteCommun, auteurDeLAction } from './actions.js';
export { jeMene, partieCommune, modeDeLaPartie } from './meneur.js';
export { envoyerPosition, positionsDesJoueurs, communesPossibles, creerUneCommune, rejoindreUneCommune, quitterLaCommune, peutRenvoyer, renvoyerUnJoueur } from './commune.js';
export { finirLEntrainement } from './entrainement.js';
export { montrerUnePub, pubPossible, quelPortail, surUnPortail } from './portail.js';
export {
  envoyerMaCopie, voisins, envoyerUnRapport, rapportsDAttaque, classementDeRenommee, attaquesEnLigne, commencerUneAttaque, finirUneAttaque, rapportsDesAttaques,
  rejeuDeLAttaque, alliancesEnLigne, changerLAlliance, chercherDesRoyaumes, ficheDuRoyaume,
} from './voisins.js';
export { capacitesDuServeur, cheminDeLaPartie, synchroniserLesGemmes, gemmesEnAttente, lireLeGrandLivre, synchroniserAvecLeServeur } from './livre.js';
export {
  guildesEnLigne, maGuilde, invitationsDeGuilde, lireMaGuilde, gesteDeGuilde, chercherDesGuildes, ficheDeLaGuilde, classementDesGuildes, ouvrirLeSalon, fermerLeSalon,
  messagesDuSalon, bloquesAuSalon, direAuSalon, bloquerAuSalon, signalerAuSalon,
} from './guildes.js';
