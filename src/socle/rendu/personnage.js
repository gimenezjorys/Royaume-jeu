// Le personnage du joueur à ses couleurs (phase 8, mission Paulin 2, dans la zone de Romain avec l'accord de la mission) :
// le dessin actuel (assets/socle/rendu/personnage.svg) est recoloré partie par partie (peau, cheveux, tenue) et reçoit
// le visage choisi, d'après etat.socle.noyau.joueur. Chaque apparence a sa clé de texture : une scène qui charge le
// personnage après un changement d'apparence prend le nouveau dessin. Quand Jorys 8 livre une image à zones de couleur,
// c'est ici qu'on s'y branche. Réglages : data/socle/rendu/equilibrage.json, clé couleursDuPersonnage.

import { ecouter, joueur, lireDonnees } from '../noyau/noyau.js';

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

// ----- Les couleurs du joueur sur le personnage à zones (V2 FIN ; planche personnage-zones, A-GENERER.md n° 2) -----
// Le corps du premier visage existe aussi « à zones » (assets/guerre/personnages/zones/<id>-zones.webp : cheveux jaune vif,
// tenue bleu vif). Le jeu y pose les couleurs choisies (joueur().couleurs.cheveux et tenue), une fois par apparence, dans
// une adresse data: gardée ici ; tant qu'elle n'est pas prête, la scène prend l'image peinte. Réglages :
// couleursDuPersonnage.zones (data/socle/rendu).

const recolores = new Map(); // `${chemin}|${cheveux}|${tenue}` -> adresse data: (ou une promesse pendant le calcul)

function zones() {
  return reglages().zones;
}

// Le chemin à zones d'une image peinte du corps, ou null (un visage qui a son propre corps n'a pas de zones).
function cheminAZones(chemin) {
  if (typeof chemin !== 'string') return null;
  const nom = chemin.split('/').pop().replace(/\.webp$/, '');
  if (!/^personnage(-|$)/.test(nom) || /^personnage-v\d/.test(nom)) return null;
  return `${zones().dossier}${nom}${zones().suffixe}.webp`;
}

function enHsl(r, g, b) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  let h = max === rr ? (gg - bb) / d + (gg < bb ? 6 : 0) : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  return [h * 60, s, l];
}

function enRgb(h, s, l) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const canal = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const hh = h / 360;
  return [canal(hh + 1 / 3), canal(hh), canal(hh - 1 / 3)].map((v) => Math.round(v * 255));
}

function hslDe(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return enHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
}

// Repeint une zone : la teinte et la saturation de la couleur choisie, la lumière du pixel ramenée à celle de la couleur.
function repeindre(donnees, regle, cible) {
  const [ht, st, lt] = hslDe(cible);
  const px = donnees.data;
  const fin = Math.round((regle.hautMax ?? 1) * donnees.height) * donnees.width * 4; // hautMax : la tête seulement
  for (let i = 0; i < Math.min(px.length, fin); i += 4) {
    if (px[i + 3] === 0) continue;
    const [h, s, l] = enHsl(px[i], px[i + 1], px[i + 2]);
    if (s < regle.saturationMin || h < regle.teinteMin || h > regle.teinteMax || l > (regle.lumiereMax ?? 1)) continue;
    const lumiere = Math.max(0, Math.min(1, l * (lt / regle.lumiere)));
    [px[i], px[i + 1], px[i + 2]] = enRgb(ht, st, lumiere);
  }
}

async function recolorer(cheminZones, couleurs) {
  const image = await new Promise((fini, rate) => {
    const img = new Image();
    img.onload = () => fini(img);
    img.onerror = rate;
    img.src = new URL(`../../../${cheminZones}`, import.meta.url).href;
  });
  const toile = document.createElement('canvas');
  toile.width = image.naturalWidth;
  toile.height = image.naturalHeight;
  const ctx = toile.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const donnees = ctx.getImageData(0, 0, toile.width, toile.height);
  repeindre(donnees, zones().cheveux, couleurs.cheveux);
  repeindre(donnees, zones().tenue, couleurs.tenue);
  ctx.putImageData(donnees, 0, 0);
  return toile.toDataURL('image/webp', zones().qualite);
}

function cleDeCouleurs(chemin, couleurs) {
  return `${chemin}|${couleurs?.cheveux}|${couleurs?.tenue}`;
}

// L'image recolorée de ce chemin peint, si elle est prête ; sinon null (et son calcul est lancé).
function recoloree(chemin, couleurs = joueur().couleurs) {
  const zonesDe = cheminAZones(chemin);
  if (!zonesDe || !couleurs?.cheveux || !couleurs?.tenue) return null;
  const cle = cleDeCouleurs(chemin, couleurs);
  const deja = recolores.get(cle);
  if (typeof deja === 'string') return deja;
  if (!deja) recolores.set(cle, recolorer(zonesDe, couleurs).then((adresse) => { recolores.set(cle, adresse); return adresse; }, () => { recolores.delete(cle); return null; }));
  return null;
}

// Prépare d'avance les images recolorées de ces chemins (la scène suivante les trouve prêtes). Rend une promesse.
export function preparerLesCouleursDuCorps(chemins) {
  const couleurs = joueur().couleurs;
  return Promise.all(chemins.filter(Boolean).map((chemin) => { recoloree(chemin, couleurs); return recolores.get(cleDeCouleurs(chemin, couleurs)); }));
}

// Une image du corps pour une scène : recolorée (clé propre à l'apparence) si c'est possible et prêt, sinon la peinte.
function imageDuCorps(cle, chemin) {
  if (!reglages().enJeu) return { cle, chemin };
  const adresse = recoloree(chemin);
  if (!adresse) return { cle, chemin };
  const { cheveux, tenue } = joueur().couleurs;
  return { cle: `${cle}-${cheveux}-${tenue}`.replace(/[^a-z0-9_-]/gi, ''), chemin: adresse };
}

// Le personnage tel que les scènes le chargent : { cle, chemin }. Avec couleursDuPersonnage.enJeu, le corps à zones aux
// couleurs du joueur quand il est prêt ; sinon l'image peinte (imagePeinte : imageDuPersonnage() de la guerre).
export function personnageEnJeu(cleDeLaScene, imagePeinte) {
  return imageDuCorps(cleDeLaScene, imagePeinte);
}

// Le personnage dans ses quatre directions, pour une scène : { face, dos, gauche, droite }, chacune { cle, chemin } ou null
// quand son image manque ; la face est toujours là. peintes : imagesDuPersonnage() de la guerre (avec ses pas de marche).
// orienter (mouvement.js) choisit l'image selon le sens de la marche.
export function directionsDuPersonnage(cleDeLaScene, peintes) {
  const directions = { face: personnageEnJeu(cleDeLaScene, peintes.face), dos: null, gauche: null, droite: null };
  for (const direction of ['dos', 'gauche', 'droite']) {
    if (peintes[direction]) directions[direction] = imageDuCorps(`${cleDeLaScene}-${direction}`, peintes[direction]);
  }
  // Les pas de la marche (peintes.marche : deux images par direction) : orienter les alterne quand il avance.
  for (const [direction, chemins] of Object.entries(peintes.marche ?? {})) {
    if (directions[direction]) directions[direction].pas = chemins.map((chemin, rang) => imageDuCorps(`${cleDeLaScene}-${direction}-pas${rang + 1}`, chemin));
  }
  return directions;
}

// Au chargement d'une partie, les images du
// corps aux couleurs du joueur se préparent d'avance (import au moment voulu : pas de cycle avec la guerre, piège 38).
async function preparerDAvance() {
  if (!reglages().enJeu) return;
  const { imagesDuPersonnage } = await import('../../guerre/guerre.js');
  const im = imagesDuPersonnage();
  preparerLesCouleursDuCorps([im.face, im.dos, im.gauche, im.droite, ...Object.values(im.marche ?? {}).flat()]);
}
ecouter('partie_chargee', preparerDAvance);
