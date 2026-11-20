import{roots}from'./mechanics.mjs';
import{localActions}from'../sections/geometry.mjs';
export const cutChoices={manual:'Position choisie manuellement',sia:'Taux maximal du contrôle de section actif · ELU',normal:'Contrainte normale |σx| maximale · ELU',My:'Moment |Myₛ| maximal · ELU',Mz:'Moment |Mzₛ| maximal · ELU',N:'Effort normal |N| maximal · ELU',Vy:'Effort tranchant |Vyₛ| maximal · ELU',Vz:'Effort tranchant |Vzₛ| maximal · ELU',T:'Torsion |T| maximale · ELU',deflection:'Flèche résultante maximale · ELS'};
export function criticalStation(s,r,choice){
 if(choice==='sia')return {...(r.sia?.critical??r.extrema.normal),value:r.sia?.etaPlastic??r.sia?.etaEE,level:'ELU',criterion:cutChoices.sia};
 if(choice==='normal')return {...r.extrema.normal,value:r.extrema.normal.normal.abs,level:'ELU',criterion:cutChoices.normal};
 if(choice==='deflection'){const q=(r.service??r).extrema.deflection;return {...q,value:q.deflection,level:'ELS',criterion:cutChoices.deflection};}
 if(!['N','My','Mz','Vy','Vz','T'].includes(choice))return null;
 const positions=new Set(r.breaks);
 for(let i=0;i<r.breaks.length-1;i++){const a=r.breaks[i],b=r.breaks[i+1],p0=localActions(r.at(a,'right'),s.roll)[choice],pm=localActions(r.at((a+b)/2),s.roll)[choice],p1=localActions(r.at(b,'left'),s.roll)[choice],c=2*(p0+p1-2*pm),v=p1-p0-c;for(const u of roots([v,2*c]))if(u>0&&u<1)positions.add(a+(b-a)*u);}
 let best=null;for(const x of positions)for(const side of ['left','right']){const f=r.at(x,side),value=localActions(f,s.roll)[choice];if(!best||Math.abs(value)>Math.abs(best.value)+1e-12)best={...f,value,level:'ELU',criterion:cutChoices[choice]};}return best;
}
// Convert the obsolete separate axial action exactly once, preserving its Ek and both factors.
export function consolidateAxial(s){
 if(s.C){s.points.push({...s.axialAction,m:-s.C,a:s.xC,alpha:0,beta:90});s.axialMigration='L’ancienne force axiale est conservée comme charge ponctuelle suivant X, avec ses facteurs ELU/ELS.';}
 s.C=0;s.xC=s.L;delete s.axialAction;delete s.axialCaseId;return s;
}
