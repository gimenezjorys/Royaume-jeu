// Caméra d'une carte : on la glisse au doigt, on zoome en pinçant (autour du point entre les deux doigts) ou à la molette
// (autour du pointeur), et un doigt qui n'a pas bougé est un tap. Sert à la vue ville, qui porte aussi la carte du monde
// au-delà de ses remparts (phase 7, mission Romain 3).
// La caméra reste libre en toutes circonstances : un glissement automatique (glisserVers, voyager qui glisse en changeant
// de zoom, ou le rangement doux dans de nouvelles limites plus petites) s'arrête dès que le joueur la prend en main.
// Réglages : data/socle/rendu/equilibrage.json (clé camera de la vue).

import { densite } from './jeu.js';

function borner(valeur, min, max) {
  return Math.max(min, Math.min(max, valeur));
}

// limites : { x, y, largeur, hauteur } en px de la maquette. auTap(x, y, ecran) reçoit le point touché sur la carte et,
// en px de la maquette, le point touché de l'écran.
export function brancherCamera(scene, reglages, limites, auTap) {
  const camera = scene.cameras.main;
  const entree = scene.input;
  let zoomMin = reglages.zoomMin;
  let zoom = reglages.zoomDepart;
  let pince = null; // les deux doigts à l'image précédente : { ecart, x, y } en px du canevas
  let aDeuxDoigts = false; // vrai dès que deux doigts ont touché pendant ce geste : sa fin n'est pas un tap
  let rangement = null; // le glissement doux vers des limites plus petites
  let voyage = null; // le glissement avec changement de zoom (voyager)

  const appliquerZoom = (nouveau) => {
    zoom = borner(nouveau, zoomMin, reglages.zoomMax);
    camera.setZoom(zoom * densite());
  };
  // Les doigts du geste : seuls comptent ceux qui ont commencé sur le canevas (un doigt resté sur un bouton HTML, ou un
  // pointeur fantôme, n'est jamais un deuxième doigt).
  const doigtsSurLaCarte = () => [entree.pointer1, entree.pointer2].filter((p) => p.isDown && p.downElement === scene.sys.game.canvas);
  const deuxDoigts = () => doigtsSurLaCarte().length >= 2;
  // La fin d'un geste : plus aucun doigt sur la carte, le pincement et ses deux doigts sont oubliés.
  const finirLeGeste = () => {
    pince = null;
    if (!doigtsSurLaCarte().length) aDeuxDoigts = false;
  };

  // Le point du monde au centre de la vue (il ne dépend pas du zoom : la caméra zoome autour de son centre).
  function centre() {
    return { x: camera.scrollX + camera.width / 2, y: camera.scrollY + camera.height / 2 };
  }

  // Pose le défilement, tenu dans les limites tout de suite (sans attendre l'image suivante).
  function defiler(x, y) {
    camera.setScroll(camera.useBounds ? camera.clampX(x) : x, camera.useBounds ? camera.clampY(y) : y);
  }

  // Le point du monde sous un point de l'écran (px du canevas), au zoom du moment.
  function pointDuMonde(sx, sy) {
    return { x: centre().x + (sx - camera.width / 2) / camera.zoom, y: centre().y + (sy - camera.height / 2) / camera.zoom };
  }

  // Pose un point du monde sous un point de l'écran.
  function poserSous(point, sx, sy) {
    defiler(point.x - camera.width / 2 - (sx - camera.width / 2) / camera.zoom, point.y - camera.height / 2 - (sy - camera.height / 2) / camera.zoom);
  }

  // Change le zoom en gardant immobile le point du monde qui est sous (sx, sy).
  function zoomerAutour(nouveau, sx, sy) {
    const point = pointDuMonde(sx, sy);
    appliquerZoom(nouveau);
    poserSous(point, sx, sy);
  }

  // Un voyage en cours s'arrête là où il en est.
  function arreterLeVoyage() {
    voyage?.stop();
    voyage = null;
  }

  // Le joueur prend la caméra en main : le glissement automatique s'arrête, le rangement se finit d'un coup.
  function prendreLaMain() {
    if (camera.panEffect.isRunning) camera.panEffect.reset();
    arreterLeVoyage();
    rangement?.complete();
  }

  // Deux doigts : l'écart change le zoom, autour du point entre les doigts ; ce point suit les doigts (on glisse en même temps).
  function pincer() {
    const [a, b] = doigtsSurLaCarte();
    const ecart = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
    const milieu = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (pince && pince.ecart > 0 && ecart > 0) {
      const point = pointDuMonde(pince.x, pince.y);
      appliquerZoom(zoom * (ecart / pince.ecart));
      poserSous(point, milieu.x, milieu.y);
    }
    pince = { ecart, ...milieu };
    aDeuxDoigts = true;
  }

  function glisser(pointeur) {
    defiler(camera.scrollX - (pointeur.x - pointeur.prevPosition.x) / camera.zoom, camera.scrollY - (pointeur.y - pointeur.prevPosition.y) / camera.zoom);
  }

  // Le zoom minimum pour des limites : on ne voit jamais plus large qu'elles, à la taille de l'écran du moment.
  function zoomMinPour(l) {
    return Math.max(reglages.zoomMin, camera.width / densite() / l.largeur, camera.height / densite() / l.hauteur);
  }

  function poserLesLimites(nouvelles) {
    limites = nouvelles;
    zoomMin = zoomMinPour(limites);
    camera.setBounds(limites.x, limites.y, limites.largeur, limites.hauteur);
  }

  // Vrai si la vue, au zoom donné et autour du centre donné, tient dans les limites.
  function tientDans(l, z, c) {
    const demiLargeur = camera.width / (z * densite()) / 2;
    const demiHauteur = camera.height / (z * densite()) / 2;
    return c.x - demiLargeur >= l.x - 0.5 && c.x + demiLargeur <= l.x + l.largeur + 0.5 && c.y - demiHauteur >= l.y - 0.5 && c.y + demiHauteur <= l.y + l.hauteur + 0.5;
  }

  // De nouvelles limites. Le même zoom et le même centre si elles le permettent ; sinon, en dureeMs (0 : d'un coup), la
  // caméra se range dedans (zoom plus proche, centre ramené) avant qu'elles ne s'appliquent : pas de saut.
  function changerDeLimites(nouvelles, dureeMs = 0) {
    rangement?.complete();
    const depart = { ...centre(), zoom };
    const zoomVise = Math.max(zoom, zoomMinPour(nouvelles));
    if (!dureeMs || (zoomVise <= zoom && tientDans(nouvelles, zoomVise, depart))) {
      poserLesLimites(nouvelles);
      appliquerZoom(zoom);
      camera.centerOn(depart.x, depart.y);
      return;
    }
    const demiLargeur = camera.width / (zoomVise * densite()) / 2;
    const demiHauteur = camera.height / (zoomVise * densite()) / 2;
    const cible = {
      x: borner(depart.x, nouvelles.x + demiLargeur, Math.max(nouvelles.x + demiLargeur, nouvelles.x + nouvelles.largeur - demiLargeur)),
      y: borner(depart.y, nouvelles.y + demiHauteur, Math.max(nouvelles.y + demiHauteur, nouvelles.y + nouvelles.hauteur - demiHauteur)),
    };
    if (camera.panEffect.isRunning) camera.panEffect.reset();
    arreterLeVoyage();
    rangement = scene.tweens.addCounter({
      from: 0, to: 1, duration: dureeMs, ease: 'Sine.easeInOut',
      onUpdate: (tween) => {
        const v = tween.getValue();
        appliquerZoom(depart.zoom + (zoomVise - depart.zoom) * v);
        camera.centerOn(depart.x + (cible.x - depart.x) * v, depart.y + (cible.y - depart.y) * v);
      },
      onComplete: () => {
        rangement = null;
        poserLesLimites(nouvelles);
        appliquerZoom(zoomVise);
        camera.centerOn(cible.x, cible.y);
      },
    });
  }

  poserLesLimites(limites);
  appliquerZoom(zoom);

  entree.on('pointermove', (pointeur) => {
    if (deuxDoigts()) {
      prendreLaMain();
      pincer();
    } else if (pointeur.isDown && pointeur.downElement === scene.sys.game.canvas) {
      // Après un pincement, le doigt qui reste glisse la carte (sans saut : il part de sa dernière position).
      prendreLaMain();
      pince = null;
      glisser(pointeur);
    }
  });
  entree.on('pointerup', (pointeur) => {
    pince = null;
    const immobile = pointeur.getDistance() <= reglages.seuilDeGlissementPx * densite();
    if (immobile && !aDeuxDoigts) auTap(pointeur.worldX, pointeur.worldY, { x: pointeur.x / densite(), y: pointeur.y / densite() });
    finirLeGeste();
  });
  // Un doigt levé hors du canevas (sur un bouton HTML) finit aussi le geste.
  entree.on('pointerupoutside', finirLeGeste);
  const surAnnulation = () => { pince = null; aDeuxDoigts = false; };
  window.addEventListener('touchcancel', surAnnulation, { passive: true });
  scene.events.once('shutdown', () => window.removeEventListener('touchcancel', surAnnulation));
  entree.on('wheel', (pointeur, objets, dx, dy) => {
    prendreLaMain();
    zoomerAutour(zoom - Math.sign(dy) * reglages.zoomParCranDeMolette, pointeur.x, pointeur.y);
  });

  // Après un changement de taille de l'écran (la caméra a déjà sa nouvelle taille) : les limites, nouvelles ou non,
  // le même zoom si elles le permettent, et le même point au centre.
  function redimensionner(nouvelles = limites) {
    changerDeLimites(nouvelles, 0);
  }

  // Glisse vers un point du monde en dureeMs (tenu dans les limites) ; 0 : tout de suite.
  function glisserVers(x, y, dureeMs = 0) {
    rangement?.complete();
    arreterLeVoyage();
    if (!dureeMs) {
      if (camera.panEffect.isRunning) camera.panEffect.reset();
      camera.centerOn(x, y);
      return;
    }
    camera.pan(x, y, dureeMs, 'Sine.easeInOut', true);
  }

  // Glisse vers un point du monde en changeant de zoom ({ x, y, zoom }, le zoom tenu entre le minimum et le maximum), en
  // dureeMs (0 : tout de suite) : le bouton Carte qui recule jusqu'aux environs, ou la caméra qui va voir un lieu. Le zoom
  // change d'un même rapport à chaque instant (ni brusque au départ, ni à la fin). Le joueur qui touche l'arrête.
  // Sans x ni y, la caméra garde son centre (le recul vers le monde ne donne que le zoom : sinon le centre devenait NaN
  // et la ville revenait toute verte).
  function voyager({ x = centre().x, y = centre().y, zoom: zoomCible } = {}, dureeMs = 0) {
    const cible = { x, y, zoom: zoomCible };
    rangement?.complete();
    arreterLeVoyage();
    if (camera.panEffect.isRunning) camera.panEffect.reset();
    const zoomVise = borner(cible.zoom ?? zoom, zoomMin, reglages.zoomMax);
    if (!dureeMs) {
      appliquerZoom(zoomVise);
      camera.centerOn(cible.x, cible.y);
      return;
    }
    const depart = { ...centre(), zoom };
    voyage = scene.tweens.addCounter({
      from: 0, to: 1, duration: dureeMs, ease: 'Sine.easeInOut',
      onUpdate: (tween) => {
        const v = tween.getValue();
        appliquerZoom(depart.zoom * (zoomVise / depart.zoom) ** v);
        camera.centerOn(depart.x + (cible.x - depart.x) * v, depart.y + (cible.y - depart.y) * v);
      },
      onComplete: () => { voyage = null; },
    });
  }

  // Vrai si un point du monde est dans la vue, à l'écart des bords donnés en px de la maquette ({ haut, bas, cote }).
  function voit(x, y, marges = {}) {
    const echelle = camera.zoom / densite();
    const vue = { x: centre().x - camera.width / camera.zoom / 2, y: centre().y - camera.height / camera.zoom / 2 };
    const sx = (x - vue.x) * echelle;
    const sy = (y - vue.y) * echelle;
    const cote = marges.cote ?? 0;
    return sx >= cote && sx <= camera.width / densite() - cote && sy >= (marges.haut ?? 0) && sy <= camera.height / densite() - (marges.bas ?? 0);
  }

  return {
    centrerSur: (x, y) => glisserVers(x, y, 0),
    glisserVers,
    voyager,
    zoom: () => zoom,
    zoomMin: () => zoomMin,
    zoomer: (nouveau) => { appliquerZoom(nouveau); defiler(camera.scrollX, camera.scrollY); },
    centre,
    etat: () => ({ ...centre(), zoom }),
    voit,
    limites: () => limites,
    changerDeLimites,
    redimensionner,
  };
}
