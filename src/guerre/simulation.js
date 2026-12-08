// La simulation du combat, pure (V2, mission M ; docs/conception/13-multijoueur.md) : aucun import, ni Phaser, ni page,
// ni état du jeu. Chaque fonction reçoit les données de la guerre (g : data/guerre/equilibrage.json) et ce qu'elle
// change. Le jeu la conduit depuis combat.js ; le serveur (serveur/cloudflare/attaques.js) rejoue avec elle un combat
// entre joueurs : même départ, même graine, mêmes gestes, donc même issue.
// V3-JA2 : le hasard d'un combat (coup critique, esquive, variation des dégâts : clé combat.hasard) sort de sa graine
// (c.graine, qui avance à chaque tirage) : deux combats de même départ, même graine et mêmes gestes ont la même issue.
// Un combat contre l'IA sans graine en tire une au premier coup.
// Les familles de l'équipe (familles.js) et les capacités des ennemis (capacitesEnnemies.js, V3 JA3) n'ont ici que leurs
// points d'appel.
// Un combat : { temps, equipe, ennemis, protection, protections, graine, issue, marque, options }. Une unité : { cote, cle, uid, vie, vieMax,
// attaque, defense, vitesse, attente, ligne, couloir, competence, ultime, recharge, rechargeMax, pretDepuis, jauge }.

import { appliquerLesFamilles, familleDeLaFiche } from './familles.js';
import { creerLesCapacitesEnnemies } from './capacitesEnnemies.js';

export const AVANT = 'avant';
export const ARRIERE = 'arriere';
export const LIGNES = [AVANT, ARRIERE];
export const COULOIRS = ['haut', 'milieu', 'bas'];

// ----- Le hasard à graine -----

// Un générateur pseudo-aléatoire (mulberry32) : la même graine rend la même suite de nombres entre 0 et 1.
const PAS_DE_LA_GRAINE = 0x6d2b79f5;

function nombreDeLaGraine(a) {
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function creerGenerateur(graine) {
  let a = (Number(graine) || 0) >>> 0;
  return () => {
    a = (a + PAS_DE_LA_GRAINE) >>> 0;
    return nombreDeLaGraine(a);
  };
}

// Le hasard d'un combat (V3-JA2) : le même générateur, dont l'état est la graine gardée dans le combat (c.graine). Elle
// avance à chaque tirage : un combat repris, copié ou rejoué continue la même suite. Sans graine (un combat contre
// l'IA), une graine est tirée ici.
export function hasardDuCombat(c) {
  if (!Number.isFinite(c.graine)) c.graine = Math.floor(Math.random() * 4294967296);
  return () => {
    c.graine = (c.graine + PAS_DE_LA_GRAINE) >>> 0;
    return nombreDeLaGraine(c.graine);
  };
}

// La graine du hasard d'un combat entre joueurs, tirée de celle de son départ (les premiers coups gardent leur suite).
export function graineDeJoute(graine) {
  return (((Number(graine) || 0) >>> 0) ^ 0x9e3779b9) >>> 0;
}

// La chance d'un coup critique (l'esprit de celui qui frappe) et d'une esquive (l'agilité de celui qui est visé),
// entre 0 et 1 : clé combat.hasard. Servent au combat et à la fiche d'un héros.
export function chanceDeCritiquePure(g, esprit) {
  const regle = g.combat.hasard?.critique;
  return regle ? Math.min(regle.max, regle.base + (esprit || 0) * regle.parEsprit) : 0;
}

export function chanceDEsquivePure(g, agilite) {
  const regle = g.combat.hasard?.esquive;
  return regle ? Math.min(regle.max, Math.max(0, (agilite || 0) - regle.seuil) * regle.parAgilite) : 0;
}

// ----- Statistiques d'un héros ou d'une bête -----

const STATISTIQUES = ['vie', 'force', 'defense', 'agilite', 'troupes', 'commandement', 'esprit'];
const NE_GRANDIT_PAS = ['agilite', 'esprit'];
const ANCIENS_NOMS = { attaque: 'force', vitesse: 'agilite' };

function valeurDeLaFiche(fiche, nom) {
  const ancien = Object.keys(ANCIENS_NOMS).find((cle) => ANCIENS_NOMS[cle] === nom);
  return fiche[nom] ?? (ancien ? fiche[ancien] : undefined) ?? 0;
}

// Statistique = base × rareté × (1 + parNiveau × (niveau − 1)) ; l'agilité et l'esprit ne grandissent pas.
export function statistiquesDeBasePures(g, fiche, niveau) {
  const facteur = g.raretes[fiche.rarete].multiplicateur * (1 + g.progression.parNiveau * (niveau - 1));
  const stats = {};
  for (const nom of STATISTIQUES) stats[nom] = NE_GRANDIT_PAS.includes(nom) ? valeurDeLaFiche(fiche, nom) : Math.round(valeurDeLaFiche(fiche, nom) * facteur);
  return stats;
}

const arrondi = (valeur) => Math.round(valeur * 100) / 100;

// Les statistiques d'un héros tel qu'il est dans la partie ({ id, niveau, etoiles, points: { stat: n }, equipement:
// { emplacement: id } }) : la base de sa fiche à son niveau, ses points placés, ses étoiles (bonusParEtoile chacune, sauf
// sur ce qui ne grandit pas), puis son équipement. Le jeu (heros.js) et le serveur font le même calcul.
// niveau (V3-JA4) : le niveau auquel il combat, quand la salle d'armes le porte plus haut que son niveau propre.
export function statistiquesDuHerosPures(g, heros, niveau = heros.niveau) {
  const stats = statistiquesDeBasePures(g, g.heros[heros.id], niveau);
  for (const [stat, n] of Object.entries(heros.points || {})) {
    for (const [nom, valeur] of Object.entries(g.progression.points[stat] || {})) stats[nom] = arrondi((stats[nom] ?? 0) + valeur * n);
  }
  const facteur = 1 + g.progression.etoiles.bonusParEtoile * (heros.etoiles || 0);
  for (const nom of STATISTIQUES) if (!NE_GRANDIT_PAS.includes(nom)) stats[nom] = Math.round(stats[nom] * facteur);
  return avecLEquipement(g, stats, Object.values(heros.equipement || {}));
}

function avecLEquipement(g, stats, idsDEquipement) {
  for (const idEquipement of idsDEquipement) {
    const fiche = idEquipement && !String(idEquipement).startsWith('_') ? g.equipements[idEquipement] : null;
    for (const [nom, valeur] of Object.entries(fiche?.bonus || {})) stats[ANCIENS_NOMS[nom] || nom] = arrondi((stats[ANCIENS_NOMS[nom] || nom] ?? 0) + valeur);
  }
  return stats;
}

// V3-JA4, la salle d'armes : le niveau partagé est celui du dernier des meneurs (g.salleDArmes.meneurs héros les plus
// hauts). niveaux : le niveau propre de chaque héros du royaume. 0 tant qu'il n'y a pas assez de héros.
export function niveauPartagePur(g, niveaux) {
  const { meneurs } = g.salleDArmes;
  return niveaux.length < meneurs ? 0 : [...niveaux].sort((a, b) => b - a)[meneurs - 1];
}

// V3-JA4 : une bête telle que la partie la garde ({ id, niveau, objet }) : la base de sa fiche à son niveau, puis son objet.
export function statistiquesDeLaBetePures(g, bete) {
  return avecLEquipement(g, statistiquesDeBasePures(g, g.betes[bete.id], Math.max(1, bete.niveau || 1)), [bete.objet]);
}

// Le plus haut que chaque statistique peut atteindre pour cette fiche à ce niveau : tous ses points placés sur elle,
// toutes ses étoiles, et le meilleur équipement dans chaque emplacement. Sert au serveur pour borner une armée.
export function statistiquesMaxPures(g, fiche, niveau) {
  const stats = statistiquesDeBasePures(g, fiche, niveau);
  const equipements = Object.entries(g.equipements).filter(([id]) => !id.startsWith('_')).map(([, e]) => e.bonus ?? {});
  const emplacements = g.personnage.emplacements.length;
  for (const nom of STATISTIQUES) {
    const parPoint = Math.max(0, ...Object.values(g.progression.points).map((effet) => effet[nom] ?? 0));
    stats[nom] += parPoint * Math.max(0, niveau - 1);
    if (!NE_GRANDIT_PAS.includes(nom)) stats[nom] = Math.round(stats[nom] * (1 + g.progression.etoiles.bonusParEtoile * g.progression.etoiles.max));
    stats[nom] += emplacements * Math.max(0, ...equipements.map((bonus) => bonus[nom] ?? bonus[Object.keys(ANCIENS_NOMS).find((a) => ANCIENS_NOMS[a] === nom)] ?? 0));
  }
  return stats;
}

// Force d'un membre = vie × poids + force × poids × agilité + défense × poids (clé force).
export function forcePure(g, stats) {
  const { vie, attaque, defense } = g.force;
  return Math.round((stats.vie || 0) * vie + (stats.force || 0) * attaque * (stats.agilite || 0) + (stats.defense || 0) * defense);
}

// ----- Les royaumes des autres : garnison, étoiles, part du stock -----

// La garnison qui défend une copie de cette force : la plus forte qu'elle atteint, renforcée de ce qui dépasse.
export function garnisonPure(g, force) {
  const { garnisons, facteurMin, facteurMax } = g.voisins;
  const valeur = Number(force) || 0;
  const garnison = [...garnisons].reverse().find((candidate) => candidate.force <= valeur) ?? garnisons[0];
  return { groupes: garnison.groupes, facteur: Math.min(facteurMax, Math.max(facteurMin, valeur / garnison.force)) };
}

// Les étoiles d'une victoire : 1, plus 1 si elle est rapide, plus 1 si l'équipe a perdu peu de combattants.
export function etoilesPures(g, temps, pertes) {
  const { tempsMax, pertesMax } = g.combat.etoiles;
  return 1 + Number(temps <= tempsMax) + Number(pertes <= pertesMax);
}

// La part du stock exposé que valent ces étoiles (0 à 3) : perteMax au plus.
export function partDesEtoilesPure(g, etoiles) {
  const { perteMax, partParEtoile } = g.voisins;
  return perteMax * (partParEtoile[Math.min(Math.max(0, Math.floor(etoiles) || 0), partParEtoile.length - 1)] ?? 0);
}

// ----- Les unités -----

export function delaiDuPremierCoup(g, vitesse, aleatoire) {
  return aleatoire() * g.combat.premierCoupMax / vitesse;
}

// L'unité d'un membre de l'équipe. membre : { uid, statistiques: { vie, attaque (ou force), defense, vitesse (ou agilite),
// esprit }, capacite, recharge, ultime }. modificateurs : { attaque, defense, vitesse } ; partDeVie : la vie de départ.
export function uniteDuMembrePure(g, membre, aleatoire, modificateurs = {}, partDeVie = 1) {
  const s = membre.statistiques;
  const vieMax = Math.round(s.vie * g.combat.vieEnCombat);
  const vitesse = (s.vitesse ?? s.agilite) * (modificateurs.vitesse ?? 1);
  return {
    cote: 'equipe', cle: membre.uid, uid: membre.uid, vieMax, vie: Math.max(1, Math.round(vieMax * partDeVie)),
    attaque: (s.attaque ?? s.force) * (modificateurs.attaque ?? 1), defense: s.defense * (modificateurs.defense ?? 1), vitesse,
    capacite: membre.capacite, rechargeDeFiche: membre.recharge, esprit: s.esprit || 0, ultime: membre.ultime, attente: delaiDuPremierCoup(g, vitesse, aleatoire),
  };
}

// L'unité d'un ennemi (fiche de la clé ennemis). renfort : { attaque, defense } ; vieDeLaSorte : la vie selon la sorte de combat.
export function uniteEnnemiePure(g, id, rang, aleatoire, renfort = {}, sorte = 'camp', vieDeLaSorte = g.combat.vieDesEnnemis[sorte] ?? 1) {
  const f = g.ennemis[id];
  if (!f || id.startsWith('_')) throw new Error(`ennemi inconnu : ${id}`);
  const vie = Math.round(f.vie * g.combat.vieEnCombat * vieDeLaSorte * (f.vieParSorte?.[sorte] ?? 1));
  return {
    cote: 'ennemi', cle: `ennemi${rang}`, id, vieMax: vie, vie, attaque: f.attaque * (renfort.attaque ?? 1), defense: f.defense * (renfort.defense ?? 1),
    vitesse: f.vitesse, butin: f.butin, attente: delaiDuPremierCoup(g, f.vitesse, aleatoire),
  };
}

function ficheDeCapacite(g, id) {
  return id && !id.startsWith('_') ? g.capacites[id] || null : null;
}

// Compétence à recharge et jauge d'ultime de chaque membre de l'équipe (pas pour un bataillon de troupes).
export function armerLUnitePure(g, unite) {
  const competence = ficheDeCapacite(g, unite.capacite);
  unite.competence = competence ? unite.capacite : null;
  unite.ultime = ficheDeCapacite(g, unite.ultime) ? unite.ultime : null;
  unite.rechargeMax = competence ? (unite.rechargeDeFiche ?? competence.recharge) / (1 + (unite.esprit || 0) * g.combat.rechargeParEsprit) : 0;
  unite.recharge = unite.rechargeMax * g.combat.rechargeAuDepart;
  unite.pretDepuis = 0;
  unite.jauge = 0;
}

export function allongerPure(unites, longueur) {
  for (const unite of unites) Object.assign(unite, { vieMax: Math.round(unite.vieMax * longueur), vie: Math.round(unite.vie * longueur) });
}

// ----- La formation -----

function resistance(g, unite) {
  const { attenuation, formation } = g.combat;
  const type = g.capacites[unite.capacite]?.type;
  const poids = formation.typesDerriere.includes(type) ? formation.poidsDerriere : 1;
  return (unite.vieMax * (attenuation + unite.defense) / attenuation) * poids;
}

// Ceux de devant d'abord (l'ordre de la scène et des cartes).
export function ordonnerPure(equipe) {
  equipe.sort((a, b) => Number(a.ligne === ARRIERE) - Number(b.ligne === ARRIERE));
}

// Pose la place de chaque combattant : la place gardée (placeGardee(uid) → { ligne, couloir } ou null), sinon la place
// par défaut (les plus résistants devant, au moins un ; chaque ligne remplit ses couloirs dans l'ordre des données).
export function placerLEquipePure(g, equipe, placeGardee = () => null) {
  const triee = [...equipe].sort((a, b) => resistance(g, b) - resistance(g, a));
  const devant = Math.max(1, Math.ceil(equipe.length * g.combat.formation.partDevant));
  const { ordre } = g.combat.couloirs;
  const remplis = { [AVANT]: 0, [ARRIERE]: 0 };
  triee.forEach((unite, rang) => {
    const gardee = placeGardee(unite.uid);
    unite.ligne = gardee?.ligne || (rang < devant ? AVANT : ARRIERE);
    unite.couloir = gardee?.couloir || ordre[remplis[unite.ligne]++ % ordre.length];
  });
  if (equipe.length && !equipe.some((u) => u.ligne === AVANT)) triee[0].ligne = AVANT;
  ordonnerPure(equipe);
}

export function placerLesEnnemisPurs(g, ennemis) {
  const { ordre, ennemisParLigne } = g.combat.couloirs;
  ennemis.forEach((unite, rang) => {
    unite.ligne = rang < ennemisParLigne ? AVANT : ARRIERE;
    unite.couloir = ordre[rang % ordre.length];
  });
}

// ----- Le déroulement -----

const enVie = (unites) => unites.filter((u) => u.vie > 0);

// La simulation d'un combat c. signaler(nom, donnees) : les événements du combat ; contre(source, cible) : le
// multiplicateur du triangle des troupes ; dureeMax : au-delà, l'équipe se retire ; finir(issue) : appelé une fois,
// quand le combat a son issue (il doit poser c.issue). Rend les gestes du combat.
export function creerSimulation(g, c, { signaler = () => {}, contre = () => 1, dureeMax, finir }) {
  const regles = g.combat;
  const tirage = hasardDuCombat(c);
  appliquerLesFamilles(g, c);
  const ennemies = creerLesCapacitesEnnemies(g, c, signaler);

  function degats(attaque, defense) {
    return Math.max(1, Math.round((attaque * regles.attenuation) / (regles.attenuation + defense)));
  }

  // Les protections en cours (E8) : la plus forte compte, une plus faible lancée après ne l'écrase pas et prend le
  // relais quand la forte s'arrête. c.protection reste la protection qui compte (pour l'écran), ou null.
  function protectionActive() {
    const actives = (c.protections || (c.protection ? [c.protection] : [])).filter((p) => p.jusqua > c.temps);
    c.protections = actives;
    c.protection = actives.reduce((forte, p) => (!forte || p.facteur > forte.facteur ? p : forte), null);
    return c.protection ? c.protection.facteur : 0;
  }

  function proteger(facteur, duree) {
    c.protections = [...(c.protections || (c.protection ? [c.protection] : [])), { facteur, jusqua: c.temps + duree }];
    protectionActive();
  }

  // Le hasard d'un coup (clé combat.hasard), tiré de la graine du combat : { esquive } ou { facteur, critique }.
  // Un coup simple peut être esquivé (l'agilité de la cible) ; une capacité touche toujours. Tout coup peut être
  // critique (l'esprit de celui qui frappe) et varie un peu.
  function hasardDuCoup(source, cible, coupSimple) {
    const hasard = regles.hasard;
    if (!hasard) return { facteur: 1, critique: false };
    if (coupSimple && tirage() < chanceDEsquivePure(g, cible.vitesse)) return { esquive: true };
    const critique = tirage() < chanceDeCritiquePure(g, source.esprit);
    return { facteur: (1 + (tirage() * 2 - 1) * hasard.variation) * (critique ? hasard.critique.degats : 1), critique };
  }

  // La jauge d'ultime d'un membre de l'équipe gagne des points ; ultime_pret quand elle se remplit.
  function remplirLaJauge(unite, points) {
    if (!unite.ultime || unite.vie <= 0) return;
    const { jauge } = regles.ultime;
    const avant = unite.jauge;
    unite.jauge = Math.min(jauge, unite.jauge + points);
    if (avant < jauge && unite.jauge >= jauge) signaler('ultime_pret', { uid: unite.uid, ultime: unite.ultime });
  }

  // coupSimple : un coup ordinaire (pas une capacité) remplit les jauges d'ultime.
  function frapper(source, cible, multiplicateur = 1, coupSimple = false) {
    const { parCoupPorte, parCoupRecu } = regles.ultime;
    const coup = hasardDuCoup(source, cible, coupSimple);
    if (coup.esquive) {
      signaler('coup_esquive', { source: source.cle, cible: cible.cle, cote: cible.cote });
      if (source.cote === 'equipe') remplirLaJauge(source, parCoupPorte);
      return;
    }
    const facteur = ennemies.avantLeCoup(source, cible);
    let valeur = degats(source.attaque * multiplicateur * contre(source, cible) * coup.facteur, cible.defense);
    if (cible.cote === 'equipe') valeur = Math.max(1, Math.round(valeur * (1 - protectionActive())));
    valeur = Math.round(valeur * facteur);
    cible.vie = Math.max(0, cible.vie - valeur);
    if (cible.vie <= 0 && cible.cote === 'equipe' && cible.tombeA === undefined) cible.tombeA = c.temps;
    signaler('coup_porte', { source: source.cle, cible: cible.cle, cote: cible.cote, degats: valeur, critique: coup.critique });
    ennemies.apresLeCoup(source, cible);
    if (!coupSimple) return;
    if (source.cote === 'equipe') remplirLaJauge(source, parCoupPorte);
    if (cible.cote === 'equipe') remplirLaJauge(cible, parCoupRecu);
  }

  // L'ordre où une unité choisit sa cible : son couloir d'abord (la ligne avant puis l'arrière), puis le couloir voisin,
  // puis le plus loin. À égalité, l'ordre de la formation.
  function rangDeCible(source, cible) {
    const ecart = Math.abs(COULOIRS.indexOf(source.couloir) - COULOIRS.indexOf(cible.couloir));
    return ecart * LIGNES.length + Number(cible.ligne === ARRIERE);
  }

  // Les cibles encore debout d'une unité, dans l'ordre où elle les frappe. La cible marquée passe devant pour notre équipe.
  function adversaires(unite) {
    const enFace = enVie(unite.cote === 'equipe' ? c.ennemis : c.equipe);
    const marque = unite.cote === 'equipe' ? c.marque : null;
    return enFace.sort((a, b) => Number(b.cle === marque) - Number(a.cle === marque) || rangDeCible(unite, a) - rangDeCible(unite, b));
  }

  function appliquer(unite, capacite) {
    const cibles = enVie(c.ennemis);
    const premiere = adversaires(unite)[0];
    if (capacite.type === 'degats' && premiere) frapper(unite, premiere, capacite.puissance);
    if (capacite.type === 'zone') for (const cible of cibles) frapper(unite, cible, capacite.puissance);
    if (capacite.type === 'soin') for (const u of enVie(c.equipe)) u.vie = Math.min(u.vieMax, Math.round(u.vie + u.vieMax * capacite.puissance));
    if (capacite.type === 'protection') proteger(capacite.puissance, capacite.duree);
  }

  function membreDuCombat(uid) {
    const unite = c.equipe.find((u) => u.uid === uid);
    return unite && !c.issue && !c.enPreparation && unite.vie > 0 ? unite : null;
  }

  function competencePrete(unite) {
    return Boolean(unite.competence) && unite.recharge <= 0 && unite.vie > 0;
  }

  function ultimePret(unite) {
    return Boolean(unite.ultime) && unite.jauge >= regles.ultime.jauge && unite.vie > 0;
  }

  function verifierLaFin() {
    if (c.issue) return;
    if (!enVie(c.ennemis).length) finir('victoire');
    else if (!enVie(c.equipe).length) finir('defaite');
    else if (c.temps >= dureeMax) finir('fuite');
  }

  // Lance la compétence d'un membre de l'équipe ; elle revient après sa recharge.
  function lancerCapacite(uid) {
    const unite = membreDuCombat(uid);
    if (!unite || !competencePrete(unite)) return false;
    const capacite = ficheDeCapacite(g, unite.competence);
    unite.recharge = unite.rechargeMax;
    unite.pretDepuis = 0;
    appliquer(unite, capacite);
    signaler('capacite_lancee', { uid, capacite: capacite.id });
    signaler('competence_lancee', { heros: uid, capacite: capacite.id });
    verifierLaFin();
    return true;
  }

  // Lance l'ultime d'un membre de l'équipe, quand sa jauge est pleine ; elle repart de zéro.
  function lancerUltime(uid) {
    const unite = membreDuCombat(uid);
    if (!unite || !ultimePret(unite)) return false;
    const capacite = ficheDeCapacite(g, unite.ultime);
    unite.jauge = 0;
    appliquer(unite, capacite);
    signaler('ultime_lance', { uid, capacite: capacite.id });
    verifierLaFin();
    return true;
  }

  // Auto : l'ultime dès que la jauge est pleine ; la compétence retardAuto secondes après qu'elle est prête (tout de
  // suite dans une démonstration de l'apprentissage).
  function jouerTouSeul() {
    const retard = c.options.auto ? 0 : regles.retardAuto;
    for (const unite of c.equipe) {
      if (c.issue) return;
      if (ultimePret(unite)) lancerUltime(unite.uid);
      if (!c.issue && competencePrete(unite) && unite.pretDepuis >= retard) lancerCapacite(unite.uid);
    }
  }

  function rechargerLesCompetences(secondes) {
    for (const unite of c.equipe) {
      if (!unite.competence) continue;
      if (unite.recharge <= 0) { unite.pretDepuis += secondes; continue; }
      unite.recharge = Math.max(0, unite.recharge - secondes);
      if (unite.recharge <= 0 && unite.vie > 0) signaler('competence_prete', { uid: unite.uid, capacite: unite.competence });
    }
  }

  // Le combat avance de secondes : chacun frappe quand son attente est écoulée.
  function avancer(secondes, auto) {
    c.temps += secondes;
    rechargerLesCompetences(secondes);
    if (auto) jouerTouSeul();
    for (const unite of [...c.equipe, ...c.ennemis]) {
      if (c.issue) return;
      if (unite.vie <= 0) continue;
      unite.attente -= secondes;
      while (unite.attente <= 0 && !c.issue) {
        const cible = adversaires(unite)[0];
        if (!cible) break;
        frapper(unite, cible, 1, true);
        unite.attente += 1 / unite.vitesse;
        verifierLaFin();
      }
    }
    verifierLaFin();
  }

  return { avancer, lancerCapacite, lancerUltime, verifierLaFin, competencePrete, ultimePret };
}

// ----- Le combat entre joueurs : préparé et rejoué à l'identique des deux côtés -----

const SORTE_DE_JOUTE = 'voisin';

// Le pas fixe d'un combat entre joueurs, en secondes : le jeu et le serveur avancent du même pas.
export function pasDeJoute(g) {
  return g.combat.pasDuPasser;
}

// Le combat d'un départ figé par le serveur : { graine, armee: [{ uid, statistiques, capacite, recharge, ultime }],
// groupes: [{ id, nombre }], facteur }. Les premiers coups sont tirés de la graine, dans l'ordre : l'armée, puis la
// garnison ; le hasard des coups (critique, esquive, variation) sort de la même graine (graineDeJoute).
export function preparerLaJoute(g, depart) {
  const aleatoire = creerGenerateur(depart.graine);
  const equipe = depart.armee.map((membre, rang) => ({ ...uniteDuMembrePure(g, membre, aleatoire), rang, famille: familleDeLaFiche(g, membre.genre, membre.id) }));
  const vieDesEnnemis = (g.combat.vieDesEnnemis[SORTE_DE_JOUTE] ?? 1) * depart.facteur;
  const renfort = { attaque: depart.facteur, defense: depart.facteur };
  const ennemis = depart.groupes.flatMap(({ id, nombre }) => Array.from({ length: nombre }, () => id)).map((id, rang) => uniteEnnemiePure(g, id, rang, aleatoire, renfort, SORTE_DE_JOUTE, vieDesEnnemis));
  equipe.forEach((unite) => armerLUnitePure(g, unite));
  allongerPure([...equipe, ...ennemis], g.combat.longueur?.[SORTE_DE_JOUTE] ?? 1);
  placerLEquipePure(g, equipe);
  placerLesEnnemisPurs(g, ennemis);
  return { temps: 0, equipe, ennemis, protection: null, graine: graineDeJoute(depart.graine), issue: null, marque: null, options: {} };
}

export function dureeMaxDeJoute(g) {
  return g.combat.dureeMax * (g.combat.longueur?.[SORTE_DE_JOUTE] ?? 1);
}

// Pose les places choisies ({ cle: [ligne, couloir] }) : l'armée reprend l'ordre du départ, puis ceux de devant d'abord.
export function poserLesPlaces(c, places) {
  for (const unite of c.equipe) {
    const [ligne, couloir] = Array.isArray(places?.[unite.cle]) ? places[unite.cle] : [];
    if (LIGNES.includes(ligne) && COULOIRS.includes(couloir)) Object.assign(unite, { ligne, couloir });
  }
  c.equipe.sort((a, b) => a.rang - b.rang);
  ordonnerPure(c.equipe);
}

// Rejoue un combat entre joueurs. gestes : { places, gestes: [[pas, sorte, cible]] } dans l'ordre des pas ; sortes : « c »
// (compétence d'un uid), « u » (ultime d'un uid), « m » (marquer un ennemi), « a » (Auto : cible vraie ou fausse), « f »
// (fuir). Un geste impossible est ignoré. Rend { issue, temps, pertes, etoiles, pas }.
export function rejouerLaJoute(g, depart, gestes) {
  const c = preparerLaJoute(g, depart);
  poserLesPlaces(c, gestes?.places);
  const sim = creerSimulation(g, c, { dureeMax: dureeMaxDeJoute(g), finir: (issue) => { c.issue = issue; } });
  const pas = pasDeJoute(g);
  const file = [...(Array.isArray(gestes?.gestes) ? gestes.gestes : [])];
  const limite = Math.ceil(dureeMaxDeJoute(g) / pas) + 2;
  let auto = false;
  let fait = 0;
  while (!c.issue && fait <= limite) {
    while (file.length && file[0][0] <= fait && !c.issue) {
      const [, sorte, cible] = file.shift();
      if (sorte === 'c') sim.lancerCapacite(cible);
      else if (sorte === 'u') sim.lancerUltime(cible);
      else if (sorte === 'm') { if (c.ennemis.some((u) => u.cle === cible && u.vie > 0)) c.marque = c.marque === cible ? null : cible; }
      else if (sorte === 'a') auto = Boolean(cible);
      else if (sorte === 'f') c.issue = 'fuite';
    }
    if (c.issue) break;
    sim.avancer(pas, auto);
    fait += 1;
  }
  if (!c.issue) c.issue = 'fuite';
  const pertes = c.equipe.filter((u) => u.vie <= 0).length;
  return { issue: c.issue, temps: c.temps, pertes, etoiles: c.issue === 'victoire' ? etoilesPures(g, c.temps, pertes) : 0, pas: fait };
}
