// La salle des trophées (demandée par le propriétaire du compte le 30 nov. 2026) : une fenêtre ouverte depuis le manoir
// (bouton « Trophées ») ou depuis l'onglet Succès. Elle montre d'un coup d'œil ce que le royaume a accompli :
// - la dynastie : la génération, l'héritage reçu, et le bouton « Fonder une dynastie » pour un roi couronné (dynastie.js) ;
// - les grands trophées : le rang, la couronne, les contrées libérées, les pages du journal ;
// - un médaillon par succès, dont le métal suit les paliers reçus (aucun, bronze, argent, or, puis au-delà : diamant).
// Rien ne se gagne ici : on y regarde, et on y fonde sa dynastie. Textes : trophees.* ; images : clé trophees.

import { texte, lireDonnees } from '../noyau/noyau.js';
import { creer, declarerPanneau, surTap } from '../interface/interface.js';
import { imageDe } from '../effets/images.js';
import { estCouronne } from './couronnement.js';
import { dynastie, fonderLaDynastie } from './dynastie.js';
import { listeDesPages } from './pages.js';
import { rangDuJoueur } from './rang.js';
import { listeDesSucces } from './succes.js';

const ZONE = 'socle/progression';
export const PANNEAU_DES_TROPHEES = 'trophees';
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const METAUX = ['aucun', 'bronze', 'argent', 'or', 'diamant'];

function image(id) {
  const chemin = imageDe(id);
  return chemin ? creer('img.trophee-image', { src: new URL(chemin, RACINE_DU_DEPOT).href, alt: '' }) : creer('span.trophee-image');
}

function medaillon({ id, metal, titre, detail }) {
  return creer('li.trophee', { 'data-metal': metal }, [image(id), creer('strong.trophee-titre', { texte: titre }), creer('span.trophee-detail', { texte: detail })]);
}

function pourcent(part) {
  return Math.round(part * 100);
}

// Le bloc de la dynastie : où en est la lignée, et le geste de la fonder (deux touchers : le second confirme).
function blocDeLaDynastie(signal) {
  const d = dynastie();
  const lignes = [creer('strong.dynastie-generation', { texte: texte(ZONE, 'dynastie.generation', { n: d.generation }) })];
  if (d.ancetre) lignes.push(creer('span', { texte: texte(ZONE, 'dynastie.ancetre', { ancetre: d.ancetre, p: pourcent(d.bonus) }) }));
  const etatEcrit = creer('span.dynastie-etat', { texte: texte(ZONE, `dynastie.etat.${d.etat}`, { n: d.suivante.generation, p: pourcent(d.suivante.bonus) }) });
  lignes.push(etatEcrit);
  const bloc = creer('div.dynastie', {}, [image(lireDonnees(ZONE).trophees.dynastie), creer('div.dynastie-lignes', {}, lignes)]);
  if (d.etat !== 'pret') return bloc;
  const bouton = creer('button.bouton.dynastie-fonder', { type: 'button', texte: texte(ZONE, 'dynastie.fonder') });
  let confirme = false;
  surTap(bouton, () => {
    if (!confirme) {
      confirme = true;
      bouton.textContent = texte(ZONE, 'dynastie.confirmer');
      return;
    }
    // Fondée : la phrase change et le bouton se cache (on cache, on ne retire pas : il est sous le doigt).
    if (!fonderLaDynastie()) return;
    etatEcrit.textContent = texte(ZONE, 'dynastie.etat.transmis', { n: d.suivante.generation, p: pourcent(d.suivante.bonus) });
    bouton.hidden = true;
  }, signal);
  bloc.append(bouton);
  return bloc;
}

function grandsTrophees() {
  const r = lireDonnees(ZONE).trophees;
  const rang = rangDuJoueur();
  const pages = listeDesPages();
  const trouvees = pages.filter((page) => page.trouvee).length;
  return [
    medaillon({ id: r.rang, metal: 'or', titre: rang.nom, detail: texte(ZONE, 'trophees.rang') }),
    medaillon({ id: r.couronne, metal: estCouronne() ? 'diamant' : 'aucun', titre: texte(ZONE, 'trophees.couronne'), detail: texte(ZONE, estCouronne() ? 'trophees.couronne.oui' : 'trophees.couronne.non') }),
    medaillon({ id: r.pages, metal: trouvees >= pages.length ? 'or' : trouvees ? 'bronze' : 'aucun', titre: texte(ZONE, 'trophees.pages'), detail: texte(ZONE, 'succes.palier', { n: trouvees, max: pages.length }) }),
  ];
}

function tropheesDesSucces() {
  const r = lireDonnees(ZONE).trophees;
  return listeDesSucces().map((succes) => medaillon({
    id: r.succes[succes.id] ?? r.parDefaut, metal: succes.etat === 'fini' ? 'diamant' : METAUX[Math.min(succes.palier, METAUX.length - 2)],
    titre: texte(ZONE, `trophee.${succes.id}`), detail: texte(ZONE, 'succes.palier', { n: succes.palier, max: succes.paliers }),
  }));
}

function monter(_options, signal) {
  return creer('section.trophees', {}, [
    creer('h2', { texte: texte(ZONE, 'trophees.titre') }),
    blocDeLaDynastie(signal),
    creer('ul.trophees-liste', {}, [...grandsTrophees(), ...tropheesDesSucces()]),
    creer('p.quetes-explication', { texte: texte(ZONE, 'trophees.explication') }),
  ]);
}

export function brancherLesTrophees() {
  declarerPanneau(PANNEAU_DES_TROPHEES, monter);
}
