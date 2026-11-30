# Essai Phaser (phase 0, mission 3 de Romain)

Page autonome qui charge Phaser 3.90 depuis un CDN : une vue ville au tap (4 emplacements, ruines en gris) et un intérieur sur grille où le personnage marche jusqu'à la case touchée. Écran vertical 390 x 844.

Pour l'ouvrir, il faut servir le dépôt (les navigateurs refusent de lire les JSON depuis un fichier local) :

    python3 -m http.server 8000

puis ouvrir http://localhost:8000/src/socle/rendu/essai/index.html (ou l'adresse de l'ordinateur sur le téléphone).

Conclusion de l'essai : Phaser convient. Scale.FIT gère l'écran vertical, les SVG se chargent comme textures, les scènes font le passage ville ↔ intérieur, les tweens font le déplacement. Le vrai jeu part de package.json (Paulin, mission 2) ; cette page reste un exemple.
