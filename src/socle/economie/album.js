// Album de collection (document §4) : récoltes, trésors (matériaux rares), équipements et bêtes, à compléter.
// Une ressource y est trouvée dès sa première entrée dans le stock (les « vues » du stock) ; une bête, dès son adoption.
// Pages : data/socle/economie/equilibrage.json, clé album. L'écran de l'album est albumVue.js.

import { ecouter, emettre, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { estDecouverte, ficheRessource, listeDesRessources, nomDeRessource } from './ressources.js';
// Seul module de la guerre lu ici : images.js n'importe que le noyau et les effets, il ne refait pas la boucle d'imports.
import { portraitDuCombattant } from '../../guerre/images.js';

// Les bêtes de la ménagerie, lues dans les données et l'état de la guerre (tout le monde lit l'état, docs/contrats.md).
// On n'importe pas src/guerre ici : la guerre importe l'économie, et l'import en retour casse l'ordre de chargement.
// L'image : le portrait de la bête au registre d'images (mission Jorys 8), sinon son image en pied, sinon l'ancien SVG.
function fichesDesBetes() {
  return Object.entries(lireDonnees('guerre').betes || {})
    .filter(([cle]) => !cle.startsWith('_'))
    .map(([id]) => ({ id, nom: texte('guerre', `bete.${id}.nom`), image: portraitDuCombattant('bete', id) }));
}

function idsDesBetesAdoptees() {
  return (partieDe('guerre')?.betes || []).map((bete) => bete.id);
}

const ZONE = 'socle/economie';

function betesTrouvees() {
  return partieDe(ZONE).album?.betes || {};
}

function entreeDeRessource(fiche) {
  return { id: fiche.id, nom: nomDeRessource(fiche.id), image: fiche.icone, trouvee: estDecouverte(fiche.id) };
}

function entreesDeLaPage(page) {
  if (page.betes) return fichesDesBetes().map((bete) => ({ ...bete, trouvee: Boolean(betesTrouvees()[bete.id]) }));
  return listeDesRessources().filter((fiche) => page.types.includes(fiche.type)).map(entreeDeRessource);
}

// Les pages de l'album : [{ id, nom, entrees: [{ id, nom, image, trouvee }], trouvees, total }].
export function pagesDeLAlbum() {
  return lireDonnees(ZONE).album.pages.map((page) => {
    const entrees = entreesDeLaPage(page);
    return { id: page.id, nom: texte(ZONE, `album.page.${page.id}`), entrees, trouvees: entrees.filter((e) => e.trouvee).length, total: entrees.length };
  });
}

// { trouvees, total } pour tout l'album.
export function avanceeDeLAlbum() {
  return pagesDeLAlbum().reduce((somme, page) => ({ trouvees: somme.trouvees + page.trouvees, total: somme.total + page.total }), { trouvees: 0, total: 0 });
}

function pageDeLaRessource(idRessource) {
  const { type } = ficheRessource(idRessource);
  return lireDonnees(ZONE).album.pages.find((page) => page.types?.includes(type)) || null;
}

function noterLaBete(idBete) {
  const album = partieDe(ZONE).album;
  if (!album || album.betes[idBete]) return;
  album.betes[idBete] = true;
  emettre('album_nouvelle_entree', { page: 'betes', id: idBete });
}

ecouter('ressource_decouverte', ({ id }) => {
  const page = pageDeLaRessource(id);
  if (page) emettre('album_nouvelle_entree', { page: page.id, id });
});
ecouter('bete_adoptee', ({ id }) => noterLaBete(id));
// Une partie d'avant l'album a peut-être déjà des bêtes : on les note sans fête.
ecouter('partie_chargee', () => {
  const album = partieDe(ZONE).album;
  if (album) for (const id of idsDesBetesAdoptees()) album.betes[id] = true;
});
