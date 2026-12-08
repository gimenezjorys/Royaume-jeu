// L'interface vue par les autres zones : les noms de docs/contrats.md, section socle/interface.
// On importe toujours depuis ce fichier :
//   import { afficherMessage, creer, surTap } from '../socle/interface/interface.js';

export { creer, retirerApresLeDoigt } from './elements.js';
export { surTap } from './tap.js';
export { declarerPanneau, ouvrirPanneau, fermerPanneau, panneauOuvert } from './panneaux.js';
export { afficherMessage } from './messages.js';
export { afficherDialogue, changerLeTexteDuDialogue, dialogueOuvert, fermerDialogue } from './dialogue.js';
export { jouerLArrivee } from './arrivee.js';
export { declarerAccueilDAbsence, declarerSectionDAbsence, resumeDeLAbsence } from './absence.js';
export { declarerTriche } from './triches.js';
export { masquerLesBarres, montrerLesBarres, barresMasquees, placeDansLaBarre } from './places.js';
export { declarerBatimentsDe } from './domaines.js';
export { ouvrirLesActions, fermerLesActions, actionsOuvertes } from './actions.js';
export { ouvrirLAmelioration } from './amelioration.js';
export { ouvrirLesInfos } from './infos.js';
export {
  PANNEAU_DU_MANOIR, PANNEAU_DES_GERANTS, PANNEAU_DES_HEROS, PANNEAU_DE_L_EQUIPE, PANNEAU_DU_MEMBRE, PANNEAU_DU_VILLAGE, PANNEAU_DES_MESSAGES,
  PANNEAU_DU_CLASSEMENT, PANNEAU_D_AMELIORATION, PANNEAU_DES_INFOS, PANNEAU_DES_HABITANTS,
  PANNEAU_DU_LIEU,
} from './noms.js';
export { declarerBlocDeLieu } from './lieu.js';
export { equipeChoisie } from './equipe.js';
export { listeDeRessources, nombre, nombreCourt, texteDeDuree, texteDeRessources } from './nombres.js';
import './manoir.js';
import './gerants.js';
import './herosTaverne.js';
import './village.js';
import './discussion.js';
import './voisins.js';
import './devoilement.js';
