// Le grand livre et les gemmes, côté jeu (V2, mission M ; serveur/cloudflare/livre.js ; docs/conception/13-multijoueur.md).
// Avec un compte et un serveur qui sait faire (GET /sante : livre, gemmes), là où la partie avance (solo ou meneur) :
// - le grand livre : chaque ligne du serveur (butin d'une attaque, perte, récompense de guilde, don) est jouée une seule
//   fois (etat.socle.noyau.livre.dernier : l'id de la dernière ligne jouée), puis dite au serveur ;
// - les gemmes : le serveur tient le solde. Le stock du jeu en est le reflet : solde du serveur, plus les gains pas encore
//   déclarés, moins les dépenses pas encore validées. Chaque dépense part aussitôt (ou attend en file hors ligne) ; une
//   dépense refusée devient une dette, remboursée par les prochains gains, et le joueur est prévenu (depense_refusee).
// Sans compte, hors ligne ou dans le fichier unique : rien ne part, la partie garde ses gemmes comme avant.
// État : etat.socle.noyau.livre = { dernier, ouvert, gagne, vu, depenses: [{ id, cout, motif }], dette }.
// Événements émis : livre_applique, depense_refusee, solde_des_gemmes, nouvelles_du_serveur.

import { lireDonnees } from './donnees.js';
import { migrerLeLivre } from './livreNeuf.js';
import { ecouter, emettre } from './diffusion.js';
import { partieDe } from './etat.js';
import { maintenant } from './calendrier.js';
import { noter } from './journal.js';
import { jeMene, partieCommune } from './meneur.js';
import { emplacementEnCours } from './emplacements.js';
import { appelerLeServeur, pseudoConnecte, serveurConnu } from './serveur.js';

const ZONE = 'socle/noyau';
const GEMME = 'gemme';
let capacites = null; // la promesse de GET /sante, demandée une fois (null : à redemander)
let enReflet = false; // vrai pendant que ce module ajuste lui-même le stock de gemmes
let synchro = null; // la synchronisation en cours
let encore = false; // une autre est demandée pendant celle-ci
let compteur = 0;

function livre() {
  const partie = partieDe(ZONE);
  if (!partie.livre) migrerLeLivre(partie);
  return partie.livre;
}

// Ce que le serveur sait faire (GET /sante), ou {} s'il ne répond pas. Demandé une fois par page.
export async function capacitesDuServeur() {
  if (!serveurConnu()) return {};
  if (!capacites) capacites = appelerLeServeur('/sante', { methode: 'GET', delaiMs: lireDonnees(ZONE).nuage.delaiMs }).then((r) => (r.ok ? r : null));
  const reponse = await capacites;
  if (reponse === null) capacites = null;
  return reponse ?? {};
}

// Vrai si ce téléphone parle au serveur pour cette partie : un compte, et la partie avance ici.
function enLigne() {
  return Boolean(pseudoConnecte()) && jeMene();
}

// ?emplacement=n, ou ?commune=CODE dans une partie commune.
export function cheminDeLaPartie(chemin) {
  const commune = partieCommune();
  return `${chemin}?${commune ? `commune=${encodeURIComponent(commune.code)}` : `emplacement=${emplacementEnCours()}`}`;
}

async function economie() {
  return import('../economie/economie.js');
}

// ----- Les gemmes : le reflet du solde du serveur -----

function enAttente() {
  const l = livre();
  return (l.gagne - l.vu) - l.depenses.reduce((total, d) => total + d.cout, 0);
}

// Met le stock de gemmes à cette valeur sans que ce soit compté comme un gain ou une dépense.
async function poserLesGemmes(voulu) {
  const { ajouter, quantite, retirer } = await economie();
  const ecart = Math.max(0, Math.floor(voulu)) - Math.floor(quantite(GEMME));
  enReflet = true;
  try {
    if (ecart > 0) ajouter(GEMME, ecart);
    if (ecart < 0) retirer(GEMME, -ecart);
  } finally {
    enReflet = false;
  }
}

// Une gemme gagnée en jeu : elle rembourse d'abord la dette, le reste s'ajoute au cumul à déclarer.
async function noterUnGain(nombre) {
  const l = livre();
  const rembourse = Math.min(l.dette, nombre);
  if (rembourse > 0) {
    l.dette -= rembourse;
    const { quantite } = await economie();
    await poserLesGemmes(quantite(GEMME) - rembourse);
  }
  l.gagne += nombre - rembourse;
}

function noterUneDepense(cout) {
  compteur += 1;
  livre().depenses.push({ id: `${maintenant().toString(36)}-${compteur}-${Math.floor(Math.random() * 1e6).toString(36)}`, cout, motif: '' });
  synchroniserLesGemmes();
}

function surRessourceChangee({ id, variation }) {
  if (id !== GEMME || enReflet || !livre().ouvert || !jeMene()) return;
  if (variation > 0) noterUnGain(Math.floor(variation));
  if (variation < 0) noterUneDepense(Math.floor(-variation));
}

// Le motif de la dernière dépense (gemmes_depensees suit le retrait du stock).
function surGemmesDepensees({ groupe, id, nombre }) {
  const derniere = livre().depenses.at(-1);
  if (derniere && !derniere.motif && derniere.cout === nombre) derniere.motif = `${groupe}:${id}`.slice(0, 60);
}

// forcer : demander le solde même sans rien à déclarer (au chargement, au retour, après une ligne du livre qui porte
// des gemmes). Sinon, sans gain ni dépense en attente, rien ne part : chaque demande compte dans l'offre gratuite.
async function synchroniserUneFois(forcer) {
  if (!enLigne() || !(await capacitesDuServeur()).gemmes) return false;
  const l = livre();
  if (!forcer && l.ouvert && l.gagne === l.vu && !l.depenses.length) return true;
  const { quantite } = await economie();
  const envoyees = l.depenses.slice(0, lireDonnees(ZONE).livre.depensesParEnvoi).map((d) => ({ ...d }));
  const gagne = l.gagne;
  const reponse = await appelerLeServeur(cheminDeLaPartie('/gemmes/synchro'), { avecJeton: true, corps: { gemmes: Math.floor(quantite(GEMME)), age: Math.max(0, maintenant() - (partieDe(ZONE).creeLe ?? maintenant())), gagne, depenses: envoyees } });
  if (!reponse.ok) return false;
  const apres = livre();
  // À l'ouverture, le serveur repart de zéro : le cumul d'avant ne compte pas.
  if (reponse.ouvert) Object.assign(apres, { ouvert: true, gagne: apres.gagne - gagne, vu: 0 });
  else apres.vu = Math.max(apres.vu, gagne);
  const ids = new Set(envoyees.map((d) => d.id));
  apres.depenses = apres.depenses.filter((d) => !ids.has(d.id));
  for (const refusee of envoyees.filter((d) => reponse.refusees?.includes(d.id))) {
    apres.dette += refusee.cout;
    emettre('depense_refusee', { cout: refusee.cout, motif: refusee.motif, dette: apres.dette });
  }
  await poserLesGemmes(reponse.solde + enAttente());
  emettre('solde_des_gemmes', { solde: reponse.solde });
  return true;
}

// Déclare les gains, fait valider la file des dépenses et remet le stock au solde du serveur. Une seule à la fois ;
// une demande pendant une synchronisation en lance une autre juste après. Rend vrai si le serveur a répondu.
export function synchroniserLesGemmes({ forcer = true } = {}) {
  if (synchro) {
    encore = true;
    return synchro;
  }
  synchro = synchroniserUneFois(forcer).catch((erreur) => { noter('gemmes non synchronisées', erreur); return false; }).finally(() => {
    synchro = null;
    if (encore) { encore = false; synchroniserLesGemmes(); }
  });
  return synchro;
}

// Les dépenses qui attendent la validation du serveur, et la dette à rembourser.
export function gemmesEnAttente() {
  const l = livre();
  return { depenses: l.depenses.length, dette: l.dette, ouvert: l.ouvert };
}

// ----- Le grand livre -----

// Joue un lot du serveur : ce qui est positif entre au stock (dans la limite de la place), ce qui est négatif en sort
// (au plus ce qu'on a). Les gemmes ne passent pas par ici : elles sont déjà dans le solde. Renvoie ce qui a bougé.
async function jouerLeLot(lot) {
  const { ajouter, quantite, retirer } = await economie();
  const bouge = {};
  for (const [id, nombre] of Object.entries(lot ?? {})) {
    if (id === GEMME) continue;
    if (nombre > 0) bouge[id] = ajouter(id, nombre);
    else if (nombre < 0) {
      const pris = Math.min(Math.floor(quantite(id)), -nombre);
      if (pris > 0 && retirer(id, pris)) bouge[id] = -pris;
    }
  }
  return bouge;
}

// Lit les lignes du grand livre et joue celles qui ne l'ont pas été. Rend le nombre de lignes jouées.
export async function lireLeGrandLivre() {
  if (!enLigne() || !(await capacitesDuServeur()).livre) return 0;
  const reponse = await appelerLeServeur(cheminDeLaPartie('/livre'), { methode: 'GET', avecJeton: true });
  if (!reponse.ok || !Array.isArray(reponse.lignes)) return 0;
  // Ce qui change sans mouvement de valeur voyage avec le grand livre (une seule demande) : alliances, nouvelles de guilde.
  emettre('nouvelles_du_serveur', { alliances: reponse.alliances ?? null, guilde: reponse.guilde ?? null });
  if (!reponse.lignes.length) return 0;
  let jouees = 0;
  for (const ligne of reponse.lignes) {
    if (ligne.id <= livre().dernier) continue;
    const bouge = await jouerLeLot(ligne.lot);
    livre().dernier = ligne.id;
    jouees += 1;
    emettre('livre_applique', { id: ligne.id, sorte: ligne.sorte, lot: ligne.lot, bouge, de: ligne.de, detail: ligne.detail, moment: ligne.moment });
  }
  await appelerLeServeur(cheminDeLaPartie('/livre/applique'), { avecJeton: true, corps: { jusqua: Math.max(...reponse.lignes.map((l) => l.id)) } });
  if (reponse.lignes.some((l) => l.lot?.[GEMME])) synchroniserLesGemmes();
  return jouees;
}

// Tout d'un coup : le grand livre, puis les gemmes.
export async function synchroniserAvecLeServeur({ forcer = true } = {}) {
  try {
    await lireLeGrandLivre();
    await synchroniserLesGemmes({ forcer });
  } catch (erreur) {
    noter('grand livre non lu', erreur);
  }
}

export function brancherLeLivre() {
  ecouter('ressource_changee', surRessourceChangee);
  ecouter('gemmes_depensees', surGemmesDepensees);
  ecouter('partie_chargee', () => synchroniserAvecLeServeur());
  ecouter('joueur_revenu', () => synchroniserAvecLeServeur());
  ecouter('compte_change', () => synchroniserAvecLeServeur());
  window.addEventListener('online', () => synchroniserAvecLeServeur());
  setInterval(() => synchroniserAvecLeServeur({ forcer: false }), lireDonnees(ZONE).livre.periodeSecondes * 1000);
}
