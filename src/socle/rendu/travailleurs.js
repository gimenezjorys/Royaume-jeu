// Les gens qui travaillent dans une pièce (V2, mission G2) : ils montrent que le bâtiment tourne sans toi, et ne font
// rien gagner. La pièce (ou sa vie, declarerVieDInterieur) les liste (clé travailleurs) : { image (id du registre),
// parcours (ids des postes où il va, l'un après l'autre), niveau (le niveau du bâtiment où il arrive), icone (id du
// registre : la ressource qu'il montre à chaque poste), bulles (clés des textes de la zone : un tap sur lui en dit une) }.
// Ils marchent sur la grille comme les visiteurs, s'arrêtent à côté d'un poste, font un petit saut et montrent l'icône.
// Réglages : data/socle/rendu, clé interieur.perspective.travailleurs.

import { imageDe } from '../effets/effets.js';
import { estLibre } from './grille.js';
import { reglagesDeLaPerspective } from './perspective.js';
import { texteDeLaPiece } from './pieces.js';

const VOISINES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DESSUS = Number.MAX_SAFE_INTEGER - 3;

function reglages() {
  return reglagesDeLaPerspective().travailleurs;
}

// Les images des travailleurs et de leurs icônes : à charger.
export function imagesDesTravailleurs(liste) {
  return (liste ?? []).flatMap((t) => [imageDe(t.image, null), t.icone ? imageDe(t.icone, null) : null]).filter(Boolean);
}

// La case libre voisine d'un poste la plus proche du marcheur, avec son trajet ; null s'il n'y en a pas.
function butPres(scene, marcheur, poste) {
  let meilleur = null;
  for (const [dc, dl] of VOISINES) {
    const arrivee = { colonne: poste.colonne + dc, ligne: poste.ligne + dl };
    if (!estLibre(scene.grille, arrivee.colonne, arrivee.ligne)) continue;
    const trajet = scene.trajetVers(marcheur, arrivee);
    if (trajet && (!meilleur || trajet.longueur < meilleur.trajet.longueur)) meilleur = { arrivee, trajet };
  }
  return meilleur;
}

// Fait entrer les travailleurs du niveau. Renvoie { avancer(secondes), touche(x, y), bulles(), fermer() }.
export function creerTravailleurs(scene, { liste, niveau, idBatiment, taillePx }) {
  const r = reglages();
  const gens = [];

  function geste(g, poste) {
    const image = g.marcheur.image;
    scene.tweens.add({ targets: image, y: image.y - r.sautPx * scene.echelleA(image.y), duration: r.gesteMs / 2, yoyo: true, ease: 'Sine.easeOut' });
    const icone = g.fiche.icone ? imageDe(g.fiche.icone, null) : null;
    if (icone && scene.textures.exists(icone)) {
      const haut = image.y - g.marcheur.taille;
      const signe = scene.add.image(image.x, haut, icone).setDisplaySize(r.iconePx, r.iconePx).setDepth(DESSUS);
      scene.tweens.add({ targets: signe, y: haut - r.iconePx, alpha: 0, duration: r.pauseMs, onComplete: () => signe.destroy() });
    }
    g.attenteMs = r.pauseMs;
    g.posteActuel = poste;
  }

  function allerAuSuivant(g) {
    g.rang = (g.rang + 1) % g.postes.length;
    const poste = g.postes[g.rang];
    const but = butPres(scene, g.marcheur, poste);
    if (!but) {
      g.attenteMs = r.pauseMs;
      return;
    }
    g.marcheur.chemin = scene.cheminDu(g.marcheur, but.trajet);
    g.marcheur.auBout = () => geste(g, poste);
    if (!g.marcheur.chemin.length) {
      g.marcheur.auBout = null;
      geste(g, poste);
    }
  }

  for (const fiche of (liste ?? []).filter((t) => (t.niveau ?? 1) <= niveau)) {
    const postes = fiche.parcours.map((id) => scene.postes.find((p) => p.id === id)).filter(Boolean);
    const cle = imageDe(fiche.image, null);
    if (!postes.length || !cle || !scene.textures.exists(cle)) continue;
    const depart = VOISINES.map(([dc, dl]) => ({ colonne: postes[0].colonne + dc, ligne: postes[0].ligne + dl })).find((c) => estLibre(scene.grille, c.colonne, c.ligne));
    if (!depart) continue;
    const marcheur = scene.creerUnMarcheur({ face: { cle } }, depart, taillePx, r.vitesseCasesParSeconde);
    const g = { fiche, postes, rang: 0, marcheur, attenteMs: 0, bulle: null };
    gens.push(g);
    geste(g, postes[0]);
  }

  function fermerLaBulle(g) {
    g.bulle?.remove();
    g.bulle = null;
  }

  return {
    avancer(secondes) {
      for (const g of gens) {
        if (g.attenteMs > 0) {
          g.attenteMs -= secondes * 1000;
          if (g.attenteMs <= 0) allerAuSuivant(g);
        }
        scene.avancer(g.marcheur, secondes);
      }
    },
    // Un tap sur un travailleur : une bulle courte (un de ses textes). Renvoie vrai s'il y en avait un sous le doigt.
    touche(x, y) {
      const g = gens.find((un) => un.marcheur.image.getBounds().contains(x, y));
      if (!g || !g.fiche.bulles?.length) return false;
      fermerLaBulle(g);
      const cle = g.fiche.bulles[Math.floor(Math.random() * g.fiche.bulles.length)];
      g.bulle = scene.habillage.ajouterBulle({ icone: null, texte: texteDeLaPiece(idBatiment, cle) ?? '' });
      const bulle = g.bulle;
      scene.time.delayedCall(r.bulleMs, () => { if (g.bulle === bulle) fermerLaBulle(g); });
      return true;
    },
    // Les bulles ouvertes, avec leur marcheur : l'habillage les place au-dessus de sa tête à chaque image.
    bulles() {
      return gens.filter((g) => g.bulle).map((g) => ({ bulle: g.bulle, marcheur: g.marcheur }));
    },
    fermer() {
      for (const g of gens) fermerLaBulle(g);
    },
  };
}
