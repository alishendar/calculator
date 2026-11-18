
const canonical=text=>String(text??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
 .replace(/[^a-z0-9]+/g,' ').trim();
const roads=text=>[...String(text??'').matchAll(/\b[AN]\s*(\d+)([a-z]*)\b/gi)].map(([,number,suffix])=>'N'+Number(number)+suffix.toUpperCase());
const endpoint=text=>canonical(text).replace(/^\d+[a-z]?\s+/,'').replace(/^(echangeur|jonction|verzweigung|anschluss)\s+/,'');
const phrase=(line,name)=>name.length>=4&&(' '+line+' ').includes(' '+name+' ');

export function catalogueMatches(catalogues,route){
 const steps=(route.legs??[]).flatMap(leg=>leg.steps??[]);
 const named=steps.map(step=>({
  roads:[...roads(step.ref),...roads(step.name)],
  text:canonical([step.name,step.destinations,step.rotary_name,step.junction_name].filter(Boolean).join(' | '))
 }));
 const matches=new Map();
 for(const {region,rows} of catalogues)for(const [code,label,kind,page,weight,height,width,length] of rows){
  const road=code.split('_')[0].toUpperCase();
  const segments=named.filter((step,index)=>step.roads.includes(road)||named[index-1]?.roads.includes(road)||named[index+1]?.roads.includes(road));
  if(!segments.length)continue;
  const names=label.split(/\s+[-–]\s+/).map(endpoint);
  if(names.length!==2||names.some(name=>!segments.some(step=>phrase(step.text,name))))continue;
  const id=JSON.stringify([code,label,kind,weight,height,width,length]);
  const existing=matches.get(id);
  if(existing)existing.sources.push({region,page});
  else matches.set(id,{code,label,kind,weight,height,width,length,sources:[{region,page}]});
 }
 return [...matches.values()];
}

export function compareLimits(segment,vehicle,{heightMargin,widthMargin}){
 if(!vehicle)return {state:'pending',excess:[]};
 const tests=[
  ['Poids total',vehicle.Pt,segment.weight,'t'],
  ['Hauteur avec marge',Number.isFinite(vehicle.Ht)?vehicle.Ht+heightMargin:NaN,segment.height,'m'],
  ['Largeur avec marge',Number.isFinite(vehicle.Wt)?vehicle.Wt+widthMargin:NaN,segment.width,'m'],
  ['Longueur',vehicle.Lt,segment.length,'m']
 ];
 const excess=tests.filter(([,actual,max])=>Number.isFinite(actual)&&Number.isFinite(max)&&actual>max+1e-9);
 const complete=tests.every(([,actual,max])=>Number.isFinite(actual)&&Number.isFinite(max));
 return {state:excess.length?'excess':complete?'within':'pending',excess};
}

