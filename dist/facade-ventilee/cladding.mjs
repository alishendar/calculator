export const GRAVITY=9.80665;
export function productFor(data,state){return state.mode==='bank'?data.products.find(p=>p.id===state.productId):null;}
export function massFor(data,state){const p=productFor(data,state);return p?p.mass:state.mode==='custom'&&String(state.customMass).trim()!==''&&Number.isFinite(+state.customMass)&&+state.customMass>=0?+state.customMass:null;}
export function checkCladding(data,state,pressure){
 const product=productFor(data,state),mass=massFor(data,state),span=Number(state.span),spansCount=Number(state.spansCount),limit=Number(state.limit),issues=[];
 if(!(Number.isFinite(pressure)&&pressure>=0))issues.push('Charge de vent invalide.');if(!(span>0))issues.push('Saisir une portée positive.');if(![1,2,3].includes(spansCount)||![150,300].includes(limit))issues.push('Configuration de tableau invalide.');
 let table=null,capacity=null,referenceSpan=null;
 if(state.resistanceMode==='manual'){
  capacity=Number(state.manualCapacity);if(!(capacity>0&&Number.isFinite(capacity)))issues.push('Saisir une charge admissible positive.');if(!state.manualReference?.trim())issues.push('Indiquer la référence de la valeur admissible.');referenceSpan=span;
 }else{
  table=data.tables.find(t=>t.id===product?.tableId&&t.spansCount===spansCount);
  if(!table)issues.push('Aucune donnée statique pour ce revêtement dans les fiches fournies.');else{
   if(span<table.spans[0]-1e-8||span>table.spans.at(-1)+1e-8)issues.push('Portée hors du domaine de la fiche.');else{const i=table.spans.findIndex(x=>x>=span-1e-8);referenceSpan=table.spans[i];capacity=table.rows.find(r=>r.limit===limit)?.values[i];}
   if(!(Number(state.endSupport)>=table.endSupport)||spansCount>1&&!(Number(state.midSupport)>=table.support))issues.push('Largeur des appuis insuffisante pour le tableau.');
  }
 }
 if(!state.confirmed)issues.push('Confirmer le montage, la continuité et le sens de charge de la fiche.');
 return {product,mass,span,spansCount,limit,table,referenceSpan,capacity,demand:pressure,issues,eta:!issues.length&&capacity>0?pressure/capacity:null,pass:!issues.length&&capacity>0?pressure<=capacity:null};
}
