// Écran des héros à recruter à la taverne : chaque candidat avec son image (son portrait du registre d'images, mission
// Jorys 8 : portraitDuCombattant de la guerre ; l'ancien SVG tant qu'il n'y est pas), son nom, sa rareté, ses statistiques
// et sa capacité, et un bouton « Recruter » (gratuit, B7). Ce qu'il montre vient de la ville (candidats) et
// des fiches de la guerre (data/guerre : heros, raretes, et leurs textes).
// Il s'ouvre par le bouton Recruter de la taverne, sur la ville, et depuis l'avis de recrutement dans sa pièce.
// V1 (mission Paulin 3) : deux onglets, « Héros de passage » (chaque carte dit quand le héros repart) et « Coffres »
// (les trois coffres de la ville, leurs clés, l'attente et son prix en gemmes, le bouton Chances ; ouvert par le
// bouton Coffres de la taverne : ouvrirPanneau(PANNEAU_DES_HEROS, { onglet: 'coffres' })).

import { formatDeLaLangue, lireDonnees, texte } from '../noyau/noyau.js';
import {
  chancesDuCoffre, clesPossedees, coffreEnAttente, coffresOuverts, coffresPossedes, dureeDAttente, herosCandidats, lancerLAttente,
  ouverturesAvantLaGarantie, ouvrirUnCoffre, raretesDesCoffres, raisonDeNePasOuvrir, recrutementOuvert, recruterALaTaverne,
  secondesAvantNouveauxHeros,
} from '../../ville/ville.js';
import { accepterOffre, coutPourFinir, nomDeRessource } from '../economie/economie.js';
import { portraitDuCombattant } from '../../guerre/guerre.js';
import { creer } from './elements.js';
import { PANNEAU_DES_HEROS } from './noms.js';
import { declarerPanneau } from './panneaux.js';
import { surTap } from './tap.js';
import { texteDeDuree } from './duree.js';
import { imageDe, reveler } from '../effets/effets.js';

const ZONE = 'socle/interface';
const GUERRE = 'guerre';
const STATISTIQUES = ['vie', 'force', 'defense', 'agilite']; // les noms des fiches de data/guerre (heros)
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const PRECISION = 10;
const VILLE = 'ville';

// Les statistiques de départ d'un héros (niveau 1, sans équipement) : sa fiche × le multiplicateur de sa rareté.
function statistiquesDeDepart(fiche) {
  const multiplicateur = lireDonnees(GUERRE).raretes[fiche.rarete].multiplicateur;
  return STATISTIQUES.map((id) => {
    const precision = id === 'vie' ? 1 : PRECISION; // la vie s'affiche entière (T2, bug 2 : « Vie 93,8 »)
    const valeur = Math.round(fiche[id] * multiplicateur * precision) / precision;
    return texte(ZONE, 'heros.stat', { nom: texte(GUERRE, `statistique.${id}.nom`), n: valeur.toLocaleString(formatDeLaLangue()) });
  }).join(' · ');
}

function carteDuCandidat(candidat, signal, rafraichir) {
  const fiche = lireDonnees(GUERRE).heros[candidat.fiche];
  const recruter = creer('button.bouton.heros-recruter', { type: 'button', texte: texte(ZONE, 'heros.recruter') });
  surTap(recruter, () => { recruterALaTaverne(candidat.id); rafraichir(); }, signal);
  return creer('li.heros-candidat', { 'data-candidat': candidat.id, 'data-rarete': fiche.rarete, style: `--rarete: ${lireDonnees(GUERRE).raretes[fiche.rarete].couleur}` }, [
    creer('img.heros-image', { src: new URL(portraitDuCombattant('heros', fiche.id), RACINE_DU_DEPOT).href, alt: '' }),
    creer('div.heros-infos', {}, [
      creer('p.heros-nom', { texte: texte(GUERRE, `heros.${fiche.id}.nom`) }),
      creer('p.heros-rarete', { texte: texte(GUERRE, `rarete.${fiche.rarete}`) }),
      creer('p.heros-stats', { texte: statistiquesDeDepart(fiche) }),
      creer('p.heros-capacite', { texte: texte(ZONE, 'heros.capacite', { nom: texte(GUERRE, `capacite.${fiche.capacite}`) }) }),
      creer('p.heros-depart', { texte: texte(ZONE, 'heros.depart', { duree: texteDeDuree(secondesAvantNouveauxHeros()) }) }),
      recruter,
    ]),
  ]);
}

function remplir(corps, signal) {
  const signature = JSON.stringify([recrutementOuvert(), herosCandidats(), Math.ceil(secondesAvantNouveauxHeros() / 60)]);
  if (corps.dataset.signature === signature) return;
  corps.dataset.signature = signature;
  const rafraichir = () => { corps.dataset.signature = ''; remplir(corps, signal); };
  if (!recrutementOuvert()) {
    corps.replaceChildren(creer('p.heros-ferme', { texte: texte(ZONE, 'heros.ferme') }));
    return;
  }
  const liste = herosCandidats().length
    ? creer('ul.heros-liste', {}, herosCandidats().map((c) => carteDuCandidat(c, signal, rafraichir)))
    : creer('p.heros-vide', { texte: texte(ZONE, 'heros.vide') });
  corps.replaceChildren(
    creer('p.heros-explication', { texte: texte(ZONE, 'heros.explication') }),
    liste,
    creer('p.heros-prochains', { texte: texte(ZONE, 'heros.prochains', { duree: texteDeDuree(secondesAvantNouveauxHeros()) }) }),
  );
}

// ----- Onglet Coffres -----

let dernierGain = null; // le résultat du dernier coffre ouvert, montré en haut de l'onglet
let gainRevele = null; // le gain dont l'effet « révéler » (socle/effets, B4) a déjà été joué
let chancesVues = null; // la rareté dont les chances sont dépliées

function avecLaRarete(resultat, rarete) {
  return resultat ? { ...resultat, rarete } : null;
}

function texteDuGain(resultat) {
  if (!resultat) return '';
  const { sorte } = resultat;
  if (sorte === 'heros') return texte(ZONE, resultat.nouveau ? 'coffres.gagne.heros' : 'coffres.gagne.etoile', { nom: texte(GUERRE, `heros.${resultat.id}.nom`) });
  if (sorte === 'accelerateur') return texte(ZONE, 'coffres.gagne.accelerateur', { n: resultat.nombre, m: resultat.minutes });
  return texte(ZONE, `coffres.gagne.${sorte}`, { n: resultat.nombre, nom: nomDeRessource(resultat.id).toLowerCase() });
}

function texteDeChance({ sorte, pourcent, lot, raretes }) {
  const p = pourcent.toLocaleString(formatDeLaLangue());
  const ligne = texte(ZONE, `coffres.chance.${sorte}`, { p, n: lot.nombre, m: lot.minutes, nom: lot.id ? nomDeRessource(lot.id).toLowerCase() : '' });
  if (!raretes.length) return ligne;
  const detail = raretes.map((r) => texte(ZONE, 'coffres.chance.rarete', { rarete: texte(GUERRE, `rarete.${r.rarete}`), p: r.pourcent.toLocaleString(formatDeLaLangue()) }));
  return `${ligne} (${detail.join(', ')})`;
}

function bouton(classe, libelle, auTap, signal, rafraichir, actif = true) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: libelle, ...(actif ? {} : { disabled: '' }) });
  if (actif) surTap(element, () => { auTap(); rafraichir(); }, signal);
  return element;
}

function boutonsDuCoffre(rarete, signal, rafraichir) {
  const attente = coffreEnAttente();
  if (attente?.rarete === rarete) {
    if (attente.reste <= 0) return [bouton('coffre-ouvrir', texte(ZONE, 'coffres.ouvrir'), () => { dernierGain = avecLaRarete(ouvrirUnCoffre(rarete), rarete); }, signal, rafraichir)];
    return [
      creer('p.coffre-minuterie', { texte: texte(ZONE, 'coffres.attente', { duree: texteDeDuree(attente.reste) }) }),
      bouton('coffre-finir', texte(ZONE, 'coffres.finir', { n: coutPourFinir(attente.reste) }), () => accepterOffre('coffres', 'attente'), signal, rafraichir),
    ];
  }
  return [
    bouton('coffre-cle', texte(ZONE, 'coffres.cle'), () => { dernierGain = avecLaRarete(ouvrirUnCoffre(rarete, { cle: true }), rarete); }, signal, rafraichir, raisonDeNePasOuvrir(rarete, { cle: true }) === null),
    bouton('coffre-attendre', texte(ZONE, 'coffres.attendre', { duree: texteDeDuree(dureeDAttente(rarete)) }), () => lancerLAttente(rarete), signal, rafraichir, raisonDeNePasOuvrir(rarete) === null),
  ];
}

// L'image du coffre (registre d'images) ; en attendant, un coffre dessiné, teinté de sa rareté.
function imageDuCoffre(id) {
  const chemin = imageDe(id);
  return chemin ? creer('img.coffre-peint', { src: new URL(chemin, RACINE_DU_DEPOT).href, alt: '' }) : creer('div.coffre-image', { 'aria-hidden': 'true' });
}

function carteDuCoffre(rarete, signal, rafraichir) {
  const couleur = lireDonnees(VILLE).coffres.couleurs[rarete];
  const chances = bouton('coffre-chances', texte(ZONE, 'coffres.chances'), () => { chancesVues = chancesVues === rarete ? null : rarete; }, signal, rafraichir);
  const enfants = [
    creer('p.heros-nom', { texte: texte(VILLE, `coffres.${rarete}`) }),
    creer('p.coffre-compte', { texte: texte(ZONE, 'coffres.possedes', { n: coffresPossedes(rarete), c: clesPossedees(rarete) }) }),
    creer('div.coffre-boutons', {}, [...boutonsDuCoffre(rarete, signal, rafraichir), chances]),
  ];
  if (chancesVues === rarete) enfants.push(creer('ul.coffre-chances-liste', {}, chancesDuCoffre(rarete).map((c) => creer('li', { texte: texteDeChance(c) }))));
  return creer('li.heros-candidat.coffre', { 'data-coffre': rarete, style: `--rarete: ${couleur}` }, [
    imageDuCoffre(`coffre-${rarete}`),
    creer('div.heros-infos', {}, enfants),
  ]);
}

function remplirLesCoffres(corps, signal) {
  const attente = coffreEnAttente();
  const signature = JSON.stringify(['coffres', coffresOuverts(), raretesDesCoffres().map((r) => [coffresPossedes(r), clesPossedees(r)]), attente && [attente.rarete, Math.ceil(attente.reste)], dernierGain, chancesVues]);
  if (corps.dataset.signature === signature) return;
  corps.dataset.signature = signature;
  const rafraichir = () => { corps.dataset.signature = ''; remplirLesCoffres(corps, signal); };
  if (!coffresOuverts()) {
    corps.replaceChildren(creer('p.heros-ferme', { texte: texte(ZONE, 'coffres.ferme') }));
    return;
  }
  const gain = dernierGain ? creer('div.coffre-gain', {}, [imageDuCoffre(`coffre-${dernierGain.rarete}-ouvert`), creer('p', { texte: texteDuGain(dernierGain) })]) : null;
  corps.replaceChildren(
    ...(gain ? [gain] : []),
    creer('p.heros-explication', { texte: texte(ZONE, 'coffres.explication') }),
    creer('ul.heros-liste', {}, raretesDesCoffres().map((r) => carteDuCoffre(r, signal, rafraichir))),
    creer('p.heros-prochains', { texte: texte(ZONE, 'coffres.garantie', { n: ouverturesAvantLaGarantie() }) }),
  );
  // Le coffre tremble, s'ouvre, puis l'éclat de sa rareté (une fois par coffre ouvert).
  if (gain && gainRevele !== dernierGain) {
    gainRevele = dernierGain;
    reveler(gain, dernierGain.rarete);
  }
}

const ONGLETS = { heros: remplir, coffres: remplirLesCoffres };

function monter({ onglet } = {}, signal) {
  let ouvert = ONGLETS[onglet] ? onglet : 'heros';
  dernierGain = null;
  chancesVues = null;
  const corps = creer('div.heros-corps');
  const boutons = Object.keys(ONGLETS).map((id) => creer('button.profil-onglet', { type: 'button', 'data-onglet': id, texte: texte(ZONE, `heros.onglet.${id}`) }));
  const afficher = () => {
    for (const b of boutons) b.classList.toggle('actif', b.dataset.onglet === ouvert);
    corps.dataset.signature = '';
    ONGLETS[ouvert](corps, signal);
  };
  for (const b of boutons) surTap(b, () => { ouvert = b.dataset.onglet; afficher(); }, signal);
  afficher();
  const minuterie = setInterval(() => ONGLETS[ouvert](corps, signal), lireDonnees(ZONE).ecrans.rafraichissementMs * 4);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  return creer('section.heros-taverne', {}, [
    creer('h2.heros-titre', { texte: texte(ZONE, 'heros.titre') }),
    creer('div.profil-onglets', { role: 'tablist' }, boutons),
    corps,
  ]);
}

declarerPanneau(PANNEAU_DES_HEROS, monter);
