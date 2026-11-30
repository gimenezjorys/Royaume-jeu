// Les lieux de la guerre sur la carte du monde (V1, demande de R5) et leurs fenêtres (socle/interface, lieu.js) :
// villages, places fortes, capitale et routes, avec leur vrai état. Un combat se lance toujours depuis la fenêtre où
// l'on choisit l'équipe : celle des villes (villages, sièges) ou celle des routes.
// Réglages : data/guerre, clés monde (emplacementDeLaCapitale, reculDesRoutes) et routes.

import { ecouter, emettre, lireDonnees, texte } from '../socle/noyau/noyau.js';
import { declarerBlocDeLieu, ouvrirPanneau, PANNEAU_DU_LIEU } from '../socle/interface/interface.js';
import { declarerLieuDuMonde } from '../socle/rendu/rendu.js';
import { imageDe } from '../socle/effets/effets.js';
import { ZONE, donnees } from './etat.js';
import { blocDeDiplomatie, enTitre, nomDuSeigneur } from './diplomatie.js';
import { etapesDeLaCarte, forceDeLEquipe, membresLibres, texteDuLot } from './expeditions.js';
import { estRevele } from './revelation.js';
import { PANNEAU_DES_EXPEDITIONS } from './expeditionsVue.js';
import { imageDeLaCapitale, imageDeLaVille, imageDuVillage } from './images.js';
import { contreeDeLaVille, contreeOuverte, etatDuVillage, etoilesDuVillage, ficheDuVillage, listeDesContrees, nomDuVillage, villagesDuMonde } from './monde.js';
import { ficheDuNiveau, niveauTenu, nomDeLaRoute, routes } from './routes.js';
import { etatDeLaVille, fermetureDeLaVille, nomDeLaVille, partDesMurs } from './villes.js';
import { ouvrirLesVilles } from './villesVue.js';

const VILLAGE = 'village';
const PLACE_FORTE = 'placeForte';
const ROUTE = 'route';
const ETAPE = 'etape';

function monde() {
  return donnees().monde;
}

// La meilleure équipe libre : sa force se compare à celle du lieu.
function forceDeLaMeilleureEquipe() {
  const equipe = [...membresLibres()].sort((a, b) => forceDeLEquipe([b]) - forceDeLEquipe([a])).slice(0, donnees().expeditions.membresMax);
  return forceDeLEquipe(equipe);
}

// ----- Sur la carte -----

function villagesDeLaCarte() {
  return villagesDuMonde().map((v) => ({
    id: v.id, x: v.x, y: v.y, image: v.etat === 'libere' ? 'village-libere' : 'village-pris', etat: v.etat, texte: nomDuVillage(v.id),
  }));
}

function etatDeLaPlace(id) {
  return etatDeLaVille(id).prise ? 'libere' : (fermetureDeLaVille(id) ? 'ferme' : 'pris');
}

// Les places fortes gardent la place que la carte leur donne (pas de x ni de y) ; la capitale a la sienne.
function placesFortesDeLaCarte() {
  const places = listeDesContrees().map(({ placeForte: id }) => ({ id, image: `ville-${id}`, etat: etatDeLaPlace(id), texte: nomDeLaVille(id) }));
  const [x, y] = monde().emplacementDeLaCapitale;
  const id = monde().capitale;
  const prise = etatDeLaVille(id).prise;
  return [...places, { id, x, y, image: prise ? 'capitale-liberee' : 'capitale-prise', etat: etatDeLaPlace(id), texte: nomDeLaVille(id) }];
}

// Une route est posée entre le royaume et le milieu des villages de sa contrée.
function routesDeLaCarte() {
  const [cx, cy] = lireDonnees('socle/rendu').monde.centre;
  const part = monde().reculDesRoutes;
  return routes().map(({ id, contree }) => {
    const siens = villagesDuMonde().filter((v) => v.contree === contree);
    if (!siens.length) return null;
    const x = siens.reduce((s, v) => s + v.x, 0) / siens.length;
    const y = siens.reduce((s, v) => s + v.y, 0) / siens.length;
    return {
      id, x: cx + (x - cx) * part, y: cy + (y - cy) * part, image: niveauTenu(id) ? 'route-poste-tenu' : 'route-borne',
      etat: contreeOuverte(contree) ? 'pris' : 'ferme', texte: nomDeLaRoute(id),
    };
  }).filter(Boolean);
}

// Les étapes des expéditions (ruines, camps, donjons) sont sur la carte du monde, autour du royaume (retour de Paulin,
// 29 nov. 2026 : elles étaient sous la ville, à part de la carte). Pour ne pas se coller aux villages, seules la prochaine
// étape et les dernières franchies se voient (autant que de places : monde.etapes.anglesDesPlaces, des places libres
// entre les routes) ; une étape garde sa place tant qu'elle est là. Les plus anciennes restent dans la fenêtre des expéditions.
function etapesDuMonde() {
  const r = monde().etapes;
  if (!estRevele(r.revelePar)) return [];
  const { largeurPx, hauteurPx, centre: [cx, cy] } = lireDonnees('socle/rendu').monde;
  const places = r.anglesDesPlaces;
  return etapesDeLaCarte().filter((etape) => etape.etat !== 'fermee').slice(-places.length).map((etape) => {
    const angle = places[(etape.numero - 1) % places.length] * Math.PI / 180;
    return {
      id: etape.id, x: cx + Math.cos(angle) * r.rayonPx / largeurPx, y: cy + Math.sin(angle) * r.rayonPx / hauteurPx,
      image: `etape-${etape.type}`, etat: etape.etat === 'franchie' ? 'libere' : 'pris', texte: etape.nom,
    };
  });
}

function blocDeLEtape(id) {
  const etape = etapesDeLaCarte().find((autre) => autre.id === id);
  if (!etape) return null;
  const bloc = { nom: etape.nom, image: imageDe(`etape-${etape.type}`), etat: texte(ZONE, etape.etat === 'franchie' ? 'lieu.etape.franchie' : `lieu.etape.${etape.type}`) };
  if (etape.etat !== 'franchie' && etape.force) bloc.force = { conseillee: etape.force, tienne: forceDeLaMeilleureEquipe() };
  bloc.action = { texte: texte(ZONE, 'lieu.etape.ouvrir'), faire: () => ouvrirPanneau(PANNEAU_DES_EXPEDITIONS, { numero: etape.numero }) };
  return bloc;
}

// ----- Les fenêtres -----

function blocDuVillage(id) {
  const fiche = ficheDuVillage(id);
  const ici = etatDuVillage(id);
  const max = monde().etoilesMax;
  const etoiles = etoilesDuVillage(id);
  const placeForte = listeDesContrees().find((contree) => contree.id === fiche.contree)?.placeForte;
  const bloc = { nom: nomDuVillage(id), image: imageDuVillage(ici === 'libere', imageDeLaVille(placeForte)) };
  if (ici === 'ferme') return { ...bloc, etat: texte(ZONE, 'village.ferme') };
  if (ici === 'libere') bloc.etat = texte(ZONE, 'village.libre');
  bloc.etoiles = { gagnees: etoiles, max };
  bloc.force = { conseillee: fiche.force, tienne: forceDeLaMeilleureEquipe() };
  if (ici === 'pris') bloc.butin = Object.entries(fiche.butin || {}).map(([ressource, quantite]) => ({ ressource, quantite }));
  if (ici === 'pris' || etoiles < max) bloc.action = { texte: texte(ZONE, ici === 'pris' ? 'village.attaquer' : 'village.rejouer'), faire: ouvrirLesVilles };
  return bloc;
}

// Une place forte ou la capitale : son seigneur, ses murs, Assiéger (dans la fenêtre des villes), et la diplomatie.
function blocDeLaPlaceForte(id) {
  const capitale = id === monde().capitale;
  const contree = contreeDeLaVille(id);
  if (!capitale && !contree) return null;
  const v = etatDeLaVille(id);
  const image = capitale ? imageDeLaCapitale(v.prise, imageDeLaVille(id)) : imageDeLaVille(id);
  const bloc = { nom: nomDeLaVille(id), image };
  if (v.prise) return { ...bloc, etat: texte(ZONE, 'ville.tombee') };
  const fermeture = fermetureDeLaVille(id);
  const diplomatie = contree ? blocDeDiplomatie(contree.id, () => ouvrirPanneau(PANNEAU_DU_LIEU, { sorte: PLACE_FORTE, id })) : null;
  const etats = [contree ? enTitre(nomDuSeigneur(contree.id)) : null, diplomatie?.etat, fermeture ? texte(ZONE, fermeture.cle, fermeture.variables) : null];
  bloc.etat = etats.filter(Boolean).join(' · ');
  bloc.lignes = [{ libelle: texte(ZONE, 'lieu.murs'), valeur: `${Math.round(partDesMurs(id) * 100)} %` }, ...(diplomatie?.lignes || [])];
  const siege = fermeture ? null : { texte: texte(ZONE, v.siege ? 'lieu.siege' : 'ville.assieger'), faire: ouvrirLesVilles };
  bloc.actions = [siege, diplomatie?.action].filter(Boolean);
  return bloc;
}

function blocDeLaRoute(id) {
  const route = routes().find((autre) => autre.id === id);
  if (!route) return null;
  const tenu = niveauTenu(id);
  const max = route.niveauMax;
  const image = imageDe(tenu ? 'route-poste-tenu' : 'route-borne');
  if (!contreeOuverte(route.contree)) return { nom: nomDeLaRoute(id), image, etat: texte(ZONE, 'route.fermee') };
  const bloc = { nom: nomDeLaRoute(id), image, etat: texte(ZONE, 'route.niveau', { n: tenu, max }), lignes: [] };
  if (tenu) bloc.lignes.push({ libelle: texte(ZONE, 'lieu.route.revenu'), valeur: texteDuLot(ficheDuNiveau(id, tenu).revenu) });
  if (tenu < max) bloc.force = { conseillee: ficheDuNiveau(id, tenu + 1).force, tienne: forceDeLaMeilleureEquipe() };
  bloc.action = { texte: texte(ZONE, 'lieu.route.ouvrir'), faire: () => ouvrirPanneau(PANNEAU_DES_EXPEDITIONS) };
  return bloc;
}

// Au chargement de la partie, pas à celui du module : les registres du rendu et de l'interface ne sont pas encore prêts
// quand la guerre se branche (cycle d'imports).
export function brancherLesLieuxDuMonde() {
  // Toucher une étape sur la carte compte comme avant (objectif du carnet « touche une étape »).
  ecouter('lieu_du_monde_touche', ({ sorte, id }) => {
    const etape = sorte === ETAPE ? etapesDeLaCarte().find((autre) => autre.id === id) : null;
    if (etape) emettre('etape_touchee', { numero: etape.numero });
  });
  ecouter('partie_chargee', () => {
    declarerLieuDuMonde(VILLAGE, villagesDeLaCarte);
    declarerLieuDuMonde(PLACE_FORTE, placesFortesDeLaCarte);
    declarerLieuDuMonde(ROUTE, routesDeLaCarte);
    declarerBlocDeLieu(VILLAGE, blocDuVillage);
    declarerBlocDeLieu(PLACE_FORTE, blocDeLaPlaceForte);
    declarerBlocDeLieu(ROUTE, blocDeLaRoute);
    declarerLieuDuMonde(ETAPE, etapesDuMonde);
    declarerBlocDeLieu(ETAPE, blocDeLEtape);
  });
}
