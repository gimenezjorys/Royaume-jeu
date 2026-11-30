# Charte des images et des sons

Décision A1 : tout est fait en code. Les images sont des fichiers SVG dessinés à la main, les sons sont synthétisés (src/socle/effets/sons.js). Aucun fichier extérieur, donc aucune licence à gérer. Modèle : `exemple-batiment.svg` dans ce dossier.

## Où vont les fichiers

- `assets/<zone>/` suit le code : un bâtiment du tycoon est dans `assets/tycoon/`, un ennemi dans `assets/guerre/`, un bouton commun dans `assets/socle/interface/`.
- Nom du fichier : en français sans accents, `id-niveau.svg` pour un bâtiment (`ferme-1.svg`, `ferme-4.svg`, `ferme-7.svg`, `ferme-10.svg`, `ferme-ruine.svg`), `id.svg` sinon.
- Une image = un fichier. Pas d'image dans le code JavaScript ni dans les JSON.

## Style

- Vue de dessus légèrement inclinée (le toit est visible, la façade aussi, plus petite).
- Formes simples : rectangles arrondis, cercles, trapèzes. Pas de dégradé, pas de flou, pas de texture.
- Contour `#2B1A33` partout, épaisseur 3 sur une image de 120 x 120, coins arrondis (`stroke-linejoin="round"`).
- Une ombre portée : ellipse `#2B1A33` à 20 % d'opacité sous l'objet.
- Petits détails à partir du niveau 4 (fenêtres, enseigne, fumée), plus grand ou plus riche à chaque palier : le niveau 10 doit se reconnaître d'un coup d'œil.
- Ruine : mêmes formes que le niveau 1, en gris (`#8A8F94` et `#5E6367`), toit troué, pas de détail.

## Tailles

- Bâtiment : `viewBox="0 0 120 120"`, l'objet occupe 100 x 100 au centre, l'ombre dépasse en bas.
- Personnage, villageois, ennemi : `viewBox="0 0 64 64"`.
- Icône d'interface : `viewBox="0 0 32 32"`, contour épaisseur 2.
- Tout est vectoriel : la vue ville peut zoomer sans perte.

## Palette

| Usage | Couleur |
|---|---|
| Contour | `#2B1A33` |
| Bois | `#B86B3C`, foncé `#8C4A25` |
| Pierre | `#C9C2B8`, foncé `#8E867B` |
| Toit tuiles | `#D9534F` |
| Toit chaume | `#E0B64A` |
| Herbe de jour | `#7FB069` |
| Terre | `#C8A070` |
| Or | `#FFD166` |
| Blé | `#F2C14E` |
| Eau | `#5FA8D3` |
| Ruine | `#8A8F94`, foncé `#5E6367` |
| Pillards | `#E63946` |
| Nuées | `#9EF01A` |
| Monstres | `#7B2CBF` |
| Nuit (filtre sur toute la vue) | `#1A1446` à 45 % d'opacité |

Les couleurs ne sont pas des chiffres de jeu : elles restent dans les SVG. La couleur de chaque faction est aussi dans sa fiche de data pour les barres et les alertes.

## Sons

- Courts (moins de 0,3 s) pour le tap, les pièces, la construction ; une recette = une fiche dans `data/socle/effets/equilibrage.json` (clé `sons`), jouée par `jouerSon(id)`.
- Musique : motifs de notes en texte (`C5:0.5 F5:0.5…`), trois thèmes : jour calme, nuit tendue, combat. Phase 1.
- Fichiers audio (chantier graphique, 17 novembre 2026) : des bruitages en CC0 dans assets/socle/effets/sons/, inscrits dans la fiche du son (clé fichiers) ; la synthèse reste le secours de chaque son. Rien d'autre que du CC0, noté dans assets/CREDITS.md.
