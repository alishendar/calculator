import {manualSectionProperties} from './engineering-model.js';
import {profileStatics} from './statics.js';
import {materialGrade,MATERIAL_GRADES} from './material-grades.js';
export function mbuConnection(Il,Ir,d,{c20,E,L}){
 if(![Il,Ir,E,L].every(v=>Number.isFinite(v)&&v>0)||Ir<Il-1e-7||!Number.isFinite(c20)||c20<0)throw Error('Paramètres MBU invalides.');
 const nu=Math.max(0,1-Il/Ir);if(nu<1e-12||Math.abs(d)<1e-9)return {Il,Ir,nu,lambda:0,C:0,I:Il};
 const lambda2=c20*d*d*L*L/(E*Ir*nu*(1-nu)),C=lambda2/(Math.PI**2+lambda2);return {Il,Ir,nu,lambda:Math.sqrt(lambda2),C,I:Il/(1-nu*C)};
}
// Scalar worksheet supplied by the user. Distances follow the upper/lower-shell sketch.
export function mbuWorksheet({I1,I2,A1,A2,zoo,zou,zuo,zuu,hIsol,c20,E,L,fy=null,gammaM=1.1}){
 if(![I1,I2,A1,A2,E,L,gammaM].every(v=>Number.isFinite(v)&&v>0)||![zoo,zou,zuo,zuu,hIsol,c20].every(v=>Number.isFinite(v)&&v>=0))throw Error('Données MBU de la feuille incomplètes ou invalides.');
 const d=zou+hIsol+zuo,ao=A2*d/(A1+A2),au=A1*d/(A1+A2),Il=I1+I2,Ir=Il+A1*ao**2+A2*au**2,p=mbuConnection(Il,Ir,d,{c20,E,L}),denO=p.C*((ao+zoo)/Ir-zoo/Il),denU=p.C*((au+zuu)/Ir-zuu/Il),Wo=denO!==0?-1/denO:null,Wu=denU!==0?-1/denU:null;
 return {...p,I1,I2,A1,A2,zoo,zou,zuo,zuu,hIsol,c20,E,L,fy,gammaM,d,ao,au,hTotal:zoo+zou+hIsol+zuo+zuu,Wo,Wu,Wy:Wo!==null&&Wu!==null?Math.min(Math.abs(Wo),Math.abs(Wu)):null,Mo:fy>0&&Wo!==null?Wo*fy/gammaM/1e6:null,Mu:fy>0&&Wu!==null?Wu*fy/gammaM/1e6:null};
}
export function connectedSection(section,L=section.mechanics?.L){if(!section.zones.length&&section.manual){const r=manualSectionProperties(section);return {...r,issues:r.errors,mode:'provided',fibresKnown:false};}
 const grades=section.zones.filter(z=>!z.hole&&z.materialSpec).map(z=>MATERIAL_GRADES[z.materialSpec.grade]);if(grades.some(g=>!g))return {issues:['Alliage de coque inconnu.']};if(grades.some(g=>g.E!==grades[0].E))return {issues:['Les coques de modules E différents nécessitent une section homogénéisée ; ce modèle exige le même E.']};
 const model=section.connectionModel||{mode:'rigid',eta:1},s={...section,mechanics:{...section.mechanics,L}},r=profileStatics(s);if(r.errors.length)return {issues:r.errors};const t=r.total;
 if(model.mode==='rigid')return {issues:[],mode:'rigid',...t,fibresKnown:true};
 const a=r.groups.inner,b=r.groups.outer;if(a.errors.length||b.errors.length||section.zones.some(z=>!z.hole&&!['inner','outer'].includes(z.shell)))return {issues:['Affectez les deux coques avant de calculer leur liaison.']};
 const free={Iy:a.Iy+b.Iy,Iz:a.Iz+b.Iz,Iyz:a.Iyz+b.Iyz};
 if(model.mode==='rate'){const eta=model.eta;if(!Number.isFinite(eta)||eta<0||eta>1)return {issues:['Le taux de rigidité doit être compris entre 0 et 1.']};return {issues:[],...t,...Object.fromEntries(['Iy','Iz','Iyz'].map(k=>[k,free[k]+eta*(t[k]-free[k])])),mode:'rate',fibresKnown:eta===1,free,eta};}
 if(model.mode==='en'){if(!r.effective)return {issues:r.missing};return {issues:[],...t,Iy:r.effective.y.Iuniform,Iz:r.effective.z.Iuniform,Iyz:0,geometricIyz:t.Iyz,couplingIgnored:!!r.effective.axiswiseOnly,Wy:r.effective.y.Wuniform,Wz:r.effective.z.Wuniform,warnings:r.warnings,mode:'en',fibresKnown:false,referenceOnly:true,effective:r.effective};}
 if(model.mode==='mbu'){
 if(!model.confirmed)return {issues:['Confirmez le domaine MBU : deux coques, même E, appuis simples et forme de charge sinusoïdale.']};
 try {const [upper,lower]=[a,b].sort((u,v)=>v.cz-u.cz),hIsol=upper.bounds.zmin-lower.bounds.zmax;if(hIsol< -1e-6)return {issues:['La feuille MBU fournie décrit deux coques séparées suivant z ; leurs enveloppes se chevauchent dans ce repère.']};const specs=s.zones.filter(z=>!z.hole).map(z=>z.materialSpec||s.materialSpec).filter(Boolean),strengths=specs.map(spec=>materialGrade(spec.grade,spec)),fy=strengths.length&&strengths.every(g=>g.valid)?Math.min(...strengths.map(g=>g.fy)):null,gammaM=strengths[0]?.gammaM||1.1,p=mbuWorksheet({I1:upper.Iy,I2:lower.Iy,A1:upper.A,A2:lower.A,zoo:upper.bounds.zmax-upper.cz,zou:upper.cz-upper.bounds.zmin,zuo:lower.bounds.zmax-lower.cz,zuu:lower.cz-lower.bounds.zmin,hIsol:Math.max(0,hIsol),c20:model.c20,E:s.mechanics.E,fy,gammaM,...model.worksheetInput,L}),Wzp=free.Iz/(t.bounds.ymax-t.cy),Wzm=free.Iz/(t.cy-t.bounds.ymin),coupled=[t,a,b].some(v=>Math.abs(v.Iyz)>1e-5*Math.sqrt(v.Iy*v.Iz));const invalidWy=!(p.Wy>0)||p.Wy>t.Wy*(1+1e-8);
 return {issues:[],...t,Iy:p.I,Iz:free.Iz,Iyz:0,Wy:invalidWy?null:p.Wy,Wyp:invalidWy?null:p.Wo,Wym:invalidWy?null:p.Wu,invalidWy,Wz:Math.min(Math.abs(Wzp),Math.abs(Wzm)),Wzp,Wzm,y:p,worksheet:p,geometricIyz:t.Iyz,warnings:[...(invalidWy?['Le Wy de la feuille MBU dépasse le Wy rigide ou est indéfini. Le contrôle de façade utilise alors le Wy de comparaison Iy/z.']:[]),...(model.worksheetInput?['Valeurs de la feuille MBU saisies : les aires, inerties et distances de cette feuille remplacent les valeurs DXF uniquement dans le calcul MBU.']:[]),...(coupled?['Calcul scalaire selon la feuille MBU fournie : Iyz géométrique non nul conservé à titre de diagnostic, sans couplage dans ces formules. Le portique équivalent reste une approximation à confirmer.']:[])],mode:'mbu',fibresKnown:false,referenceOnly:true};}catch(err){return {issues:[err.message]};}
 }
 return {issues:['Modèle de connexion inconnu.']};
}
export function sectionModulusY(section){
 const z=Math.max(section.bounds?.zmax-section.cz,section.cz-section.bounds?.zmin);
 return Number.isFinite(z)&&z>0&&Number.isFinite(section.Iy)&&section.Iy>0?section.Iy/z:null;
}

export function sottasConnectedSection(section,length){
 const result=connectedSection(section,length);
 if(result.issues.length||!result.bounds)return result;
 const geometricWy=sectionModulusY(result);
 if(result.mode!=='mbu')return {...result,Wy:geometricWy};
 return {...result,geometricWy,Wy:result.invalidWy?geometricWy:result.Wy};
}

export function profileThumbnail(section){
 if(section.steelPreview&&/^data:image\/svg\+xml;charset=utf-8,%3Csvg/i.test(section.steelPreview))return `<img class="profile-thumb" src="${section.steelPreview}" alt="Section acier C5 schématique">`;
 if(section.catalog?.thumbnail)return `<img class="profile-thumb" src="${section.catalog.thumbnail}" alt="Coupe fabricant">`;
 const zones=section.zones||[],pts=zones.flatMap(z=>z.points);if(!pts.length)return '<svg class="profile-thumb" viewBox="0 0 60 70" aria-label="Profilé sans contour"><path d="M12 12H48V58H12Z M18 18V52H42V18Z" fill="#dbe4e8" fill-rule="evenodd"/><text x="30" y="40" text-anchor="middle" fill="#526c7b">?</text></svg>';
 const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,pad=Math.max(w,h)*.06||1,path=z=>'M'+z.points.map(p=>`${p.x},${-p.y}`).join('L')+'Z';return `<svg class="profile-thumb" viewBox="${x-pad} ${-y-h-pad} ${w+2*pad} ${h+2*pad}" role="img" aria-label="Coupe du profilé">${zones.filter(z=>!z.hole).map(z=>`<path d="${[z,...zones.filter(v=>v.parent===z.id)].map(path).join(' ')}" fill="#8faab7" fill-rule="evenodd" stroke="#274958" stroke-width="${pad/6}"/>`).join('')}</svg>`;
}
