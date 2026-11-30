// La fenêtre d'un lieu du monde (V1, mission Paulin 6 ; conception §12.9) : une seule fenêtre pour tous les lieux
// (village, monstre, route, ville d'un seigneur, royaume voisin…). Elle s'ouvre quand on touche un lieu de la carte
// (LIEU_DU_MONDE_TOUCHE, { sorte, id }) ou par ouvrirPanneau(PANNEAU_DU_LIEU, { sorte, id }).
// La zone qui possède une sorte de lieu la déclare une fois : declarerBlocDeLieu(sorte, monteur). monteur(id) rend le
// contenu, ou null si le lieu n'existe pas :
//   { nom, image?, etat?, force?: { conseillee, tienne? }, butin?: [{ ressource, quantite }], etoiles?: { gagnees, max },
//     lignes?: [{ libelle, valeur }], action?: { texte, faire(), desactivee? } }
// Le modèle commun pose : l'image, le nom, l'état, la force conseillée à côté de la tienne (tienne : puissanceGlobale
// par défaut) en vert, orange ou rouge (seuils dans data/socle/interface, clé lieu), le butin, les étoiles et un seul
// gros bouton d'action (les lignes, libellé et valeur, viennent après la force), qui ferme la fenêtre puis agit. Textes : lieu.* ; mise en page : interface.css (« Lieu »).

import { ecouter, lireDonnees, noter, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource } from '../economie/economie.js';
import { imageDe } from '../effets/effets.js';
import { puissanceGlobale } from '../../guerre/guerre.js';
import { creer } from './elements.js';
import { PANNEAU_DU_LIEU } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const LIEU_DU_MONDE_TOUCHE = 'lieu_du_monde_touche'; // émis par la carte du monde (R5, socle/rendu)
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const monteurs = new Map();

function reglages() {
  return lireDonnees(ZONE).lieu;
}

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

export function declarerBlocDeLieu(sorte, monteur) {
  monteurs.set(sorte, monteur);
}

// vert, orange ou rouge, selon la part de la force conseillée que l'on a.
export function couleurDeLaForce(tienne, conseillee) {
  if (!conseillee) return 'vert';
  const part = tienne / conseillee;
  const { vert, orange } = reglages().seuils;
  if (part >= vert) return 'vert';
  return part >= orange ? 'orange' : 'rouge';
}

function blocDeForce({ conseillee, tienne = puissanceGlobale() }) {
  const couleur = couleurDeLaForce(tienne, conseillee);
  return creer('div.lieu-forces', { 'data-couleur': couleur }, [
    creer('div.lieu-force', {}, [creer('span', { texte: texte(ZONE, 'lieu.conseillee') }), creer('strong', { texte: String(conseillee) })]),
    creer('div.lieu-force.tienne', {}, [creer('span', { texte: texte(ZONE, 'lieu.tienne') }), creer('strong', { texte: String(tienne) })]),
    creer('p.lieu-verdict', { texte: texte(ZONE, `lieu.verdict.${couleur}`) }),
  ]);
}

function blocDeButin(butin) {
  const objets = butin.map(({ ressource, quantite }) => creer('span.lieu-objet', { 'data-ressource': ressource }, [
    creer('img', { src: adresse(imageDe(`icone-${ressource}`, ficheRessource(ressource)?.icone)), alt: nomDeRessource(ressource) }),
    creer('strong', { texte: String(quantite) }),
  ]));
  return creer('div.lieu-butin', {}, [creer('h3', { texte: texte(ZONE, 'lieu.butin') }), creer('div.lieu-objets', {}, objets)]);
}

function blocDEtoiles({ gagnees, max }) {
  const etoiles = Array.from({ length: max }, (_, i) => creer(`span.lieu-etoile${i < gagnees ? '.gagnee' : ''}`, { texte: '★' }));
  return creer('div.lieu-etoiles', { 'aria-label': texte(ZONE, 'lieu.etoiles', { n: gagnees, max }) }, etoiles);
}

function blocDeLignes(lignes) {
  return creer('div.lieu-lignes', {}, lignes.map(({ libelle, valeur }) => creer('div.lieu-ligne', {}, [
    creer('span', { texte: libelle }), creer('strong', { texte: String(valeur) }),
  ])));
}

function boutonDAction({ texte: libelle, faire, desactivee }, signal) {
  const bouton = creer('button.bouton.lieu-action', { type: 'button', texte: libelle, disabled: Boolean(desactivee) });
  surTap(bouton, () => {
    if (bouton.disabled) return;
    fermerPanneau(PANNEAU_DU_LIEU);
    faire?.();
  }, signal);
  return bouton;
}

function monterLeLieu({ sorte, id } = {}, signal) {
  const monteur = monteurs.get(sorte);
  const bloc = monteur ? monteur(id) : null;
  if (!bloc) {
    noter('lieu sans bloc', `${sorte}:${id}`);
    return null;
  }
  const image = bloc.image ? creer('img.lieu-image', { src: adresse(bloc.image), alt: '' }) : creer('div.lieu-image.vide');
  return creer('section.lieu', { 'data-sorte': sorte }, [
    creer('div.lieu-haut', {}, [
      image,
      creer('div.lieu-titre', {}, [
        creer('h2', { texte: bloc.nom }),
        bloc.etat ? creer('p.lieu-etat', { texte: bloc.etat }) : null,
        bloc.etoiles ? blocDEtoiles(bloc.etoiles) : null,
      ]),
    ]),
    bloc.force ? blocDeForce(bloc.force) : null,
    bloc.lignes?.length ? blocDeLignes(bloc.lignes) : null,
    bloc.butin?.length ? blocDeButin(bloc.butin) : null,
    ...[bloc.action, ...(bloc.actions || [])].filter(Boolean).map((action) => boutonDAction(action, signal)),
  ]);
}

declarerPanneau(PANNEAU_DU_LIEU, monterLeLieu);

ecouter(LIEU_DU_MONDE_TOUCHE, ({ sorte, id } = {}) => {
  fermerPanneau(PANNEAU_DU_LIEU);
  ouvrirPanneau(PANNEAU_DU_LIEU, { sorte, id });
});
