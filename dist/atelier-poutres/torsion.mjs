import {getSupports,linearSolve} from './supports.mjs';
export function solveTorsion(s,torques,distributed,reactions){
 const supports=getSupports(s),nodes=[...new Set([0,s.L,...supports.map(v=>v.a)])].sort((a,b)=>a-b),G=s.E/(2*(1+s.nu)),GJ=G*s.section.K*1e-5,active=[...torques,...distributed].some(v=>Math.abs(v.m)>1e-12);
 if(!active){reactions.forEach(v=>v.MX=0);return {G,GJ,field:()=>({T:0,phi:0}),breaks:[],residual:0};}
 if(!(GJ>0))throw new Error('Torsion : renseignez une constante J (K) strictement positive.');
 const n=nodes.length,K=Array.from({length:n},()=>Array(n).fill(0)),F=Array(n).fill(0),fixed=new Set(supports.filter(v=>v.RX).map(v=>nodes.indexOf(v.a))),es=[];
 if(!fixed.size)throw new Error('Torsion instable : bloquez θx sur au moins un appui (fourche ou encastrement, par exemple).');
 torques.filter(v=>nodes.includes(v.a)).forEach(v=>F[nodes.indexOf(v.a)]+=v.m);
 for(let i=0;i<n-1;i++){
  const a=nodes[i],b=nodes[i+1],l=b-a,k=GJ/l,ps=torques.filter(v=>v.a>a&&v.a<b),qs=distributed.filter(v=>v.b>a&&v.a<b).map(v=>({...v,a:Math.max(a,v.a),b:Math.min(b,v.b)})),fe=[0,0];
  ps.forEach(v=>{const u=(v.a-a)/l;fe[0]+=(1-u)*v.m;fe[1]+=u*v.m;});qs.forEach(v=>{const total=v.m*(v.b-v.a),u=((v.a+v.b)/2-a)/l;fe[0]+=(1-u)*total;fe[1]+=u*total;});
  K[i][i]+=k;K[i+1][i+1]+=k;K[i][i+1]-=k;K[i+1][i]-=k;F[i]+=fe[0];F[i+1]+=fe[1];es.push({a,b,l,k,ps,qs,fe});
 }
 const d=linearSolve(K,F,fixed,'la torsion autour de X'),R=K.map((row,i)=>row.reduce((z,v,j)=>z+v*d[j],0)-F[i]);
 supports.forEach((v,i)=>reactions[i].MX=v.RX?R[nodes.indexOf(v.a)]:0);
 es.forEach((e,i)=>{e.d=d[i];e.g=e.k*(d[i]-d[i+1])-e.fe[0];});
 const field=(x,side)=>{let i=nodes.findIndex(v=>v>=x);if(i<0)i=n-1;if(!(nodes[i]===x&&side==='right'&&i<es.length))i=Math.max(0,i-1);const e=es[i],t=x-e.a,B=(a,k)=>Math.max(0,x-a)**k,ap=e.ps.filter(v=>v.a<x||(v.a===x&&side==='right')).reduce((z,v)=>z+v.m,0),P=e.ps.reduce((z,v)=>z+v.m*B(v.a,1),0),Q=k=>e.qs.reduce((z,v)=>z+v.m*(B(v.a,k)-B(v.b,k)),0);return {T:-e.g-ap-Q(1),phi:(e.d+(-e.g*t-P-Q(2)/2)/GJ)*180/Math.PI};};
 return {G,GJ,field,breaks:[...torques.map(v=>v.a),...distributed.flatMap(v=>[v.a,v.b])],residual:reactions.reduce((z,v)=>z+v.MX,0)+torques.reduce((z,v)=>z+v.m,0)+distributed.reduce((z,v)=>z+v.m*(v.b-v.a),0)};
}
export function torsionStress(p,T,y,z){
 if(!T)return {Y:0,Z:0};const J=p.K*1e4,m=T*1e6;
 if(!(J>0))return {Y:NaN,Z:NaN};
 if(p.shape==='CHS')return {Y:-m*z/J,Z:m*y/J};
 if(p.shape==='RHS'){
  const r=Math.max(0,p.r-p.t/2),B=(p.b-p.t)/2,H=(p.h-p.t)/2,Am=(p.b-p.t)*(p.h-p.t)-(4-Math.PI)*r*r,yy=Math.max(-B+r,Math.min(B-r,y)),zz=Math.max(-H+r,Math.min(H-r,z));let ny=y-yy,nz=z-zz,len=Math.hypot(ny,nz);
  if(len<1e-8){if(B-Math.abs(y)<H-Math.abs(z)){ny=Math.sign(y);nz=0;}else{ny=0;nz=Math.sign(z);}len=1;}
  const tau=m/(2*Am*p.t);return {Y:-tau*nz/len,Z:tau*ny/len};
 }
 if(p.shape==='RECT'){
  // Prandtl Fourier solution; stable cosh/sinh ratios, 60 odd terms.
  const swap=p.h>p.b,B=swap?p.h:p.b,H=swap?p.b:p.h,u=swap?z:y,v=swap?y:z;
  let du=0,dv=-2*v;
  for(let k=0;k<60;k++){const n=2*k+1,a=n*Math.PI/H,A=a*B/2,abs=Math.abs(a*u),den=1+Math.exp(-2*A),cr=(Math.exp(abs-A)+Math.exp(-abs-A))/den,sr=Math.sign(u)*(Math.exp(abs-A)-Math.exp(-abs-A))/den,c=8*H/Math.PI**2*((k%2)?-1:1)/(n*n);du-=c*sr*Math.cos(a*v);dv+=c*cr*Math.sin(a*v);}
  const dy=swap?dv:du,dz=swap?du:dv;return {Y:m/J*dz,Z:-m/J*dy};
 }
 let closest;
 const segs=p.shape==='FOLD'?p.midline.slice(1).map((v,i)=>[p.midline[i],v,p.t]):[[[-p.b/2,-(p.h-p.tf)/2],[p.b/2,-(p.h-p.tf)/2],p.tf],[[-p.b/2,(p.h-p.tf)/2],[p.b/2,(p.h-p.tf)/2],p.tf],[[0,-p.h/2+p.tf],[0,p.h/2-p.tf],p.tw]];
 for(const [a,b,t]of segs){const dy=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dy,dz),u=Math.max(0,Math.min(1,((y-a[0])*dy+(z-a[1])*dz)/(l*l))),ny=y-a[0]-u*dy,nz=z-a[1]-u*dz,dist=Math.hypot(ny,nz),normal=(-dz*ny+dy*nz)/l;if(!closest||dist<closest.dist)closest={dist,dy:dy/l,dz:dz/l,t,normal};}
 const q=closest,tau=-2*m/J*Math.max(-q.t/2,Math.min(q.t/2,q.normal));return {Y:tau*q.dy,Z:tau*q.dz};
}
