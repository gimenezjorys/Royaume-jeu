// La fenêtre Améliorer d'un bâtiment (phase 7, mission Paulin 2), au milieu de l'écran (modèle des fenêtres) : le niveau
// actuel et le suivant, ce que ça change (« 12 blé par minute → 24 blé par minute ») et ce que ça débloque, le coût (ce
// qui manque en rouge), la durée et le gros bouton Améliorer ; pendant un chantier, le temps qui reste et, quand le domaine
// le propose, Finir tout de suite en gemmes. Une ruine se retape en une fois (V4-J1) : « En ruine », son bouton Retaper.
// Un bouton Améliorer impossible reste là, grisé : le toucher dit pourquoi. La fenêtre se relit tant qu'elle est ouverte
// (les travaux avancent), sans jamais remplacer ses boutons (ils peuvent être sous le doigt du joueur).
// Quand un gérant est embauché, une ligne rappelle qu'il ne lance jamais d'amélioration (V1, mission Paulin P2).
// Ce qu'elle montre vient du domaine du bâtiment (infosDuBatiment, ameliorer : docs/contrats.md).

import { lireDonnees, texte } from '../noyau/noyau.js';
import { GEMME, ficheRessource, quantite } from '../economie/economie.js';
import { lotManquant } from '../economie/gemmes.js';
import { boutonCompleter } from '../economie/gemmesVue.js';
import { imageDuBatiment } from '../rendu/rendu.js';
import { creer } from './elements.js';
import { declarerPanneau } from './panneaux.js';
import { surTap } from './tap.js';
import { nombre, texteDeDuree } from './nombres.js';
import { afficherMessage } from './messages.js';
import { PANNEAU_D_AMELIORATION } from './noms.js';
import { domaineDuBatiment, nomDuBatiment, ouvrirLaFenetreDuBatiment } from './domaines.js';
import { motDAmeliorer } from './actions.js';
import { gerantsEmbauches } from '../../ville/ville.js';

const ZONE = 'socle/interface';
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const POURCENT = 100;

// La durée d'une amélioration : « tout de suite » quand elle ne prend aucun temps (les premières, phase 8).
function texteDeLaDuree(secondes) {
  return secondes > 0 ? texte(ZONE, 'amelioration.duree', { duree: texteDeDuree(secondes) }) : texte(ZONE, 'amelioration.immediate');
}

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

// Ouvre la fenêtre Améliorer d'un bâtiment, au-dessus de ce qui est ouvert. Renvoie faux sans domaine déclaré.
export function ouvrirLAmelioration(idBatiment) {
  return ouvrirLaFenetreDuBatiment(PANNEAU_D_AMELIORATION, idBatiment);
}

// « Niveau 1 → 2 », « Niveau 10 » au plus haut, ou « En ruine » pour une ruine à retaper.
function texteDuNiveau(infos) {
  const { renovation } = infos;
  if (renovation) return texte(ZONE, 'amelioration.renovation');
  if (!infos.cout && !infos.chantier) return texte(ZONE, 'amelioration.au_max', { n: infos.niveau });
  return texte(ZONE, 'amelioration.niveau', { n: infos.niveau, suivant: infos.chantier?.niveau ?? infos.niveau + 1 });
}

// Ce que ça change : l'effet actuel et le suivant ; pour une ruine, ce qu'elle fera une fois rénovée. Rien quand le
// niveau suivant ne fait que débloquer (le manoir : sa ligne « Débloque » le dit).
function texteDuChangement(infos) {
  if (!infos.effetSuivant) return infos.effet;
  if (infos.debloque && infos.debloque === infos.effetSuivant) return '';
  if (infos.renovation) return texte(ZONE, 'amelioration.apres', { effet: infos.effetSuivant });
  return texte(ZONE, 'amelioration.effet', { actuel: infos.effet, suivant: infos.effetSuivant });
}

// Une ressource du coût : son icône et le nombre, ou ce qu'on a sur ce qu'il faut, en rouge, quand il en manque.
function articleDuCout(idRessource, cout) {
  const aEnStock = Math.floor(quantite(idRessource));
  const manque = aEnStock < cout;
  return creer(`li${manque ? '.manque' : ''}`, { 'data-ressource': idRessource }, [
    creer('img', { src: adresse(ficheRessource(idRessource).icone), alt: '' }),
    creer('span', { texte: manque ? texte(ZONE, 'amelioration.manque', { a: nombre(aEnStock), n: nombre(cout) }) : nombre(cout) }),
  ]);
}

// Ce que montre la fenêtre : on ne la relit que si cela change.
function vue(infos) {
  const travaux = Boolean(infos.chantier);
  return {
    image: imageDuBatiment(infos.id),
    niveau: texteDuNiveau(infos),
    changement: texteDuChangement(infos),
    debloque: infos.debloque || '',
    gerant: gerantsEmbauches().length ? texte(ZONE, 'amelioration.gerant') : '',
    cout: !travaux && infos.cout ? Object.entries(infos.cout).map(([id, n]) => [id, n, Math.min(n, Math.floor(quantite(id)))]) : null,
    duree: !travaux && infos.cout ? texteDeLaDuree(infos.duree) : '',
    travaux: travaux ? texte(ZONE, 'amelioration.travaux', { duree: texteDeDuree(infos.chantier.reste) }) : '',
    avance: travaux ? Math.round((1 - infos.chantier.reste / Math.max(1, infos.chantier.duree)) * POURCENT) : 0,
    raison: !travaux && infos.blocage ? infos.texteDuBlocage || '' : '',
    blocage: !travaux && infos.blocage ? infos.blocage : '',
    lancer: !travaux && infos.cout ? motDAmeliorer(infos) : null,
    impossible: Boolean(infos.blocage),
    manque: !travaux && infos.cout && infos.blocage === 'cout' ? lotManquant(infos.cout) : {},
    gemmes: Math.floor(quantite(GEMME)),
    finir: travaux && infos.finir ? texte(ZONE, 'amelioration.finir', { n: nombre(infos.finir.cout) }) : null,
  };
}

function montrerLeTexte(element, valeur) {
  element.textContent = valeur;
  element.hidden = !valeur;
}

function remplir(elements, idBatiment) {
  const domaine = domaineDuBatiment(idBatiment);
  if (!domaine) return;
  const v = vue(domaine.infosDuBatiment(idBatiment));
  const signature = JSON.stringify(v);
  if (elements.racine.dataset.signature === signature) return;
  elements.racine.dataset.signature = signature;
  elements.image.src = adresse(v.image);
  montrerLeTexte(elements.niveau, v.niveau);
  montrerLeTexte(elements.changement, v.changement);
  montrerLeTexte(elements.debloque, v.debloque);
  montrerLeTexte(elements.gerant, v.gerant);
  elements.prix.hidden = !v.cout;
  if (v.cout) elements.cout.replaceChildren(...v.cout.map(([id, n]) => articleDuCout(id, n)));
  montrerLeTexte(elements.duree, v.duree);
  elements.chantier.hidden = !v.travaux;
  elements.travaux.textContent = v.travaux;
  elements.avance.style.setProperty('--avance', v.avance);
  montrerLeTexte(elements.raison, v.raison);
  elements.raison.dataset.blocage = v.blocage; // le niveau maximum n'est pas une erreur : pas de rouge (B19)
  elements.completer.replaceChildren(...[boutonCompleter(v.manque, () => remplir(elements, idBatiment))].filter(Boolean)); // R4 : Compléter en gemmes
  elements.lancer.hidden = !v.lancer;
  elements.lancer.textContent = v.lancer || '';
  elements.lancer.classList.toggle('impossible', v.impossible);
  elements.lancer.setAttribute('aria-disabled', String(v.impossible));
  elements.finir.hidden = !v.finir;
  elements.finirTexte.textContent = v.finir || '';
}

// Le gros bouton : lance l'amélioration (ou la rénovation d'une ruine), ou dit pourquoi c'est impossible.
function lancer(idBatiment) {
  const domaine = domaineDuBatiment(idBatiment);
  const infos = domaine?.infosDuBatiment(idBatiment);
  if (!infos?.cout || infos.chantier) return;
  if (infos.blocage) afficherMessage(ZONE, 'actions.raison', { texte: infos.texteDuBlocage || '' });
  else domaine.ameliorer(idBatiment);
}

// Finir tout de suite : ce que le domaine propose pour ce chantier (le tycoon ouvre l'écran des gemmes), relu au tap.
function finir(idBatiment) {
  domaineDuBatiment(idBatiment)?.infosDuBatiment(idBatiment).finir?.auTap();
}

function monter({ idBatiment }, signal) {
  if (!domaineDuBatiment(idBatiment)) return null;
  const elements = {
    image: creer('img.amelioration-image', { alt: '' }),
    niveau: creer('p.amelioration-niveau'),
    changement: creer('p.amelioration-effet'),
    debloque: creer('p.amelioration-debloque'),
    gerant: creer('p.amelioration-gerant'),
    cout: creer('ul.amelioration-cout'),
    duree: creer('p.amelioration-duree'),
    travaux: creer('p.amelioration-travaux'),
    avance: creer('div.amelioration-avance'),
    raison: creer('p.amelioration-raison'),
    completer: creer('div.amelioration-completer'),
    lancer: creer('button.bouton.amelioration-lancer', { type: 'button', 'data-action': 'ameliorer' }),
    finirTexte: creer('span'),
    finir: creer('button.bouton.amelioration-finir', { type: 'button', 'data-action': 'finir' }),
  };
  elements.finir.append(elements.finirTexte, creer('img.amelioration-gemme', { src: adresse(ficheRessource(GEMME).icone), alt: '' }));
  elements.prix = creer('div.amelioration-prix', {}, [creer('span.amelioration-titre-cout', { texte: texte(ZONE, 'amelioration.cout') }), elements.cout, elements.duree]);
  elements.chantier = creer('div.amelioration-chantier', {}, [elements.travaux, creer('div.amelioration-barre', {}, [elements.avance])]);
  const titres = creer('div.amelioration-titres', {}, [elements.niveau, elements.changement, elements.debloque, elements.gerant]);
  elements.racine = creer('div.amelioration', { 'data-batiment': idBatiment }, [
    creer('h2', { texte: nomDuBatiment(idBatiment) }),
    creer('div.amelioration-entete', {}, [elements.image, titres]),
    elements.prix, elements.chantier, elements.raison, elements.completer, elements.lancer, elements.finir,
  ]);
  surTap(elements.lancer, () => { lancer(idBatiment); remplir(elements, idBatiment); }, signal);
  surTap(elements.finir, () => finir(idBatiment), signal);
  remplir(elements, idBatiment);
  const minuterie = setInterval(() => remplir(elements, idBatiment), lireDonnees(ZONE).ecrans.rafraichissementMs);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  return elements.racine;
}

declarerPanneau(PANNEAU_D_AMELIORATION, monter);
