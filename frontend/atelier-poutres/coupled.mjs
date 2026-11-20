import {getSupports,linearSolve} from './supports.mjs';
import {inertiaGlobal} from '../sections/geometry.mjs';
// Exact prismatic Euler–Bernoulli elements with a full 2×2 flexural tensor.
export function solveCoupled(s,pts,qs,reactions){
 const supports=getSupports(s),nodes=[...new Set([0,s.L,...supports.map(v=>v.a)])].sort((a,b)=>a-b),n=4*nodes.length,K=Array.from({length:n},()=>Array(n).fill(0)),F=Array(n).fill(0),fixed=new Set(),es=[],p=inertiaGlobal(s.section,s.roll),k=s.E*1e-5,B=[[k*p.Iz,k*p.Iyz],[k*p.Iyz,k*p.Iy]],det=B[0][0]*B[1][1]-B[0][1]**2,C=[[B[1][1]/det,-B[0][1]/det],[-B[0][1]/det,B[0][0]/det]];
 supports.forEach(v=>{const i=4*nodes.indexOf(v.a);for(const [key,d]of [['Y',0],['RZ',1],['Z',2],['RY',3]])if(v[key])fixed.add(i+d);});
 pts.filter(v=>nodes.includes(v.a)).forEach(v=>{const i=4*nodes.indexOf(v.a);F[i]+=v.Y;F[i+2]+=v.Z;});
 for(let e=0;e<nodes.length-1;e++){
  const a=nodes[e],b=nodes[e+1],l=b-a,H=[[12,6*l,-12,6*l],[6*l,4*l*l,-6*l,2*l*l],[-12,-6*l,12,-6*l],[6*l,2*l*l,-6*l,4*l*l]],ids=[4*e,4*e+1,4*e+4,4*e+5,4*e+2,4*e+3,4*e+6,4*e+7],ke=Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>H[i%4][j%4]*B[Math.floor(i/4)][Math.floor(j/4)]/l**3)),fe=Array(8).fill(0),ps=pts.filter(v=>v.a>a&&v.a<b),zs=qs.filter(v=>v.b>a&&v.a<b).map(v=>({...v,a:Math.max(a,v.a),b:Math.min(b,v.b)}));
  const shape=t=>{const u=t/l;return [1-3*u*u+2*u**3,l*(u-2*u*u+u**3),3*u*u-2*u**3,l*(-u*u+u**3)];};
  const addLoad=(x,v,m=1)=>shape(x-a).forEach((h,j)=>{fe[j]+=h*v.Y*m;fe[j+4]+=h*v.Z*m;});
  ps.forEach(v=>addLoad(v.a,v));zs.forEach(v=>{const h=(v.b-v.a)/2,c=(v.a+v.b)/2;for(const u of [-1/Math.sqrt(3),1/Math.sqrt(3)])addLoad(c+h*u,v,h);});
  ids.forEach((i,u)=>{F[i]+=fe[u];ids.forEach((j,v)=>K[i][j]+=ke[u][v]);});es.push({a,b,ids,ke,fe,ps,zs});
 }
 const d=linearSolve(K,F,fixed,'la flexion couplée Y/Z'),R=K.map((row,i)=>row.reduce((z,v,j)=>z+v*d[j],0)-F[i]);
 supports.forEach((v,i)=>{const j=4*nodes.indexOf(v.a);Object.assign(reactions[i],{Y:v.Y?R[j]:0,Z:v.Z?R[j+2]:0,MY:v.RY?-R[j+3]:0,MZ:v.RZ?R[j+1]:0});});
 es.forEach(e=>{e.d=e.ids.map(i=>d[i]);e.g=e.ke.map((row,i)=>row.reduce((z,v,j)=>z+v*e.d[j],0)-e.fe[i]);});
 const field=(axis,x,side)=>{let i=nodes.findIndex(v=>v>=x);if(i<0)i=nodes.length-1;if(!(nodes[i]===x&&side==='right'&&i<es.length))i=Math.max(0,i-1);const e=es[i],t=x-e.a,k=4*axis,B=(a,n)=>Math.max(0,x-a)**n;
  const P=(j,n)=>e.ps.reduce((z,v)=>z+v[j?'Z':'Y']*B(v.a,n),0),Q=(j,n)=>e.zs.reduce((z,v)=>z+v[j?'Z':'Y']*(B(v.a,n)-B(v.b,n)),0),ap=e.ps.filter(v=>v.a<x||(v.a===x&&side==='right')).reduce((z,v)=>z+v[axis?'Z':'Y'],0);
  let v=e.d[k]+e.d[k+1]*t,slope=e.d[k+1];for(let j=0;j<2;j++){v+=C[axis][j]*(-e.g[4*j+1]*t*t/2+e.g[4*j]*t**3/6+P(j,3)/6+Q(j,4)/24);slope+=C[axis][j]*(-e.g[4*j+1]*t+e.g[4*j]*t*t/2+P(j,2)/2+Q(j,3)/6);}
  return {M:e.g[k+1]-e.g[k]*t-P(axis,1)-Q(axis,2)/2,V:-e.g[k]-ap-Q(axis,1),v,slope};};
 return {Y:(x,side)=>field(0,x,side),Z:(x,side)=>field(1,x,side)};
}
