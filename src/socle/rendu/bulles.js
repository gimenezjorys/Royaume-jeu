// Ce que les domaines posent sur la carte : les bulles « prêt » au-dessus d'un emplacement, et ce qui se passe
// quand on touche un objet de la carte. Le registre vit ici, hors de la scène : il survit quand on entre dans un bâtiment.

const bulles = new Map(); // idEmplacement → { idRessource, auTap, nombre }
const objets = new Map(); // idEmplacement → auTap
const abonnes = new Set();

function prevenir(idEmplacement) {
  for (const fonction of [...abonnes]) fonction(idEmplacement);
}

// Pose une bulle avec l'icône d'une ressource au-dessus d'un emplacement ; un tap dessus appelle auTap. nombre (phase 8,
// mission Romain 5) : combien attend, écrit sur la bulle (facultatif).
export function poserBulle(idEmplacement, idRessource, auTap, nombre = null) {
  const actuelle = bulles.get(idEmplacement);
  bulles.set(idEmplacement, { idRessource, auTap, nombre });
  if (!actuelle || actuelle.idRessource !== idRessource || actuelle.nombre !== nombre) prevenir(idEmplacement);
}

export function retirerBulle(idEmplacement) {
  if (bulles.delete(idEmplacement)) prevenir(idEmplacement);
}

// Dit quoi faire quand on touche un objet de la carte (emplacement marqué « objet » dans les données).
export function declarerObjetDeCarte(idEmplacement, auTap) {
  objets.set(idEmplacement, auTap);
}

export function bulleDe(idEmplacement) {
  return bulles.get(idEmplacement) || null;
}

export function tapDeLObjet(idEmplacement) {
  return objets.get(idEmplacement) || null;
}

// La vue ville suit les changements de bulles. Renvoie une fonction qui arrête le suivi.
export function suivreLesBulles(fonction) {
  abonnes.add(fonction);
  return () => abonnes.delete(fonction);
}

// ----- Les bulles de la carte du monde (V1, mission Romain 6) : sur un lieu (sorte, id) qui a quelque chose à prendre -----

const bullesDuMonde = new Map(); // `${sorte}:${id}` → { idRessource, nombre, auTap }

export function poserBulleDuMonde(sorte, id, bulle) {
  bullesDuMonde.set(`${sorte}:${id}`, bulle);
}

export function retirerBulleDuMonde(sorte, id) {
  bullesDuMonde.delete(`${sorte}:${id}`);
}

export function bullesDuMondeActuelles() {
  return bullesDuMonde;
}
