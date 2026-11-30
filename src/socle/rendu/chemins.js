// Les chemins de terre de la vue ville (phase 7, mission Romain 2) : ils relient chaque emplacement révélé au manoir,
// pour que la ville ait l'air habitée et pas posée sur une grille. Dessinés en code (aucune image), sous les bâtiments.
// Un chemin va du pied d'un emplacement (juste sous le bas de son image) au pied de l'emplacement le plus proche qui
// est déjà relié au manoir, en courbe douce : il quitte le premier plutôt à la verticale et entre dans le second plutôt
// à l'horizontale (courbure : 0 au coude, 0.5 tout droit).
// Peints (phase 8, chantier « ville plus belle ») : des couches opaques (couches), de la plus large à la plus étroite,
// chacune sur tous les chemins à la fois (herbe foulée, bord, terre, milieu plus clair), dont les bords ondulent ; les
// croisements et les jointures n'ont donc ni bord ni couture. À un noeud, les chemins se rejoignent en coudes adoucis
// qui passent par le pied du bâtiment ; un bout libre s'enfonce sous son bâtiment et s'effile. Par-dessus, des
// cailloux sur la terre et des touffes d'herbe sur les bords, toujours les mêmes pour un même chemin (hasard fixé par
// l'arête). Sans la clé couches, l'ancien rendu revient.
// Le brouillard s'écarte aussi le long des chemins (brouillard.js) : les clairières se rejoignent.
// Au-delà des remparts (phase 7, mission Romain 3 : dehors.js), une route entre deux lieux porte son propre point de
// contrôle (controle) : sa courbe s'écarte de la ville au lieu de partir à la verticale.
// Réglages : data/socle/rendu/equilibrage.json, clé ville.chemins (et ville.dehors.chemins pour les routes du dehors).

import { reglagesDeLaVille } from './format.js';
import { hasardFixe } from './biomes.js';

// Les chemins qui relient des pieds d'emplacements : noeuds = [{ id, x, y }], le manoir en premier. On relie pas à pas
// l'emplacement le plus proche de ceux déjà reliés. Renvoie les arêtes [{ cle, de, a }].
export function arbreDesChemins(noeuds) {
  if (!noeuds.length) return [];
  const relies = [noeuds[0]];
  const reste = noeuds.slice(1);
  const aretes = [];
  while (reste.length) {
    let meilleur = null;
    for (const noeud of reste) {
      for (const relie of relies) {
        const distance = Math.hypot(noeud.x - relie.x, noeud.y - relie.y);
        if (!meilleur || distance < meilleur.distance) meilleur = { noeud, relie, distance };
      }
    }
    reste.splice(reste.indexOf(meilleur.noeud), 1);
    relies.push(meilleur.noeud);
    aretes.push({ cle: `${meilleur.relie.id}>${meilleur.noeud.id}`, de: meilleur.relie, a: meilleur.noeud });
  }
  return ouvrirLesFourches(aretes);
}

// Le point de contrôle d'une arête : le sien s'il en a un, sinon entre le coude (à la verticale du départ et à
// l'horizontale de l'arrivée) et le milieu de l'arête, selon courbure (ville.chemins).
function controleDe({ de, a, controle }) {
  if (controle) return controle;
  const courbure = reglagesDeLaVille().chemins.courbure ?? 0;
  return { x: de.x + (a.x - de.x) * courbure, y: a.y + (de.y - a.y) * courbure };
}

// ----- Les fourches -----

// La direction (angle) où part une arête depuis l'un de ses bouts : vers son point de contrôle (vers l'autre bout si
// le contrôle est sur le noeud).
function departDepuis(arete, noeud) {
  const controle = controleDe(arete);
  const vers = controle.x === noeud.x && controle.y === noeud.y ? (noeud === arete.de ? arete.a : arete.de) : controle;
  return Math.atan2(vers.y - noeud.y, vers.x - noeud.x);
}

function ecartDesAngles(u, v) {
  const ecart = Math.abs(u - v) % (2 * Math.PI);
  return Math.min(ecart, 2 * Math.PI - ecart);
}

// Les arêtes qui partent d'un noeud presque dans la même direction qu'une autre (moins de angleDeFourcheDeg) :
// [{ arete, angle }], par noeud.
function jumellesParNoeud(aretes, fourche) {
  const parNoeud = new Map();
  for (const arete of aretes) {
    for (const noeud of [arete.de, arete.a]) {
      if (!parNoeud.has(noeud)) parNoeud.set(noeud, []);
      parNoeud.get(noeud).push({ arete, angle: departDepuis(arete, noeud) });
    }
  }
  for (const [noeud, departs] of parNoeud) {
    parNoeud.set(noeud, departs.filter((d) => departs.some((autre) => autre !== d && ecartDesAngles(autre.angle, d.angle) < fourche)));
  }
  return parNoeud;
}

// Deux chemins qui partent d'un même noeud presque dans la même direction font une fourche : ils partent ensemble,
// dans la direction du milieu, sur un tronc commun d'environ troncCommunPx (leur point de contrôle est sur cette
// direction), puis se séparent en douceur. Sans angleDeFourcheDeg ni troncCommunPx, les arêtes restent telles quelles.
function ouvrirLesFourches(aretes) {
  const { angleDeFourcheDeg, troncCommunPx } = reglagesDeLaVille().chemins;
  if (!angleDeFourcheDeg || !troncCommunPx) return aretes;
  const controles = new Map();
  for (const [noeud, jumelles] of jumellesParNoeud(aretes, (angleDeFourcheDeg * Math.PI) / 180)) {
    if (!jumelles.length) continue;
    const x = jumelles.reduce((somme, { angle }) => somme + Math.cos(angle), 0);
    const y = jumelles.reduce((somme, { angle }) => somme + Math.sin(angle), 0);
    const longueur = Math.hypot(x, y) || 1;
    const controle = { x: noeud.x + (2 * troncCommunPx * x) / longueur, y: noeud.y + (2 * troncCommunPx * y) / longueur };
    for (const { arete } of jumelles) if (!controles.has(arete)) controles.set(arete, controle);
  }
  return aretes.map((arete) => (controles.has(arete) ? { ...arete, controle: controles.get(arete) } : arete));
}

// Un point de la courbe d'un chemin (part de 0 à 1) : une courbe de Bézier autour du point de contrôle.
function pointDeLaCourbe({ de, a }, controle, part) {
  const u = 1 - part;
  return { x: u * u * de.x + 2 * u * part * controle.x + part * part * a.x, y: u * u * de.y + 2 * u * part * controle.y + part * part * a.y };
}

// Des points du chemin, espacés d'environ pasPx.
export function pointsDuChemin(arete, pasPx) {
  const controle = controleDe(arete);
  const longueur = Math.abs(arete.a.x - arete.de.x) + Math.abs(arete.a.y - arete.de.y);
  const nombre = Math.max(2, Math.ceil(longueur / pasPx));
  return Array.from({ length: nombre + 1 }, (_, i) => pointDeLaCourbe(arete, controle, i / nombre));
}

function couleur(texte) {
  return Phaser.Display.Color.HexStringToColor(texte).color;
}

function entre([min, max], hasard) {
  return min + (max - min) * hasard();
}

function auHasard(liste, hasard) {
  return liste[Math.floor(hasard() * liste.length)];
}

// ----- La forme des chemins peints -----

// Des points avec leur distance au premier (s), le long de la ligne qu'ils forment.
function avecDistances(points) {
  let s = 0;
  return points.map((point, rang) => {
    if (rang) s += Math.hypot(point.x - points[rang - 1].x, point.y - points[rang - 1].y);
    return { x: point.x, y: point.y, s };
  });
}

// Le parcours d'une arête : ses points tous les pasPx environ, avec leur distance au départ.
function parcoursDe(arete, pasPx) {
  return avecDistances(pointsDuChemin(arete, pasPx));
}

function inverse(parcours) {
  return avecDistances([...parcours].reverse());
}

function longueurDu(parcours) {
  return parcours[parcours.length - 1].s;
}

// Le point du parcours à la distance s du départ, et la direction du chemin à cet endroit (dx, dy).
function pointA(parcours, s) {
  let rang = 1;
  while (rang < parcours.length - 1 && parcours[rang].s < s) rang++;
  const p = parcours[rang - 1];
  const q = parcours[rang];
  const longueur = q.s - p.s || 1;
  const part = Math.min(1, Math.max(0, (s - p.s) / longueur));
  return { x: p.x + (q.x - p.x) * part, y: p.y + (q.y - p.y) * part, dx: (q.x - p.x) / longueur, dy: (q.y - p.y) / longueur };
}

// Vrai si une arête est toute droite (son contrôle sur la droite de ses deux bouts).
function estDroite(arete) {
  const { de, a } = arete;
  const controle = controleDe(arete);
  return (controle.x - de.x) * (a.y - de.y) === (controle.y - de.y) * (a.x - de.x);
}

function cleDu(point) {
  return `${point.x}|${point.y}`;
}

// Les noeuds de toutes les arêtes, par place : { x, y, bouts }, chaque bout étant une arête qui en part (sa cle et son
// parcours orienté depuis le noeud).
function noeudsDe(parcoursParCle) {
  const noeuds = new Map();
  const ajouter = (point, bout) => {
    if (!noeuds.has(cleDu(point))) noeuds.set(cleDu(point), { x: point.x, y: point.y, bouts: [] });
    noeuds.get(cleDu(point)).bouts.push(bout);
  };
  for (const [cle, parcours] of parcoursParCle) {
    ajouter(parcours[0], { cle, depuis: parcours });
    ajouter(parcours[parcours.length - 1], { cle, depuis: inverse(parcours) });
  }
  return noeuds;
}

// L'angle du premier pas d'un bout (une arête qui part du noeud), et l'écart entre deux bouts (de 0 à un demi-tour).
function angleDu({ depuis: [p, q] }) {
  return Math.atan2(q.y - p.y, q.x - p.x);
}

function ecartEntre(u, v) {
  const ecart = Math.abs(angleDu(u) - angleDu(v)) % (2 * Math.PI);
  return Math.min(ecart, 2 * Math.PI - ecart);
}

// Vrai si des traits coupés droit qui partent d'un noeud laissent un creux autour de lui : plus d'un demi-tour entre
// deux directions voisines.
function laisseUnCreux(bouts) {
  const angles = bouts.map(angleDu).sort((u, v) => u - v);
  const ecarts = angles.map((angle, rang) => (rang ? angle - angles[rang - 1] : angle + 2 * Math.PI - angles[angles.length - 1]));
  return Math.max(...ecarts) > Math.PI;
}

// Le bout qui fait le coude avec un autre à un noeud : les deux chemins les plus opposés passent l'un dans l'autre ;
// un autre chemin rejoint celui des deux qui est le plus proche de lui. Les jumelles d'une fourche (moins de fourche
// radians entre elles) ne font pas de coude ensemble : null si le bout n'a pas d'autre partenaire.
function partenaire(noeud, mien, fourche) {
  const bouts = noeud.bouts.filter((bout) => bout === mien || ecartEntre(bout, mien) >= fourche);
  if (bouts.length < 2) return null;
  const paires = bouts.flatMap((u, rang) => bouts.slice(rang + 1).map((v) => [u, v]));
  const passage = paires.reduce((meilleure, paire) => (ecartEntre(...paire) > ecartEntre(...meilleure) ? paire : meilleure));
  if (passage.includes(mien)) return passage.find((bout) => bout !== mien);
  return passage.reduce((proche, bout) => (ecartEntre(bout, mien) < ecartEntre(proche, mien) ? bout : proche));
}

// Le bout d'une arête à un noeud : libre s'il est seul (il s'enfonce sous son bâtiment et s'effile), ou s'il n'a
// pour voisines que ses jumelles d'une fourche (elles s'enfoncent ensemble), sinon un coude adouci sur rayon px avec
// son partenaire ; sans rayonDesCoudesPx, une jointure (un rond s'il reste un creux).
function boutDe(noeud, cle, r) {
  if (noeud.bouts.length === 1) return { genre: 'libre', noeud };
  if (!r.rayonDesCoudesPx) return { genre: 'jointure', noeud, creux: laisseUnCreux(noeud.bouts) };
  const mien = noeud.bouts.find((bout) => bout.cle === cle);
  const autre = partenaire(noeud, mien, ((r.angleDeFourcheDeg || 0) * Math.PI) / 180);
  if (!autre) return { genre: 'libre', noeud };
  const rayon = Math.min(r.rayonDesCoudesPx, longueurDu(mien.depuis) / 2, longueurDu(autre.depuis) / 2);
  return { genre: 'coude', noeud, autre: autre.depuis, rayon };
}

// La moitié d'un coude adouci : une courbe de Bézier de depart (sur ce chemin) vers arrivee (sur l'autre) qui passe
// par le noeud en son milieu (le chemin touche toujours le pied du bâtiment), tracée jusqu'au noeud. L'autre chemin
// trace l'autre moitié : ils s'y rejoignent dans la même direction.
function demiCoude(depart, noeud, arrivee, pasPx) {
  const controle = { x: 2 * noeud.x - (depart.x + arrivee.x) / 2, y: 2 * noeud.y - (depart.y + arrivee.y) / 2 };
  const nombre = Math.max(2, Math.ceil(Math.hypot(arrivee.x - depart.x, arrivee.y - depart.y) / 2 / pasPx));
  return Array.from({ length: nombre }, (_, rang) => pointDeLaCourbe({ de: depart, a: arrivee }, controle, (rang + 1) / nombre / 2));
}

// Un bout libre qui s'enfonce sous son bâtiment (au-dessus de son noeud) : une courbe qui part dans la direction
// d'arrivée et remonte de enfoncementPx au-dessus du noeud ; un chemin qui arrive par le haut est déjà passé sous le
// bâtiment : il s'arrête enfoncementPx avant le noeud (au plus à mi-chemin).
function enfoncer(parcours, noeud, r) {
  const [longueur, profondeur] = [longueurDu(parcours), r.enfoncementPx || 0];
  const { dx, dy } = pointA(parcours, longueur);
  if (dy > Math.abs(dx)) {
    const retrait = Math.min(profondeur, longueur / 2);
    return { retrait, points: [pointA(parcours, longueur - retrait)] };
  }
  const controle = { x: noeud.x + (dx * profondeur) / 2, y: noeud.y + (dy * profondeur) / 2 };
  const nombre = profondeur ? Math.max(2, Math.ceil(profondeur / r.pasDuTracePx)) : 0;
  const fond = { x: noeud.x, y: noeud.y - profondeur };
  const crochet = Array.from({ length: nombre }, (_, rang) => pointDeLaCourbe({ de: noeud, a: fond }, controle, (rang + 1) / nombre));
  return { retrait: 0, points: [noeud, ...crochet] };
}

// La fin d'un parcours qui arrive à un bout : la longueur retirée avant le noeud, et les points qui la remplacent.
function finDuBout(parcours, bout, r) {
  if (bout.genre === 'libre') return enfoncer(parcours, bout.noeud, r);
  if (bout.genre === 'jointure') return { retrait: 0, points: [bout.noeud] };
  const depart = pointA(parcours, longueurDu(parcours) - bout.rayon);
  return { retrait: bout.rayon, points: [depart, ...demiCoude(depart, bout.noeud, pointA(bout.autre, bout.rayon), r.pasDuTracePx)] };
}

// Le parcours peint d'une arête, ses deux bouts finis : le départ, le corps (le parcours sans ses bouts ; ses seuls
// bouts s'il est droit) et l'arrivée.
function parcoursPeint(parcours, droite, debut, fin, r) {
  const tete = finDuBout(inverse(parcours), debut, r);
  const queue = finDuBout(parcours, fin, r);
  const depart = [...tete.points].reverse();
  const corps = parcours.filter(({ s }) => s > tete.retrait && s < longueurDu(parcours) - queue.retrait);
  const complet = avecDistances([...depart, ...corps, ...queue.points]);
  return { complet, simple: droite ? avecDistances([...depart, ...queue.points]) : complet };
}

// Les marches d'un bout effilé sur fin px, du plein vers la pointe : distance à la pointe et part de la largeur.
function marches(r, fin) {
  const parts = r.largeursEffilees;
  return [1, ...parts].map((part, rang) => ({ d: fin * (1 - rang / parts.length), part }));
}

// Les points tracés le long d'un parcours, avec leur part de la largeur : à chaque bout effilé, les marches de
// l'effilement ; entre les deux, un point tous les pasPx, ou ceux du parcours sans pas.
function pointsTraces(parcours, effile, r, pasPx = null) {
  const longueur = longueurDu(parcours);
  const effiles = Number(effile.debut) + Number(effile.fin);
  const fin = effiles ? Math.min(r.finEffileePx, longueur / effiles) : 0;
  const debut = effile.debut ? marches(r, fin).reverse().map(({ d, part }) => ({ s: d, part })) : [{ s: 0, part: 1 }];
  const bout = effile.fin ? marches(r, fin).map(({ d, part }) => ({ s: longueur - d, part })) : [{ s: longueur, part: 1 }];
  const [apres, avant] = [debut[debut.length - 1].s, bout[0].s];
  const nombre = pasPx ? Math.max(1, Math.ceil((avant - apres) / pasPx)) : 0;
  const reguliers = Array.from({ length: Math.max(0, nombre - 1) }, (_, rang) => apres + ((avant - apres) * (rang + 1)) / nombre);
  const milieu = (pasPx ? reguliers : parcours.map(({ s }) => s)).filter((s) => s > apres && s < avant).map((s) => ({ s, part: 1 }));
  const marques = [...debut, ...milieu, ...bout].filter((marque, rang, liste) => !rang || marque.s > liste[rang - 1].s);
  return marques.map(({ s, part }) => ({ ...pointA(parcours, s), s, part }));
}

// Ce qu'il faut pour peindre une arête : son parcours d'origine (les détails s'y posent) et son parcours peint, ses
// bouts, et ses points tracés : simples (les couches droites) ou tous les pasDuPeintPx (les couches qui ondulent).
// effilable : ses bouts libres s'effilent ; bordsLibres : les deux bords de ses couches ondulent chacun à sa façon.
function traceDe(arete, parcours, noeuds, r, { effilable, bordsLibres }) {
  const [debut, fin] = [parcours[0], parcours[parcours.length - 1]].map((point) => boutDe(noeuds.get(cleDu(point)), arete.cle, r));
  const effile = { debut: effilable && debut.genre === 'libre', fin: effilable && fin.genre === 'libre' };
  const peint = parcoursPeint(parcours, estDroite(arete), debut, fin, r);
  const ondule = r.couches.some((couche) => couche.ondulationPx);
  const simples = pointsTraces(peint.simple, effile, r);
  const reguliers = ondule ? pointsTraces(peint.complet, effile, r, r.pasDuPeintPx) : simples;
  const droits = { debut: longueurDroite(arete, debut, r), fin: longueurDroite(arete, fin, r) };
  return { arete, parcours, peint: peint.complet, bouts: [debut, fin], effile, simples, reguliers, bordsLibres, droits };
}

// Sur combien de px depuis un bout le trait n'ondule pas : le tronc commun d'une fourche (et le bout enfoncé sous le
// bâtiment), pour que les deux jumelles y aient le même trait (pas de couture) ; 0 ailleurs. Une jumelle de fourche a
// son propre point de contrôle et un bout libre au noeud qu'elle partage avec ses soeurs.
function longueurDroite(arete, bout, r) {
  const fourche = arete.controle && bout.genre === 'libre' && bout.noeud.bouts.length > 1;
  return fourche ? (r.troncCommunPx || 0) + (r.enfoncementPx || 0) : 0;
}

// Une ondulation douce le long d'un trait, en px de part et d'autre du milieu : des valeurs au hasard tous les ondePx,
// liées en cosinus, qui s'éteignent sur le premier et le dernier ondePx (les couches se rejoignent aux noeuds), après
// les droits.debut premiers px et avant les droits.fin derniers (où le trait reste droit).
function ondulation(graine, longueur, amplitude, ondePx, droits) {
  const hasard = hasardFixe(graine);
  const valeurs = Array.from({ length: Math.ceil(longueur / ondePx) + 2 }, () => (2 * hasard() - 1) * amplitude);
  return (s) => {
    const position = s / ondePx;
    const rang = Math.floor(position);
    const liaison = (1 - Math.cos((position - rang) * Math.PI)) / 2;
    const extinction = Math.max(0, Math.min(1, (s - droits.debut) / ondePx, (longueur - droits.fin - s) / ondePx));
    return (valeurs[rang] * (1 - liaison) + valeurs[rang + 1] * liaison) * extinction;
  };
}

// Les points d'une couche : les simples si elle est droite, sinon les réguliers, dont chaque bord s'écarte vers
// l'extérieur (ou rentre) d'au plus ondulationPx, chacun à sa façon : le milieu se décale de la moitié de la
// différence et la largeur (part) change de leur somme. Sans bords libres (en Canvas, un trait garde une seule
// largeur), le bord droit suit le gauche : la couche entière ondule.
function pointsDeLaCouche(trace, couche, rang, r) {
  if (!couche.ondulationPx) return trace.simples;
  const points = trace.reguliers;
  const longueur = points[points.length - 1].s;
  const gauche = ondulation(`couche${rang}-chemin-${trace.arete.cle}`, longueur, couche.ondulationPx, r.ondePx, trace.droits);
  const droite = trace.bordsLibres ? ondulation(`couche${rang}-droite-${trace.arete.cle}`, longueur, couche.ondulationPx, r.ondePx, trace.droits) : (s) => -gauche(s);
  const epaisseur = couche.largeur * r.largeurPx;
  return points.map((point) => {
    const [g, d] = [gauche(point.s), droite(point.s)];
    const decalage = (g - d) / 2;
    return { ...point, x: point.x - point.dy * decalage, y: point.y + point.dx * decalage, part: point.part * (1 + (g + d) / epaisseur) };
  });
}

// Vrai si un bout reçoit un rond : une jointure qui laisse un creux, un coude (les deux moitiés s'y arrêtent coupées
// selon leur dernière corde : le rond bouche le coin extérieur ; l'ondulation y est éteinte, il ne dépasse donc pas du
// trait), ou un bout libre qui ne s'effile pas.
function aUnRond(bout, effile) {
  return bout.genre === 'jointure' ? bout.creux : bout.genre === 'coude' || (bout.genre === 'libre' && !effile);
}

// Les places des ronds, là où finissent les traits des bouts qui en reçoivent un.
function ronds(traces) {
  const places = new Map();
  for (const { bouts: [debut, fin], effile, simples } of traces) {
    const [premier, dernier] = [simples[0], simples[simples.length - 1]];
    if (aUnRond(debut, effile.debut)) places.set(cleDu(premier), premier);
    if (aUnRond(fin, effile.fin)) places.set(cleDu(dernier), dernier);
  }
  return [...places.values()];
}

// Un rond (polygone de cotes côtés) de rayon donné autour d'un point.
function rond({ x, y }, rayon, cotes) {
  return Array.from({ length: cotes }, (_, rang) => {
    const angle = (2 * Math.PI * rang) / cotes;
    return { x: x + Math.cos(angle) * rayon, y: y + Math.sin(angle) * rayon };
  });
}

// Un trait le long des points, chacun à sa largeur : en WebGL, le trait s'amincit d'un point au suivant (en Canvas,
// tout le trait prendrait la dernière largeur : les bouts n'y sont pas effilés). part : la part de la largeur en cours
// (le style n'est redonné que s'il change) ; renvoie celle de la fin du trait.
function trait(graphique, points, epaisseur, teinte, part = null) {
  let enCours = part;
  graphique.beginPath();
  points.forEach((point, rang) => {
    if (point.part !== enCours) graphique.lineStyle(epaisseur * point.part, teinte, 1);
    enCours = point.part;
    if (rang) graphique.lineTo(point.x, point.y);
    else graphique.moveTo(point.x, point.y);
  });
  graphique.strokePath();
  return enCours;
}

// ----- Les cailloux et les touffes -----

// Un caillou posé à plat sur la terre : un polygone irrégulier aplati de cotes côtés, et son ombre
// décalée vers le bas à droite (la lumière vient d'en haut à gauche). Renvoie ses triangles (en éventail depuis son
// centre), par couleur.
function caillou(centre, hasard, c) {
  const { cotes } = c;
  const rayon = entre(c.taillePx, hasard) / 2;
  const depart = ((2 * hasard() - 1) * c.irregularite * Math.PI) / cotes;
  const tour = Array.from({ length: cotes }, (_, rang) => {
    const angle = depart + (rang * 2 * Math.PI) / cotes;
    const longueur = rayon * (1 - c.irregularite * hasard());
    return { x: centre.x + Math.cos(angle) * longueur, y: centre.y + Math.sin(angle) * longueur * c.aplatissement };
  });
  const teinte = auHasard(c.couleurs, hasard);
  const eventail = (decalage) => tour.map((point, rang) => [centre, point, tour[(rang + 1) % cotes]].flatMap(({ x, y }) => [x + decalage, y + decalage]));
  return [
    ...eventail(c.decalageOmbrePx).map((triangle) => ({ couleur: c.ombre, triangle })),
    ...eventail(0).map((triangle) => ({ couleur: teinte, triangle })),
  ];
}

// Une touffe d'herbe au bord du chemin : des brins en triangles qui montent en éventail (anglesDeg, en degrés, -90 tout
// droit vers le haut), chacun d'une couleur. Renvoie ses triangles, par couleur.
function touffe(base, hasard, t) {
  const [min, max] = t.anglesDeg;
  return Array.from({ length: t.brins }, (_, rang) => {
    const angle = ((min + ((max - min) * (rang + hasard())) / t.brins) * Math.PI) / 180;
    const hauteur = entre(t.hauteurPx, hasard);
    const x = base.x + (rang - (t.brins - 1) / 2) * t.epaisseurPx;
    const pointe = [x + Math.cos(angle) * hauteur, base.y + Math.sin(angle) * hauteur];
    return { couleur: auHasard(t.couleurs, hasard), triangle: [x - t.epaisseurPx / 2, base.y, x + t.epaisseurPx / 2, base.y, ...pointe] };
  });
}

// Le point à la distance s du départ, écarté du milieu du chemin de ecart px (vers la droite du sens de marche).
function aCote(parcours, s, ecart) {
  const { x, y, dx, dy } = pointA(parcours, s);
  return { x: x - dy * ecart, y: y + dx * ecart };
}

function distanceAuSegment(point, p, q) {
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const part = Math.min(1, Math.max(0, ((point.x - p.x) * dx + (point.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(point.x - p.x - part * dx, point.y - p.y - part * dy);
}

function distanceAuParcours(point, parcours) {
  let distance = Infinity;
  for (let rang = 1; rang < parcours.length; rang++) distance = Math.min(distance, distanceAuSegment(point, parcours[rang - 1], parcours[rang]));
  return distance;
}

// Combien de détails sur une longueur, à parCentPx par 100 px (la part qui reste se joue au hasard).
function combien(longueur, parCentPx, hasard) {
  return Math.floor((Math.max(0, longueur) * parCentPx) / 100 + hasard());
}

// Les détails d'une arête, tirés par son hasard fixe le long de son parcours d'origine (ils ne bougent pas quand ses
// bouts changent), hors des finEffileePx de chaque bout : les cailloux sur sa terre peinte, les touffes au bord, sauf
// celles qui tomberaient sur la terre d'un chemin (le sien adouci ou enfoncé, ou un autre).
function detailsDe(trace, autres, r) {
  const hasard = hasardFixe(`chemin-${trace.arete.cle}`);
  const marge = r.finEffileePx || 0;
  const utile = longueurDu(trace.parcours) - 2 * marge;
  const { cailloux: c, touffes: t, largeurPx } = r;
  const position = () => marge + hasard() * utile;
  const cailloux = Array.from({ length: combien(utile, c.parCentPx, hasard) }, () => {
    const centre = aCote(trace.parcours, position(), (2 * hasard() - 1) * c.ecart * largeurPx);
    return { centre, formes: caillou(centre, hasard, c) };
  });
  const touffes = Array.from({ length: combien(utile, t.parCentPx, hasard) }, () => {
    const base = aCote(trace.parcours, position(), auHasard([-1, 1], hasard) * entre(t.bord, hasard) * largeurPx);
    return { base, formes: touffe(base, hasard, t) };
  });
  const surLaTerre = ({ centre }) => distanceAuParcours(centre, trace.peint) <= c.ecart * largeurPx + c.taillePx[1] / 2;
  const surLHerbe = ({ base }) => [trace.peint, ...autres].every((parcours) => distanceAuParcours(base, parcours) >= t.bord[0] * largeurPx);
  return { cailloux: cailloux.filter(surLaTerre).map(({ formes }) => formes), touffes: touffes.filter(surLHerbe).map(({ formes }) => formes) };
}

// Les triangles de tous les détails, au plus maxCailloux cailloux et maxTouffes touffes, rangés par couleur dans
// l'ordre du dessin : les ombres, les cailloux, puis les brins (du plus sombre au plus clair).
function trianglesParCouleur(traces, parcours, r) {
  const parCouleur = new Map([r.cailloux.ombre, ...r.cailloux.couleurs, ...r.touffes.couleurs].map((teinte) => [teinte, []]));
  const restes = { cailloux: r.maxCailloux ?? Infinity, touffes: r.maxTouffes ?? Infinity };
  for (const trace of traces) {
    const details = detailsDe(trace, parcours.filter((autre) => autre !== trace.parcours), r);
    for (const genre of ['cailloux', 'touffes']) {
      const gardes = details[genre].slice(0, Math.max(0, restes[genre]));
      restes[genre] -= gardes.length;
      for (const { couleur: teinte, triangle } of gardes.flat()) parCouleur.get(teinte).push(triangle);
    }
  }
  return parCouleur;
}

// Les taches de la terre d'une arête : des ovales à plat, un peu plus sombres ou plus clairs que la terre, tirés par
// leur propre hasard fixe le long de son parcours d'origine, gardés seulement sur sa terre peinte.
function tachesDe(trace, r) {
  const t = r.taches;
  const hasard = hasardFixe(`taches-${trace.arete.cle}`);
  const marge = r.finEffileePx || 0;
  const utile = longueurDu(trace.parcours) - 2 * marge;
  const taches = Array.from({ length: combien(utile, t.parCentPx, hasard) }, () => {
    const centre = aCote(trace.parcours, marge + hasard() * utile, (2 * hasard() - 1) * t.ecart * r.largeurPx);
    const largeur = entre(t.taillePx, hasard);
    return { ...centre, largeur, hauteur: largeur * t.aplatissement, teinte: auHasard(t.couleurs, hasard) };
  });
  return taches.filter((tache) => distanceAuParcours(tache, trace.peint) <= t.ecart * r.largeurPx);
}

// Les taches de toutes les arêtes (au plus maxTaches), par couleur, à l'opacité des réglages.
function peindreLesTaches(graphique, traces, r) {
  const t = r.taches;
  if (!t) return;
  const taches = traces.flatMap((trace) => tachesDe(trace, r)).slice(0, t.maxTaches ?? Infinity);
  for (const teinte of t.couleurs) {
    graphique.fillStyle(couleur(teinte), t.opacite);
    for (const tache of taches) if (tache.teinte === teinte) graphique.fillEllipse(tache.x, tache.y, tache.largeur, tache.hauteur, t.cotes);
  }
}

function peindreLesDetails(graphique, traces, parcours, r) {
  peindreLesTaches(graphique, traces, r);
  if (!r.cailloux || !r.touffes) return;
  for (const [teinte, triangles] of trianglesParCouleur(traces, parcours, r)) {
    if (!triangles.length) continue;
    graphique.fillStyle(couleur(teinte), 1);
    for (const triangle of triangles) graphique.fillTriangle(...triangle);
  }
}

// Ce qui distingue le dessin d'une arête : sa clé et la place de ses bouts au px près (le pied d'un bâtiment bouge quand
// son image change : porte, SVG ou image peinte).
function signeDe(arete) {
  const px = (point) => `${Math.round(point.x)},${Math.round(point.y)}`;
  return `${arete.cle}@${px(arete.de)};${px(arete.a)}`;
}

export class Chemins {
  // reglages() : la clé ville.chemins du format en cours.
  constructor(scene, reglages) {
    this.scene = scene;
    this.reglages = reglages;
    this.trace = scene.add.graphics().setDepth(reglages().profondeur);
    this.cles = new Set(); // les arêtes déjà dessinées (signeDe : un bout déplacé est une arête nouvelle)
    this.aretes = []; // toutes les arêtes de la vue
    this.apparitions = []; // les chemins nouveaux, dessinés à part le temps de leur fondu
  }

  // Dessine les arêtes données ; toutes : celles de toute la vue (les bouts, coudes ou libres, et les touffes en
  // dépendent). Sans couches dans les réglages, l'ancien rendu.
  tracer(graphique, aretes, toutes = aretes) {
    if (this.reglages().couches) this.peindre(graphique, aretes, toutes);
    else this.tracerAPlat(graphique, aretes);
  }

  // L'ancien rendu : le bord de chaque chemin d'abord, puis la terre par-dessus (là où deux chemins se rejoignent, on
  // ne voit pas de bord), et un disque à chaque bout.
  tracerAPlat(graphique, aretes) {
    const r = this.reglages();
    const traces = aretes.map((arete) => pointsDuChemin(arete, r.pasDuTracePx));
    for (const [largeur, teinte] of [[r.largeurPx + 2 * r.bordPx, couleur(r.couleurDuBord)], [r.largeurPx, couleur(r.couleur)]]) {
      graphique.lineStyle(largeur, teinte, 1);
      graphique.fillStyle(teinte, 1);
      for (const points of traces) {
        graphique.strokePoints(points, false, false);
        for (const bout of [points[0], points[points.length - 1]]) graphique.fillCircle(bout.x, bout.y, largeur / 2);
      }
    }
  }

  // Le rendu peint : chaque couche sur toutes les arêtes (la plus large d'abord), puis les cailloux et les touffes.
  peindre(graphique, aretes, toutes) {
    const r = this.reglages();
    const webgl = this.scene.sys.renderer.type === Phaser.WEBGL;
    const effilable = Boolean(r.finEffileePx && r.largeursEffilees?.length) && webgl;
    const parcours = new Map(toutes.map((arete) => [arete.cle, parcoursDe(arete, r.pasDuTracePx)]));
    const noeuds = noeudsDe(parcours);
    const traces = aretes.map((arete) => traceDe(arete, parcours.get(arete.cle), noeuds, r, { effilable, bordsLibres: webgl }));
    const places = ronds(traces);
    r.couches.forEach((couche, rang) => this.peindreUneCouche(graphique, { traces, places, couche, rang }, r));
    peindreLesDetails(graphique, traces, [...parcours.values()], r);
  }

  // Une couche : un trait par arête, puis les ronds.
  peindreUneCouche(graphique, { traces, places, couche, rang }, r) {
    const teinte = couleur(couche.couleur);
    const epaisseur = couche.largeur * r.largeurPx;
    let part = null;
    for (const trace of traces) part = trait(graphique, pointsDeLaCouche(trace, couche, rang, r), epaisseur, teinte, part);
    if (!places.length) return;
    graphique.fillStyle(teinte, 1);
    for (const place of places) graphique.fillPoints(rond(place, epaisseur / 2, r.cotesDesRonds));
  }

  // Dessine les chemins ; avec effet, ceux qui n'y étaient pas apparaissent en fondu (dureeMs), et une arête qui porte son
  // propre effet (vrai ou faux) en décide elle-même. Les mêmes chemins, aux mêmes places, ne sont pas redessinés (un
  // fondu en cours continue) ; un chemin dont un bout a bougé (un bâtiment qui change d'image) l'est.
  dessiner(aretes, { effet = false, dureeMs = 0 } = {}) {
    if (aretes.length === this.cles.size && aretes.every((arete) => this.cles.has(signeDe(arete)))) return;
    const nouvelles = aretes.filter((arete) => !this.cles.has(signeDe(arete)) && (arete.effet ?? effet));
    for (const graphique of this.apparitions) graphique.destroy();
    this.apparitions = [];
    this.aretes = aretes;
    this.trace.clear();
    this.tracer(this.trace, aretes.filter((arete) => !nouvelles.includes(arete)), aretes);
    this.cles = new Set(aretes.map(signeDe));
    if (!nouvelles.length) return;
    // Sous les chemins déjà là : leur terre recouvre le bord des nouveaux là où ils se rejoignent.
    const graphique = this.scene.add.graphics().setDepth(this.reglages().profondeur - 0.5).setAlpha(0);
    this.tracer(graphique, nouvelles, aretes);
    this.apparitions.push(graphique);
    this.scene.tweens.add({ targets: graphique, alpha: 1, duration: dureeMs, ease: 'Sine.easeOut', onComplete: () => this.reunir(graphique) });
  }

  // Le fondu fini, les chemins nouveaux rejoignent les autres dans un seul dessin : plus de couture à leurs jointures.
  reunir(graphique) {
    if (!this.apparitions.includes(graphique)) return;
    this.apparitions = this.apparitions.filter((autre) => autre !== graphique);
    graphique.destroy();
    this.trace.clear();
    this.tracer(this.trace, this.aretes);
  }
}
