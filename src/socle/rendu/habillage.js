// L'habillage d'un intérieur, en HTML par-dessus la pièce (V4-J5, décision V4-3 : l'œil sait où aller). Trois places,
// pas plus : en haut à gauche, la flèche retour ; en haut au milieu, le bandeau du bâtiment (nom, niveau, ce que la pièce
// rapporte par minute en grand et ses boosts en pastilles, allumées quand ils jouent) ; en haut à droite, Améliorer (un
// point quand c'est possible) ; en bas à droite, le bouton d'action, seul. Un toucher sur le bandeau ouvre le détail
// (consigne, résumé, prochain niveau, tous les boosts, cases de ce qu'on porte). Sur la pièce, seulement ce qui la suit :
// ce que le personnage porte, les bulles des visiteurs. Plus la barre d'un nettoyage et un message de fin.
// Mise en page : interieur.css. zonesDeLHabillage() dit les rectangles occupés (la pièce se cadre dans ce qui reste).

import { ecouter, lireDonnees, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource, peutPayer } from '../economie/economie.js';
import { nombre, ouvrirLAmelioration, texteDeRessources } from '../interface/interface.js';
import { domaineDuBatiment } from '../interface/domaines.js';
import { adresse } from './jeu.js';
import { positionDuPoste } from './rendu.js';
import { boucleDe } from './pieces.js';

const ZONE = 'socle/rendu';
const FEUILLE_DE_STYLE = new URL('./interieur.css', import.meta.url).href;
const HAUTEUR_DE_LA_MAQUETTE = 390;
const PASTILLES_AU_BANDEAU = 3;

function reglages() {
  return lireDonnees(ZONE).interieur.habillage;
}

function creer(balise, classe, contenu) {
  const element = document.createElement(balise);
  element.className = classe;
  if (contenu) element.textContent = contenu;
  return element;
}

function bouton(classe, contenu, auToucher) {
  const element = creer('button', classe, contenu);
  element.type = 'button';
  element.addEventListener('click', auToucher);
  return element;
}

function chargerLeStyle() {
  if (document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) return;
  const lien = creer('link', '');
  lien.rel = 'stylesheet';
  lien.href = FEUILLE_DE_STYLE;
  document.head.append(lien);
}

function iconeDe(idRessource, classe) {
  const image = creer('img', classe);
  image.src = adresse(ficheRessource(idRessource).icone);
  image.alt = nomDeRessource(idRessource);
  return image;
}

function caseDInventaire(idRessource) {
  const boite = creer('span', 'interieur-case');
  if (idRessource) boite.append(iconeDe(idRessource, 'interieur-case-icone'));
  return boite;
}

function effetsReduits() {
  return document.getElementById('interface')?.classList.contains('effets-reduits') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// Ce que le personnage porte : une icône et un nombre par ressource. Rien en main : la bulle se cache.
function remplirCeQuOnPorte(bulle, pile) {
  const nombres = new Map();
  for (const id of pile) nombres.set(id, (nombres.get(id) || 0) + 1);
  bulle.replaceChildren(...[...nombres].flatMap(([id, n]) => [iconeDe(id, 'interieur-porte-icone'), creer('span', 'interieur-porte-nombre', String(n))]));
  bulle.hidden = nombres.size === 0;
}

// Pose un élément sur un point de la maquette (px), sans toucher la page si rien n'a bougé.
function poserSur(element, { x, y }) {
  const place = `${x.toFixed(1)} ${y.toFixed(1)}`;
  if (element.dataset.place === place) return;
  element.dataset.place = place;
  element.style.left = `calc(${x.toFixed(1)} * var(--u))`;
  element.style.top = `calc(${y.toFixed(1)} * var(--u))`;
}

function texteDuGain(parMinute) {
  return `+${nombre(parMinute, parMinute < 10 ? 1 : 0)}`;
}

function texteDUnBoost({ source, part }) {
  const pourcent = texte(ZONE, 'habillage.pourcent', { signe: part < 0 ? '−' : '+', n: Math.round(Math.abs(part) * 100) });
  return texte(ZONE, `habillage.boost.${source}`, { part: pourcent });
}

// La pastille « Toi » allumée de force (le tutoriel s'en sert pour l'étape voir_double), même sans travail en cours.
let doubleMontre = false;
export function montrerLeDouble(oui = true) {
  doubleMontre = Boolean(oui);
}

// L'habillage ouvert (un seul à la fois), pour zonesDeLHabillage.
let ouvert = null;

// Les rectangles qu'occupe l'habillage, en px de la maquette depuis le coin haut gauche de l'écran du jeu :
// [{ nom, x, y, largeur, hauteur }] (retour, bandeau, ameliorer, action, detail, nettoyage, s'ils se voient) ; [] sans
// intérieur ouvert. La pièce se cadre dans ce qui reste, et la boîte du guidage ne les couvre pas (V4-J2, J3).
export function zonesDeLHabillage() {
  if (!ouvert) return [];
  const cadre = ouvert.racine.getBoundingClientRect();
  if (!cadre.height) return [];
  const u = cadre.height / HAUTEUR_DE_LA_MAQUETTE;
  return Object.entries(ouvert.places)
    .map(([nom, element]) => [nom, element.getBoundingClientRect()])
    .filter(([, r]) => r.width > 0 && r.height > 0)
    .map(([nom, r]) => ({ nom, x: (r.left - cadre.left) / u, y: (r.top - cadre.top) / u, largeur: r.width / u, hauteur: r.height / u }));
}

// Pose l'habillage et renvoie de quoi le tenir à jour : mettreAJour({ bonus, partDuBonus, pile, cases, action, resume,
// nettoyage }), placer({ porte }), ajouterBulle({ icone, texte }) et placerBulle(bulle, point), annoncer(texte) et
// fermer(). action : { texte, possible, agir, poste, type, aller } ou null ; le bouton porte data-poste et data-type
// (aller : il emmène au poste). nettoyage : { fait, total } ou null. idBatiment : le bâtiment, pour Améliorer et le gain
// par minute (null : ni l'un ni l'autre, le bandeau montre la consigne).
export function ouvrirHabillage({ titre, consigne, idBatiment = null }, auRetour) {
  chargerLeStyle();
  const racine = creer('div', 'interieur-habillage');
  const retour = bouton('bouton interieur-retour', '←', auRetour);
  retour.setAttribute('aria-label', texte(ZONE, 'interieur.retour'));

  // Le bandeau : nom et niveau ; le gain par minute en grand ; les boosts en pastilles. Sans gain : la consigne.
  const bandeau = creer('div', 'interieur-bandeau');
  bandeau.setAttribute('role', 'button');
  bandeau.tabIndex = 0;
  bandeau.setAttribute('aria-label', texte(ZONE, 'habillage.detail'));
  const ligneDuNom = creer('div', 'interieur-bandeau-nom');
  const niveau = creer('span', 'interieur-niveau');
  ligneDuNom.append(creer('h2', 'interieur-titre', titre), niveau);
  const ligneDuGain = creer('div', 'interieur-bandeau-gain');
  const iconeDuGain = creer('img', 'interieur-gain-icone');
  iconeDuGain.alt = '';
  const chiffre = creer('span', 'interieur-gain');
  ligneDuGain.append(iconeDuGain, chiffre, creer('span', 'interieur-gain-unite', texte(ZONE, 'habillage.parMinute')));
  const pastilles = creer('div', 'interieur-boosts');
  const consigneDuBandeau = creer('p', 'interieur-consigne', consigne || '');
  bandeau.append(ligneDuNom, ligneDuGain, pastilles, consigneDuBandeau);

  const ameliorer = bouton('bouton interieur-ameliorer', texte(ZONE, 'interieur.ameliorer'), () => ouvrirLAmelioration(idBatiment));
  ameliorer.hidden = !idBatiment;
  const pointDAmelioration = creer('span', 'interieur-ameliorer-point');
  pointDAmelioration.hidden = true;
  ameliorer.append(pointDAmelioration);

  // Le détail (rang 2 et 3), replié : ouvert et fermé par un toucher sur le bandeau, ou par sa croix.
  const detail = creer('div', 'interieur-detail');
  detail.hidden = true;
  const fermerLeDetail = bouton('interieur-detail-fermer', '×', () => basculerLeDetail(false));
  fermerLeDetail.setAttribute('aria-label', texte(ZONE, 'habillage.fermer'));
  const consigneDuDetail = creer('p', 'interieur-detail-consigne', consigne || '');
  consigneDuDetail.hidden = !consigne;
  const resume = creer('p', 'interieur-resume-batiment');
  resume.hidden = true;
  const suivant = creer('p', 'interieur-detail-suivant');
  suivant.hidden = true;
  const titreDesBoosts = creer('p', 'interieur-detail-titre', texte(ZONE, 'habillage.boosts'));
  const listeDesBoosts = creer('div', 'interieur-detail-boosts');
  const astuce = creer('p', 'interieur-detail-astuce', texte(ZONE, 'interieur.bonus.astuce'));
  const note = creer('p', 'interieur-note', texte(ZONE, 'interieur.cases'));
  const cases = creer('div', 'interieur-pile');
  detail.append(fermerLeDetail, consigneDuDetail, resume, suivant, titreDesBoosts, listeDesBoosts, astuce, note, cases);
  const sansGainDuTout = !idBatiment;
  titreDesBoosts.hidden = sansGainDuTout;
  listeDesBoosts.hidden = sansGainDuTout;

  const bulle = creer('div', 'interieur-bulle');
  const action = creer('button', 'bouton interieur-action');
  action.type = 'button';
  bulle.append(action);
  bulle.hidden = true;
  const porte = creer('div', 'interieur-porte');
  porte.hidden = true;
  const avancee = creer('div', 'interieur-nettoyage');
  const barre = creer('span', 'interieur-nettoyage-barre');
  const libelle = creer('span', 'interieur-nettoyage-texte');
  avancee.append(barre, libelle);
  avancee.hidden = true;
  const annonce = creer('p', 'interieur-annonce');
  annonce.hidden = true;
  racine.append(retour, bandeau, ameliorer, detail, bulle, porte, avancee, annonce);
  document.getElementById('interface').append(racine);

  let agir = null;
  let signature = '';
  let pointDuPersonnage = null;
  action.addEventListener('click', () => agir?.());

  function basculerLeDetail(ouvrir = detail.hidden) {
    detail.hidden = !ouvrir;
    bandeau.classList.toggle('interieur-bandeau-ouvert', ouvrir);
  }
  bandeau.addEventListener('click', () => basculerLeDetail());
  bandeau.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') basculerLeDetail(); });

  // ----- Le chiffre vit : il monte en douceur, et le « +X/min » s'envole d'où vient le gain vers le bandeau. -----
  let affiche = null;
  let cible = 0;
  let depart = 0;
  let debut = 0;
  let animation = 0;
  let origineDuProchainEnvol = null;

  function ecrireLeChiffre(valeur) {
    chiffre.textContent = texteDuGain(valeur);
  }

  function avancer(instant) {
    const t = Math.min(1, (instant - debut) / reglages().monteeMs);
    affiche = depart + (cible - depart) * (1 - (1 - t) ** 3);
    ecrireLeChiffre(affiche);
    animation = t < 1 ? requestAnimationFrame(avancer) : 0;
  }

  function envoler(ecart) {
    const origine = origineDuProchainEnvol || pointDuPersonnage;
    origineDuProchainEnvol = null;
    if (!origine || effetsReduits()) return;
    const cadre = racine.getBoundingClientRect();
    const u = cadre.height / HAUTEUR_DE_LA_MAQUETTE;
    const vers = chiffre.getBoundingClientRect();
    const element = creer('span', 'interieur-envol', `${texteDuGain(ecart)}${texte(ZONE, 'habillage.parMinute')}`);
    poserSur(element, origine);
    element.style.setProperty('--dx', `${((vers.left + vers.width / 2 - cadre.left) / u - origine.x).toFixed(1)}`);
    element.style.setProperty('--dy', `${((vers.top + vers.height / 2 - cadre.top) / u - origine.y).toFixed(1)}`);
    element.style.animationDuration = `${reglages().envolMs}ms`;
    element.addEventListener('animationend', () => element.remove());
    racine.append(element);
    bandeau.classList.remove('interieur-bandeau-monte');
    void bandeau.offsetWidth;
    bandeau.classList.add('interieur-bandeau-monte');
  }

  function suivreLeGain(parMinute) {
    if (affiche === null) {
      affiche = cible = parMinute;
      ecrireLeChiffre(parMinute);
      return;
    }
    if (Math.abs(parMinute - cible) < 1e-6) return;
    const ecart = parMinute - cible;
    if (ecart > cible * reglages().ecartVisible) envoler(ecart);
    cible = parMinute;
    if (effetsReduits()) {
      cancelAnimationFrame(animation);
      animation = 0;
      affiche = cible;
      ecrireLeChiffre(cible);
      return;
    }
    depart = affiche;
    debut = performance.now();
    if (!animation) animation = requestAnimationFrame(avancer);
  }

  // Une case achetée : le prochain « +X » part de son poste.
  const arreterLAchat = ecouter('poste_achete', ({ batiment, poste }) => {
    if (batiment === idBatiment) origineDuProchainEnvol = positionDuPoste(poste);
  });

  // ----- Les chiffres du bâtiment (gain, boosts, Améliorer, prochain niveau), relus à intervalle régulier. -----
  function pastille({ source, part, actif, reste }, avecBarre) {
    const element = creer('span', `interieur-boost interieur-boost-${source}`);
    const allume = actif || (source === 'travail' && doubleMontre);
    element.classList.toggle('interieur-boost-allume', Boolean(allume));
    element.classList.toggle('interieur-boost-baisse', part < 0);
    if (source === 'travail') element.classList.add('toi-double'); // la cible de l'étape voir_double du tutoriel
    element.append(creer('span', 'interieur-boost-texte', texteDUnBoost({ source, part })));
    if (avecBarre && source === 'travail' && actif) {
      const jauge = creer('span', 'interieur-boost-barre');
      jauge.style.setProperty('--part', String(reste ?? 1));
      element.append(jauge);
    }
    return element;
  }

  let signatureDesChiffres = '';
  function relireLesChiffres() {
    // Le rythme et les boosts : ceux que le domaine du bâtiment déclare (declarerBoucle, V4-J4) ; sans boucle, rien.
    const boucle = idBatiment ? boucleDe(idBatiment) : null;
    const gain = boucle?.gainParMinute(idBatiment) ?? null;
    const liste = boucle?.boosts(idBatiment) ?? [];
    const infos = idBatiment ? domaineDuBatiment(idBatiment)?.infosDuBatiment(idBatiment) : null;
    const possible = Boolean(infos && !infos.chantier && !infos.blocage && infos.cout && peutPayer(infos.cout));
    bandeau.classList.toggle('interieur-bandeau-sans-gain', !gain);
    if (gain) {
      if (iconeDuGain.dataset.ressource !== gain.ressource) {
        iconeDuGain.dataset.ressource = gain.ressource;
        iconeDuGain.src = adresse(ficheRessource(gain.ressource).icone);
      }
      suivreLeGain(gain.parMinute);
    }
    const nouvelle = JSON.stringify([liste.map((b) => [b.source, b.part, b.actif, Math.round((b.reste ?? 1) * 50)]), doubleMontre, infos?.niveau, infos?.effetSuivant, infos?.cout, infos?.texteDuBlocage, possible]);
    if (nouvelle === signatureDesChiffres) return;
    signatureDesChiffres = nouvelle;
    niveau.textContent = infos?.niveau > 0 ? texte(ZONE, 'habillage.niveau', { n: infos.niveau }) : '';
    const auBandeau = [liste[0], ...liste.slice(1).sort((a, b) => Math.abs(b.part) - Math.abs(a.part))].filter(Boolean).slice(0, PASTILLES_AU_BANDEAU);
    pastilles.replaceChildren(...auBandeau.map((b) => pastille(b, true)));
    listeDesBoosts.replaceChildren(...liste.map((b) => pastille(b, false)));
    pointDAmelioration.hidden = !possible;
    ameliorer.classList.toggle('interieur-ameliorer-possible', possible);
    const lignes = [];
    if (infos?.effetSuivant) lignes.push(texte(ZONE, 'habillage.suivant', { n: infos.niveau + 1, effet: infos.effetSuivant }));
    if (infos?.cout && !infos.chantier) lignes.push(texte(ZONE, 'habillage.cout', { cout: texteDeRessources(infos.cout) }));
    if (infos?.texteDuBlocage) lignes.push(infos.texteDuBlocage);
    suivant.textContent = lignes.join(' · ');
    suivant.hidden = !lignes.length;
  }
  relireLesChiffres();
  const minuterie = setInterval(relireLesChiffres, reglages().relectureMs);

  ouvert = { racine, places: { retour, bandeau, ameliorer, action: bulle, detail, nettoyage: avancee } };

  return {
    mettreAJour(vue) {
      agir = vue.action?.possible ? vue.action.agir : null;
      const nouvelle = JSON.stringify([vue.bonus, doubleMontre, vue.pile, vue.cases, vue.action?.texte, vue.action?.possible, vue.action?.poste, vue.resume, vue.nettoyage]);
      if (nouvelle === signature) return;
      signature = nouvelle;
      // Le bonus du travail : sa pastille est dans le bandeau (relireLesChiffres) ; un bonus que la vie de la pièce donne
      // en texte (une pièce hors du tycoon) se lit dans le détail.
      astuce.textContent = vue.bonus && !idBatiment ? vue.bonus : texte(ZONE, 'interieur.bonus.astuce');
      note.textContent = texte(ZONE, vue.pile.length ? 'interieur.mains' : 'interieur.cases');
      cases.replaceChildren(...Array.from({ length: vue.cases }, (_, i) => caseDInventaire(vue.pile[i])));
      note.hidden = !vue.cases;
      cases.hidden = !vue.cases;
      remplirCeQuOnPorte(porte, vue.pile);
      bulle.hidden = !vue.action;
      action.textContent = vue.action?.texte || '';
      action.disabled = !vue.action?.possible;
      action.dataset.poste = vue.action?.poste || '';
      action.dataset.type = vue.action?.type || '';
      action.classList.toggle('interieur-aller', Boolean(vue.action?.aller));
      resume.hidden = !vue.resume;
      resume.textContent = vue.resume || '';
      avancee.hidden = !vue.nettoyage;
      if (vue.nettoyage) {
        barre.style.setProperty('--part', String(vue.nettoyage.total ? vue.nettoyage.fait / vue.nettoyage.total : 1));
        libelle.textContent = texte(ZONE, 'interieur.nettoyage.avancee', { fait: vue.nettoyage.fait, total: vue.nettoyage.total });
      }
    },
    // Suit la pièce à l'écran (px de la maquette) : porte { x, y } (le bas de la bulle de ce qu'on porte), ou null.
    // C'est aussi de là que part le « +X/min » d'un geste. Le bouton d'action reste en bas à droite.
    placer(places) {
      if (places.porte) {
        poserSur(porte, places.porte);
        pointDuPersonnage = places.porte;
      }
      porte.classList.toggle('interieur-porte-cachee', !places.porte);
    },
    // La bulle d'un visiteur (ce qu'il demande) : une icône et un texte ; elle se pose avec placerBulle.
    ajouterBulle({ icone, texte: contenu }) {
      const element = creer('div', 'interieur-visiteur-bulle');
      if (icone) {
        const image = creer('img', 'interieur-visiteur-icone');
        image.src = icone;
        image.alt = '';
        element.append(image);
      }
      element.append(creer('span', 'interieur-visiteur-texte', contenu));
      racine.append(element);
      return element;
    },
    placerBulle(element, point) {
      poserSur(element, point);
    },
    // Un message au milieu de l'écran (« Tout est propre ! »).
    annoncer(message) {
      annonce.textContent = message;
      annonce.hidden = false;
    },
    fermer() {
      clearInterval(minuterie);
      cancelAnimationFrame(animation);
      arreterLAchat();
      if (ouvert?.racine === racine) ouvert = null;
      racine.remove();
    },
  };
}

// Le résumé affiché un instant après la sortie : ce que le travail à la main a fait gagner.
// (Ce qui a seulement changé de place, comme le blé mis en rayon, n'y figure pas.)
export function afficherResume(bilan) {
  const gains = Object.entries(bilan).filter(([, n]) => Math.floor(n) > 0).map(([id, n]) => texte(ZONE, 'interieur.resume.gain', {
    n: Math.floor(n), ressource: nomDeRessource(id).toLowerCase(),
  }));
  if (!gains.length) return;
  chargerLeStyle();
  const resume = creer('p', 'interieur-resume', texte(ZONE, 'interieur.resume', { gains: gains.join(', ') }));
  document.getElementById('interface').append(resume);
  setTimeout(() => resume.remove(), lireDonnees(ZONE).interieur.resumeMs);
}
