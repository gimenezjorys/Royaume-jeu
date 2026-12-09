// Écrans d'équipe (document §8.1, phase 3 ; phase 7, mission Jorys 4 : la carte complète d'un héros) :
// - l'équipe : ses places (1 à 4), puis tous les héros et bêtes du royaume (niveau, barre d'expérience, caractéristiques),
//   avec « Ajouter » ou « Retirer » ; dessous, ce qui manque encore aux héros (un bâtiment pas rénové : la guerre dit ce
//   qu'il faut, ceQuiManqueAuxHeros), à la place d'une liste vide ;
// - la carte d'un membre : portrait, rareté, niveau, expérience, toutes ses caractéristiques, sa capacité, un bouton
//   « Entraîner » si le camp existe, l'équipement d'un héros (un bouton « Équiper » par emplacement, qui montre ce que
//   le stock propose pour cet emplacement), et une potion à lui donner ou à reprendre ;
// - V1 (mission A3, zone prêtée à Jorys A) : ses étoiles, ses points de niveau à placer (un bouton + par stat,
//   « Répartir pour moi », « Tout replacer ») et ses trois emplacements (arme, plastron, casque).
// - V3 (mission JA3, zone prêtée à Jorys A) : la famille de chaque membre (une pastille) et, sous les places, les bonus
//   des familles réunies dans l'équipe, écrits en clair ; ils changent dès qu'on ajoute ou retire un membre.
// Les héros, bêtes et équipements viennent de la guerre (docs/contrats.md) ; les potions sont les ressources
// de type potion de l'économie. L'écran de l'équipe s'ouvre par le bouton « Héros » du bas.

import { ecouter, formatDeLaLangue, lireDonnees, texte } from '../noyau/noyau.js';
import { ficheRessource, listeDesRessources, nomDeRessource, quantite } from '../economie/economie.js';
import {
  campDEntrainementOuvert, ceQuiManqueAuxHeros, coutDEntrainement, desequiper, donnerPotion, entrainer, equipementsConnus, equiper, herosDe,
  listeDesMembres, membre, membresOccupes, niveauMaxDesHeros, potionDe, raisonDeNePasEntrainer, raisonDeNePasEquiper, reprendrePotion,
  etoilesMax, placerUnPoint, repartirPourMoi, statsAPlacer, toutReplacer,
  blessureDe, bonusDesFamillesDe, familleDuMembre, pastilleDeFamille, texteDesFamilles,
} from '../../guerre/guerre.js';
import { imageDe } from '../effets/effets.js';
import { metierDuHeros, posteDuHeros } from '../../ville/ville.js';
import { nomDuBatiment } from './domaines.js';
import { bonusDuHeros } from './infos.js';
import { creer } from './elements.js';
import { ajouterALEquipe, equipeChoisie, estDansLEquipe, retirerDeLEquipe, tailleMaxDeLEquipe } from './equipe.js';
import { PANNEAU_DE_L_EQUIPE, PANNEAU_DU_MEMBRE } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau, panneauOuvert } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const GUERRE = 'guerre';
// Les caractéristiques d'un membre, dans l'ordre de la carte ; troupes et commandement ne se montrent que s'il en a.
const STATISTIQUES = ['vie', 'force', 'defense', 'agilite', 'esprit', 'troupes', 'commandement'];
const SEULEMENT_SI_POSITIVE = ['troupes', 'commandement', 'esprit'];
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

// V4-J6 : un seul bouton doré, le geste principal de la fiche (Entraîner) ; les autres en parchemin.
const PRINCIPAUX = new Set(['membre-entrainer']);

function bouton(classe, contenu, signal, auTap) {
  const sorte = PRINCIPAUX.has(classe) ? '' : '.secondaire';
  const element = creer(`button.bouton${sorte}.fenetre-bouton.${classe}`, { type: 'button', texte: contenu });
  surTap(element, auTap, signal);
  return element;
}

function nombre(valeur) {
  return (Math.round(valeur * 10) / 10).toLocaleString(formatDeLaLangue());
}

function statistiquesAMontrer(statistiques) {
  return STATISTIQUES.filter((id) => !SEULEMENT_SI_POSITIVE.includes(id) || statistiques[id] > 0);
}

function texteDesStatistiques(statistiques) {
  return statistiquesAMontrer(statistiques).map((id) => texte(ZONE, 'heros.stat', { nom: texte(GUERRE, `statistique.${id}.nom`), n: nombre(statistiques[id]) })).join(' · ');
}

function texteDuCout(cout) {
  return Object.entries(cout).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// « Héros · Rare · niveau 2 », ou « Bête · Commun · niveau 1 » ; « (salle d'armes) » quand elle le porte plus haut que
// son niveau propre (V3-JA4).
function sousTitre(m) {
  const titre = texte(ZONE, m.genre === 'heros' ? 'equipe.heros' : 'equipe.bete', { rarete: texte(GUERRE, `rarete.${m.rarete}`), n: m.niveau });
  return m.porte ? `${titre} ${texte(ZONE, 'equipe.salle_d_armes')}` : titre;
}

// La barre d'expérience d'un héros : ce qu'il a gagné depuis son dernier niveau, sur ce qu'il faut pour le suivant.
// Une bête a la sienne aussi (V3-JA4 : elle grandit par l'expérience, jusqu'au niveau de la ménagerie).
function barreDExperience(m) {
  if (m.experience === undefined) return null;
  const auMax = !m.experienceRequise;
  const part = auMax ? 1 : Math.min(1, m.experience / m.experienceRequise);
  return creer('div.equipe-experience', {}, [
    creer('div.equipe-experience-barre', {}, [creer('div.equipe-experience-plein', { style: `width: ${Math.round(part * 100)}%` })]),
    creer('span.equipe-experience-texte', { texte: auMax ? texte(ZONE, 'equipe.experience.max') : texte(ZONE, 'equipe.experience', { n: m.experience, max: m.experienceRequise }) }),
  ]);
}

// ----- Écran de l'équipe -----

function placeDeLEquipe(uid, signal, rafraichir) {
  if (!uid) return creer('li.fenetre-vide.equipe-place.vide', { texte: texte(ZONE, 'equipe.place_vide') });
  const m = membre(uid);
  return creer('li.fenetre-carte.equipe-place', { 'data-uid': uid }, [
    creer('img.equipe-place-image', { src: adresse(m.image), alt: '' }),
    creer('span.equipe-place-nom', { texte: m.nom }),
    pastilleDeFamille(familleDuMembre(uid)),
    bouton('equipe-retirer', texte(ZONE, 'equipe.retirer'), signal, () => { retirerDeLEquipe(uid); rafraichir(); }),
  ]);
}

function carteDuMembre(m, occupes, signal, rafraichir) {
  const dedans = estDansLEquipe(m.uid);
  const pleine = equipeChoisie().length >= tailleMaxDeLEquipe();
  const choisir = bouton('equipe-choisir', texte(ZONE, dedans ? 'equipe.retirer' : 'equipe.ajouter'), signal, () => {
    if (dedans) retirerDeLEquipe(m.uid); else ajouterALEquipe(m.uid);
    rafraichir();
  });
  choisir.disabled = !dedans && pleine;
  const potion = potionDe(m.uid);
  return creer(`li.fenetre-carte.equipe-membre${dedans ? '.choisi.choisie' : ''}`, { 'data-uid': m.uid }, [
    creer('img.equipe-image', { src: adresse(m.image), alt: '' }),
    creer('div.equipe-infos', {}, [
      creer('p.equipe-nom', { texte: m.nom }),
      creer('p.equipe-sous-titre', { texte: sousTitre(m) }, [pastilleDeFamille(familleDuMembre(m.uid))]),
      barreDExperience(m),
      creer('p.equipe-stats', { texte: texteDesStatistiques(m.statistiques) }),
      occupes.has(m.uid) ? creer('p.equipe-occupe', { texte: texteDeLOccupation(m.uid) }) : null,
      potion ? creer('p.equipe-potion', { texte: texte(ZONE, 'equipe.potion_donnee', { nom: nomDeRessource(potion) }) }) : null,
      creer('div.equipe-actions', {}, [choisir, bouton('equipe-details', texte(ZONE, 'equipe.details'), signal, () => ouvrirPanneau(PANNEAU_DU_MEMBRE, { uid: m.uid }))]),
    ]),
  ]);
}

// Ce qui manque encore aux héros : une ligne par bâtiment pas rénové (taverne, camp, armurerie, porte), dite par la
// guerre. Sans aucun héros ni bête, ce bloc remplace la liste vide.
function blocDeCeQuiManque(aDesMembres) {
  const lignes = ceQuiManqueAuxHeros();
  if (!lignes.length) return aDesMembres ? [] : [creer('p.fenetre-vide.equipe-vide', { texte: texte(ZONE, 'equipe.vide') })];
  return [
    creer('p.equipe-manque-titre', { texte: texte(ZONE, aDesMembres ? 'equipe.manque.suite' : 'equipe.manque.debut') }),
    creer('ul.equipe-manque', {}, lignes.map((ligne) => creer('li', { 'data-batiment': ligne.id, texte: texte(GUERRE, ligne.cle, ligne.variables) }))),
  ];
}

function remplirLEquipe(corps, signal) {
  const rafraichir = () => remplirLEquipe(corps, signal);
  const membres = listeDesMembres();
  const choisis = equipeChoisie();
  const places = Array.from({ length: tailleMaxDeLEquipe() }, (_, i) => choisis[i] ?? null);
  const occupes = membresOccupes();
  corps.replaceChildren(...[
    creer('p.equipe-compte', { texte: texte(ZONE, 'equipe.compte', { n: choisis.length, max: tailleMaxDeLEquipe() }) }),
    creer('ul.equipe-places', {}, places.map((uid) => placeDeLEquipe(uid, signal, rafraichir))),
    creer('p.equipe-familles', { texte: texteDesFamilles(bonusDesFamillesDe(choisis)) }),
    creer('p.equipe-explication', { texte: texte(ZONE, 'equipe.explication') }),
    membres.length ? creer('ul.equipe-liste', {}, membres.map((m) => carteDuMembre(m, occupes, signal, rafraichir))) : null,
    ...blocDeCeQuiManque(membres.length > 0),
  ].filter(Boolean));
}

function monterLEquipe(parametres, signal) {
  const corps = creer('div.equipe-corps');
  remplirLEquipe(corps, signal);
  // La carte d'un membre se pose sur cet écran ; quand elle se ferme, le niveau, l'équipement ou la potion a pu changer.
  signal.addEventListener('abort', ecouter('fenetre_fermee', ({ nom }) => { if (nom === PANNEAU_DU_MEMBRE) remplirLEquipe(corps, signal); }));
  return creer('section.equipe', {}, [
    creer('h2.equipe-titre.fenetre-titre', { texte: texte(ZONE, 'equipe.titre') }),
    corps,
  ]);
}

// ----- Carte d'un membre -----

function texteDuBonus(bonus) {
  return Object.entries(bonus).map(([id, n]) => texte(ZONE, 'equipe.bonus', { nom: texte(GUERRE, `statistique.${id}.nom`), n: nombre(n) })).join(', ');
}

// Les caractéristiques, une case par nombre.
function blocDesStatistiques(statistiques) {
  return creer('ul.membre-statistiques', {}, statistiquesAMontrer(statistiques).map((id) => creer('li.fenetre-carte.membre-statistique', { 'data-statistique': id }, [
    creer('span.membre-statistique-nom', { texte: texte(GUERRE, `statistique.${id}.nom`) }),
    creer('span.membre-statistique-valeur', { texte: nombre(statistiques[id]) }),
  ])));
}

// ----- Étoiles et points de niveau (V1, mission A3) -----

function ligneDesEtoiles(m) {
  if (m.genre !== 'heros') return null;
  const max = etoilesMax();
  const dessin = Array.from({ length: max }, (_, i) => texte(GUERRE, i < m.etoiles ? 'etoile.pleine' : 'etoile.vide')).join('');
  return creer('p.equipe-sous-titre.membre-etoiles', { texte: `${dessin} ${texte(GUERRE, 'etoiles.titre', { n: m.etoiles, max })}` });
}

// L'icône d'une stat : son image si l'atelier l'a faite, sinon une pastille de couleur avec sa première lettre.
function iconeDuPoint(stat) {
  const image = imageDe(`stat-${stat}`);
  if (image) return creer('img.membre-icone', { src: adresse(image), alt: '' });
  const couleur = lireDonnees(GUERRE).progression.couleursDesPoints[stat];
  const style = `display:inline-grid;place-items:center;width:1.6em;height:1.6em;border-radius:50%;background:${couleur};color:#fff;font-weight:700`;
  return creer('span.membre-pastille', { style, texte: texte(GUERRE, `point.${stat}.nom`).charAt(0) });
}

function ligneDUnPoint(m, stat, signal, rafraichir) {
  const reglage = lireDonnees(GUERRE).progression.points[stat];
  const plus = bouton('membre-point-plus', texte(GUERRE, 'points.plus'), signal, () => { placerUnPoint(m.uid, stat); rafraichir(); });
  plus.disabled = !m.pointsAPlacer;
  return creer('li.membre-case', { 'data-point': stat }, [creer('div.membre-emplacement', {}, [
    iconeDuPoint(stat),
    creer('span.membre-emplacement-nom', { texte: `${texte(GUERRE, `point.${stat}.nom`)} · ${m.points[stat] || 0}` }),
    creer('span.membre-emplacement-objet', { texte: texte(GUERRE, `point.${stat}.effet`, { n: nombre(Object.values(reglage)[0]) }) }),
    plus,
  ])]);
}

function blocDesPoints(m, signal, rafraichir) {
  if (m.genre !== 'heros') return [];
  const places = Object.values(m.points).reduce((a, b) => a + b, 0);
  const repartir = bouton('membre-repartir', texte(GUERRE, 'points.repartir'), signal, () => { repartirPourMoi(m.uid); rafraichir(); });
  repartir.disabled = !m.pointsAPlacer;
  const replacer = bouton('membre-replacer', texte(GUERRE, 'points.replacer'), signal, () => { toutReplacer(m.uid); rafraichir(); });
  replacer.disabled = !places;
  return [
    creer('p.membre-sous-titre', { texte: `${texte(GUERRE, 'points.titre')} · ${m.pointsAPlacer ? texte(GUERRE, 'points.a_placer', { n: m.pointsAPlacer }) : texte(GUERRE, 'points.aucun')}` }),
    creer('ul.membre-liste.membre-points', {}, statsAPlacer().map((stat) => ligneDUnPoint(m, stat, signal, rafraichir))),
    creer('div.membre-entrainement', {}, [repartir, replacer]),
  ];
}

// La capacité spéciale, avec ce qu'elle fait (lu dans sa fiche de la guerre). Une fois par combat.
// Pourquoi un membre est occupé : posté en ville (V1, P4), sinon parti (expédition, donjon).
function texteDeLOccupation(uid) {
  if (blessureDe(uid) > 0) return texte('guerre', 'blessure.repos', { s: blessureDe(uid) });
  const poste = posteDuHeros(uid);
  return poste ? texte(ZONE, 'equipe.en_ville', { batiment: nomDuBatiment(poste) }) : texte(ZONE, 'equipe.occupe');
}

// Le métier du héros et, s'il est posté, où il travaille en ville (V1, P4).
function lignesDuMetier(m) {
  if (m.genre !== 'heros' || !metierDuHeros(m.uid)) return [];
  const poste = posteDuHeros(m.uid);
  return [
    creer('p.membre-note', { texte: texte(ZONE, 'equipe.metier', { metier: texte('ville', `heros_metier.${metierDuHeros(m.uid)}`) }) }),
    poste ? creer('p.membre-note', { texte: texte(ZONE, 'equipe.travaille', { batiment: nomDuBatiment(poste), bonus: bonusDuHeros(m.uid) }) }) : null,
  ];
}

function ligneDeLaCapacite(m) {
  const fiche = lireDonnees(GUERRE).capacites[m.capacite];
  if (!fiche) return null;
  const effet = texte(ZONE, `equipe.capacite.${fiche.type}`, { n: nombre(fiche.puissance), pourcent: Math.round(fiche.puissance * 100), s: fiche.duree ?? 0 });
  return creer('p.membre-capacite', { texte: texte(ZONE, 'equipe.capacite', { nom: texte(GUERRE, `capacite.${m.capacite}`), effet }) });
}

// « Entraîner » : payer un niveau au camp d'entraînement, s'il existe. Sinon, rien.
function ligneDeLEntrainement(m, signal, rafraichir) {
  if (m.genre !== 'heros' || !campDEntrainementOuvert()) return null;
  const raison = raisonDeNePasEntrainer(m.uid);
  const refus = { rarete: texte(ZONE, 'equipe.entrainer.rarete'), niveau_max: texte(ZONE, 'equipe.entrainer.camp', { n: niveauMaxDesHeros() }) };
  const action = bouton('membre-entrainer', refus[raison] ?? texte(ZONE, 'equipe.entrainer', { cout: texteDuCout(coutDEntrainement(m.uid)) }), signal, () => { entrainer(m.uid); rafraichir(); });
  action.disabled = Boolean(raison);
  return creer('div.membre-entrainement', {}, [action]);
}

// Un équipement que le stock propose pour un emplacement : son bonus, combien en stock, et « Équiper » (ou le refus).
function choixDEquipement(uid, fiche, signal, rafraichir) {
  const raison = raisonDeNePasEquiper(uid, fiche.id);
  const action = bouton('membre-equiper', texte(ZONE, raison ? `equipe.refus.${raison}` : 'equipe.mettre'), signal, () => { equiper(uid, fiche.id); emplacementOuvert = null; rafraichir(); });
  action.disabled = Boolean(raison);
  return creer('li.fenetre-carte.membre-equipement', { 'data-equipement': fiche.id }, [
    creer('img.membre-icone', { src: adresse(ficheRessource(fiche.id).icone), alt: '' }),
    creer('div.membre-equipement-infos', {}, [
      creer('p.membre-equipement-nom', { texte: texte(ZONE, 'equipe.equipement', { nom: texte(GUERRE, `equipement.${fiche.id}.nom`), n: Math.floor(quantite(fiche.id)) }) }),
      creer('p.membre-equipement-bonus', { texte: texteDuBonus(fiche.bonus) }),
    ]),
    action,
  ]);
}

// L'emplacement dont on regarde les choix (un seul à la fois), ou null.
let emplacementOuvert = null;

// Un emplacement : ce qu'il porte (et son bonus), « Équiper » qui ouvre ses choix, « Retirer » s'il porte quelque chose.
function emplacementDuHeros(uid, emplacement, signal, rafraichir) {
  const porte = herosDe(uid).equipement[emplacement];
  const fichePortee = porte ? equipementsConnus().find((fiche) => fiche.id === porte) : null;
  const ouvert = emplacementOuvert === emplacement;
  const choix = equipementsConnus().filter((fiche) => fiche.emplacement === emplacement && fiche.id !== porte);
  const ligne = creer('div.membre-emplacement', {}, [
    creer('span.membre-emplacement-nom', { texte: texte(GUERRE, `emplacement.${emplacement}.nom`) }),
    creer('span.membre-emplacement-objet', { texte: porte ? texte(ZONE, 'equipe.porte', { nom: texte(GUERRE, `equipement.${porte}.nom`), bonus: fichePortee ? texteDuBonus(fichePortee.bonus) : '' }) : texte(GUERRE, 'emplacement.vide') }),
    bouton('membre-choisir', texte(ZONE, ouvert ? 'equipe.equiper.fermer' : 'equipe.equiper'), signal, () => { emplacementOuvert = ouvert ? null : emplacement; rafraichir(); }),
    porte ? bouton('membre-desequiper', texte(ZONE, 'equipe.retirer'), signal, () => { desequiper(uid, emplacement); rafraichir(); }) : null,
  ]);
  const dessous = !ouvert ? null : choix.length
    ? creer('ul.membre-liste.membre-choix', {}, choix.map((fiche) => choixDEquipement(uid, fiche, signal, rafraichir)))
    : creer('p.membre-note.membre-choix', { texte: texte(ZONE, 'equipe.aucun_equipement') });
  return creer('li.membre-case', { 'data-emplacement': emplacement }, [ligne, dessous]);
}

function blocDeLEquipement(uid, signal, rafraichir) {
  // Une bête porte un seul objet, donné à la ménagerie (V3-JA4).
  if (!herosDe(uid)) {
    const objet = membre(uid)?.objet;
    return [creer('p.membre-note', { texte: objet ? texte(ZONE, 'equipe.bete_objet', { nom: texte(GUERRE, `equipement.${objet}.nom`) }) : texte(ZONE, 'equipe.bete_sans_equipement') })];
  }
  const emplacements = lireDonnees(GUERRE).personnage.emplacements;
  return [
    creer('p.membre-sous-titre', { texte: texte(ZONE, 'equipe.equipement_porte') }),
    creer('ul.membre-liste', {}, emplacements.map((e) => emplacementDuHeros(uid, e, signal, rafraichir))),
  ];
}

// Les potions du stock (ressources de type potion), à donner ; ou celle déjà donnée, à reprendre.
function blocDesPotions(uid, signal, rafraichir) {
  const donnee = potionDe(uid);
  if (donnee) {
    return [creer('p.membre-sous-titre', { texte: texte(ZONE, 'equipe.potion') }), creer('div.membre-potion', {}, [
      creer('span', { texte: nomDeRessource(donnee) }),
      bouton('membre-reprendre', texte(ZONE, 'equipe.reprendre'), signal, () => { reprendrePotion(uid); rafraichir(); }),
    ])];
  }
  const potions = listeDesRessources().filter((r) => r.type === 'potion' && quantite(r.id) >= 1);
  return [
    creer('p.membre-sous-titre', { texte: texte(ZONE, 'equipe.potion') }),
    potions.length
      ? creer('ul.membre-liste', {}, potions.map((r) => creer('li.fenetre-carte.membre-equipement', { 'data-potion': r.id }, [
        creer('img.membre-icone', { src: adresse(r.icone), alt: '' }),
        creer('p.membre-equipement-nom', { texte: texte(ZONE, 'equipe.potion_stock', { nom: nomDeRessource(r.id), n: Math.floor(quantite(r.id)) }) }),
        bouton('membre-donner', texte(ZONE, 'equipe.donner'), signal, () => { donnerPotion(uid, r.id); rafraichir(); }),
      ])))
      : creer('p.membre-note', { texte: texte(ZONE, 'equipe.aucune_potion') }),
  ];
}

function remplirLeMembre(corps, uid, signal) {
  const rafraichir = () => remplirLeMembre(corps, uid, signal);
  const m = membre(uid);
  if (!m) return fermerPanneau(PANNEAU_DU_MEMBRE);
  const niveau = m.genre === 'heros' ? texte(ZONE, 'equipe.niveau', { n: m.niveau, max: m.niveauMax }) : null;
  corps.replaceChildren(...[
    creer('div.membre-entete', {}, [
      creer('img.membre-image', { src: adresse(m.image), alt: '' }),
      creer('div.membre-identite', {}, [
        creer('h2.membre-nom.fenetre-titre', { texte: m.nom }),
        creer('p.equipe-sous-titre', { texte: niveau ? `${sousTitre(m)} ${niveau}` : sousTitre(m) }),
        ligneDesEtoiles(m),
        barreDExperience(m),
      ]),
    ]),
    blocDesStatistiques(m.statistiques),
    ...lignesDuMetier(m),
    ...blocDesPoints(m, signal, rafraichir),
    ligneDeLaCapacite(m),
    ligneDeLEntrainement(m, signal, rafraichir),
    ...blocDeLEquipement(uid, signal, rafraichir),
    ...blocDesPotions(uid, signal, rafraichir),
  ].filter(Boolean));
}

// relu : la fenêtre se remplit de nouveau (fenêtre vivante) ; l'emplacement ouvert le reste.
function monterLeMembre({ uid }, signal, { relu = false } = {}) {
  if (!relu) emplacementOuvert = null;
  const corps = creer('div.membre-corps');
  remplirLeMembre(corps, uid, signal);
  return creer('section.membre', {}, [corps]);
}

// Ouvre l'écran de l'équipe à la place de ce qui était ouvert (bouton « Héros » du bas).
export function ouvrirLEquipe() {
  while (panneauOuvert()) fermerPanneau();
  ouvrirPanneau(PANNEAU_DE_L_EQUIPE);
}

// Fenêtres vivantes (phase 9, Paulin 9-2) : dans une partie commune, l'équipe et la carte d'un membre suivent les gestes
// des autres joueurs.
declarerPanneau(PANNEAU_DE_L_EQUIPE, monterLEquipe, { vivant: true });
declarerPanneau(PANNEAU_DU_MEMBRE, monterLeMembre, { vivant: true });
