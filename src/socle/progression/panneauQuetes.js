// Le panneau des quêtes, ouvert par le bouton « Quêtes » du bas : des onglets, un par sujet de la progression.
// Les quêtes du jour (onglet Jour, ongletDuJour.js), la route du royaume (ici) et la saison (ongletSaison.js).
// Phase 7 (mission Jorys 5) : tout est en cartes (cartes.js) ; la route est une piste horizontale de paliers qu'on fait
// défiler, avec la puissance du royaume marquée dessus. Le panneau se relit à chaque événement qui change ce qu'il
// montre, et ses écoutes s'arrêtent à sa fermeture.
// Phase 8 (mission Jorys 6) : l'onglet Histoire (ongletHistoire.js) se place devant les autres et s'ouvre par défaut ;
// ouvrirPanneau(NOM_DU_PANNEAU, { onglet, carte }) ouvre un onglet avec la carte data-carte=<carte> en vue.

import { ecouter, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { creer, declarerPanneau, surTap } from '../interface/interface.js';
import { puissanceGlobale } from '../../guerre/guerre.js';
import { amenerALaVue, carteDeQuete, chargerLeStyleDesQuetes, etatEcrit } from './cartes.js';
import { paliersDeLaRoute, prochainPalier, reclamerPalier } from './route.js';
import { brancherLaFlamme } from './flamme.js';

const ZONE = 'socle/progression';
export const NOM_DU_PANNEAU = 'quetes';

// Les onglets : { id, remplir(conteneur, rafraichir), evenements } ; le premier est ouvert par défaut.
const onglets = [];
let ongletOuvert = null;

// enPremier : l'onglet se place devant les autres (il devient celui ouvert par défaut).
export function declarerOnglet(onglet, { enPremier = false } = {}) {
  if (enPremier) onglets.unshift(onglet);
  else onglets.push(onglet);
}

// Ce que montre le panneau, en un texte, sans les avancées qui changent sans cesse (une barre de quête attend la
// prochaine relecture) : quêtes (prêtes, réclamées), calendrier, route (puissance comprise) et saison.
function signatureDeLaProgression() {
  const { quetes, calendrier, route, saison } = partieDe(ZONE);
  const liste = quetes.liste.map((q) => [q.id, q.fait >= q.cible, Boolean(q.reclamee)]);
  return JSON.stringify([liste, quetes.changements, calendrier, route, saison?.numero, saison?.reclames, puissanceGlobale()]);
}

// Un bouton d'une carte : son action, puis le panneau se relit.
export function boutonDeCarte(classe, contenu, action, signal, rafraichir) {
  // V4-J6 : un seul bouton doré, celui qui prend ce qui est prêt (Réclamer, Ouvrir) ; les autres en parchemin.
  const sorte = classe === 'carte-reclamer' ? '' : '.secondaire';
  const bouton = creer(`button.bouton${sorte}.fenetre-bouton.carte-bouton.${classe}`, { type: 'button', texte: contenu });
  surTap(bouton, () => { action(); rafraichir(); }, signal);
  return bouton;
}

// ----- Onglet de la route du royaume -----
// Phase 8 (mission Jorys 6, P30) : la puissance actuelle en gros en haut, avec la phrase qui dit ce qui la fait monter ;
// sur la piste, le repère « tu es ici » ; chaque palier montre son seuil et sa récompense, et seul le prochain palier à
// atteindre a une barre (puissance / seuil).

function actionsDuPalier(palier, rafraichir, signal) {
  if (palier.etat === 'recu') return [etatEcrit(texte(ZONE, 'route.reclame'))];
  if (palier.etat === 'pret') return [boutonDeCarte('carte-reclamer', texte(ZONE, 'route.reclamer'), reclamerPalier, signal, rafraichir)];
  return [];
}

// Le tronçon de piste qui mène à un palier : rempli selon la puissance, avec la marque « tu es ici » quand la
// puissance du royaume est sur ce tronçon (ou au bout de la piste, après le dernier palier).
function tronconDe(palier, precedent, puissance, dernier) {
  const part = Math.max(0, Math.min(1, (puissance - precedent) / (palier.puissance - precedent)));
  const ici = (puissance >= precedent && puissance < palier.puissance) || (dernier && puissance >= palier.puissance);
  return creer('div.route-troncon', {}, [
    creer('span.route-troncon-plein', { style: `width: ${Math.round(part * 100)}%` }),
    ici ? creer('span.route-ici', { style: `left: ${Math.round(part * 100)}%`, texte: texte(ZONE, 'route.ici', { n: puissance }) }) : null,
    creer(`span.route-borne${puissance >= palier.puissance ? '.route-borne-atteinte' : ''}`),
  ]);
}

function etapeDeLaRoute(palier, paliers, puissance, prochain, rafraichir, signal) {
  const precedent = palier.rang > 0 ? paliers[palier.rang - 1].puissance : 0;
  const etat = { recu: 'recue', pret: 'prete', verrouille: 'verrouillee' }[palier.etat];
  const estLeProchain = palier.rang === prochain?.rang;
  return creer(`li.route-etape.route-${palier.etat}${estLeProchain ? '.route-prochain' : ''}`, { 'data-palier': palier.rang }, [
    tronconDe(palier, precedent, puissance, palier.rang === paliers.length - 1),
    carteDeQuete({
      balise: 'div', rang: palier.rang + 1, titre: texte(ZONE, 'route.seuil', { n: palier.puissance }), barre: estLeProchain, fait: puissance, cible: palier.puissance,
      recompense: palier.recompense, etat, actions: actionsDuPalier(palier, rafraichir, signal), enColonne: true,
    }),
  ]);
}

// En haut de la route : « Puissance du royaume », le nombre en gros, et ce qu'il manque pour le prochain palier.
function teteDeLaRoute(puissance, prochain) {
  return creer('div.route-tete', {}, [
    creer('span.route-puissance-nom', { texte: texte(ZONE, 'route.puissance.titre') }),
    creer('span.route-puissance', { texte: String(puissance) }),
    prochain ? creer('span.route-prochain-texte', { texte: texte(ZONE, 'route.prochain', { n: prochain.puissance, reste: prochain.puissance - puissance }) }) : null,
  ]);
}

function explicationDeLaPuissance() {
  const poids = Math.max(1, ...Object.values(lireDonnees('guerre').puissance.multiplicateurParQuartier || {}));
  return creer('p.quetes-explication', { texte: texte(ZONE, 'route.explication', { m: String(poids).replace('.', texte(ZONE, 'nombre.virgule')) }) });
}

function remplirLaRoute(conteneur, rafraichir, signal) {
  const paliers = paliersDeLaRoute();
  const puissance = puissanceGlobale();
  const prochain = prochainPalier();
  const piste = creer('ol.route-etapes', {}, paliers.map((palier) => etapeDeLaRoute(palier, paliers, puissance, prochain, rafraichir, signal)));
  const fin = paliers.every((palier) => palier.etat === 'recu') ? creer('p.quetes-explication', { texte: texte(ZONE, 'route.fin') }) : null;
  conteneur.replaceChildren(...[teteDeLaRoute(puissance, prochain), explicationDeLaPuissance(), fin, creer('div.route-piste', {}, [piste])].filter(Boolean));
  // La piste s'ouvre sur le palier en cours : le premier qu'on peut réclamer, ou le prochain à atteindre.
  const enCours = piste.querySelector('.route-pret, .route-prochain') || piste.lastElementChild;
  amenerALaVue(enCours, { horizontal: 'centre' });
}

declarerOnglet({ id: 'route', remplir: remplirLaRoute, evenements: ['puissance_changee', 'route_palier_reclame'] });

// ----- Le panneau -----

// La carte visée (data-carte) vient au milieu de la vue et se met en avant, une fois.
function viser(contenu, carte) {
  const element = carte ? [...contenu.querySelectorAll('[data-carte]')].find((e) => e.dataset.carte === carte) : null;
  if (!element) return;
  element.classList.add('carte-visee');
  requestAnimationFrame(() => amenerALaVue(element, { vertical: 'centre', horizontal: 'proche' }));
}

function monter(parametres, signal) {
  chargerLeStyleDesQuetes();
  ongletOuvert = parametres.onglet || onglets[0].id;
  let aViser = parametres.carte || null;
  const contenu = creer('div.quetes-contenu');
  const barre = creer('div.quetes-onglets.fenetre-onglets');

  const rafraichir = () => {
    for (const bouton of barre.children) bouton.classList.toggle('actif', bouton.dataset.onglet === ongletOuvert);
    onglets.find((onglet) => onglet.id === ongletOuvert).remplir(contenu, rafraichir, signal);
    viser(contenu, aViser);
    aViser = null;
  };
  for (const onglet of onglets) {
    const bouton = creer('button.quetes-onglet.fenetre-onglet', { type: 'button', 'data-onglet': onglet.id, texte: texte(ZONE, `quetes.onglet.${onglet.id}`) });
    surTap(bouton, () => { ongletOuvert = onglet.id; rafraichir(); }, signal);
    barre.append(bouton);
  }
  for (const nom of new Set(onglets.flatMap((onglet) => onglet.evenements))) {
    const arreter = ecouter(nom, rafraichir);
    signal.addEventListener('abort', arreter);
  }
  // Partie commune (phase 9) : chez un suiveur, les quêtes, la route et la saison changent avec l'état reçu (le panneau ne
  // se redessine que si elles ont changé : l'état arrive chaque seconde).
  let signature = signatureDeLaProgression();
  signal.addEventListener('abort', ecouter('etat_synchronise', () => {
    const nouvelle = signatureDeLaProgression();
    if (nouvelle !== signature) rafraichir();
    signature = nouvelle;
  }));
  rafraichir();
  return creer('section.quetes', {}, [creer('h2.quetes-titre.fenetre-titre', { texte: texte(ZONE, 'quetes.titre') }), onglets.length > 1 ? barre : null, contenu]);
}

declarerPanneau(NOM_DU_PANNEAU, monter);
brancherLaFlamme();
