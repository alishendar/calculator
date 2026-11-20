import {manualSectionProperties} from './engineering-model.js';
import {calculate} from '../profile-dxf/geometry.js';

// Drawing x/y correspond to section y/z; the member longitudinal axis is x.
export function geometricSection(zones,materials){
  const r=calculate(zones,materials);if(r.errors.length||!(r.A>0))return {errors:r.errors.length?r.errors:['Aucune matière définie.']};
  const pts=zones.filter(z=>!z.hole).flatMap(z=>z.points);
  const bounds={ymin:Math.min(...pts.map(p=>p.x)),ymax:Math.max(...pts.map(p=>p.x)),zmin:Math.min(...pts.map(p=>p.y)),zmax:Math.max(...pts.map(p=>p.y))};
  const Iy=r.Ix,Iz=r.Iy,Iyz=r.Ixy,cy=r.cx,cz=r.cy;
  const Wyp=Iy/(bounds.zmax-cz),Wym=Iy/(cz-bounds.zmin),Wzp=Iz/(bounds.ymax-cy),Wzm=Iz/(cy-bounds.ymin);
  const mean=(Iy+Iz)/2,rad=Math.hypot((Iy-Iz)/2,Iyz);
  return {errors:[],A:r.A,mass:r.mass,outer:r.outer,inner:r.inner,cy,cz,Iy,Iz,Iyz,Imax:mean+rad,Imin:mean-rad,Wy:Math.min(Wyp,Wym),Wz:Math.min(Wzp,Wzm),Wyp,Wym,Wzp,Wzm,ry:Math.sqrt(Iy/r.A),rz:Math.sqrt(Iz/r.A),bounds};
}

// EN 14024:2023 informative Annex C, C.1-C.3 and C.9/C.13/C.14.
// Scope: two metallic shells, common E, single thermal barrier, linear response,
// simply supported member and uniform transverse line load; no thermal action.
export function annexC(Il,Ir,separation,{c,E,L}){
  if(Ir<Il&&Il-Ir<=1e-8*Math.max(1,Il))Ir=Il;
  if(![Il,Ir,E,L].every(Number.isFinite)||!(Il>0&&Ir>=Il&&E>0&&L>0)||!Number.isFinite(c)||c<0)throw Error('Paramètres EN 14024 invalides.');
  const delta=Ir-Il;
  if(delta<1e-9*Math.max(1,Ir)||separation<1e-9)return {Il,Ir,lambda:0,Aq:0,Cq:0,Iuniform:Il,Isine:Il};
  const lambda2=L*L*c/E*Ir*separation**2/(Il*delta),lambda=Math.sqrt(lambda2);
  // Taylor expansion avoids cancellation in 1 - 8*tanh(l/2)*tanh(l/4)/l².
  let Aq,Cq;if(lambda<0.05){const t=lambda2;Aq=5*t/48-61*t*t/5760+277*t*t*t/258048;Cq=61*t/600-277*t*t/26880+50521*t*t*t/48384000;}else{Aq=1-8/lambda2*Math.tanh(lambda/2)*Math.tanh(lambda/4);Cq=1-48*Aq/(5*lambda2);}
  const Iuniform=1/(Cq/Ir+(1-Cq)/Il);
  // C.24-C.27, sinusoidal load approximation, kept distinct from uniform load.
  const nu=delta/Ir,composition=lambda2/(Math.PI**2+lambda2),Isine=Il/(1-nu*composition);
  return {Il,Ir,lambda,Aq,Cq,Iuniform,Isine};
}

export function profileStatics(section){if(!section.zones.length&&section.manual){const total=manualSectionProperties(section);return {errors:total.errors,total,groups:{inner:{errors:['Coque non dessinée.']},outer:{errors:['Coque non dessinée.']}},effective:null,missing:['Propriétés fournies sans contours'],warnings:[]};}
  const total=geometricSection(section.zones,section.materials);if(total.errors.length)return {errors:total.errors};
  const solids=section.zones.filter(z=>!z.hole),warnings=[],groups={};
  for(const role of ['inner','outer']){const ids=new Set(solids.filter(z=>z.shell===role).map(z=>z.id));const zones=section.zones.filter(z=>ids.has(z.id)||(z.hole&&ids.has(z.parent)));groups[role]=geometricSection(zones,section.materials);}
  const unassigned=solids.filter(z=>!['inner','outer'].includes(z.shell));
  if(unassigned.length)warnings.push('Affectez chaque zone de matière à la coque intérieure ou extérieure.');
  const settings=section.mechanics||{},missing=[];
  if(!['A','B'].includes(settings.type))missing.push('système de type A ou B');
  if(!Number.isFinite(settings.c)||settings.c<0)missing.push('constante c issue des essais (N/mm²)');
  if(!(settings.E>0))missing.push('module E (N/mm²)');
  if(!(settings.L>0))missing.push('portée L (mm)');
  if(!settings.scopeConfirmed)missing.push('confirmation du domaine de l’annexe C');
  if(groups.inner.errors.length||groups.outer.errors.length)missing.push('deux coques définies');
  if(unassigned.length)missing.push('affectation des coques');
  const densities=new Set(solids.map(z=>z.material));if([...densities].some(id=>section.materials[id]?.name.toLowerCase().includes('polyamide')))missing.push('uniquement les deux coques métalliques (retirer les barrettes dessinées)');
  let effective=null;
  if(!missing.length){const a=groups.inner,b=groups.outer;effective={};for(const axis of ['y','z']){const k=axis==='y'?'Iy':'Iz',coord=axis==='y'?'cz':'cy',delta=axis==='y'?Math.abs(a.cz-b.cz):Math.abs(a.cy-b.cy);const eff=annexC(a[k]+b[k],total[k],delta,settings);let max=0;for(const z of solids){const local=groups[z.shell];for(const p of z.points){const v=axis==='y'?p.y:p.x;max=Math.max(max,Math.abs(eff.Aq*(v-total[coord])/eff.Ir+(1-eff.Aq)*(v-local[coord])/eff.Il));}}effective[axis]={...eff,Wuniform:max>0?1/max:null};}}
  if(Math.abs(total.Iyz)>1e-5*Math.sqrt(total.Iy*total.Iz))warnings.push('Section non symétrique : Iyz ≠ 0. Les modules Wy/Wz sont les rapports géométriques I/v ; une flexion déviée nécessite une analyse couplée.');
  if(effective&&[total,groups.inner,groups.outer].some(p=>Math.abs(p.Iyz)>1e-5*Math.sqrt(p.Iy*p.Iz))){effective.axiswiseOnly=true;warnings.push('EN 14024 : valeurs scalaires calculées séparément selon y et z. Iyz non nul : ces valeurs ne résolvent pas la flexion couplée et ne constituent pas une validation de ce cas général.');}
  return {errors:[],total,groups,effective,missing,warnings};
}
