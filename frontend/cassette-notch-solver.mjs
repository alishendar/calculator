import {SheetBandMatrix} from './cassette-shell-band.mjs';
import {bayonet} from './cassette-drawing.mjs';

export const notchMeshStep=.5;

// Local plane-stress model of the folded return. Forces are applied as prescribed
// tractions. The fold line and cut ends of the submodel are held fixed.
export function solveNotch({depth,axisDepth,height,thickness,E,nu,fx,fz,lower,upper,step=notchMeshStep}){
 const {radius,axis,entry}=bayonet;
 const seat=-(radius-axis/2),ledge=seat-height,base=ledge-entry,crown=seat+radius;
 if(!(axisDepth>radius&&depth>axisDepth+radius&&lower<base&&upper>crown&&thickness>0&&E>0&&Math.abs(nu)<.5&&step>0))return null;
 const levels=[lower];
 function addLevels(to,spacing,arc=false){
  const from=levels.at(-1);
  if(to<=from)return;
  const count=Math.ceil((arc?radius*Math.PI/2:to-from)/spacing);
  for(let j=1;j<=count;j++)levels.push(j===count?to:
   arc?seat+radius*Math.sin(j/count*Math.PI/2):from+(to-from)*j/count);
 }
 addLevels(Math.max(lower,base-5),step*4);
 for(const to of [base,ledge,seat])addLevels(to,step);
 addLevels(crown,step,true);
 addLevels(Math.min(upper,crown+5),step);
 addLevels(upper,step*4);
 // Keep 0.5 mm next to the seat and the slot; grade out towards the fold and free edge.
 function fractions(length,refineAtStart){
  const fine=Math.min(length,8),coarse=length-fine;
  const n=Math.ceil(fine/step),m=Math.ceil(coarse/(step*4));
  const offsets=[0,...Array.from({length:n},(_,i)=>fine*(i+1)/n),
   ...Array.from({length:m},(_,i)=>fine+coarse*(i+1)/m)].map(x=>x/length);
  return refineAtStart?offsets:offsets.reverse().map(x=>1-x);
 }
 const rows=[fractions(axisDepth,false),fractions(2*radius,true),fractions(depth-axisDepth,true)];
 const centerCount=Math.ceil(2*radius/step);
 rows[1]=Array.from({length:centerCount+1},(_,i)=>i/centerCount);
 if(levels.length*rows.reduce((sum,row)=>sum+row.length,0)>23000)throw Error('Maillage local trop grand.');
 const nodes=[],triangles=[],lookup=new Map();
 function node(x,z){
  const key=x.toFixed(8)+'|'+z.toFixed(8);
  if(!lookup.has(key)){lookup.set(key,nodes.length);nodes.push([x,z]);}
  return lookup.get(key);
 }
 function triangle(ids){
  if(new Set(ids).size!==3)return;
  const [[x0,y0],[x1,y1],[x2,y2]]=ids.map(i=>nodes[i]);
  const twice=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);
  if(twice<1e-10)return;
  const bx=[y1-y2,y2-y0,y0-y1].map(v=>v/twice);
  const by=[x2-x1,x0-x2,x1-x0].map(v=>v/twice);
  triangles.push({ids,bx,by,area:twice/2});
 }
 const contacts=[[],[]];
 for(let row=0;row<levels.length-1;row++){
  const z0=levels[row],z1=levels[row+1];
  const bounds=z=>{
   const half=z<seat?radius:z>crown?Math.min(radius,z-crown):Math.sqrt(Math.max(0,radius**2-(z-seat)**2));
   return [0,axisDepth-half,axisDepth+half,depth];
  };
  // Allocate nodes in row order, including only nodes used in the material.
  const active=[true,z1<=base||z0>=crown,z1<=base||z0>=ledge];
  const grid=(z,limits)=>rows.map((fractions,i)=>active[i]?fractions.map(t=>node(limits[i]+(limits[i+1]-limits[i])*t,z)):null);
  const a=grid(z0,bounds(z0)),b=grid(z1,bounds(z1));
  for(let i=0;i<3;i++)if(active[i])for(let j=0;j<rows[i].length-1;j++){
   triangle([a[i][j],a[i][j+1],b[i][j+1]]);
   triangle([a[i][j],b[i][j+1],b[i][j]]);
  }
  if(z0>=seat&&z1<=crown){
   const mid=(z0+z1)/2,vertical=(mid-seat)/radius,horizontal=Math.sqrt(1-vertical**2);
   const left=[a[0].at(-1),b[0].at(-1)],right=[a[2][0],b[2][0]];
   const length=Math.hypot(...nodes[left[0]].map((v,i)=>v-nodes[left[1]][i]));
   contacts[0].push({ids:fx<0?left:right,weight:length*horizontal});
   contacts[1].push({ids:left,weight:length*vertical},{ids:right,weight:length*vertical});
  }
 }
 const band=Math.max(...triangles.map(t=>2*(Math.max(...t.ids)-Math.min(...t.ids))+1));
 const size=2*nodes.length,K=new SheetBandMatrix(size,band),F=new Float64Array(size),fixed=new Set();
 const modulus=E/(1-nu**2),shear=E/(2*(1+nu));
 for(const {ids,bx,by,area} of triangles){
  const strains=ids.flatMap((_,i)=>[[bx[i],0,by[i]],[0,by[i],bx[i]]]);
  const dofs=ids.flatMap(id=>[2*id,2*id+1]);
  for(let i=0;i<6;i++)for(let j=0;j<=i;j++){
   const [a,b,c]=strains[i],[d,e,f]=strains[j];
   K.add(dofs[i],dofs[j],area*thickness*(modulus*(a*d+b*e+nu*(a*e+b*d))+shear*c*f));
  }
 }
 nodes.forEach(([x,z],i)=>{if(x===0||z===lower||z===upper){fixed.add(2*i);fixed.add(2*i+1);}});
 [fx,fz].forEach((force,direction)=>{
  const edges=contacts[direction],sum=edges.reduce((total,edge)=>total+edge.weight,0);
  for(const edge of edges)for(const id of edge.ids)F[2*id+direction]+=force*edge.weight/(2*sum);
 });
 const u=K.solve(F,fixed),internal=K.multiply(u);
 const cells=triangles.map(({ids,bx,by})=>{
  let ex=0,ey=0,gxy=0;
  ids.forEach((id,i)=>{ex+=bx[i]*u[2*id];ey+=by[i]*u[2*id+1];gxy+=by[i]*u[2*id]+bx[i]*u[2*id+1];});
  const sx=modulus*(ex+nu*ey),sy=modulus*(ey+nu*ex),tau=shear*gxy;
  return {points:ids.map(id=>nodes[id]),equivalent:Math.sqrt(sx*sx-sx*sy+sy*sy+3*tau*tau),tension:(sx+sy)/2+Math.hypot((sx-sy)/2,tau)};
 });
 const residual=[fx,fz].map((force,direction)=>force+internal.reduce((sum,v,i)=>sum+(i%2===direction&&fixed.has(i)?v:0),0));
 return {cells,residual,step};
}
