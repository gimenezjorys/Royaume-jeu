// Une capacité par faction ennemie (V3, mission JA3 ; audit E9, P16). Pur : aucun import, ni page, ni état du jeu ;
// sans hasard, pour que le serveur rejoue le même combat. Portée par les ennemis de rang effet.rangMin et plus :
// - releve (revenants) : un revenant tombé se relève une fois, avec part de sa vie ;
// - sape (rouages) : un rouage qui frappe casse la protection de l'équipe (rempart, rugissement…), puis attend recharge s ;
// - renfort (nuées) : une grande des nuées relève en frappant un tombé plus petit de sa bande, toutes les recharge s ;
// - solidite (monstres) : un monstre ne sent rien de ses coups premiers coups reçus ;
// - vol (pillards) : un pillard qui frappe vole part de la jauge d'ultime de sa cible, puis attend recharge s.
// simulation.js n'en a que les points d'appel (avantLeCoup, apresLeCoup). Quand une capacité joue :
// signaler('capacite_ennemie', { cle, faction, capacite }).
// Données : data/guerre/equilibrage.json, clé factions (champs capacite et effet), clé ennemis (faction, rang).

// Le pouvoir d'une unité ennemie (gardé sur elle : { faction, capacite, ...effet, pret, reste, fait }), ou null.
function pouvoirDe(g, unite) {
  if (unite.cote !== 'ennemi') return null;
  if (unite.pouvoir !== undefined) return unite.pouvoir;
  const fiche = g.ennemis?.[unite.id];
  const faction = fiche ? g.factions?.[fiche.faction] : null;
  const effet = faction?.effet;
  unite.pouvoir = effet && fiche.rang >= (effet.rangMin ?? 1)
    ? { faction: fiche.faction, capacite: faction.capacite, ...effet, pret: 0, reste: effet.coups ?? 0, fait: false }
    : null;
  return unite.pouvoir;
}

// Les capacités des ennemis du combat c. signaler : celui de la simulation.
export function creerLesCapacitesEnnemies(g, c, signaler = () => {}) {
  function jouer(unite, pouvoir) {
    signaler('capacite_ennemie', { cle: unite.cle, faction: pouvoir.faction, capacite: pouvoir.capacite });
  }

  function protectionActive() {
    return Boolean(c.protection && c.protection.jusqua > c.temps);
  }

  // Avant que source frappe cible : rend le facteur des dégâts (0 : le coup ne porte pas).
  function avantLeCoup(source, cible) {
    const attaquant = pouvoirDe(g, source);
    if (attaquant?.capacite === 'sape' && cible.cote === 'equipe' && protectionActive() && c.temps >= attaquant.pret) {
      c.protection = null;
      attaquant.pret = c.temps + attaquant.recharge;
      jouer(source, attaquant);
    }
    const defenseur = pouvoirDe(g, cible);
    if (defenseur?.capacite === 'solidite' && defenseur.reste > 0) {
      defenseur.reste -= 1;
      jouer(cible, defenseur);
      return 0;
    }
    return 1;
  }

  // Le premier tombé plus petit de la bande (même faction, rang plus bas), dans l'ordre du combat.
  function tombeDeLaBande(source) {
    const rang = g.ennemis[source.id].rang;
    return c.ennemis.find((u) => u !== source && u.vie <= 0 && g.ennemis[u.id]?.faction === source.pouvoir.faction && g.ennemis[u.id].rang < rang) || null;
  }

  // Après que source a frappé cible (cible.vie est à jour).
  function apresLeCoup(source, cible) {
    const defenseur = pouvoirDe(g, cible);
    if (defenseur?.capacite === 'releve' && cible.vie <= 0 && !defenseur.fait) {
      defenseur.fait = true;
      cible.vie = Math.max(1, Math.round(cible.vieMax * defenseur.part));
      jouer(cible, defenseur);
    }
    const attaquant = pouvoirDe(g, source);
    if (!attaquant || source.vie <= 0 || c.temps < attaquant.pret) return;
    if (attaquant.capacite === 'vol' && cible.cote === 'equipe' && cible.ultime && cible.jauge > 0) {
      cible.jauge = Math.max(0, cible.jauge - g.combat.ultime.jauge * attaquant.part);
      attaquant.pret = c.temps + attaquant.recharge;
      jouer(source, attaquant);
    }
    const tombe = attaquant.capacite === 'renfort' ? tombeDeLaBande(source) : null;
    if (tombe) {
      tombe.vie = Math.max(1, Math.round(tombe.vieMax * attaquant.part));
      attaquant.pret = c.temps + attaquant.recharge;
      jouer(source, attaquant);
    }
  }

  return { avantLeCoup, apresLeCoup };
}
