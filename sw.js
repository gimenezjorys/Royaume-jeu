// Service worker du Jeu du Royaume (phase 7, mission Paulin 4), enregistré par src/socle/noyau/horsReseau.js.
// 1. Sans réseau : il garde des fichiers du jeu dans un cache par version, et les sert d'abord depuis ce cache.
//    FICHIERS, écrite par outils/publier.js, a deux parties :
//    - l'essentiel (les ESSENTIELS premiers) : la page, le code, les données, les polices, Phaser, la ville de départ.
//      Gardé à l'installation, repris du cache du navigateur quand il y est : la première visite ne paie pas deux fois ;
//    - le reste entre dans le cache quand le joueur le rencontre (à la première visite, la page dit ce qu'elle a déjà
//      montré : message « vus »), ou d'un coup, doucement, quand le jeu est installé sur le téléphone (message
//      « completer », jeuComplet.js).
// 2. Jamais le code d'une version dans une autre : l'empreinte tranche. Un fichier qui n'a pas l'empreinte de CETTE version
//    n'est pas gardé. S'il vient d'une vieille copie du navigateur, il est redemandé ; s'il n'est plus en ligne, c'est
//    qu'une autre version a été publiée : on la cherche. En attendant, une image ou un son neufs se montrent quand même
//    dans l'ancien jeu ; du code ou des données neufs, jamais.
// 3. Une nouvelle version s'installe en arrière-plan : elle reprend des caches d'avant ce qui n'a pas changé, télécharge
//    ce qui a changé parmi ce que le téléphone avait (tout, s'il avait tout) ; coupée en route, l'ancienne continue et
//    l'installation reprendra où elle en était. Entière, elle attend : elle ne prend la main qu'à l'accueil (la page le
//    demande, message « prendre ») ou à l'ouverture suivante du jeu. On ne recharge jamais une partie en cours : un
//    combat ne vit qu'en mémoire. Si une page est en partie quand elle prend la main (un autre onglet, une bascule en
//    retard), cette page garde son ancienne version, servie de l'ancien cache, jusqu'à ce qu'elle se ferme.
//    Une page ouverte avec ?debug=1 va d'abord au réseau (un essai voit toujours la dernière version). Sans liste (le
//    dépôt servi par npm start, ouvert avec ?sw=1), tout va d'abord au réseau ; le cache ne sert que sans réseau.
// 4. Notifications : il montre celles que le serveur du village envoie (Web Push), jeu fermé ; un tap ouvre le jeu.
// Les textes viennent du serveur, qui les tient du jeu (data/socle/noyau et data/socle/interface) : aucun texte ici.
// « npm run hors-reseau » (outils/horsReseau.js) rejoue tout cela dans un navigateur.

const VERSION = 'ccca450f644a';
const ESSENTIELS = 272; // les premiers de FICHIERS, gardés dès l'installation
const FICHIERS = ["./","manifest.webmanifest","bibliotheques/phaser.min.js","src/guerre/carnetDeBataille.css","src/guerre/guerre.css","src/guerre/stratagemes.css","src/socle/economie/absence.css","src/socle/economie/album.css","src/socle/economie/gemmes.css","src/socle/effets/sensations.css","src/socle/interface/arrivee.css","src/socle/interface/attenteDeLaVille.css","src/socle/interface/carteCalme.css","src/socle/interface/centreDesNotifications.css","src/socle/interface/copiesDesParties.css","src/socle/interface/fenetre.css","src/socle/interface/ficheDuHeros.css","src/socle/interface/grandTexte.css","src/socle/interface/habit/habit.css","src/socle/interface/interface.css","src/socle/interface/medaillonDuRoyaume.css","src/socle/interface/messages.css","src/socle/interface/nuitDegagee.css","src/socle/interface/royaumes.css","src/socle/interface/sansEnregistrement.css","src/socle/noyau/chargement.js","src/socle/progression/grandLivre.css","src/socle/progression/imageDuRoyaume.css","src/socle/progression/lettres.css","src/socle/progression/leverDuJour.css","src/socle/progression/quetes.css","src/socle/progression/souvenirs.css","src/socle/progression/verdict.css","src/socle/rendu/amenagement.css","src/socle/rendu/enseigneDuComptoir.css","src/socle/rendu/interieur.css","src/socle/rendu/repereDeTrouvaille.css","src/socle/rendu/scenes.css","src/socle/rendu/tour.css","src/tycoon/etal.css","src/tycoon/forge.css","src/tycoon/maitrise.css","src/tycoon/marche.css","src/tycoon/recettes.css","src/tycoon/revenuDuMonde.css","src/tycoon/tableau.css","src/ville/notables.css","data/socle/noyau/textes.fr.json","assets/socle/economie/amulette.svg","assets/socle/economie/arc.svg","assets/socle/economie/armure_de_cuir.svg","assets/socle/economie/ble.svg","assets/socle/economie/bois.svg","assets/socle/economie/bouclier.svg","assets/socle/economie/cristal.svg","assets/socle/economie/engrais.svg","assets/socle/economie/epee.svg","assets/socle/economie/farine.svg","assets/socle/economie/fer.svg","assets/socle/economie/gemme.svg","assets/socle/economie/graine_doree.svg","assets/socle/economie/herbe_de_lune.svg","assets/socle/economie/or.svg","assets/socle/economie/outils.svg","assets/socle/economie/pain.svg","assets/socle/economie/pierre.svg","assets/socle/economie/potion_de_force.svg","assets/socle/economie/potion_de_soin.svg","assets/socle/effets/icones/accelerer.webp","assets/socle/effets/icones/alliance.webp","assets/socle/effets/icones/amulette.webp","assets/socle/effets/icones/arc.webp","assets/socle/effets/icones/armure_de_cuir.webp","assets/socle/effets/icones/attaquer.webp","assets/socle/effets/icones/ble.webp","assets/socle/effets/icones/bois.webp","assets/socle/effets/icones/bouclier-magique.webp","assets/socle/effets/icones/bouclier.webp","assets/socle/effets/icones/cadeau-du-jour.webp","assets/socle/effets/icones/cadenas.webp","assets/socle/effets/icones/carnet.webp","assets/socle/effets/icones/carte.webp","assets/socle/effets/icones/cle_commune.webp","assets/socle/effets/icones/cle_epique.webp","assets/socle/effets/icones/cle_rare.webp","assets/socle/effets/icones/cloche.webp","assets/socle/effets/icones/cristal.webp","assets/socle/effets/icones/engrais.webp","assets/socle/effets/icones/epee.webp","assets/socle/effets/icones/farine.webp","assets/socle/effets/icones/fer.webp","assets/socle/effets/icones/gemmes.webp","assets/socle/effets/icones/graine_doree.webp","assets/socle/effets/icones/habitants.webp","assets/socle/effets/icones/herbe_de_lune.webp","assets/socle/effets/icones/jour.webp","assets/socle/effets/icones/nettoyer.webp","assets/socle/effets/icones/nuit.webp","assets/socle/effets/icones/onglet-carte.webp","assets/socle/effets/icones/onglet-heros.webp","assets/socle/effets/icones/onglet-quetes.webp","assets/socle/effets/icones/onglet-ville.webp","assets/socle/effets/icones/or.webp","assets/socle/effets/icones/outils.webp","assets/socle/effets/icones/pain.webp","assets/socle/effets/icones/pierre.webp","assets/socle/effets/icones/potion_de_force.webp","assets/socle/effets/icones/potion_de_soin.webp","assets/socle/effets/icones/pret.webp","assets/socle/effets/icones/recruter.webp","assets/socle/effets/icones/reputation.webp","assets/socle/effets/icones/royaumes.webp","assets/socle/effets/icones/treve.webp","assets/socle/effets/icones/visiter.webp","assets/socle/effets/kit/bande-message.webp","assets/socle/effets/kit/bouton-dore-appuye.webp","assets/socle/effets/kit/bouton-dore-grise.webp","assets/socle/effets/kit/bouton-dore.webp","assets/socle/effets/kit/cadre-bois.webp","assets/socle/effets/kit/cadre-parchemin.webp","assets/socle/effets/kit/capsule.webp","assets/socle/effets/kit/medaillon.webp","assets/socle/effets/kit/onglet-actif.webp","assets/socle/effets/kit/onglet-inactif.webp","assets/socle/effets/kit/pastille-rouge.webp","assets/socle/effets/kit/pastille.webp","assets/socle/effets/sons/coffre-1.mp3","assets/socle/effets/sons/construction-1.mp3","assets/socle/effets/sons/construction-2.mp3","assets/socle/effets/sons/construction-3.mp3","assets/socle/effets/sons/coup-1.mp3","assets/socle/effets/sons/coup-2.mp3","assets/socle/effets/sons/coup-3.mp3","assets/socle/effets/sons/coup-4.mp3","assets/socle/effets/sons/equipement-1.mp3","assets/socle/effets/sons/equipement-2.mp3","assets/socle/effets/sons/equipement-3.mp3","assets/socle/effets/sons/etalage-1.mp3","assets/socle/effets/sons/etalage-2.mp3","assets/socle/effets/sons/etalage-3.mp3","assets/socle/effets/sons/fanfare-1.mp3","assets/socle/effets/sons/lame-1.mp3","assets/socle/effets/sons/lame-2.mp3","assets/socle/effets/sons/lame-3.mp3","assets/socle/effets/sons/metal-1.mp3","assets/socle/effets/sons/metal-2.mp3","assets/socle/effets/sons/metal-3.mp3","assets/socle/effets/sons/parchemin-1.mp3","assets/socle/effets/sons/parchemin-2.mp3","assets/socle/effets/sons/parchemin-3.mp3","assets/socle/effets/sons/pieces-1.mp3","assets/socle/effets/sons/pieces-2.mp3","assets/socle/effets/sons/pierre-1.mp3","assets/socle/effets/sons/pierre-2.mp3","assets/socle/effets/sons/pierre-3.mp3","assets/socle/effets/sons/porte_fermee-1.mp3","assets/socle/effets/sons/porte_fermee-2.mp3","assets/socle/effets/sons/porte_fermee-3.mp3","assets/socle/effets/sons/porte_ouverte-1.mp3","assets/socle/effets/sons/porte_ouverte-2.mp3","assets/socle/effets/sons/recolte-1.mp3","assets/socle/effets/sons/recolte-2.mp3","assets/socle/effets/sons/scie-1.mp3","assets/socle/effets/sons/scie-2.mp3","assets/socle/effets/sons/scie-3.mp3","assets/socle/effets/sons/tap-1.mp3","assets/socle/effets/sons/tap-2.mp3","assets/socle/effets/sons/tap-3.mp3","assets/socle/interface/habit/accueil-hiver.webp","assets/socle/interface/habit/accueil.webp","assets/socle/interface/habit/actif.webp","assets/socle/interface/habit/b1.webp","assets/socle/interface/habit/b2.webp","assets/socle/interface/habit/b3.webp","assets/socle/interface/habit/bulle.webp","assets/socle/interface/habit/cadre-fete.webp","assets/socle/interface/habit/cadre.webp","assets/socle/interface/habit/capsule.webp","assets/socle/interface/habit/carte.webp","assets/socle/interface/habit/choisie.webp","assets/socle/interface/habit/feuille.webp","assets/socle/interface/habit/onglet.webp","assets/socle/interface/habit/plaque.webp","assets/socle/interface/habit/rond.webp","assets/socle/interface/habit/rondb.webp","assets/socle/interface/habit/rondor.webp","assets/socle/interface/habit/sceau.svg","assets/socle/interface/habit/titre-ambre.webp","assets/socle/interface/habit/titre-or.webp","assets/socle/interface/habit/titre-prune.webp","assets/socle/interface/habit/titre-rouge.webp","assets/socle/interface/habit/titre.webp","assets/socle/interface/habitants.svg","assets/socle/interface/icone-jeu.webp","assets/socle/interface/icone.svg","assets/socle/interface/logo-180.png","assets/socle/interface/logo-192.png","assets/socle/interface/lune.svg","assets/socle/interface/polices/alegreya-800.woff2","assets/socle/interface/polices/alegreya-sans-500.woff2","assets/socle/interface/polices/alegreya-sans-700.woff2","assets/socle/interface/polices/alegreya-sans-800.woff2","assets/socle/interface/polices/cinzel-700.woff2","assets/socle/interface/polices/signes.woff2","assets/socle/interface/soleil.svg","assets/socle/rendu/arbre-a.webp","assets/socle/rendu/arbre-b.webp","assets/socle/rendu/arbre-c.webp","assets/socle/rendu/arbre-d.webp","assets/socle/rendu/arbre-e.webp","assets/socle/rendu/arbre-f.webp","assets/socle/rendu/buisson-b.webp","assets/socle/rendu/buisson-c.webp","assets/socle/rendu/buisson-d.webp","assets/socle/rendu/buisson.webp","assets/socle/rendu/bulle.svg","assets/socle/rendu/cadenas.svg","assets/socle/rendu/decor-cactus.svg","assets/socle/rendu/decor-rocher.svg","assets/socle/rendu/decor-touffe.svg","assets/socle/rendu/drapeau.svg","assets/socle/rendu/echafaudage.webp","assets/socle/rendu/etape-camp.svg","assets/socle/rendu/etape-donjon.svg","assets/socle/rendu/etape-ruine.svg","assets/socle/rendu/monde/ressource-bosquet.webp","assets/socle/rendu/monde/ressource-champ.webp","assets/socle/rendu/monde/ressource-filon.webp","assets/socle/rendu/personnage.svg","assets/socle/rendu/poste-apport.svg","assets/socle/rendu/poste-atelier.svg","assets/socle/rendu/poste-sortie.svg","assets/socle/rendu/poteau-de-la-carte.svg","assets/socle/rendu/rocher.webp","assets/socle/rendu/sol-herbe.webp","assets/tycoon/dalles/dalle-a-prix.webp","assets/tycoon/ferme-1.webp","assets/tycoon/interieurs/champ-mur-propre.webp","assets/tycoon/interieurs/champ-pousse-propre.webp","assets/tycoon/interieurs/champ-propre.webp","assets/tycoon/interieurs/comptoir-propre.webp","assets/tycoon/interieurs/meuble-ferme-etabli.webp","assets/tycoon/interieurs/meuble-ferme-foin.webp","assets/tycoon/interieurs/meuble-ferme-sacs.webp","assets/tycoon/interieurs/meuble-ferme-tonneau.webp","assets/tycoon/interieurs/piece-ferme-1.webp","assets/tycoon/interieurs/piece-ferme-devant.webp","assets/tycoon/personnages/client-gourmand.webp","assets/tycoon/personnages/client-presse.webp","assets/tycoon/personnages/client-riche.webp","assets/tycoon/personnages/client-villageois.webp","assets/tycoon/poste-champ-mur.svg","assets/tycoon/poste-champ-pousse.svg","assets/tycoon/poste-comptoir.svg","assets/tycoon/poste-etagere-vide.svg","assets/tycoon/poste-etagere.svg","assets/tycoon/poste-grenier.svg","assets/tycoon/poste-reserve.svg","assets/ville/manoir-1.webp","code/accueil.js","code/guerre-1.js","code/guerre-2.js","code/interface.js","code/monde.js","code/pieces.js","code/progression.js","code/rendu.js","code/tycoon.js","code/ville.js","donnees/accueil.fr.json","donnees/jeu.fr.json","donnees/jeu.json","assets/guerre/armurerie-1.svg","assets/guerre/armurerie-1.webp","assets/guerre/armurerie-10.svg","assets/guerre/armurerie-10.webp","assets/guerre/armurerie-4.svg","assets/guerre/armurerie-4.webp","assets/guerre/armurerie-7.svg","assets/guerre/armurerie-7.webp","assets/guerre/armurerie-ruine.svg","assets/guerre/armurerie-ruine.webp","assets/guerre/bete-aigle.svg","assets/guerre/bete-loup.svg","assets/guerre/bete-ours.svg","assets/guerre/bete-sanglier.svg","assets/guerre/camp_entrainement-1.svg","assets/guerre/camp_entrainement-1.webp","assets/guerre/camp_entrainement-10.svg","assets/guerre/camp_entrainement-10.webp","assets/guerre/camp_entrainement-4.svg","assets/guerre/camp_entrainement-4.webp","assets/guerre/camp_entrainement-7.svg","assets/guerre/camp_entrainement-7.webp","assets/guerre/camp_entrainement-ruine.svg","assets/guerre/camp_entrainement-ruine.webp","assets/guerre/capacites/charge.webp","assets/guerre/capacites/coup_fatal.webp","assets/guerre/capacites/coup_puissant.webp","assets/guerre/capacites/curee.webp","assets/guerre/capacites/deferlement.webp","assets/guerre/capacites/forteresse.webp","assets/guerre/capacites/grand_remede.webp","assets/guerre/capacites/morsure.webp","assets/guerre/capacites/pluie_de_fleches.webp","assets/guerre/capacites/remede.webp","assets/guerre/capacites/rempart.webp","assets/guerre/capacites/rugissement.webp","assets/guerre/engin-belier.svg","assets/guerre/engin-catapulte.svg","assets/guerre/ennemi-arbaletrier_a_ressort.svg","assets/guerre/ennemi-brute.svg","assets/guerre/ennemi-chef_de_camp.svg","assets/guerre/ennemi-chevalier_creux.svg","assets/guerre/ennemi-colosse_de_boue.svg","assets/guerre/ennemi-colosse_de_fer.svg","assets/guerre/ennemi-foreuse_de_siege.svg","assets/guerre/ennemi-frondeur.svg","assets/guerre/ennemi-gardien_de_pierre.svg","assets/guerre/ennemi-golem_a_vapeur.svg","assets/guerre/ennemi-goule_des_tertres.svg","assets/guerre/ennemi-grand_horloger.svg","assets/guerre/ennemi-grouillant.svg","assets/guerre/ennemi-maraudeur.svg","assets/guerre/ennemi-mere_colonie.svg","assets/guerre/ennemi-os_errant.svg","assets/guerre/ennemi-piqueuse.svg","assets/guerre/ennemi-reine_de_l_essaim.svg","assets/guerre/ennemi-rodeur_des_grottes.svg","assets/guerre/ennemi-roi_des_tertres.svg","assets/guerre/ennemi-rouage_fureteur.svg","assets/guerre/ennemi-seigneur_des_pillards.svg","assets/guerre/ennemi-tisseuse_geante.svg","assets/guerre/ennemi-titan_de_roche.svg","assets/guerre/ennemi-veilleur_sans_visage.svg","assets/guerre/fonds/camp.webp","assets/guerre/fonds/donjon.webp","assets/guerre/fonds/interieur.webp","assets/guerre/fonds/rempart.webp","assets/guerre/fonds/route.webp","assets/guerre/heros-archere.svg","assets/guerre/heros-bucheron.svg","assets/guerre/heros-chevaliere.svg","assets/guerre/heros-compagnon.svg","assets/guerre/heros-eclaireur.svg","assets/guerre/heros-garde.svg","assets/guerre/heros-herboriste.svg","assets/guerre/heros-veilleuse.svg","assets/guerre/menagerie-1.svg","assets/guerre/menagerie-1.webp","assets/guerre/menagerie-10.svg","assets/guerre/menagerie-10.webp","assets/guerre/menagerie-4.svg","assets/guerre/menagerie-4.webp","assets/guerre/menagerie-7.svg","assets/guerre/menagerie-7.webp","assets/guerre/menagerie-ruine.svg","assets/guerre/menagerie-ruine.webp","assets/guerre/monde/capitale-liberee.webp","assets/guerre/monde/capitale-prise.webp","assets/guerre/monde/village-libere.webp","assets/guerre/monde/village-pris.webp","assets/guerre/personnage-portrait.webp","assets/guerre/personnage.webp","assets/guerre/personnages/bete-aigle-portrait.webp","assets/guerre/personnages/bete-aigle.webp","assets/guerre/personnages/bete-loup-portrait.webp","assets/guerre/personnages/bete-loup.webp","assets/guerre/personnages/bete-ours-portrait.webp","assets/guerre/personnages/bete-ours.webp","assets/guerre/personnages/bete-sanglier-portrait.webp","assets/guerre/personnages/bete-sanglier.webp","assets/guerre/personnages/engin-belier.webp","assets/guerre/personnages/engin-catapulte.webp","assets/guerre/personnages/ennemi-arbaletrier_a_ressort-portrait.webp","assets/guerre/personnages/ennemi-arbaletrier_a_ressort.webp","assets/guerre/personnages/ennemi-bete_des_ronces.webp","assets/guerre/personnages/ennemi-brute-portrait.webp","assets/guerre/personnages/ennemi-brute.webp","assets/guerre/personnages/ennemi-chef_de_camp-portrait.webp","assets/guerre/personnages/ennemi-chef_de_camp.webp","assets/guerre/personnages/ennemi-chevalier_creux-portrait.webp","assets/guerre/personnages/ennemi-chevalier_creux.webp","assets/guerre/personnages/ennemi-colosse_de_boue-portrait.webp","assets/guerre/personnages/ennemi-colosse_de_boue.webp","assets/guerre/personnages/ennemi-colosse_de_fer-portrait.webp","assets/guerre/personnages/ennemi-colosse_de_fer.webp","assets/guerre/personnages/ennemi-foreuse_de_siege-portrait.webp","assets/guerre/personnages/ennemi-foreuse_de_siege.webp","assets/guerre/personnages/ennemi-frondeur-portrait.webp","assets/guerre/personnages/ennemi-frondeur.webp","assets/guerre/personnages/ennemi-gardien_de_pierre-portrait.webp","assets/guerre/personnages/ennemi-gardien_de_pierre.webp","assets/guerre/personnages/ennemi-golem_a_vapeur-portrait.webp","assets/guerre/personnages/ennemi-golem_a_vapeur.webp","assets/guerre/personnages/ennemi-golem_de_mousse.webp","assets/guerre/personnages/ennemi-goule_des_tertres-portrait.webp","assets/guerre/personnages/ennemi-goule_des_tertres.webp","assets/guerre/personnages/ennemi-grand_corbeau.webp","assets/guerre/personnages/ennemi-grand_horloger-portrait.webp","assets/guerre/personnages/ennemi-grand_horloger.webp","assets/guerre/personnages/ennemi-grouillant-portrait.webp","assets/guerre/personnages/ennemi-grouillant.webp","assets/guerre/personnages/ennemi-maraudeur-portrait.webp","assets/guerre/personnages/ennemi-maraudeur.webp","assets/guerre/personnages/ennemi-mere_colonie-portrait.webp","assets/guerre/personnages/ennemi-mere_colonie.webp","assets/guerre/personnages/ennemi-os_errant-portrait.webp","assets/guerre/personnages/ennemi-os_errant.webp","assets/guerre/personnages/ennemi-piqueuse-portrait.webp","assets/guerre/personnages/ennemi-piqueuse.webp","assets/guerre/personnages/ennemi-reine_de_l_essaim-portrait.webp","assets/guerre/personnages/ennemi-reine_de_l_essaim.webp","assets/guerre/personnages/ennemi-rodeur_des_grottes-portrait.webp","assets/guerre/personnages/ennemi-rodeur_des_grottes.webp","assets/guerre/personnages/ennemi-roi_des_tertres-portrait.webp","assets/guerre/personnages/ennemi-roi_des_tertres.webp","assets/guerre/personnages/ennemi-rouage_fureteur-portrait.webp","assets/guerre/personnages/ennemi-rouage_fureteur.webp","assets/guerre/personnages/ennemi-seigneur_des_pillards-portrait.webp","assets/guerre/personnages/ennemi-seigneur_des_pillards.webp","assets/guerre/personnages/ennemi-tisseuse_geante-portrait.webp","assets/guerre/personnages/ennemi-tisseuse_geante.webp","assets/guerre/personnages/ennemi-titan_de_roche-portrait.webp","assets/guerre/personnages/ennemi-titan_de_roche.webp","assets/guerre/personnages/ennemi-tortue_des_marais.webp","assets/guerre/personnages/ennemi-veilleur_sans_visage-portrait.webp","assets/guerre/personnages/ennemi-veilleur_sans_visage.webp","assets/guerre/personnages/heros-archere-portrait.webp","assets/guerre/personnages/heros-archere.webp","assets/guerre/personnages/heros-bucheron-portrait.webp","assets/guerre/personnages/heros-bucheron.webp","assets/guerre/personnages/heros-chevaliere-portrait.webp","assets/guerre/personnages/heros-chevaliere.webp","assets/guerre/personnages/heros-compagnon-portrait.webp","assets/guerre/personnages/heros-compagnon.webp","assets/guerre/personnages/heros-eclaireur-portrait.webp","assets/guerre/personnages/heros-eclaireur.webp","assets/guerre/personnages/heros-garde-portrait.webp","assets/guerre/personnages/heros-garde.webp","assets/guerre/personnages/heros-herboriste-portrait.webp","assets/guerre/personnages/heros-herboriste.webp","assets/guerre/personnages/heros-veilleuse-portrait.webp","assets/guerre/personnages/heros-veilleuse.webp","assets/guerre/personnages/personnage-dos-pas1.webp","assets/guerre/personnages/personnage-dos-pas2.webp","assets/guerre/personnages/personnage-dos.webp","assets/guerre/personnages/personnage-droite-pas1.webp","assets/guerre/personnages/personnage-droite-pas2.webp","assets/guerre/personnages/personnage-droite.webp","assets/guerre/personnages/personnage-face-pas1.webp","assets/guerre/personnages/personnage-face-pas2.webp","assets/guerre/personnages/personnage-gauche.webp","assets/guerre/personnages/personnage-v2-dos-pas1.webp","assets/guerre/personnages/personnage-v2-dos-pas2.webp","assets/guerre/personnages/personnage-v2-droite-pas1.webp","assets/guerre/personnages/personnage-v2-droite-pas2.webp","assets/guerre/personnages/personnage-v2-face-pas1.webp","assets/guerre/personnages/personnage-v2-face-pas2.webp","assets/guerre/personnages/personnage-v3-dos-pas1.webp","assets/guerre/personnages/personnage-v3-dos-pas2.webp","assets/guerre/personnages/personnage-v3-droite-pas1.webp","assets/guerre/personnages/personnage-v3-droite-pas2.webp","assets/guerre/personnages/personnage-v3-face-pas1.webp","assets/guerre/personnages/personnage-v3-face-pas2.webp","assets/guerre/personnages/personnage-v4-dos-pas1.webp","assets/guerre/personnages/personnage-v4-dos-pas2.webp","assets/guerre/personnages/personnage-v4-droite-pas1.webp","assets/guerre/personnages/personnage-v4-droite-pas2.webp","assets/guerre/personnages/personnage-v4-face-pas1.webp","assets/guerre/personnages/personnage-v4-face-pas2.webp","assets/guerre/personnages/personnage-visage-1-brune.webp","assets/guerre/personnages/personnage-visage-1-noire.webp","assets/guerre/personnages/personnage-visage-1.webp","assets/guerre/personnages/personnage-visage-2-brune.webp","assets/guerre/personnages/personnage-visage-2-noire.webp","assets/guerre/personnages/personnage-visage-2.webp","assets/guerre/personnages/personnage-visage-3-brune.webp","assets/guerre/personnages/personnage-visage-3-noire.webp","assets/guerre/personnages/personnage-visage-3.webp","assets/guerre/personnages/personnage-visage-4-brune.webp","assets/guerre/personnages/personnage-visage-4-noire.webp","assets/guerre/personnages/personnage-visage-4.webp","assets/guerre/personnages/troupe-archers-portrait.webp","assets/guerre/personnages/troupe-archers.webp","assets/guerre/personnages/troupe-cavalerie-portrait.webp","assets/guerre/personnages/troupe-cavalerie.webp","assets/guerre/personnages/troupe-infanterie-portrait.webp","assets/guerre/personnages/troupe-infanterie.webp","assets/guerre/personnages/zones/personnage-dos-pas1-zones.webp","assets/guerre/personnages/zones/personnage-dos-pas2-zones.webp","assets/guerre/personnages/zones/personnage-dos-zones.webp","assets/guerre/personnages/zones/personnage-droite-pas1-zones.webp","assets/guerre/personnages/zones/personnage-droite-pas2-zones.webp","assets/guerre/personnages/zones/personnage-droite-zones.webp","assets/guerre/personnages/zones/personnage-face-pas1-zones.webp","assets/guerre/personnages/zones/personnage-face-pas2-zones.webp","assets/guerre/personnages/zones/personnage-gauche-zones.webp","assets/guerre/personnages/zones/personnage-zones.webp","assets/guerre/pieges-1.svg","assets/guerre/pieges-1.webp","assets/guerre/pieges-10.svg","assets/guerre/pieges-10.webp","assets/guerre/pieges-4.svg","assets/guerre/pieges-4.webp","assets/guerre/pieges-7.svg","assets/guerre/pieges-7.webp","assets/guerre/pieges-ruine.svg","assets/guerre/pieges-ruine.webp","assets/guerre/porte_des_expeditions-1.svg","assets/guerre/porte_des_expeditions-1.webp","assets/guerre/porte_des_expeditions-10.svg","assets/guerre/porte_des_expeditions-10.webp","assets/guerre/porte_des_expeditions-4.svg","assets/guerre/porte_des_expeditions-4.webp","assets/guerre/porte_des_expeditions-7.svg","assets/guerre/porte_des_expeditions-7.webp","assets/guerre/porte_des_expeditions-ruine.svg","assets/guerre/porte_des_expeditions-ruine.webp","assets/guerre/remparts-1-cote.webp","assets/guerre/remparts-1.svg","assets/guerre/remparts-1.webp","assets/guerre/remparts-10-cote.webp","assets/guerre/remparts-10.svg","assets/guerre/remparts-10.webp","assets/guerre/remparts-4-cote.webp","assets/guerre/remparts-4.svg","assets/guerre/remparts-4.webp","assets/guerre/remparts-7.svg","assets/guerre/remparts-ruine-cote.webp","assets/guerre/remparts-ruine.svg","assets/guerre/remparts-ruine.webp","assets/guerre/routes/route-borne.webp","assets/guerre/routes/route-chariot.webp","assets/guerre/routes/route-coffre.webp","assets/guerre/routes/route-pont.webp","assets/guerre/routes/route-poste-repris.webp","assets/guerre/routes/route-poste-tenu.webp","assets/guerre/stats/agilite.webp","assets/guerre/stats/esprit.webp","assets/guerre/stats/etoile.webp","assets/guerre/stats/fleche-de-niveau.webp","assets/guerre/stats/force.webp","assets/guerre/stats/vitalite.webp","assets/guerre/tour_de_guet-1.svg","assets/guerre/tour_de_guet-1.webp","assets/guerre/tour_de_guet-10.svg","assets/guerre/tour_de_guet-10.webp","assets/guerre/tour_de_guet-4.svg","assets/guerre/tour_de_guet-4.webp","assets/guerre/tour_de_guet-7.svg","assets/guerre/tour_de_guet-7.webp","assets/guerre/tour_de_guet-ruine.svg","assets/guerre/tour_de_guet-ruine.webp","assets/guerre/tours-1-gauche.webp","assets/guerre/tours-1.svg","assets/guerre/tours-1.webp","assets/guerre/tours-10-gauche.webp","assets/guerre/tours-10.svg","assets/guerre/tours-10.webp","assets/guerre/tours-4-gauche.webp","assets/guerre/tours-4.svg","assets/guerre/tours-4.webp","assets/guerre/tours-7.svg","assets/guerre/tours-ruine-gauche.webp","assets/guerre/tours-ruine.svg","assets/guerre/tours-ruine.webp","assets/guerre/troupe-archers.svg","assets/guerre/troupe-cavalerie.svg","assets/guerre/troupe-infanterie.svg","assets/guerre/ville-bastion_du_seigneur.svg","assets/guerre/ville-citadelle_de_roche.svg","assets/guerre/ville-fort_des_pillards.svg","assets/guerre/ville-ruche_creuse.svg","assets/guerre/villes/ville-bastion_du_seigneur.webp","assets/guerre/villes/ville-citadelle_de_roche.webp","assets/guerre/villes/ville-fort_des_pillards.webp","assets/guerre/villes/ville-ruche_creuse.webp","assets/socle/economie/cle_commune.webp","assets/socle/economie/cle_epique.webp","assets/socle/economie/cle_rare.webp","assets/socle/effets/exemple-batiment.svg","assets/socle/effets/musiques/ambiance-jour.mp3","assets/socle/effets/musiques/ambiance-nuit.mp3","assets/socle/effets/musiques/ambiance-taverne.mp3","assets/socle/effets/musiques/combat.mp3","assets/socle/effets/musiques/jour.mp3","assets/socle/effets/musiques/nuit.mp3","assets/socle/effets/musiques/taverne.mp3","assets/socle/interface/logo-512.png","assets/socle/interface/logo-masquable-512.png","assets/socle/progression/banniere-royale.webp","assets/socle/progression/carnet.svg","assets/socle/progression/couronne.webp","assets/socle/progression/medaille-de-renommee.webp","assets/socle/progression/page-du-journal.webp","assets/socle/progression/portrait-regent.webp","assets/socle/progression/portrait-seigneur-bastion.webp","assets/socle/progression/portrait-seigneur-carrier.webp","assets/socle/progression/portrait-seigneur-pillard.webp","assets/socle/progression/portrait-seigneur-ruche.webp","assets/socle/progression/rang-baron.webp","assets/socle/progression/rang-comte.webp","assets/socle/progression/rang-duc.webp","assets/socle/progression/rang-heritier.webp","assets/socle/progression/rang-roi.webp","assets/socle/progression/rang-seigneur.webp","assets/socle/progression/trone.webp","assets/socle/rendu/carte/blason-des-villes.webp","assets/socle/rendu/carte/drapeau.webp","assets/socle/rendu/carte/etape-camp.webp","assets/socle/rendu/carte/etape-donjon.webp","assets/socle/rendu/carte/etape-ruine.webp","assets/socle/rendu/carte/poteau-de-la-carte.webp","assets/socle/rendu/decor-cactus.webp","assets/socle/rendu/decor-touffe.webp","assets/socle/rendu/monde-sol-foret.webp","assets/socle/rendu/monde-sol-plaine.webp","assets/socle/rendu/monde-sol-roche.webp","assets/socle/rendu/monde-sol-sable.webp","assets/socle/rendu/monde/banniere-de-guilde.webp","assets/socle/rendu/monde/bete-du-monde-cerf.webp","assets/socle/rendu/monde/bete-du-monde-chariot.webp","assets/socle/rendu/monde/bete-du-monde-corbeaux.webp","assets/socle/rendu/monde/donjon-ferme.webp","assets/socle/rendu/monde/donjon-ouvert.webp","assets/socle/rendu/monde/monde-bastion.webp","assets/socle/rendu/monde/monde-camp.webp","assets/socle/rendu/monde/monde-lac.webp","assets/socle/rendu/monde/monde-pillards.webp","assets/socle/rendu/monde/monde-pont.webp","assets/socle/rendu/monde/monde-pre.webp","assets/socle/rendu/monde/monde-roche.webp","assets/socle/rendu/monde/monde-ruche.webp","assets/socle/rendu/monde/monde-ruine.webp","assets/socle/rendu/monde/royaume-1.webp","assets/socle/rendu/monde/royaume-2.webp","assets/socle/rendu/monde/royaume-3.webp","assets/socle/rendu/monde/royaume-4.webp","assets/socle/rendu/sol-herbe.png","assets/tycoon/alchimiste-1.svg","assets/tycoon/alchimiste-1.webp","assets/tycoon/alchimiste-10.svg","assets/tycoon/alchimiste-10.webp","assets/tycoon/alchimiste-4.svg","assets/tycoon/alchimiste-4.webp","assets/tycoon/alchimiste-7.svg","assets/tycoon/alchimiste-7.webp","assets/tycoon/alchimiste-ruine.svg","assets/tycoon/alchimiste-ruine.webp","assets/tycoon/banque-1.svg","assets/tycoon/banque-1.webp","assets/tycoon/banque-10.svg","assets/tycoon/banque-10.webp","assets/tycoon/banque-4.svg","assets/tycoon/banque-4.webp","assets/tycoon/banque-7.svg","assets/tycoon/banque-7.webp","assets/tycoon/banque-ruine.svg","assets/tycoon/banque-ruine.webp","assets/tycoon/blason-des-villes.svg","assets/tycoon/boulangerie-1.svg","assets/tycoon/boulangerie-1.webp","assets/tycoon/boulangerie-10.svg","assets/tycoon/boulangerie-10.webp","assets/tycoon/boulangerie-4.svg","assets/tycoon/boulangerie-4.webp","assets/tycoon/boulangerie-7.svg","assets/tycoon/boulangerie-7.webp","assets/tycoon/boulangerie-ruine.svg","assets/tycoon/boulangerie-ruine.webp","assets/tycoon/carriere-1.svg","assets/tycoon/carriere-1.webp","assets/tycoon/carriere-10.svg","assets/tycoon/carriere-10.webp","assets/tycoon/carriere-4.svg","assets/tycoon/carriere-4.webp","assets/tycoon/carriere-7.svg","assets/tycoon/carriere-7.webp","assets/tycoon/carriere-ruine.svg","assets/tycoon/carriere-ruine.webp","assets/tycoon/client-gourmand.svg","assets/tycoon/client-presse.svg","assets/tycoon/client-riche.svg","assets/tycoon/client-villageois.svg","assets/tycoon/dalles/caisse-de-meuble.webp","assets/tycoon/dalles/dalle-prete.webp","assets/tycoon/dalles/pile-de-pieces.webp","assets/tycoon/entrepot-1.svg","assets/tycoon/entrepot-1.webp","assets/tycoon/entrepot-10.svg","assets/tycoon/entrepot-10.webp","assets/tycoon/entrepot-4.svg","assets/tycoon/entrepot-4.webp","assets/tycoon/entrepot-7.svg","assets/tycoon/entrepot-7.webp","assets/tycoon/entrepot-ruine.svg","assets/tycoon/entrepot-ruine.webp","assets/tycoon/ferme-1.svg","assets/tycoon/ferme-10.svg","assets/tycoon/ferme-10.webp","assets/tycoon/ferme-4.svg","assets/tycoon/ferme-4.webp","assets/tycoon/ferme-7.svg","assets/tycoon/ferme-7.webp","assets/tycoon/ferme-ruine.svg","assets/tycoon/ferme-ruine.webp","assets/tycoon/forge/piece-arme-acier.webp","assets/tycoon/forge/piece-arme-fer.webp","assets/tycoon/forge/piece-arme-royal.webp","assets/tycoon/forge/piece-casque-acier.webp","assets/tycoon/forge/piece-casque-fer.webp","assets/tycoon/forge/piece-casque-royal.webp","assets/tycoon/forge/piece-plastron-acier.webp","assets/tycoon/forge/piece-plastron-fer.webp","assets/tycoon/forge/piece-plastron-royal.webp","assets/tycoon/forgeron-1.svg","assets/tycoon/forgeron-1.webp","assets/tycoon/forgeron-10.svg","assets/tycoon/forgeron-10.webp","assets/tycoon/forgeron-4.svg","assets/tycoon/forgeron-4.webp","assets/tycoon/forgeron-7.svg","assets/tycoon/forgeron-7.webp","assets/tycoon/forgeron-ruine.svg","assets/tycoon/forgeron-ruine.webp","assets/tycoon/interieurs/apport-propre.webp","assets/tycoon/interieurs/apport-sale.webp","assets/tycoon/interieurs/atelier-alchimiste-propre.webp","assets/tycoon/interieurs/atelier-boulangerie-propre.webp","assets/tycoon/interieurs/atelier-carriere-propre.webp","assets/tycoon/interieurs/atelier-forgeron-propre.webp","assets/tycoon/interieurs/atelier-mine-propre.webp","assets/tycoon/interieurs/atelier-moulin-propre.webp","assets/tycoon/interieurs/atelier-propre.webp","assets/tycoon/interieurs/atelier-sale.webp","assets/tycoon/interieurs/atelier-scierie-propre.webp","assets/tycoon/interieurs/champ-sale.webp","assets/tycoon/interieurs/comptoir-sale.webp","assets/tycoon/interieurs/coupe-piece-achevee.webp","assets/tycoon/interieurs/etal-pleine-propre.webp","assets/tycoon/interieurs/etal-propre.webp","assets/tycoon/interieurs/etal-sale.webp","assets/tycoon/interieurs/etal-vide-propre.webp","assets/tycoon/interieurs/ferme-propre.webp","assets/tycoon/interieurs/ferme-sale.webp","assets/tycoon/interieurs/grenier-propre.webp","assets/tycoon/interieurs/grenier-sale.webp","assets/tycoon/interieurs/magasin-propre.webp","assets/tycoon/interieurs/magasin-sale.webp","assets/tycoon/interieurs/meuble-magasin-caisse.webp","assets/tycoon/interieurs/meuble-magasin-jarres.webp","assets/tycoon/interieurs/meuble-magasin-plante.webp","assets/tycoon/interieurs/meuble-magasin-tonneau.webp","assets/tycoon/interieurs/piece-alchimiste-1.webp","assets/tycoon/interieurs/piece-boulangerie-1.webp","assets/tycoon/interieurs/piece-carriere-1.webp","assets/tycoon/interieurs/piece-ferme-10.webp","assets/tycoon/interieurs/piece-ferme-4.webp","assets/tycoon/interieurs/piece-ferme-7.webp","assets/tycoon/interieurs/piece-forgeron-1.webp","assets/tycoon/interieurs/piece-magasin-1.webp","assets/tycoon/interieurs/piece-magasin-10.webp","assets/tycoon/interieurs/piece-magasin-4.webp","assets/tycoon/interieurs/piece-magasin-7.webp","assets/tycoon/interieurs/piece-magasin-devant.webp","assets/tycoon/interieurs/piece-mine-1.webp","assets/tycoon/interieurs/piece-moulin-1.webp","assets/tycoon/interieurs/piece-scierie-1.webp","assets/tycoon/interieurs/reserve-propre.webp","assets/tycoon/interieurs/reserve-sale.webp","assets/tycoon/interieurs/sortie-propre.webp","assets/tycoon/interieurs/sortie-sale.webp","assets/tycoon/magasin-1.svg","assets/tycoon/magasin-1.webp","assets/tycoon/magasin-10.svg","assets/tycoon/magasin-10.webp","assets/tycoon/magasin-4.svg","assets/tycoon/magasin-4.webp","assets/tycoon/magasin-7.svg","assets/tycoon/magasin-7.webp","assets/tycoon/magasin-ruine.svg","assets/tycoon/magasin-ruine.webp","assets/tycoon/marche-1.svg","assets/tycoon/marche-1.webp","assets/tycoon/marche-10.svg","assets/tycoon/marche-10.webp","assets/tycoon/marche-4.svg","assets/tycoon/marche-4.webp","assets/tycoon/marche-7.svg","assets/tycoon/marche-7.webp","assets/tycoon/marche-ruine.svg","assets/tycoon/marche-ruine.webp","assets/tycoon/mine-1.svg","assets/tycoon/mine-1.webp","assets/tycoon/mine-10.svg","assets/tycoon/mine-10.webp","assets/tycoon/mine-4.svg","assets/tycoon/mine-4.webp","assets/tycoon/mine-7.svg","assets/tycoon/mine-7.webp","assets/tycoon/mine-ruine.svg","assets/tycoon/mine-ruine.webp","assets/tycoon/moulin-1-ailes.webp","assets/tycoon/moulin-1-corps.webp","assets/tycoon/moulin-1.svg","assets/tycoon/moulin-1.webp","assets/tycoon/moulin-10-ailes.webp","assets/tycoon/moulin-10-corps.webp","assets/tycoon/moulin-10.svg","assets/tycoon/moulin-10.webp","assets/tycoon/moulin-4-ailes.webp","assets/tycoon/moulin-4-corps.webp","assets/tycoon/moulin-4.svg","assets/tycoon/moulin-4.webp","assets/tycoon/moulin-7-ailes.webp","assets/tycoon/moulin-7-corps.webp","assets/tycoon/moulin-7.svg","assets/tycoon/moulin-7.webp","assets/tycoon/moulin-ruine.svg","assets/tycoon/moulin-ruine.webp","assets/tycoon/reputation.svg","assets/tycoon/scierie-1.svg","assets/tycoon/scierie-1.webp","assets/tycoon/scierie-10.svg","assets/tycoon/scierie-10.webp","assets/tycoon/scierie-4.svg","assets/tycoon/scierie-4.webp","assets/tycoon/scierie-7.svg","assets/tycoon/scierie-7.webp","assets/tycoon/scierie-ruine.svg","assets/tycoon/scierie-ruine.webp","assets/tycoon/tableau-des-commandes.svg","assets/tycoon/tableau-des-commandes.webp","assets/ville/coffres/coffre-commun-ouvert.webp","assets/ville/coffres/coffre-commun.webp","assets/ville/coffres/coffre-epique-ouvert.webp","assets/ville/coffres/coffre-epique.webp","assets/ville/coffres/coffre-rare-ouvert.webp","assets/ville/coffres/coffre-rare.webp","assets/ville/decorations/banc.webp","assets/ville/decorations/banniere.webp","assets/ville/decorations/cadran.webp","assets/ville/decorations/fontaine.webp","assets/ville/decorations/jardin.webp","assets/ville/decorations/lampadaire.webp","assets/ville/decorations/puits.webp","assets/ville/decorations/statue.webp","assets/ville/decorations/tonnelle.webp","assets/ville/hopital-1.svg","assets/ville/hopital-1.webp","assets/ville/hopital-10.svg","assets/ville/hopital-10.webp","assets/ville/hopital-4.svg","assets/ville/hopital-4.webp","assets/ville/hopital-7.svg","assets/ville/hopital-7.webp","assets/ville/hopital-ruine.svg","assets/ville/hopital-ruine.webp","assets/ville/interieurs/avis-heros-propre.webp","assets/ville/interieurs/avis-heros-sale.webp","assets/ville/interieurs/comptoir-taverne-propre.webp","assets/ville/interieurs/comptoir-taverne-sale.webp","assets/ville/interieurs/meuble-taverne-banc.webp","assets/ville/interieurs/meuble-taverne-plante.webp","assets/ville/interieurs/meuble-taverne-pots.webp","assets/ville/interieurs/meuble-taverne-tonneaux.webp","assets/ville/interieurs/piece-manoir-1.webp","assets/ville/interieurs/piece-taverne-1.webp","assets/ville/interieurs/table-propre.webp","assets/ville/interieurs/table-sale.webp","assets/ville/interieurs/tableau-gerants-propre.webp","assets/ville/interieurs/tableau-gerants-sale.webp","assets/ville/logements-1.svg","assets/ville/logements-1.webp","assets/ville/logements-10.svg","assets/ville/logements-10.webp","assets/ville/logements-4.svg","assets/ville/logements-4.webp","assets/ville/logements-7.svg","assets/ville/logements-7.webp","assets/ville/logements-ruine.svg","assets/ville/logements-ruine.webp","assets/ville/manoir-1.svg","assets/ville/manoir-10.svg","assets/ville/manoir-10.webp","assets/ville/manoir-4.svg","assets/ville/manoir-4.webp","assets/ville/manoir-7.svg","assets/ville/manoir-7.webp","assets/ville/manoir-ruine.svg","assets/ville/manoir-ruine.webp","assets/ville/personnages/villageois.webp","assets/ville/poste-avis-heros.svg","assets/ville/poste-comptoir-taverne.svg","assets/ville/poste-table.svg","assets/ville/poste-tableau-gerants.svg","assets/ville/taverne-1.svg","assets/ville/taverne-1.webp","assets/ville/taverne-10.svg","assets/ville/taverne-10.webp","assets/ville/taverne-4.svg","assets/ville/taverne-4.webp","assets/ville/taverne-7.svg","assets/ville/taverne-7.webp","assets/ville/taverne-ruine.svg","assets/ville/taverne-ruine.webp","assets/ville/temple-1.svg","assets/ville/temple-1.webp","assets/ville/temple-10.svg","assets/ville/temple-10.webp","assets/ville/temple-4.svg","assets/ville/temple-4.webp","assets/ville/temple-7.svg","assets/ville/temple-7.webp","assets/ville/temple-ruine.svg","assets/ville/temple-ruine.webp","assets/ville/villageois.svg","donnees/accueil.en.json","donnees/accueil.es.json","donnees/jeu.en.json","donnees/jeu.es.json"];
const EMPREINTES = ["a4d2d030256e","a513826246a7","e92ddef111ba","d2f4bac2c89d","a463d8983354","481b2f6f354d","f22c1d6a6302","ad47f88224cd","f37d7c121711","25cdb27b9e6e","b4362cd7e33e","bc25e89ac486","42455d5d9792","9d3d75b3583c","ea66efd4fd61","edc047a3a0f3","a62ebd4e2d03","a50f8a2e50b1","7e82bebef085","ec1fd6a7404f","93c6beed4e7e","37fe7a811d0a","89fc893d5941","de2a78314efe","07391fd55fb0","73dd4433438f","0079b577a97b","91d209d563b8","3551a5fe9e83","92b28d244dd7","13e53052ac1c","4a0a66e7d603","6a601a25771a","977faed37236","a09cfa7f0150","ccbd4ffc03f6","252e0313b0c8","b1205a0ec65f","bd7e07e94e91","fd4229661e6d","028d12766278","bc6ecfd3aa71","9046658f1b48","71990dd284f7","03f9512f8440","641c643c7551","46b7429bb8a1","055d6d4eabc9","8f425add537e","5f867d9526df","f802b4d67612","a4bcad985a94","d26ac1869f81","686d93b4b87a","3b53549c6d00","84403628871e","081b72a5f523","8a04562ca3a6","7859490a91fb","2350cf205521","dc932d64e95e","c735bc582b29","be527e1c3411","32bf232471e2","b70f24f5a3e4","ae1ec629da58","50cb9fca3220","504ff02c6f15","1a96665f98e5","d858b25983c0","616630667259","afd098c98c36","cc6af7c8bdf6","02016c7a4a35","8b9cfb9d87f5","da8e900f8b75","486ea91c7586","ae2781e8fc7d","bd8f137193a1","c07009eb3320","b05a878a29ce","9bc314eeff2e","9393d3e78836","a847ade89911","429f6079e0b8","f9724f5a4be3","0df38f8cc3e7","dd437570930a","85805ebf3fe0","ec8b9f409239","5ad63d6e1d12","35f0c949f48a","1c168cafe231","6ab73ecda619","2c0bd1c89418","e4ecb06feb09","e9380b6f180f","ec9195f360e8","ec8f3c6ef3df","8a613722c482","27fc22466fa4","239865a7ed06","4f5421af8e47","44891557409a","7df08c8768ce","eed0cbad8646","f286c597943b","8e16fba63f0e","e92280d66f9c","ad8308502071","8c5fb0f81098","454cbf592b7e","8d363bc75728","7365629f7195","cc4c9b737c3e","5225fd7ade22","56a5a7222b3d","320bbe571f2e","f63cd30b883a","d0b81ebf085f","4b83e0a2ecbd","8858b10833c7","86949f505b15","4cef774ed4cc","907e9875ea99","7d844bf9b987","9bb1e3ddc26a","b486f841b93b","510eb7d5b2ec","998c8999eee5","82f19512c514","c47ca513497c","b746ef9caf64","924e2a62977a","f4985aa50105","e39c00438291","0c3999e4bfc6","112c690a997e","081b6ce6ad9d","67ab0fe3c9aa","a1ff3bbcc189","5020b72ede55","ccf0edbd246b","2c0209d1fbba","08205d3f9873","1bbab392cd85","f4181d18389c","01f543fc84ce","79379a67c942","c41bedf5a95a","fec25be19b80","5f596e862e98","088d8f70cf1b","17bb970652d1","021a58dca1cf","31d8118a9c31","e42da868f34f","aab2b95083bb","295d3f3f31a6","5af24a8ee3e5","9a778f05cf37","ff6be07df8d3","f5c06d3968c8","4c401b919c13","61b19b2effe1","3950cec0309e","166976f99213","3d665aebc5ae","75c566141995","a7297ce00f0b","d96e57459b63","79e84a0a861a","e1a7f0865eed","cf66af681f9f","9c42f8ad330c","460361d76c9e","f476efe9d272","add8010b49d8","bb4971dc77a8","64d1a1ff1c5c","eee23703cd4e","174862a4e85c","483cb56dc7f7","af6963d79283","576cfc46404b","caff50cd5790","9b1985b3e72b","ca6d6571580f","2e85b1f1d2bb","22b3a8104597","16fc425ca56f","5945a181be31","ea43d87de245","1f21266871f1","14fb49fa1302","cf49bbbeb881","5b33f9f92f3f","2e40c3007ac4","d33b0612e642","aa864298ccd5","15603394b913","b9caf9742fc9","8efa224fe70f","a0c502e5398e","25f550f6bfd4","d9f63905afdc","af5603a808f3","087078f28fd6","54347d83e618","c2e44c691c6a","a34093c73b1f","03bd37e54b86","bbb4e44ce417","de23fb7ef523","19570bfba7af","a1ff05f4bc2e","20b1d4d493d9","409b9cf797a6","2da024d19cdb","079f1add2b52","2e8301d3b803","9a2a2c0cd552","4626d904dc0c","4738cc73c6a2","4784f24325d7","9bc39a9011b7","13c6c8fc7501","3a6a609b97c7","d51c4f809c5a","dcec64813316","5ebb35b52dec","9dd1d76712c5","b63472e2ab18","b494bf7d5275","698a2626edaf","b72e8dc65e99","4e5ea840eb17","364513dada41","ebc2fd31ccce","2fb80665c1f5","d2c27f5594c4","e5b699f257e8","5542393a75a3","f0e89a0581bb","c47ed400d869","db8a610f4d3a","dc7220a89d64","095d9bf6d4f6","d652e325d073","fa56a805410a","02bb53dd07fb","4f334e6631ec","b9c4131b2c98","441c29d8e5ef","e6450d92a75d","67d404f51d91","9f6b24efffa5","9895af4488fe","994fce037928","ec684045f661","25705dfabe8c","c740773724ab","939d8f6305c3","a597eff68385","2ab1f0d2a1d8","433022d1614c","e20774244c10","8fdf57a737c3","c1e7d450b1cb","87533bc50eac","8d9698eded77","f83b9f5c2523","069514538426","4a3541e5f992","5e3feaae93be","cb555d6df701","be1a3e907c57","f42bda9ffcf1","83003f2ff966","2389d2658f29","041cff2cc218","2b7b53f25be5","0ba28b382610","f8d62e502722","a20d817f7a04","07f3f98954f4","e34cd15945dc","e097400746ab","d4f1deba619e","50ff1eeb3639","d1d768df8d28","aa0fe889c247","fca1c7cf481b","79f11ab9dfcb","d830fcb469c1","e2a45db1747b","f4bf4ba9f8d1","8e53ce9a1769","1f97777b62d3","e139af206181","1c38ad9b1c0d","e1b866444b15","15d6037d8b7b","59d50edde885","1b7d11f639f7","5a8aebb34eb1","1fc898e85708","862e15c750a7","cef7a35ca6d3","92b5b2430af3","1e1c5a03b3e8","6e181d34af43","477873ea815e","35b4e34588ad","69a0db1532d1","61dbe9dfd38b","67ebafe77878","2dde67f53ec6","757d733d5077","10c340f0a57b","ccc3da532b2b","f67ec260dc71","6637f16fd2aa","b90d3b8da1a0","34be2101cba5","e1253c02e5b7","5d068c26c769","703820f8792c","97f5c2a417eb","22a6ded433f8","030044c28f32","b068587d02ac","16473c81d5db","2b0e37f5233f","e7b4bbccdff0","659bff33b54d","2179df761a6e","66f36ab27a81","8954feb83e14","abc14e002f9b","0ee3723f9998","067643df4fd0","000f20ae07fc","668522af000f","de047a9169c4","3385d7161533","86c39ff03989","145eb4bbc372","9f4f51f8ba10","7b6d03dba504","fed926b58118","b822d79a1d1f","2ef8b4955d1e","da4f6a9be75e","eaf4f57471bc","7c30cc7312a5","a9c9977ad38b","365f9ba76428","3e08da6c3874","220fe5b59bd2","3d5791c468d3","cbffb3bc0207","a9286d911c27","3ff04732945e","b2dc4fdf1ddf","33a9d6a46122","716f670057e5","494e35e06623","92bce7cf96bd","e5cccc72d68e","765383b21c90","5eae7cff0c35","1f3d1059af46","c6022c28c523","2a041c20a676","1ec78c575cb0","7efaaefe7081","6b2a37069390","bd65b0bcc8eb","1b8b84996acc","5b572819c555","ff7c8a48641b","46a6a25ecdaf","1f4fe1c4c56a","fa8d5dfd6909","91ff36b3416d","8fd44071e293","aeb9376e3ab6","6205101f5b2c","6c52ab90fd10","3aa3f6ee7450","9da9d3ac29d3","6d104700a8f0","64c667b9ac41","bf1f3527aa7a","9aadfe7280f3","27c20c6f1290","deb60a69e766","ff0483e33612","66f7a462cea2","70b0a240eab0","4cebb07a8d9f","9874bb9954f8","cea8411e7bdb","c44c72fa3a07","cde4c4333f92","f6bf465bf1dd","57f744ee354d","99f57dfbd81f","a31968671cfb","f9ad8ff4a094","3985cf752e28","2e849aae5db9","227f9a4e67a8","b41866549132","446969a7bade","281828c1e171","2c4a2b1a7d6e","452880b007bf","80df18a11229","a23d5cda52bf","c1f4d28b8420","ce371cc0fd04","d5f428cfd5ca","02b1322025c7","2e002fa52a06","2018ce33550f","99710d135bc7","ed52dc8e3832","00244e6a610a","ad41ec70b4e8","4100bd442398","0fb3c03dbee8","6ccf3e08d62e","78c57e338f00","d313d93d1dcc","4acd00ea5c95","6afc5f7bddb9","b38a7a3a9f52","5c99f3465168","fb83c3a94170","8911b5ce8dd2","5452b605b3c1","132e43699fb1","a97f1462428d","660f39cab6f8","d148e2f631c9","64581843d09b","a0893a7e6753","77a54b6f1e65","9666215871e1","e70d8990db32","66895d7c7b27","881b6fdd4f15","2f7fc7e78b31","df9ce66111b0","969b81ce5a76","f7f386ed9fa3","3de8008e2640","660281173948","b66573a7b792","b9ec63df432e","627968efbacc","bb5430154209","ec68cd554619","bbe693a4f231","42a2b4441d51","03145ebd5381","9a70852650e1","94b0802ad95b","9d1408a2b3d8","e1da092a6c18","38b26c4ac553","7fc3a81e0f39","46469f3f01ba","446fdb55a4e1","d1f56ac0ae47","cb47b66210d6","a639067ab890","4189fa520df5","d6187778aeb2","f4ea93bd2c5b","bd3ea35fa00d","562c09fa598d","f931c0ee4a39","dba29a4c44c2","4f7f9ed7283f","7cd51edd01ea","aabed8b54a7a","5a1ec55d424e","6fc3e7dfb714","48019b297517","0b7a1046692d","9d29c2dece26","8a7cf8610333","0fbe5124c997","0a82d3846e5b","e37239467874","3dd77c0b8b2e","71a2f56db321","8acfbf5ba08e","7baf96471bdd","4c344bf81bac","ea5bb205e7c2","e8129038fc60","d5346a78bfef","a950fa91ad27","95e96ca761ed","5195828235bd","4b4eb9ce9611","8e53f96206fd","2ee2d0b53b62","c9920160dab4","d5bbf0f3c7ed","bc0bc3c017c1","dce9e15f01e7","13578b6ddf7f","48c81d0a087c","5c1275eadff8","65dd9cbd1659","bbeb38d3e068","e681bd3d7bb0","336089a092f8","a53b19905e60","2e2f4e58eb77","cab54c29fbd5","2f4744ae1de4","2b2bf5cc39f0","ba5a95def44d","e835febbedbc","1a4d1c06ec19","30a9569773a4","bae1ff60cf9d","b5910d16a34b","2fe7a3a0c3b1","a7062da44852","a74dca6a1303","16499a79a7db","15c9006011c0","086b0317fe22","63f66e951745","1072ac072d32","c263642288a2","fd32bcfda738","e533116fe288","af75193c0ce4","16c0a35c16b3","a581050e7ec8","9da166e5e663","90c6b04fa62b","8b7420bf5b23","35603ffc2a33","1fe086446764","daebf75a6ea9","3301bd932977","cf943b7b6b00","f4a5e77be128","60caf4ffc488","79b36229605b","35fac9854b50","e6d8ceabc815","c05925669f5e","b57d1fc33618","4590c78290ef","2ad627b5d46b","fc897bb55e26","c6ba6bd14632","00df25402e27","1b564ef42802","263ecc948e4d","9f67fb9be901","847f69678c6e","abcfd6fe1105","4cbcb1989ab9","5c54c99c61a7","7c024e96b733","d0fafe08c5b1","d55758c24af9","6c110d85199d","625184407659","f398d8aa6680","206bcf13633a","38507d952906","2a9a43461cc5","999985932ef9","469ac56a393d","7f5c3e758a7b","a4a0236b319d","46cfb2aad46b","6304a99a2dd1","5cfd899eec8c","b9d31b7e15f3","965d7c0e1b56","51555e185b1a","14dcfb696d11","ff096fc90100","2c6fc5e9c0d9","4bae803be863","b788357b7573","5869af6fdfb1","f69e8382ed0d","93717dc9c3c3","26e0fa72ce20","5e538652d5af","11cec27baa5f","42eca03e8b7b","5045f5e5ba4e","651236e88c55","1071b6401d10","db00ee9f8284","d49bdee2bd1a","f04fbe69d9f8","8cc747fd2442","12be65efa291","2db66750ba39","05a8beda0753","4469315b6471","964259e5abd0","164ade1d59e4","3e2418519aeb","68f6db0c4c5b","a6c9dd5d6132","5a745296dfc8","5a3d07af85ff","7ce1cb2ee056","8d3c6c3e7675","beba308b4c2c","be207e009a92","0ea17c0ea633","6079362a9a4e","ba18f976df79","00af38bccad7","654e752a9a9b","2214fd5e72b5","b0199d09c765","a85db8161464","3a1dd94a0b51","6b96f32dfb8d","fe9153ac6522","4afb343e3732","d47242bbd2d7","cd2e3a98b245","288c881c5862","27d154f94205","e8f79502de11","e186240ddf92","daa00744d247","3e085f8a5df3","51d800732361","a8316882a84e","4476cf438f21","e15573c7f8a0","f416f50a443e","497742689fc1","eea450b9aeb7","e216dd96dff7","d555aa33cb32","a344678d99a3","04951abcd516","5753dd0d88ca","13510a853fe6","54b48d299f65","36b7d52bfaa1","e9abe7b0ee71","57419a173ad3","bf9ffd0e937f","b98818c7f4bd","0e29b3ea3485","ccd9d02edf2e","73ad885a6bcc","7c32576758a7","d665eab8e935","36bcb2fec3f0","f12464625036","da9c68d6f80f","bfa5f4023f34","277933bbfd4e","72dc3b90fc24","1db08aa121e3","38e05daae0b1","371c31676cdb","866189239b8a","ad0cc2665c79","74f75115c282","45604ce611f3","c08786e47e1f","b0503b77f5ed","78156cd348a9","54ac0154e233","f2c3f8fe8131","994311915953","a49501704735","8933978c708d","8b54f3d37cec","b5d1843ffa8a","98948aa69cd6","c47910cdce5e","b1460020f05a","ec3434d847a9","ae2d7269da0a","545092d68e27","2d329c24e66d","eae6efccd6d4","00fb2e93e6a5","9ef5212d9962","d58a6273f1c3","7589ca50dd47","769fa4a3f4e1","3c23abffb3b6","953077e0e36a","1cd721ad759d","858f84354c6c","87aebbc7693e","cb3239ac1f7a","78cf297beac7","c4e35d27c98f","59275efe24b1","86de2954c4c0","11b8320faa7f","84b68bc23046","8ec85ad03d4a","bfc7df898f8b","863a489fab61","c67b99721c1c","65e5b806a82f","d8561e16e532","d350d2887264","21755d0d1f2b","09a54e61d9bf","f98029447596","dcb46105c5e8","5bf7499aa346","acf8cc9641ec","e97dd01852c0","47ada56b2c2d","9e440e586203","6d3435cb43dd","c510ffde20aa","f4e10e82be73","844d77f634ea","e5eed0bcde19","68cfd6c4c057","dfa09caa3091","e2a3136ef95a","00345c074417","b6fdc0292597","a43cb1a11ab3","cfae225c6d7d","57e4084ee67a","539b604eff60","c72dfd80297d","6c202e593b8e","027273f470b0","86db7b657ded","981858cfefd0","b3dd25dec6b1","2a25a9b3a8bc","55571827ceee","80d2757e7741","cc5ce4463799","01552970fc44","ad8f18132701","d25771f0253f","2acd361263d2","073f4ebd9d47","c12a36a9300e","217331ae3759","8bc27536788f","5c83792b9327","9c5d3869fd37","89601e724e1b","7d112e920146","e41870b3189b","759701e5229f","eb383a1c1ae1","14341c33ea26","cb54f15dcd76","e4d8e28a30f5","37088b706526","8424c64b3fa0","68751d350ee4","617c76717455","7efd2d90e1bf","a48609a7a305","66a160485d15","1dba30d7420f","edcb66faa313","2c3152b14226","419f53351bb3","673ac1b3500c","acd8fcf64fc9","e44fa23766e9","7857c80579f7","4262b86b9145","0c96775a0b8d","4006451f9e75","820e9e3a3902","20500f093c29","2187231fe523","1cecec862a70","9ae2c1f3216f","0b8a8297a23b","b089c636595b","0f6c9c104b84","90184a27d30a","78989a8d1b45","69f8566e411c","05c96aa7da83","e8ad1abb4d7d","249be84e92ab","16ecfd7c50ee","dc2069d37ff7","803c49d64983","63432559af98","7221d1d50de4","903070800165","e75a4a25eb0a","dd992df99fe9","fb7d118eaed3","77521ee640a4","fb75282fc160","b1d5db360a3d","a9b85565bc5c","3b42de154625","00697279dc55","6e661b772da5","806b9028182e","642d8b44a70d","8989af6c2029","bbc75e6d5250","f5df181fa0d3","f0b3ce0c374b","73d22b7f6eed","fd3676368762","bee70ee7b674","00054909b8dc","8b8b3d3b7f9c","81bf57f17f52","c05628ec1000","73134beedca8","7eb284b24bc4","6003498fc03c","4f81bde39fa1","cf38dfedcda8","636bc5d7571e","9ef18cd1be0f","f3c45fcaf269","f699ee376711","898dda3e3e22","4dbf8b196aca","5fa15b97d137","981e9f9c4dcb","e5ed3f57741a","9076ea92f46b","f554a879cff5","4a6d61ef29e1","665c61e76614","032deaf8779c","b7e27c21c1df","1c7968ca7fd9","ba8050b6f307","7eefb4319713","e42732c5a524","b8ae2c295594","701983d6982b","480a4bc0543a","185b0d39192e","a5b9b45d887e","0b32f37b954c","19ef8cdcde8f","efec95e34579","baeb8e88b42a","76d3f66072ee","86426464621e","ce1f3e2d8e59","55e45b895086","0aef0bcb2eae","da3df7564b71","6845f5ccd4b1","0bf00270efd3","2e124c035a3c","300eaa35106f","d05aad76ef52","05ab059aaf56","88bbfacc048f","2abaf954ae4a","4850d316ff85","c6e436fdbd54","68cc145b9e87","2a52c3cc1bff","8ff54abc585b","c3c3206c302e","c2e8a2555839","ba22af976706","476ff930d0e7","8fc79ba3d488","2a67b1f7f846","238c506b544e","40e885a01620","85b8d40eff01","079d2b8ab4a5","c3397e1d0a78","b51223acf0d8","1b97c2288395","7f803d25bdea","2b0cfe7d6045","ddde4e61e1fe","67bb0929d294","19d79000d882","b6ca63ec289e","4e20a979fcef","ff3c51d7f3ed","62f45ef109b8","e71b87dc1c15","eaaceef42b47","2a2f8f211d2f","a54fd0548004","93c524be6303","65efd6cc6344","2b54036f9d0a","617a83e0eed6","92f56256e456"]; // l'empreinte de chaque fichier de FICHIERS, dans le même ordre
const ENTETE_EMPREINTE = 'x-royaume-empreinte';
const EN_MEME_TEMPS = 6;
const PREFIXE = 'royaume-';
const CACHE = `${PREFIXE}${VERSION}`;
const RACINE = new URL('./', self.registration.scope);
const ICONE = new URL('assets/socle/interface/logo-192.png', RACINE).href;
const TEXTES = new URL('data/socle/noyau/textes.fr.json', RACINE).href;
const ETAT = new URL('etat-du-cache', RACINE).href; // une entrée du cache, jamais un fichier du jeu : { complet, pages }
const REPONSE_MAX_MS = 3000; // le temps laissé à une page ouverte pour dire si elle est en partie
const RECHERCHE_MIN_MS = 60000; // deux recherches de version pour un fichier périmé, jamais plus près que ça
const ADRESSES = FICHIERS.map((chemin) => new URL(chemin, RACINE).href);
const NUMEROS = new Map(ADRESSES.map((adresse, numero) => [adresse, numero]));

// ----- Un fichier de cette version : son empreinte, son cache -----

async function empreinteDe(contenu) {
  const octets = new Uint8Array(await crypto.subtle.digest('SHA-256', contenu));
  return Array.from(octets, (octet) => octet.toString(16).padStart(2, '0')).join('');
}

// La réponse, si elle est bien le fichier de cette version, marquée de son empreinte (la version suivante la
// reconnaîtra) ; sinon null.
async function verifier(reponse, numero) {
  const contenu = await reponse.arrayBuffer();
  if (!(await empreinteDe(contenu)).startsWith(EMPREINTES[numero])) return null;
  const entetes = new Headers(reponse.headers);
  entetes.set(ENTETE_EMPREINTE, EMPREINTES[numero]);
  for (const nom of ['content-encoding', 'content-length']) entetes.delete(nom); // le contenu est déjà décompressé
  return new Response(contenu, { status: 200, headers: entetes });
}

// Le fichier de cette version, demandé au navigateur (qui a peut-être déjà le bon), puis au site. null : le site a une
// autre version. Une erreur : pas de réseau, ou le site ne répond pas bien.
async function chercher(numero) {
  for (const cache of ['default', 'reload']) {
    const reponse = await fetch(new Request(ADRESSES[numero], { cache }));
    if (reponse.status === 404) return null;
    if (!reponse.ok) throw new Error(`${FICHIERS[numero]} : ${reponse.status}`);
    const bonne = await verifier(reponse, numero);
    if (bonne) return bonne;
  }
  return null;
}

// Vrai si le fichier est rangé ; faux si le téléphone est plein.
async function ranger(numero, reponse) {
  try {
    await (await caches.open(CACHE)).put(ADRESSES[numero], reponse);
    return true;
  } catch {
    return false;
  }
}

// Le même, rangé dans le cache de cette version. Un téléphone plein n'empêche pas de le servir.
async function chercherEtGarder(numero) {
  const reponse = await chercher(numero);
  if (reponse) await ranger(numero, reponse.clone());
  return reponse;
}

// Passe ces fichiers un à un à la fonction, « ensemble » à la fois.
async function pourChacun(numeros, ensemble, fonction) {
  const reste = [...numeros];
  const ouvrier = async () => {
    while (reste.length) await fonction(reste.shift());
  };
  await Promise.all(Array.from({ length: ensemble }, ouvrier));
}

// ----- Installation : le cache de cette version -----

// Les caches des versions d'avant, pour y reprendre les fichiers inchangés.
async function anciensCaches() {
  const noms = (await caches.keys()).filter((nom) => nom.startsWith(PREFIXE) && nom !== CACHE);
  return Promise.all(noms.map((nom) => caches.open(nom)));
}

async function adressesGardees(liste) {
  const cles = await Promise.all(liste.map((cache) => cache.keys()));
  return new Set(cles.flat().map((requete) => requete.url));
}

// Vrai si le téléphone avait tout le jeu. Avant le 23 déc. 2026, une version installée avait toujours tout et ne
// l'écrivait pas.
async function avaitTout(anciens) {
  const etats = (await Promise.all(anciens.map((cache) => cache.match(ETAT)))).filter(Boolean);
  if (!etats.length) return anciens.length > 0 && Boolean(self.registration.active);
  return (await Promise.all(etats.map((etat) => etat.json()))).some((etat) => etat.complet);
}

async function lireLEtat() {
  const etat = await (await caches.open(CACHE)).match(ETAT);
  return { complet: false, pages: {}, ...(etat ? await etat.json() : {}) };
}

async function noterLEtat(changement) {
  const etat = { ...(await lireLEtat()), ...changement };
  await (await caches.open(CACHE)).put(ETAT, new Response(JSON.stringify(etat)));
}

function aLaBonneEmpreinte(reponse, numero) {
  return Boolean(reponse) && reponse.headers.get(ENTETE_EMPREINTE) === EMPREINTES[numero];
}

// Le fichier de cette version dans un cache d'avant, relu : les versions d'avant marquaient un fichier sans le vérifier.
async function dansUnAncien(anciens, numero) {
  for (const cache of anciens) {
    const reponse = await cache.match(ADRESSES[numero]);
    const bonne = aLaBonneEmpreinte(reponse, numero) && (await verifier(reponse, numero));
    if (bonne) return bonne;
  }
  return null;
}

// Un fichier qui manque fait échouer l'installation (elle sera retentée, et reprendra ce qui est déjà là).
async function installerUnFichier(cache, anciens, numero) {
  if (aLaBonneEmpreinte(await cache.match(ADRESSES[numero]), numero)) return undefined;
  const reponse = (await dansUnAncien(anciens, numero)) ?? (await chercher(numero));
  if (!reponse) throw new Error(`${FICHIERS[numero]} : le site a une autre version`);
  return cache.put(ADRESSES[numero], reponse);
}

async function installer() {
  const cache = await caches.open(CACHE);
  const anciens = await anciensCaches();
  const complet = await avaitTout(anciens);
  const avait = await adressesGardees(anciens);
  const voulus = ADRESSES.map((adresse, numero) => numero)
    .filter((numero) => complet || numero < ESSENTIELS || avait.has(ADRESSES[numero]));
  await pourChacun(voulus, EN_MEME_TEMPS, (numero) => installerUnFichier(cache, anciens, numero));
  await noterLEtat({ complet });
}

// ----- La bascule -----

// Les pages ouvertes qui ne sont pas de cette version : { identifiant de la page: sa version, ou null pour une page venue
// du site sans cache }. Écrit dans l'état : le navigateur arrête et relance ce fichier quand il veut.
let autresPages = null;
async function lesAutresPages() {
  autresPages ??= lireLEtat().then((etat) => etat.pages).catch(() => ({}));
  return autresPages;
}

async function noterUneAutrePage(id, version) {
  const pages = await lesAutresPages();
  pages[id] = version;
  await noterLEtat({ pages }).catch(() => {});
}

// Oublie les pages fermées, et efface les caches des versions que plus aucune page n'utilise.
async function nettoyer() {
  const pages = await lesAutresPages();
  for (const id of Object.keys(pages)) if (!(await self.clients.get(id))) delete pages[id];
  await noterLEtat({ pages }).catch(() => {});
  if (self.registration.waiting || self.registration.installing) return; // le cache d'une version qui arrive : une autre fois
  const utiles = [CACHE, ...Object.values(pages).map((version) => PREFIXE + version)];
  for (const nom of await caches.keys()) if (nom.startsWith(PREFIXE) && !utiles.includes(nom)) await caches.delete(nom);
}

// Ce que la page répond : { version, enPartie }, ou null si elle ne répond pas à temps.
function demanderALaPage(page) {
  return new Promise((suite) => {
    const canal = new MessageChannel();
    canal.port1.onmessage = (evenement) => suite(evenement.data);
    page.postMessage({ type: 'ou-en-es-tu' }, [canal.port2]);
    setTimeout(() => suite(null), REPONSE_MAX_MS);
  });
}

// Rend les pages à recharger sur cette version. Une page en partie, ou qui ne répond pas, reste sur la sienne. Les
// versions d'avant le 23 déc. 2026 (sans état dans leur cache) ne savent pas répondre : rechargées, comme elles l'étaient.
async function pagesARecharger(ancienne) {
  const fenetres = (await self.clients.matchAll({ type: 'window' })).filter((fenetre) => fenetre.url.startsWith(RACINE.href));
  if (!ancienne.saitRepondre) return fenetres;
  const reponses = await Promise.all(fenetres.map(demanderALaPage));
  const aRecharger = [];
  for (const [n, fenetre] of fenetres.entries()) {
    const reponse = reponses[n];
    if (reponse && !reponse.enPartie) aRecharger.push(fenetre);
    else await noterUneAutrePage(fenetre.id, reponse?.version ?? ancienne.version);
  }
  return aRecharger;
}

// La version que celle-ci remplace, ou null (premier lancement). Le cache d'une installation coupée n'a pas d'état ; une
// version d'avant le 23 déc. 2026 non plus.
async function versionRemplacee() {
  const noms = (await caches.keys()).filter((nom) => nom.startsWith(PREFIXE) && nom !== CACHE);
  if (!noms.length) return null;
  for (const nom of noms) if (await (await caches.open(nom)).match(ETAT)) return { version: nom.slice(PREFIXE.length), saitRepondre: true };
  return { version: null, saitRepondre: false };
}

async function activer() {
  const ancienne = await versionRemplacee();
  await self.clients.claim();
  const aRecharger = ancienne ? await pagesARecharger(ancienne) : [];
  await nettoyer();
  return aRecharger;
}

// navigate, sinon un message que horsReseau.js écoute.
async function recharger(page) {
  try {
    await page.navigate(page.url);
  } catch {
    page.postMessage({ type: 'version-prise' });
  }
}

self.addEventListener('install', (evenement) => evenement.waitUntil(installer()));
// Les pages se rechargent une fois l'activation finie, pas pendant : leur rechargement passe par cette version, qui ne
// répond qu'une fois activée (l'attendre dans waitUntil bloquait tout).
self.addEventListener('activate', (evenement) => {
  const fait = activer();
  evenement.waitUntil(fait);
  fait.then((pages) => Promise.all(pages.map(recharger))).catch(() => {});
});

// ----- Ce que la page demande -----

async function manquants() {
  const la = await adressesGardees([await caches.open(CACHE)]);
  return ADRESSES.map((adresse, numero) => numero).filter((numero) => !la.has(ADRESSES[numero]));
}

// Ce que la page a montré avant que ce service worker ne la serve : gardé, repris du cache du navigateur. Une page d'une
// autre version (publiée pendant qu'elle s'ouvrait) continue avec le site, comme avant ce service worker.
async function garderLesVus({ version, adresses }, page) {
  if (version !== VERSION) return page && noterUneAutrePage(page.id, null);
  const vus = new Set(adresses.map((adresse) => adresse.split(/[?#]/)[0]));
  const aGarder = (await manquants()).filter((numero) => vus.has(ADRESSES[numero]));
  return pourChacun(aGarder, EN_MEME_TEMPS, (numero) => chercherEtGarder(numero).catch(() => {}));
}

// Les « lot » fichiers suivants du jeu complet, un par un ; répond combien il en reste (null : arrêté, à reprendre plus
// tard), et « plein » si le téléphone n'a plus de place : redemander n'y changerait rien.
async function completer(lot, repondre) {
  try {
    const numeros = await manquants();
    for (const numero of numeros.slice(0, lot)) {
      const reponse = await chercher(numero);
      if (!reponse) {
        chercherUneVersion();
        return repondre({ reste: null });
      }
      if (!(await ranger(numero, reponse))) return repondre({ reste: null, plein: true });
    }
    const reste = (await manquants()).length;
    if (!reste) await noterLEtat({ complet: true });
    return repondre({ reste });
  } catch {
    return repondre({ reste: null });
  }
}

self.addEventListener('message', (evenement) => {
  const { type } = evenement.data ?? {};
  // La page à l'accueil demande à la version en attente de prendre la main (horsReseau.js).
  if (type === 'prendre') self.skipWaiting();
  if (!FICHIERS.length) return;
  if (type === 'vus') evenement.waitUntil(garderLesVus(evenement.data, evenement.source));
  if (type === 'completer') evenement.waitUntil(completer(evenement.data.lot, (message) => evenement.ports[0]?.postMessage(message)));
});

// ----- Réponses -----

// La page du jeu (la racine ou index.html, quels que soient ses paramètres) : une seule entrée du cache, la racine.
function estLaPageDuJeu(requete, url) {
  return requete.mode === 'navigate' && (url.pathname === RACINE.pathname || url.pathname === `${RACINE.pathname}index.html`);
}

async function reseauDAbord(requete, page) {
  const adresse = page ? RACINE.href : requete;
  try {
    const reponse = await fetch(requete);
    // Avec une liste, le cache n'a que des fichiers vérifiés : une page d'essai n'y écrit rien.
    if (!FICHIERS.length && reponse.status === 200 && reponse.type === 'basic' && !reponse.redirected) {
      const copie = reponse.clone();
      caches.open(CACHE).then((cache) => cache.put(adresse, copie)).catch(() => {});
    }
    return reponse;
  } catch (erreur) {
    const gardee = await caches.match(adresse, { cacheName: CACHE, ignoreSearch: true });
    if (gardee) return gardee;
    throw erreur;
  }
}

let derniereRecherche = 0;
function chercherUneVersion() {
  if (Date.now() - derniereRecherche < RECHERCHE_MIN_MS) return;
  derniereRecherche = Date.now();
  self.registration.update().catch(() => {});
}

// Le cache effacé par le navigateur ou le joueur : l'essentiel est repris, la page en dernier (tant qu'elle manque, tout
// est à refaire). Coupé, ou si le site a une autre version : la prochaine ouverture reprend.
async function refaireLEssentiel() {
  const cache = await caches.open(CACHE);
  const numeros = ADRESSES.slice(1, ESSENTIELS).map((adresse, n) => n + 1);
  await pourChacun(numeros, EN_MEME_TEMPS, (numero) => installerUnFichier(cache, [], numero));
  await installerUnFichier(cache, [], 0);
}

// Une page ouverte sans le cache : elle vient du site, tous ses fichiers aussi.
async function pageDuSite(evenement) {
  const reponse = await fetch(evenement.request);
  await noterUneAutrePage(evenement.resultingClientId, null);
  chercherUneVersion();
  evenement.waitUntil(refaireLEssentiel().catch(() => {}));
  return reponse;
}

// Pour une page d'une autre version : son cache s'il a le fichier, sinon le site.
async function pourUneAutrePage(evenement, version, numero) {
  const cacheName = PREFIXE + version;
  const gardee = version && (await caches.has(cacheName)) && (await caches.match(ADRESSES[numero], { cacheName }));
  return gardee || fetch(evenement.request);
}

async function cacheDAbord(evenement, numero) {
  const pages = await lesAutresPages();
  if (evenement.request.mode === 'navigate' && Object.keys(pages).length) evenement.waitUntil(nettoyer());
  const version = pages[evenement.clientId];
  if (version !== undefined) return pourUneAutrePage(evenement, version, numero);
  const gardee = await caches.match(ADRESSES[numero], { cacheName: CACHE });
  if (gardee) return gardee;
  if (evenement.request.mode === 'navigate') return pageDuSite(evenement);
  const reponse = await chercherEtGarder(numero);
  if (reponse) return reponse;
  // Le site a une autre version : elle s'installe et attend. Une image, un son ou un texte neufs se montrent sans être
  // gardés ; le code et les données de cette version, tous dans l'essentiel, ne se mêlent pas à ceux d'une autre.
  chercherUneVersion();
  const seMontre = numero >= ESSENTIELS || FICHIERS[numero].startsWith('assets/');
  return seMontre ? fetch(evenement.request) : new Response(null, { status: 503 });
}

// Une page d'essai (?debug=1), ou une requête qui vient d'elle.
async function pourUnEssai(evenement, url) {
  if (evenement.request.mode === 'navigate') return url.searchParams.get('debug') === '1';
  const client = evenement.clientId ? await self.clients.get(evenement.clientId) : null;
  return Boolean(client) && new URL(client.url).searchParams.get('debug') === '1';
}

async function repondre(evenement, url) {
  const requete = evenement.request;
  const page = estLaPageDuJeu(requete, url);
  if (!FICHIERS.length || (await pourUnEssai(evenement, url))) return reseauDAbord(requete, page);
  const numero = NUMEROS.get(page ? RACINE.href : url.origin + url.pathname);
  return numero === undefined ? fetch(requete) : cacheDAbord(evenement, numero);
}

// Seuls les fichiers du jeu passent par ici : le serveur du village (autre adresse) va toujours au réseau.
self.addEventListener('fetch', (evenement) => {
  const url = new URL(evenement.request.url);
  if (evenement.request.method !== 'GET' || url.origin !== RACINE.origin) return;
  evenement.respondWith(repondre(evenement, url));
});

// ----- Notifications -----

// Le titre du jeu, si le message n'en a pas (textes du jeu, gardés dans le cache).
async function titreParDefaut() {
  try {
    const reponse = (await caches.match(TEXTES, { ignoreSearch: true })) || (await fetch(TEXTES));
    return (await reponse.json())['notifications.titre'];
  } catch {
    return RACINE.hostname;
  }
}

async function montrer(evenement) {
  let message = {};
  try {
    message = evenement.data ? evenement.data.json() : {};
  } catch {
    message = {};
  }
  const titre = message.titre || (await titreParDefaut());
  return self.registration.showNotification(titre, { body: message.corps || '', icon: ICONE, badge: ICONE, lang: 'fr' });
}

// Un tap sur la notification : la fenêtre du jeu déjà ouverte revient devant, sinon le jeu s'ouvre.
async function ouvrirLeJeu() {
  const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const ouverte = fenetres.find((fenetre) => fenetre.url.startsWith(RACINE.href));
  if (ouverte) return ouverte.focus();
  return self.clients.openWindow(RACINE.href);
}

self.addEventListener('push', (evenement) => evenement.waitUntil(montrer(evenement)));

self.addEventListener('notificationclick', (evenement) => {
  evenement.notification.close();
  evenement.waitUntil(ouvrirLeJeu());
});
