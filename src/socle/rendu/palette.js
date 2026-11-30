// Couleurs de la charte (assets/socle/effets/charte.md) pour ce qui est dessiné par Phaser sans image :
// la bordure des remparts, le filtre de nuit, les pièces des intérieurs, les salles du donjon, les tirs des attaques. Les couleurs ne sont pas des chiffres de jeu.

export const PALETTE = {
  encre: 0x2b1a33,
  herbe: 0x7fb069,
  terre: 0xc8a070,
  nuit: 0x1a1446,
  // Sols et murs des intérieurs
  bois: 0xb86b3c,
  mur: 0x8c4a25,
  seuil: 0xe0b64a,
  // Repères des intérieurs (phase 7) : signe « à faire », marque de la case visée, case d'attente
  or: 0xffd166,
  clair: 0xf2f6ee,
  // Couleurs des quartiers (plus dessinées au sol de la ville depuis la phase 7 ; le centre colore les salles du donjon)
  centre: 0xc9c2b8,
  economie: 0xc8a070,
  vie: 0xe0b64a,
  militaire: 0x8e867b,
  // Sols des biomes (villes gardées, et sous les villes ennemies au-delà des remparts de la ville)
  herbeFoncee: 0x5e9150,
  sable: 0xe9cf8f,
  sableFonce: 0xd4b26a,
  // Attaques de nuit sur la vue ville
  danger: 0xe63946,
  tir: 0xffd166,
  // Flammes et fumée sur les remparts (scène d'arrivée)
  flamme: 0xf2742b,
  fumee: 0x4a4550,
};
