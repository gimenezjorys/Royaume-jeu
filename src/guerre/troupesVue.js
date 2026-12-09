// Le panneau de l'armée, ouvert depuis le panneau des villes ennemies : former des troupes (au camp d'entraînement)
// et fabriquer des engins de siège (à l'armurerie). Dans chaque ville, une ligne dit quels engins et quelles troupes partent.

import { ecouter, texte } from '../socle/noyau/noyau.js';
import { nomDeRessource } from '../socle/economie/economie.js';
import { creer, declarerPanneau, fermerPanneau, ouvrirPanneau, surTap } from '../socle/interface/interface.js';
import { ZONE, donnees } from './etat.js';
import {
  coutDesSoldats, engins, enginsLibres, fabriquer, former, nomDeLEngin, nomDeLaTroupe, nombreDeSoldats, placesDesTroupes,
  raisonDeNePasFabriquer, raisonDeNePasFormer, troupes, typesDEngins, typesDeTroupes,
} from './troupes.js';
import { etatDeLaVille } from './villes.js';
import { declarerBlocDeVille, declarerBoutonDesVilles, PANNEAU_DES_VILLES } from './villesVue.js';
import { imageDeLEngin, portraitDuCombattant } from './images.js';
import { suivreLEtatRecu } from './commun.js';

export const PANNEAU_DE_L_ARMEE = 'armee';
const FEUILLE_DE_STYLE = new URL('./guerre.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);
const EVENEMENTS = ['troupes_formees', 'engin_fabrique', 'troupes_revenues', 'ressource_changee', 'batiment_ameliore'];

function texteDuCout(cout) {
  return Object.entries(cout).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

function texteDuRefus(raison, variables = {}) {
  return raison ? texte(ZONE, `armee.refus.${raison}`, variables) : null;
}

function bouton(cle, variables, action, signal, desactive) {
  const element = creer('button.bouton.secondaire.fenetre-bouton.guerre-action', { type: 'button', texte: texte(ZONE, cle, variables), disabled: desactive });
  surTap(element, action, signal);
  return element;
}

function carteDeTroupe(t, signal) {
  const nombre = troupes()[t.id] || 0;
  const lignes = [
    creer('span.guerre-nom', { texte: nomDeLaTroupe(t.id) }),
    creer('span.guerre-rarete', { texte: texte(ZONE, 'armee.soldats', { n: nombre }) }),
    creer('span.guerre-detail', { texte: texte(ZONE, 'armee.contre', { cible: nomDeLaTroupe(t.contre) }) }),
  ];
  const refus = texteDuRefus(raisonDeNePasFormer(t.id, 1));
  if (refus) lignes.push(creer('span.guerre-detail.defense-raison', { texte: refus }));
  const actions = donnees().troupes.lots.map((n) => bouton('armee.former', { n, cout: texteDuCout(coutDesSoldats(t.id, n)) }, () => former(t.id, n), signal, Boolean(raisonDeNePasFormer(t.id, n))));
  lignes.push(creer('div.armee-actions', {}, actions));
  const image = creer('img.guerre-portrait', { src: new URL(portraitDuCombattant('troupe', t.id), RACINE_DU_DEPOT).href, alt: '' });
  return creer('li.fenetre-carte.guerre-carte', {}, [image, creer('div.guerre-lignes', {}, lignes)]);
}

function carteDEngin(e, signal) {
  const total = engins()[e.id] || 0;
  const libres = enginsLibres()[e.id] || 0;
  const raison = raisonDeNePasFabriquer(e.id);
  const lignes = [
    creer('span.guerre-nom', { texte: nomDeLEngin(e.id) }),
    creer('span.guerre-rarete', { texte: texte(ZONE, 'armee.engins', { n: total, libres }) }),
    creer('span.guerre-detail', { texte: texte(ZONE, `engin.${e.id}.texte`, { murs: e.murs, frappe: Math.round(100 * e.frappeDeDepart) }) }),
  ];
  const refus = texteDuRefus(raison, { n: e.armurerie });
  if (refus) lignes.push(creer('span.guerre-detail.defense-raison', { texte: refus }));
  lignes.push(bouton('armee.fabriquer', { cout: texteDuCout(e.cout) }, () => fabriquer(e.id), signal, Boolean(raison)));
  const image = creer('img.guerre-portrait', { src: new URL(imageDeLEngin(e.id), RACINE_DU_DEPOT).href, alt: '' });
  return creer('li.fenetre-carte.guerre-carte', {}, [image, creer('div.guerre-lignes', {}, lignes)]);
}

function monter(parametres, signal) {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
  const contenu = creer('div.guerre-contenu');
  const retour = creer('button.bouton.secondaire.fenetre-bouton.guerre-fermer', { type: 'button', texte: texte(ZONE, 'armee.retour') });
  surTap(retour, () => { fermerPanneau(); ouvrirPanneau(PANNEAU_DES_VILLES); }, signal);
  const rafraichir = () => contenu.replaceChildren(
    creer('p.guerre-places', { texte: texte(ZONE, 'armee.places', { n: nombreDeSoldats(), max: placesDesTroupes() }) }),
    creer('h3.expe-titre', { texte: texte(ZONE, 'armee.troupes') }),
    creer('ol.guerre-liste', {}, typesDeTroupes().map((t) => carteDeTroupe(t, signal))),
    creer('h3.expe-titre', { texte: texte(ZONE, 'armee.titre_engins') }),
    creer('ol.guerre-liste', {}, typesDEngins().map((e) => carteDEngin(e, signal))),
  );
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, rafraichir));
  signal.addEventListener('abort', suivreLEtatRecu(rafraichir));
  rafraichir();
  return creer('section.guerre-panneau', {}, [creer('h2.guerre-titre.fenetre-titre', { texte: texte(ZONE, 'armee.titre') }), contenu, retour]);
}

function texteDesEngins(lot) {
  const liste = Object.entries(lot).filter(([, n]) => n > 0).map(([id, n]) => `${n} × ${nomDeLEngin(id)}`);
  return liste.length ? liste.join(', ') : texte(ZONE, 'armee.aucun');
}

function texteDesTroupes() {
  const liste = Object.entries(troupes()).filter(([, n]) => n > 0).map(([type, n]) => `${n} × ${nomDeLaTroupe(type)}`);
  return liste.length ? liste.join(', ') : texte(ZONE, 'armee.aucun');
}

// Dans la carte d'une ville : ce qui part avec le siège, ou ce qui est sur place.
function blocDeLaVille(id) {
  const v = etatDeLaVille(id);
  if (v.prise) return [];
  const engins = v.siege ? v.siege.engins : enginsLibres();
  return [
    creer('span.guerre-detail', { texte: texte(ZONE, v.siege ? 'armee.ville.engins_sur_place' : 'armee.ville.engins', { liste: texteDesEngins(engins) }) }),
    creer('span.guerre-detail', { texte: texte(ZONE, 'armee.ville.troupes', { liste: texteDesTroupes() }) }),
  ];
}

export function ouvrirLArmee() {
  fermerPanneau();
  ouvrirPanneau(PANNEAU_DE_L_ARMEE);
}

export function brancherLaVueDeLArmee() {
  declarerPanneau(PANNEAU_DE_L_ARMEE, monter);
  declarerBlocDeVille(blocDeLaVille);
  declarerBoutonDesVilles('armee.ouvrir', ouvrirLArmee);
}
