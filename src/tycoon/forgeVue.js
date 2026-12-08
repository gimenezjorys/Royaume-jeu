// L'écran de la forge (forge.js), ouvert par le bouton Forge de la fiche du forgeron : trois colonnes (arme, plastron,
// casque) ; dans chacune, une carte par qualité à forger et par pièce qu'on a, son bouton dedans (B17). En haut, la
// pièce en cours.
// Textes : data/tycoon/textes.fr.json. Mise en page : forge.css.

import { ecouter, lireDonnees, surChaqueTic, texte } from '../socle/noyau/noyau.js';
import { apresSynchro, ficheRessource, nomDeRessource } from '../socle/economie/economie.js';
import { ouvrirLesGemmes } from '../socle/economie/gemmesVue.js';
import { creer, declarerPanneau, ouvrirPanneau, surTap } from '../socle/interface/interface.js';
import { ZONE, batiment } from './etat.js';
import {
  ameliorerUnePiece, coutDAmelioration, coutDeForge, coutPourFinirLaForge, emplacementsDeForge, forger, idDePiece, niveauMaxDAmelioration,
  pieceEnForge, piecesEnStock, qualitesDeForge, raisonDeNePasAmeliorer, raisonDeNePasForger,
} from './forge.js';

const PANNEAU_DE_LA_FORGE = 'forge';
const FEUILLE_DE_STYLE = new URL('./forge.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);
const EVENEMENTS = ['ressource_changee', 'piece_forgee'];

function chargerLeStyle() {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
}

function texteDuCout(cout) {
  return Object.entries(cout).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Ce qu'apporte une pièce, lu dans la fiche d'équipement de la guerre : « Force +8, Vie +12 ».
function texteDuBonus(idPiece) {
  const bonus = lireDonnees('guerre').equipements[idPiece]?.bonus || {};
  return Object.entries(bonus).map(([nom, valeur]) => `${texte(ZONE, `forge.bonus.${nom}`)} +${valeur}`).join(', ');
}

function bouton(cleDuTexte, variables, possible, agir, signal) {
  const b = creer('button.bouton.forge-bouton', { type: 'button', texte: texte(ZONE, cleDuTexte, variables) });
  b.disabled = !possible;
  surTap(b, agir, signal);
  return b;
}

function icone(idPiece, qualite) {
  return creer(`img.forge-icone.forge-qualite-${qualite}`, { src: new URL(ficheRessource(idPiece).icone, RACINE_DU_DEPOT).href, alt: '' });
}

// Une qualité à forger : l'icône, le nom, le coût, et Forger (ou pourquoi pas).
function ligneDeForge(emplacement, qualite, signal) {
  const raison = raisonDeNePasForger(emplacement, qualite.id);
  const id = idDePiece(emplacement, qualite.id);
  const refus = raison ? texte(ZONE, `forge.refus.${raison}`, { n: qualite.niveauMin }) : null;
  return creer('li.forge-ligne', {}, [
    icone(id, qualite.id),
    creer('div.forge-infos', {}, [
      creer('p.forge-nom', { texte: nomDeRessource(id) }),
      creer('p.forge-detail', { texte: `${texteDuBonus(id)} · ${texteDuCout(coutDeForge(emplacement, qualite.id))}` }),
      refus && creer('p.forge-refus', { texte: refus }),
    ].filter(Boolean)),
    bouton('forge.forger', {}, !raison, () => forger(emplacement, qualite.id), signal),
  ]);
}

// Une pièce qu'on a : son nom, son bonus, et Améliorer en + n (ou pourquoi pas).
function ligneDePiece(piece, signal) {
  const raison = raisonDeNePasAmeliorer(piece.id);
  const suivante = piece.niveau + 1;
  const maximum = piece.niveau >= niveauMaxDAmelioration();
  const cout = maximum ? null : texteDuCout(coutDAmelioration(piece.id));
  return creer('li.forge-ligne.forge-piece', {}, [
    icone(piece.id, piece.qualite),
    creer('div.forge-infos', {}, [
      creer('p.forge-nom', { texte: `${nomDeRessource(piece.id)} · ${texte(ZONE, 'forge.possede', { n: piece.nombre })}` }),
      creer('p.forge-detail', { texte: `${texteDuBonus(piece.id)}${cout ? ` · ${cout}` : ''}` }),
      raison && raison !== 'cout' && creer('p.forge-refus', { texte: texte(ZONE, `forge.refus.${raison}`) }),
      raison === 'cout' && creer('p.forge-refus', { texte: texte(ZONE, 'forge.refus.cout') }),
    ].filter(Boolean)),
    maximum ? null : bouton('forge.ameliorer', { n: suivante }, !raison, () => ameliorerUnePiece(piece.id), signal),
  ].filter(Boolean));
}

function colonne(emplacement, signal) {
  const pieces = piecesEnStock().filter((piece) => piece.emplacement === emplacement);
  return creer('section.forge-colonne', {}, [
    creer('h3.forge-sous-titre', { texte: texte(ZONE, `forge.colonne.${emplacement}`) }),
    creer('ul.forge-liste', {}, qualitesDeForge().map((qualite) => ligneDeForge(emplacement, qualite, signal))),
    pieces.length ? creer('ul.forge-liste.forge-stock', {}, pieces.map((piece) => ligneDePiece(piece, signal))) : null,
  ].filter(Boolean));
}

// La pièce en cours (nom, secondes qui restent, Finir en gemmes) ou « la forge est libre ».
function enCours(signal) {
  const en = pieceEnForge();
  if (!en) return creer('p.forge-note', { texte: texte(ZONE, 'forge.file.vide') });
  return creer('div.forge-encours', {}, [
    creer('p.forge-note', { texte: texte(ZONE, 'forge.file', { piece: nomDeRessource(en.piece), s: Math.ceil(en.reste) }) }),
    bouton('forge.finir', { n: coutPourFinirLaForge() }, true, () => ouvrirLesGemmes({ onglet: 'accelerer' }), signal),
  ]);
}

function remplir(contenu, signal) {
  contenu.replaceChildren(
    enCours(signal),
    creer('div.forge-colonnes', {}, emplacementsDeForge().map((emplacement) => colonne(emplacement, signal))),
    creer('p.forge-note', { texte: texte(ZONE, 'forge.note') }),
  );
}

function monter(parametres, signal) {
  chargerLeStyle();
  const contenu = creer('div.forge-contenu');
  let signature = '';
  const rafraichir = () => {
    const en = pieceEnForge();
    const voulue = JSON.stringify([batiment('forgeron').niveau, en && [en.piece, Math.ceil(en.reste)], piecesEnStock().map((p) => [p.id, p.nombre]), emplacementsDeForge().map((e) => qualitesDeForge().map((q) => raisonDeNePasForger(e, q.id)))]);
    if (voulue === signature) return;
    signature = voulue;
    remplir(contenu, signal);
  };
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, rafraichir));
  signal.addEventListener('abort', surChaqueTic(rafraichir));
  signal.addEventListener('abort', apresSynchro(() => rafraichir(0)));
  rafraichir();
  return creer('section.forge-panneau', {}, [creer('h2.forge-titre', { texte: texte(ZONE, 'forge.titre') }), contenu]);
}

declarerPanneau(PANNEAU_DE_LA_FORGE, monter);

export function ouvrirLaForge() {
  return ouvrirPanneau(PANNEAU_DE_LA_FORGE);
}
