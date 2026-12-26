const sizes = {'fr-en':107.47,'en-fr':107.47,'en-es':113.11,'es-en':113.11,'en-de':106.02,'de-en':106.02,'en-it':128.57,'it-en':128.92,'fr-es':123.21,'fr-de':109.16,'es-fr':123.21,'de-fr':109.16};
export const modelCatalog = Object.fromEntries(Object.entries(sizes).map(([pair,mb])=>[pair,{id:'Xenova/opus-mt-'+pair,mb}]));
export function route(source,target) {
  if(source===target) return [];
  const direct = source+'-'+target;
  if(modelCatalog[direct]) return [direct];
  const legs=[source+'-en','en-'+target];
  if(legs.every(p=>modelCatalog[p])) return legs;
  throw new Error('Paire de langues non disponible.');
}
export function plan(source,targets) {return [...new Set(targets.flatMap(t=>route(source,t)))];}
