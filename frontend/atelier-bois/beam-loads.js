"use strict";

function solveReactions(matrix,values){
  const a=matrix.map((row,i)=>[...row,values[i]]);
  for(let i=0;i<a.length;i++){
    const pivot=a.reduce((best,row,j)=>j>=i&&Math.abs(row[i])>Math.abs(a[best][i])?j:best,i);
    [a[i],a[pivot]]=[a[pivot],a[i]];
    for(let j=i+1;j<a.length;j++){
      const ratio=a[j][i]/a[i][i];
      for(let k=i;k<=a.length;k++)a[j][k]-=ratio*a[i][k];
    }
  }
  const r=[];
  for(let i=a.length-1;i>=0;i--){
    let value=a[i][a.length];
    for(let j=i+1;j<a.length;j++)value-=a[i][j]*r[j];
    r[i]=value/a[i][i];
  }
  return r;
}

function beamLoadCase(L,EI,applied,supports=[]){
  // The simply supported system is the reference for the flexibility method.
  const loads=applied.slice();
  function influence(x,a,slope){
    const first=x<=a,u=first?x:L-x,q=first?L-a:a;
    return q*(slope?(first?1:-1)*(L*L-q*q-3*u*u):u*(L*L-q*q-u*u))/(6*L*EI);
  }
  function deflection(x,slope=false){
    const delta=Math.sqrt(3/5);
    function integrate(a,b){
      const half=(b-a)/2, mid=(a+b)/2;
      return half*(5*influence(x,mid-half*delta,slope)+8*influence(x,mid,slope)+5*influence(x,mid+half*delta,slope))/9;
    }
    return loads.reduce((sum,l)=>{
      if(l.type==="point")return sum+l.value*influence(x,l.start,slope);
      const split=Math.max(l.start,Math.min(x,l.end));
      return sum+l.value*(integrate(l.start,split)+integrate(split,l.end));
    },0);
  }
  const redundant=solveReactions(supports.map(x=>supports.map(a=>influence(x,a,false))),supports.map(x=>deflection(x)));
  supports.forEach((x,i)=>loads.push({type:"point",start:x,value:-redundant[i]}));
  const total=l=>l.type==="point"?l.value:l.value*(l.end-l.start);
  const center=l=>l.type==="point"?l.start:(l.start+l.end)/2;
  const left=loads.reduce((sum,l)=>sum+total(l)*(L-center(l))/L,0);
  const right=loads.reduce((sum,l)=>sum+total(l)*center(l)/L,0);
  const covered=(x,l)=>Math.max(0,Math.min(x,l.end)-l.start);
  const moment=x=>loads.reduce((sum,l)=>{
    if(l.type==="point")return sum-l.value*Math.max(0,x-l.start);
    const d=covered(x,l);
    return sum-l.value*d*(x-l.start-d/2);
  },left*x);
  const shear=(x,before=false)=>loads.reduce((sum,l)=>sum-l.value*(l.type==="point"?
    Number(l.start<x || (!before && l.start===x)):covered(x,l)),left);
  const sorted=xs=>[...new Set(xs)].sort((a,b)=>a-b);
  const knots=sorted([0,L,...loads.flatMap(l=>l.type==="point"?[l.start]:[l.start,l.end])]);
  function roots(points,fn,fnAtEnd=fn){
    const found=[];
    for(let i=1;i<points.length;i++){
      let a=points[i-1],b=points[i],v=fn(a),w=fnAtEnd(b);
      if(v*w>=0)continue;
      for(let j=0;j<45;j++){
        const mid=(a+b)/2;
        const m=fn(mid);
        if(Math.sign(m)===Math.sign(v))a=mid;
        else b=mid;
      }
      found.push((a+b)/2);
    }
    return found;
  }
  const bending=sorted([...knots,...roots(knots,shear,x=>shear(x,true))]);
  const slopeKnots=sorted([...bending,...roots(bending,moment)]);
  const displacements=sorted([...knots,...roots(slopeKnots,x=>deflection(x,true))]);
  const peak=(points,fn)=>points.reduce((best,x)=>Math.abs(fn(x))>Math.abs(fn(best))+1e-10?x:best,points[0]);
  const xMoment=peak(bending,moment),xDeflection=peak(displacements,deflection);
  const maxShear=Math.max(...knots.flatMap(x=>[Math.abs(shear(x,true)),Math.abs(shear(x))]));
  return {left,right,reactions:[left,...redundant,right],moment,shear,xMoment,xDeflection,
    maxMoment:Math.abs(moment(xMoment)),maxShear,displacement:deflection,maxDeflection:Math.abs(deflection(xDeflection)),
    spanDeflections:[0,...supports,L].slice(0,-1).map((start,i)=>{
      const end=[...supports,L][i];
      return Math.max(0,...displacements.filter(x=>x>=start&&x<=end).map(x=>Math.abs(deflection(x))));
    })};
}

function beamWithLoads(v){
  const s=Wood.section(v.b,v.h);
  const weight=v.weight==="yes"?s.area*1e-6*v.density:0;
  const loads=v.loads.concat(weight>0?[{type:"line",kind:"G",value:weight,start:0,end:v.L}]:[]);
  const EI=v.E*s.inertia*1e-9;
  const interior=[...v.supports].sort((a,b)=>a.x-b.x);
  if(interior.some((support,i)=>!(support.x>0&&support.x<v.L&&support.bearing>0)||
      (i>0&&support.x<=interior[i-1].x)))throw Error("Vérifiez les positions et longueurs des appuis intermédiaires.");
  const supports=[{x:0,bearing:v.bearingA},...interior,{x:v.L,bearing:v.bearingB}];
  const positions=interior.map(support=>support.x);
  const run=(g,q)=>beamLoadCase(v.L,EI,loads.map(l=>({...l,value:l.value*(l.kind==="G"?g:q)})),positions);
  const u=run(v.gammaG,v.gammaQ),instant=run(1,1),final=run(1+v.creep,1+v.psi*v.creep);
  if([u,instant,final].some(result=>result.reactions.length!==supports.length||
      !result.reactions.every(Number.isFinite)))throw Error("Impossible de calculer toutes les réactions d’appui.");
  const supportChecks=supports.map((p,i)=>({...p,name:i===0?"A":i===supports.length-1?"B":String.fromCharCode(66+i),reaction:u.reactions[i],stress:Math.max(0,u.reactions[i])*1e3/(v.b*p.bearing)}));
  function governingSpan(response,divisor){
    return response.spanDeflections.map((delta,i)=>{
      const demand=delta*1000,limit=(supports[i+1].x-supports[i].x)*1000/divisor;
      return {demand,limit};
    }).reduce((a,b)=>a.demand/a.limit>=b.demand/b.limit?a:b);
  }
  return {s,weight,u,instant,final,supportChecks,
    stressM:u.maxMoment*1e6/s.modulus,stressV:1.5*u.maxShear*1e3/(s.area*v.shearFactor),
    instantCheck:governingSpan(instant,v.limitI),finalCheck:governingSpan(final,v.limitF)};
}
