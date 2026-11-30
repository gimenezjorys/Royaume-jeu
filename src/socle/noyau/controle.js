// Somme de contrôle d'un texte (CRC32, 8 caractères hexadécimaux). Repris de Fort Boutique.
// Elle change dès qu'un seul caractère change : on détecte ainsi une sauvegarde coupée ou modifiée à la main.

const POLYNOME = 0xedb88320;
const TOUS_LES_BITS = 0xffffffff;
const TABLE = fabriquerTable();

function fabriquerTable() {
  const table = new Uint32Array(256);
  for (let octet = 0; octet < 256; octet++) {
    let valeur = octet;
    for (let bit = 0; bit < 8; bit++) valeur = valeur & 1 ? POLYNOME ^ (valeur >>> 1) : valeur >>> 1;
    table[octet] = valeur >>> 0;
  }
  return table;
}

export function sommeDeControle(texte) {
  let somme = TOUS_LES_BITS;
  for (const octet of new TextEncoder().encode(texte)) somme = TABLE[(somme ^ octet) & 0xff] ^ (somme >>> 8);
  return ((somme ^ TOUS_LES_BITS) >>> 0).toString(16).padStart(8, '0');
}
