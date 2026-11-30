// Le personnage du joueur à ses couleurs (phase 8, mission Paulin 2, dans la zone de Romain avec l'accord de la mission) :
// le dessin actuel (assets/socle/rendu/personnage.svg) est recoloré partie par partie (peau, cheveux, tenue) et reçoit
// le visage choisi, d'après etat.socle.noyau.joueur. Chaque apparence a sa clé de texture : une scène qui charge le
// personnage après un changement d'apparence prend le nouveau dessin. Quand Jorys 8 livre une image à zones de couleur,
// c'est ici qu'on s'y branche. Réglages : data/socle/rendu/equilibrage.json, clé couleursDuPersonnage.

import { joueur, lireDonnees } from '../noyau/noyau.js';

const ZONE = 'socle/rendu';
const PREFIXE_DE_CLE = 'personnage-colore-';

function reglages() {
  return lireDonnees(ZONE).couleursDuPersonnage;
}

// Le dessin, lu une fois au chargement du module.
const MODELE = await (await fetch(new URL(`../../../${reglages().image}`, import.meta.url))).text();

// Le texte SVG du personnage pour une apparence ({ visage, couleurs }).
function svgDe({ visage, couleurs }) {
  const { parties, yeux, visages, coiffure } = reglages();
  // En deux temps (une marque par partie, puis sa couleur) : une couleur choisie égale à celle d'une autre partie du
  // dessin n'est jamais recolorée une seconde fois.
  let svg = MODELE.replace(coiffure.avant, `${coiffure.svg}${coiffure.avant}`);
  for (const [partie, avant] of Object.entries(parties)) svg = svg.split(`"${avant}"`).join(`"@${partie}"`);
  for (const [partie, avant] of Object.entries(parties)) svg = svg.split(`"@${partie}"`).join(`"${couleurs?.[partie] ?? avant}"`);
  return visages[visage] ? svg.replace(yeux, visages[visage]) : svg;
}

// Phaser ne lit une adresse data: qu'en base64 ; le texte est d'abord mis en UTF-8.
function enBase64(texte) {
  return btoa(Array.from(new TextEncoder().encode(texte), (octet) => String.fromCharCode(octet)).join(''));
}

// Le dessin du personnage à ces couleurs (celles de la partie par défaut) : { cle, adresse }, l'adresse étant le SVG
// lui-même (data:), pour Phaser (load.svg(cle, adresse)) ou une balise img (aperçu de la création du personnage).
export function dessinDuPersonnage(apparence = joueur()) {
  const svg = svgDe(apparence);
  const cle = PREFIXE_DE_CLE + [apparence.visage, ...Object.values(apparence.couleurs ?? {})].join('-').replace(/[^a-z0-9_-]/gi, '');
  return { cle, adresse: `data:image/svg+xml;base64,${enBase64(svg)}` };
}

// Le personnage tel que les scènes du jeu le chargent (DEMANDE de Paulin 2, phase 8) : { cle, chemin }. Tant que l'image
// peinte de Jorys 8 n'a pas de zones de couleur (couleursDuPersonnage.enJeu faux), c'est elle (imageDuPersonnage, sous la
// clé de la scène) ; ensuite, le dessin aux couleurs du joueur (dessinDuPersonnage), sous sa propre clé (une autre
// apparence se recharge). chemin peut être une adresse data: ; chargerUneImage (jeu.js) sait la charger.
// imagePeinte : imageDuPersonnage() de la guerre, que la scène donne (le rendu ne charge pas la guerre ici).
export function personnageEnJeu(cleDeLaScene, imagePeinte) {
  if (!reglages().enJeu) return { cle: cleDeLaScene, chemin: imagePeinte };
  const { cle, adresse } = dessinDuPersonnage();
  return { cle, chemin: adresse };
}

// Le personnage dans ses quatre directions, pour une scène (mission Jorys 8, point 1) : { face, dos, gauche, droite },
// chacune { cle, chemin } ou null quand son image manque ; la face est toujours là (personnageEnJeu). peintes :
// imagesDuPersonnage() de la guerre. Avec les couleurs du joueur (enJeu), seul le dessin aux couleurs existe : la face.
// orienter (mouvement.js) choisit l'image selon le sens de la marche.
export function directionsDuPersonnage(cleDeLaScene, peintes) {
  const directions = { face: personnageEnJeu(cleDeLaScene, peintes.face), dos: null, gauche: null, droite: null };
  if (reglages().enJeu) return directions;
  for (const direction of ['dos', 'gauche', 'droite']) {
    if (peintes[direction]) directions[direction] = { cle: `${cleDeLaScene}-${direction}`, chemin: peintes[direction] };
  }
  // Les pas de la marche (peintes.marche : deux images par direction) : orienter les alterne quand il avance.
  for (const [direction, chemins] of Object.entries(peintes.marche ?? {})) {
    if (directions[direction]) directions[direction].pas = chemins.map((chemin, rang) => ({ cle: `${cleDeLaScene}-${direction}-pas${rang + 1}`, chemin }));
  }
  return directions;
}
