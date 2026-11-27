export const GRAVITY=9.80665;
export function claddingSupport(model,pose,count){
 const issues=[],outer=model?.r?.hasF2;
 const rail=outer?'F2':'F1',axis=outer?model?.v.o2:model?.v.o1;
 const positions=outer?model?.r?.f2pos:model?.r?.f1pos;
 const gaps=(positions||[]).slice(1).map((x,i)=>x-positions[i]);
 const span=gaps.reduce((max,x)=>Math.max(max,x),0);
 if(!model?.r || !['H','V'].includes(axis)||!span)issues.push('Renseigne la géométrie des filières pour déterminer les appuis du revêtement.');
 else if(!['H','V'].includes(pose))issues.push('Choisis le sens de pose des nervures de la tôle.');
 else if(axis===pose)issues.push('Les nervures sont parallèles à la filière extérieure '+rail+'. Le tableau exige des appuis perpendiculaires aux nervures.');
 else if(gaps.length<count)issues.push('La filière extérieure fournit moins de travées que la configuration choisie.');
 else if(count>1 && gaps.some(x=>Math.abs(x-span)>1e-6))issues.push('Les entraxes réels sont inégaux. La fiche à travées égales ne couvre pas toute cette zone.');
 return {rail,axis,span,gaps,issues};
}
export function productFor(data,state){return state.mode==='bank'?data.products.find(p=>p.id===state.productId):null;}
export function massFor(data,state){const p=productFor(data,state);return p?p.mass:state.mode==='custom'&&String(state.customMass).trim()!==''&&Number.isFinite(+state.customMass)&&+state.customMass>=0?+state.customMass:null;}
export function checkCladding(data,state,pressure,support,{direction='pressure',seismic=false}={}){
 const product=productFor(data,state),mass=massFor(data,state),span=Number(support?.span??state.span),spansCount=Number(state.spansCount),limit=Number(state.limit),issues=[...(support?.issues??[])];
 if(!(Number.isFinite(pressure)&&pressure>=0))issues.push('Charge de vent invalide.');if(!(span>0))issues.push('Saisir une portée positive.');if(![1,2,3].includes(spansCount)||![150,300].includes(limit))issues.push('Configuration de tableau invalide.');
 let table=null,capacity=null,referenceSpan=null,narrow=false;
 if(state.resistanceMode==='manual'){
  capacity=Number(state.manualCapacity);if(!(capacity>0&&Number.isFinite(capacity)))issues.push('Saisir une charge admissible positive.');if(!state.manualReference?.trim())issues.push('Indiquer la référence de la valeur admissible.');referenceSpan=span;
 }else{
  table=data.tables.find(t=>t.id===product?.tableId&&t.spansCount===spansCount);
  if(!table)issues.push('Aucune donnée statique pour ce revêtement dans les fiches fournies.');else{
   if(span>0){
    const column=table.spans.findIndex(x=>x>=span-1e-8);
    if(column<0)issues.push('Portée supérieure à la dernière portée de la fiche.');
    else{
     referenceSpan=table.spans[column];
     capacity=table.rows.find(r=>r.limit===limit)?.values[column];
    }
   }
   if(!(Number(state.endSupport)>0)||spansCount>1&&!(Number(state.midSupport)>0))issues.push('Renseigne les largeurs d’appui disponibles.');
   else if(Number(state.endSupport)<table.endSupport||spansCount>1&&Number(state.midSupport)<table.support){narrow=true;issues.push('Largeur des appuis insuffisante pour le tableau.');}
   if(referenceSpan!==null&&!(capacity>0))issues.push('Charge admissible absente pour cette portée.');
  }
 }
 if(seismic)issues.push('Sélectionne un cas de vent pour vérifier le revêtement sur la fiche Montana.');
 if(direction==='suction'&&table&&!state.suctionReference?.trim())
  issues.push('Succion : indiquer la référence qui confirme la fiche pour le sens de charge et la pose, ou saisir une valeur admissible documentée.');
 const eta=Number.isFinite(pressure)&&pressure>=0&&capacity>0?pressure/capacity:null;
 const loadPass=issues.length||eta===null?null:eta<=1;
 if(!state.confirmed)issues.push('Confirmer le montage, la continuité et le sens de charge de la fiche.');
 const pass=state.confirmed?loadPass:null;
 const belowMinimum=table && span>0 && referenceSpan!==null && span<table.spans[0]-1e-8;
 return {product,mass,span,spansCount,limit,table,referenceSpan,capacity,demand:pressure,issues,eta,pass,loadPass,belowMinimum,narrow};
}
