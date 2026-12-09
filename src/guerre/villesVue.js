// Le panneau des villes ennemies, ouvert depuis le panneau des expéditions (en attendant la carte des villes de socle/rendu,
// Romain, phase 5 mission 3) : chaque ville, sa faction, ses murs et sa garnison ; Assiéger avec l'équipe choisie,
// puis Donner l'assaut (la scène de combat de socle/rendu) ou Lever le siège.
// V1 (mission A5) : en attendant la carte du monde, les villages d'une contrée ouverte sont listés sous sa place forte
// (état, force, étoiles, Attaquer avec l'équipe choisie).

import { ecouter, texte } from '../socle/noyau/noyau.js';
import { creer, declarerPanneau, fermerPanneau, ouvrirPanneau, surTap } from '../socle/interface/interface.js';
import { ouvrirSceneDeCombat } from '../socle/rendu/rendu.js';
import { ZONE, donnees } from './etat.js';
import { membre } from './heros.js';
import { forceDeLEquipe, membresLibres } from './expeditions.js';
import { nomDeLaFaction } from './factions.js';
import {
  abandonnerLeSiege, assieger, degatsAuxMurs, donnerLAssaut, etatDeLaVille, garnisonDeLaVille, listeDesVilles, nomDeLaVille,
  fermetureDeLaVille, partDesMurs, raisonDeNePasAssieger, renfortDesMurs,
} from './villes.js';
import {
  attaquerLeVillage, contreeDeLaVille, contreeOuverte, etatDuVillage, etoilesDuVillage, nomDuVillage,
  raisonDeNePasAttaquerLeVillage, villagesDeLaContree,
} from './monde.js';
import { imageDeLaCapitale, imageDeLaVille, imageDuVillage } from './images.js';
import { suivreLEtatRecu } from './commun.js';

export const PANNEAU_DES_VILLES = 'villes';
const FEUILLE_DE_STYLE = new URL('./guerre.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);
const EVENEMENTS = ['siege_commence', 'siege_leve', 'ville_prise', 'heros_recrute', 'bete_adoptee', 'etape_franchie', 'garnison_changee', 'ville_tenue', 'ville_reprise', 'ville_gardee', 'village_libere', 'etoiles_gagnees'];
const RAFRAICHISSEMENT_MS = 1000;
const POUR_CENT = 100;

// L'équipe choisie pour le prochain siège (gardée tant que le jeu est ouvert).
const choix = { uids: [] };

// Les blocs en plus d'une ville (troupes et engins, occupation et garnison) : fonctions (id, rafraichir, signal) → éléments.
const blocsEnPlus = [];
export function declarerBlocDeVille(fonction) {
  blocsEnPlus.push(fonction);
}

// Les boutons en tête du panneau (l'armée) : { cle, auTap }.
const boutonsDeTete = [];
export function declarerBoutonDesVilles(cle, auTap) {
  boutonsDeTete.push({ cle, auTap });
}

function bouton(cle, variables, action, signal, rafraichir, desactive = false) {
  const element = creer('button.bouton.secondaire.fenetre-bouton.guerre-action', { type: 'button', texte: texte(ZONE, cle, variables), disabled: desactive });
  surTap(element, () => { action(); rafraichir(); }, signal);
  return element;
}

function listeDesEnnemis(groupes) {
  return groupes.map(({ id, nombre }) => `${nombre} × ${texte(ZONE, `ennemi.${id}.nom`)}`).join(', ');
}

function choixDEquipe(rafraichir, signal) {
  const libres = membresLibres();
  choix.uids = choix.uids.filter((uid) => libres.includes(uid));
  const max = donnees().expeditions.membresMax;
  if (!libres.length) return creer('p.guerre-detail', { texte: texte(ZONE, 'ville.personne') });
  return creer('div.expe-choix', {}, libres.map((uid) => {
    const m = membre(uid);
    const pris = choix.uids.includes(uid);
    const element = creer(`button.fenetre-carte.expe-membre${pris ? '.actif.choisie' : ''}`, { type: 'button' }, [
      creer('img.expe-portrait', { src: new URL(m.portrait ?? m.image, RACINE_DU_DEPOT).href, alt: '' }),
      creer('span', { texte: m.nom }),
    ]);
    surTap(element, () => {
      choix.uids = pris ? choix.uids.filter((u) => u !== uid) : [...choix.uids, uid].slice(0, max);
      rafraichir();
    }, signal);
    return element;
  }));
}

function assaut(id) {
  if (!donnerLAssaut(id)) return;
  fermerPanneau();
  ouvrirSceneDeCombat({ apres: () => ouvrirPanneau(PANNEAU_DES_VILLES) });
}

function lignesDuSiege(ville, v, rafraichir, signal) {
  const noms = v.siege.uids.map((uid) => membre(uid)?.nom).filter(Boolean).join(', ');
  return [
    creer('span.guerre-detail', { 'data-murs': ville.id, texte: texteDesMurs(ville.id) }),
    creer('span.guerre-detail', { texte: texte(ZONE, 'ville.assiegee', { noms }) }),
    bouton('ville.assaut', { n: Math.round(POUR_CENT * (renfortDesMurs(ville.id) - 1)) }, () => assaut(ville.id), signal, rafraichir),
    bouton('ville.lever', {}, () => abandonnerLeSiege(ville.id), signal, rafraichir),
  ];
}

function texteDesMurs(id) {
  const v = etatDeLaVille(id);
  const variables = { n: Math.round(POUR_CENT * partDesMurs(id)), degats: Math.round(degatsAuxMurs(id) * 10) / 10 };
  return texte(ZONE, v.siege ? 'ville.murs.siege' : 'ville.murs', variables);
}

function lignesLibres(ville, rafraichir, signal) {
  const raison = raisonDeNePasAssieger(ville.id, choix.uids);
  const lignes = [creer('span.guerre-detail', { texte: texteDesMurs(ville.id) })];
  if (choix.uids.length) lignes.push(creer('span.guerre-detail', { texte: texte(ZONE, 'ville.force', { n: forceDeLEquipe(choix.uids) }) }));
  lignes.push(bouton('ville.assieger', {}, () => { if (assieger(ville.id, choix.uids)) choix.uids = []; }, signal, rafraichir, Boolean(raison)));
  return lignes;
}

// ----- Les villages d'une contrée (V1, mission A5) -----

function attaqueDuVillage(id) {
  if (!attaquerLeVillage(id, choix.uids)) return;
  choix.uids = [];
  fermerPanneau();
  ouvrirSceneDeCombat({ apres: () => ouvrirPanneau(PANNEAU_DES_VILLES) });
}

function texteDesEtoiles(n) {
  const max = donnees().monde.etoilesMax;
  return texte(ZONE, 'etoile.pleine').repeat(n) + texte(ZONE, 'etoile.vide').repeat(max - n);
}

// L'image du village : celle de la planche, sinon celle de sa place forte, réduite, avec un drapeau dessiné en code.
function imageDuVillageIci(libre, idVille) {
  const ancienne = imageDeLaVille(idVille);
  const chemin = imageDuVillage(libre, ancienne);
  const image = creer('img', { src: new URL(chemin, RACINE_DU_DEPOT).href, alt: '' });
  return creer('span.village-image', {}, chemin === ancienne ? [image, creer('i.village-drapeau')] : [image]);
}

function ligneDuVillage(fiche, ville, rafraichir, signal) {
  const ici = etatDuVillage(fiche.id);
  const libre = ici === 'libere';
  const raison = raisonDeNePasAttaquerLeVillage(fiche.id, choix.uids);
  const details = {
    ferme: () => texte(ZONE, 'village.ferme'),
    pris: () => `${texte(ZONE, 'village.force', { n: fiche.force })} · ${listeDesEnnemis(fiche.ennemis)}`,
    libere: () => `${texte(ZONE, 'village.libre')} ${texteDesEtoiles(etoilesDuVillage(fiche.id))}`,
  };
  const lignes = [creer('span.guerre-nom', { texte: nomDuVillage(fiche.id) }), creer('span.guerre-detail', { texte: details[ici]() })];
  const elements = [imageDuVillageIci(libre, ville.id), creer('div.village-lignes', {}, lignes)];
  if (ici !== 'ferme' && raison !== 'parfait') {
    const action = bouton(libre ? 'village.rejouer' : 'village.attaquer', {}, () => attaqueDuVillage(fiche.id), signal, rafraichir, Boolean(raison));
    action.dataset.village = fiche.id;
    elements.push(action);
  }
  return creer(`li.village.village-${ici}`, {}, elements);
}

function blocDesVillages(ville, rafraichir, signal) {
  const contree = contreeDeLaVille(ville.id);
  if (!contree || !contreeOuverte(contree.id)) return [];
  return [
    creer('span.guerre-rarete', { texte: texte(ZONE, 'village.titre') }),
    creer('ul.villages', {}, villagesDeLaContree(contree.id).map((fiche) => ligneDuVillage(fiche, ville, rafraichir, signal))),
  ];
}

function imageDeLaVilleIci(ville, v) {
  const image = imageDeLaVille(ville.id);
  return ville.id === donnees().monde.capitale ? imageDeLaCapitale(v.prise, image) : image;
}

function carteDeVille(ville, rafraichir, signal) {
  const v = etatDeLaVille(ville.id);
  const fermeture = fermetureDeLaVille(ville.id);
  const ouverte = !fermeture;
  const villages = blocDesVillages(ville, rafraichir, signal);
  const lignes = [
    creer('span.guerre-nom', { texte: nomDeLaVille(ville.id) }),
    creer('span.guerre-rarete', { texte: nomDeLaFaction(ville.faction) }),
  ];
  if (!ouverte) lignes.push(creer('span.guerre-detail', { texte: texte(ZONE, fermeture.cle, fermeture.variables) }));
  else if (v.prise) lignes.push(creer('span.guerre-detail', { texte: texte(ZONE, 'ville.tombee') }));
  else {
    lignes.push(creer('span.guerre-detail', { texte: texte(ZONE, 'ville.garnison', { liste: listeDesEnnemis(garnisonDeLaVille(ville.id)) }) }));
    lignes.push(...(v.siege ? lignesDuSiege(ville, v, rafraichir, signal) : lignesLibres(ville, rafraichir, signal)));
  }
  if (ouverte) lignes.push(...blocsEnPlus.flatMap((fonction) => fonction(ville.id, rafraichir, signal)));
  const couleur = donnees().factions[ville.faction]?.couleur;
  lignes.push(...villages);
  const image = creer('img.guerre-portrait', { src: new URL(imageDeLaVilleIci(ville, v), RACINE_DU_DEPOT).href, alt: '' });
  return creer(`li.fenetre-carte.fenetre-rarete.guerre-carte.ville-carte${ouverte || villages.length ? '' : '.ville-fermee.fermee'}`, { style: `--rarete: ${couleur}` }, [image, creer('div.guerre-lignes', {}, lignes)]);
}

function monter(parametres, signal) {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
  const contenu = creer('div.guerre-contenu');
  const rafraichir = () => contenu.replaceChildren(
    ...boutonsDeTete.map(({ cle, auTap }) => {
      const element = creer('button.bouton.secondaire.fenetre-bouton.expe-action', { type: 'button', texte: texte(ZONE, cle) });
      surTap(element, auTap, signal);
      return element;
    }),
    creer('div.expe-bloc', {}, [creer('p.guerre-detail', { texte: texte(ZONE, 'ville.equipe', { n: choix.uids.length, max: donnees().expeditions.membresMax }) }), choixDEquipe(rafraichir, signal)]),
    creer('ol.guerre-liste', {}, listeDesVilles().map((ville) => carteDeVille(ville, rafraichir, signal))),
  );
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, rafraichir));
  signal.addEventListener('abort', suivreLEtatRecu(rafraichir, { avecLeStock: false }));
  // Les murs tombent : chaque seconde, on ne réécrit que leurs lignes.
  const minuterie = setInterval(() => {
    for (const ligne of contenu.querySelectorAll('[data-murs]')) ligne.textContent = texteDesMurs(ligne.dataset.murs);
  }, RAFRAICHISSEMENT_MS);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  rafraichir();
  return creer('section.guerre-panneau', {}, [creer('h2.guerre-titre.fenetre-titre', { texte: texte(ZONE, 'ville.titre') }), contenu]);
}

export function ouvrirLesVilles() {
  fermerPanneau();
  ouvrirPanneau(PANNEAU_DES_VILLES);
}

export function brancherLaVueDesVilles() {
  declarerPanneau(PANNEAU_DES_VILLES, monter);
}
