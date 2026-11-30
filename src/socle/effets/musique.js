// Musique synthétisée par motifs de notes en texte (« C5:0.5 F5:0.5 -:1 »), reprise de l'idée de Fort Boutique.
// Un thème a plusieurs voix qui jouent en boucle ; on passe d'un thème à l'autre par un fondu.
// Thèmes et réglages : data/socle/effets/equilibrage.json, clé musique. Aucun fichier audio.

import { lireDonnees } from '../noyau/noyau.js';
import { audio } from './sons.js';

const ZONE = 'socle/effets';
const DEMI_TONS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const LA_4 = { frequence: 440, demiTon: 9, octave: 4 };
const DEMI_TONS_PAR_OCTAVE = 12;
const SECONDES_PAR_MINUTE = 60;
const SILENCE = '-';

let theme = null; // { id, sortie, voix: [{ reglages, notes, indice, prochaine }] }
let minuterie = null;
let voulu = null;
const enregistrements = new Map(); // chemin → promesse de l'enregistrement décodé (null s'il est illisible)

function reglages() {
  return lireDonnees(ZONE).musique;
}

// « C#5 » → sa fréquence en hertz ; un silence → null.
export function frequenceDeLaNote(nom) {
  if (nom === SILENCE) return null;
  const [, lettre, diese, octave] = nom.match(/^([A-G])(#?)(\d)$/) || [];
  if (!lettre) throw new Error(`note de musique illisible : ${nom}`);
  const ecart = DEMI_TONS[lettre] + (diese ? 1 : 0) - LA_4.demiTon + (Number(octave) - LA_4.octave) * DEMI_TONS_PAR_OCTAVE;
  return LA_4.frequence * Math.pow(2, ecart / DEMI_TONS_PAR_OCTAVE);
}

// « E5:1 -:2 » → [{ frequence, temps }, …].
export function lireMotif(texte) {
  return texte.trim().split(/\s+/).map((morceau) => {
    const [nom, temps] = morceau.split(':');
    return { frequence: frequenceDeLaNote(nom), temps: Number(temps) };
  });
}

function jouerLaNote({ contexte }, sortie, voix, note, debut, duree) {
  if (note.frequence === null) return;
  const oscillateur = contexte.createOscillator();
  const enveloppe = contexte.createGain();
  oscillateur.type = voix.forme;
  oscillateur.frequency.setValueAtTime(note.frequence, debut);
  enveloppe.gain.setValueAtTime(0.0001, debut);
  enveloppe.gain.linearRampToValueAtTime(voix.gain, debut + 0.02);
  enveloppe.gain.exponentialRampToValueAtTime(0.0001, debut + duree * voix.tenue);
  oscillateur.connect(enveloppe);
  enveloppe.connect(sortie);
  oscillateur.start(debut);
  oscillateur.stop(debut + duree + 0.05);
}

// Un enregistrement (musique ou ambiance), chargé à la première demande puis gardé. Un fichier absent ou que le
// navigateur ne sait pas lire donne null : le thème garde alors ses voix synthétisées.
function enregistrement({ contexte }, chemin) {
  if (!enregistrements.has(chemin)) {
    enregistrements.set(chemin, fetch(chemin)
      .then((reponse) => (reponse.ok ? reponse.arrayBuffer() : Promise.reject(new Error(chemin))))
      .then((octets) => contexte.decodeAudioData(octets))
      .catch(() => null));
  }
  return enregistrements.get(chemin);
}

// Joue un enregistrement en boucle dans la sortie du thème. La marge retire le blanc que le format laisse aux deux bouts.
function boucler({ contexte }, leTheme, tampon, gain) {
  const marge = reglages().margeDeBoucleSecondes;
  const source = contexte.createBufferSource();
  const volume = contexte.createGain();
  source.buffer = tampon;
  source.loop = true;
  source.loopStart = marge;
  source.loopEnd = tampon.duration - marge;
  volume.gain.value = gain;
  source.connect(volume);
  volume.connect(leTheme.sortie);
  source.start(contexte.currentTime, marge);
  leTheme.sources.push(source);
}

// Lance la musique enregistrée et l'ambiance d'un thème dès qu'elles sont chargées, s'il joue encore.
// Quand la musique enregistrée part, les voix synthétisées se taisent.
function lancerLesEnregistrements(systeme, leTheme) {
  const { fichier, ambiance, gainDuFichier, gainDeLAmbiance } = reglages().themes[leTheme.id];
  const lancer = (chemin, gain, estLaMusique) => chemin && enregistrement(systeme, chemin).then((tampon) => {
    if (!tampon || theme !== leTheme) return;
    if (estLaMusique) leTheme.enregistre = true;
    boucler(systeme, leTheme, tampon, gain ?? 1);
  });
  lancer(fichier, gainDuFichier, true);
  lancer(ambiance, gainDeLAmbiance, false);
}

// Programme un peu à l'avance les notes de chaque voix : l'horloge audio est précise, pas celle de la page.
function programmer() {
  const systeme = audio();
  if (!systeme || !theme || theme.enregistre) return;
  const horizon = systeme.contexte.currentTime + reglages().anticipationSecondes;
  const secondesParTemps = SECONDES_PAR_MINUTE / reglages().themes[theme.id].tempo;
  for (const voix of theme.voix) {
    while (voix.prochaine < horizon) {
      const note = voix.notes[voix.indice];
      jouerLaNote(systeme, theme.sortie, voix.reglages, note, voix.prochaine, note.temps * secondesParTemps);
      voix.prochaine += note.temps * secondesParTemps;
      voix.indice = (voix.indice + 1) % voix.notes.length;
    }
  }
}

function eteindre({ contexte }, ancien) {
  const { fonduSecondes } = reglages();
  ancien.sortie.gain.setTargetAtTime(0.0001, contexte.currentTime, fonduSecondes / 3);
  setTimeout(() => {
    for (const source of ancien.sources) source.stop();
    ancien.sortie.disconnect();
  }, fonduSecondes * 2000);
}

function allumer(systeme, idTheme) {
  const { contexte, bus } = systeme;
  const sortie = contexte.createGain();
  sortie.gain.setValueAtTime(0.0001, contexte.currentTime);
  sortie.gain.setTargetAtTime(1, contexte.currentTime, reglages().fonduSecondes / 3);
  sortie.connect(bus.musique);
  const voix = reglages().themes[idTheme].voix.map((reglagesDeVoix) => ({
    reglages: reglagesDeVoix, notes: lireMotif(reglagesDeVoix.motif), indice: 0, prochaine: contexte.currentTime + 0.1,
  }));
  theme = { id: idTheme, sortie, voix, sources: [], enregistre: false };
  lancerLesEnregistrements(systeme, theme);
}

// Tant que l'audio n'est pas débloqué, on attend ; ensuite on tient le thème voulu et on programme ses notes.
function battre() {
  const systeme = audio();
  if (!systeme) return;
  if (voulu !== (theme?.id ?? null)) {
    if (theme) eteindre(systeme, theme);
    theme = null;
    if (voulu) allumer(systeme, voulu);
  }
  programmer();
}

// Demande un thème (« jour », « nuit ») ; null arrête la musique. Le changement se fait en fondu.
export function jouerTheme(idTheme) {
  if (idTheme && !reglages().themes[idTheme]) throw new Error(`thème de musique inconnu : ${idTheme}`);
  voulu = idTheme;
  if (!minuterie) minuterie = setInterval(battre, reglages().intervalleMs);
}

export function themeEnCours() {
  return theme?.id ?? null;
}
