// Le panneau de l'étal du butin (etal.js), ouvert par le bouton de la fiche du magasin : en haut ce qui est posé
// (Reprendre), dessous le butin du stock (Poser), avec le prix et le temps avant la prochaine vente.
// Textes : data/tycoon/textes.fr.json. Mise en page : etal.css.

import { ecouter, surChaqueTic, texte } from '../socle/noyau/noyau.js';
import { apresSynchro, ficheRessource, nomDeRessource, quantite } from '../socle/economie/economie.js';
import { creer, declarerPanneau, ouvrirPanneau, surTap } from '../socle/interface/interface.js';
import { ZONE, batiment } from './etat.js';
import { magasinDeLEtal, objetsALEtal, peutPoser, placesDeLEtal, poser, poserTout, prixALEtal, prochaineVente, reprendre, ressourcesDuButin } from './etal.js';

const PANNEAU_DE_L_ETAL = 'etal_du_butin';
const FEUILLE_DE_STYLE = new URL('./etal.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);
const EVENEMENTS = ['ressource_changee', 'butin_vendu'];

function chargerLeStyle() {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
}

function ligne(id, nombre, cleDuBouton, possible, agir, signal) {
  const bouton = creer('button.bouton.etal-bouton', { type: 'button', texte: texte(ZONE, cleDuBouton) });
  bouton.disabled = !possible;
  surTap(bouton, agir, signal);
  return creer('li.etal-ligne', {}, [
    creer('img.etal-icone', { src: new URL(ficheRessource(id).icone, RACINE_DU_DEPOT).href, alt: '' }),
    creer('span.etal-nom', { texte: `${nombre} ${nomDeRessource(id)}` }),
    creer('span.etal-prix', { texte: texte(ZONE, 'etal.prix', { n: prixALEtal(id) }) }),
    bouton,
  ]);
}

function boutonToutPoser(enStock, signal) {
  if (!enStock.length) return null;
  const bouton = creer('button.bouton.etal-bouton.etal-tout', { type: 'button', texte: texte(ZONE, 'etal.poserTout') });
  bouton.disabled = !enStock.some(({ id }) => peutPoser(id));
  surTap(bouton, () => poserTout(), signal);
  return bouton;
}

function remplir(contenu, signal) {
  const posees = Object.entries(batiment(magasinDeLEtal()).etal);
  const enStock = ressourcesDuButin().filter((fiche) => quantite(fiche.id) >= 1);
  const attente = prochaineVente();
  contenu.replaceChildren(...[
    creer('h3.etal-sous-titre', { texte: texte(ZONE, 'etal.pose', { n: objetsALEtal(), max: placesDeLEtal() }) }),
    creer('p.etal-note', { texte: attente === null ? texte(ZONE, 'etal.vide') : texte(ZONE, 'etal.attente', { s: Math.ceil(attente) }) }),
    creer('ul.etal-liste', {}, posees.map(([id, n]) => ligne(id, n, 'etal.reprendre', true, () => reprendre(id), signal))),
    creer('h3.etal-sous-titre', { texte: texte(ZONE, 'etal.stock') }),
    boutonToutPoser(enStock, signal),
    enStock.length
      ? creer('ul.etal-liste', {}, enStock.map(({ id }) => ligne(id, Math.floor(quantite(id)), 'etal.poser', peutPoser(id), () => poser(id), signal)))
      : creer('p.etal-note', { texte: texte(ZONE, 'etal.rien') }),
  ].filter(Boolean));
}

function monter(parametres, signal) {
  chargerLeStyle();
  const contenu = creer('div.etal-contenu');
  let signature = '';
  const rafraichir = () => {
    const voulue = JSON.stringify([batiment(magasinDeLEtal()).etal, ressourcesDuButin().map(({ id }) => Math.floor(quantite(id))), Math.ceil(prochaineVente() ?? -1)]);
    if (voulue === signature) return;
    signature = voulue;
    remplir(contenu, signal);
  };
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, rafraichir));
  signal.addEventListener('abort', surChaqueTic(rafraichir));
  signal.addEventListener('abort', apresSynchro(() => rafraichir(0)));
  rafraichir();
  return creer('section.etal-panneau', {}, [creer('h2.etal-titre', { texte: texte(ZONE, 'etal.titre') }), contenu]);
}

declarerPanneau(PANNEAU_DE_L_ETAL, monter);

export function ouvrirLEtal() {
  return ouvrirPanneau(PANNEAU_DE_L_ETAL);
}
