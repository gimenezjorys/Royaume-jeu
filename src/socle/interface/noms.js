// Les noms des panneaux que d'autres zones ouvrent (ouvrirPanneau). Ils sont ici, dans un fichier qui n'importe rien :
// un panneau se déclare au chargement de son module, et lire son nom dans la ville à ce moment-là pourrait arriver
// avant que la ville soit chargée (imports circulaires entre la ville et l'interface).

export const PANNEAU_DU_MANOIR = 'manoir_manque';
export const PANNEAU_DES_GERANTS = 'gerants';
export const PANNEAU_DES_HEROS = 'heros_taverne';
export const PANNEAU_DE_L_EQUIPE = 'equipe';
export const PANNEAU_DU_MEMBRE = 'membre';
export const PANNEAU_DU_VILLAGE = 'village';
export const PANNEAU_DES_MESSAGES = 'messages_village';
export const PANNEAU_DU_CLASSEMENT = 'classement';
// Les fenêtres d'un bâtiment (phase 7, mission Paulin 2 : actions.js), et l'écran des habitants.
export const PANNEAU_D_AMELIORATION = 'amelioration';
export const PANNEAU_DES_INFOS = 'infos';
export const PANNEAU_DES_HABITANTS = 'habitants';
// Le compte en ligne (src/socle/interface/compte.js) : connexion à l'arrivée, choix de la partie à garder.
export const PANNEAU_DU_COMPTE = 'compte';
// V2, G3+ : la fenêtre « Mon compte » et ses trois pages (monCompte.js).
export const PANNEAU_DE_MON_COMPTE = 'mon_compte';
export const PANNEAU_DU_MOT_DE_PASSE = 'mot_de_passe';
export const PANNEAU_DE_L_EFFACEMENT = 'effacer_compte';
export const PANNEAU_DES_DONNEES = 'tes_donnees';
export const PANNEAU_DU_CHOIX_DE_PARTIE = 'choix_de_partie';
// La page d'accueil du jeu (phase 8, mission Paulin 1 : accueilDuJeu.js, parametres.js).
export const PANNEAU_DES_PARAMETRES = 'parametres';
export const PANNEAU_DE_NOUVELLE_PARTIE = 'nouvelle_partie';
// Plusieurs parties et la création du personnage (phase 8, mission Paulin 2 : accueilDuJeu.js, creation.js).
export const PANNEAU_DES_PARTIES = 'parties';
export const PANNEAU_DE_CREATION = 'creation_personnage';
// Le profil du joueur (phase 8, mission Paulin 3 : profil.js), ouvert par le blason en haut à gauche.
export const PANNEAU_DU_PROFIL = 'profil';
// La boîte noire (phase 8, mission Paulin 5 : gel.js) : « Le jeu ne répond plus » et « Signaler un problème ».
export const PANNEAU_DU_GEL = 'gel';
export const PANNEAU_DU_RAPPORT = 'rapport';
// La partie commune (phase 9, mission Paulin 9-1 : multijoueur.js) : le choix Multijoueur de l'accueil, le code à
// partager, Rejoindre, le choix du tutoriel de celui qui rejoint, la fin de la partie d'entraînement.
export const PANNEAU_DU_MULTIJOUEUR = 'multijoueur';
export const PANNEAU_DU_CODE = 'code_commune';
export const PANNEAU_DE_REJOINDRE = 'rejoindre_commune';
export const PANNEAU_DU_TUTORIEL_COMMUN = 'tutoriel_commun';
export const PANNEAU_DE_FIN_D_ENTRAINEMENT = 'fin_d_entrainement';
// La fenêtre d'un lieu du monde (V1, mission Paulin 6 : lieu.js), la même pour tous les lieux.
export const PANNEAU_DU_LIEU = 'lieu';

// V2, mission M : la fenêtre des autres royaumes (guilde, recherche, attaques) et la fiche d'un joueur (royaumes.js).
export const PANNEAU_DES_ROYAUMES = 'royaumes';
export const PANNEAU_DU_JOUEUR = 'joueur';
