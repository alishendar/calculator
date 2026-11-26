import {SheetSparseMatrix} from './sheet-sparse.mjs';
import {solveSleeveContact} from './cassette-contact.mjs?v=disque';
import {SheetBandMatrix} from './cassette-shell-band.mjs';
import {bayonet} from './cassette-drawing.mjs';
const foldedSheetCache=new Map();
const shellDot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),shellCross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function shellShapes(r,s,hx,hy){const signs=[[-1,-1],[1,-1],[1,1],[-1,1]];return signs.map(([a,b])=>({N:(1+a*r)*(1+b*s)/4,x:a*(1+b*s)/(2*hx),y:b*(1+a*r)/(2*hy)}));}
export function shellMatrices(r,s,el){if(el.coords)return mappedMatrices(r,s,el);const {e1,e2,normal,hx,hy}=el,S=shellShapes(r,s,hx,hy),M=Array.from({length:3},()=>new Float64Array(24)),B=Array.from({length:3},()=>new Float64Array(24)),T=Array.from({length:2},()=>new Float64Array(24)),drill=new Float64Array(24);
 for(let i=0;i<4;i++)for(let k=0;k<3;k++){const j=6*i+k,{N,x,y}=S[i];M[0][j]=x*e1[k];M[1][j]=y*e2[k];M[2][j]=y*e1[k]+x*e2[k];B[0][j+3]=x*e2[k];B[1][j+3]=-y*e1[k];B[2][j+3]=y*e2[k]-x*e1[k];drill[j]=.5*y*e1[k]-.5*x*e2[k];drill[j+3]=N*normal[k];}
 // MITC4 shear: interpolate shear strains evaluated at the four edge midpoints.
 for(const [axis,points]of [[0,[[0,-1,(1-s)/2],[0,1,(1+s)/2]]],[1,[[-1,0,(1-r)/2],[1,0,(1+r)/2]]]])for(const [r0,s0,f]of points){const Q=shellShapes(r0,s0,hx,hy);for(let i=0;i<4;i++)for(let k=0;k<3;k++){T[axis][6*i+k]+=f*(axis===0?Q[i].x:Q[i].y)*normal[k];T[axis][6*i+k+3]+=f*Q[i].N*(axis===0?e2[k]:-e1[k]);}}
 return {M,B,T,drill,S};}
// Natural-coordinate MITC4 tying on a planar isoparametric quad of the return (local Y,Z).
function mappedShapes(r,s,coords){
 const S=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({N:(1+a*r)*(1+b*s)/4,dr:a*(1+b*s)/4,ds:b*(1+a*r)/4}));
 let yr=0,zr=0,ys=0,zs=0;
 S.forEach(({dr,ds},i)=>{const [y,z]=coords[i];yr+=y*dr;zr+=z*dr;ys+=y*ds;zs+=z*ds;});
 const det=yr*zs-ys*zr;
 if(!(det>1e-12))throw Error('Élément inversé ou dégénéré au bord de l’entaille. Vérifie les ligaments.');
 for(const q of S){q.x=(zs*q.dr-zr*q.ds)/det;q.y=(yr*q.ds-ys*q.dr)/det;}
 return {S,yr,zr,ys,zs,det};
}
function mappedMatrices(r,s,el){
 const {S,yr,zr,ys,zs,det}=mappedShapes(r,s,el.coords);
 const rows=n=>Array.from({length:n},()=>new Float64Array(24));
 const M=rows(3),B=rows(3),T=rows(2),drill=new Float64Array(24);
 S.forEach(({N,x,y},i)=>{
  const j=6*i;M[0][j+1]=x;M[1][j+2]=y;M[2][j+1]=y;M[2][j+2]=x;
  B[0][j+5]=x;B[1][j+4]=-y;B[2][j+5]=y;B[2][j+4]=-x;
  drill[j+1]=.5*y;drill[j+2]=-.5*x;drill[j+3]=N;
 });
 const tying=el.tying??= [[0,-1],[0,1],[-1,0],[1,0]].map(([u,v])=>mappedShapes(u,v,el.coords));
 for(let k=0;k<4;k++){
  const q=tying[k],radial=k<2,f=[(1-s)/2,(1+s)/2,(1-r)/2,(1+r)/2][k];
  const dy=radial?q.yr:q.ys,dz=radial?q.zr:q.zs;
  const tx=f*(radial?zs:-zr)/det,ty=f*(radial?-ys:yr)/det;
  q.S.forEach(({N,dr,ds},i)=>{
   const j=6*i,d=radial?dr:ds;
   for(const [row,mul] of [[T[0],tx],[T[1],ty]]){
    row[j]+=mul*d;row[j+5]+=mul*N*dy;row[j+4]-=mul*N*dz;
   }
  });
 }
 return {M,B,T,drill,S,area:det};
}
function shellRCM(nodes,elements){const adj=nodes.map(()=>new Set());for(const el of elements)for(const a of el.nodes)for(const b of el.nodes)if(a!==b)adj[a].add(b);const seen=new Uint8Array(nodes.length),out=[];while(out.length<nodes.length){let root=-1;for(let i=0;i<nodes.length;i++)if(!seen[i]&&(root<0||adj[i].size<adj[root].size))root=i;const queue=[root];seen[root]=1;for(let q=0;q<queue.length;q++){const a=queue[q];out.push(a);const next=[...adj[a]].filter(b=>!seen[b]).sort((a,b)=>adj[a].size-adj[b].size);for(const b of next)if(!seen[b]){seen[b]=1;queue.push(b);}}}out.reverse();const order=new Int32Array(nodes.length);out.forEach((id,i)=>order[id]=i);return order;}
export function foldedSheetSolve({width,height,E,nu=.3,thickness,pressure,gamma=1.5,levels,nx=10,ny=12,foldDivisions=3,refineSupports=false,excludeRadius=20,returns={},corners='open',fixingDepth=.5,fixingOffsets,notchHeight,targetStep,includePointFields=true,verticalForce=0,drillFactor=.001},storage){
 const key=JSON.stringify([...arguments][0]);if(foldedSheetCache.has(key))return foldedSheetCache.get(key);
 if(![width,height,E,thickness,gamma].every(v=>Number.isFinite(v)&&v>0)||!Number.isFinite(pressure)||!(nu>-.9&&nu<.49)||!['open','joined'].includes(corners)||!(fixingDepth>=0&&fixingDepth<=1))throw Error('Tôle pliée : paramètres invalides.');
 const metric=targetStep!=null;
 if(metric){
  if(![2,5,10].includes(targetStep)||notchHeight==null)throw Error('Pas de maillage de cassette invalide.');
  nx=Math.max(4,Math.ceil(width/targetStep));
  ny=Math.max(4,Math.ceil(height/targetStep));
  if(nx*ny>420000)throw Error('Ce pas dépasse la capacité du navigateur pour cette cassette.');
 }
 if(!levels?.length||levels.some((z,i)=>!Number.isFinite(z)||z<0||z>height||(i&&z<=levels[i-1]))||![nx,ny].every(v=>Number.isInteger(v)&&v>=4&&(metric||v<=64))||!(drillFactor>0&&drillFactor<=.1))throw Error('Coque : maillage, positions de vis ou stabilisation invalides.');const ret={left:0,right:0,top:0,bottom:0,...returns};for(const v of Object.values(ret))if(!Number.isFinite(v)||v<0)throw Error('Retour de tôle invalide.');
 const depthAt=side=>fixingOffsets?.[side]??ret[side]*fixingDepth; if(['left','right'].some(side=>!Number.isFinite(depthAt(side))||depthAt(side)<0||depthAt(side)>ret[side]))throw Error('Axe hors du pli latéral.');
 const xs=Array.from({length:nx+1},(_,i)=>width*i/nx);
 const offsets=[-48,-36,-28,-24,-20,-16,-12,-8,-4,-2,2,4,6,9,12,16,20,24,32,48];
 const anchors=refineSupports?levels.flatMap(z=>offsets.map(offset=>z+offset)).filter(z=>z>0&&z<height):[];
 const detailed=notchHeight!=null,rad=bayonet.radius;
 const divisions=metric?Math.max(8,Math.ceil(2*rad/targetStep)):refineSupports?13:Math.max(3,foldDivisions);
 const seats=levels.map(z=>z-(rad-bayonet.axis/2));
 const cuts=seats.map(seat=>({seat,ledge:seat-notchHeight,base:seat-notchHeight-bayonet.entry}));
 const ticks=Array.from({length:divisions+1},(_,i)=>i*rad/divisions);
 const gridUnion=(required,optional)=>{
  const exact=[...new Set(required.map(x=>Number(x.toFixed(7))))].sort((a,b)=>a-b);
  return [...exact,...optional.filter(x=>exact.every(y=>Math.abs(x-y)>rad/divisions*.25))].sort((a,b)=>a-b)
   .filter((x,i,all)=>!i||x-all[i-1]>1e-7);
 };
 if(detailed&&(!(notchHeight>0)||cuts.some((c,i)=>c.base< -1e-7||c.seat+rad>=height-1e-7||i&&c.base<=seats[i-1]+rad+1e-7)||
   ['left','right'].some(side=>depthAt(side)<=rad+1e-7||depthAt(side)+rad>=ret[side]-1e-7)))
  throw Error('Pour calculer les bords d’entaille, conserver de la matière entre le siège et le pli, le bord supérieur et les entailles voisines.');
 const notchZ=detailed?gridUnion([0,height,...cuts.flatMap(c=>[c.base,c.ledge,...ticks.map(t=>c.seat+t)])],anchors):null;
 const base=notchZ??[0,...new Set([...levels,...anchors].filter(z=>z>0&&z<height).map(z=>Number(z.toFixed(7)))),height].sort((a,b)=>a-b);
 const zs=[base[0]];
 for(let i=1;i<base.length;i++){
  const count=Math.max(1,Math.ceil((base[i]-base[i-1])/(height/ny)));
  for(let j=1;j<=count;j++)zs.push(j===count?base[i]:base[i-1]+(base[i]-base[i-1])*j/count);
 }
 const nodes=[],lookup=new Map(),elements=[],faces={};
 const addNode=(p,name)=>{const tag=p.map(v=>v.toFixed(7)).join(',')+(p[1]>1e-7&&corners==='open'?':'+name:'');if(!lookup.has(tag)){lookup.set(tag,nodes.length);nodes.push(p);}return lookup.get(tag);};
 const returnDivisions=d=>metric?Math.max(1,Math.ceil(d/targetStep)):foldDivisions;
 const commonY=[0];
 for(const depth of Object.values(ret))if(depth>0){
  const count=returnDivisions(depth);
  for(let j=0;j<=count;j++)commonY.push(depth*j/count);
 }
 for(const side of ['left','right'])commonY.push(depthAt(side));
 const yList=(d,side)=>[...new Set((corners==='joined'?commonY:[...Array.from({length:returnDivisions(d)+1},(_,j)=>d*j/returnDivisions(d)),side?depthAt(side):d*fixingDepth]).filter(y=>y<=d+1e-8))].sort((a,b)=>a-b);
 const addFace=(name,us,vs,at)=>{const grid=vs.map(v=>us.map(u=>addNode(at(u,v),name)));faces[name]={grid,us,vs};for(let j=0;j<vs.length-1;j++)for(let i=0;i<us.length-1;i++){const ids=[grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]],p=ids.map(k=>nodes[k]),a=p[1].map((v,k)=>v-p[0][k]),b=p[3].map((v,k)=>v-p[0][k]),hx=Math.hypot(...a),hy=Math.hypot(...b),e1=a.map(v=>v/hx),e2=b.map(v=>v/hy);elements.push({name,nodes:ids,hx,hy,e1,e2,normal:shellCross(e1,e2)});}};
 const contactNodes=new Map();
 function addNotchedReturn(side){
  const axis=depthAt(side),depth=ret[side],x=side==='left'?0:width;
  const ys=gridUnion([0,depth,...ticks.flatMap(t=>[axis-t,axis+t])],yList(depth,side));
  const mapped=(y,z)=>{
   const index=cuts.findIndex((c,k)=>z>=c.seat-1e-7&&z<(cuts[k+1]?.base??height)-1e-7);
   if(index<0)return addNode([x,y,z],side);
   const {seat}=cuts[index],u=y-axis,v=Math.max(0,z-seat),dist=Math.hypot(u,v),square=Math.max(Math.abs(u),v);
   if(dist<1e-9)return addNode([x,y,z],side);
   // Pull the three square seat edges onto the semicircle, preserving the fold and the free boundaries.
   const fade=(t,end)=>Math.min(1,Math.max(0,(end-t)/(end-rad)));
   const ymax=Math.min(u<0?axis:depth-axis,2*rad);
   const zmax=Math.min((cuts[index+1]?.base??height)-seat,2*rad);
   const factor=1+(square/dist-1)*fade(Math.abs(u),ymax)*fade(v,zmax);
   const id=addNode([x,axis+u*factor,seat+v*factor],side);
   if(Math.abs(square-rad)<2e-7){
    const key=side+'|'+index;
    if(!contactNodes.has(key))contactNodes.set(key,new Set());
    contactNodes.get(key).add(id);
   }
   return id;
  };
  for(let j=1;j<zs.length;j++){
   const z=(zs[j-1]+zs[j])/2,c=cuts.find(c=>z>c.base&&z<c.seat+rad);
   for(let i=1;i<ys.length;i++){
    const y=(ys[i]+ys[i-1])/2;
    if(c&&y>axis-rad&&(z<c.ledge||y<axis+rad))continue;
    const ids=[[ys[i-1],zs[j-1]],[ys[i],zs[j-1]],[ys[i],zs[j]],[ys[i-1],zs[j]]].map(([y,z])=>mapped(y,z));
    elements.push({name:side,nodes:ids,coords:ids.map(id=>nodes[id].slice(1)),e1:[0,1,0],e2:[0,0,1],normal:[1,0,0]});
   }
  }
 }
 addFace('face',xs,zs,(x,z)=>[x,0,z]);if(ret.top)addFace('top',xs,yList(ret.top),(x,y)=>[x,y,height]);if(ret.bottom)addFace('bottom',xs,yList(ret.bottom),(x,y)=>[x,y,0]);if(detailed){addNotchedReturn('left');addNotchedReturn('right');}else if(ret.left)addFace('left',yList(ret.left,'left'),zs,(y,z)=>[0,y,z]);if(!detailed&&ret.right)addFace('right',yList(ret.right,'right'),zs,(y,z)=>[width,y,z]);
 const order=shellRCM(nodes,elements);let bw=0;for(const el of elements){el.ids=el.nodes.flatMap(id=>Array.from({length:6},(_,k)=>6*order[id]+k));bw=Math.max(bw,Math.max(...el.ids)-Math.min(...el.ids));}
 const n=nodes.length*6;if(!metric&&(n>70000||n*(bw+1)>39000000))throw Error('Maillage de coque trop grand ; réduire les divisions.');const K=metric?new SheetSparseMatrix(n):new SheetBandMatrix(n,bw),F=new Float64Array(n),G=E/(2*(1+nu)),C=[[1,nu,0],[nu,1,0],[0,0,(1-nu)/2]].map(row=>row.map(v=>v*E/(1-nu*nu))),gauss=[-1/Math.sqrt(3),1/Math.sqrt(3)],dot=(row,u)=>row.reduce((s,v,i)=>s+v*u[i],0);
 const areaWeights=new Float64Array(nodes.length);
 for(const el of elements){const ke=Array.from({length:24},()=>new Float64Array(24));for(const r of gauss)for(const s of gauss){const m=shellMatrices(r,s,el),area=m.area??el.hx*el.hy/4;if(verticalForce)el.nodes.forEach((id,i)=>{areaWeights[id]+=m.S[i].N*area;});for(let a=0;a<24;a++){if(el.name==='face'&&a%6===1)F[el.ids[a]]+=pressure*m.S[Math.floor(a/6)].N*area;for(let b=0;b<=a;b++){let v=G*thickness*drillFactor*m.drill[a]*m.drill[b];for(let i=0;i<3;i++)for(let j=0;j<3;j++)v+=C[i][j]*(thickness*m.M[i][a]*m.M[j][b]+thickness**3/12*m.B[i][a]*m.B[j][b]);for(let k=0;k<2;k++)v+=5/6*G*thickness*m.T[k][a]*m.T[k][b];ke[a][b]+=v*area;}}}for(let a=0;a<24;a++)for(let b=0;b<=a;b++)K.add(el.ids[a],el.ids[b],ke[a][b]);}
 if(!Number.isFinite(verticalForce)||verticalForce<0)throw Error('Poids propre pondéré invalide.');
 if(verticalForce){
  const totalArea=areaWeights.reduce((a,b)=>a+b,0);
  areaWeights.forEach((area,id)=>{F[6*order[id]+2]-=verticalForce*area/totalArea;});
 }
 const supports=[];
 for(const side of ['left','right'])for(const [k,z] of levels.entries()){
  const y=depthAt(side),x=side==='left'?0:width;
  const legacy=lookup.get([x,y,z].map(v=>v.toFixed(7)).join(',')+(y>1e-7&&corners==='open'?':'+side:''));
  const patch=detailed?[...(contactNodes.get(side+'|'+k)??[])]:[legacy];
  if(!patch.length||patch.some(id=>id==null))throw Error('Appui absent du maillage au siège de la douille.');
  const node=patch.reduce((best,id)=>nodes[id][2]>nodes[best][2]?id:best);
  supports.push({node,side,z,y,patch,axisPoint:{x,y,z,ux:0,w:0,uz:0}});
 }
 let U,reactions,residual;
 if(detailed){
  ({U,reactions,residual}=solveSleeveContact(K,F,supports,nodes,order,{radius:rad,pinRadius:bayonet.axis/2,E,thickness,notchHeight},storage));
  for(const r of reactions)r.forceULS=gamma*r.force;
 }else{
 const fixed=new Set(supports.flatMap(s=>s.patch.flatMap(id=>[0,1,2].map(k=>6*order[id]+k))));
 U=K.solve(F,fixed);const KU=K.multiply(U);reactions=supports.map(({patch,...s})=>{
  const [fx,force,fz]=[0,1,2].map(k=>patch.reduce((total,id)=>total+F[6*order[id]+k]-KU[6*order[id]+k],0));
  return {...s,id:6*order[s.node],fx,force,fz,forceULS:gamma*force};
 });
 residual=0;for(let i=0;i<n;i++)if(!fixed.has(i))residual=Math.max(residual,Math.abs(KU[i]-F[i]));
 }
 const samples=[[0,0],...gauss.flatMap(r=>gauss.map(s=>[r,s]))];
 if(detailed)samples.push([-1,-1],[1,-1],[1,1],[-1,1]);
 const centers=[],displayStress=Array(elements.length).fill(null);
 const foldStats=Object.entries(ret).filter(([,d])=>d>0).map(([name,depth])=>({name,depth,sigma:0,delta:0}));
 const statsByFace=new Map(foldStats.map(row=>[row.name,row]));
 const outsideAxis=p=>reactions.every(r=>Math.hypot(p.x-(r.side==='left'?0:width),p.y-r.y,p.z-r.z)>=excludeRadius);
 let stressPeak=null,sigmaPeak=0;
 for(const [elementIndex,el] of elements.entries()){const ue=el.ids.map(i=>U[i]);for(const [r,s]of samples){const m=shellMatrices(r,s,el),strain=m.M.map(row=>dot(row,ue)),curv=m.B.map(row=>dot(row,ue)),stress=C.map(row=>shellDot(row,strain)),bend=C.map(row=>shellDot(row,curv)*thickness/2),p=[0,0,0];for(let a=0;a<4;a++)for(let k=0;k<3;k++)p[k]+=m.S[a].N*nodes[el.nodes[a]][k];const top=stress.map((v,i)=>(v+bend[i])*gamma),bottom=stress.map((v,i)=>(v-bend[i])*gamma),vm=s=>Math.sqrt(s[0]**2+s[1]**2-s[0]*s[1]+3*s[2]**2),vals=vm(top)>=vm(bottom)?top:bottom,w=m.S.reduce((v,q,i)=>v+q.N*U[6*order[el.nodes[i]]+1],0);const sample={elementIndex,name:el.name,x:p[0],y:p[1],z:p[2],sx:vals[0],sz:vals[1],tau:vals[2],equivalent:Math.max(vm(top),vm(bottom)),w,center:r===0&&s===0};
   if(sample.center)centers.push(sample);
   sigmaPeak=Math.max(sigmaPeak,sample.equivalent);
   const stats=statsByFace.get(el.name);
   if(stats)stats.delta=Math.max(stats.delta,Math.abs(w));
   if(!detailed&&!outsideAxis(sample))continue;
   if(!stressPeak||sample.equivalent>stressPeak.equivalent)stressPeak=sample;
   displayStress[elementIndex]=Math.max(displayStress[elementIndex]??0,sample.equivalent);
   if(stats)stats.sigma=Math.max(stats.sigma,sample.equivalent);
  }
 }
 if(!stressPeak)throw Error('Rayon exclu trop grand pour la coque.');
 const sigma=stressPeak.equivalent,surfaceNodes=nodes.map((p,id)=>({x:p[0],y:p[1],z:p[2],ux:U[6*order[id]],w:U[6*order[id]+1],uz:U[6*order[id]+2]})),mainNodes=faces.face.grid.flat().map(id=>surfaceNodes[id]),delta=surfaceNodes.reduce((m,p)=>Math.max(m,Math.hypot(p.ux,p.w,p.uz)),0),cells=centers.filter(p=>p.name==='face').map((p,i)=>{const row=Math.floor(i/nx),col=i%nx;return {...p,x0:xs[col],x1:xs[col+1],z0:zs[row],z1:zs[row+1]};});
 const pointFields=includePointFields?{basis:'shell',thickness,gamma,C,elements:elements.map(el=>({name:el.name,coords:el.coords,hx:el.hx,hy:el.hy,e1:el.e1,e2:el.e2,normal:el.normal,points:el.nodes.map(id=>nodes[id]),ue:el.ids.map(id=>U[id])}))}:undefined;const result={pointFields,width,height,xs,zs,nodes:mainNodes,cells,sigma,sigmaPeak,stressPeak,delta,reactions,residual,forceResidual:reactions.reduce((s,r)=>s+r.force,0)-pressure*width*height,excludeRadius:detailed?0:excludeRadius,notched:detailed,largeDeflection:delta>thickness/2,method:'Coques planes assemblées · cisaillement MITC4',dofs:n,elementCount:elements.length,surfaceNodes,shellFields:centers,surfaceElements:elements.map((el,i)=>({name:el.name,nodes:el.nodes,displayStress:displayStress[i]})),foldStats,corners,membrane:true};if(!includePointFields)return result;if(foldedSheetCache.size>8)foldedSheetCache.clear();foldedSheetCache.set(key,result);return result;
}
