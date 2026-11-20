import {profileStatics} from './statics.js';
export function checkUniformBeam(section,load){
  const issues=[];if(!Number.isFinite(load.span)||load.span<=0)issues.push('Portée L requise.');if(!Number.isFinite(load.width)||load.width<0)issues.push('Largeur tributaire requise.');if(!Number.isFinite(load.pressure))issues.push('Choisissez un cas de vent validé.');if(!['y','z'].includes(load.axis))issues.push('Axe de flexion requis.');
  if(!Number.isFinite(load.gamma)||load.gamma<=0||!Number.isFinite(load.qPermanent)||!Number.isFinite(load.slsFactor)||load.slsFactor<=0)issues.push('Facteurs et charge linéaire invalides.');
  if(issues.length)return {issues};
  const local=JSON.parse(JSON.stringify(section));local.mechanics={...local.mechanics,L:load.span};const r=profileStatics(local);if(r.errors.length)return {issues:r.errors};
  if(!r.effective)return {issues:['Liaison effective indisponible : '+r.missing.join('; ')]};
  const p=r.effective[load.axis],qWind=load.pressure*load.width,qk=qWind+load.qPermanent;
  // kN/m equals N/mm numerically. This is a user-defined linear load case,
  // not an automated SIA 260 action combination.
  const qd=qk*load.gamma,qs=qk*load.slsFactor,M=qd*load.span**2/8,V=qd*load.span/2,deflection=5*Math.abs(qs)*load.span**4/(384*local.mechanics.E*p.Iuniform),stress=Math.abs(M)/p.Wuniform;
  const stressRatio=load.stressLimit>0?stress/load.stressLimit:null,deflectionLimit=load.deflectionRatio>0?load.span/load.deflectionRatio:null;
  return {issues:[],qWind,qk,qd,qs,M:M/1e6,V:V/1000,reaction:qd*load.span/2/1000,deflection,stress,Ieff:p.Iuniform,Wq:p.Wuniform,stressRatio,deflectionLimit,deflectionRatio:deflectionLimit?deflection/deflectionLimit:null};
}
