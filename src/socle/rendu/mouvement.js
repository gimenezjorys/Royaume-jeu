// Le mouvement doux des personnages, héros, bêtes et ennemis (phase 8, mission Jorys 8, retour P34 : « leur animation
// saute d'une image à l'autre »). Tout est fait par le code, à chaque image, sur une seule image par personnage :
// - à l'arrêt, il respire : il s'étire un peu en hauteur, se balance à peine (bouger, sans pas) ;
// - en marche, à chaque pas il se balance, rebondit un peu et penche vers où il va (bouger, avec la part du pas faite) ;
// - on passe de l'un à l'autre en douceur (lissageMs) : il ne se redresse jamais d'un coup ;
// - une place donnée par l'horloge, qui n'avance que dix fois par seconde (groupes de la nuit, interception), est
//   rejointe en douceur (suivre) : l'image ne saute jamais de place ;
// - le personnage du joueur regarde où il va (orienter) : face, dos, gauche ou droite selon les images qu'il a ; sans
//   image de côté, la face est retournée vers la gauche comme avant ; sans image de dos, la face.
// Le rebond passe par l'origine de l'image : sa place (x, y) reste celle que la scène lui donne.
// Réglages : data/socle/rendu, clé mouvement (chaque scène peut avoir les siens pour la marche ou le repos).

import { lireDonnees } from '../noyau/noyau.js';

const ZONE = 'socle/rendu';
const TOUR = Math.PI * 2;
const COTES = { gauche: 'droite', droite: 'gauche' };

export function reglagesDuMouvement() {
  return lireDonnees(ZONE).mouvement;
}

// Ce que le mouvement d'une image retient d'une image à l'autre. phase : décale sa respiration (deux voisins ne bougent
// pas ensemble) ; pas : décale sa foulée ; origineY : son origine verticale au repos (0.5 au milieu, 1 aux pieds).
export function nouvelleAllure({ phase = 0, pas = 0, origineY = 0.5 } = {}) {
  return { phase, pas, origineY, temps: 0, marche: 0, sens: 1, direction: 'face', immobileMs: 0 };
}

// Une image du mouvement. taille : la taille affichée (carrée) ; deltaMs : la durée de l'image ; pas : la part d'un pas
// faite pendant cette image (0 à l'arrêt) ; penche : de -1 à 1, vers où il penche en marchant (par défaut, le sens où il
// va) ; angleEnPlus : un angle de la scène (le penchement d'un coup) ; marche et repos : les réglages de la scène, sinon
// ceux des données.
export function bouger(image, allure, { taille, deltaMs = 0, pas = 0, penche = allure.sens, angleEnPlus = 0, marche = null, repos = null }) {
  const r = reglagesDuMouvement();
  const m = marche ?? r.marche;
  const p = repos ?? r.repos;
  allure.temps += deltaMs;
  allure.pas += pas;
  allure.marche += ((pas > 0 ? 1 : 0) - allure.marche) * Math.min(1, deltaMs / r.lissageMs);
  const enMarche = allure.marche;
  const auRepos = 1 - enMarche;
  const souffle = Math.sin((allure.temps / p.periodeMs) * TOUR + allure.phase);
  const inspire = (souffle + 1) / 2;
  const foulee = Math.sin(allure.pas * Math.PI);
  const angle = enMarche * (penche * m.penchementDegres + foulee * m.balancementDegres) + auRepos * souffle * (p.balancementDegres ?? 0);
  const monte = enMarche * Math.abs(foulee) * m.rebondPart + auRepos * inspire * (p.rebondPart ?? 0);
  // Une vraie foulée (retour de Paulin, 29 nov. 2026 : « un simple balancement de droite à gauche ») : le corps s'écrase
  // un peu quand le pied se pose (plus large, moins haut) et s'étire en haut du pas (ecrasementPart, etirementPart).
  const appui = 1 - Math.abs(foulee); // 1 quand le pied touche le sol, 0 en haut du pas
  const hauteur = 1 + auRepos * inspire * (p.etirementPart ?? 0) + enMarche * ((1 - appui) * (m.etirementPart ?? 0) - appui * (m.ecrasementPart ?? 0));
  const largeur = 1 + enMarche * appui * (m.ecrasementPart ?? 0) * 0.6;
  image.setAngle(angle + angleEnPlus);
  image.setOrigin(0.5, allure.origineY + monte);
  image.setDisplaySize(taille * largeur, taille * hauteur);
}

// Remet une image droite, à sa taille (un combattant qui tombe, un groupe qui fuit).
export function redresser(image, allure, taille) {
  image.setAngle(0).setOrigin(0.5, allure?.origineY ?? 0.5).setDisplaySize(taille, taille);
}

// Fait glisser une place affichée ({ x, y }, changée sur place) vers la place voulue, en douceur ; sans deltaMs, elle
// y va d'un coup (la première image). Renvoie le déplacement de cette image : { dx, dy, parcouru }, et enMarche : vrai
// tant qu'elle va plus vite que vitesseDArretPx par seconde.
export function suivre(affichee, voulue, deltaMs) {
  const { suiviMs, vitesseDArretPx } = reglagesDuMouvement();
  const part = deltaMs ? 1 - Math.exp(-deltaMs / suiviMs) : 1;
  const dx = (voulue.x - affichee.x) * part;
  const dy = (voulue.y - affichee.y) * part;
  affichee.x += dx;
  affichee.y += dy;
  const parcouru = Math.hypot(dx, dy);
  return { dx, dy, parcouru, enMarche: Boolean(deltaMs) && (parcouru * 1000) / deltaMs > vitesseDArretPx };
}

// La direction d'un pas : l'axe où l'on va nettement plus vite (seuil fois) ; entre les deux, celle d'avant si elle va
// encore dans ce sens (pas de va-et-vient en diagonale), sinon l'axe le plus rapide.
function directionDuPas(dx, dy, avant, seuil) {
  const cote = dx < 0 ? 'gauche' : 'droite';
  const hauteur = dy < 0 ? 'dos' : 'face';
  if (Math.abs(dx) > Math.abs(dy) * seuil) return cote;
  if (Math.abs(dy) > Math.abs(dx) * seuil) return hauteur;
  if (avant === cote || avant === hauteur) return avant;
  return Math.abs(dx) >= Math.abs(dy) ? cote : hauteur;
}

// L'image d'une direction et si elle est retournée : celle de la direction, sinon celle de l'autre côté retournée ;
// face ou dos (sinon la face), retournés quand on va vers la gauche, comme avant.
// pas : null à l'arrêt, sinon 0 ou 1 (le pas de la foulée) : une direction qui a ses images de marche (pas) montre
// alors celle de ce pas. Un côté sans images de marche prend celles de l'autre côté, retournées.
function imageDeLaDirection(directions, direction, sens, pas = null) {
  const cleDe = (image) => (pas !== null && image.pas ? image.pas[pas].cle : image.cle);
  if (COTES[direction]) {
    const ici = directions[direction];
    const enFace = directions[COTES[direction]];
    if (pas !== null && !ici?.pas && enFace?.pas) return { cle: cleDe(enFace), retourne: true };
    if (ici) return { cle: cleDe(ici), retourne: false };
    if (enFace) return { cle: cleDe(enFace), retourne: true };
  }
  const image = (direction === 'dos' && directions.dos) || directions.face;
  return { cle: cleDe(image), retourne: sens < 0 && !image.pas };
}

// Le personnage regarde où il va. directions : { face, dos, gauche, droite }, chacune { cle } ou null (la face est
// toujours là) ; dx, dy : son déplacement pendant cette image. À l'arrêt, il se retourne vers nous au bout de
// retourDeFaceMs. Une image sans autre direction que la face (un visiteur, un héros) est seulement retournée.
export function orienter(image, directions, allure, { dx = 0, dy = 0, deltaMs = 0 }) {
  const { seuil, retourDeFaceMs } = reglagesDuMouvement().directions;
  if (dx) allure.sens = Math.sign(dx);
  if (dx || dy) {
    allure.direction = directionDuPas(dx, dy, allure.direction, seuil);
    allure.immobileMs = 0;
  } else if ((allure.immobileMs += deltaMs) >= retourDeFaceMs) {
    allure.direction = 'face';
  }
  // En marche, les images de ses pas alternent avec la foulée (allure.pas avance d'un par pas, bouger).
  const pas = dx || dy ? Math.floor(allure.pas) % 2 : null;
  const { cle, retourne } = imageDeLaDirection(directions, allure.direction, allure.sens, pas);
  if (image.texture.key !== cle) image.setTexture(cle);
  image.setFlipX(retourne);
}

// Les directions dont l'image est chargée dans la scène (une image qui n'a pas pu se charger ne s'affiche jamais) ; la
// face reste toujours, comme avant.
export function directionsChargees(scene, directions) {
  const chargee = (direction, image) => direction === 'face' || (image && scene.textures.exists(image.cle));
  // Les pas d'une direction ne servent que si ses deux images sont chargées.
  const avecSesPas = (image) => (image?.pas && !image.pas.every((pas) => scene.textures.exists(pas.cle)) ? { ...image, pas: null } : image);
  return Object.fromEntries(Object.entries(directions).map(([direction, image]) => [direction, chargee(direction, image) ? avecSesPas(image) : null]));
}

// Toutes les images de ces directions, { cle: chemin } (pour les charger d'un coup).
export function imagesDesDirections(directions) {
  return Object.fromEntries(Object.values(directions).filter(Boolean).flatMap((image) => [image, ...(image.pas ?? [])]).map(({ cle, chemin }) => [cle, chemin]));
}
