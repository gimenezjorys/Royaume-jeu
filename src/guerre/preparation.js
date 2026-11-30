// L'écran de préparation (V1, mission A1 ; conception §12.6) : avant un combat d'attaque (camp, zone, ville, donjon),
// par-dessus la scène de combat. À gauche notre grille : 2 lignes (l'arrière à gauche, l'avant près de l'ennemi) et
// 3 couloirs (haut, milieu, bas) ; on y glisse au doigt héros, bêtes et troupes (ou on touche un combattant puis une
// case). À droite l'ennemi : ses sortes d'unités et leur case, et au-dessus l'avis du lieu (A4). En bas : « Comme la
// dernière fois » (chacun reprend sa place gardée) et « À l'assaut » (les places sont gardées, la bataille commence).
// L'écran se cache, il n'est jamais retiré sous le doigt (règle de docs/contrats/rendu.md) ; il part avec le HTML du combat.
// Textes : data/guerre/textes.fr.json, clés combat.* ; seuil du glisser : data/guerre, clé combat.couloirs. Style : guerre.css.

import { texte } from '../socle/noyau/noyau.js';
import { creer, surTap } from '../socle/interface/interface.js';
import { ZONE, donnees } from './etat.js';
import { ARRIERE, AVANT, COULOIRS } from './formation.js';
import { combatEnCours, lancerLaBataille, placerDansLaCase, reprendreLesPlacesGardees } from './combat.js';

const RACINE_DU_DEPOT = new URL('../../', import.meta.url);

function t(cle, variables) {
  return texte(ZONE, `combat.${cle}`, variables);
}

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

function bouton(classes, libelle, action) {
  const element = creer(`button.bouton.${classes}`, { type: 'button', texte: libelle });
  surTap(element, action);
  return element;
}

// Une grille : une tête par ligne, puis un rang par couloir (son nom d'abord si avecCouloirs).
function grille(classe, lignes, faireLaCase, avecCouloirs) {
  const tetes = [...(avecCouloirs ? [creer('span')] : []), ...lignes.map((ligne) => creer('span.prep-tete', { texte: t(`ligne.${ligne}`) }))];
  const rangs = COULOIRS.flatMap((couloir) => [
    ...(avecCouloirs ? [creer('span.prep-couloir', { texte: t(`couloir.${couloir}`) })] : []),
    ...lignes.map((ligne) => faireLaCase(ligne, couloir)),
  ]);
  return creer(`div.prep-grille.${classe}`, {}, [...tetes, ...rangs]);
}

function pionDe(unite) {
  return creer('div.prep-pion', { 'data-cle': unite.cle }, [
    creer('img', { src: adresse(unite.portrait ?? unite.image), alt: '' }), creer('span', { texte: unite.nom }),
  ]);
}

// Les ennemis d'une case, par sorte : un portrait et leur nombre.
function pionsEnnemis(ennemis) {
  const sortes = new Map();
  for (const unite of ennemis) {
    const sorte = sortes.get(unite.id) || { unite, nombre: 0 };
    sorte.nombre += 1;
    sortes.set(unite.id, sorte);
  }
  return [...sortes.values()].map(({ unite, nombre }) => creer('div.prep-ennemi-pion', { title: unite.nom }, [
    creer('img', { src: adresse(unite.portrait ?? unite.image), alt: unite.nom }), nombre > 1 ? creer('b', { texte: `×${nombre}` }) : null,
  ].filter(Boolean)));
}

// Monte l'écran dans le HTML du combat. avis : une phrase affichée au-dessus de l'ennemi (A4). Renvoie
// { element, mettreAJour, retirer }.
export function ouvrirLaPreparation(combat, { avis = '' } = {}) {
  const cases = new Map();
  const pions = new Map(combat.equipe.map((unite) => [unite.cle, pionDe(unite)]));
  let choisi = null; // la cle du combattant touché, en attente d'une case

  const notre = grille('prep-equipe', [ARRIERE, AVANT], (ligne, couloir) => {
    const element = creer('div.prep-case', { 'data-ligne': ligne, 'data-couloir': couloir });
    cases.set(`${ligne}:${couloir}`, element);
    return element;
  }, true);
  const enFace = grille('prep-ennemi', [AVANT, ARRIERE], (ligne, couloir) => creer('div.prep-case', {},
    pionsEnnemis(combat.ennemis.filter((u) => u.ligne === ligne && u.couloir === couloir))), false);

  function montrer() {
    const enCours = combatEnCours();
    if (!enCours) return;
    for (const unite of enCours.equipe) {
      const pion = pions.get(unite.cle);
      const sa = cases.get(`${unite.ligne}:${unite.couloir}`);
      if (pion.parentElement !== sa) sa.append(pion);
      pion.classList.toggle('prep-choisi', choisi === unite.cle);
    }
  }

  function poser(cle, element) {
    placerDansLaCase(cle, element.dataset.ligne, element.dataset.couloir);
    choisi = null;
    montrer();
  }

  // Le doigt : glisser un combattant jusqu'à une case, ou toucher un combattant puis une case.
  let geste = null;
  notre.addEventListener('pointerdown', (e) => {
    const pion = e.target.closest('.prep-pion');
    geste = { pion, id: e.pointerId, x: e.clientX, y: e.clientY, glisse: false };
    if (pion) notre.setPointerCapture?.(e.pointerId);
  });
  notre.addEventListener('pointermove', (e) => {
    if (!geste?.pion || e.pointerId !== geste.id) return;
    const dx = e.clientX - geste.x;
    const dy = e.clientY - geste.y;
    if (!geste.glisse && Math.hypot(dx, dy) < donnees().combat.couloirs.seuilDuGlisserPx) return;
    geste.glisse = true;
    geste.pion.classList.add('prep-glisse');
    geste.pion.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const lacher = (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    const { pion, glisse } = geste;
    geste = null;
    if (pion) { pion.classList.remove('prep-glisse'); pion.style.transform = ''; }
    if (e.type === 'pointercancel') return;
    if (glisse) {
      const sous = document.elementFromPoint(e.clientX, e.clientY)?.closest('.prep-equipe .prep-case');
      if (sous) poser(pion.dataset.cle, sous);
      return;
    }
    const cle = pion?.dataset.cle;
    if (cle && (!choisi || choisi === cle)) { choisi = choisi ? null : cle; montrer(); return; }
    const touchee = (pion || e.target).closest('.prep-case');
    if (choisi && touchee) poser(choisi, touchee);
  };
  notre.addEventListener('pointerup', lacher);
  notre.addEventListener('pointercancel', lacher);

  const derniere = bouton('prep-derniere', t('commeLaDerniereFois'), () => { reprendreLesPlacesGardees(); choisi = null; montrer(); });
  const assaut = bouton('prep-assaut.combat-combattre', t('combattre'), () => lancerLaBataille());
  const racine = creer('div.prep', {}, [
    creer('div.prep-titre', {}, [creer('strong', { texte: t('preparer') }), creer('span', { texte: t('preparerAide') })]),
    creer('div.prep-panneau.prep-notre', {}, [notre]),
    creer('div.prep-panneau.prep-leur', {}, [
      creer('p.prep-avis', { texte: avis, hidden: !avis }), creer('strong.prep-tete', { texte: t('ennemi') }), enFace,
    ]),
    creer('div.prep-boutons', {}, [derniere, assaut]),
  ]);
  (document.querySelector('#interface > .combat-html') || document.getElementById('interface')).append(racine);

  function mettreAJour() {
    racine.hidden = !combatEnCours()?.enPreparation;
    if (!racine.hidden && !geste) montrer();
  }

  mettreAJour();
  return { element: racine, mettreAJour, retirer: () => racine.remove() };
}
