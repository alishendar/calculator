// Translational and bending restraints. An intermediate pin restrains translation;
// it does not break the bending continuity of the beam.
export const supportTypes={
 fixed:{label:'Encastrement',X:true,Y:true,Z:true,RY:true,RZ:true,RX:true},
 pin:{label:'Rotule fixe',X:true,Y:true,Z:true,RY:false,RZ:false},
 roller:{label:'Rotule mobile · Y et Z',X:false,Y:true,Z:true,RY:false,RZ:false},
 fork:{label:'Fourche',X:false,Y:true,Z:true,RY:false,RZ:false,RX:true},
 vertical:{label:'Appui mobile · Z seul',X:false,Y:false,Z:true,RY:false,RZ:false},
 custom:{label:'Personnalisé',X:false,Y:false,Z:true,RY:false,RZ:false}
};
export const restraintKeys=['X','Y','Z','RX','RY','RZ'];
export function support(a,type='roller'){const {label,...d}=supportTypes[type]??supportTypes.custom;return {a,type,...d};}
export const getSupports=s=>(s.supports??[support(0,'pin'),support(s.L,'roller')]).map(v=>({...v,RX:v.RX??supportTypes[v.type]?.RX??false}));
export function linearSolve(K,F,fixed,label){
 const free=F.map((_,i)=>i).filter(i=>!fixed.has(i)),d=F.map(()=>0);
 if(!free.length)return d;
 const scales=free.map(i=>Math.sqrt(K[i][i]));
 if(scales.some(v=>!(v>0)))throw new Error(`Modèle instable dans ${label} : ajoutez les blocages nécessaires.`);
 const A=free.map((i,u)=>[...free.map((j,v)=>K[i][j]/scales[u]/scales[v]),F[i]/scales[u]]),n=free.length;
 for(let j=0;j<n;j++){
  let pivot=j;for(let i=j+1;i<n;i++)if(Math.abs(A[i][j])>Math.abs(A[pivot][j]))pivot=i;
  if(Math.abs(A[pivot][j])<1e-11)throw new Error(`Modèle instable ou trop mal conditionné dans ${label} : vérifiez les appuis et leur espacement.`);
  [A[j],A[pivot]]=[A[pivot],A[j]];
  for(let i=j+1;i<n;i++){const ratio=A[i][j]/A[j][j];for(let k=j;k<=n;k++)A[i][k]-=ratio*A[j][k];}
 }
 const v=Array(n).fill(0);for(let i=n-1;i>=0;i--){v[i]=(A[i][n]-A[i].slice(i+1,n).reduce((sum,c,j)=>sum+c*v[i+1+j],0))/A[i][i];d[free[i]]=v[i]/scales[i];}
 return d;
}
export function solveSupports(s,pts,qs){
 const supports=getSupports(s),nodes=[...new Set([0,s.L,...supports.map(v=>v.a)])].sort((a,b)=>a-b),breaks=[...new Set([...nodes,s.xC,...pts.map(v=>v.a),...qs.flatMap(v=>[v.a,v.b])])].sort((a,b)=>a-b);
 if(nodes.some((x,i)=>i&&x-nodes[i-1]<s.L*1e-10))throw new Error('Deux positions sont trop proches : regroupez-les exactement ou écartez-les.');
 const index=x=>nodes.indexOf(x),reactions=supports.map((v,i)=>({...v,label:`S${i+1}`,X:0,Y:0,Z:0,MY:0,MZ:0,restraints:{...v}}));
 const EI={Z:s.E*s.section.Iy*1e-5,Y:s.E*s.section.Iz*1e-5},EA=s.E*s.section.A/10,fields={};
 for(const axis of ['X','Y','Z']){
  const axial=axis==='X',nd=axial?1:2,n=nodes.length*nd,K=Array.from({length:n},()=>Array(n).fill(0)),F=Array(n).fill(0),fixed=new Set(),elements=[];
  supports.forEach(v=>{const i=index(v.a)*nd;if(v[axis])fixed.add(i);if(!axial&&v[axis==='Z'?'RY':'RZ'])fixed.add(i+1);});
  const loads=[...pts,...(axial?[{a:s.xC,X:-s.C}]:[])];
  loads.filter(v=>nodes.includes(v.a)).forEach(v=>F[index(v.a)*nd]+=v[axis]);
  for(let e=0;e<nodes.length-1;e++){
   const a=nodes[e],b=nodes[e+1],l=b-a;
   const ke=axial?[[EA/l,-EA/l],[-EA/l,EA/l]]:[[12,6*l,-12,6*l],[6*l,4*l*l,-6*l,2*l*l],[-12,-6*l,12,-6*l],[6*l,2*l*l,-6*l,4*l*l]].map(row=>row.map(v=>v*EI[axis]/l**3));
   const shape=t=>{const u=t/l;return axial?[1-u,u]:[1-3*u*u+2*u**3,l*(u-2*u*u+u**3),3*u*u-2*u**3,l*(-u*u+u**3)];};
   const ps=loads.filter(v=>v.a>a&&v.a<b),zs=qs.filter(v=>v.b>a&&v.a<b).map(v=>({...v,a:Math.max(a,v.a),b:Math.min(b,v.b)}));
   const fe=Array(axial?2:4).fill(0),ids=axial?[e,e+1]:[2*e,2*e+1,2*e+2,2*e+3];
   ps.forEach(v=>shape(v.a-a).forEach((n,j)=>fe[j]+=n*v[axis]));
   // Two-point Gauss is exact for the cubic Hermite shape functions and uniform q.
   zs.forEach(v=>{const h=(v.b-v.a)/2,c=(v.a+v.b)/2;for(const u of [-1/Math.sqrt(3),1/Math.sqrt(3)])shape(c+h*u-a).forEach((n,j)=>fe[j]+=n*v[axis]*h);});
   ids.forEach((i,u)=>{F[i]+=fe[u];ids.forEach((j,v)=>K[i][j]+=ke[u][v]);});elements.push({a,b,l,ps,zs,ke,fe,ids});
  }
  const d=linearSolve(K,F,fixed,axis==='X'?'l’axe X':`le plan X${axis}`),R=K.map((row,i)=>row.reduce((sum,v,j)=>sum+v*d[j],0)-F[i]);
  supports.forEach((v,i)=>{const j=index(v.a)*nd;reactions[i][axis]=v[axis]?R[j]:0;if(!axial)reactions[i][axis==='Z'?'MY':'MZ']=v[axis==='Z'?'RY':'RZ']?R[j+1]*(axis==='Z'?-1:1):0;});
  elements.forEach(e=>{e.d=e.ids.map(i=>d[i]);e.g=e.ke.map((row,i)=>row.reduce((sum,v,j)=>sum+v*e.d[j],0)-e.fe[i]);});
  fields[axis]=(x,side)=>{
   let i=nodes.findIndex(v=>v>=x);if(i<0)i=nodes.length-1;
   if(nodes[i]===x&&side==='right'&&i<elements.length){}else i=Math.max(0,i-1);
   const e=elements[i],t=x-e.a,B=(a,n)=>Math.max(0,x-a)**n;
   const sumP=n=>e.ps.reduce((sum,v)=>sum+v[axis]*B(v.a,n),0),sumQ=n=>e.zs.reduce((sum,v)=>sum+v[axis]*(B(v.a,n)-B(v.b,n)),0);
   const applied=e.ps.filter(v=>v.a<x||(v.a===x&&side==='right')).reduce((sum,v)=>sum+v[axis],0);
   if(axial)return {N:-e.g[0]-applied-sumQ(1),u:e.d[0]+(-e.g[0]*t-sumP(1)-sumQ(2)/2)/EA};
   const M=e.g[1]-e.g[0]*t-sumP(1)-sumQ(2)/2,V=-e.g[0]-applied-sumQ(1);
   return {M,V,v:e.d[0]+e.d[1]*t-e.g[1]*t*t/(2*EI[axis])+e.g[0]*t**3/(6*EI[axis])+sumP(3)/(6*EI[axis])+sumQ(4)/(24*EI[axis]),slope:e.d[1]-e.g[1]*t/EI[axis]+e.g[0]*t*t/(2*EI[axis])+sumP(2)/(2*EI[axis])+sumQ(3)/(6*EI[axis])};

  };
 }
 const residual={X:0,Y:0,Z:0,My:0,Mz:0};
 for(const v of [...pts,...qs.map(q=>({...q,a:(q.a+q.b)/2,X:q.X*(q.b-q.a),Y:q.Y*(q.b-q.a),Z:q.Z*(q.b-q.a)})),{a:s.xC,X:-s.C,Y:0,Z:0}]){for(const k of ['X','Y','Z'])residual[k]+=v[k];residual.My-=v.a*v.Z;residual.Mz+=v.a*v.Y;}
 for(const v of reactions){for(const k of ['X','Y','Z'])residual[k]+=v[k];residual.My+=v.MY-v.a*v.Z;residual.Mz+=v.MZ+v.a*v.Y;}
 return {fields,reactions,breaks,residual,EI};
}
