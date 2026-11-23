"use strict";

const steelGrades={S235:[[40,235,360],[80,215,360]],S275:[[40,275,390],[80,245,370]],S355:[[40,355,490],[80,325,470]]};

function steelJointChecks(v,r){
  const rows=[];
  const add=(label,demand,capacity,unit="kN")=>rows.push({label,demand,capacity,unit});
  const momentForce=(v.plateMoment>0?v.plateMoment/v.plateLever*1000:0);
  if(momentForce>0){
    add("Compression de contact due au moment",momentForce,v.plateContactArea*v.plateContactStress/1000||null);
  }
  const peak=r.tension;
  if(v.V>0 && (v.plateMode==="manual" || v.fastener!=="bolt" || v.plateV>0)){
    add(v.fastener!=="bolt"&&v.plateMode==="auto"?"Matage / résistance au droit des vis · fiche produit":"Résistance latérale saisie · groupe",v.V,v.plateV||null);
  }
  if(peak>0)add("Résistance axiale de la plaque · par fixation",peak,v.plateN ? v.plateN/r.n : null);
  if(v.plateMode==="manual")return rows;
  const band=steelGrades[v.plateGrade]?.find(([max])=>v.plateThickness<=max);
  const [fy,fu]=v.plateGrade==="custom"?[v.plateFy,v.plateFu]:band?.slice(1)??[];
  const d0=v.plateHole, d=v.plateDiameter, t=v.plateThickness;
  if(!fy || !fu || fy>fu || d0<d){
    add("Nuance, épaisseur ou diamètre de perçage à préciser",null,null);
    return rows;
  }
  const edges=[v.end,r.far,r.side];
  const pitches=[...(v.cols>1?[v.a1]:[]),...(v.rows>1?[v.a2]:[])];
  add("Distances minimales aux bords",1.2*d0,Math.min(...edges),"mm");
  if(pitches.length){
    add("Entraxe minimal de base",2.2*d0,Math.min(...pitches),"mm");
  }
  if(v.V<=0)return rows;
  const f=Math.sin(angleRad(v.screwGrain)),c=Math.cos(angleRad(v.shearGrain));
  const axis=f<=1e-9?-1:Math.abs(c-f)<1e-8?0:Math.abs(c)<1e-8?1:-1;
  if(axis<0){
    add("Effort oblique · résistance de plaque à vérifier pour cette direction",v.V,null);
    return rows;
  }
  const longitudinal=axis?r.side:Math.min(v.end,r.far);
  const transverse=axis?Math.min(v.end,r.far):r.side;
  const nAlong=axis?v.rows:v.cols,nAcross=axis?v.cols:v.rows;
  const pAlong=axis?v.a2:v.a1,pAcross=axis?v.a1:v.a2;
  const width=axis?v.length:v.width;
  if((nAlong>1&&pAlong<2.2*d0)||(nAcross>1&&pAcross<2.4*d0)||Math.min(longitudinal,transverse)<1.2*d0){
    add("Implantation EC3 · entraxe transversal",nAcross>1?2.4*d0:1.2*d0,nAcross>1?pAcross:transverse,"mm");
    return rows;
  }
  if(nAcross>1)add("Entraxe transversal EC3",2.4*d0,pAcross,"mm");
  if(v.fastener==="bolt"){
    const alpha=Math.min(longitudinal/(3*d0),nAlong>1?pAlong/(3*d0)-.25:1,v.plateFub/fu,1);
    const k=Math.min(2.8*transverse/d0-1.7,nAcross>1?1.4*pAcross/d0-1.7:2.5,2.5);
    add("Matage de la plaque · par boulon",v.V/r.n,k*alpha*fu*d*t/(1000*v.plateGamma2));
  }
  if(v.platePath!=="tension"){
    add("Section et bloc · chemin de traction à confirmer",v.V,null);
    return rows;
  }
  add("Plastification de la section brute",v.V,width*t*fy/(1000*v.plateGamma0));
  add("Rupture de la section nette",v.V,.9*Math.max(0,width-nAcross*d0)*t*fu/(1000*v.plateGamma2));
  const points=Array.from({length:r.n},(_,i)=>[v.end+(i%v.cols)*v.a1,r.side+Math.floor(i/v.cols)*v.a2]);
  const paths=blockPaths(points,v.length,v.width,d0,axis);
  let worst;
  for(const p of paths){
    const capacity=t*(.5*fu*p.lt/v.plateGamma2+fy*p.lv/(Math.sqrt(3)*v.plateGamma0))/1000;
    const demand=v.V*p.bolts/r.n;
    if(!worst||demand/capacity>worst.demand/worst.capacity)worst={demand,capacity};
  }
  add("Déchirement en bloc · chemin déterminant",worst?.demand??v.V,worst?.capacity??null);
  return rows;
}

function momentTensionRow(v,i,j){
  return v.plateRow==="x0"?j===0:v.plateRow==="x1"?j===v.cols-1:v.plateRow==="y0"?i===0:i===v.rows-1;
}

function steelMoment(v){
  const force=(v.plateMoment>0?v.plateMoment/v.plateLever*1000:0);
  const count=v.plateRow[0]==="x"?v.rows:v.cols;
  return {force,count,extra:force/count};
}

function blockPaths(points,width,height,hole,axis){
 const stations=[...new Set(points.map(p=>p[axis]))].sort((a,b)=>a-b);
 const lines=[...new Set(points.map(p=>p[1-axis]))].sort((a,b)=>a-b);
 if(stations.length*lines.length!==points.length)return [];
 const bounds=axis?[height,width]:[width,height];
 const spaced=values=>values.every((v,i)=>i===0||v-values[i-1]>hole);
 if(!spaced(stations)||!spaced(lines)||[stations,lines].some((v,i)=>v[0]<=hole/2||v.at(-1)>=bounds[i]-hole/2))return [];
 const paths=[];
 for(const end of [0,1]){
  const longitudinal=end?[...stations].reverse():stations;
  for(const [i,last] of longitudinal.entries()){
   const shear=Math.abs(end*bounds[0]-last)-(i+.5)*hole;
   for(let j=0;j<lines.length;j++){
    for(let k=j;k<lines.length;k++){
     const number=k-j+1,bolts=(i+1)*number;
     if(k>j)paths.push({axis,end,first:j,last:k,depth:i+1,type:'Deux branches',lt:lines[k]-lines[j]-(number-1)*hole,lv:2*shear,bolts});
     if(j===0)paths.push({axis,end,first:j,last:k,depth:i+1,type:'Coin −',lt:lines[k]-(number-.5)*hole,lv:shear,bolts});
     if(k===lines.length-1)paths.push({axis,end,first:j,last:k,depth:i+1,type:'Coin +',lt:bounds[1]-lines[j]-(number-.5)*hole,lv:shear,bolts});
    }
   }
  }
 }
 return paths.filter(p=>p.lt>0&&p.lv>0);
}
