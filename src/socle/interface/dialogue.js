// La boîte de dialogue du mentor (phase 7, missions Jorys 1 et 6 : tutoriel et bouton Aide ; document §3.9).
// En bas à gauche, au-dessus des boutons du bas : un portrait, un nom, une phrase, et des boutons (« Suite », « Passer »,
// « Montre-moi »…). Elle n'a pas de voile : la ville reste visible et on peut toujours la toucher. Dans un intérieur,
// elle se range en haut à droite, au-dessus de l'inventaire ; place « haut » la met en haut à gauche (scène de combat).
// Une seule boîte à la fois : une nouvelle remplace l'ancienne. Ce qu'elle dit vient de socle/progression.
// Phase 8, mission Jorys 9 : la boîte est un petit carnet de cuir ouvert, en bas à gauche, à côté du médaillon du
// mentor. Page de gauche : le chapitre du tutoriel et son avancée (option etape) ; page de droite : la phrase et
// les boutons. Le « – » la réduit à une ligne (option reduite, ou le joueur : elle reste réduite d'une phrase à
// l'autre) ; un toucher sur le portrait ou la ligne la rouvre.
// Une boîte fermée ou remplacée pendant qu'un doigt touche l'écran est cachée, puis retirée au lever du doigt
// (on cache, on ne retire pas : retirerApresLeDoigt). Mise en page : interface.css (.dialogue).
// V3 (mission JB1 : A2, A4) : réduite, la boîte montre la consigne (la dernière phrase, celle qui dit quoi toucher),
// pas le début coupé. Les boutons « en retrait » (Passer le tutoriel) ne sont jamais à côté de « Suite » : ils
// n'apparaissent que dans la boîte réduite, derrière « – ».
// V4-J2 : place peut aussi être un coin de l'écran ('haut-gauche', 'haut-droite', 'bas-gauche', 'bas-droite') ;
// socle/progression (placementDuGuidage.js) choisit le coin qui ne couvre ni ce que montre le halo, ni un bouton utile,
// et l'y pose (poserLeDialogueAuCoin), décalé le long du bord s'il le faut, ou réduit (reduireLeDialogue).

import { texte as texteDe } from '../noyau/noyau.js';
import { creer, retirerApresLeDoigt } from './elements.js';
import { surTap } from './tap.js';

const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const ZONE = 'socle/interface';

let boite = null; // { element, texte, fermeture }
let reduiteParLeJoueur = false; // le joueur a réduit la boîte : les suivantes s'ouvrent réduites, jusqu'à ce qu'il la rouvre

export function dialogueOuvert() {
  return Boolean(boite);
}

export function fermerDialogue() {
  if (!boite) return;
  boite.fermeture.abort();
  retirerApresLeDoigt(boite.element);
  boite = null;
}

function boutonDe({ texte, action, secondaire = false }, signal) {
  const bouton = creer(`button.bouton.dialogue-bouton${secondaire ? '.dialogue-secondaire' : ''}`, { type: 'button', texte });
  surTap(bouton, action, signal);
  return bouton;
}

// La page de gauche du carnet : son titre, le nom de l'étape (qui parle, sinon) et des points de progression.
function pageDeGauche(nom, etape) {
  const avancee = etape ? creer('i', { style: `width: ${Math.round((100 * etape.rang) / etape.total)}%` }) : null;
  // Dans un chapitre du tutoriel : « Chapitre n sur m », son nom et l'avancée dans ce chapitre ; sinon le carnet et qui parle.
  const titre = etape?.chapitre ? texteDe(ZONE, 'dialogue.chapitre', { n: etape.chapitre, total: etape.chapitres }) : texteDe(ZONE, 'dialogue.carnet');
  return creer('div.dialogue-page-gauche', {}, [
    creer('p.dialogue-carnet', { texte: titre }),
    creer('p.dialogue-nom', { texte: etape?.nom ?? nom }),
    etape ? creer('div.dialogue-points', {}, [avancee]) : null,
  ]);
}

// La dernière phrase d'un texte : la consigne (« Touche-le. »). Un texte d'une seule phrase est sa propre consigne.
export function consigneDe(texte) {
  const phrases = texte.split(/(?<=[.!?…](?:[\s\u00a0]?»)?)\s+/).filter((phrase) => phrase.trim());
  return phrases[phrases.length - 1] ?? texte;
}

const COINS = ['haut-gauche', 'haut-droite', 'bas-gauche', 'bas-droite'];

// Pose la boîte ouverte dans un coin de l'écran (V4-J2), à x et y px de la maquette de ses deux bords (les encoches du
// téléphone en plus). Le style posé ici passe devant les places écrites dans interface.css. Renvoie la boîte, ou null.
export function poserLeDialogueAuCoin(coin, { x = 8, y = 8 } = {}) {
  if (!boite || !COINS.includes(coin)) return null;
  const [vertical, cote] = coin.split('-');
  const style = boite.element.style;
  const bord = (n, encoche) => `calc(${Math.round(n * 10) / 10} * var(--u) + var(--encoche-${encoche}, 0px))`;
  style.top = vertical === 'haut' ? bord(y, 'haut') : 'auto';
  style.bottom = vertical === 'bas' ? bord(y, 'bas') : 'auto';
  style.left = cote === 'gauche' ? bord(x, 'gauche') : 'auto';
  style.right = cote === 'droite' ? bord(x, 'droite') : 'auto';
  boite.element.dataset.coin = coin;
  return boite.element;
}

// Réduit (ou rouvre) la boîte ouverte pour qu'elle laisse voir ce qu'elle montre, sans que cela compte comme un choix
// du joueur (V4-J2). Renvoie vrai si la boîte est réduite.
export function reduireLeDialogue(oui) {
  if (!boite) return false;
  reduire(boite.element, oui || reduiteParLeJoueur);
  return boite.element.classList.contains('dialogue-reduite');
}

function reduire(element, oui, parLeJoueur = false) {
  element.classList.toggle('dialogue-reduite', oui);
  if (parLeJoueur) reduiteParLeJoueur = oui;
}

// Affiche la boîte. portrait : chemin d'une image ; nom : qui parle ; texte : ce qu'il dit ;
// boutons : [{ texte, action, secondaire }] (le premier est le bouton principal) ; place : 'bas', 'haut' ou un coin ;
// auTap : ce que fait un tap sur la phrase ou le portrait (le conseil suivant, par exemple) ;
// etape : { chapitre, chapitres, nom, rang, total } pour le tutoriel (rang et total : dans le chapitre) ; reduite : la boîte s'ouvre réduite à une ligne ;
// enRetrait : des boutons montrés seulement dans la boîte réduite (Passer le tutoriel).
export function afficherDialogue({ portrait, nom, texte, boutons = [], place = 'bas', auTap = null, etape = null, reduite = false, enRetrait = [] }) {
  fermerDialogue();
  const fermeture = new AbortController();
  const ligne = creer(`p.dialogue-texte${auTap ? '.dialogue-touchable' : ''}`, { texte });
  const consigne = creer('p.dialogue-consigne', { texte: consigneDe(texte) });
  // Un ou deux boutons : ils se rangent à droite de la phrase, la boîte reste basse. Davantage : sous la phrase.
  const forme = boutons.length > 2 ? 'dialogue-large' : 'dialogue-compacte';
  const image = creer('img.dialogue-portrait', { src: new URL(portrait, RACINE_DU_DEPOT).href, alt: '' });
  const moins = creer('button.dialogue-reduire', { type: 'button', 'aria-label': texteDe(ZONE, 'dialogue.reduire'), texte: texteDe(ZONE, 'dialogue.moins') });
  const element = creer(`div.dialogue.dialogue-${COINS.includes(place) ? 'coin' : place}.${forme}`, { role: 'dialog', 'aria-label': nom }, [
    image,
    creer('div.dialogue-livre', {}, [
      pageDeGauche(nom, etape),
      creer('div.dialogue-corps', {}, [
        creer('p.dialogue-nom.dialogue-nom-court', { texte: nom }),
        ligne,
        consigne,
        boutons.length ? creer('div.dialogue-boutons', {}, boutons.map((bouton) => boutonDe(bouton, fermeture.signal))) : null,
        enRetrait.length ? creer('div.dialogue-en-retrait', {}, enRetrait.map((bouton) => boutonDe({ ...bouton, secondaire: true }, fermeture.signal))) : null,
      ]),
      moins,
    ]),
  ]);
  reduire(element, reduite || reduiteParLeJoueur);
  surTap(moins, () => reduire(element, true, true), fermeture.signal);
  // Réduite, un toucher sur le portrait ou la ligne la rouvre ; ouverte, il fait ce que demande auTap.
  for (const zone of [ligne, consigne, image]) {
    surTap(zone, () => {
      if (element.classList.contains('dialogue-reduite')) {
        reduire(element, false, true);
        element.dataset.ouverteParLeJoueur = 'oui'; // le placement ne la réduit plus (V4-J2)
      }
      else auTap?.();
    }, fermeture.signal);
  }
  document.getElementById('interface').append(element);
  boite = { element, texte: ligne, consigne, fermeture };
  poserLeDialogueAuCoin(place);
  return element;
}

// Change seulement la phrase de la boîte ouverte (un compte à rebours, par exemple), sans la refaire.
export function changerLeTexteDuDialogue(texte) {
  if (!boite || boite.texte.textContent === texte) return;
  boite.texte.textContent = texte;
  boite.consigne.textContent = consigneDe(texte);
}
