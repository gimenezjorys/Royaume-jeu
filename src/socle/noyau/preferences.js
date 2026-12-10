export const CLE_DES_PREFERENCES="jeu-du-royaume.preferences";export function preference(r,e=null){try{return JSON.parse(window.localStorage.getItem(CLE_DES_PREFERENCES)??"{}")[r]??e}catch{return e}}
