// La forêt autour de la ville (chantier « ville plus belle », demande de Jorys : « des arbres de fous, utilise-les ») :
// les arbres peints du décor (decors.js) posés autour de ce qui est révélé, pour une clairière dans une forêt.
// - la lisière : dans l'anneau où le brouillard revient, des chênes, des sapins et des bouleaux mêlés qui en sortent ;
// - les silhouettes : plus loin, dans le brouillard épais, des arbres pâles posés par-dessus lui ;
// - les bosquets : quelques arbres dans le dégagé, loin de tout ce qu'on touche ;
// - l'accompagnement : un ou deux arbres derrière et à côté de chaque bâtiment peint ;
// - les buissons : quelques buissons fleuris dans le dégagé, avec les mêmes règles que les bosquets.
// Un arbre ne se pose jamais sur une image (bâtiment, objet de la carte, défense, lieu du dehors) ni sur sa bulle, près
// d'un chemin, d'un objet à déblayer (même déblayé : on ne doit pas le prendre pour lui), d'une défense ou de la porte.
// Les places sont tirées sur une grille fixe : un arbre gardé ne bouge jamais, celui qui n'a plus sa place s'efface.
// Tout est calculé quand le terrain change (vueVille.mettreAJourLeTerrain), jamais à chaque image.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.lisiere (les images : clé ville.decors).

import { pointsDuChemin } from './chemins.js';
import { imageDArbre, imageDeBuisson, poserUnArbre, poserUnBuisson } from './decors.js';
import { hasardFixe } from './biomes.js';
import { cadreDUnArbre } from './cadres.js';

// Le mélange des numéros de case de decors.js : deux cases voisines ont des tirages sans lien entre eux.
const PREMIERS_DU_MELANGE = [73856093, 19349663];
const BROUILLARD_PLEIN = 1;
const OPAQUE = 1;
const DEGRADE_MIN_PX = 1; // un dégradé de longueur nulle ne peindrait rien

// Les arbres de la vue précédente (on entre dans un bâtiment, on en revient) : ils reviennent sans fondu.
let clesAvant = null;

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

function entre([min, max], part) {
  return min + part * (max - min);
}

// Un nombre entier mêlé de deux entiers (une case de la grille, la place d'un arbre) : deux voisins n'ont rien en commun.
function melange(i, j) {
  return Math.abs(Math.imul(i, PREMIERS_DU_MELANGE[0]) ^ Math.imul(j, PREMIERS_DU_MELANGE[1]));
}

// Un tirage de 0 à 1, ramené de -1 à 1.
function deMoinsUnAUn(part) {
  return part * 2 - 1;
}

// Vrai si deux points sont à moins de ecart l'un de l'autre (sans racine : la grille en fait des milliers).
function proches(a, b, ecart) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy < ecart * ecart;
}

function seTouchent(a, b, marge) {
  return a.gauche < b.droite + marge && a.droite > b.gauche - marge && a.haut < b.bas + marge && a.bas > b.haut - marge;
}

function dansLeCadre(point, cadre, marge) {
  return point.x > cadre.gauche - marge && point.x < cadre.droite + marge && point.y > cadre.haut - marge && point.y < cadre.bas + marge;
}

// Efface le bas d'un canevas : rien de debut, tout à partir de fin, en dégradé entre les deux (le dégradé garde sa
// dernière couleur au-delà de fin).
function effacerLeBas(contexte, debut, fin, { width, height }) {
  const degrade = contexte.createLinearGradient(0, debut, 0, Math.max(fin, debut + DEGRADE_MIN_PX));
  degrade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  degrade.addColorStop(1, 'rgba(0, 0, 0, 1)');
  contexte.globalCompositeOperation = 'destination-out';
  contexte.fillStyle = degrade;
  contexte.fillRect(0, debut, width, height - debut);
  contexte.globalCompositeOperation = 'source-over';
}

// L'ordre où l'on garde les arbres de la grille : les plus dégagés d'abord ; les silhouettes (le brouillard est plein
// partout sous elles) dans un ordre tiré, pour que le plafond maxArbres les éclaircisse partout pareil.
function ordreDuTri(arbre) {
  return arbre.sorte === 'brume' ? BROUILLARD_PLEIN + arbre.ordre : arbre.densite;
}

export class Lisiere {
  // reglages() : les réglages de la ville du format en cours ; brouillard : celui de la vue (densiteEn,
  // rectangleDegage) ; ville : le rectangle de la ville en px du monde ; profondeur(y) : celle d'une image posée en y.
  constructor(scene, { reglages, brouillard, ville, profondeur }) {
    this.scene = scene;
    this.reglages = reglages;
    this.brouillard = brouillard;
    this.ville = ville;
    this.profondeur = profondeur;
    this.arbres = new Map(); // clé → image posée
    this.partants = new Set(); // les images qui s'effacent
    this.tirages = new Map(); // case de la grille → ses tirages
    this.densites = new Map(); // point → brouillard final en ce point, pour les clairières de cleDesDensites
    this.cleDesDensites = null;
    this.avant = clesAvant;
    this.r = null; // les réglages de la ville, lus une fois par dessin
    this.dureeMs = 0; // le temps du dernier dessin (pour la mesure)
    this.signature = null; // ce dont dépendait le dernier dessin (vueVille.dessinerLaLisiere) : rien à cette ouverture
    scene.events.once('shutdown', () => this.vider());
  }

  // Pose la forêt pour le terrain du moment. aretes : les chemins de la ville ; routes : celles du dehors ; cadres :
  // [{ id, gauche, haut, droite, bas }] des images posées et des bulles ; objets : les places du déblayage ; defenses :
  // les places des défenses et de la porte ; accompagnes : [{ id, x, pied, largeur }] des bâtiments peints. Avec effet,
  // les arbres nouveaux apparaissent en fondu (dureeMs).
  dessiner({ aretes = [], routes = [], cadres = [], objets = [], defenses = [], accompagnes = [], effet = false, dureeMs = 0 } = {}) {
    const debut = performance.now();
    this.r = this.reglages();
    if (!this.r.lisiere) return; // sans la clé ville.lisiere, pas de forêt
    this.oublierLesDensitesPerimees();
    const obstacles = this.obstacles({ aretes, routes, cadres, objets, defenses });
    const gardes = this.accompagnement(accompagnes, obstacles);
    this.ajouterLaLisiere(gardes, obstacles);
    this.ajouterLesBuissons(gardes, obstacles);
    this.appliquer(gardes, effet, dureeMs);
    this.avant = null;
    this.dureeMs = performance.now() - debut;
  }

  // Ce que les arbres évitent : les points des chemins, les cadres (celui d'un emplacement, qui a un id, rallongé vers le
  // haut de la taille d'une bulle).
  obstacles({ aretes, routes, cadres, objets, defenses }) {
    const { r } = this;
    const points = [...aretes, ...routes].flatMap((arete) => pointsDuChemin(arete, r.lisiere.pasDesCheminsPx));
    return { points, cadres: cadres.map((cadre) => (cadre.id ? { ...cadre, haut: cadre.haut - r.bulles.taillePx } : cadre)), objets, defenses };
  }

  // ----- Les places -----

  // Ce qui reste du brouillard en un point quand toutes les clairières sont ouvertes (0 dégagé, 1 plein), gardé tant
  // qu'elles ne changent pas (une nuit, une image qui change ne relisent pas le brouillard).
  densiteEn(x, y) {
    const cle = `${x}|${y}`;
    if (!this.densites.has(cle)) this.densites.set(cle, this.brouillard.densiteEn(x, y, { finale: true }) / (this.r.brouillard.opacite || BROUILLARD_PLEIN));
    return this.densites.get(cle);
  }

  // Les densités gardées ne valent que pour les clairières du moment (leur place et leur rayon final).
  oublierLesDensitesPerimees() {
    const cle = [...this.brouillard.clairieres].map(([nom, { vers: c }]) => `${nom}:${c.x},${c.y},${c.rayon},${c.rayonY}`).join(';');
    if (cle === this.cleDesDensites) return;
    this.densites.clear();
    this.cleDesDensites = cle;
  }

  sorteDe(densite) {
    const r = this.r.lisiere;
    if (densite < r.densiteMin) return 'bosquet';
    return densite < r.seuilProfond ? 'anneau' : 'brume';
  }

  // Un arbre voulu, avec le brouillard à son pied et le cadre opaque de son image ; null sans image d'arbre.
  arbre(arbre) {
    const cle = imageDArbre(this.scene, arbre.x, arbre.y, arbre.rang);
    if (!cle) return null;
    const { echelle, pied } = this.r.decors;
    const densite = arbre.densite ?? this.densiteEn(arbre.x, arbre.y);
    return { ...arbre, densite, cadre: cadreDUnArbre(this.scene, cle, arbre.x, arbre.y, arbre.taille * echelle, pied) };
  }

  // Vrai si l'arbre gêne : sur une image ou la place de sa bulle, un chemin sous lui ou trop près de son pied, un objet à
  // déblayer, une défense ou la porte trop près. sauf : les ids des cadres qui ne comptent pas (les bâtiments peints
  // derrière lesquels passe un arbre d'accompagnement).
  gene(arbre, ecarts, obstacles, sauf = new Set()) {
    const r = this.r.lisiere;
    return obstacles.objets.some((objet) => proches(arbre, objet, r.ecartDesObjetsPx))
      || obstacles.defenses.some((defense) => proches(arbre, defense, r.ecartDesDefensesPx))
      || obstacles.cadres.some((cadre) => !sauf.has(cadre.id) && seTouchent(arbre.cadre, cadre, ecarts.ecartDesCadresPx))
      || obstacles.points.some((point) => proches(arbre, point, ecarts.ecartDesCheminsPx) || dansLeCadre(point, arbre.cadre, r.demiLargeurDesCheminsPx));
  }

  // Vrai si le haut et les deux côtés du houppier sont dans le brouillard épais (une silhouette ne déborde pas sur l'herbe).
  dansLaBrume(arbre) {
    const { densiteDuHouppier } = this.r.lisiere.sortes.brume;
    const { gauche, haut, droite, bas } = arbre.cadre;
    const milieu = (haut + bas) / 2;
    return [[arbre.x, haut], [gauche, milieu], [droite, milieu]].every(([x, y]) => this.densiteEn(x, y) >= densiteDuHouppier);
  }

  // Vrai si le haut du houppier n'est pas noyé dans le brouillard (au plus densiteMaxDuHouppier de sa sorte) : pas de
  // tronc sans tête à la sortie de la brume.
  houppierVisible(arbre) {
    const max = this.r.lisiere.sortes[arbre.sorte].densiteMaxDuHouppier;
    return max === undefined || this.densiteEn(arbre.x, arbre.cadre.haut) <= max;
  }

  // Vrai si l'arbre est assez loin des arbres déjà gardés : ecartEntreArbresPx, ou l'écart propre à sa sorte (ou au buisson).
  trouvePlace(arbre, gardes) {
    const { ecartEntreArbresPx, sortes } = this.r.lisiere;
    const ecart = arbre.ecart ?? sortes[arbre.sorte]?.ecartEntreArbresPx ?? ecartEntreArbresPx;
    for (const garde of gardes.values()) if (proches(arbre, garde, ecart)) return false;
    return true;
  }

  // ----- L'accompagnement des bâtiments peints -----

  // Au plus parBatiment arbres par bâtiment (et max en tout), aux places du bâtiment dans un ordre tiré pour lui.
  accompagnement(accompagnes, obstacles) {
    const a = this.r.lisiere.accompagnement;
    const gardes = new Map();
    for (const batiment of accompagnes) {
      let poses = 0;
      for (const arbre of this.arbresDuBatiment(batiment)) {
        if (poses >= a.parBatiment || gardes.size >= a.max) break;
        if (!this.accompagneBien(arbre, accompagnes, obstacles) || !this.trouvePlace(arbre, gardes)) continue;
        gardes.set(arbre.cle, arbre);
        poses += 1;
      }
    }
    return gardes;
  }

  // Les arbres possibles autour d'un bâtiment, dans l'ordre où on les essaie (tirés par son id, toujours les mêmes) ;
  // l'espèce de chacun suit sa place. Toutes ses places montent ou descendent ensemble d'au plus decalageDy (tiré pour
  // lui) : les arbres de deux bâtiments d'une même rangée ne sont pas à la même hauteur.
  arbresDuBatiment(batiment) {
    const a = this.r.lisiere.accompagnement;
    const hasard = hasardFixe(`accompagnement-${batiment.id}`);
    const decalage = deMoinsUnAUn(hasardFixe(`accompagnement-dy-${batiment.id}`)()) * (a.decalageDy ?? 0);
    const tires = a.places.map(([dx, dy]) => ({ dx, dy, taille: entre(a.taillePx, hasard()), ordre: hasard() }));
    return tires.sort((p, q) => p.ordre - q.ordre).map(({ dx, dy, taille }) => {
      const x = Math.round(batiment.x + dx * batiment.largeur);
      const y = Math.round(batiment.pied + (dy + decalage) * batiment.largeur);
      const rang = a.rangs[melange(x, y) % a.rangs.length];
      return this.arbre({ cle: `accompagnement-${batiment.id}-${x}-${y}-${rang}`, x, y, taille, rang, sorte: 'accompagnement' });
    }).filter(Boolean);
  }

  // Les mêmes règles que la lisière, sauf les cadres des bâtiments peints dont l'arbre est assez loin derrière (son pied
  // piedPlusHautPx au moins au-dessus du leur : il passe derrière eux). Leurs bulles restent libres.
  accompagneBien(arbre, accompagnes, obstacles) {
    const { piedPlusHautPx } = this.r.lisiere.accompagnement;
    const batimentsDevant = new Set(accompagnes.filter((batiment) => arbre.y <= batiment.pied - piedPlusHautPx).map((batiment) => batiment.id));
    return !this.gene(arbre, this.r.lisiere.sortes.anneau, obstacles, batimentsDevant);
  }

  // ----- La lisière, les silhouettes et les bosquets -----

  // Les candidats de toute la grille, dans l'ordre du tri, à ecartEntreArbresPx les uns des autres, au plus maxArbres.
  ajouterLaLisiere(gardes, obstacles) {
    const { maxArbres } = this.r.lisiere;
    const candidats = this.candidats(obstacles).sort((a, b) => ordreDuTri(a) - ordreDuTri(b));
    let poses = 0;
    for (const arbre of candidats) {
      if (poses >= maxArbres) break;
      if (!this.trouvePlace(arbre, gardes)) continue;
      gardes.set(arbre.cle, arbre);
      poses += 1;
    }
  }

  // La grille couvre le dégagé et debordPx autour, sans sortir de la ville de plus de horsDeLaVillePx.
  zoneDeLaGrille() {
    const degage = this.brouillard.rectangleDegage();
    if (!degage) return null;
    const { debordPx, horsDeLaVillePx } = this.r.lisiere;
    const { x, y, largeur, hauteur } = this.ville;
    return {
      gauche: Math.max(degage.x - debordPx, x - horsDeLaVillePx),
      haut: Math.max(degage.y - debordPx, y - horsDeLaVillePx),
      droite: Math.min(degage.x + degage.largeur + debordPx, x + largeur + horsDeLaVillePx),
      bas: Math.min(degage.y + degage.hauteur + debordPx, y + hauteur + horsDeLaVillePx),
    };
  }

  // Les arbres possibles de la grille ; une case dont la chance dépasse la plus grande probabilité des sortes n'aura
  // jamais d'arbre : on ne lit même pas le brouillard à sa place.
  candidats(obstacles) {
    const zone = this.zoneDeLaGrille();
    if (!zone) return [];
    const { pasPx, sortes } = this.r.lisiere;
    const plafond = Math.max(...Object.values(sortes).map((sorte) => sorte.probabilite));
    const liste = [];
    for (let i = Math.ceil(zone.gauche / pasPx); i * pasPx <= zone.droite; i++) {
      for (let j = Math.ceil(zone.haut / pasPx); j * pasPx <= zone.bas; j++) {
        if (this.tiragesDe(i, j).chance > plafond) continue;
        const arbre = this.candidatDeLaCase(i, j, obstacles);
        if (arbre) liste.push(arbre);
      }
    }
    return liste;
  }

  // Les tirages d'une case, toujours les mêmes : décalage du pied, chance d'y avoir un arbre, petit ou non, taille,
  // espèce, rang parmi les silhouettes.
  tiragesDe(i, j) {
    const cle = `${i}/${j}`;
    if (!this.tirages.has(cle)) {
      const hasard = hasardFixe(`lisiere-${melange(i, j)}`);
      this.tirages.set(cle, { dx: hasard(), dy: hasard(), chance: hasard(), petit: hasard(), taille: hasard(), espece: hasard(), ordre: hasard() });
    }
    return this.tirages.get(cle);
  }

  // L'arbre d'une case de la grille, ou null : sa sorte suit le brouillard à son pied (bosquet, anneau ou brume).
  candidatDeLaCase(i, j, obstacles) {
    const r = this.r.lisiere;
    const t = this.tiragesDe(i, j);
    const x = i * r.pasPx + deMoinsUnAUn(t.dx) * r.decalage * r.pasPx;
    const y = j * r.pasPx + deMoinsUnAUn(t.dy) * r.decalage * r.pasPx;
    const densite = this.densiteEn(x, y);
    const sorte = this.sorteDe(densite);
    if (t.chance > r.sortes[sorte].probabilite) return null;
    const especes = densite > r.seuilDuFond ? r.especes.fond : r.especes.bord;
    const rang = especes[Math.floor(t.espece * especes.length)];
    const taille = entre(t.petit < r.petits.part ? r.petits.taillePx : r.taillePx, t.taille);
    const arbre = this.arbre({ cle: `lisiere-${i}-${j}-${sorte}-${rang}`, x, y, taille, rang, sorte, densite, ordre: t.ordre });
    if (!arbre || this.gene(arbre, r.sortes[sorte], obstacles)) return null;
    if (sorte === 'brume') return this.dansLaBrume(arbre) ? arbre : null;
    return this.houppierVisible(arbre) ? arbre : null;
  }

  // ----- Les buissons -----

  // Quelques buissons sur la même grille (leurs propres tirages), dans le dégagé seulement (moins de densiteMin de
  // brouillard), loin de ce qu'on touche et des arbres gardés, dans un ordre tiré, au plus max. Sans image, aucun.
  ajouterLesBuissons(gardes, obstacles) {
    const b = this.r.lisiere.buissons;
    const zone = this.zoneDeLaGrille();
    if (!b || !zone) return;
    const { pasPx } = this.r.lisiere;
    const candidats = [];
    for (let i = Math.ceil(zone.gauche / pasPx); i * pasPx <= zone.droite; i++) {
      for (let j = Math.ceil(zone.haut / pasPx); j * pasPx <= zone.bas; j++) {
        const buisson = this.buissonDeLaCase(i, j, obstacles);
        if (buisson) candidats.push(buisson);
      }
    }
    let poses = 0;
    for (const buisson of candidats.sort((p, q) => p.ordre - q.ordre)) {
      if (poses >= b.max) break;
      if (!this.trouvePlace(buisson, gardes)) continue;
      gardes.set(buisson.cle, buisson);
      poses += 1;
    }
  }

  // Le buisson d'une case, ou null : sa chance (probabilite), sa place décalée comme un arbre, sa taille.
  buissonDeLaCase(i, j, obstacles) {
    const r = this.r.lisiere;
    const hasard = hasardFixe(`buisson-${melange(i, j)}`);
    const t = { chance: hasard(), dx: hasard(), dy: hasard(), taille: hasard(), ordre: hasard() };
    if (t.chance > r.buissons.probabilite) return null;
    const x = i * r.pasPx + deMoinsUnAUn(t.dx) * r.decalage * r.pasPx;
    const y = j * r.pasPx + deMoinsUnAUn(t.dy) * r.decalage * r.pasPx;
    const densite = this.densiteEn(x, y);
    if (densite >= r.densiteMin) return null;
    const cle = imageDeBuisson(this.scene, x, y);
    if (!cle) return null;
    const taille = entre(r.buissons.taillePx, t.taille);
    const cadre = cadreDUnArbre(this.scene, cle, x, y, taille, this.r.decors.piedDuBuisson);
    const buisson = { cle: `buisson-${i}-${j}`, x, y, taille, sorte: 'buisson', densite, cadre, ordre: t.ordre, ecart: r.buissons.ecartEntreArbresPx };
    return this.gene(buisson, r.buissons, obstacles) ? null : buisson;
  }

  // ----- Les images -----

  // Les arbres qui n'ont plus leur place s'effacent ; les gardés ne bougent pas (leur teinte suit le brouillard) ; les
  // nouveaux apparaissent, en fondu avec effet (sauf ceux de la vue précédente).
  appliquer(gardes, effet, dureeMs) {
    for (const [cle, image] of [...this.arbres]) {
      if (gardes.has(cle)) continue;
      this.arbres.delete(cle);
      this.fairePartir(image);
    }
    for (const [cle, arbre] of gardes) {
      const image = this.arbres.get(cle);
      if (image) this.teinter(image, arbre);
      else this.poser(arbre, effet && !this.avant?.has(cle), dureeMs);
    }
  }

  poser(arbre, fondu, dureeMs) {
    const image = arbre.sorte === 'buisson' ? poserUnBuisson(this.scene, arbre.x, arbre.y, arbre.taille) : poserUnArbre(this.scene, arbre.x, arbre.y, arbre.taille, arbre.rang);
    if (!image) return;
    this.couperLePied(image, arbre);
    const opacite = this.opaciteDe(arbre);
    image.setDepth(this.profondeurDe(arbre)).setAlpha(fondu ? 0 : opacite);
    this.teinter(image, arbre);
    this.arbres.set(arbre.cle, image);
    if (fondu) this.scene.tweens.add({ targets: image, alpha: opacite, duration: dureeMs, ease: 'Sine.easeOut' });
  }

  // Une silhouette prend une copie de son image dont le bas (l'îlot d'herbe sous le tronc) s'efface en dégradé sur
  // fonduSousLePied, jusqu'à coupeSousLePied sous son pied (en part de l'image) : elle sort de la brume sans disque
  // d'herbe ni bord coupé droit. Elle est retournée selon retournee (tiré par sa place) : les images se répètent moins.
  couperLePied(image, arbre) {
    const sorte = this.r.lisiere.sortes[arbre.sorte];
    if (sorte?.coupeSousLePied === undefined) return;
    image.setTexture(this.textureFondue(image.texture.key, sorte));
    if (sorte.retournee) image.setFlipX(hasardFixe(`retournee-${arbre.cle}`)() < sorte.retournee);
  }

  // La copie fondue d'une texture d'arbre, faite une fois (clé « <clé>-silhouette ») ; la même taille que l'image, donc
  // sa taille affichée et son origine ne changent pas.
  textureFondue(cle, sorte) {
    const { textures } = this.scene;
    const fondue = `${cle}-silhouette`;
    if (textures.exists(fondue)) return fondue;
    if (!textures.exists(cle)) return cle;
    const source = textures.get(cle).getSourceImage();
    const canevas = textures.createCanvas(fondue, source.width, source.height);
    const contexte = canevas.getContext();
    contexte.drawImage(source, 0, 0);
    const fin = source.height * (this.r.decors.pied + sorte.coupeSousLePied);
    effacerLeBas(contexte, fin - source.height * (sorte.fonduSousLePied ?? 0), fin, source);
    canevas.refresh();
    return fondue;
  }

  fairePartir(image) {
    this.scene.tweens.killTweensOf(image);
    this.partants.add(image);
    this.scene.tweens.add({
      targets: image, alpha: 0, duration: this.r.lisiere.departMs, ease: 'Sine.easeIn',
      onComplete: () => { this.partants.delete(image); image.destroy(); },
    });
  }

  // Une silhouette est posée sur le brouillard ; les autres arbres passent derrière un bâtiment dont le pied est un peu
  // plus bas que le leur (sans toucher à la profondeur des bâtiments).
  profondeurDe(arbre) {
    const { r } = this;
    if (arbre.sorte === 'brume') return r.brouillard.profondeur + r.lisiere.sortes.brume.auDessusDuBrouillard;
    return this.profondeur(arbre.y - r.lisiere.decalageDeProfondeurPx);
  }

  opaciteDe(arbre) {
    return arbre.sorte === 'brume' ? this.r.lisiere.sortes.brume.opacite : OPAQUE;
  }

  // Une silhouette prend la teinte de la brume, un arbre loin dans l'anneau celle du fond ; les autres gardent la leur.
  teinter(image, arbre) {
    const r = this.r.lisiere;
    const teinte = arbre.sorte === 'brume' ? r.sortes.brume.teinte : arbre.densite > r.seuilDuFond ? r.teinteDuFond : null;
    if (teinte) image.setTint(couleur(teinte));
    else image.clearTint();
  }

  // La vue se ferme : on retient les arbres posés, on oublie le reste.
  vider() {
    clesAvant = new Set(this.arbres.keys());
    for (const image of [...this.arbres.values(), ...this.partants]) {
      this.scene.tweens.killTweensOf(image);
      image.destroy();
    }
    this.arbres.clear();
    this.partants.clear();
    this.tirages.clear();
    this.densites.clear();
  }
}
