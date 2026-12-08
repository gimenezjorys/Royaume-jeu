// Attaques de nuit (document §3.5) : chaque nuit, une faction attaque un bâtiment rénové de la ville ; une grosse vague
// de temps en temps, un boss toutes les 10 nuits. Une victoire rapporte un peu de butin ; une défaite vole une part limitée
// du stock non protégé (B12 : recommandation C, 10 % en ligne, 5 % hors ligne), jamais un bâtiment ni un niveau.
// L'attaque est annoncée avant la nuit (préavis, plus long avec la tour de guet), lancée peu après la tombée de la nuit,
// et se termine après sa durée.
// Phase 7 (mission Jorys 3) : les ennemis arrivent en groupes, qui marchent vers leur cible pendant toute la durée de
// l'attaque. Le joueur peut intercepter un groupe (interception.js) : un combat gagné l'arrête. À la fin, seule la force des
// groupes encore en marche compte contre la défense ; s'ils passent, le vol est réduit à leur part de l'attaque.
// Phase 8 (mission Jorys 2, des nuits jouables) : la cible est un bâtiment rénové, jamais une ruine (E6 : le manoir les
// premières nuits) ; une seule horde la première nuit, deux groupes au plus la deuxième ; la force des premières nuits suit
// la défense sans constructions ; un groupe qui a atteint sa cible ne s'intercepte plus ; l'attaque ne déborde jamais sur
// le jour ; avant qu'elle arrive, on sait ce qu'elle pillerait (pillageEnCasDeDefaite).
// Réglages : data/guerre/equilibrage.json, clé attaques (B13 : rythme réglable). État : etat.guerre.nuits
// (enCours : { plan, reste, duree } ; le plan : { jour, faction, type, rang, branche, cible, force, ennemis, groupes,
// origine }, cible étant l'id du bâtiment visé, absente d'un plan d'avant la phase 8 (on vise alors le quartier) ;
// chaque groupe du plan : { id, ennemis, force, etat : 'marche', 'arrete' ou 'arrive', par } ;
// vues : le nombre d'attaques déjà subies, pour que les premières restent faciles ; repoussees : le nombre d'attaques
// gagnées, et compteIncomplet, vrai pour une partie d'avant ce compte, où ce nombre n'est qu'un minimum : voir etat.js).
// Événements émis : attaque_annoncee, attaque_lancee, groupe_arrete, groupe_arrive, attaque_terminee, groupe_pris.
// Phase 9 (mission Jorys 9-1, partie commune) : les nuits avancent chez le meneur (l'horloge) ; chez un suiveur, leurs
// événements et leurs messages sont redits depuis l'état reçu (commun.js). Chaque joueur peut intercepter un groupe
// (décision F4) : le groupe pris porte son pseudo (pris) tant que dure son combat, et l'attaque attend ; arrêté par lui,
// il garde parQui. Ces deux champs n'existent que dans une partie commune.
// V3-JA2 (décision 9) : la force d'une attaque vise une part de la défense réelle de la branche (clé attaques.fourchette,
// 70 à 120 %), interception non comptée : c'est l'interception qui fait gagner. Hors ligne, l'attaque prend le bas de la
// fourchette. Le vol ne prend ni équipement ni potion (typesJamaisVoles). Le temps écoulé depuis la tombée de la nuit
// est dans l'état (nuits.depuis). Le résultat porte un rapport en trois lignes (lignes) ; une nuit repoussée en ligne
// donne un petit coffre (coffreDeNuitRepoussee).

import { emettre, ecouter, estNuit, jeMene, jourDeJeu, lireDonnees, secondesAvantChangement, texte } from '../socle/noyau/noyau.js';
import { encaisser, ficheRessource, nomDeRessource, retirer, volPossible } from '../socle/economie/economie.js';
import { ficheDuBatiment, niveauDuBatiment } from '../socle/rendu/rendu.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { ZONE, donnees, partie } from './etat.js';
import { tousLesBatiments } from './puissance.js';
import { bossDeLaFaction, ennemisDeLaFaction, factionsPresentes, nomDeLaFaction, rangDesEnnemis } from './factions.js';
import { composerNuit } from './vagues.js';
import { forceDuMembre, membresLibres } from './expeditions.js';
import { combatEnCours } from './combat.js';
import { donnerUnCoffre, estDebloque, niveauQuiDebloque } from '../ville/ville.js';
import { brancherLesMessagesDeLaNuit } from './commun.js';

// Ce que d'autres missions ajoutent à la défense : les défenses générales (remparts, tours, pièges), les contres, le préavis.
// chanceDeLaFaction : (faction, chance) → chance (la faction de la saison attaque plus souvent).
// attaquePermise : () → faux tant que les attaques doivent attendre (le tutoriel garde la première nuit pour l'étape où
// le mentor l'accompagne : phase 7, mission Jorys 1).
const contributions = { defense: [], preavis: [], forceDeLAttaque: [], chanceDeLaFaction: [], attaquePermise: [] };

export function declarerContribution(genre, fonction) {
  contributions[genre].push(fonction);
}

function reglages() {
  return donnees().attaques;
}

function nuits() {
  return partie().nuits;
}

// Faux tant qu'une zone demande aux attaques d'attendre (le tutoriel avant sa première nuit).
export function attaquesPermises() {
  return contributions.attaquePermise.every((fonction) => fonction());
}

// Le nombre d'attaques déjà subies (en ligne ou hors ligne). Sans compte : aucune si aucune attaque n'a jamais été
// résolue (une partie neuve, même au jour 3 parce que le tutoriel a retardé la première nuit) ; sinon, pour une partie
// d'avant ce compte, une par jour passé.
function attaquesVues(jour) {
  return nuits().vues ?? (nuits().derniere ? Math.max(0, jour - 1) : 0);
}

// ----- Branches du jeu et cibles -----

// Le total des niveaux des bâtiments d'une branche (quartier), tous domaines confondus.
export function niveauxDeLaBranche(branche) {
  return tousLesBatiments().filter((id) => ficheDuBatiment(id)?.quartier === branche).reduce((total, id) => total + niveauDuBatiment(id), 0);
}

function quartierDe(idBatiment) {
  return ficheDuBatiment(idBatiment)?.quartier ?? null;
}

// Ce que les ennemis peuvent viser (E6) : un bâtiment rénové d'une branche, jamais une ruine ni une défense de la bordure.
function ciblesPossibles() {
  const { branches, cibles } = reglages();
  return tousLesBatiments().filter((id) => !cibles.jamais.includes(id) && branches.includes(quartierDe(id)) && niveauDuBatiment(id) > 0);
}

function niveauxRenoves(branche, cibles) {
  return cibles.filter((id) => quartierDe(id) === branche).reduce((total, id) => total + niveauDuBatiment(id), 0);
}

// La branche la plus faible parmi celles qui ont au moins un bâtiment rénové (centre compris) : le plus petit total de
// niveaux de ses bâtiments rénovés ; à égalité, la première de la liste des données. Sans rien de rénové : la première.
export function brancheLaPlusFaible() {
  const cibles = ciblesPossibles();
  const branches = reglages().branches.filter((branche) => cibles.some((id) => quartierDe(id) === branche));
  if (!branches.length) return reglages().branches[0];
  return branches.reduce((faible, branche) => (niveauxRenoves(branche, cibles) < niveauxRenoves(faible, cibles) ? branche : faible));
}

// Le bâtiment le plus précieux d'une liste : le plus haut niveau ; à égalité, l'ordre des préférées, puis celui des données.
function lePlusPrecieux(ids) {
  const { preferees } = reglages().cibles;
  const rang = (id) => (preferees.includes(id) ? preferees.indexOf(id) : preferees.length);
  return [...ids].sort((a, b) => niveauDuBatiment(b) - niveauDuBatiment(a) || rang(a) - rang(b))[0] ?? null;
}

// Le bâtiment visé par l'attaque d'une nuit (E6, recommandation) : les premières nuits, le premier rénové des préférées (le
// manoir d'abord), sinon le plus précieux ; ensuite, le plus précieux de la branche la plus faible. null sans rien de rénové.
export function cibleDeLaNuit(jour) {
  const cibles = ciblesPossibles();
  const { premieresNuits, preferees } = reglages().cibles;
  if (attaquesVues(jour) < premieresNuits) return preferees.find((id) => cibles.includes(id)) ?? lePlusPrecieux(cibles);
  const branche = brancheLaPlusFaible();
  return lePlusPrecieux(cibles.filter((id) => quartierDe(id) === branche));
}

// Le nom de ce que vise un plan : son bâtiment (texte de sa zone), ou pour un plan d'avant la phase 8 son quartier.
export function nomDeLaCible(plan) {
  const fiche = plan?.cible ? ficheDuBatiment(plan.cible) : null;
  if (fiche) return texte(fiche.zone, `batiment.${plan.cible}.nom`);
  return texte(ZONE, `branche.${plan?.branche}`);
}

function forceDeBase(branche) {
  return reglages().defenseDeBase + reglages().parNiveau * niveauxDeLaBranche(branche);
}

function partDesHeros() {
  return membresLibres().reduce((total, uid) => total + forceDuMembre(uid), 0) * reglages().partDesHeros;
}

// Défense d'une branche contre une faction : sa base, les défenses générales et contres (mission 3), les héros au repos.
export function defenseDeLaBranche(branche, faction) {
  const enPlus = contributions.defense.reduce((total, fonction) => total + fonction(branche, faction), 0);
  return Math.round(forceDeBase(branche) + partDesHeros() + enPlus);
}

export function preavisSecondes() {
  return reglages().preavisSecondes + contributions.preavis.reduce((total, fonction) => total + fonction(), 0);
}

// ----- Préparer l'attaque d'une nuit -----

function typeDeLaNuit(jour) {
  // Les boss suivent le manoir (verrou « boss » de la grille, décision du 30 nov. 2026) : avant, une grosse vague.
  if (jour % donnees().vagues.bossToutesLesNuits === 0) return estDebloque('boss') ? 'boss' : 'vague';
  if (jour % reglages().vagueToutesLesNuits === 0) return 'vague';
  return 'petite';
}

function tirerUneFaction(aleatoire) {
  const presentes = factionsPresentes();
  const chances = Object.entries(reglages().chancesDesFactions)
    .filter(([faction]) => presentes.includes(faction))
    .map(([faction, n]) => [faction, contributions.chanceDeLaFaction.reduce((chance, fonction) => fonction(faction, chance), n)])
    .filter(([, n]) => n > 0); // une faction en trêve (diplomatie.js) a 0 chance : elle n'attaque pas
  if (!chances.length) return presentes[0]; // jamais : attaquePermise() a déjà arrêté la nuit
  let seuil = aleatoire() * chances.reduce((total, [, n]) => total + n, 0);
  for (const [faction, n] of chances) {
    seuil -= n;
    if (seuil <= 0) return faction;
  }
  return chances[0][0];
}

function composition(jour, faction, type, rang) {
  const disponibles = ennemisDeLaFaction(faction, rang).filter((f) => !f.boss);
  const groupes = composerNuit(jour, jour * 13, disponibles).flat();
  const total = {};
  const budget = reglages().types[type].budget;
  for (const { id, nombre } of groupes) total[id] = (total[id] || 0) + Math.max(1, Math.round(nombre * budget));
  if (type === 'boss') { const boss = bossDeLaFaction(faction); if (boss) total[boss.id] = 1; }
  return Object.entries(total).map(([id, nombre]) => ({ id, nombre }));
}

// Découpe les ennemis d'une attaque en groupes de taille voisine (ennemisParGroupe, au plus groupesMax groupes, au plus
// plafond groupes s'il est donné) ; chaque groupe porte la part de la force de l'attaque qui revient à ses ennemis. La
// somme des forces vaut la force de l'attaque.
export function groupesDuPlan(ennemis, force, plafond = null) {
  const { ennemisParGroupe, groupesMax } = reglages().groupes;
  const tous = (ennemis || []).flatMap(({ id, nombre }) => Array.from({ length: nombre }, () => id));
  if (!tous.length) return [];
  const nombre = Math.min(groupesMax, plafond ?? groupesMax, Math.ceil(tous.length / ennemisParGroupe));
  const groupes = Array.from({ length: nombre }, (_, rang) => ({ id: `g${rang + 1}`, ennemis: [], force: 0, etat: 'marche', par: null }));
  tous.forEach((id, rang) => {
    const groupe = groupes[rang % nombre];
    const deja = groupe.ennemis.find((e) => e.id === id);
    if (deja) deja.nombre += 1; else groupe.ennemis.push({ id, nombre: 1 });
  });
  const taille = (groupe) => groupe.ennemis.reduce((total, e) => total + e.nombre, 0);
  for (const groupe of groupes) groupe.force = Math.floor((force * taille(groupe)) / tous.length);
  groupes[0].force += force - groupes.reduce((total, groupe) => total + groupe.force, 0);
  return groupes;
}

// Un réglage des premières attaques (données, une valeur par attaque) : on compte les attaques, pas les jours, pour que la
// première reste la première même si le tutoriel l'a retardée. null après elles.
function reglageDuDebut(liste, jour) {
  return liste[attaquesVues(jour)] ?? null;
}

// La force d'une attaque. Les premières nuits (sauf une attaque imposée), sans tirage : forceDesPremieresNuits fois la
// défense sans les défenses construites (base, niveaux, héros au repos), pour que la palissade ou une interception y
// change tout. Ensuite (V3-JA2, E7) : une part de la défense réelle de la branche contre cette faction (défenses, héros
// au repos, soutiens), tirée dans la fourchette ; le type de la nuit dit dans quelle part de la fourchette on tire
// (une petite attaque en bas, une grosse vague ou un boss en haut) ; une attaque imposée prend le haut.
function forceDeLAttaque(jour, branche, faction, type, options, aleatoire) {
  const debut = reglageDuDebut(reglages().forceDesPremieresNuits, jour);
  if (debut !== null && !options.type && !options.facteur) return (forceDeBase(branche) + partDesHeros()) * debut;
  const { fourchette, types } = reglages();
  const [bas, haut] = types[type].tirage;
  const tirage = options.facteur ? 1 : bas + aleatoire() * (haut - bas);
  return defenseDeLaBranche(branche, faction) * (fourchette.min + tirage * (fourchette.max - fourchette.min));
}

// Les premières nuits, les ennemis tiennent dans le plafond de groupes (desPremieresNuits) : ennemisParGroupe par groupe
// au plus, les premiers de la liste gardés.
function ennemisDansLePlafond(ennemis, plafond) {
  if (plafond === null) return ennemis;
  let reste = plafond * reglages().groupes.ennemisParGroupe;
  return ennemis.map(({ id, nombre }) => {
    const garde = Math.min(nombre, reste);
    reste -= garde;
    return { id, nombre: garde };
  }).filter(({ nombre }) => nombre > 0);
}

// Au plus max ennemis (V2 Corrections, T1 bug 2) : chaque sorte garde sa part, au moins un (le boss reste seul).
function ennemisAuPlus(ennemis, max) {
  const total = ennemis.reduce((somme, { nombre }) => somme + nombre, 0);
  if (!max || total <= max) return ennemis;
  return ennemis.map(({ id, nombre }) => ({ id, nombre: Math.max(1, Math.floor((nombre * max) / total)) }));
}

// Le plan d'une attaque : qui, quoi, où. options : faction, type et facteur imposés (contre-attaque des camps, mission 4).
export function preparerUneAttaque(jour, options = {}, aleatoire = Math.random) {
  const faction = options.faction || tirerUneFaction(aleatoire);
  const type = options.type || typeDeLaNuit(jour);
  const rang = rangDesEnnemis();
  const cible = cibleDeLaNuit(jour);
  const branche = cible ? quartierDe(cible) : brancheLaPlusFaible();
  const plafond = reglageDuDebut(reglages().groupes.desPremieresNuits, jour);
  let force = forceDeLAttaque(jour, branche, faction, type, options, aleatoire);
  force = Math.round(contributions.forceDeLAttaque.reduce((f, fonction) => fonction(f, faction, jour), force));
  const ennemis = ennemisAuPlus(ennemisDansLePlafond(composition(jour, faction, type, rang), plafond), reglages().groupes.ennemisMax);
  return { jour, faction, type, rang, branche, cible, force, ennemis, groupes: groupesDuPlan(ennemis, force, plafond), origine: options.origine || null };
}

// ----- Résoudre -----

function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => `${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

function butinDesEnnemis(ennemis) {
  const total = {};
  for (const { id, nombre } of ennemis) {
    for (const [r, n] of Object.entries(donnees().ennemis[id].butin)) total[r] = (total[r] || 0) + n * nombre * reglages().partDuButin;
  }
  return Object.fromEntries(Object.entries(total).map(([r, n]) => [r, Math.floor(n)]).filter(([, n]) => n > 0));
}

// Vole une part du stock exposé, au-delà de ce que la banque protège (socle/economie). Renvoie ce qui est vraiment parti.
// V3-JA2 (décision 9) : jamais un équipement, une pièce forgée ni une potion (typesJamaisVoles).
function lotVolable(part) {
  const jamais = reglages().typesJamaisVoles;
  return Object.fromEntries(Object.entries(volPossible(part)).filter(([id]) => !jamais.includes(ficheRessource(id).type)));
}

function voler(part) {
  const vol = {};
  for (const [id, nombre] of Object.entries(lotVolable(part))) if (retirer(id, nombre)) vol[id] = nombre;
  if (Object.keys(vol).length) emettre('stock_pille', { vol, cause: 'attaque' });
  return vol;
}

// Les groupes d'un plan qui marchent encore (ni arrêtés par le joueur, ni déjà comptés).
function groupesEnMarche(plan) {
  return (plan.groupes || []).filter((groupe) => groupe.etat === 'marche');
}

// La force qui reste à l'attaque : celle des groupes encore en marche (toute la force pour un plan sans groupes).
export function forceRestante(plan) {
  if (!plan.groupes?.length) return plan.force;
  return groupesEnMarche(plan).reduce((total, groupe) => total + groupe.force, 0);
}

// ----- Ce qu'elle pillerait (retour P38 de Paulin) -----

// La part du stock non protégé que pillerait une attaque entière qui passe, en ligne (B12, clé attaques.volEnLigne),
// sans attaque en cours : pour expliquer le pillage avant la première nuit.
export function partDuPillage() {
  return reglages().volEnLigne;
}

// Ce que pillerait l'attaque en cours (ou seulement annoncée) si elle passait la défense en atteignant sa cible : les vrais
// chiffres du vol (volEnLigne, fois la part de la force ; la part protégée par la banque n'est jamais prise).
// idGroupe : ce seul groupe ; sinon, tous les groupes encore en marche. plan : un autre plan (l'annonce, avant qu'elle soit
// rangée). Renvoie { cible, nom, branche, part (0 à 1 du stock exposé), lot : { idRessource: nombre } }, ou null.
export function pillageEnCasDeDefaite(idGroupe = null, plan = attaqueEnCours() || attaqueAnnoncee()) {
  if (!plan) return null;
  const groupe = idGroupe ? (plan.groupes || []).find((candidat) => candidat.id === idGroupe) : null;
  const force = groupe ? groupe.force : forceRestante(plan);
  const part = reglages().volEnLigne * (plan.force > 0 ? force / plan.force : 1);
  return { cible: plan.cible ?? null, nom: nomDeLaCible(plan), branche: plan.branche, part, lot: lotVolable(part) };
}

// La même chose en une phrase (textes pillage.* de la guerre) : pour l'alerte, le compteur, la fenêtre d'un groupe.
export function texteDuPillage(idGroupe = null, plan = attaqueEnCours() || attaqueAnnoncee()) {
  const pillage = pillageEnCasDeDefaite(idGroupe, plan);
  if (!pillage) return '';
  const cle = `pillage.${idGroupe ? 'groupe' : 'attaque'}${Object.keys(pillage.lot).length ? '' : '.rien'}`;
  return texte(ZONE, cle, { cible: pillage.nom, lot: texteDuLot(pillage.lot), pourcent: Math.round(pillage.part * 100) });
}

// Le conseil donné après une attaque perdue : ce qui aiderait le plus la prochaine fois. { cle, variables } ou null.
function conseilDe(resultat) {
  if (resultat.issue === 'victoire') return null;
  if (!resultat.horsLigne && !resultat.groupes.some((groupe) => groupe.par === 'joueur')) return { cle: 'conseil.intercepter', variables: {} };
  if (niveauDuBatiment('remparts') <= 0) {
    return estDebloque('remparts') ? { cle: 'conseil.remparts', variables: {} } : { cle: 'conseil.remparts_plus_tard', variables: { n: niveauQuiDebloque('remparts') } };
  }
  if (!membresLibres().length) return { cle: 'conseil.heros', variables: {} };
  return { cle: 'conseil.defenses', variables: {} };
}

// Le rapport d'une nuit en trois lignes (A22) : groupes arrêtés, groupes passés, volé ou gagné.
function lignesDuRapport(resultat) {
  const total = resultat.groupes.length;
  const arretes = resultat.groupes.filter((groupe) => groupe.etat === 'arrete').length;
  const lot = resultat.issue === 'victoire' ? resultat.butin : resultat.vol;
  const fin = resultat.issue === 'victoire' ? `gagne${resultat.coffre ? '.coffre' : ''}` : 'vole';
  return [
    texte(ZONE, 'nuit.rapport.arretes', { n: arretes, total }),
    texte(ZONE, 'nuit.rapport.passes', { n: total - arretes, total }),
    texte(ZONE, `nuit.rapport.${fin}${Object.keys(lot).length ? '' : '.rien'}`, { lot: texteDuLot(lot) }),
  ];
}

// Résout une attaque : victoire si la défense de la branche atteint la force des groupes encore en marche (les défenses
// les arrêtent). Sinon ils passent, et volent leur part du stock exposé : volEnLigne (ou volHorsLigne, B12) fois leur part
// de la force de l'attaque. Le butin d'une victoire vient des groupes que les défenses ont arrêtés.
export function resoudreUneAttaque(plan, horsLigne = false) {
  const defense = defenseDeLaBranche(plan.branche, plan.faction);
  // Hors ligne, l'attaque prend le bas de la fourchette : l'absence n'est pas punie.
  const force = horsLigne ? Math.min(forceRestante(plan), Math.floor(defense * reglages().fourchette.min)) : forceRestante(plan);
  // Tant que les attaques doivent attendre (tutoriel), une nuit passée hors ligne ne coûte rien et ne compte pas.
  const epargnee = !attaquesPermises();
  const victoire = epargnee || defense >= force;
  nuits().vues = attaquesVues(plan.jour) + (epargnee ? 0 : 1);
  if (!epargnee && victoire) nuits().repoussees = nuitsRepoussees() + 1;
  const restants = groupesEnMarche(plan);
  for (const groupe of restants) {
    groupe.etat = victoire ? 'arrete' : 'arrive';
    groupe.par = victoire ? 'defenses' : null;
    if (!victoire && !horsLigne) emettre('groupe_arrive', { id: groupe.id });
  }
  const ennemisRestants = plan.groupes?.length ? restants.flatMap((groupe) => groupe.ennemis) : plan.ennemis;
  const butin = victoire && !epargnee ? encaisser(butinDesEnnemis(ennemisRestants)) : {};
  const part = plan.force > 0 ? force / plan.force : 1;
  const vol = victoire ? {} : voler((horsLigne ? reglages().volHorsLigne : reglages().volEnLigne) * part);
  const resultat = { ...plan, groupes: plan.groupes || [], forceTotale: plan.force, force, issue: victoire ? 'victoire' : 'defaite', defense, vol, butin, horsLigne };
  resultat.conseil = conseilDe(resultat);
  // Une nuit repoussée en ligne donne un petit coffre (contrat de la ville : donnerUnCoffre).
  if (victoire && !epargnee && !horsLigne && donnerUnCoffre(reglages().coffreDeNuitRepoussee)) resultat.coffre = reglages().coffreDeNuitRepoussee;
  resultat.lignes = lignesDuRapport(resultat);
  nuits().derniere = resultat;
  emettre('attaque_terminee', resultat);
  return resultat;
}

// Un groupe de l'attaque en cours est arrêté (par : 'joueur' après une interception gagnée ; qui : son pseudo dans une
// partie commune). Renvoie faux s'il ne marche pas.
export function arreterLeGroupe(idGroupe, par, qui = null) {
  const groupe = groupeEnMarche(idGroupe);
  if (!groupe) return false;
  groupe.etat = 'arrete';
  groupe.par = par;
  if (qui) groupe.parQui = qui;
  delete groupe.pris;
  emettre('groupe_arrete', { id: idGroupe, par, qui });
  return true;
}

function groupeEnMarche(idGroupe) {
  return groupesEnMarche(nuits().enCours?.plan || {}).find((candidat) => candidat.id === idGroupe) ?? null;
}

// Partie commune (décision F4) : un joueur commence l'interception de ce groupe ; il est marqué pour les autres. Renvoie
// la raison d'un refus (groupe : il ne marche plus ; combat : un autre joueur l'a déjà pris), ou null.
export function prendreLeGroupe(idGroupe, pseudo) {
  const groupe = groupeEnMarche(idGroupe);
  if (!groupe) return 'groupe';
  if (groupe.pris && groupe.pris !== pseudo) return 'combat';
  if (groupe.pris !== pseudo) {
    groupe.pris = pseudo;
    emettre('groupe_pris', { id: idGroupe, pseudo, pris: true });
  }
  return null;
}

// Son combat fini (ou perdu de vue), le groupe que ce joueur avait pris est relâché : il reprend sa marche.
export function lacherLeGroupe(idGroupe, pseudo) {
  const groupe = groupeEnMarche(idGroupe);
  if (!groupe?.pris || (pseudo && groupe.pris !== pseudo)) return false;
  delete groupe.pris;
  emettre('groupe_pris', { id: idGroupe, pseudo, pris: false });
  return true;
}

function variablesDuPlan(plan) {
  return { type: texte(ZONE, `type.attaque.${plan.origine || plan.type}`), faction: nomDeLaFaction(plan.faction), cible: nomDeLaCible(plan), pillage: texteDuPillage(null, plan) };
}

function annoncer(plan) {
  nuits().annoncee = plan;
  emettre('attaque_annoncee', { ...plan, secondes: Math.round(secondesAvantChangement()) });
  direLAnnonce(plan);
}

// Les messages d'une nuit : chez le meneur, et redits chez chaque suiveur (commun.js).
function direLAnnonce(plan) {
  afficherMessage(ZONE, 'attaque.annonce', variablesDuPlan(plan));
}

function direLeLancement(plan) {
  afficherMessage(ZONE, 'attaque.lancee', variablesDuPlan(plan));
}

function direLaFin(r) {
  if (r.issue === 'victoire') afficherMessage(ZONE, Object.keys(r.butin).length ? 'attaque.victoire' : 'attaque.victoire.vide', { lot: texteDuLot(r.butin) });
  else afficherMessage(ZONE, Object.keys(r.vol).length ? 'attaque.defaite' : 'attaque.defaite.vide', { faction: nomDeLaFaction(r.faction), lot: texteDuLot(r.vol) });
}

// Les secondes de jeu que l'attaque peut encore durer : jusqu'au matin, moins la marge (0 le jour venu).
function secondesAvantLeJour() {
  return estNuit() ? Math.max(0, secondesAvantChangement() - reglages().margeAvantLeJourSecondes) : 0;
}

function lancer() {
  const plan = nuits().annoncee || preparerUneAttaque(jourDeJeu());
  nuits().annoncee = null;
  if (!plan.groupes) plan.groupes = groupesDuPlan(plan.ennemis, plan.force);
  const duree = Math.max(1, Math.min(reglages().dureeSecondes, secondesAvantLeJour()));
  nuits().enCours = { plan, reste: duree, duree };
  emettre('attaque_lancee', { ...plan, duree });
  direLeLancement(plan);
}

function terminer() {
  const { plan } = nuits().enCours;
  nuits().enCours = null;
  direLaFin(resoudreUneAttaque(plan));
}

// L'attaque en cours avance ; pendant une interception (et tant que le joueur regarde son résultat), elle attend. Elle ne
// dure jamais au-delà de la nuit : son reste est tenu sous le temps avant le matin, pause comprise ; au matin, elle finit
// dès que le combat en cours est joué (sans attendre que le joueur ferme son résultat).
function avancerLAttaque(enCours, secondes) {
  const combat = combatEnCours();
  // Partie commune : un groupe pris par un joueur (son combat se joue sur son téléphone) fait attendre l'attaque aussi.
  const prise = groupesEnMarche(enCours.plan).some((groupe) => groupe.pris);
  const enPause = prise || (Boolean(combat?.options?.nuit) && (!combat.issue || secondesAvantLeJour() > 0));
  // Pendant la pause, rien ne bouge (les autres groupes attendent aussi) ; le matin venu, le reste est ramené au temps
  // qui reste, et l'attaque se termine dès que le combat est joué.
  if (enPause) return;
  enCours.reste = Math.min(enCours.reste - secondes, secondesAvantLeJour());
  if (enCours.reste <= 0 || !groupesEnMarche(enCours.plan).length) terminer();
}

// À chaque tic : annoncer avant la nuit, lancer peu après la tombée de la nuit, terminer après la durée.
function unTic(secondes) {
  const n = nuits();
  if (n.enCours) return avancerLAttaque(n.enCours, secondes);
  if (!attaquesPermises()) return;
  const jour = jourDeJeu();
  if (!estNuit() && !n.annoncee && secondesAvantChangement() <= preavisSecondes() && n.derniere?.jour !== jour) {
    annoncer(preparerUneAttaque(jour, n.prochaineImposee || {}));
    n.prochaineImposee = null;
  }
  const dansLaNuit = estNuit() ? secondesDepuisLaNuit() : -1;
  // Une nuit reprise trop tard (le jeu rouvert juste avant le matin) n'a pas d'attaque : elle serait trop courte pour être jouée.
  const tropTard = secondesAvantLeJour() < reglages().dureeMinimaleSecondes;
  if (estNuit() && n.derniere?.jour !== jour && dansLaNuit >= reglages().delaiDansLaNuitSecondes && !tropTard) lancer();
}

// Secondes écoulées depuis la tombée de la nuit (la nuit dure le reste de la journée). Gardées dans l'état (E18) : un
// rechargement pendant la nuit ne repart pas de zéro.
function secondesDepuisLaNuit() {
  return nuits().depuis ?? 0;
}

// Une attaque imposée pour la prochaine nuit (contre-attaque d'un camp rasé, mission 4).
export function imposerLaProchaineAttaque(options) {
  nuits().prochaineImposee = options;
}

export function derniereAttaque() {
  return nuits().derniere;
}

// Le nombre de nuits repoussées : les attaques gagnées, en ligne ou hors ligne (pas une nuit épargnée par le tutoriel).
export function nuitsRepoussees() {
  return nuits().repoussees ?? 0;
}

// Faux pour une partie d'avant ce compte : nuitsRepoussees() n'est alors qu'un minimum (voir migrer, etat.js).
export function nuitsRepousseesCompletes() {
  return !nuits().compteIncomplet;
}

export function attaqueEnCours() {
  return nuits().enCours?.plan || null;
}

export function attaqueAnnoncee() {
  return nuits().annoncee;
}

// Le bouclier (V1, mission A6) : l'attaque annoncée n'aura pas lieu, elle n'est plus montrée. Une attaque déjà lancée
// continue : elle se résout comme une nuit épargnée (attaquesPermises), gagnée sans butin.
export function annulerLAttaqueAnnoncee() {
  nuits().annoncee = null;
}

// Les groupes de l'attaque en cours : [{ id, ennemis, force, etat, par }] ; vide hors d'une attaque.
export function groupesDeLAttaque() {
  return nuits().enCours?.plan.groupes || [];
}

// Où en est l'attaque en cours, de 0 (elle commence) à 1 (elle se termine) ; null hors d'une attaque.
export function avancementDeLAttaque() {
  const enCours = nuits().enCours;
  return enCours ? Math.min(1, Math.max(0, 1 - enCours.reste / enCours.duree)) : null;
}

// La part de son trajet qu'a faite un groupe, de 0 (il part de sous la porte) à 1 (il a atteint sa cible) : les groupes se
// suivent (retardEntreGroupes entre deux départs), le dernier arrive à la fin de l'attaque. null hors d'une attaque.
export function avancementDuGroupe(idGroupe) {
  const avancement = avancementDeLAttaque();
  const groupes = groupesDeLAttaque();
  const rang = groupes.findIndex((groupe) => groupe.id === idGroupe);
  if (avancement === null || rang < 0) return null;
  const retard = reglages().groupes.retardEntreGroupes;
  const duree = 1 - retard * (groupes.length - 1);
  return Math.min(1, Math.max(0, (avancement - retard * rang) / duree));
}

// Une partie sauvegardée avant les groupes (phase 7) : son attaque en cours est résolue d'office au chargement, avec
// toute sa force, comme elle l'aurait été ; une attaque seulement annoncée reçoit ses groupes. Repasser ici ne change rien.
function reprendreLesAttaques() {
  if (!jeMene()) return; // chez un suiveur, le meneur s'en charge (partie commune, phase 9)
  const n = nuits();
  if (n.annoncee && !n.annoncee.groupes) n.annoncee.groupes = groupesDuPlan(n.annoncee.ennemis, n.annoncee.force);
  if (n.enCours && !n.enCours.plan.groupes) terminer();
}

// Ce téléphone prend la main en direct (partie commune) : le temps écoulé depuis la tombée de la nuit se relit sur
// l'horloge, comme si la nuit avait commencé ici.
function reprendreLaNuit({ passation }) {
  if (!passation || !jeMene()) return;
  nuits().depuis = estNuit() ? Math.max(0, lireDonnees('socle/noyau').cycle.nuitSecondes - secondesAvantChangement()) : 0;
}

export function brancherLesNuits(surChaqueTic) {
  brancherLesMessagesDeLaNuit({ annonce: direLAnnonce, lancement: direLeLancement, fin: direLaFin });
  ecouter('meneur_change', reprendreLaNuit);
  ecouter('partie_chargee', reprendreLesAttaques);
  surChaqueTic((secondes) => { nuits().depuis = estNuit() ? secondesDepuisLaNuit() + secondes : 0; unTic(secondes); });
}
