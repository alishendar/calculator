import {selectedDesignCase} from './engineering-model.js';
// Actions in kN/m² or kN/m at definition; FE vectors in N, mm.
export function actionSettings(bank){
  bank.actions??={guards:[]};bank.actions.guards??=[];
  bank.cases??={active:'ULS',windSign:'pressure',leading:'wind',simultaneous:true,gSup:1.35,gInf:.8,favorableG:false,qLead:1.5,qAccompany:1,psiWind:.6,psiGuard:.7,psi1Wind:.5,psi1Guard:.5,psi2Wind:0,psi2Guard:.3,sls:'characteristic',confirmed:false};
  return bank.cases;
}
export function combinationFactors(bank,kind){if(bank.designCases?.length){const c=selectedDesignCase(bank,kind);const out=Object.fromEntries(['gravity','wind','guard','point','thermal','seismic','snow','live'].map(k=>[k,c.factors[k]??0]));if(Object.values(out).some(v=>!Number.isFinite(v)))throw Error('Facteurs de cas invalides.');return out;}const c=actionSettings(bank),lead=c.leading==='wind'?'wind':'guard',other=lead==='wind'?'guard':'wind';let out={gravity:1,wind:0,guard:0};
  if((lead==='wind'?c.includeWind:c.includeGuard)===false&&(other==='wind'?c.includeWind:c.includeGuard)!==false)throw Error('L’action prépondérante est exclue : choisissez l’action variable incluse comme prépondérante.');
  if(kind==='ULS'){out.gravity=c.favorableG?c.gInf:c.gSup;out[lead]=c.qLead;out[other]=c.simultaneous?c.qAccompany*(other==='wind'?c.psiWind:c.psiGuard):0;}
  else if(c.sls==='quasi'){out.wind=c.psi2Wind;out.guard=c.psi2Guard;if(!c.simultaneous)out[other]=0;}
  else {out[lead]=c.sls==='frequent'?(lead==='wind'?c.psi1Wind:c.psi1Guard):1;out[other]=c.simultaneous?(c.sls==='frequent'?(other==='wind'?c.psi2Wind:c.psi2Guard):(other==='wind'?c.psiWind:c.psiGuard)):0;}
  for(const [key,flag]of [['gravity','includeGravity'],['wind','includeWind'],['guard','includeGuard']])if(c[flag]===false)out[key]=0;
  if(Object.values(out).some(v=>!Number.isFinite(v)||v<0))throw Error('Facteurs de combinaison invalides.');return out;
}
export function selectedWindPressure(bank,rows,sign){const c=actionSettings(bank),key=sign==='suction'?'suctionKey':'pressureKey',choice=bank.windSelection||{};if(choice.source==='manual'){const p=choice[sign];return Number.isFinite(p)&&(sign==='suction'?p<=0:p>=0)?p:null;}if(choice[key]==='max'){const values=rows.filter(r=>Number.isFinite(r.p)&&(sign==='suction'?r.p<0:r.p>=0)).map(r=>r.p);return values.length?(sign==='suction'?Math.min(...values):Math.max(...values)):null;}const r=rows.find(r=>windRowKey(bank,r)===choice[key]);return r&&Number.isFinite(r.p)&&(sign==='suction'?r.p<0:r.p>=0)?r.p:null;}
export function windRowKey(bank,r){return [bank.wind?.table||'32',r.zone,r.angle,r.ce,r.ci,r.case].join('|');}
export function guardLoads(members,guards,{elementId,width,height}){
 const pieces=[],points=[],issues=[];let expected=0;
 for(const g of guards.filter(g=>g.enabled!==false&&(!g.elementId||g.elementId===elementId))){const y0=g.fullWidth?0:g.y0??0,y1=g.fullWidth?width:g.y1??width,h=g.height,q=g.intensity*(g.direction===-1?-1:1);if(![y0,y1,h,q].every(Number.isFinite)||!(y1>y0)||y0<0||y1>width||h<0||h>height||g.intensity<0){issues.push((g.name||'Garde-corps')+' : hauteur, intensité ou limites invalides.');continue;}
 const posts=members.filter(m=>m.kind==='post'&&m.start[2]<=h+1e-6&&m.end[2]>=h-1e-6).sort((a,b)=>a.start[1]-b.start[1]);
 const beams=members.filter(m=>m.kind==='beam'&&Math.abs(m.start[2]-h)<1e-6);
 const cuts=[...new Set([y0,y1,...posts.map(m=>m.start[1]).filter(y=>y>y0&&y<y1),...beams.flatMap(m=>[m.start[1],m.end[1]]).filter(y=>y>y0&&y<y1)])].sort((a,b)=>a-b);
 for(let i=0;i<cuts.length-1;i++){const a=cuts[i],b=cuts[i+1],mid=(a+b)/2,beam=beams.find(m=>m.start[1]<=a+1e-6&&m.end[1]>=b-1e-6);expected+=q*(b-a);if(beam){pieces.push({owner:beam.id,a:a-beam.start[1],b:b-beam.start[1],q0:[q,0,0],q1:[q,0,0],source:g.name||'Garde-corps',action:'guard'});continue;}
 const left=posts.filter(m=>m.start[1]<=mid).at(-1),right=posts.find(m=>m.start[1]>=mid);if(!left||!right||left===right){issues.push((g.name||'Garde-corps')+' : charge sans deux montants porteurs à cette hauteur.');continue;}
 const L=right.start[1]-left.start[1],F=q*(b-a),fr=F*(mid-left.start[1])/L;for(const [m,force]of [[left,F-fr],[right,fr]])points.push({owner:m.id,at:h-m.start[2],force:[force,0,0],source:g.name||'Garde-corps',action:'guard'});
 }
 }
 return {pieces,points,issues,expectedForce:expected};
}
