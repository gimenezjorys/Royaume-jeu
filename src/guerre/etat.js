// La partie guerre de l'état : { personnage, batiments: { id: { niveau, chantier } }, heros: [], betes: [], offerts: [], prochainNumero,
// carte: { franchies }, coffre: { secondes } (voir expeditions.js ; le vuLe des anciennes parties ne sert plus),
// routes: { tenus, reprises, nuit, secondes, lot, dus } (V1, mission A7 : elles remplacent les expéditions à minuteur ; voir routes.js),
// nuits: { annoncee, enCours, derniere, prochaineImposee, repoussees, vues et compteIncomplet s'il y en a } (voir nuits.js), camps: { numero: croissance } (voir camps.js),
// villes: { id: { murs, siege: { uids, engins } | null, prise, occupation: { reste } | null, gardee, garnisonDuJoueur } } (voir villes.js et conquete.js), armee: { troupes: { type: nombre }, engins: { id: nombre } } (voir troupes.js),
// potions: { uid: idPotion } (voir potions.js), zones: { liberees, nettoyees, liberes } (voir zones.js), revelation: { reveles } (voir revelation.js),
// combat: { auto, formation: { uid: { ligne, couloir } }, sortesVues } (voir formation.js),
// descente : la descente de donjon en cours, ou null (V3, mission JA1 ; voir donjons.js),
// lieux: { id: { etoiles, gemmes, appris } } (V1, mission A4 : la meilleure note de chaque lieu attaqué ; voir lieux.js),
// monde: { villages: { id: true }, dus: [ids] } (V1, mission A5 : les villages libérés, et ceux qu'une ancienne partie attend ; voir monde.js),
// monstres: { liste: [{ id, sorte, x, y, rang }], prochain } (V1, mission A6 : les monstres autour du royaume et le temps avant le prochain ; voir monstres.js),
// voisins: { essais: { pseudo: { jour, faits, etoiles, stock } }, dernierRapport } (V1, mission A8 : les essais du jour contre chaque voisin, sa
// meilleure note du jour et le stock exposé de sa copie ; l'id du dernier rapport d'attaque subie déjà joué ; voir voisins.js),
// diplomatie: { relations: { id: { relation, depuis, dernierTribut, fin, rompt } }, pret } (V1, mission B6 : une entrée par seigneur (id de contrée) ou voisin
// (pseudo) qui n'est pas en guerre ; pret : le numéro du jour où l'allié a prêté un héros ; voir diplomatie.js),
// blessures: { uid: heure de jeu de la guérison } (V2, mission S ; voir blessures.js),
// bouclier: { reste } (V1, mission A6 : les secondes de jeu pendant lesquelles aucune attaque de nuit ; voir bouclier.js),
// histoire : vrai pour une partie qui commence par l'histoire (phase 8, mission Jorys 5 : manoir occupé, ferme et magasin
// sous le brouillard jusqu'à sa libération ; voir zones.js et revelation.js).
// heros : { uid, id, niveau, experience, points: { force, vitalite, agilite, esprit }, etoiles, equipement: { arme, plastron, casque } }
// (experience : les points gagnés depuis son dernier niveau, phase 7 ; points placés et étoiles : V1, mission A3) ; betes : { uid, id, niveau, experience, objet } (V3-JA4 : niveau au plus celui de la ménagerie ; objet : un équipement ou null).
// offerts : les héros fixes déjà donnés par l'histoire. Seule la guerre la modifie ; les autres zones la lisent.

import { declarerPartieNeuve, lireDonnees, partieDe } from '../socle/noyau/noyau.js';
import { migrerLEquipement, personnageNeuf } from './personnage.js';
import { combatNeuf, migrerLaFormation } from './formation.js';
import { migrerLesLieux } from './lieux.js';

export const ZONE = 'guerre';

export function donnees() {
  return lireDonnees(ZONE);
}

export function partie() {
  return partieDe(ZONE);
}

// Les entrées d'une table de données, sans les notes (clés qui commencent par « _ »).
export function entrees(table = {}) {
  return Object.entries(table).filter(([cle]) => !cle.startsWith('_')).map(([, valeur]) => valeur);
}

export function fichesDesBatiments() {
  return entrees(donnees().batiments);
}

export function ficheDuBatimentDeGuerre(idBatiment) {
  const fiche = donnees().batiments?.[idBatiment];
  if (!fiche || idBatiment.startsWith('_')) throw new Error(`bâtiment inconnu de la guerre : ${idBatiment}`);
  return fiche;
}

export function batiment(idBatiment) {
  return partie().batiments[idBatiment];
}

// Un numéro unique pour chaque héros et chaque bête.
export function nouvelUid(prefixe) {
  partie().prochainNumero += 1;
  return `${prefixe}${partie().prochainNumero}`;
}

// Les points placés d'un héros (V1, mission A3) : un nombre par stat de data/guerre, clé progression.points.
export function pointsVides() {
  return Object.fromEntries(Object.keys(donnees().progression.points).map((stat) => [stat, 0]));
}

// depuis : les secondes de jeu écoulées depuis la tombée de la nuit (V3-JA2, E18).
const NUITS_VIDES = { annoncee: null, enCours: null, derniere: null, prochaineImposee: null, depuis: 0 };

export function partieNeuve() {
  const batiments = {};
  for (const fiche of fichesDesBatiments()) batiments[fiche.id] = { niveau: fiche.niveauDeDepart, chantier: null };
  return { personnage: personnageNeuf(), batiments, heros: [], betes: [], offerts: [], prochainNumero: 0, carte: { franchies: 0 }, coffre: { secondes: 0 }, routes: routesNeuves(),
    nuits: { ...NUITS_VIDES, repoussees: 0 }, camps: {}, villes: {}, armee: { troupes: {}, engins: {} }, potions: {}, zones: { liberees: {}, nettoyees: {}, liberes: {} }, revelation: { reveles: {} }, combat: combatNeuf(), lieux: {}, descente: null, monde: { villages: {}, dus: [] }, monstres: { liste: [], prochain: 0 }, bouclier: { reste: 0 }, blessures: {}, voisins: { essais: {}, dernierRapport: 0 }, diplomatie: { relations: {}, pret: 0, enLigne: {}, migreEnLigne: false }, histoire: true, tour: tourNeuve() };
}

// Phase 8 (mission Jorys 3) : les bâtiments libérés un par un (liberes). Une partie d'avant n'en a pas : elle est marquée
// aCompleter, et zones.js libère au chargement tout ce qui a un niveau (les niveaux sont dans les autres zones).
function migrerLesZones(zones = {}) {
  const forme = { liberees: { ...zones.liberees }, nettoyees: { ...zones.nettoyees }, liberes: { ...zones.liberes } };
  return zones.liberes && !zones.aCompleter ? forme : { ...forme, aCompleter: true };
}

// Une nuit épargnée par le tutoriel (resoudreUneAttaque, nuits.js) : gagnée d'office, hors ligne, sans butin. Une vraie
// victoire hors ligne a toujours un butin (encaisser rend chaque ressource, même à 0) ; une nuit en ligne n'est jamais
// épargnée.
function nuitEpargnee(resultat) {
  return resultat.issue === 'victoire' && resultat.horsLigne === true && !Object.keys(resultat.butin || {}).length;
}

// Le compte des nuits repoussées (nuits.repoussees, après la phase 8). Une partie d'avant ce compte ne sait pas combien
// d'attaques elle a gagnées. Il est exact (0) si elle n'a subi aucune vraie attaque : pas de dernière attaque, ou pas de
// vues et une dernière attaque épargnée (depuis que les nuits épargnées existent, vues est écrit à chaque vraie attaque) ;
// vues passe alors à 0, pour que sa première vraie attaque reste facile. Sinon il part de sa dernière attaque (1 si
// c'est une vraie victoire) et il est marqué incomplet : le profil l'affiche comme un minimum (« au moins »). Une partie
// qui a déjà le compte n'est pas touchée. vues n'est pas dans la partie neuve : le noyau l'ajouterait à une ancienne
// partie (completer), qui compte encore ses attaques par les jours.
function migrerLesNuits(ancienne = {}) {
  const nuits = { ...NUITS_VIDES, ...ancienne };
  if (nuits.repoussees !== undefined) return nuits;
  const { derniere } = nuits;
  if (!derniere) return { ...nuits, repoussees: 0 };
  if (nuits.vues === undefined && nuitEpargnee(derniere)) return { ...nuits, repoussees: 0, vues: 0 };
  const gagnee = derniere.issue === 'victoire' && !nuitEpargnee(derniere);
  return { ...nuits, repoussees: gagnee ? 1 : 0, compteIncomplet: true };
}

// V1 (mission A5) : les villages du monde. Une place forte déjà tombée a libéré sa contrée : ses villages pas encore
// libres sont notés dus, et monde.js les libère au chargement avec leurs récompenses (une seule fois : un village dû
// ou libre n'est pas repris, repasser ne change rien).
function migrerLeMonde(ancienne = {}) {
  const villages = { ...ancienne.monde?.villages };
  const dus = [...(ancienne.monde?.dus || [])];
  const { contrees, villages: fiches } = donnees().monde;
  for (const contree of contrees.filter((c) => ancienne.villes?.[c.placeForte]?.prise)) {
    for (const fiche of entrees(fiches)) if (fiche.contree === contree.id && !villages[fiche.id] && !dus.includes(fiche.id)) dus.push(fiche.id);
  }
  return { ...ancienne.monde, villages, dus };
}

function routesNeuves() {
  return { tenus: {}, reprises: {}, nuit: null, secondes: 0, lot: {}, dus: null };
}

// V1 (mission A7) : les étapes déjà franchies deviennent des niveaux tenus de la première route (au plus 10) ; une
// expédition encore en cours est rendue avec son butin (noté dus, et encaissé au chargement par routes.js), comme si
// elle était revenue ; une expédition revenue et pas encore récupérée aussi.
function migrerLesRoutes(ancienne = {}) {
  if (ancienne.routes) return ancienne.routes.lot ? { ...routesNeuves(), ...ancienne.routes } : avecLeLotCumule({ ...routesNeuves(), ...ancienne.routes });
  const routes = routesNeuves();
  const [premiere] = donnees().routes.liste;
  const franchies = Math.min(premiere.niveaux.length, ancienne.carte?.franchies || 0);
  if (franchies > 0) routes.tenus[premiere.id] = franchies;
  const { facteursDAvant } = donnees().expeditions;
  const dus = {};
  for (const expedition of ancienne.expeditions || []) {
    const etape = donnees().carte.etapes.find((e) => e.numero === expedition.etape);
    const facteur = (facteursDAvant[expedition.duree] || 0) * (expedition.reussite || 0);
    for (const [id, n] of Object.entries(etape?.butinParHeure || {})) dus[id] = (dus[id] || 0) + n * facteur;
  }
  if (Object.keys(dus).length) routes.dus = dus;
  return routes;
}

// V3 (mission JA1) : une partie d'avant le lot cumulé garde ses jours cumulés, payés au revenu des routes qu'elle tient ;
// sans route tenue, le cumul repart de zéro.
function avecLeLotCumule(routes) {
  const { liste, secondesParJour } = donnees().routes;
  const jours = (routes.secondes || 0) / secondesParJour;
  routes.lot = {};
  for (const { id, niveaux } of liste) {
    const niveau = (routes.tenus[id] || 0) - (routes.reprises[id] ? 1 : 0);
    for (const [cle, n] of Object.entries(niveaux[niveau - 1]?.revenu || {})) routes.lot[cle] = (routes.lot[cle] || 0) + n * jours;
  }
  if (!Object.keys(routes.lot).length) routes.secondes = 0;
  return routes;
}

// V1 (mission A6) : les monstres autour du royaume. Une ancienne partie n'en a pas : elle part de zéro (le premier arrive dès
// que le dehors est ouvert). Un monstre dont la fiche n'existe plus est retiré ; repasser ne change rien.
function migrerLesMonstres(ancienne = {}) {
  const fiches = donnees().monstres.fiches;
  const liste = (ancienne.monstres?.liste || []).filter((monstre) => fiches[monstre.sorte]);
  return { liste, prochain: Math.max(0, Number(ancienne.monstres?.prochain) || 0) };
}

// V3 (mission JA5) : la tour sans fin. Une ancienne partie n'y est jamais montée ; une course gardée reprend telle quelle
// si elle a sa forme, sinon elle est oubliée (le record, lui, reste).
function tourNeuve() {
  return { record: 0, course: null, dernierJour: null, paliers: 0 };
}

function migrerLaTour(ancienne = {}) {
  const record = Math.max(0, Math.floor(Number(ancienne.record) || 0));
  const course = ancienne.course && Number.isFinite(ancienne.course.graine) && Array.isArray(ancienne.course.uids) ? ancienne.course : null;
  const paliers = Math.min(record, Math.max(0, Math.floor(Number(ancienne.paliers) || 0)));
  return { ...tourNeuve(), record, course, dernierJour: Number.isFinite(ancienne.dernierJour) ? ancienne.dernierJour : null, paliers };
}

// Une ancienne partie n'a aucun blessé ; une heure de guérison est un nombre.
function migrerLesBlessures(ancienne) {
  return Object.fromEntries(Object.entries(ancienne.blessures ?? {}).filter(([, heure]) => Number.isFinite(heure)));
}

// V1 (mission A6) : le bouclier. Une ancienne partie n'en a pas ; le temps restant est un nombre, jamais négatif.
function migrerLeBouclier(ancienne = {}) {
  return { reste: Math.max(0, Number(ancienne.bouclier?.reste) || 0) };
}

// V1 (mission A8) : les royaumes voisins. Une ancienne partie n'a attaqué personne et n'a lu aucun rapport.
function migrerLesVoisins(ancienne) {
  return { essais: { ...ancienne.voisins?.essais }, dernierRapport: Math.max(0, Number(ancienne.voisins?.dernierRapport) || 0) };
}

// V1 (mission B6) : la diplomatie. Une ancienne partie est en guerre avec tout le monde ; seules une trêve et une alliance
// sont gardées (une relation inconnue est la guerre).
function migrerLaDiplomatie(ancienne) {
  const relations = {};
  for (const [id, r] of Object.entries(ancienne.diplomatie?.relations || {})) {
    if (r && ['treve', 'alliance'].includes(r.relation)) {
      relations[id] = { relation: r.relation, depuis: Math.max(1, Number(r.depuis) || 1), dernierTribut: Math.max(0, Number(r.dernierTribut) || 0), fin: Number(r.fin) || null, rompt: Number(r.rompt) || null };
    }
  }
  // V2, mission M : enLigne est le reflet des alliances tenues par le serveur ({ pseudo: { etat, par } }) ; migreEnLigne :
  // les alliances d'avant avec de vrais joueurs ont été proposées au serveur (diplomatie.js). Sans effet la fois suivante.
  const enLigne = ancienne.diplomatie?.enLigne && typeof ancienne.diplomatie.enLigne === 'object' ? ancienne.diplomatie.enLigne : {};
  return { relations, pret: Math.max(0, Number(ancienne.diplomatie?.pret) || 0), enLigne, migreEnLigne: Boolean(ancienne.diplomatie?.migreEnLigne) };
}

// Sauvegarde : complète une ancienne partie avec ce qui lui manque (les bâtiments, héros et bêtes arrivés en phase 3).
export function migrer(ancienneAvecSesExpeditions = {}) {
  const neuve = partieNeuve();
  // V1 (mission A7) : les expéditions à minuteur ne sont plus gardées (migrerLesRoutes rend leur butin).
  const { expeditions, ...partieAncienne } = ancienneAvecSesExpeditions;
  const ancien = partieAncienne.personnage || {};
  return {
    ...neuve,
    ...partieAncienne,
    routes: migrerLesRoutes(ancienneAvecSesExpeditions),
    personnage: { ...neuve.personnage, ...ancien, equipement: migrerLEquipement(ancien.equipement) },
    batiments: { ...neuve.batiments, ...partieAncienne.batiments },
    // Phase 7 (mission Jorys 4) : un héros d'avant l'expérience part de 0 ; son niveau est gardé.
    // V1 (mission A3) : aucun point placé (il a donc un point à placer par niveau gagné), aucune étoile, et son
    // équipement passe aux trois emplacements sans rien perdre.
    heros: (partieAncienne.heros || []).map((heros) => ({ experience: 0, points: pointsVides(), etoiles: 0, ...heros, equipement: migrerLEquipement(heros.equipement) })),
    // V3-JA4 : une bête d'avant n'avait pas de niveau à elle : elle garde celui qu'elle avait, celui de la ménagerie.
    betes: (partieAncienne.betes || []).map((bete) => ({ niveau: Math.max(1, partieAncienne.batiments?.menagerie?.niveau || 1), experience: 0, objet: null, ...bete })),
    carte: { ...neuve.carte, ...partieAncienne.carte },
    coffre: { ...neuve.coffre, ...partieAncienne.coffre },
    nuits: migrerLesNuits(partieAncienne.nuits),
    zones: migrerLesZones(partieAncienne.zones),
    // Phase 7 : seul ce que l'histoire a révélé est gardé ; le reste se déduit du manoir et des niveaux (revelation.js).
    // V4-J7 : la forme de la grille du manoir déjà rattrapée (revelation.js) est gardée.
    revelation: { ...partieAncienne.revelation, reveles: { ...partieAncienne.revelation?.reveles } },
    // Phase 8 (mission Jorys 5) : une partie d'avant n'a pas commencé par l'histoire : rien ne s'y cache ni ne s'y occupe.
    histoire: partieAncienne.histoire === true,
    // V1 (mission A4) : la meilleure note de chaque lieu ; un lieu déjà gagné reçoit 1 étoile.
    lieux: migrerLesLieux(partieAncienne),
    monde: migrerLeMonde(partieAncienne),
    // V1 (mission A6) : les monstres du dehors et le bouclier.
    monstres: migrerLesMonstres(partieAncienne),
    bouclier: migrerLeBouclier(partieAncienne),
    // V2 (mission S) : les blessures des héros.
    blessures: migrerLesBlessures(partieAncienne),
    voisins: migrerLesVoisins(partieAncienne),
    tour: migrerLaTour(partieAncienne.tour),
    // V1 (mission B6) : toutes les relations en guerre.
    diplomatie: migrerLaDiplomatie(partieAncienne),
    // Phase 8 (mission Jorys 4) : Auto éteint, formation par défaut (les plus résistants devant), aucune sorte de combat vue.
    // V1 (mission A1) : chaque ligne gardée reçoit un couloir.
    combat: {
      ...neuve.combat, ...partieAncienne.combat,
      formation: migrerLaFormation(partieAncienne.combat?.formation), sortesVues: { ...partieAncienne.combat?.sortesVues },
    },
  };
}

declarerPartieNeuve(ZONE, partieNeuve);
