const u={butin:[],experience:[]};export function declarerFacteurDeGuerre(e,r){u[e].push(r)}export function facteurDeGuerre(e){return u[e].reduce((r,t)=>r*t(),1)}
