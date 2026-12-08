// Les autres royaumes (V2, mission M ; docs/conception/13-multijoueur.md) : la fenêtre « Royaumes » et ses trois
// onglets, la fiche d'un joueur, et le petit bouton qui les ouvre.
// - Guilde : sans guilde, en créer une (nom, blason) ou en chercher une et demander à entrer, répondre aux invitations ;
//   avec une guilde : ses membres et leurs rôles, les demandes (chef et officiers), le trésor et ses bonus, l'entraide,
//   la guerre de guildes et le classement de la saison, et le salon (messages prédéfinis et émotes, B17).
// - Royaumes : chercher un joueur par son pseudo, les voisins du moment ; toucher un nom ouvre sa fiche.
// - Attaques : ce qu'il reste d'attaques aujourd'hui, le bouclier, les rapports (revoir le combat, prendre sa revanche).
// La fiche d'un joueur : rang, renommée, guilde, alliance ; Visiter (son village, en lecture seule), Attaquer, l'alliance,
// inviter dans sa guilde. Rien n'est affiché sans compte, ni tant que le serveur ne connaît pas ces fonctions (GET /sante).
// Tout est du kit (creer, surTap, .bouton) ; un pseudo ou un nom de guilde est toujours posé en texte, jamais en HTML.
// Règle « on cache, on ne retire pas » (piège 22) : le bouton de la barre est caché, jamais retiré.

import { attaquerLaCopie, blocDeDiplomatie, revoirLAttaque, voisinsDuMonde } from '../../guerre/guerre.js';
import { declarerFacteurDeProduction, nomDeRessource, offresEnGemmes, quantite } from '../economie/economie.js';
import { imageDe } from '../effets/effets.js';
import {
  attaquesEnLigne, bloquerAuSalon, bloquesAuSalon, chercherDesGuildes, chercherDesRoyaumes, classementDeRenommee, classementDesGuildes, direAuSalon, ecouter, etat, fermerLeSalon, ficheDuRoyaume,
  gesteDeGuilde, guildesEnLigne, invitationsDeGuilde, lireDonnees, lireLeGrandLivre, lireMaGuilde, maGuilde, messagesDuSalon, ouvrirLeSalon, pseudoConnecte, rapportsDesAttaques,
  signalerAuSalon, texte, formatDeLaLangue,
} from '../noyau/noyau.js';
import { ouvrirLaVisite } from '../rendu/rendu.js';
import { demanderLeCompte } from './compte.js';
import { creer } from './elements.js';
import { afficherMessage } from './messages.js';
import { PANNEAU_DES_ROYAUMES, PANNEAU_DU_JOUEUR } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { placeDansLaBarre } from './places.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const ONGLETS = ['guilde', 'royaumes', 'attaques', 'classement'];
const MS_HEURE = 3600000;

function regles() {
  return lireDonnees('socle/noyau').guildes;
}

function adresse(chemin) {
  return new URL(chemin, document.baseURI).href;
}

function bouton(cle, auTap, signal, { classe = '', variables = {}, desactive = false } = {}) {
  const element = creer(`button.bouton${classe}`, { type: 'button', texte: texte(ZONE, cle, variables) });
  element.disabled = desactive;
  surTap(element, auTap, signal);
  return element;
}

function ligne(cle, variables = {}, classe = '') {
  return creer(`p.royaumes-ligne${classe}`, { texte: texte(ZONE, cle, variables) });
}

function blason(id) {
  const chemin = imageDe(id);
  return chemin ? creer('img.royaumes-blason', { src: adresse(chemin), alt: '' }) : creer('span.royaumes-blason');
}

// Un refus du serveur dit par une phrase (la clé du refus si elle existe, sinon une phrase générale).
function direLeRefus(prefixe, raison) {
  const cle = `${prefixe}.${raison}`;
  afficherMessage(ZONE, texte(ZONE, cle) === cle ? 'royaumes.refus' : cle);
}

function nomDuRang(id) {
  return id ? texte('socle/progression', `rang.${id}.nom`) : '?';
}

function texteDuLot(lot) {
  const morceaux = Object.entries(lot ?? {}).filter(([, n]) => n).map(([id, n]) => `${Math.abs(n)} ${nomDeRessource(id).toLowerCase()}`);
  return morceaux.length ? morceaux.join(', ') : texte(ZONE, 'royaumes.rien');
}

function pourcent(part) {
  return Math.round((part ?? 0) * 100);
}

// ----- La fiche d'un joueur -----

// V3-PA7 : la pastille d'un royaume de la machine (machine : vrai, serveur/cloudflare/voisins.js), et sa feuille.
const FEUILLE = new URL('./royaumes.css', import.meta.url).href;

function poserLaFeuille() {
  if (!document.querySelector(`link[href="${FEUILLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE }));
}

function pastilleDeLaMachine() {
  return creer('span.royaumes-machine', { texte: texte(ZONE, 'royaumes.machine') });
}

function ouvrirLaFiche(pseudo) {
  ouvrirPanneau(PANNEAU_DU_JOUEUR, { pseudo });
}

function nomTouchable(pseudo, signal, suffixe = '') {
  const element = creer('button.royaumes-nom', { type: 'button', texte: `${pseudo.replace('#', '')}${suffixe}` });
  surTap(element, () => ouvrirLaFiche(pseudo), signal);
  return element;
}

function remplirLaFiche(corps, fiche, signal) {
  const nom = fiche.pseudo.replace('#', '');
  const rouvrir = () => ouvrirLaFiche(fiche.pseudo);
  const diplomatie = blocDeDiplomatie(fiche.pseudo, rouvrir);
  const voisin = { pseudo: fiche.pseudo, copie: fiche.copie, allie: fiche.allies, bouclier: fiche.bouclier };
  const moi = maGuilde();
  const heures = fiche.bouclier ? Math.max(1, Math.ceil((fiche.bouclier - Date.now()) / MS_HEURE)) : 0;
  // Un royaume de la machine : ni guilde, ni alliance, ni invitation ; on le visite et on l'attaque.
  const machine = Boolean(fiche.machine);
  const lignes = [
    machine ? creer('p.royaumes-ligne', {}, [pastilleDeLaMachine(), creer('span', { texte: texte(ZONE, 'joueur.machine') })]) : null,
    ligne('joueur.rang', { rang: nomDuRang(fiche.rang), renommee: fiche.renommee }),
    fiche.copie?.nom ? ligne('joueur.royaume', { nom: fiche.copie.nom }) : null,
    machine ? null : fiche.guilde ? creer('p.royaumes-ligne', {}, [blason(fiche.guilde.blason), creer('span', { texte: texte(ZONE, 'joueur.guilde', { nom: fiche.guilde.nom }) })]) : ligne('joueur.sans_guilde'),
    machine ? null : ligne('joueur.alliance', { etat: diplomatie.etat }),
    heures ? ligne('joueur.bouclier', { h: heures }) : null,
    ...(machine ? [] : diplomatie.lignes.map((l) => creer('p.royaumes-ligne', { texte: `${l.libelle} : ${l.valeur}` }))),
  ];
  const actions = [
    bouton('joueur.visiter', () => { fermerPanneau(PANNEAU_DU_JOUEUR); fermerPanneau(PANNEAU_DES_ROYAUMES); ouvrirLaVisite(fiche); }, signal),
    fiche.allies ? null : bouton('joueur.attaquer', () => { fermerPanneau(PANNEAU_DU_JOUEUR); fermerPanneau(PANNEAU_DES_ROYAUMES); attaquerLaCopie(voisin); }, signal, { desactive: Boolean(fiche.refus && fiche.refus !== 'equipe') }),
    // Alliés par la guilde : pas d'alliance à proposer en plus.
    ...(machine || (fiche.allies && !fiche.alliance) ? [] : diplomatie.actions ?? [diplomatie.action]).filter(Boolean).map((action) => {
      const element = creer('button.bouton.secondaire', { type: 'button', texte: action.texte });
      surTap(element, action.faire, signal);
      return element;
    }),
    moi && moi.role !== 'membre' && !fiche.guilde && !machine && !fiche.pseudo.startsWith('#')
      ? bouton('joueur.inviter', async () => { const reponse = await gesteDeGuilde('inviter', { pseudo: fiche.pseudo }); if (reponse.ok) afficherMessage(ZONE, 'guilde.invite', { nom }); else direLeRefus('guilde.refus', reponse.raison); }, signal, { classe: '.secondaire' })
      : null,
  ];
  corps.replaceChildren(...[...lignes.filter(Boolean), fiche.refus && fiche.refus !== 'allies' ? ligne(`joueur.refus.${fiche.refus}`, { nom }, '.royaumes-note') : null, creer('div.royaumes-actions', {}, actions.filter(Boolean))].filter(Boolean));
}

function monterLaFiche({ pseudo }, signal) {
  poserLaFeuille();
  const corps = creer('div.royaumes-corps', {}, [ligne('royaumes.attente')]);
  ficheDuRoyaume(pseudo).then((fiche) => {
    if (signal.aborted) return;
    if (!fiche) corps.replaceChildren(ligne('joueur.inconnu'));
    else remplirLaFiche(corps, fiche, signal);
  });
  return creer('section.royaumes.royaumes-fiche', {}, [creer('h2', { texte: String(pseudo).replace('#', '') }), corps]);
}

// Sans compte ni serveur : l'avis, et un bouton qui crée le compte là, tout de suite (demande de V3-PA2, B18).
function avisSansCompte(cle, signal) {
  if (pseudoConnecte()) return ligne(cle);
  const creerLeCompte = async () => {
    if ((await demanderLeCompte()) !== 'connecte') return;
    fermerPanneau(PANNEAU_DES_ROYAUMES);
    ouvrirLesRoyaumes();
  };
  return creer('div.royaumes-bloc', {}, [ligne(cle), creer('div.royaumes-actions', {}, [bouton('accueil.creer', creerLeCompte, signal)])]);
}

// ----- L'onglet Royaumes -----

function ligneDeRoyaume(royaume, signal) {
  return creer('li.royaumes-element', {}, [
    royaume.guilde ? blason(royaume.guilde.blason) : creer('span.royaumes-blason'),
    nomTouchable(royaume.pseudo, signal),
    royaume.machine ? pastilleDeLaMachine() : null,
    creer('span.royaumes-detail', { texte: texte(ZONE, 'royaumes.detail', { rang: nomDuRang(royaume.rang), renommee: royaume.renommee ?? '?' }) }),
  ].filter(Boolean));
}

function ongletRoyaumes(signal) {
  const resultats = creer('ul.royaumes-liste');
  const champ = creer('input.village-champ.royaumes-champ', { type: 'search', name: 'pseudo', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', maxlength: '20', placeholder: texte(ZONE, 'royaumes.chercher') });
  const chercher = async () => {
    const debut = champ.value.trim().toLowerCase();
    if (debut.length < 2) return void resultats.replaceChildren(creer('li.royaumes-vide', { texte: texte(ZONE, 'royaumes.court') }));
    const trouves = await chercherDesRoyaumes(debut);
    if (signal.aborted) return;
    resultats.replaceChildren(...(trouves.length ? trouves.map((r) => ligneDeRoyaume(r, signal)) : [creer('li.royaumes-vide', { texte: texte(ZONE, 'royaumes.personne') })]));
  };
  champ.addEventListener('keydown', (evenement) => { if (evenement.key === 'Enter') chercher(); }, { signal });
  const voisins = voisinsDuMonde().filter((v) => !v.bot);
  return creer('div.royaumes-onglet', {}, [
    creer('div.royaumes-recherche', {}, [champ, bouton('royaumes.trouver', chercher, signal)]),
    resultats,
    creer('h3', { texte: texte(ZONE, 'royaumes.voisins') }),
    voisins.length ? creer('ul.royaumes-liste', {}, voisins.map((v) => ligneDeRoyaume(v, signal))) : ligne('royaumes.sans_voisin'),
  ]);
}

// ----- L'onglet Attaques -----

function ligneDeRapport(rapport, signal) {
  const nom = rapport.avec.replace('#', '');
  const cle = rapport.subie ? (rapport.etoiles > 0 ? 'attaques.subie_perdue' : 'attaques.subie_tenue') : (rapport.etoiles > 0 ? 'attaques.menee_gagnee' : 'attaques.menee_perdue');
  return creer('li.royaumes-element.royaumes-rapport', {}, [
    creer('span.royaumes-detail', { texte: texte(ZONE, cle, { nom, etoiles: rapport.etoiles, lot: texteDuLot(rapport.lot) }) }),
    creer('div.royaumes-actions', {}, [
      bouton('attaques.revoir', () => { fermerPanneau(PANNEAU_DES_ROYAUMES); revoirLAttaque(rapport.id); }, signal, { classe: '.secondaire' }),
      rapport.revanche ? bouton('attaques.revanche', () => { fermerPanneau(PANNEAU_DES_ROYAUMES); attaquerLaCopie({ pseudo: rapport.avec }, { revanche: rapport.id }); }, signal) : null,
      nomTouchable(rapport.avec, signal),
    ].filter(Boolean)),
  ]);
}

function ongletAttaques(signal) {
  const corps = creer('div.royaumes-onglet', {}, [ligne('royaumes.attente')]);
  rapportsDesAttaques().then((reponse) => {
    if (signal.aborted) return;
    if (!reponse) return void corps.replaceChildren(avisSansCompte('attaques.hors_ligne', signal));
    const heures = reponse.bouclier ? Math.max(1, Math.ceil((reponse.bouclier - Date.now()) / MS_HEURE)) : 0;
    corps.replaceChildren(
      ligne('attaques.restantes', { n: reponse.restantes }),
      ligne(heures ? 'attaques.bouclier' : 'attaques.sans_bouclier', { h: heures }),
      reponse.rapports.length ? creer('ul.royaumes-liste', {}, reponse.rapports.map((r) => ligneDeRapport(r, signal))) : ligne('attaques.aucune'),
    );
  });
  return corps;
}

// ----- L'onglet Guilde : sans guilde -----

function formulaireDeCreation(redessiner, signal) {
  let choisi = regles().blasons[0];
  const nom = creer('input.village-champ.royaumes-champ', { type: 'text', name: 'guilde', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', maxlength: String(regles().nomMax), placeholder: texte(ZONE, 'guilde.nom') });
  const choix = regles().blasons.map((id) => {
    const element = creer('button.royaumes-choix-blason', { type: 'button', 'data-blason': id }, [blason(id)]);
    surTap(element, () => { choisi = id; choix.forEach((c) => c.classList.toggle('actif', c === element)); }, signal);
    return element;
  });
  choix[0].classList.add('actif');
  const creerLaGuilde = async () => {
    const reponse = await gesteDeGuilde('creer', { nom: nom.value.trim().toLowerCase(), blason: choisi });
    if (!reponse.ok) return direLeRefus('guilde.refus', reponse.raison);
    afficherMessage(ZONE, 'guilde.creee', { nom: reponse.guilde.nom });
    return redessiner();
  };
  return creer('div.royaumes-bloc', {}, [
    creer('h3', { texte: texte(ZONE, 'guilde.creer.titre') }),
    ligne('guilde.creer.regle', { min: regles().nomMin, max: regles().nomMax }, '.royaumes-note'),
    nom,
    creer('div.royaumes-blasons', {}, choix),
    bouton('guilde.creer', creerLaGuilde, signal),
  ]);
}

function ligneDeGuilde(guilde, signal, action) {
  return creer('li.royaumes-element', {}, [blason(guilde.blason), creer('strong', { texte: guilde.nom }), guilde.membres !== undefined ? creer('span.royaumes-detail', { texte: texte(ZONE, 'guilde.places', { n: guilde.membres, max: guilde.max }) }) : null, action].filter(Boolean));
}

function sansGuilde(reponse, redessiner, signal) {
  const liste = creer('ul.royaumes-liste');
  const champ = creer('input.village-champ.royaumes-champ', { type: 'search', name: 'recherche_guilde', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', maxlength: String(regles().nomMax), placeholder: texte(ZONE, 'guilde.chercher') });
  const demander = async (guilde) => {
    const retour = await gesteDeGuilde('demander', { id: guilde.id });
    if (!retour.ok) return direLeRefus('guilde.refus', retour.raison);
    afficherMessage(ZONE, retour.guilde ? 'guilde.entree' : 'guilde.demandee', { nom: guilde.nom });
    return redessiner();
  };
  // Champ vide : les guildes ouvertes, proposées sans rien taper (V3-PA7) ; sinon, celles dont le nom commence ainsi.
  const sousTitre = creer('p.royaumes-note');
  const chercher = async () => {
    const nom = champ.value.trim().toLowerCase();
    const trouvees = await chercherDesGuildes(nom);
    if (signal.aborted) return;
    sousTitre.textContent = texte(ZONE, nom ? 'guilde.resultats' : 'guilde.ouvertes');
    liste.replaceChildren(...(trouvees.length ? trouvees.map((g) => ligneDeGuilde(g, signal, bouton('guilde.demander', () => demander(g), signal, { classe: '.secondaire', desactive: g.membres >= g.max }))) : [creer('li.royaumes-vide', { texte: texte(ZONE, nom ? 'guilde.aucune' : 'guilde.aucune_ouverte') })]));
  };
  champ.addEventListener('keydown', (evenement) => { if (evenement.key === 'Enter') chercher(); }, { signal });
  chercher();
  const repondre = async (guilde, oui) => {
    const retour = await gesteDeGuilde(oui ? 'rejoindre' : 'decliner', { id: guilde.id });
    if (!retour.ok) direLeRefus('guilde.refus', retour.raison);
    else if (oui) afficherMessage(ZONE, 'guilde.entree', { nom: guilde.nom });
    redessiner();
  };
  return creer('div.royaumes-onglet', {}, [
    reponse.invitations?.length ? creer('div.royaumes-bloc', {}, [creer('h3', { texte: texte(ZONE, 'guilde.invitations') }), creer('ul.royaumes-liste', {}, reponse.invitations.map((g) => ligneDeGuilde(g, signal, creer('div.royaumes-actions', {}, [bouton('guilde.rejoindre', () => repondre(g, true), signal), bouton('guilde.decliner', () => repondre(g, false), signal, { classe: '.secondaire' })]))))]) : null,
    reponse.demandes?.length ? ligne('guilde.demande_en_cours', { nom: reponse.demandes[0].nom }, '.royaumes-note') : null,
    creer('div.royaumes-bloc', {}, [creer('h3', { texte: texte(ZONE, 'guilde.rejoindre.titre') }), creer('div.royaumes-recherche', {}, [champ, bouton('royaumes.trouver', chercher, signal)]), sousTitre, liste]),
    formulaireDeCreation(redessiner, signal),
  ].filter(Boolean));
}

// ----- L'onglet Guilde : ma guilde -----

function blocDesMembres(guilde, agir, signal) {
  const moi = pseudoConnecte();
  const chef = guilde.role === 'chef';
  const lignes = guilde.membres.map((membre) => {
    const actions = [];
    if (membre.pseudo !== moi && chef) {
      actions.push(bouton(membre.role === 'officier' ? 'guilde.remettre_membre' : 'guilde.nommer_officier', () => agir('role', { pseudo: membre.pseudo, role: membre.role === 'officier' ? 'membre' : 'officier' }), signal, { classe: '.secondaire' }));
      actions.push(bouton('guilde.transmettre', () => agir('transmettre', { pseudo: membre.pseudo }, true), signal, { classe: '.secondaire' }));
    }
    if (membre.pseudo !== moi && (chef || (guilde.role === 'officier' && membre.role === 'membre'))) actions.push(bouton('guilde.renvoyer', () => agir('renvoyer', { pseudo: membre.pseudo }, true), signal, { classe: '.secondaire' }));
    return creer(`li.royaumes-element${membre.enLigne ? '.en-ligne' : ''}`, {}, [
      nomTouchable(membre.pseudo, signal, membre.pseudo === moi ? texte(ZONE, 'guilde.moi') : ''),
      creer('span.royaumes-detail', { texte: texte(ZONE, `guilde.role.${membre.role}`) }),
      actions.length ? creer('div.royaumes-actions', {}, actions) : null,
    ].filter(Boolean));
  });
  const demandes = guilde.demandes.filter((d) => d.sorte === 'demande').map((d) => creer('li.royaumes-element', {}, [
    nomTouchable(d.pseudo, signal),
    creer('div.royaumes-actions', {}, [bouton('guilde.accepter', () => agir('accepter', { pseudo: d.pseudo }), signal), bouton('guilde.refuser', () => agir('refuser', { pseudo: d.pseudo }), signal, { classe: '.secondaire' })]),
  ]));
  return creer('div.royaumes-bloc', {}, [
    creer('h3', { texte: texte(ZONE, 'guilde.membres', { n: guilde.membres.length, max: guilde.max }) }),
    demandes.length ? creer('ul.royaumes-liste.royaumes-demandes', {}, demandes) : null,
    creer('ul.royaumes-liste', {}, lignes),
    bouton('guilde.quitter', () => agir('quitter', {}, true), signal, { classe: '.secondaire' }),
  ].filter(Boolean));
}

function blocDuTresor(guilde, agir, signal) {
  const paliers = regles().tresor.paliers;
  const prochain = paliers.find((palier) => palier.valeur > guilde.valeur);
  // Un don : le dixième de ce qu'on a de la ressource la plus abondante parmi celles qu'on peut donner, d'un seul toucher.
  const donnables = ['or', 'bois', 'pierre', 'fer', 'ble'].map((id) => ({ id, n: Math.floor(quantite(id) / 10) })).filter((d) => d.n > 0);
  return creer('div.royaumes-bloc', {}, [
    creer('h3', { texte: texte(ZONE, 'guilde.tresor', { n: guilde.valeur }) }),
    ligne('guilde.bonus', { production: pourcent(guilde.bonus.production), bouclier: pourcent(guilde.bonus.bouclier), butin: pourcent(guilde.bonus.butin) }),
    prochain ? ligne('guilde.prochain_palier', { n: prochain.valeur - guilde.valeur }, '.royaumes-note') : ligne('guilde.dernier_palier', {}, '.royaumes-note'),
    creer('div.royaumes-actions', {}, donnables.map((d) => bouton('guilde.donner', async () => {
      const reponse = await gesteDeGuilde('don', { lot: { [d.id]: d.n } });
      if (!reponse.ok) return direLeRefus('guilde.refus.don', reponse.raison);
      afficherMessage(ZONE, 'guilde.don_fait', { lot: texteDuLot(reponse.don) });
      await lireLeGrandLivre();
      return agir(null);
    }, signal, { classe: '.secondaire', variables: { n: d.n, ressource: nomDeRessource(d.id).toLowerCase() } }))),
  ]);
}

function blocDeLEntraide(guilde, agir, signal) {
  const moi = pseudoConnecte();
  const demandes = guilde.entraides.map((e) => creer('li.royaumes-element', {}, [
    creer('span.royaumes-detail', { texte: texte(ZONE, 'guilde.entraide.ligne', { nom: e.pour, batiment: texte(e.batiment.split('.')[0], `batiment.${e.batiment.split('.')[1]}.nom`), n: e.aides.length, max: regles().entraide.aidesParDemande }) }),
    e.pour !== moi && !e.aides.includes(moi) ? bouton('guilde.entraide.aider', () => agir('aider', { id: e.id }), signal) : null,
  ].filter(Boolean)));
  return creer('div.royaumes-bloc', {}, [
    creer('h3', { texte: texte(ZONE, 'guilde.entraide.titre') }),
    ligne('guilde.entraide.regle', { s: regles().entraide.secondes }, '.royaumes-note'),
    demandes.length ? creer('ul.royaumes-liste', {}, demandes) : ligne('guilde.entraide.aucune'),
    creer('div.royaumes-actions', {}, chantiersEnCours().map((c) => bouton('guilde.entraide.demander', () => agir('entraide', { batiment: c.cle }), signal, { classe: '.secondaire', variables: { batiment: c.nom } }))),
  ]);
}

// Les chantiers en cours de ce royaume : [{ cle (zone.id), nom }], lus dans l'état (un chantier est { niveau, chantier }).
function chantiersEnCours() {
  const liste = [];
  for (const zone of ['tycoon', 'ville', 'guerre']) {
    for (const [id, batiment] of Object.entries(etatDe(zone)?.batiments ?? {})) if (batiment?.chantier) liste.push({ cle: `${zone}.${id}`, nom: texte(zone, `batiment.${id}.nom`) });
  }
  return liste;
}

function etatDe(zone) {
  return etat[zone] ?? null;
}

function blocDeLaGuerre(guilde, agir, signal) {
  const gradé = guilde.role !== 'membre';
  const jours = Math.max(0, Math.ceil((guilde.saison.fin - Date.now()) / (24 * MS_HEURE)));
  const classement = creer('ol.royaumes-liste');
  classementDesGuildes().then((reponse) => {
    if (signal.aborted || !reponse) return;
    classement.replaceChildren(...(reponse.liste.length ? reponse.liste.map((g) => creer(`li.royaumes-element${g.id === guilde.id ? '.moi' : ''}`, {}, [blason(g.blason), creer('strong', { texte: g.nom }), creer('span.royaumes-detail', { texte: texte(ZONE, 'guilde.guerre.points', { n: g.points }) })])) : [creer('li.royaumes-vide', { texte: texte(ZONE, 'guilde.guerre.sans_points') })]));
  });
  const cible = creer('input.village-champ.royaumes-champ', { type: 'search', name: 'guilde_ennemie', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', maxlength: String(regles().nomMax), placeholder: texte(ZONE, 'guilde.guerre.contre') });
  const declarer = async () => {
    const trouvee = (await chercherDesGuildes(cible.value.trim().toLowerCase())).find((g) => g.nom === cible.value.trim().toLowerCase());
    if (!trouvee) return afficherMessage(ZONE, 'guilde.aucune');
    return agir('guerre', { id: trouvee.id }, true);
  };
  return creer('div.royaumes-bloc', {}, [
    creer('h3', { texte: texte(ZONE, 'guilde.guerre.titre') }),
    ligne('guilde.guerre.saison', { points: guilde.points, jours }),
    guilde.guerres.length ? creer('ul.royaumes-liste', {}, guilde.guerres.map((g) => creer('li.royaumes-element', {}, [
      blason(g.blason), creer('strong', { texte: g.nom }),
      creer('span.royaumes-detail', { texte: texte(ZONE, g.paix ? (g.paix === guilde.id ? 'guilde.guerre.paix_proposee' : 'guilde.guerre.paix_recue') : 'guilde.guerre.en_guerre') }),
      gradé && g.paix !== guilde.id ? bouton(g.paix ? 'guilde.guerre.signer' : 'guilde.guerre.paix', () => agir('paix', { id: g.id }), signal, { classe: '.secondaire' }) : null,
    ].filter(Boolean)))) : ligne('guilde.guerre.en_paix'),
    gradé ? creer('div.royaumes-recherche', {}, [cible, bouton('guilde.guerre.declarer', declarer, signal, { classe: '.secondaire' })]) : null,
    creer('h3', { texte: texte(ZONE, 'guilde.guerre.classement') }),
    classement,
  ].filter(Boolean));
}

function blocDuSalon(signal) {
  const liste = creer('ul.discussion-liste.royaumes-salon');
  const moi = pseudoConnecte();
  const heure = (moment) => new Date(moment).toLocaleTimeString(formatDeLaLangue(), { hour: '2-digit', minute: '2-digit' });
  const redessiner = () => {
    const recus = messagesDuSalon().slice(-lireDonnees(ZONE).discussion.gardes);
    liste.replaceChildren(...(recus.length ? recus.map((m) => creer(`li.discussion-message${m.de === moi ? '.moi' : ''}`, { 'data-de': m.de }, [
      creer('span.discussion-de', { texte: texte(ZONE, 'discussion.de', { de: m.de, heure: heure(m.moment) }) }),
      creer('span.discussion-texte', { texte: texte(ZONE, `discussion.message.${m.id}`) }),
      m.de === moi ? null : bouton('discussion.bloquer', () => bloquerAuSalon(m.de, true), signal, { classe: '.discussion-bloquer' }),
      m.de === moi ? null : bouton('discussion.signaler', () => signalerAuSalon(m.de), signal, { classe: '.discussion-signaler' }),
    ].filter(Boolean))) : [creer('li.royaumes-vide', { texte: texte(ZONE, 'discussion.aucun') })]));
    liste.scrollTop = liste.scrollHeight;
  };
  const debloquer = creer('div.royaumes-actions');
  const relireLesBloques = () => debloquer.replaceChildren(...bloquesAuSalon().map((pseudo) => bouton('guilde.salon.debloquer', () => bloquerAuSalon(pseudo, false), signal, { classe: '.secondaire', variables: { nom: pseudo } })));
  ouvrirLeSalon();
  const arreter = ecouter('message_de_guilde', () => { redessiner(); relireLesBloques(); });
  signal.addEventListener('abort', () => { arreter(); fermerLeSalon(); });
  redessiner();
  const { messages, emotes } = lireDonnees(ZONE).discussion;
  const choix = (ids, classe) => creer(`div.discussion-choix${classe}`, {}, ids.map((id) => {
    const element = creer('button.bouton.discussion-envoyer', { type: 'button', 'data-message': id, texte: texte(ZONE, `discussion.message.${id}`) });
    surTap(element, () => { if (!direAuSalon(id)) afficherMessage(ZONE, 'guilde.salon.ferme'); }, signal);
    return element;
  }));
  return creer('div.royaumes-bloc', {}, [creer('h3', { texte: texte(ZONE, 'guilde.salon.titre') }), ligne('guilde.salon.explication', {}, '.royaumes-note'), liste, choix(messages, ''), choix(emotes, '.royaumes-emotes'), debloquer]);
}

function maGuildeOuverte(guilde, redessiner, signal) {
  let aConfirmer = null;
  // Un geste qui ne se rattrape pas (quitter, renvoyer, transmettre, déclarer la guerre) demande un second toucher.
  const agir = async (geste, corps = {}, grave = false) => {
    if (!geste) return redessiner();
    const cle = `${geste}:${JSON.stringify(corps)}`;
    if (grave && aConfirmer !== cle) { aConfirmer = cle; return afficherMessage(ZONE, 'guilde.confirmer'); }
    aConfirmer = null;
    const reponse = await gesteDeGuilde(geste, corps);
    if (!reponse.ok) direLeRefus('guilde.refus', reponse.raison);
    else if (geste === 'aider') afficherMessage(ZONE, 'guilde.entraide.aide');
    return redessiner();
  };
  return creer('div.royaumes-onglet', {}, [
    creer('div.royaumes-entete', {}, [blason(guilde.blason), creer('strong', { texte: guilde.nom }), creer('span.royaumes-detail', { texte: texte(ZONE, `guilde.role.${guilde.role}`) })]),
    blocDuSalon(signal),
    blocDesMembres(guilde, agir, signal),
    blocDuTresor(guilde, agir, signal),
    blocDeLEntraide(guilde, agir, signal),
    blocDeLaGuerre(guilde, agir, signal),
  ]);
}

function ongletGuilde(signal) {
  const corps = creer('div.royaumes-onglet', {}, [ligne('royaumes.attente')]);
  let enCours = null;
  const redessiner = async () => {
    enCours?.abort();
    enCours = new AbortController();
    signal.addEventListener('abort', () => enCours?.abort(), { once: true });
    const local = enCours.signal;
    const reponse = await lireMaGuilde();
    if (signal.aborted || local.aborted) return;
    if (!reponse) return void corps.replaceChildren(avisSansCompte('guilde.hors_ligne', local));
    corps.replaceChildren(reponse.guilde ? maGuildeOuverte(reponse.guilde, redessiner, local) : sansGuilde(reponse, redessiner, local));
  };
  redessiner();
  // Ce que le salon annonce (un membre arrive, une demande, le trésor monte…) redessine la guilde, pas le salon.
  const arreter = ecouter('guilde_changee', ({ evenement }) => { if (evenement && evenement !== 'presence' && corps.isConnected) redessiner(); });
  signal.addEventListener('abort', arreter);
  return corps;
}

// ----- L'onglet Classement (V3-PA7) : les royaumes par renommée et les guildes de la saison, avec sa place -----

function ligneDeRenommee(royaume, rang, moi, signal) {
  return creer(`li.royaumes-element${royaume.pseudo === moi ? '.moi' : ''}`, {}, [
    creer('span.royaumes-place', { texte: texte(ZONE, 'classement.rang', { n: rang }) }),
    nomTouchable(royaume.pseudo, signal),
    creer('span.royaumes-detail', { texte: texte(ZONE, 'royaumes.detail', { rang: nomDuRang(royaume.rang), renommee: royaume.renommee }) }),
  ]);
}

function blocDesRoyaumes(signal) {
  const liste = creer('ol.royaumes-liste', {}, [creer('li.royaumes-vide', { texte: texte(ZONE, 'classement.attente') })]);
  const place = creer('p.royaumes-note');
  classementDeRenommee().then((classement) => {
    if (signal.aborted) return;
    const lignes = classement?.liste ?? [];
    liste.replaceChildren(...(lignes.length ? lignes.map((r, i) => ligneDeRenommee(r, i + 1, classement.moi?.pseudo, signal)) : [creer('li.royaumes-vide', { texte: texte(ZONE, 'classement.vide') })]));
    const moi = classement?.moi;
    place.textContent = moi?.place ? texte(ZONE, 'classement.royaumes.place', { n: moi.place, renommee: moi.renommee }) : texte(ZONE, 'classement.royaumes.sans_place');
  });
  return creer('div.royaumes-bloc', {}, [creer('h3', { texte: texte(ZONE, 'classement.royaumes.titre') }), place, liste]);
}

function blocDesGuildes(signal) {
  const liste = creer('ol.royaumes-liste', {}, [creer('li.royaumes-vide', { texte: texte(ZONE, 'classement.attente') })]);
  const place = creer('p.royaumes-note');
  classementDesGuildes().then((reponse) => {
    if (signal.aborted) return;
    const lignes = reponse?.liste ?? [];
    liste.replaceChildren(...(lignes.length ? lignes.map((g, i) => creer(`li.royaumes-element${g.id === reponse.mienne ? '.moi' : ''}`, {}, [
      creer('span.royaumes-place', { texte: texte(ZONE, 'classement.rang', { n: i + 1 }) }), blason(g.blason), creer('strong', { texte: g.nom }),
      creer('span.royaumes-detail', { texte: texte(ZONE, 'guilde.guerre.points', { n: g.points }) }),
    ])) : [creer('li.royaumes-vide', { texte: texte(ZONE, 'guilde.guerre.sans_points') })]));
    const mienne = reponse?.maPlace;
    place.textContent = !mienne ? texte(ZONE, 'classement.guildes.sans') : mienne.place ? texte(ZONE, 'classement.guildes.place', { n: mienne.place, points: mienne.points }) : texte(ZONE, 'classement.guildes.sans_points');
  });
  return creer('div.royaumes-bloc', {}, [creer('h3', { texte: texte(ZONE, 'classement.guildes.titre') }), place, liste]);
}

function ongletClassement(signal) {
  return creer('div.royaumes-onglet', {}, [blocDesRoyaumes(signal), blocDesGuildes(signal)]);
}

// ----- La fenêtre et son bouton -----

const MONTEURS = { guilde: ongletGuilde, royaumes: ongletRoyaumes, attaques: ongletAttaques, classement: ongletClassement };

function monterLesRoyaumes({ onglet } = {}, signal) {
  poserLaFeuille();
  let ouvert = ONGLETS.includes(onglet) ? onglet : ONGLETS[0];
  let fermeture = null;
  const contenu = creer('div.profil-contenu.royaumes-contenu');
  const boutons = ONGLETS.map((id) => {
    const element = creer('button.profil-onglet', { type: 'button', 'data-onglet': id, texte: texte(ZONE, `royaumes.onglet.${id}`) });
    surTap(element, () => { ouvert = id; remplir(); }, signal);
    return element;
  });
  function remplir() {
    fermeture?.abort();
    fermeture = new AbortController();
    boutons.forEach((b) => b.classList.toggle('actif', b.dataset.onglet === ouvert));
    contenu.dataset.onglet = ouvert;
    contenu.replaceChildren(MONTEURS[ouvert](fermeture.signal));
  }
  signal.addEventListener('abort', () => fermeture?.abort());
  remplir();
  return creer('section.profil.royaumes', {}, [creer('h2', { texte: texte(ZONE, 'royaumes.titre') }), creer('div.profil-onglets', { role: 'tablist' }, boutons), contenu]);
}

export function ouvrirLesRoyaumes(onglet = 'guilde') {
  return ouvrirPanneau(PANNEAU_DES_ROYAUMES, { onglet });
}

// Le bouton de la barre : caché tant qu'il n'y a ni compte ni serveur qui connaît les guildes et les attaques ; une
// pastille quand quelque chose attend (une invitation, une demande d'entrée, une demande d'aide).
export function poserLeBoutonDesRoyaumes() {
  const pastille = creer('span.chantiers-compte', { hidden: true });
  const element = creer('button.bouton.secondaire.royaumes-bouton', { type: 'button', hidden: true, 'aria-label': texte(ZONE, 'royaumes.titre') }, [imageDe('icone-royaumes') ? creer('img', { src: adresse(imageDe('icone-royaumes')), alt: '' }) : creer('span', { texte: texte(ZONE, 'royaumes.bouton') }), pastille]);
  surTap(element, () => ouvrirLesRoyaumes(maGuilde() || invitationsDeGuilde() ? 'guilde' : 'royaumes'));
  placeDansLaBarre('royaumes', element);
  const relire = async () => {
    const connu = Boolean(pseudoConnecte()) && ((await guildesEnLigne()) || (await attaquesEnLigne()));
    element.hidden = !connu;
    const attend = (maGuilde()?.demandes ?? 0) + (maGuilde()?.entraides ?? 0) + invitationsDeGuilde();
    pastille.hidden = !attend;
    pastille.textContent = attend ? String(attend) : '';
  };
  for (const nom of ['partie_chargee', 'compte_change', 'guilde_changee', 'nouvelles_du_serveur']) ecouter(nom, relire);
  relire();
  brancherCeQueLaGuildeChange();
}

// Ce que la guilde change dans la partie : le petit bonus de production du trésor (tant qu'on est membre), et ce qui
// arrive par le grand livre : l'aide d'un membre retire ses secondes au chantier, la récompense de fin de saison est dite.
function brancherCeQueLaGuildeChange() {
  declarerFacteurDeProduction(() => 1 + (maGuilde()?.bonus?.production ?? 0));
  ecouter('livre_applique', ({ sorte, lot, de, detail }) => {
    if (sorte === 'entraide' && detail?.batiment) {
      const [zone, id] = detail.batiment.split('.');
      offresEnGemmes().find((offre) => offre.groupe === 'chantiers' && offre.id === id && offre.accelerer)?.accelerer(detail.secondes);
      afficherMessage(ZONE, 'guilde.entraide.recue', { nom: de ?? '', s: detail.secondes, batiment: texte(zone, `batiment.${id}.nom`) });
    }
    if (sorte === 'recompense_de_guilde') afficherMessage(ZONE, 'guilde.recompense', { place: detail?.place ?? '?', lot: texteDuLot(lot) });
  });
}

declarerPanneau(PANNEAU_DES_ROYAUMES, monterLesRoyaumes);
declarerPanneau(PANNEAU_DU_JOUEUR, monterLaFiche);
