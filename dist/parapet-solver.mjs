import {SheetSparseMatrix} from './sheet-sparse.mjs';
import {condenseSleeves} from './cassette-condensation.mjs?v=disque';
import {shellMatrices} from './cassette-shell.mjs';
import {SheetBandMatrix} from './cassette-shell-band.mjs?v=facteur-en-place';

export const parapetMaterials={
 'EN AW-5005':[70000,.3,2700],'EN AW-5754':[70000,.3,2700],'EN AW-6082':[70000,.3,2700],
 S235:[210000,.3,7850],S355:[210000,.3,7850],'Inox 1.4301':[200000,.3,7900],'Inox 1.4404':[200000,.3,8000]
};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const parapetMeshes={standard:{label:'Standard',step:45},fine:{label:'Fin',step:32},high:{label:'Très fin',step:22},ultra:{label:'Ultra-fin',step:15},mm10:{label:'10 mm',step:10},mm5:{label:'5 mm',step:5},mm2:{label:'2 mm',step:2}};
const meshStep=.5;
const round=x=>Number(x.toFixed(7));

export function parapetContactBands(anchor,rows,length){
 if(!anchor)return [];
 if((anchor.mode??'continuous')==='continuous')return [[0,length]];
 if(anchor.mode!=='local')throw Error('Choisis le type d’appui dans le pli.');
 const size=Number(anchor.length);
 if(!Number.isFinite(size)||size<=0)throw Error('Indique la longueur de chaque appui ponctuel en mm.');
 if(!rows.length)throw Error('Ajoute une rangée de vis pour positionner l’appui ponctuel.');
 const bands=[];
 for(const [i,axis] of rows.entries()){
  if(i&&axis<=rows[i-1])throw Error('Les axes des rangées doivent être distincts et croissants.');
  const start=round(axis-size/2),end=round(axis+size/2);
  if(!Number.isFinite(axis)||start<0||end>round(length))
   throw Error('L’appui centré sur la rangée '+(i+1)+' dépasse le bord. Ajuste sa longueur ou la position de la rangée.');
  if(end<=start)throw Error('La longueur de contact est inférieure à la précision du maillage.');
  const last=bands.at(-1);
  if(last&&start<=last[1])last[1]=Math.max(last[1],end);
  else bands.push([start,end]);
 }
 return bands;
}

function stations(length,axes,coarse,boundaries=[]){
 const mandatory=[...new Set([0,length,...boundaries,...axes.flatMap(x=>[x-2,x-meshStep,x,x+meshStep,x+2])].filter(x=>x>=0&&x<=length).map(round))].sort((a,b)=>a-b);
 return mandatory.flatMap((x,i)=>{
  if(i===0)return [x];
  const start=mandatory[i-1],n=Math.ceil((x-start)/coarse);
  return Array.from({length:n},(_,j)=>round(start+(x-start)*(j+1)/n));
 });
}

export function solveParapet({segments,length,rows,thickness,material,gravity,wind,anchor,meshPreset='standard'},storage){
 const [E,nu,rho]=parapetMaterials[material]??[];
 if(!E||![length,thickness].every(v=>Number.isFinite(v)&&v>0)||!Number.isFinite(gravity)||gravity<0||!Number.isFinite(wind))
  throw Error('Vérifie la tôle et les coefficients du cas.');
 if(!rows.length||!segments.some(s=>s.axes.length))throw Error('Définis au moins une rangée de vis et vérifie la stabilité de la tôle.');
 if(rows.length>30||segments.some(s=>s.axes.length>24))throw Error('Trop de fixations pour le solveur interactif.');
 const coarse=(parapetMeshes[meshPreset]??parapetMeshes.standard).step;
 const profile=[],bands=[],fixings=[];
 for(const segment of segments){
  const {a,b,axes,face}=segment;
  const size=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(size<1e-7)continue;
  const direction=b.map((v,i)=>(v-a[i])/size);
  const grid=stations(size,axes,coarse);
  const base=profile.length?profile.length-1:0;
  grid.forEach((x,i)=>{
   if(i||!profile.length)profile.push(a.map((v,k)=>v+x*direction[k]));
   if(i)bands.push({size:x-grid[i-1],direction,face});
  });
  axes.forEach(x=>fixings.push({edge:base+grid.indexOf(round(x)),face,axis:segment.reverse?size-x:x,direction}));
 }
 const contactBands=parapetContactBands(anchor,rows,length);
 const depths=stations(length,rows,coarse,contactBands.flat()),np=profile.length,nd=depths.length;
 const dof=(i,j)=>6*(np<nd?j*np+i:i*nd+j);
 const node=(i,j)=>i*nd+j;
 const n=6*np*nd,bw=6*(Math.min(np,nd)+1)+5;
 const sparse=coarse<=10;
 if(sparse&&np*nd>420000)throw Error('Ce pas dépasse la capacité du navigateur pour cette tôle.');
 if(!sparse&&n*(bw+1)>60e6)throw Error('Le maillage dépasse la capacité du solveur interactif. Réduis le nombre de rangées ou la longueur.');
 const K=sparse?new SheetSparseMatrix(n):new SheetBandMatrix(n,bw),F=new Float64Array(n),elements=[];
 const G=E/(2*(1+nu)),C=[[1,nu,0],[nu,1,0],[0,0,(1-nu)/2]].map(row=>row.map(x=>x*E/(1-nu**2)));
 const gauss=[-1/Math.sqrt(3),1/Math.sqrt(3)],dead=rho*thickness*9.80665e-9*gravity;
 let developed=0;
 for(let i=0;i<np-1;i++){
  const {size,direction:[x,y],face}=bands[i];
  developed+=size;
  for(let j=0;j<nd-1;j++){
   const starts=[dof(i,j),dof(i+1,j),dof(i+1,j+1),dof(i,j+1)];
   const ids=starts.flatMap(start=>Array.from({length:6},(_,k)=>start+k));
   const hy=depths[j+1]-depths[j],normal=[y,0,x];
   const el={ids,starts,nodes:[node(i,j),node(i+1,j),node(i+1,j+1),node(i,j+1)],hx:size,hy,e1:[x,0,-y],e2:[0,1,0],normal};
   elements.push(el);
   const area=size*hy/4, suction=face? -wind/1000:0;
   const ke=Array.from({length:24},()=>new Float64Array(24));
   for(const r of gauss)for(const s of gauss){
    const {M,B,T,drill,S}=shellMatrices(r,s,el);
    for(let a=0;a<24;a++){
     if(a%6<3)F[ids[a]]+=S[Math.floor(a/6)].N*area*(suction*normal[a%6]-(a%6===2?dead:0));
     for(let b=0;b<=a;b++){
      let value=G*thickness*.001*drill[a]*drill[b];
      for(let k=0;k<3;k++)for(let l=0;l<3;l++)
       value+=C[k][l]*(thickness*M[k][a]*M[l][b]+thickness**3/12*B[k][a]*B[l][b]);
      for(let k=0;k<2;k++)value+=5/6*G*thickness*T[k][a]*T[k][b];
      ke[a][b]+=value*area;
     }
    }
   }
   for(let a=0;a<24;a++)for(let b=0;b<=a;b++)K.add(ids[a],ids[b],ke[a][b]);
  }
 }
 const screws=fixings.flatMap(f=>rows.map((z,j)=>({...f,row:j+1,node:node(f.edge,depths.indexOf(round(z))),start:dof(f.edge,depths.indexOf(round(z)))})));
 if(new Set(screws.map(s=>s.start)).size!==screws.length)throw Error('Plusieurs vis occupent le même nœud au pli.');
 const fixed=new Set(screws.flatMap(s=>[s.start,s.start+1,s.start+2]));
 const anchors=[];
 if(anchor){
  const edge=profile.findIndex(p=>Math.hypot(p[0]-anchor.point[0],p[1]-anchor.point[1])<1e-6);
  if(edge<0)throw Error('Le contact de la goutte pendante est absent du maillage.');
  for(let j=0;j<nd;j++){
   if(!contactBands.some(([lo,hi])=>depths[j]>=round(lo)&&depths[j]<=round(hi)))continue;
   const start=dof(edge,j),normal=anchor.normal,stiffness=100*E*thickness;
   anchors.push({start,normal,stiffness});
   for(let a=0;a<3;a++)for(let b=0;b<=a;b++)K.add(start+a,start+b,stiffness*normal[a]*normal[b]);
  }
 }
 const reactionRows=sparse?null:new Map([...fixed].map(i=>{
  const entries=[];
  for(let j=Math.max(0,i-bw);j<=Math.min(n-1,i+bw);j++){
   const stiffness=K.rows[Math.max(i,j)][Math.abs(i-j)];
   if(stiffness)entries.push([j,stiffness]);
  }
  return [i,entries];
 }));
 let u,internal;
 if(sparse){
  const coordinates=profile.flatMap((point,i)=>depths.map((depth,j)=>[i,j,0]));
  const order=Int32Array.from(coordinates,(_,id)=>dof(Math.floor(id/nd),id%nd)/6);
  u=condenseSleeves(K,F,[],fixed,coordinates,order,storage).recover([]);
  internal=K.multiply(u);
 }else u=K.solveInPlace(F,fixed);
 const reactionAt=i=>sparse?internal[i]-F[i]:reactionRows.get(i).reduce((sum,[j,value])=>sum+value*u[j],-F[i]);
 const reactions=screws.map(({start,direction,...s})=>{
  const force=Array.from({length:3},(_,i)=>reactionAt(start+i));
  const axial=dot(force,[-direction[1],0,-direction[0]]);
  return {...s,force,axial,shear:Math.sqrt(Math.max(0,dot(force,force)-axial**2)),magnitude:Math.hypot(...force)};
 }).sort((a,b)=>b.magnitude-a.magnitude);
 const support=anchors.reduce((sum,{start,normal,stiffness})=>{
  const reaction=-stiffness*dot(normal,u.slice(start,start+3));
  return sum.map((v,k)=>v+reaction*normal[k]);
 },[0,0,0]);
 const balance=support.map((v,k)=>v+reactions.reduce((s,r)=>s+r.force[k],0));
 let delta=0,stress=0;
 const ranges=Array.from({length:3},()=>({min:0,max:0}));
 for(let i=0;i<np;i++)for(let j=0;j<nd;j++){
  const start=dof(i,j);
  delta=Math.max(delta,Math.hypot(u[start],u[start+1],u[start+2]));
  for(let k=0;k<3;k++){
   balance[k]+=F[start+k];
   ranges[k].min=Math.min(ranges[k].min,u[start+k]);
   ranges[k].max=Math.max(ranges[k].max,u[start+k]);
  }
 }
 const shellFields=elements.map(el=>{
  const {M,B}=shellMatrices(0,0,el),ue=el.ids.map(id=>u[id]);
  let equivalent=0;
  for(const face of [-1,1]){
   const strain=M.map((r,i)=>dot(r,ue)+face*thickness/2*dot(B[i],ue));
   const [x,y,t]=C.map(r=>dot(r,strain));
   equivalent=Math.max(equivalent,Math.sqrt(x*x+y*y-x*y+3*t*t));
  }
  stress=Math.max(stress,equivalent);
  const components=[0,1,2].map(k=>el.starts.reduce((sum,start)=>sum+u[start+k]/4,0));
  return {equivalent,displacement:Math.hypot(...components),components};
 });
 const minX=Math.min(...profile.map(p=>p[0])),maxX=Math.max(...profile.map(p=>p[0]));
 const minY=Math.min(...profile.map(p=>p[1])),maxY=Math.max(...profile.map(p=>p[1]));
 const shell={width:maxX-minX,height:maxY-minY,extent:Math.hypot(maxX-minX,maxY-minY,length),sigma:stress,
  surfaceNodes:profile.flatMap(([x,y],i)=>depths.map((depth,j)=>{
   const start=dof(i,j);
   return {x:x-minX,y:depth-length/2,z:maxY-y,ux:u[start],w:u[start+1],uz:u[start+2]};
  })),
  surfaceElements:elements.map(({nodes})=>{
   const i=Math.floor(nodes[0]/nd),j=nodes[0]%nd;
   // Bits follow the four sides of the quad. Subdivisions of the curved drip are smooth.
   const edges=(j===0?1:0)|(i===np-2||bands[i].face!==bands[i+1].face?2:0)|
    (j===nd-2?4:0)|(i===0||bands[i].face!==bands[i-1].face?8:0);
   return edges?{nodes,edges}:{nodes};
  }),shellFields,
  reactions:reactions.map(r=>({node:r.node,label:r.face+' · rangée '+r.row+' · '+Number(r.axis.toFixed(2))+' mm'}))};
 const surfaceLoads=segments.filter(segment=>segment.face).flatMap(({a,b,face})=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],size=Math.hypot(dx,dy);
  if(!size)return [];
  const point=(along,depth)=>({x:a[0]+dx*along-minX,y:length*(depth-.5),z:maxY-a[1]-dy*along,ux:0,w:0,uz:0});
  const windDirection=[-Math.sign(wind)*dy/size,0,-Math.sign(wind)*dx/size];
  return [
   ...(!wind?[]:[.25,.75].map(depth=>({point:point(.5,depth),direction:windDirection,kind:'wind',face,value:wind}))),
   ...(!dead?[]:[{point:point(.5,.5),direction:[0,0,-1],kind:'gravity',face,value:dead*1000}])
  ];
 });
 return {reactions,support,balance,delta,ranges,stress,shell,surfaceLoads,elementCount:elements.length,mass:developed*length*thickness*rho/1e9};
}
