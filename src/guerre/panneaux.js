// Les panneaux de la guerre ouverts par le bouton d'un bâtiment, sur la ville : le camp d'entraînement (les héros, leur niveau,
// leur expérience, leurs statistiques, Entraîner), la ménagerie (les bêtes, Adopter) et l'armurerie (les équipements
// qu'elle fabrique, phase 7 mission Jorys 4). V3-JA4 : le camp dit la salle d'armes (le niveau partagé, les meneurs, qui
// est porté, ce que monter un meneur change) ; la ménagerie dit le niveau de chaque bête et lui donne son objet. Le choix de l'équipe et l'équipement des héros sont les écrans d'équipe
// de l'interface (Paulin) ; ils utilisent equiper et listeDesMembres.

import { ecouter, texte } from '../socle/noyau/noyau.js';
import { ficheRessource, nomDeRessource, quantite } from '../socle/economie/economie.js';
import { creer, declarerPanneau, ouvrirPanneau, surTap } from '../socle/interface/interface.js';
import { ZONE, donnees, entrees } from './etat.js';
import { declarerAction, niveauDe } from './batiments.js';
import { imageDuCombattant, portraitDuCombattant } from './images.js';
import {
  adopter, coutDEntrainement, desequiper, entrainer, equipementsAFabriquer, equipementsConnus, equiper, fabriquerLEquipement, listeDesBetes, listeDesHeros, membre,
  niveauMaxDesHeros, placesDeLaMenagerie, raisonDeNePasAdopter, raisonDeNePasEntrainer, raisonDeNePasEquiper, raisonDeNePasFabriquerLEquipement,
} from './heros.js';
import { meneurs, niveauPartage, niveauPartageAvecUnNiveauDePlus } from './salleDArmes.js';
import { suivreLEtatRecu } from './commun.js';

const FEUILLE_DE_STYLE = new URL('./guerre.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);
const EVENEMENTS = ['ressource_changee', 'heros_recrute', 'heros_entraine', 'heros_niveau_gagne', 'heros_equipe', 'bete_adoptee', 'bete_niveau_gagne', 'batiment_ameliore'];

function chargerLeStyle() {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
}

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

function texteDuCout(cout) {
  return Object.entries(cout).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

function couleurDeRarete(rarete) {
  return donnees().raretes[rarete].couleur;
}

function textesDesStats(stats) {
  const base = texte(ZONE, 'camp.stats', { vie: stats.vie, force: stats.force, defense: stats.defense, agilite: stats.agilite });
  return stats.troupes ? `${base} · ${texte(ZONE, 'camp.stats.chef', { troupes: stats.troupes, commandement: stats.commandement })}` : base;
}

function carte(m, lignes, action) {
  return creer('li.fenetre-carte.fenetre-rarete.guerre-carte', { style: `--rarete: ${couleurDeRarete(m.rarete)}` }, [
    creer('img.guerre-portrait', { src: adresse(m.genre === 'bete' ? m.image : m.portrait ?? m.image), alt: '' }),
    creer('div.guerre-lignes', {}, [
      creer('span.guerre-nom', { texte: m.nom }),
      creer('span.guerre-rarete', { texte: texte(ZONE, `rarete.${m.rarete}`) }),
      ...lignes.map((ligne) => creer('span.guerre-detail', { texte: ligne })),
    ]),
    action,
  ]);
}

// Monte un panneau qui se redessine à chaque événement qui change ce qu'il montre.
function panneauVivant(titre, remplir, signal) {
  chargerLeStyle();
  const contenu = creer('div.guerre-contenu');
  const rafraichir = () => remplir(contenu, rafraichir, signal);
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, rafraichir));
  signal.addEventListener('abort', suivreLEtatRecu(rafraichir));
  rafraichir();
  return creer('section.guerre-panneau', {}, [creer('h2.guerre-titre.fenetre-titre', { texte: titre }), contenu]);
}

// ----- Camp d'entraînement -----

function ligneDuHeros(heros, rafraichir, signal) {
  const m = membre(heros.uid);
  const equipement = Object.values(heros.equipement).filter(Boolean).map((id) => texte(ZONE, `equipement.${id}.nom`));
  const experience = m.experienceRequise ? texte(ZONE, 'camp.experience', { n: m.experience, max: m.experienceRequise }) : texte(ZONE, 'camp.experience.max');
  const niveau = texte(ZONE, 'camp.niveau', { n: heros.niveau, max: m.niveauMax });
  const lignes = [m.porte ? texte(ZONE, 'camp.niveau.porte', { n: m.niveau, propre: heros.niveau }) : m.meneur ? `${niveau} · ${texte(ZONE, 'camp.meneur')}` : niveau, experience, textesDesStats(m.statistiques)];
  if (equipement.length) lignes.push(texte(ZONE, 'camp.equipement', { liste: equipement.join(', ') }));
  const raison = raisonDeNePasEntrainer(heros.uid);
  // L'effet d'un niveau de plus sur la salle d'armes, dit avant de payer : elle monte, ou, pour un héros porté qui ne
  // deviendrait pas meneur, rien ne change encore.
  const partageApres = niveauPartageAvecUnNiveauDePlus(heros.uid);
  if (raison !== 'rarete' && raison !== 'niveau_max') {
    if (partageApres > niveauPartage()) lignes.push(texte(ZONE, 'camp.effet', { n: partageApres }));
    else if (m.porte) lignes.push(texte(ZONE, 'camp.sans_effet'));
  }
  const textes = { rarete: texte(ZONE, 'camp.max.rarete'), niveau_max: texte(ZONE, 'camp.max', { n: niveauMaxDesHeros() }) };
  const bouton = creer('button.bouton.secondaire.fenetre-bouton.guerre-action', {
    type: 'button',
    texte: textes[raison] ?? texte(ZONE, 'camp.entrainer', { cout: texteDuCout(coutDEntrainement(heros.uid)) }),
    disabled: Boolean(raison),
  });
  surTap(bouton, () => { entrainer(heros.uid); rafraichir(); }, signal);
  return carte(m, lignes, bouton);
}

function remplirLeCamp(contenu, rafraichir, signal) {
  const heros = listeDesHeros();
  if (!heros.length) return contenu.replaceChildren(creer('p.fenetre-vide.guerre-vide', { texte: texte(ZONE, 'camp.vide') }));
  return contenu.replaceChildren(...enTeteDeLaSalleDArmes(), creer('ol.guerre-liste', {}, heros.map((h) => ligneDuHeros(h, rafraichir, signal))));
}

// La salle d'armes, en tête du camp : son niveau et ses meneurs, ou ce qu'il faut pour qu'elle serve.
function enTeteDeLaSalleDArmes() {
  const combien = donnees().salleDArmes.meneurs;
  const uids = meneurs();
  if (!uids.length) return [creer('p.fenetre-vide.guerre-vide', { texte: texte(ZONE, 'salle.attente', { n: combien }) })];
  return [
    creer('p.guerre-places', { texte: texte(ZONE, 'salle.titre', { n: niveauPartage() }) }),
    creer('p.guerre-detail', { texte: texte(ZONE, 'salle.meneurs', { liste: uids.map((uid) => membre(uid).nom).join(', ') }) }),
  ];
}

// ----- Ménagerie -----

function apercuDeLaBete(fiche) {
  return { uid: null, genre: 'bete', id: fiche.id, nom: texte(ZONE, `bete.${fiche.id}.nom`), image: imageDuCombattant('bete', fiche.id), portrait: portraitDuCombattant('bete', fiche.id), rarete: fiche.rarete };
}

function ligneDAdoption(fiche, rafraichir, signal) {
  const raison = raisonDeNePasAdopter(fiche.id);
  const action = raison === 'menagerie'
    ? creer('span.guerre-detail', { texte: texte(ZONE, 'menagerie.verrou', { n: fiche.menagerieMin }) })
    : creer('button.bouton.secondaire.fenetre-bouton.guerre-action', { type: 'button', texte: texte(ZONE, 'menagerie.adopter', { cout: texteDuCout(fiche.cout) }), disabled: Boolean(raison) });
  if (!raison) surTap(action, () => { adopter(fiche.id); rafraichir(); }, signal);
  const capacite = texte(ZONE, `capacite.${fiche.capacite}`);
  return carte(apercuDeLaBete(fiche), [textesDesStats(fiche), capacite], action);
}

// La bête dont on choisit l'objet (une à la fois) : ses choix se déplient sous sa carte.
let beteOuverte = null;

function nomDeLEquipement(id) {
  return texte(ZONE, `equipement.${id}.nom`);
}

function ligneDeLaBete(bete, rafraichir, signal) {
  const m = membre(bete.uid);
  const fiche = m.objet ? equipementsConnus().find((f) => f.id === m.objet) : null;
  const lignes = [
    texte(ZONE, 'menagerie.niveau', { n: m.niveau, max: m.niveauMax }),
    m.experienceRequise ? texte(ZONE, 'camp.experience', { n: m.experience, max: m.experienceRequise }) : texte(ZONE, 'menagerie.plafond'),
    textesDesStats(m.statistiques),
    m.objet ? texte(ZONE, 'menagerie.objet', { nom: nomDeLEquipement(m.objet), bonus: fiche ? texteDuBonus(fiche.bonus) : '' }) : texte(ZONE, 'menagerie.objet.aucun'),
  ];
  const bouton = creer('button.bouton.secondaire.fenetre-bouton.guerre-action', { type: 'button', texte: texte(ZONE, beteOuverte === bete.uid ? 'menagerie.objet.fermer' : 'menagerie.objet.choisir') });
  surTap(bouton, () => { beteOuverte = beteOuverte === bete.uid ? null : bete.uid; rafraichir(); }, signal);
  return [carte(m, lignes, bouton), ...(beteOuverte === bete.uid ? choixDeLObjet(m, rafraichir, signal) : [])];
}

function ligneDeChoix(image, nom, detail, libelle, bloque, auTap, signal) {
  const bouton = creer('button.bouton.secondaire.fenetre-bouton.guerre-action', { type: 'button', texte: libelle, disabled: bloque });
  if (!bloque) surTap(bouton, auTap, signal);
  return creer('li.fenetre-carte.guerre-carte', {}, [
    creer('img.guerre-portrait', { src: adresse(image), alt: '' }),
    creer('div.guerre-lignes', {}, [creer('span.guerre-nom', { texte: nom }), creer('span.guerre-detail', { texte: detail })]),
    bouton,
  ]);
}

// Les objets qu'on peut lui donner : les équipements en stock, puis « Retirer » si elle en porte un.
function choixDeLObjet(m, rafraichir, signal) {
  const choix = equipementsConnus().filter((fiche) => fiche.id !== m.objet && quantite(fiche.id) >= 1).map((fiche) => ligneDeChoix(
    ficheRessource(fiche.id).icone, nomDeLEquipement(fiche.id), `${texteDuBonus(fiche.bonus)} · ${texte(ZONE, 'armurerie.stock', { n: Math.floor(quantite(fiche.id)) })}`,
    texte(ZONE, 'menagerie.objet.donner'), Boolean(raisonDeNePasEquiper(m.uid, fiche.id)), () => { equiper(m.uid, fiche.id); beteOuverte = null; rafraichir(); }, signal,
  ));
  if (m.objet) choix.push(ligneDeChoix(ficheRessource(m.objet).icone, nomDeLEquipement(m.objet), texte(ZONE, 'menagerie.objet.porte'), texte(ZONE, 'menagerie.objet.retirer'), false, () => { desequiper(m.uid); rafraichir(); }, signal));
  return choix.length ? choix : [creer('li.fenetre-vide.guerre-vide', { texte: texte(ZONE, 'menagerie.objet.vide') })];
}

function remplirLaMenagerie(contenu, rafraichir, signal) {
  const adoptees = listeDesBetes().flatMap((b) => ligneDeLaBete(b, rafraichir, signal));
  const aAdopter = entrees(donnees().betes).map((fiche) => ligneDAdoption(fiche, rafraichir, signal));
  contenu.replaceChildren(
    creer('p.guerre-places', { texte: texte(ZONE, 'menagerie.places', { n: listeDesBetes().length, max: placesDeLaMenagerie() }) }),
    creer('ol.guerre-liste', {}, [...adoptees, ...aAdopter]),
  );
}

// ----- Armurerie : les équipements qu'elle fabrique -----

function texteDuBonus(bonus) {
  return Object.entries(bonus).map(([id, n]) => texte(ZONE, 'armurerie.bonus', { nom: texte(ZONE, `statistique.${id}.nom`), n })).join(', ');
}

function ligneDeFabrication(fiche, rafraichir, signal) {
  const raison = raisonDeNePasFabriquerLEquipement(fiche.id);
  const action = raison === 'armurerie'
    ? creer('span.guerre-detail', { texte: texte(ZONE, 'armurerie.verrou', { n: fiche.fabrication.armurerie }) })
    : creer('button.bouton.secondaire.fenetre-bouton.guerre-action', { type: 'button', texte: texte(ZONE, 'armurerie.fabriquer', { cout: texteDuCout(fiche.fabrication.cout) }), disabled: Boolean(raison) });
  if (!raison) surTap(action, () => { fabriquerLEquipement(fiche.id); rafraichir(); }, signal);
  return creer('li.fenetre-carte.guerre-carte', {}, [
    creer('img.guerre-portrait', { src: adresse(ficheRessource(fiche.id).icone), alt: '' }),
    creer('div.guerre-lignes', {}, [
      creer('span.guerre-nom', { texte: texte(ZONE, `equipement.${fiche.id}.nom`) }),
      creer('span.guerre-rarete', { texte: texte(ZONE, `emplacement.${fiche.emplacement}.nom`) }),
      creer('span.guerre-detail', { texte: texteDuBonus(fiche.bonus) }),
      creer('span.guerre-detail', { texte: texte(ZONE, 'armurerie.stock', { n: Math.floor(quantite(fiche.id)) }) }),
    ]),
    action,
  ]);
}

function remplirLArmurerie(contenu, rafraichir, signal) {
  const fiches = equipementsAFabriquer();
  contenu.replaceChildren(
    creer('p.guerre-places', { texte: texte(ZONE, 'armurerie.rang', { n: niveauDe('armurerie') }) }),
    fiches.length
      ? creer('ol.guerre-liste', {}, fiches.map((fiche) => ligneDeFabrication(fiche, rafraichir, signal)))
      : creer('p.fenetre-vide.guerre-vide', { texte: texte(ZONE, 'armurerie.vide') }),
  );
}

// ----- Déclarations -----

export const PANNEAU_DU_CAMP = 'camp_entrainement';
export const PANNEAU_DE_LA_MENAGERIE = 'menagerie';
export const PANNEAU_DE_L_ARMURERIE = 'armurerie';

export function brancherLesPanneaux() {
  declarerPanneau(PANNEAU_DU_CAMP, (parametres, signal) => panneauVivant(texte(ZONE, 'camp.titre'), remplirLeCamp, signal));
  declarerPanneau(PANNEAU_DE_LA_MENAGERIE, (parametres, signal) => panneauVivant(texte(ZONE, 'menagerie.titre'), remplirLaMenagerie, signal));
  declarerAction('camp_entrainement', { id: 'camp', auTap: () => ouvrirPanneau(PANNEAU_DU_CAMP) });
  declarerPanneau(PANNEAU_DE_L_ARMURERIE, (parametres, signal) => panneauVivant(texte(ZONE, 'armurerie.titre'), remplirLArmurerie, signal));
  declarerAction('menagerie', { id: 'menagerie', auTap: () => ouvrirPanneau(PANNEAU_DE_LA_MENAGERIE) });
  declarerAction('armurerie', { id: 'armurerie', auTap: () => ouvrirPanneau(PANNEAU_DE_L_ARMURERIE) });
}
