// L'écran de l'album (album.js) : une page par catégorie, une case par entrée, grisée tant qu'elle n'est pas trouvée.
// Il s'ouvre par le bouton « Album » de la fiche de l'entrepôt (src/tycoon) avec ouvrirLAlbum().
// Un butin rare trouvé s'annonce par un message court. Textes : data/socle/economie/textes.fr.json. Mise en page : album.css.

import { ecouter, texte } from '../noyau/noyau.js';
import { afficherMessage, creer, declarerPanneau, ouvrirPanneau } from '../interface/interface.js';
import { nomDeRessource } from './ressources.js';
import { pagesDeLAlbum } from './album.js';
import { apresSynchro } from './gestes.js';

const ZONE = 'socle/economie';
export const PANNEAU_DE_L_ALBUM = 'album';
const FEUILLE_DE_STYLE = new URL('./album.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const EVENEMENTS = ['album_nouvelle_entree', 'partie_chargee'];

function chargerLeStyle() {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
}

function caseDeLEntree(entree) {
  return creer(entree.trouvee ? 'li.album-case' : 'li.album-case.album-cachee', {}, [
    creer('img.album-image', { src: new URL(entree.image, RACINE_DU_DEPOT).href, alt: '' }),
    creer('span.album-nom', { texte: entree.trouvee ? entree.nom : texte(ZONE, 'album.inconnu') }),
  ]);
}

function sectionDeLaPage(page) {
  return creer('section.album-page', {}, [
    creer('h3.album-sous-titre', { texte: texte(ZONE, 'album.compte', { page: page.nom, n: page.trouvees, total: page.total }) }),
    creer('ul.album-grille', {}, page.entrees.map(caseDeLEntree)),
  ]);
}

function monter(parametres, signal) {
  chargerLeStyle();
  const contenu = creer('div.album-contenu');
  let signature = '';
  const remplir = () => {
    const pages = pagesDeLAlbum();
    const voulu = JSON.stringify(pages);
    if (voulu === signature) return;
    signature = voulu;
    contenu.replaceChildren(...pages.map(sectionDeLaPage));
  };
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, remplir));
  // Partie commune (phase 9) : chez un suiveur, une entrée trouvée arrive avec l'état du meneur.
  signal.addEventListener('abort', apresSynchro(remplir, ['socle/economie']));
  remplir();
  return creer('section.album-panneau', {}, [creer('h2.album-titre', { texte: texte(ZONE, 'album.titre') }), contenu]);
}

declarerPanneau(PANNEAU_DE_L_ALBUM, monter);

export function ouvrirLAlbum() {
  return ouvrirPanneau(PANNEAU_DE_L_ALBUM);
}

// Un message court quand du butin rare entre au stock.
ecouter('butin_rare_trouve', ({ butin }) => {
  const liste = Object.entries(butin).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
  afficherMessage(ZONE, 'butin.trouve', { liste });
});
