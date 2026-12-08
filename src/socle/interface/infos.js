// La fenêtre Infos d'un bâtiment (phase 7, mission Paulin 2), au milieu de l'écran (modèle des fenêtres) : son image, son
// nom, son niveau, son rôle en une phrase, ce qu'il fait en ce moment (sa production), ses travaux en cours, les
// villageois qui y travaillent (− et +, avec leur bonus), le héros qui y est posté (V1, P4), puis toutes ses actions (Améliorer, Entrer et celles de son
// domaine) : c'est aussi la fenêtre du bouton Plus. Elle se relit tant qu'elle est ouverte, sans remplacer un bouton
// qui reste le même (il peut être sous le doigt du joueur).

import { lireDonnees, texte } from '../noyau/noyau.js';
import { imageDuBatiment } from '../rendu/rendu.js';
import {
  affecter, herosPostables, herosPosteA, liberer, metierDe, metierDeHerosDuBatiment, peutAffecter, placesDeTravail, posterUnHeros, raisonDeNePasPoster,
  retirerLeHeros, travailDesVillageois, travailDuHeros, villageoisAffectes,
} from '../../ville/ville.js';
import { membre } from '../../guerre/guerre.js';
import { creer } from './elements.js';
import { declarerPanneau } from './panneaux.js';
import { surTap } from './tap.js';
import { texteDeDuree } from './duree.js';
import { PANNEAU_DES_INFOS } from './noms.js';
import { domaineDuBatiment, nomDuBatiment, ouvrirLaFenetreDuBatiment, roleDuBatiment } from './domaines.js';
import { actionsDuBatiment, agir, boutonDAction, remplirLeBouton } from './actions.js';

const ZONE = 'socle/interface';
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const POURCENT = 100;

// Ouvre la fenêtre Infos d'un bâtiment, au-dessus de ce qui est ouvert. Renvoie faux sans domaine déclaré.
export function ouvrirLesInfos(idBatiment) {
  return ouvrirLaFenetreDuBatiment(PANNEAU_DES_INFOS, idBatiment);
}

// Le bonus de production que donnent les villageois d'un bâtiment, en pour cent : leur travail, compté en villageois
// moyens selon leurs aptitudes (ville), fois le bonus d'un villageois moyen (data/socle/economie).
export function bonusDesVillageois(idBatiment) {
  return Math.round(travailDesVillageois(idBatiment) * lireDonnees('socle/economie').formules.bonusParVillageois * POURCENT);
}

// Le bonus que donne un héros posté, en pour cent (même calcul que les villageois).
export function bonusDuHeros(uid) {
  return Math.round(travailDuHeros(uid) * lireDonnees('socle/economie').formules.bonusParVillageois * POURCENT);
}

// La ligne du héros du bâtiment (V1, P4) : celui qui y travaille (Retirer), le meilleur libre à poster (Poster), ou aucun.
function herosDe(idBatiment) {
  const metier = metierDeHerosDuBatiment(idBatiment);
  if (!metier) return null;
  const poste = herosPosteA(idBatiment);
  if (poste) return { texte: texte(ZONE, 'infos.heros_poste', { nom: membre(poste)?.nom, bonus: bonusDuHeros(poste) }), bouton: 'infos.heros_retirer', actif: true };
  const libre = herosPostables(idBatiment)[0];
  const complet = raisonDeNePasPoster(idBatiment);
  if (libre && complet) return { texte: complet, bouton: 'infos.heros_poster', actif: false };
  if (libre) return { texte: texte(ZONE, 'infos.heros_libre', { nom: membre(libre)?.nom, bonus: bonusDuHeros(libre) }), bouton: 'infos.heros_poster', actif: true };
  return { texte: texte(ZONE, 'infos.heros_aucun', { metier: texte('ville', `heros_metier.${metier}`) }), bouton: 'infos.heros_poster', actif: false };
}

function texteDuNiveau(infos) {
  if (infos.renovation) return texte(ZONE, 'infos.renovation', infos.renovation);
  return texte(ZONE, 'infos.niveau', { n: infos.niveau });
}

// Les villageois du bâtiment, s'il emploie un métier de la ville : « Fermiers : 1 / 2 (+15 %) », avec − et +.
function travailDe(idBatiment) {
  if (!metierDe(idBatiment)) return null;
  const affectes = villageoisAffectes(idBatiment);
  const cle = affectes > 0 ? 'infos.villageois_bonus' : 'infos.villageois';
  return {
    texte: texte(ZONE, cle, { metier: texte('ville', `metier.${metierDe(idBatiment)}`), n: affectes, max: placesDeTravail(idBatiment), bonus: bonusDesVillageois(idBatiment) }),
    moins: affectes > 0,
    plus: peutAffecter(idBatiment),
  };
}

// Toutes les actions du bâtiment, sauf Infos (c'est ici).
function actionsDeLaFenetre(idBatiment) {
  return actionsDuBatiment(idBatiment).filter((action) => action.id !== 'infos');
}

function remplirLesActions(elements, idBatiment, signal) {
  const actions = actionsDeLaFenetre(idBatiment);
  const ids = actions.map((action) => action.id).join(' ');
  if (elements.actions.dataset.ids !== ids) {
    elements.actions.dataset.ids = ids;
    const toucher = (idAction) => () => { agir(idBatiment, idAction); remplir(elements, idBatiment, signal); };
    elements.actions.replaceChildren(...actions.map((action, rang) => boutonDAction(action, toucher(action.id), { rang, signal })));
  } else {
    actions.forEach((action, rang) => remplirLeBouton(elements.actions.children[rang], action));
  }
  elements.blocDesActions.hidden = !actions.length;
}

function remplir(elements, idBatiment, signal) {
  const domaine = domaineDuBatiment(idBatiment);
  if (!domaine) return;
  const infos = domaine.infosDuBatiment(idBatiment);
  const travail = travailDe(idBatiment);
  const heros = herosDe(idBatiment);
  const travaux = infos.chantier ? texte(ZONE, 'infos.travaux', { duree: texteDeDuree(infos.chantier.reste) }) : '';
  const signature = JSON.stringify([imageDuBatiment(idBatiment), texteDuNiveau(infos), infos.effet, travaux, travail, heros]);
  if (elements.racine.dataset.signature !== signature) {
    elements.racine.dataset.signature = signature;
    elements.image.src = new URL(imageDuBatiment(idBatiment), RACINE_DU_DEPOT).href;
    elements.niveau.textContent = texteDuNiveau(infos);
    elements.effet.textContent = infos.effet;
    elements.travaux.textContent = travaux;
    elements.travaux.hidden = !travaux;
    elements.travail.hidden = !travail;
    if (travail) {
      elements.travailTexte.textContent = travail.texte;
      elements.moins.disabled = !travail.moins;
      elements.plus.disabled = !travail.plus;
    }
    elements.heros.hidden = !heros;
    if (heros) {
      elements.herosTexte.textContent = heros.texte;
      elements.herosBouton.textContent = texte(ZONE, heros.bouton);
      elements.herosBouton.disabled = !heros.actif;
    }
  }
  remplirLesActions(elements, idBatiment, signal);
}

function petitBouton(classe, cle, signal, auTap) {
  const bouton = creer(`button.bouton.${classe}`, { type: 'button', texte: texte(ZONE, cle) });
  surTap(bouton, auTap, signal);
  return bouton;
}

function monter({ idBatiment }, signal) {
  if (!domaineDuBatiment(idBatiment)) return null;
  const elements = {
    image: creer('img.infos-image', { alt: '' }),
    niveau: creer('p.infos-niveau'),
    effet: creer('p.infos-effet'),
    travaux: creer('p.infos-travaux'),
    travailTexte: creer('span.infos-travail-texte'),
    actions: creer('div.infos-actions'),
  };
  const relire = () => remplir(elements, idBatiment, signal);
  elements.moins = petitBouton('infos-moins', 'villageois.moins', signal, () => { liberer(idBatiment); relire(); });
  elements.plus = petitBouton('infos-plus', 'villageois.plus', signal, () => { affecter(idBatiment); relire(); });
  elements.travail = creer('div.infos-travail', {}, [elements.moins, elements.travailTexte, elements.plus]);
  elements.herosTexte = creer('span.infos-travail-texte');
  elements.herosBouton = petitBouton('infos-heros', 'infos.heros_poster', signal, () => {
    if (herosPosteA(idBatiment)) retirerLeHeros(idBatiment);
    else posterUnHeros(idBatiment);
    relire();
  });
  elements.heros = creer('div.infos-travail.infos-heros-ligne', {}, [elements.herosTexte, elements.herosBouton]);
  elements.blocDesActions = creer('div.infos-bloc-actions', {}, [creer('h3.infos-sous-titre', { texte: texte(ZONE, 'infos.actions') }), elements.actions]);
  const role = roleDuBatiment(idBatiment);
  const titres = creer('div.infos-titres', {}, [elements.niveau, role && creer('p.infos-role', { texte: role })]);
  elements.racine = creer('div.infos', { 'data-batiment': idBatiment }, [
    creer('h2', { texte: nomDuBatiment(idBatiment) }),
    creer('div.infos-entete', {}, [elements.image, titres]),
    elements.effet, elements.travaux, elements.travail, elements.heros, elements.blocDesActions,
  ]);
  relire();
  const minuterie = setInterval(relire, lireDonnees(ZONE).ecrans.rafraichissementMs);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  return elements.racine;
}

declarerPanneau(PANNEAU_DES_INFOS, monter);
