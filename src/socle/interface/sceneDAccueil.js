// La scène vivante de la page d'accueil (accueilDuJeu.js) : un paysage peint qui bouge derrière les boutons. Le manoir du
// joueur (à son niveau), un voisin, des arbres, des héros et des marcheurs, un moulin, le soleil et la lune qui tournent
// (aube, jour, crépuscule, nuit), des nuages, de la fumée, des oiseaux, des lucioles. À chaque ouverture, le tirage change :
// saison, météo, heure, voisins, héros. Au doigt : glisser déplace le regard ; toucher un bâtiment, un arbre, un
// personnage, le moulin, le soleil ou la lune (l'heure avance), le ciel (oiseaux ou étoile filante) ou le pré (fleurs).
// Deux canevas : le ciel et le sol (couleurs calculées), puis le monde (images du jeu, voilées selon l'heure).
// Ce qui se tire au sort et les images : data/socle/interface, clé accueilDuJeu.scene. La scène s'arrête seule quand la
// page est retirée.
import { lireDonnees } from '../noyau/noyau.js';
import { creer } from './elements.js';

const ZONE = 'socle/interface';
const RACINE = new URL('../../../', import.meta.url);
const H = 390; // hauteur de la maquette : tout se dessine dans cette unité
const HORIZON = 200;
const ANCRE = 0.95; // le pied d'une image est à cette part de sa hauteur
const TOUR = Math.PI * 2;

// Les moments du jour (t de 0 à 1) : couleurs du ciel, lumière sur le sol, voile sur les images, part de nuit.
const AUBE = { haut: [70, 84, 150], bas: [255, 180, 136], lumiere: [0.96, 0.82, 0.8], voile: [255, 150, 110, 0.16], nuit: 0.25 };
const JOUR = { haut: [70, 150, 230], bas: [200, 234, 250], lumiere: [1, 1, 1], voile: [255, 255, 255, 0], nuit: 0 };
const SOIR = { haut: [84, 66, 140], bas: [255, 146, 84], lumiere: [1, 0.76, 0.64], voile: [255, 110, 50, 0.22], nuit: 0.3 };
const NUIT = { haut: [8, 12, 42], bas: [40, 56, 112], lumiere: [0.32, 0.4, 0.64], voile: [12, 22, 70, 0.44], nuit: 1 };
const MOMENTS = [[0, AUBE], [0.1, JOUR], [0.4, JOUR], [0.5, SOIR], [0.6, NUIT], [0.92, NUIT], [1, AUBE]];
const DEPARTS = [0.02, 0.14, 0.26, 0.36, 0.46, 0.51, 0.66, 0.8];

const SAISONS = {
  printemps: { pre: [132, 196, 88], pre2: [74, 140, 58], colline: [112, 176, 100], loin: [128, 170, 156], mont: [140, 154, 196], chemin: [216, 188, 132], teinte: null, fleurs: true },
  ete: { pre: [156, 190, 74], pre2: [92, 136, 50], colline: [134, 174, 84], loin: [146, 176, 140], mont: [150, 160, 196], chemin: [222, 196, 138], teinte: null, fleurs: true },
  automne: { pre: [184, 166, 76], pre2: [128, 108, 50], colline: [186, 146, 74], loin: [176, 148, 116], mont: [150, 146, 180], chemin: [200, 168, 120], teinte: [220, 112, 28, 0.46], fleurs: false },
  hiver: { pre: [238, 244, 252], pre2: [194, 208, 230], colline: [216, 228, 242], loin: [192, 206, 228], mont: [204, 214, 238], chemin: [206, 200, 194], teinte: [240, 246, 255, 0.62], fleurs: false },
};
const COULEURS_DES_FLEURS = [[255, 120, 150], [255, 214, 90], [250, 250, 255], [190, 140, 255], [255, 150, 70]];

const alea = (a, b) => a + Math.random() * (b - a);
const choisir = (liste) => liste[Math.floor(Math.random() * liste.length)];
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const melange = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const eclaire = (c, lumiere) => c.map((v, i) => Math.min(255, v * lumiere[i]));
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

function tirerAuPoids(poids) {
  const noms = Object.keys(poids).filter((nom) => !nom.startsWith('_'));
  let reste = Math.random() * noms.reduce((somme, nom) => somme + poids[nom], 0);
  for (const nom of noms) { reste -= poids[nom]; if (reste <= 0) return nom; }
  return noms[0];
}

// L'ambiance à l'instant t : le mélange des deux moments qui l'entourent.
function ambianceA(t) {
  const u = ((t % 1) + 1) % 1;
  let i = 1;
  while (MOMENTS[i][0] < u) i += 1;
  const [t0, a] = MOMENTS[i - 1];
  const [t1, b] = MOMENTS[i];
  const k = (u - t0) / (t1 - t0);
  return { t: u, haut: melange(a.haut, b.haut, k), bas: melange(a.bas, b.bas, k), lumiere: melange(a.lumiere, b.lumiere, k), voile: melange(a.voile, b.voile, k), nuit: a.nuit + (b.nuit - a.nuit) * k };
}

// Une image du jeu, prête quand elle est chargée ; teinte ([r, v, b, part]) la recolore (arbres d'automne et d'hiver).
function charger(chemin, teinte = null) {
  const prete = { source: null };
  if (!chemin) return prete;
  const image = new Image();
  image.onload = () => {
    if (!teinte) { prete.source = image; return; }
    const toile = document.createElement('canvas');
    toile.width = image.naturalWidth; toile.height = image.naturalHeight;
    const c = toile.getContext('2d');
    c.drawImage(image, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = rgb(teinte, teinte[3]);
    c.fillRect(0, 0, toile.width, toile.height);
    prete.source = toile;
  };
  image.src = new URL(chemin, RACINE).href;
  return prete;
}

function poser(c, source, x, y, h, { retourne = false, ecrase = 1, penche = 0 } = {}) {
  if (!source) return;
  const l = (h * source.width) / source.height;
  c.save();
  c.translate(x, y);
  c.rotate(penche);
  c.scale((retourne ? -1 : 1) * (2 - ecrase), ecrase);
  c.drawImage(source, -l / 2, -h * ANCRE, l, h);
  c.restore();
}

// Le rebond d'une chose touchée (1 = au repos), pendant 0,6 s.
function rebond(depuis) {
  if (depuis > 0.6) return 1;
  const k = depuis / 0.6;
  return 1 + 0.1 * Math.sin(k * Math.PI * 3) * (1 - k);
}

// niveauDuManoir : le niveau du manoir de la partie en cours (null : tiré au sort). Rend l'élément à poser dans la page.
export function creerLaSceneDAccueil(niveauDuManoir = null) {
  const reglages = lireDonnees(ZONE).accueilDuJeu.scene;
  const calme = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const part = calme ? 0.4 : 1;
  const ciel = creer('canvas.accueil-toile');
  const monde = creer('canvas.accueil-toile');
  const element = creer('div.accueil-scene', { 'aria-hidden': 'true' }, [ciel, monde]);
  const cc = ciel.getContext('2d');
  const cm = monde.getContext('2d');

  // ----- Le tirage de cette ouverture -----
  const nomDeSaison = choisir(reglages.saisons);
  const saison = SAISONS[nomDeSaison] ?? SAISONS.printemps;
  let meteo = tirerAuPoids(reglages.meteos);
  if (nomDeSaison === 'hiver' && meteo === 'pluie') meteo = 'nuageux';
  const pluie = meteo === 'pluie';
  let heure = choisir(DEPARTS);
  let heureVue = heure;
  const phases = Array.from({ length: 8 }, () => alea(0, TOUR));

  let W = 844;
  let regard = 0; // le regard glissé au doigt, en unités
  let maintenant = 0;
  const choses = []; // ce qui se trie par profondeur : bâtiments, arbres, héros, marcheurs
  const fumees = [];
  const etincelles = [];
  const coeurs = [];
  const fleurs = [];
  const oiseaux = [];
  const filantes = [];
  let moulinElan = 0;
  let moulinAngle = 0;
  let prochainsOiseaux = alea(2, 6);
  let prochaineFilante = alea(4, 10);

  // ----- Les choses posées -----
  const niveaux = Object.keys(reglages.manoirs).filter((n) => !n.startsWith('_')).map(Number).sort((a, b) => a - b);
  const niveau = niveauDuManoir === null || niveauDuManoir === undefined
    ? choisir(niveaux.filter((n) => n > 0))
    : niveaux.filter((n) => n <= niveauDuManoir).pop() ?? niveaux[0];
  const batiment = (fiche, dx, y, h) => choses.push({ genre: 'batiment', image: charger(fiche.image), fumee: fiche.fumee ?? null, dx, y, h, touche: -9, prochaineFumee: 0 });
  batiment(reglages.manoirs[niveau], 138, 334, 236);
  const voisins = [...reglages.voisins].sort(() => Math.random() - 0.5);
  batiment(voisins[0], 318, 272, 104);
  batiment(voisins[1 % voisins.length], 500, 262, 92);
  batiment(voisins[2 % voisins.length], 690, 282, 108);

  const arbre = (liste, fx, y, h) => choses.push({ genre: 'arbre', image: charger(choisir(liste), saison.teinte), fx, y, h, phase: alea(0, TOUR), touche: -9 });
  for (let i = 0; i < reglages.nombres.arbres; i += 1) {
    const y = alea(210, 246);
    arbre(reglages.arbres, alea(-0.05, 1.05), y, 34 + (y - 205) * 1.1);
  }
  arbre(reglages.arbres, 0.5, 300, 120);
  arbre(reglages.buissons, 0.62, 388, 52);
  arbre(reglages.buissons, 0.985, 384, 60);
  arbre(reglages.buissons, 0.2, 392, 56);

  const heros = [...reglages.heros].sort(() => Math.random() - 0.5);
  const places = [[248, 350, 60], [44, 356, 62], [286, 286, 40], [520, 300, 46]];
  places.slice(0, reglages.nombres.heros).forEach(([dx, y, h], i) => {
    choses.push({ genre: 'heros', image: charger(heros[i % heros.length]), dx, y, h, phase: alea(0, TOUR), retourne: Math.random() < 0.5, touche: -9 });
  });

  const route = (x) => 369 + 4 * Math.sin(x / 90 + phases[7]);
  function relancer(marcheur, auBord) {
    const pas = choisir(reglages.marcheurs);
    marcheur.pas = pas.map((chemin) => charger(chemin));
    marcheur.sens = Math.random() < 0.5 ? 1 : -1;
    marcheur.vitesse = alea(13, 22);
    marcheur.ecart = alea(-5, 5);
    marcheur.x = auBord ? (marcheur.sens > 0 ? -50 : W + 50) : alea(0, W);
    marcheur.phase = alea(0, 2);
  }
  for (let i = 0; i < reglages.nombres.marcheurs; i += 1) {
    const marcheur = { genre: 'marcheur', h: 64, touche: -9, y: 0 };
    relancer(marcheur, false);
    choses.push(marcheur);
  }

  const etoiles = Array.from({ length: 80 }, () => ({ fx: Math.random(), y: alea(4, HORIZON - 30), r: alea(0.4, 1.3), phase: alea(0, TOUR) }));
  const nombreDeNuages = { clair: 4, nuageux: 9, pluie: 11 }[meteo] ?? 5;
  const nuages = Array.from({ length: nombreDeNuages }, () => ({
    x: alea(-100, 1100), y: alea(18, 120), taille: alea(0.7, 1.5), vitesse: alea(2.5, 7),
    bosses: Array.from({ length: 5 }, (_, i) => [i * 15 - 30 + alea(-4, 4), alea(-7, 5), alea(11, 19)]),
  }));
  const herbes = Array.from({ length: 70 }, () => ({ fx: Math.random(), y: alea(214, 390), couleur: choisir(COULEURS_DES_FLEURS), fleur: Math.random() < 0.45 }));

  // Ce qui vole selon la saison : pétales, pollen et papillons, feuilles, flocons ; et la pluie.
  const volants = [];
  const semer = (genre, nombre, fabrique) => { for (let i = 0; i < Math.round(nombre * part); i += 1) volants.push({ genre, x: alea(0, 1000), y: alea(0, H), phase: alea(0, TOUR), ...fabrique() }); };
  if (nomDeSaison === 'printemps') semer('petale', reglages.nombres.volants, () => ({ vx: alea(8, 18), vy: alea(8, 16), taille: alea(1.6, 3), couleur: choisir([[255, 190, 210], [255, 226, 236], [255, 160, 190]]) }));
  if (nomDeSaison === 'automne') semer('feuille', reglages.nombres.volants, () => ({ vx: alea(10, 24), vy: alea(12, 22), taille: alea(2.2, 4), couleur: choisir([[226, 120, 30], [200, 70, 30], [236, 180, 50]]) }));
  if (nomDeSaison === 'hiver') semer('flocon', reglages.nombres.volants * 2, () => ({ vx: alea(-4, 8), vy: alea(14, 30), taille: alea(0.8, 2.2), couleur: [255, 255, 255] }));
  if (nomDeSaison === 'ete') {
    semer('pollen', reglages.nombres.volants, () => ({ vx: alea(2, 7), vy: alea(-4, -1), taille: alea(0.6, 1.3), couleur: [255, 244, 190] }));
    if (!pluie) semer('papillon', 6, () => ({ vx: 0, vy: 0, taille: alea(2.4, 3.4), couleur: choisir(COULEURS_DES_FLEURS), cx: alea(0.45, 1), cy: alea(250, 370) }));
  }
  if (pluie) semer('goutte', 90, () => ({ vx: -60, vy: alea(330, 430), taille: alea(6, 11), couleur: [200, 220, 255] }));
  const lucioles = nomDeSaison === 'hiver' ? [] : Array.from({ length: Math.round(reglages.nombres.lucioles * part) }, () => ({ fx: Math.random(), y: alea(215, 385), phase: alea(0, TOUR), rythme: alea(0.4, 1.1) }));

  // ----- Le relief -----
  const montagne = (x) => 158 - 42 * Math.abs(Math.sin(x * 0.0095 + phases[0])) - 18 * Math.abs(Math.sin(x * 0.027 + phases[1]));
  const collineLoin = (x) => 180 + 9 * Math.sin(x * 0.012 + phases[2]) + 5 * Math.sin(x * 0.031 + phases[3]);
  const collinePres = (x) => HORIZON + 5 * Math.sin(x * 0.009 + phases[4]) + 3 * Math.sin(x * 0.024 + phases[5]);
  function relief(forme, couleur, glisse) {
    cc.fillStyle = couleur;
    cc.beginPath();
    cc.moveTo(0, H);
    for (let x = 0; x <= W + 10; x += 10) cc.lineTo(x, forme(x + glisse));
    cc.lineTo(W, H);
    cc.fill();
  }

  const xDe = (chose) => (chose.genre === 'marcheur' ? chose.x : chose.dx !== undefined ? W - chose.dx : chose.fx * W) - regard;
  function etoile(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const rayon = i % 2 ? r * 0.35 : r;
      c.lineTo(x + Math.cos((i * TOUR) / 8) * rayon, y + Math.sin((i * TOUR) / 8) * rayon);
    }
    c.fill();
  }
  function gerbe(x, y, nombre, couleur = [255, 224, 120]) {
    for (let i = 0; i < nombre; i += 1) {
      const angle = alea(0, TOUR);
      const elan = alea(20, 70);
      etincelles.push({ x, y, vx: Math.cos(angle) * elan, vy: Math.sin(angle) * elan - 30, age: 0, vie: alea(0.5, 1), r: alea(1.5, 3.5), couleur });
    }
  }
  function bouffee(x, y) {
    fumees.push({ x, y, vx: alea(2, 6), vy: alea(-12, -7), age: 0, vie: alea(3, 4.5), r: alea(2.5, 4) });
  }
  function envol(x, y, nombre) {
    const sens = Math.random() < 0.5 ? 1 : -1;
    for (let i = 0; i < nombre; i += 1) oiseaux.push({ x: x - sens * i * alea(8, 14), y: y + alea(-12, 12), vx: sens * alea(34, 48), vy: alea(-7, -1), phase: alea(0, TOUR), taille: alea(3, 4.6) });
  }
  function filante(x, y) {
    filantes.push({ x, y, vx: alea(-260, -180), vy: alea(70, 120), age: 0, vie: 0.9 });
  }
  const astres = (ambiance) => {
    const pos = (k) => ({ x: W * (0.4 + 0.58 * k) - regard * 0.05, y: HORIZON + 16 - Math.sin(Math.PI * k) * 176 });
    return { soleil: ambiance.t < 0.54 ? pos(ambiance.t / 0.52) : null, lune: ambiance.t > 0.52 ? pos((ambiance.t - 0.54) / 0.46) : ambiance.t < 0.02 ? pos(1) : null };
  };

  // ----- Le ciel et le sol -----
  function peindreLeCiel(ambiance, dt) {
    const gris = pluie ? 0.55 : meteo === 'nuageux' ? 0.15 : 0;
    const haut = melange(ambiance.haut, eclaire([120, 128, 142], ambiance.lumiere), gris);
    const bas = melange(ambiance.bas, eclaire([170, 176, 186], ambiance.lumiere), gris);
    const fond = cc.createLinearGradient(0, 0, 0, HORIZON + 10);
    fond.addColorStop(0, rgb(haut));
    fond.addColorStop(1, rgb(bas));
    cc.fillStyle = fond;
    cc.fillRect(0, 0, W, H);

    cc.fillStyle = '#fff';
    for (const e of etoiles) {
      cc.globalAlpha = ambiance.nuit ** 2 * (0.55 + 0.45 * Math.sin(maintenant * 1.6 + e.phase)) * (1 - gris);
      cc.beginPath(); cc.arc(e.fx * W - regard * 0.03, e.y, e.r, 0, TOUR); cc.fill();
    }
    cc.globalAlpha = 1;
    for (const f of filantes) {
      const k = 1 - f.age / f.vie;
      const trait = cc.createLinearGradient(f.x, f.y, f.x - f.vx * 0.18, f.y - f.vy * 0.18);
      trait.addColorStop(0, `rgba(255,255,255,${k})`);
      trait.addColorStop(1, 'rgba(255,255,255,0)');
      cc.strokeStyle = trait; cc.lineWidth = 1.6;
      cc.beginPath(); cc.moveTo(f.x, f.y); cc.lineTo(f.x - f.vx * 0.18, f.y - f.vy * 0.18); cc.stroke();
    }

    const { soleil, lune } = astres(ambiance);
    if (soleil && !pluie) {
      const halo = cc.createRadialGradient(soleil.x, soleil.y, 4, soleil.x, soleil.y, 90);
      halo.addColorStop(0, 'rgba(255,244,190,0.95)');
      halo.addColorStop(0.16, 'rgba(255,226,130,0.55)');
      halo.addColorStop(1, 'rgba(255,200,110,0)');
      cc.fillStyle = halo; cc.fillRect(soleil.x - 90, soleil.y - 90, 180, 180);
      cc.fillStyle = '#FFF6CF';
      cc.beginPath(); cc.arc(soleil.x, soleil.y, 15, 0, TOUR); cc.fill();
    }
    if (lune) {
      const halo = cc.createRadialGradient(lune.x, lune.y, 4, lune.x, lune.y, 60);
      halo.addColorStop(0, 'rgba(220,230,255,0.5)');
      halo.addColorStop(1, 'rgba(220,230,255,0)');
      cc.fillStyle = halo; cc.fillRect(lune.x - 60, lune.y - 60, 120, 120);
      cc.fillStyle = '#F2F4FF';
      cc.beginPath(); cc.arc(lune.x, lune.y, 13, 0, TOUR); cc.fill();
      cc.fillStyle = 'rgba(170,180,214,0.6)';
      for (const [dx, dy, r] of [[-4, -3, 3], [4, 4, 2.2], [3, -5, 1.6]]) { cc.beginPath(); cc.arc(lune.x + dx, lune.y + dy, r, 0, TOUR); cc.fill(); }
    }

    const blanc = melange(eclaire(pluie ? [150, 156, 170] : [255, 255, 255], ambiance.lumiere), bas, 0.3);
    for (const n of nuages) {
      n.x += n.vitesse * dt * (pluie ? 2 : 1);
      if (n.x > W + 120) n.x = -120;
      cc.fillStyle = rgb(blanc, pluie ? 0.92 : 0.84);
      cc.beginPath();
      for (const [dx, dy, r] of n.bosses) { cc.moveTo(n.x - regard * 0.08 + dx * n.taille + r * n.taille, n.y + dy * n.taille); cc.arc(n.x - regard * 0.08 + dx * n.taille, n.y + dy * n.taille, r * n.taille, 0, TOUR); }
      cc.fill();
    }

    relief(montagne, rgb(melange(eclaire(saison.mont, ambiance.lumiere), bas, 0.4)), regard * 0.12);
    relief(collineLoin, rgb(melange(eclaire(saison.loin, ambiance.lumiere), bas, 0.2)), regard * 0.3);
    peindreLeMoulin(ambiance, dt);
    relief(collinePres, rgb(eclaire(saison.colline, ambiance.lumiere)), regard * 0.6);

    const pre = cc.createLinearGradient(0, HORIZON + 8, 0, H);
    pre.addColorStop(0, rgb(eclaire(saison.pre, ambiance.lumiere)));
    pre.addColorStop(1, rgb(eclaire(saison.pre2, ambiance.lumiere)));
    cc.fillStyle = pre;
    cc.beginPath();
    cc.moveTo(0, H);
    for (let x = 0; x <= W + 10; x += 10) cc.lineTo(x, HORIZON + 10 + 3 * Math.sin((x + regard) * 0.02 + phases[6]));
    cc.lineTo(W, H);
    cc.fill();

    // Le chemin : une route qui traverse, et l'allée qui monte au perron du manoir.
    const terre = eclaire(saison.chemin, ambiance.lumiere);
    cc.strokeStyle = rgb(terre); cc.lineWidth = 15; cc.lineCap = 'round'; cc.lineJoin = 'round';
    cc.beginPath();
    for (let x = -20; x <= W + 20; x += 20) cc.lineTo(x, route(x + regard) + 3);
    cc.stroke();
    const perron = W - 150 - regard;
    cc.lineWidth = 11;
    cc.beginPath(); cc.moveTo(perron + 8, route(perron + 8 + regard)); cc.quadraticCurveTo(perron - 4, 350, perron, 326); cc.stroke();
    cc.strokeStyle = rgb(melange(terre, [255, 255, 255], 0.16)); cc.lineWidth = 5;
    cc.beginPath();
    for (let x = -20; x <= W + 20; x += 20) cc.lineTo(x, route(x + regard) + 1);
    cc.stroke();

    for (const h of herbes) {
      const x = ((h.fx * (W + 80) - regard) % (W + 80) + W + 80) % (W + 80) - 40;
      const k = (h.y - 200) / 190;
      if (Math.abs(h.y - route(x + regard) - 3) < 11) continue;
      if (h.fleur && saison.fleurs) {
        cc.fillStyle = rgb(eclaire(h.couleur, ambiance.lumiere));
        cc.beginPath(); cc.arc(x, h.y, 0.8 + k * 1.3, 0, TOUR); cc.fill();
      } else {
        cc.strokeStyle = rgb(eclaire(melange(saison.pre2, [20, 40, 10], 0.25), ambiance.lumiere), 0.7); cc.lineWidth = 0.8 + k * 0.5;
        cc.beginPath(); cc.moveTo(x - 2 - k * 2, h.y); cc.lineTo(x, h.y - 2 - k * 3); cc.lineTo(x + 2 + k * 2, h.y); cc.stroke();
      }
    }
  }

  // Le moulin sur la colline du fond : ses ailes tournent (plus vite sous la pluie, ou quand on le touche).
  const moulinX = () => W - 590 - regard * 0.3;
  function peindreLeMoulin(ambiance, dt) {
    const x = moulinX();
    const y = collineLoin(x + regard * 0.3) + 2;
    moulinElan *= 1 - Math.min(1, dt * 0.6);
    moulinAngle += dt * ((pluie ? 1.3 : 0.55) + moulinElan);
    cc.fillStyle = rgb(eclaire([236, 222, 196], ambiance.lumiere));
    cc.beginPath(); cc.moveTo(x - 8, y); cc.lineTo(x - 5.5, y - 28); cc.lineTo(x + 5.5, y - 28); cc.lineTo(x + 8, y); cc.fill();
    cc.fillStyle = rgb(eclaire([150, 70, 50], ambiance.lumiere));
    cc.beginPath(); cc.moveTo(x - 7.5, y - 27); cc.lineTo(x, y - 39); cc.lineTo(x + 7.5, y - 27); cc.fill();
    if (ambiance.nuit > 0.5) { cc.fillStyle = `rgba(255,206,110,${ambiance.nuit})`; cc.fillRect(x - 1.5, y - 17, 3, 4.5); }
    cc.save();
    cc.translate(x, y - 27);
    cc.rotate(moulinAngle);
    for (let i = 0; i < 4; i += 1) {
      cc.rotate(TOUR / 4);
      cc.fillStyle = rgb(eclaire([118, 84, 56], ambiance.lumiere)); cc.fillRect(-0.7, 0, 1.4, 25);
      cc.fillStyle = rgb(eclaire([246, 238, 220], ambiance.lumiere), 0.94); cc.fillRect(0.7, 6, 5.5, 18);
    }
    cc.restore();
  }

  // ----- Le monde : images, voile de l'heure, puis lumières et ce qui vole -----
  function peindreLeMonde(ambiance, dt) {
    cm.clearRect(0, 0, W, H);
    for (const f of fleurs) {
      const k = Math.min(1, (maintenant - f.nee) / 0.4);
      const x = f.x - regard;
      cm.strokeStyle = '#3F7A2E'; cm.lineWidth = 1.2;
      cm.beginPath(); cm.moveTo(x, f.y); cm.lineTo(x + Math.sin(maintenant * 1.4 + f.x) * 0.8, f.y - 7 * k * f.taille); cm.stroke();
      cm.fillStyle = rgb(f.couleur);
      for (let i = 0; i < 5; i += 1) { cm.beginPath(); cm.arc(x + Math.cos((i * TOUR) / 5) * 2.4 * k * f.taille, f.y - 7 * k * f.taille + Math.sin((i * TOUR) / 5) * 2.4 * k * f.taille, 1.9 * k * f.taille, 0, TOUR); cm.fill(); }
      cm.fillStyle = '#FFE27A';
      cm.beginPath(); cm.arc(x, f.y - 7 * k * f.taille, 1.4 * k * f.taille, 0, TOUR); cm.fill();
    }

    for (const chose of choses) {
      if (chose.genre !== 'marcheur') continue;
      chose.x += chose.sens * chose.vitesse * dt * (calme ? 0.5 : 1);
      if (chose.x < -60 || chose.x > W + 60 + Math.abs(regard)) relancer(chose, true);
      chose.y = route(chose.x) + chose.ecart;
    }
    choses.sort((a, b) => a.y - b.y);
    for (const chose of choses) {
      const x = xDe(chose);
      const depuis = maintenant - chose.touche;
      if (chose.genre === 'batiment') {
        poser(cm, chose.image.source, x, chose.y, chose.h, { ecrase: rebond(depuis) });
      } else if (chose.genre === 'arbre') {
        const secousse = depuis < 1 ? Math.sin(depuis * 22) * 0.07 * (1 - depuis) : 0;
        poser(cm, chose.image.source, x, chose.y, chose.h, { penche: Math.sin(maintenant * (pluie ? 1.6 : 0.8) + chose.phase) * (pluie ? 0.03 : 0.014) + secousse });
      } else {
        const saut = depuis < 0.5 ? Math.sin((depuis / 0.5) * Math.PI) * chose.h * 0.3 : 0;
        const marche = chose.genre === 'marcheur';
        const temps = maintenant * 3.4 + chose.phase;
        const source = marche ? chose.pas[Math.floor(temps) % chose.pas.length].source ?? chose.pas[0].source : chose.image.source;
        cm.fillStyle = 'rgba(20,14,6,0.26)';
        cm.beginPath(); cm.ellipse(x, chose.y - 1, chose.h * 0.2, chose.h * 0.05, 0, 0, TOUR); cm.fill();
        const souffle = marche ? Math.abs(Math.sin(temps * Math.PI)) * 1.4 : 0;
        poser(cm, source, x, chose.y - saut - souffle, chose.h, { retourne: marche ? chose.sens < 0 : chose.retourne, ecrase: marche ? 1 : 1 + Math.sin(maintenant * 1.8 + chose.phase) * 0.012 });
      }
    }

    // Le voile de l'heure ne touche que ce qui est peint (les images) : orangé à l'aube et au soir, bleu la nuit.
    cm.globalCompositeOperation = 'source-atop';
    cm.fillStyle = rgb(ambiance.voile, ambiance.voile[3] + (pluie ? 0.08 : 0));
    cm.fillRect(0, 0, W, H);

    cm.globalCompositeOperation = 'lighter';
    for (const chose of choses) {
      if (chose.genre !== 'batiment' || ambiance.nuit < 0.2 || !chose.fumee) continue;
      const x = xDe(chose);
      const y = chose.y - chose.h * 0.36;
      const force = (ambiance.nuit - 0.2) * (0.34 + 0.04 * Math.sin(maintenant * 7 + chose.dx));
      const lueur = cm.createRadialGradient(x, y, 2, x, y, chose.h * 0.5);
      lueur.addColorStop(0, `rgba(255,186,90,${force})`);
      lueur.addColorStop(1, 'rgba(255,150,50,0)');
      cm.fillStyle = lueur; cm.fillRect(x - chose.h * 0.5, y - chose.h * 0.5, chose.h, chose.h);
    }
    for (const l of lucioles) {
      const eclat = ambiance.nuit * Math.max(0, Math.sin(maintenant * l.rythme * 3 + l.phase));
      if (eclat < 0.05) continue;
      const x = l.fx * W - regard + Math.sin(maintenant * l.rythme + l.phase) * 16;
      const y = l.y + Math.cos(maintenant * l.rythme * 0.8 + l.phase) * 9;
      const point = cm.createRadialGradient(x, y, 0, x, y, 5);
      point.addColorStop(0, `rgba(220,255,130,${eclat})`);
      point.addColorStop(1, 'rgba(180,255,90,0)');
      cm.fillStyle = point; cm.fillRect(x - 5, y - 5, 10, 10);
    }
    for (const e of etincelles) {
      cm.fillStyle = rgb(e.couleur, 1 - e.age / e.vie);
      etoile(cm, e.x, e.y, e.r * (1 - (e.age / e.vie) * 0.5));
    }
    cm.globalCompositeOperation = 'source-over';

    for (const chose of choses) {
      if (chose.genre !== 'batiment' || !chose.fumee || maintenant < chose.prochaineFumee) continue;
      chose.prochaineFumee = maintenant + alea(0.35, 0.7) / part;
      const l = chose.h * ((chose.image.source?.width ?? 1) / (chose.image.source?.height ?? 1));
      bouffee(W - chose.dx + (chose.fumee[0] - 0.5) * l, chose.y - chose.h * (ANCRE - chose.fumee[1]));
    }
    const clarte = melange([236, 236, 240], [120, 130, 170], ambiance.nuit);
    for (const f of fumees) {
      const k = f.age / f.vie;
      cm.fillStyle = rgb(clarte, 0.4 * (1 - k) * Math.min(1, k * 8));
      cm.beginPath(); cm.arc(f.x - regard + Math.sin(f.age * 1.3 + f.r) * 2, f.y, f.r + k * 6, 0, TOUR); cm.fill();
    }

    cm.strokeStyle = rgb(melange([40, 40, 54], [10, 12, 30], ambiance.nuit), 0.85); cm.lineWidth = 1.2; cm.lineCap = 'round';
    for (const o of oiseaux) {
      const aile = Math.sin(maintenant * 9 + o.phase) * o.taille * 0.7;
      cm.beginPath(); cm.moveTo(o.x - o.taille, o.y - aile); cm.quadraticCurveTo(o.x - o.taille * 0.4, o.y - aile * 0.3 - 1, o.x, o.y); cm.quadraticCurveTo(o.x + o.taille * 0.4, o.y - aile * 0.3 - 1, o.x + o.taille, o.y - aile); cm.stroke();
    }

    for (const v of volants) {
      if (v.genre === 'papillon') {
        const x = v.cx * W - regard + Math.sin(maintenant * 0.5 + v.phase) * 60 + Math.sin(maintenant * 1.7 + v.phase) * 12;
        const y = v.cy + Math.cos(maintenant * 0.7 + v.phase) * 22;
        const aile = Math.abs(Math.sin(maintenant * 11 + v.phase));
        cm.fillStyle = rgb(v.couleur, 0.95 * (1 - ambiance.nuit));
        cm.beginPath(); cm.ellipse(x - v.taille * 0.5 * aile, y, v.taille * 0.6 * aile + 0.3, v.taille, -0.3, 0, TOUR); cm.ellipse(x + v.taille * 0.5 * aile, y, v.taille * 0.6 * aile + 0.3, v.taille, 0.3, 0, TOUR); cm.fill();
        continue;
      }
      v.x += (v.vx + (v.genre === 'goutte' ? 0 : Math.sin(maintenant * 1.2 + v.phase) * 9)) * dt;
      v.y += v.vy * dt;
      if (v.y > H + 8) { v.y = -8; v.x = alea(0, W + 80); }
      if (v.y < -10) v.y = H;
      if (v.x > W + 20) v.x = -10;
      if (v.x < -20) v.x = W + 10;
      if (v.genre === 'goutte') {
        cm.strokeStyle = rgb(v.couleur, 0.42); cm.lineWidth = 0.9;
        cm.beginPath(); cm.moveTo(v.x, v.y); cm.lineTo(v.x - v.taille * 0.16, v.y + v.taille); cm.stroke();
      } else if (v.genre === 'flocon' || v.genre === 'pollen') {
        cm.fillStyle = rgb(v.couleur, v.genre === 'pollen' ? 0.6 * (1 - ambiance.nuit * 0.7) : 0.9);
        cm.beginPath(); cm.arc(v.x, v.y, v.taille, 0, TOUR); cm.fill();
      } else {
        cm.fillStyle = rgb(eclaire(v.couleur, ambiance.lumiere), 0.92);
        cm.beginPath(); cm.ellipse(v.x, v.y, v.taille, v.taille * 0.5, maintenant * 2.2 + v.phase, 0, TOUR); cm.fill();
      }
    }

    for (const c of coeurs) {
      const k = c.age / 1.2;
      const t = 5 * (0.6 + Math.min(1, k * 5) * 0.4);
      cm.fillStyle = `rgba(240,70,100,${1 - k})`;
      cm.beginPath();
      cm.moveTo(c.x, c.y + t * 0.9);
      cm.bezierCurveTo(c.x - t * 1.6, c.y - t * 0.3, c.x - t * 0.7, c.y - t * 1.3, c.x, c.y - t * 0.4);
      cm.bezierCurveTo(c.x + t * 0.7, c.y - t * 1.3, c.x + t * 1.6, c.y - t * 0.3, c.x, c.y + t * 0.9);
      cm.fill();
    }
  }

  function vieillir(liste, dt, avance) {
    for (let i = liste.length - 1; i >= 0; i -= 1) {
      const p = liste[i];
      p.age += dt;
      avance(p);
      if (p.age >= (p.vie ?? 1.2)) liste.splice(i, 1);
    }
  }

  // ----- La boucle -----
  let dernier = 0;
  let vue = false;
  function image(instant) {
    if (!element.isConnected) { if (vue) return; } else vue = true;
    requestAnimationFrame(image);
    const dt = Math.min(0.05, (instant - dernier) / 1000 || 0);
    dernier = instant;
    if (!vue || !element.clientHeight) return;
    const pixels = Math.min(window.devicePixelRatio || 1, 2);
    const largeur = Math.round(element.clientWidth * pixels);
    const hauteur = Math.round(element.clientHeight * pixels);
    if (ciel.width !== largeur || ciel.height !== hauteur) { for (const toile of [ciel, monde]) { toile.width = largeur; toile.height = hauteur; } }
    const echelle = hauteur / H;
    W = largeur / echelle;
    cc.setTransform(echelle, 0, 0, echelle, 0, 0);
    cm.setTransform(echelle, 0, 0, echelle, 0, 0);

    maintenant += dt;
    if (!calme) heure += dt / reglages.dureeDuJourS;
    heureVue += (heure - heureVue) * Math.min(1, dt * 2.2);
    const ambiance = ambianceA(heureVue);

    vieillir(fumees, dt, (f) => { f.x += f.vx * dt; f.y += f.vy * dt; });
    vieillir(etincelles, dt, (e) => { e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 90 * dt; });
    vieillir(coeurs, dt, (c) => { c.y -= 22 * dt; });
    vieillir(filantes, dt, (f) => { f.x += f.vx * dt; f.y += f.vy * dt; });
    for (let i = oiseaux.length - 1; i >= 0; i -= 1) {
      const o = oiseaux[i];
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.x < -80 || o.x > W + 80 || o.y < -30) oiseaux.splice(i, 1);
    }
    prochainsOiseaux -= dt;
    if (prochainsOiseaux < 0 && !calme) { prochainsOiseaux = alea(9, 18); if (ambiance.nuit < 0.5 && !pluie) envol(Math.random() < 0.5 ? -20 : W + 20, alea(40, 150), reglages.nombres.oiseaux); }
    prochaineFilante -= dt;
    if (prochaineFilante < 0 && !calme) { prochaineFilante = alea(5, 12); if (ambiance.nuit > 0.9 && !pluie) filante(alea(W * 0.5, W), alea(10, 70)); }

    peindreLeCiel(ambiance, dt);
    peindreLeMonde(ambiance, dt);
  }
  requestAnimationFrame(image);

  // ----- Le doigt -----
  function toucher(x, y) {
    const ambiance = ambianceA(heureVue);
    for (const chose of [...choses].sort((a, b) => b.y - a.y)) {
      const cx = xDe(chose);
      const demi = chose.h * (chose.genre === 'batiment' ? 0.4 : chose.genre === 'arbre' ? 0.34 : 0.26);
      if (Math.abs(x - cx) > demi || y > chose.y + 4 || y < chose.y - chose.h * 0.9) continue;
      chose.touche = maintenant;
      if (chose.genre === 'batiment') {
        gerbe(cx, chose.y - chose.h * 0.5, 14);
        if (chose.fumee) for (let i = 0; i < 5; i += 1) bouffee(cx + regard + alea(-8, 8), chose.y - chose.h * 0.7);
      } else if (chose.genre === 'arbre') {
        const couleur = nomDeSaison === 'hiver' ? [255, 255, 255] : nomDeSaison === 'automne' ? [226, 120, 30] : [120, 190, 70];
        for (let i = 0; i < 9; i += 1) volants.push({ genre: 'feuille', x: cx + alea(-demi, demi), y: chose.y - chose.h * alea(0.4, 0.85), phase: alea(0, TOUR), vx: alea(-6, 10), vy: alea(20, 34), taille: alea(1.8, 3), couleur });
        if (volants.length > 260) volants.splice(0, volants.length - 260);
      } else {
        coeurs.push({ x: cx, y: chose.y - chose.h * 1.02, age: 0 });
      }
      return;
    }
    const { soleil, lune } = astres(ambiance);
    for (const astre of [soleil, lune]) {
      if (astre && Math.hypot(x - astre.x, y - astre.y) < 30) { heure += 0.25; gerbe(astre.x, astre.y, 10, [255, 240, 200]); return; }
    }
    if (Math.abs(x - moulinX()) < 26 && y > 120 && y < 190) { moulinElan = 7; return; }
    if (y < HORIZON) {
      if (ambiance.nuit > 0.6) filante(x + 30, y - 12);
      else envol(x, y, 5);
      return;
    }
    const couleur = nomDeSaison === 'hiver' ? [235, 245, 255] : choisir(COULEURS_DES_FLEURS);
    for (let i = 0; i < 5; i += 1) fleurs.push({ x: x + regard + alea(-16, 16), y: y + alea(-7, 7), couleur: Math.random() < 0.6 ? couleur : choisir(COULEURS_DES_FLEURS), taille: alea(0.7, 1.2) * (0.5 + ((y - 200) / 190) * 0.8), nee: maintenant + i * 0.06 });
    if (fleurs.length > 90) fleurs.splice(0, fleurs.length - 90);
    gerbe(x, y, 5, [255, 250, 200]);
  }

  let doigt = null;
  const unites = (evenement) => {
    const cadre = element.getBoundingClientRect();
    return { x: ((evenement.clientX - cadre.left) / cadre.height) * H, y: ((evenement.clientY - cadre.top) / cadre.height) * H };
  };
  element.addEventListener('pointerdown', (evenement) => {
    doigt = { id: evenement.pointerId, depart: unites(evenement), regard, glisse: false };
    element.setPointerCapture?.(evenement.pointerId);
  });
  element.addEventListener('pointermove', (evenement) => {
    if (!doigt || doigt.id !== evenement.pointerId) return;
    const ici = unites(evenement);
    if (Math.hypot(ici.x - doigt.depart.x, ici.y - doigt.depart.y) > 8) doigt.glisse = true;
    if (doigt.glisse) regard = borne(doigt.regard - (ici.x - doigt.depart.x), -reglages.regardMax, reglages.regardMax);
  });
  element.addEventListener('pointerup', (evenement) => {
    if (!doigt || doigt.id !== evenement.pointerId) return;
    if (!doigt.glisse) toucher(doigt.depart.x, doigt.depart.y);
    doigt = null;
  });
  element.addEventListener('pointercancel', () => { doigt = null; });

  return element;
}
