# Jeu du Royaume : la version à jouer

Le jeu, pour y jouer dans le navigateur, sur téléphone ou sur ordinateur :

**https://gimenezjorys.github.io/Royaume-jeu/**

Tiens le téléphone en largeur. Pour l'avoir comme une appli : dans Safari, Partager puis « Sur l'écran d'accueil » ; dans Chrome, le menu puis « Ajouter à l'écran d'accueil ».

À l'arrivée, crée ton compte (pseudo : 3 à 20 lettres sans accent, chiffres ou _, sans espace ; mot de passe : 8 caractères au moins) ou joue sans compte. Sans compte, la partie est gardée dans le navigateur ; avec un compte, elle est aussi gardée en ligne (tu la retrouves sur un autre téléphone) et tu peux jouer au village partagé avec tes amis, grâce au serveur du village (Cloudflare).

Ce dossier est fabriqué à partir du dépôt du jeu (`npm run pages`) et remis ici à chaque « publie ». Depuis le 30 novembre 2026, le jeu est en fichiers séparés : le fichier unique de 40 Mo arrêtait le jeu sur iPhone. Les notifications ne marchent pas dans cette version : elles demandent le service worker (`sw.js`) de la version publiée sur Netlify.
