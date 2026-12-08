// Héros et bêtes de combat (document §3.4) : des fiches dans data/guerre (heros, betes), une rareté qui multiplie
// les statistiques, un niveau, trois emplacements d'équipement pour les héros.
// Le niveau (phase 7, mission Jorys 4) : un héros gagne de l'expérience à chaque combat et à chaque expédition réussie,
// et monte de niveau tout seul, jusqu'au niveau maximum de sa rareté. Le camp d'entraînement accélère : on y paie un
// niveau, jusqu'au plafond du camp, sans dépasser le maximum de la rareté.
// Recrutement (B7, mélange) : la taverne de la ville tire un héros au hasard, gratuitement (tirerUnHerosAuHasard, recruterHeros) ;
// les héros fixes arrivent par l'histoire (herosOfferts). Les bêtes s'adoptent à la ménagerie.
// L'équipement est une ressource du stock (B10 : fabriquée au forgeron, à l'alchimiste ou à l'armurerie, ou trouvée) ;
// l'armurerie fixe le rang qu'on peut porter, et fabrique les équipements dont la fiche a une clé fabrication.
// V1 (mission A3) : chaque niveau gagné donne un point que le joueur place (force, vitalité, agilité, esprit), un héros
// reçu en double gagne une étoile (accueillirUnHeros), et un héros porte une arme, un plastron et un casque.
// V3-JA4 : la salle d'armes (salleDArmes.js) porte les héros au niveau partagé : statistiquesDuHeros et membre lisent
// le niveau de combat, tout le reste (expérience, entraînement, points à placer) lit le niveau propre. Une bête gagne de
// l'expérience (même courbe, plafonnée par la ménagerie) et porte un objet (un équipement, une seule place).
// Événements émis : heros_recrute, heros_entraine, heros_niveau_gagne, heros_equipe, bete_adoptee, bete_niveau_gagne, point_place.

import { statistiquesDeLaBetePures, statistiquesDuHerosPures } from './simulation.js';
import { annoncerLArrivee, annoncerLaSalleDArmes, estPorte, meneurs, niveauDeCombat, niveauPartage } from './salleDArmes.js';
import { emettre, ecouter, jeMene, texte } from '../socle/noyau/noyau.js';
import { encaisser, listeDesRessources, payer, peutPayer, quantite, retirer } from '../socle/economie/economie.js';
import { afficherMessage } from '../socle/interface/interface.js';
import { ZONE, donnees, entrees, nouvelUid, partie, pointsVides } from './etat.js';
import { declarerTriche } from '../socle/interface/triches.js';
import { niveauDe, valeurDuNiveau } from './batiments.js';
import { imageDuCombattant, portraitDuCombattant } from './images.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { refusDuGeste } from './commun.js';

// Caractéristiques des héros et des bêtes (phase 6, D11 recommandation A) : force remplace attaque, agilité remplace
// vitesse ; troupes et commandement s'ajoutent (0 pour une bête). attaque et vitesse restent dans le résultat comme
// alias de force et d'agilité : le combat, les expéditions et les écrans déjà faits les lisent sous ces noms.
const ANCIENS_NOMS = { attaque: 'force', vitesse: 'agilite' };

function avecLesAlias(stats) {
  for (const [ancien, nom] of Object.entries(ANCIENS_NOMS)) stats[ancien] = stats[nom];
  return stats;
}

// ----- Fiches -----

export function ficheDuHeros(id) {
  const fiche = donnees().heros[id];
  if (!fiche || id.startsWith('_')) throw new Error(`héros inconnu : ${id}`);
  return fiche;
}

export function ficheDeLaBete(id) {
  const fiche = donnees().betes[id];
  if (!fiche || id.startsWith('_')) throw new Error(`bête inconnue : ${id}`);
  return fiche;
}

export function ficheDEquipement(id) {
  const fiche = donnees().equipements[id];
  return fiche && !id.startsWith('_') ? fiche : null;
}

// Les équipements dont la ressource existe déjà dans le stock (les autres attendent leur phase).
export function equipementsConnus() {
  const ressources = new Set(listeDesRessources().map((r) => r.id ?? r));
  return entrees(donnees().equipements).filter((fiche) => ressources.has(fiche.id));
}

// ----- Héros -----

export function listeDesHeros() {
  return partie().heros;
}

export function herosDe(uid) {
  return partie().heros.find((h) => h.uid === uid) || null;
}

// Le plafond du camp d'entraînement : le niveau jusqu'où l'on peut payer un entraînement.
export function niveauMaxDesHeros() {
  return valeurDuNiveau('camp_entrainement', niveauDe('camp_entrainement'));
}

// Vrai si le camp d'entraînement est rénové : on peut y payer un entraînement.
export function campDEntrainementOuvert() {
  return niveauDe('camp_entrainement') > 0;
}

// ----- Expérience (phase 7, mission Jorys 4 ; data/guerre, clé progression.experience) -----

function reglagesDeLExperience() {
  return donnees().progression.experience;
}

// Le niveau le plus haut qu'un héros de cette rareté peut atteindre, par l'expérience ou par l'entraînement.
export function niveauMaxDeLaRarete(rarete) {
  return reglagesDeLExperience().niveauMax[rarete];
}

// L'expérience qu'il faut pour passer du niveau donné au suivant.
export function experiencePourMonter(niveau) {
  const { seuilDeBase, croissanceDuSeuil } = reglagesDeLExperience();
  return Math.round(seuilDeBase * Math.pow(croissanceDuSeuil, niveau - 1));
}

// L'expérience que rapportent des ennemis battus (leurs ids, un par ennemi) : selon leur rang, plus pour un boss.
export function experienceDesEnnemis(ids) {
  const { parEnnemi, parRang, boss } = reglagesDeLExperience();
  return ids.reduce((total, id) => {
    const fiche = donnees().ennemis[id];
    return fiche ? total + Math.round((parEnnemi + parRang * fiche.rang) * (fiche.boss ? boss : 1)) : total;
  }, 0);
}

// L'expérience d'une expédition réussie : selon l'étape et le facteur de sa durée.
export function experienceDeLExpedition(numeroDEtape, facteurDeDuree) {
  return Math.round(reglagesDeLExperience().parEtapeDExpedition * numeroDEtape * facteurDeDuree);
}

// Donne de l'expérience à un héros ou à une bête. Il monte de niveau tout seul tant qu'il en a assez, jusqu'au maximum
// de sa rareté (une bête : jusqu'au niveau de la ménagerie). Renvoie le nombre de niveaux gagnés.
export function donnerDeLExperience(uid, points) {
  const heros = herosDe(uid);
  if (!heros) return donnerDeLExperienceALaBete(uid, points);
  if (!(points > 0)) return 0;
  const max = niveauMaxDeLaRarete(ficheDuHeros(heros.id).rarete);
  const partageAvant = niveauPartage();
  let gagnes = 0;
  heros.experience = (heros.experience || 0) + Math.round(points);
  while (heros.niveau < max && heros.experience >= experiencePourMonter(heros.niveau)) {
    heros.experience -= experiencePourMonter(heros.niveau);
    heros.niveau += 1;
    gagnes += 1;
  }
  if (heros.niveau >= max) heros.experience = 0;
  if (!gagnes) return 0;
  emettre('heros_niveau_gagne', { uid, id: heros.id, niveau: heros.niveau, gagnes });
  afficherMessage(ZONE, 'heros.niveau_gagne', { nom: texte(ZONE, `heros.${heros.id}.nom`), n: heros.niveau });
  annoncerLaSalleDArmes(partageAvant);
  return gagnes;
}

// Le niveau le plus haut d'une bête : celui de la ménagerie.
export function niveauMaxDesBetes() {
  return Math.max(1, niveauDe('menagerie'));
}

// Au plafond, la bête garde au plus de quoi passer le niveau suivant : il vient dès que la ménagerie monte.
function donnerDeLExperienceALaBete(uid, points) {
  const bete = beteDe(uid);
  if (!bete || !(points > 0)) return 0;
  const max = niveauMaxDesBetes();
  let gagnes = 0;
  bete.experience = (bete.experience || 0) + Math.round(points);
  while (bete.niveau < max && bete.experience >= experiencePourMonter(bete.niveau)) {
    bete.experience -= experiencePourMonter(bete.niveau);
    bete.niveau += 1;
    gagnes += 1;
  }
  bete.experience = Math.min(bete.experience, experiencePourMonter(bete.niveau));
  if (!gagnes) return 0;
  emettre('bete_niveau_gagne', { uid, id: bete.id, niveau: bete.niveau, gagnes });
  afficherMessage(ZONE, 'heros.niveau_gagne', { nom: texte(ZONE, `bete.${bete.id}.nom`), n: bete.niveau });
  return gagnes;
}

// ----- Points de niveau et étoiles (V1, mission A3 ; data/guerre, clés progression.points et progression.etoiles) -----

function reglagesDesPoints() {
  return donnees().progression.points;
}

function reglagesDesEtoiles() {
  return donnees().progression.etoiles;
}

// Les points placés, les étoiles et l'équipement s'ajoutent à la base : le calcul est dans simulation.js (pur), que le
// serveur fait aussi pour figer l'armée d'une attaque.
export function statistiquesDuHeros(uid) {
  const heros = herosDe(uid);
  return avecLesAlias(statistiquesDuHerosPures(donnees(), heros, niveauDeCombat(heros)));
}

// Ses statistiques à son niveau propre, sans la salle d'armes : ce que le serveur sait recalculer d'après la sauvegarde
// (la copie du royaume, voisins.js).
export function statistiquesPropresDuHeros(uid) {
  return avecLesAlias(statistiquesDuHerosPures(donnees(), herosDe(uid)));
}

export function etoilesDuHeros(uid) {
  return herosDe(uid)?.etoiles || 0;
}

export function etoilesMax() {
  return reglagesDesEtoiles().max;
}

// Les stats où l'on place un point, dans l'ordre de la fiche.
export function statsAPlacer() {
  return Object.keys(reglagesDesPoints());
}

function pointsPlaces(heros) {
  return Object.values(heros.points || {}).reduce((total, n) => total + n, 0);
}

// Un point par niveau gagné depuis le niveau 1, moins ceux déjà placés.
export function pointsAPlacer(uid) {
  const heros = herosDe(uid);
  return heros ? Math.max(0, heros.niveau - 1 - pointsPlaces(heros)) : 0;
}

function placerUnPointIci(uid, stat) {
  if (!pointsAPlacer(uid) || !statsAPlacer().includes(stat)) return false;
  const heros = herosDe(uid);
  heros.points = { ...pointsVides(), ...heros.points, [stat]: (heros.points?.[stat] || 0) + 1 };
  emettre('point_place', { uid, stat, reste: pointsAPlacer(uid) });
  return true;
}

// « Répartir pour moi » : chaque point va à la stat la plus en retard sur les poids de progression.repartition.
function repartirPourMoiIci(uid) {
  const poids = donnees().progression.repartition;
  let places = 0;
  while (pointsAPlacer(uid)) {
    const points = herosDe(uid).points || {};
    const stat = statsAPlacer().reduce((a, b) => ((points[b] || 0) / poids[b] < (points[a] || 0) / poids[a] ? b : a));
    if (!placerUnPointIci(uid, stat)) break;
    places += 1;
  }
  return places > 0;
}

// « Tout replacer » (gratuit) : tous les points reviennent à placer.
function toutReplacerIci(uid) {
  const heros = herosDe(uid);
  if (!heros || !pointsPlaces(heros)) return false;
  heros.points = pointsVides();
  emettre('point_place', { uid, stat: null, reste: pointsAPlacer(uid) });
  return true;
}

// Fait entrer un héros au royaume : 'nouveau' s'il n'y était pas ; sinon 'etoile' : il gagne une étoile, ou, s'il les
// a toutes, le royaume reçoit le lot d'or de progression.etoiles.lotAuMaximum.
function accueillirUnHerosIci(idDeFiche) {
  const present = partie().heros.find((h) => h.id === idDeFiche);
  if (!present) {
    recruterHerosIci(idDeFiche);
    return 'nouveau';
  }
  const nom = texte(ZONE, `heros.${idDeFiche}.nom`);
  const { max, lotAuMaximum } = reglagesDesEtoiles();
  if ((present.etoiles || 0) >= max) {
    encaisser(lotAuMaximum);
    afficherMessage(ZONE, 'heros.etoile_max', { nom });
    return 'etoile';
  }
  present.etoiles = (present.etoiles || 0) + 1;
  afficherMessage(ZONE, 'heros.etoile', { nom, n: present.etoiles, max });
  return 'etoile';
}

function equipementVide() {
  return Object.fromEntries(donnees().personnage.emplacements.map((emplacement) => [emplacement, null]));
}

// Ajoute un héros au royaume (recruté à la taverne, ou offert par l'histoire). Renvoie son uid.
function recruterHerosIci(idFiche) {
  const fiche = ficheDuHeros(idFiche);
  const heros = { uid: nouvelUid('h'), id: fiche.id, niveau: 1, experience: 0, points: pointsVides(), etoiles: 0, equipement: equipementVide() };
  partie().heros.push(heros);
  emettre('heros_recrute', { uid: heros.uid, id: fiche.id, rarete: fiche.rarete });
  annoncerLArrivee(heros);
  return heros.uid;
}

// Tire un héros au hasard selon les chances des raretés (B7 : gratuit). aleatoire : fonction 0 → 1.
export function tirerUnHerosAuHasard(aleatoire = Math.random) {
  const { raretes } = donnees();
  const candidats = entrees(donnees().heros).filter((fiche) => !fiche.fixe);
  const poids = candidats.map((fiche) => raretes[fiche.rarete].chance / candidats.filter((f) => f.rarete === fiche.rarete).length);
  let seuil = aleatoire() * poids.reduce((a, b) => a + b, 0);
  for (let i = 0; i < candidats.length; i++) {
    seuil -= poids[i];
    if (seuil <= 0) return candidats[i].id;
  }
  return candidats[candidats.length - 1].id;
}

export function coutDEntrainement(uid) {
  const { coutDEntrainement, croissanceDeLEntrainement } = donnees().progression;
  const facteur = Math.pow(croissanceDeLEntrainement, herosDe(uid).niveau - 1);
  return Object.fromEntries(Object.entries(coutDEntrainement).map(([id, n]) => [id, Math.round(n * facteur)]));
}

// Pourquoi on ne peut pas entraîner : 'rarete' (niveau maximum de sa rareté), 'niveau_max' (plafond du camp), 'cout', ou null.
export function raisonDeNePasEntrainer(uid) {
  const heros = herosDe(uid);
  if (heros.niveau >= niveauMaxDeLaRarete(ficheDuHeros(heros.id).rarete)) return 'rarete';
  if (heros.niveau >= niveauMaxDesHeros()) return 'niveau_max';
  if (!peutPayer(coutDEntrainement(uid))) return 'cout';
  return null;
}

function entrainerIci(uid) {
  if (raisonDeNePasEntrainer(uid)) return false;
  payer(coutDEntrainement(uid));
  const partageAvant = niveauPartage();
  herosDe(uid).niveau += 1;
  emettre('heros_entraine', { uid, niveau: herosDe(uid).niveau });
  annoncerLaSalleDArmes(partageAvant);
  return true;
}

// Pourquoi on ne peut pas porter cet équipement : 'inconnu', 'rang', 'stock', ou null.
export function raisonDeNePasEquiper(uid, idEquipement) {
  const fiche = ficheDEquipement(idEquipement);
  if (!fiche || !equipementsConnus().includes(fiche)) return 'inconnu';
  if (fiche.rang > valeurDuNiveau('armurerie', niveauDe('armurerie'))) return 'rang';
  if (quantite(idEquipement) < 1) return 'stock';
  return null;
}

// Retire l'équipement d'un emplacement et le rend au stock. Renvoie faux si le stock n'a plus de place.
function desequiperIci(uid, emplacement) {
  if (beteDe(uid)) return retirerLObjetDeLaBete(uid);
  const heros = herosDe(uid);
  const actuel = heros.equipement[emplacement];
  if (!actuel) return true;
  if (!encaisser({ [actuel]: 1 })[actuel]) return false;
  heros.equipement[emplacement] = null;
  emettre('heros_equipe', { uid, emplacement, idEquipement: null });
  return true;
}

// Prend un équipement du stock et le met dans son emplacement (l'ancien retourne au stock). Renvoie faux si impossible.
function equiperIci(uid, idEquipement) {
  if (raisonDeNePasEquiper(uid, idEquipement)) return false;
  if (beteDe(uid)) return donnerLObjetALaBete(uid, idEquipement);
  const { emplacement } = ficheDEquipement(idEquipement);
  if (!desequiperIci(uid, emplacement)) return false;
  retirer(idEquipement, 1);
  herosDe(uid).equipement[emplacement] = idEquipement;
  emettre('heros_equipe', { uid, emplacement, idEquipement });
  return true;
}

// ----- Équipements fabriqués à l'armurerie (fiche d'équipement avec une clé fabrication : { armurerie, cout }) -----

export function equipementsAFabriquer() {
  return equipementsConnus().filter((fiche) => fiche.fabrication);
}

// Pourquoi on ne peut pas fabriquer cet équipement : 'inconnu', 'armurerie' (niveau trop bas), 'cout', ou null.
export function raisonDeNePasFabriquerLEquipement(idEquipement) {
  const fiche = ficheDEquipement(idEquipement);
  if (!fiche?.fabrication || !equipementsConnus().includes(fiche)) return 'inconnu';
  if (niveauDe('armurerie') < fiche.fabrication.armurerie) return 'armurerie';
  if (!peutPayer(fiche.fabrication.cout)) return 'cout';
  return null;
}

// Paie le coût et pose l'équipement dans le stock. Renvoie faux si c'est impossible.
function fabriquerLEquipementIci(idEquipement) {
  if (raisonDeNePasFabriquerLEquipement(idEquipement)) return false;
  payer(ficheDEquipement(idEquipement).fabrication.cout);
  encaisser({ [idEquipement]: 1 });
  return true;
}

// ----- Bêtes -----

export function listeDesBetes() {
  return partie().betes;
}

// Toutes les bêtes que la ménagerie peut accueillir, même pas encore adoptées (album de socle/economie) : [{ id, nom, image, portrait }].
export function fichesDesBetes() {
  return entrees(donnees().betes).map((fiche) => ({ id: fiche.id, nom: texte(ZONE, `bete.${fiche.id}.nom`), image: imageDuCombattant('bete', fiche.id), portrait: portraitDuCombattant('bete', fiche.id) }));
}

export function beteDe(uid) {
  return partie().betes.find((b) => b.uid === uid) || null;
}

export function placesDeLaMenagerie() {
  return valeurDuNiveau('menagerie', niveauDe('menagerie'));
}

export function statistiquesDeLaBete(uid) {
  return avecLesAlias(statistiquesDeLaBetePures(donnees(), beteDe(uid)));
}

// L'objet d'une bête (V3-JA4) : un équipement du stock, quel que soit son emplacement, dans sa seule place. Il passe par
// les mêmes gestes que l'équipement d'un héros (equiper, desequiper) ; l'événement heros_equipe dit emplacement 'objet'.
const PLACE_DE_LA_BETE = 'objet';

function retirerLObjetDeLaBete(uid) {
  const bete = beteDe(uid);
  if (!bete.objet) return true;
  if (!encaisser({ [bete.objet]: 1 })[bete.objet]) return false;
  bete.objet = null;
  emettre('heros_equipe', { uid, emplacement: PLACE_DE_LA_BETE, idEquipement: null });
  return true;
}

function donnerLObjetALaBete(uid, idEquipement) {
  if (!retirerLObjetDeLaBete(uid)) return false;
  retirer(idEquipement, 1);
  beteDe(uid).objet = idEquipement;
  emettre('heros_equipe', { uid, emplacement: PLACE_DE_LA_BETE, idEquipement });
  return true;
}

// Pourquoi on ne peut pas adopter : 'menagerie' (niveau trop bas), 'places', 'cout', ou null.
export function raisonDeNePasAdopter(idBete) {
  const fiche = ficheDeLaBete(idBete);
  if (niveauDe('menagerie') < fiche.menagerieMin) return 'menagerie';
  if (partie().betes.length >= placesDeLaMenagerie()) return 'places';
  if (!peutPayer(fiche.cout)) return 'cout';
  return null;
}

function adopterIci(idBete) {
  if (raisonDeNePasAdopter(idBete)) return null;
  payer(ficheDeLaBete(idBete).cout);
  const bete = { uid: nouvelUid('b'), id: idBete, niveau: 1, experience: 0, objet: null };
  partie().betes.push(bete);
  emettre('bete_adoptee', { uid: bete.uid, id: idBete });
  return bete.uid;
}

// ----- Membres d'une équipe (héros et bêtes vus de la même façon : combats, expéditions, écrans d'équipe) -----

export function membre(uid) {
  const heros = herosDe(uid);
  if (heros) {
    const fiche = ficheDuHeros(heros.id);
    const niveauMax = niveauMaxDeLaRarete(fiche.rarete);
    return {
      uid, genre: 'heros', id: heros.id, nom: texte(ZONE, `heros.${heros.id}.nom`), image: imageDuCombattant('heros', heros.id), portrait: portraitDuCombattant('heros', heros.id), rarete: fiche.rarete,
      // niveau : celui auquel il combat ; niveauPropre : le sien, que l'expérience et l'entraînement font monter ; porte :
      // la salle d'armes le porte plus haut ; meneur : il est de ceux qui fixent le niveau partagé (V3-JA4).
      niveau: niveauDeCombat(heros), niveauPropre: heros.niveau, porte: estPorte(heros), meneur: meneurs().includes(uid),
      niveauMax, experience: heros.experience || 0, experienceRequise: heros.niveau >= niveauMax ? null : experiencePourMonter(heros.niveau),
      statistiques: statistiquesDuHeros(uid), etoiles: heros.etoiles || 0, points: { ...pointsVides(), ...heros.points }, pointsAPlacer: pointsAPlacer(uid), capacite: fiche.capacite, recharge: fiche.recharge, ultime: fiche.ultime,
    };
  }
  const bete = beteDe(uid);
  if (!bete) return null;
  const fiche = ficheDeLaBete(bete.id);
  return { uid, genre: 'bete', id: bete.id, nom: texte(ZONE, `bete.${bete.id}.nom`), image: imageDuCombattant('bete', bete.id), portrait: portraitDuCombattant('bete', bete.id), rarete: fiche.rarete,
    niveau: bete.niveau, niveauMax: niveauMaxDesBetes(), experience: bete.experience || 0, experienceRequise: bete.niveau >= niveauMaxDesBetes() ? null : experiencePourMonter(bete.niveau), objet: bete.objet || null,
    statistiques: statistiquesDeLaBete(uid), capacite: fiche.capacite, ultime: fiche.ultime };
}

export function listeDesMembres() {
  return [...partie().heros, ...partie().betes].map((m) => membre(m.uid));
}

// ----- Héros offerts par l'histoire -----

// Donne un héros fixe, une seule fois : par sa condition (plus bas), ou plus tôt par l'histoire (le mentor du tutoriel,
// mission Jorys 1). Renvoie son uid, ou null s'il a déjà été donné.
export function offrirLeHeros(idHeros) {
  if (partie().offerts.includes(idHeros)) return null;
  partie().offerts.push(idHeros);
  const uid = recruterHerosIci(idHeros);
  afficherMessage(ZONE, 'heros.arrive', { nom: texte(ZONE, `heros.${idHeros}.nom`) });
  return uid;
}

function offrirLesHeros() {
  if (!jeMene()) return; // chez un suiveur, le meneur les offre (partie commune, phase 9)
  for (const [idHeros, condition] of Object.entries(donnees().herosOfferts)) {
    if (idHeros.startsWith('_') || niveauDe(condition.batiment) < condition.niveau) continue;
    offrirLeHeros(idHeros);
  }
}

// Triche (?debug=1) : un niveau de plus à chaque héros, jusqu'au maximum de sa rareté.
function unNiveauDePlus() {
  for (const heros of partie().heros) donnerDeLExperience(heros.uid, experiencePourMonter(heros.niveau) - (heros.experience || 0));
}

export function brancherLesHeros() {
  ecouter('batiment_ameliore', offrirLesHeros);
  ecouter('partie_chargee', offrirLesHeros);
  declarerTriche(ZONE, 'triche.niveau', unNiveauDePlus);
}

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque geste passe par agir (socle/effets/gestes.js) : joué
// ici en solo et chez le meneur, envoyé au meneur chez un suiveur. -----

export function recruterHeros(...args) {
  return faireUnGeste('guerre.recruterHeros', ...args);
}
declarerUnGeste('guerre.recruterHeros', recruterHerosIci, { raison: refusDuGeste });

export function entrainer(...args) {
  return faireUnGeste('guerre.entrainer', ...args);
}
declarerUnGeste('guerre.entrainer', entrainerIci, { raison: refusDuGeste });

export function desequiper(...args) {
  return faireUnGeste('guerre.desequiper', ...args);
}
declarerUnGeste('guerre.desequiper', desequiperIci, { raison: refusDuGeste });

export function equiper(...args) {
  return faireUnGeste('guerre.equiper', ...args);
}
declarerUnGeste('guerre.equiper', equiperIci, { raison: refusDuGeste });

export function fabriquerLEquipement(...args) {
  return faireUnGeste('guerre.fabriquerLEquipement', ...args);
}
declarerUnGeste('guerre.fabriquerLEquipement', fabriquerLEquipementIci, { raison: refusDuGeste });

export function adopter(...args) {
  return faireUnGeste('guerre.adopter', ...args);
}
declarerUnGeste('guerre.adopter', adopterIci, { raison: refusDuGeste });

export function accueillirUnHeros(...args) {
  return faireUnGeste('guerre.accueillirUnHeros', ...args);
}
declarerUnGeste('guerre.accueillirUnHeros', accueillirUnHerosIci, { raison: refusDuGeste });

export function placerUnPoint(...args) {
  return faireUnGeste('guerre.placerUnPoint', ...args);
}
declarerUnGeste('guerre.placerUnPoint', placerUnPointIci, { raison: refusDuGeste });

export function repartirPourMoi(...args) {
  return faireUnGeste('guerre.repartirPourMoi', ...args);
}
declarerUnGeste('guerre.repartirPourMoi', repartirPourMoiIci, { raison: refusDuGeste });

export function toutReplacer(...args) {
  return faireUnGeste('guerre.toutReplacer', ...args);
}
declarerUnGeste('guerre.toutReplacer', toutReplacerIci, { raison: refusDuGeste });
