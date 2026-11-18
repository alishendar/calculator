(function(root){
const EPS=1e-7;
const range=(L,s)=>{const a=[];for(let i=0;i*s<L-EPS;i++)a.push(i*s);a.push(L);return a;};
function pointBeam(L,loads){const RA=loads.reduce((a,p)=>a+p.p*(L-p.x)/L,0),RB=loads.reduce((a,p)=>a+p.p*p.x/L,0);const at=x=>RA*x-loads.reduce((a,p)=>a+p.p*Math.max(0,x-p.x),0);let peak={value:0,x:0};for(const x of [0,L,...loads.map(p=>p.x)])if(Math.abs(at(x))>Math.abs(peak.value))peak={value:at(x),x};return{L,loads,RA,RB,at,peak};}
// Euler–Bernoulli, EI constant normalisé. Deux ddl par nœud, déplacement bloqué sur les appuis, rotations libres.
function beam(L,supports,points=[],q=0){
 if(supports.length<2)throw Error('Profil instable : moins de deux appuis transversaux.');
 const nodes=[0,L,...supports,...points.map(p=>p.x)].sort((a,b)=>a-b).filter((p,i,a)=>i===0||p-a[i-1]>EPS);
 const nodeAt=x=>{let i=nodes.findIndex(p=>Math.abs(x-p)<EPS*2);if(i<0)throw Error('Nœud de calcul introuvable.');return i;};
 const fixed=new Set(supports.map(x=>nodeAt(x)*2)),map=[],free=[];for(let i=0;i<nodes.length*2;i++){map[i]=fixed.has(i)?-1:free.length;if(!fixed.has(i))free.push(i);}
 const N=free.length,BW=3,K=Array.from({length:N},()=>new Float64Array(BW+1)),F=new Float64Array(nodes.length*2),elements=[];
 for(let i=0;i<nodes.length-1;i++){
  const h=nodes[i+1]-nodes[i];if(h<L*1e-7)throw Error('Deux nœuds sont trop proches : ajustez légèrement l’entraxe ou la position du raccord.');
  const k=[[12/h**3,6/h**2,-12/h**3,6/h**2],[6/h**2,4/h,-6/h**2,2/h],[-12/h**3,-6/h**2,12/h**3,-6/h**2],[6/h**2,2/h,-6/h**2,4/h]];
  const dofs=[i*2,i*2+1,i*2+2,i*2+3],f=[q*h/2,q*h*h/12,q*h/2,-q*h*h/12];
  for(let a=0;a<4;a++){F[dofs[a]]+=f[a];for(let b=0;b<4;b++){const ia=map[dofs[a]],ib=map[dofs[b]];if(ia>=0&&ib>=0&&ia>=ib)K[ia][ia-ib]+=k[a][b];}}
  elements.push({x:nodes[i],h,k,dofs,f});
 }
 for(const p of points)F[nodeAt(p.x)*2]+=p.p;
 // Cholesky par bande : la matrice de poutre reste de demi-largeur 3 après suppression des ddl bloqués.
 const C=K.map(a=>Float64Array.from(a)),diag=new Float64Array(N);
 for(let i=0;i<N;i++)for(let j=Math.max(0,i-BW);j<=i;j++){
  let a=C[i][i-j];for(let k=Math.max(0,i-BW,j-BW);k<j;k++)a-=C[i][i-k]*C[j][j-k];
  if(i===j){if(!(a>0))throw Error('Matrice de poutre singulière ou mal conditionnée.');C[i][0]=Math.sqrt(a);diag[i]=C[i][0];}else C[i][i-j]=a/diag[j];
 }
 const u=new Float64Array(N);for(let i=0;i<N;i++){let a=F[free[i]];for(let j=Math.max(0,i-BW);j<i;j++)a-=C[i][i-j]*u[j];u[i]=a/diag[i];}
 for(let i=N-1;i>=0;i--){let a=u[i];for(let j=i+1;j<=Math.min(N-1,i+BW);j++)a-=C[j][j-i]*u[j];u[i]=a/diag[i];}
 const displacements=Array.from({length:nodes.length*2},(_,i)=>map[i]<0?0:u[map[i]]),internal=new Float64Array(nodes.length*2),candidates=[0,L];
 for(const el of elements){const end=el.k.map((row,a)=>row.reduce((s,val,b)=>s+val*displacements[el.dofs[b]],0)-el.f[a]);el.M0=end[1];el.V0=-end[0];el.q=q;el.wCoeffs=[displacements[el.dofs[0]],displacements[el.dofs[1]],-el.M0/2,-el.V0/6,q/24];el.dofs.forEach((d,a)=>internal[d]+=end[a]);candidates.push(el.x,el.x+el.h);if(Math.abs(q)>1e-14){const x=el.V0/q;if(x>0&&x<el.h)candidates.push(el.x+x);}}
 const reactions=supports.map(x=>{const i=nodeAt(x);const applied=points.filter(p=>Math.abs(p.x-x)<EPS*2).reduce((a,p)=>a+p.p,0);return{x,p:-internal[i*2]+applied};});
 const at=x=>{const el=elements.find(e=>x>=e.x-EPS&&x<=e.x+e.h+EPS)||elements[elements.length-1],t=Math.max(0,Math.min(el.h,x-el.x));return el.M0+el.V0*t-q*t*t/2;};
 const shear=(x,side='right')=>{const el=(side==='left'?elements.find(e=>x>e.x+EPS&&x<=e.x+e.h+EPS):elements.find(e=>x>=e.x-EPS&&x<e.x+e.h-EPS))||(x<=EPS?elements[0]:elements[elements.length-1]);const t=Math.max(0,Math.min(el.h,x-el.x));return el.V0-q*t;};
 const displacement=x=>{const el=elements.find(e=>x>=e.x-EPS&&x<=e.x+e.h+EPS)||elements.at(-1),t=Math.max(0,Math.min(el.h,x-el.x));return el.wCoeffs.reduceRight((a,c)=>a*t+c,0);};
 return{L,supports,reactions,at,shear,displacement,candidates,elements,points:points.map(p=>({...p})),q};
}
// Valeurs exactes aux interfaces : les deux limites sont conservées pour les sauts de cisaillement.
function diagram(beam,kind,factor=1){const points=[];for(const e of beam.elements){let xs=kind==='V'?[0,e.h]:[0,e.h];if(kind==='M'&&Math.abs(e.q)>1e-14){const x=e.V0/e.q;if(x>0&&x<e.h)xs.push(x);}xs.sort((a,b)=>a-b);for(const t of xs){const value=factor*(kind==='V'?e.V0-e.q*t:e.M0+e.V0*t-e.q*t*t/2);points.push({x:e.x+t,value:Math.abs(value)<1e-10?0:value});}}let min=points[0],max=points[0];for(const p of points){if(p.value<min.value)min=p;if(p.value>max.value)max=p;}return{points,min,max};}
// Tolérance d’affichage seule : conserve les vrais résultats de calcul et n’amplifie jamais un résidu flottant.
function plotData(data,reference=1){const tolerance=1e-10*Math.max(1,Math.abs(reference)),zero=Math.max(Math.abs(data.min.value),Math.abs(data.max.value))<=tolerance;return zero?{...data,points:data.points.map(p=>({...p,value:0})),min:{...data.min,value:0},max:{...data.max,value:0},zero,tolerance}:{...data,zero,tolerance};}
// Barre verticale : point fixe supérieur OU tous les appuis porteurs, EA constant et sans déplacement imposé.
function axialBar(L,supports,points=[],q=0,mode='top'){
 if(!['top','all'].includes(mode))throw Error('Choisissez une reprise verticale en tête ou sur toutes les connexions.');
 const total=q*L+points.reduce((a,p)=>a+p.p,0),fixed=mode==='top'?supports.at(-1):supports[0],fixedSupports=mode==='top'?[fixed]:[...supports],reactions=supports.map(x=>({x,p:0}));
 if(mode==='top')reactions.at(-1).p=total;
 else{
  const share=(x,p)=>{if(x<=supports[0]+EPS){reactions[0].p+=p;return;}if(x>=supports.at(-1)-EPS){reactions.at(-1).p+=p;return;}const j=supports.findIndex(a=>a>=x),a=supports[j-1],b=supports[j];reactions[j-1].p+=p*(b-x)/(b-a);reactions[j].p+=p*(x-a)/(b-a);};
  for(const p of points)share(p.x,p.p);
  reactions[0].p+=q*supports[0];reactions.at(-1).p+=q*(L-supports.at(-1));
  for(let j=1;j<supports.length;j++){const half=q*(supports[j]-supports[j-1])/2;reactions[j-1].p+=half;reactions[j].p+=half;}
 }
 const at=(x,side='right')=>{const passed=a=>a<x-EPS/10||(Math.abs(a-x)<EPS/10&&side==='right');return q*x+points.filter(p=>passed(p.x)).reduce((a,p)=>a+p.p,0)-reactions.filter(p=>passed(p.x)).reduce((a,p)=>a+p.p,0);};
 const primitive=x=>q*x*x/2+points.reduce((a,p)=>a+p.p*Math.max(0,x-p.x),0)-reactions.reduce((a,p)=>a+p.p*Math.max(0,x-p.x),0);
 return{L,supports,points,q,reactions,fixed,fixedSupports,mode,at,primitive};
}
function consoleDemand(c,lever){return Math.hypot(c.Nx,c.Vy,c.Vz,c.My/lever,c.Mz/lever);}
function layout(L,len,supports,first=0,joint='free'){
 if(first<0||first>len+EPS)throw Error('La première pièce doit être comprise entre 0 et la longueur de fabrication.');
 const positions=[];for(let p=first>EPS?first:len;p<L-EPS;p+=len){if(positions.length>500)throw Error('Plus de 500 raccords sur une ligne.');positions.push({s:p,onSupport:supports.some(a=>Math.abs(a-p)<EPS*2)});}
 const ends=[0,...positions.map(p=>p.s),L],pieces=ends.slice(0,-1).map((a,i)=>({id:i,a,b:ends[i+1],L:ends[i+1]-a,supports:supports.filter(s=>s>=a-EPS&&s<=ends[i+1]+EPS)}));
 const analysisPieces=joint==='continuous'?[{id:0,a:0,b:L,L,supports}]:pieces;
 return{L,len,first,joint,positions,pieces,analysisPieces,off:positions.filter(p=>!p.onSupport).length,issues:analysisPieces.filter(p=>p.supports.length<2)};
}
function calculate(v){
 const hasF2=v.hasF2!==false&&v.layers!=='one';
 if(v.verticalMode!==undefined&&!['top','all'].includes(v.verticalMode))throw Error('Mode de reprise verticale non valide.');
 for(const k of ['sx','sy','nx','nz','e1','len1','g','w','gg','gw','gap','d1','t1','h','bolts','pitch',...(hasF2?['e2','len2','d2','t2']:[])])if(!Number.isFinite(v[k]))throw Error('Veuillez compléter les paramètres numériques.');
 for(const k of ['sx','sy','e1','len1','d1','t1','h',...(hasF2?['e2','len2','d2','t2']:[])])if(v[k]<=0)throw Error('Les dimensions doivent être strictement positives.');
 if(v.g<0||v.w<0||v.gg<0||v.gw<0||v.gap<0)throw Error('Charges, multiplicateurs et déports doivent être positifs ou nuls.');
 for(const k of ['nx','nz'])if(!Number.isInteger(v[k])||v[k]<1||v[k]>12)throw Error('Choisissez 1 à 12 trames par direction.');
 if(!Number.isInteger(v.bolts)||v.bolts<1||v.bolts>8)throw Error('Choisissez 1 à 8 vis dans une rangée verticale.');
 if(v.bolts>1&&(v.pitch<=0||(v.bolts-1)*v.pitch>=v.h))throw Error('La console doit dépasser la hauteur de la rangée de vis : (n − 1) × entraxe.');
 if(hasF2&&v.o1===v.o2)throw Error('Le modèle nécessite des filières croisées. Deux filières parallèles exigent une autre disposition d’appuis.');
 if(Math.abs(v.e1-(v.o1==='H'?v.sy:v.sx))>EPS)throw Error('Les lignes F1 doivent être alignées sur les consoles.');
 const W=v.nx*v.sx,H=v.nz*v.sy,A=W*H,g=(v.gu==='kg'?v.g*9.80665/1000:v.g)*v.gg,qx=v.seismic?v.seismic.sign*v.seismic.force/A:(v.wind==='suction'?1:-1)*v.w*v.gw,e=(v.gap+v.d1+(hasF2?v.d2:0))/1000;
 const along=v.o1==='H'?W:H,across=v.o1==='H'?H:W,cpos=range(along,v.o1==='H'?v.sx:v.sy),f1pos=range(across,v.e1),f2pos=hasF2?range(along,v.e2):[];
 if(f2pos.length>150)throw Error('Plus de 150 lignes F2 : réduisez le nombre de trames ou augmentez l’entraxe.');
 const f2width=f2pos.map((p,i)=>(i===f2pos.length-1?p:(p+f2pos[i+1])/2)-(i===0?0:(p+f2pos[i-1])/2));
 const consoles=f1pos.flatMap((t,j)=>cpos.map((s,i)=>({id:j*cpos.length+i,j,i,y:v.o1==='H'?t:s,z:v.o1==='H'?s:t,Nx:0,Vy:0,Vz:0,My:0,Mz:0}))),joints=[],spans=[[],[]];
 const splices=[layout(along,v.len1,cpos,v.first1||0,v.joint1||'free'),...(hasF2?[layout(across,v.len2,f1pos,v.first2||0,v.joint2||'free')]:[])];
 const issues=splices.flatMap((sp,i)=>sp.issues.map(p=>`F${i+1} · pièce ${p.id+1} (${Math.round(p.a*1000)}–${Math.round(p.b*1000)} mm) : ${p.supports.length} appui(s). Au moins deux appuis transversaux sont nécessaires.`));
 const result={hasF2,W,H,A,g,qx,e,cpos,f1pos,f2pos,f2width,consoles,joints,splices,valid:issues.length===0,issues};
 if(issues.length)return{...result,critical:consoles[0],railResults:[]};
 const jointGrid=f1pos.map(()=>f2pos.map(()=>({Nx:0,G:0})));
 const indexAt=(array,x)=>array.findIndex(s=>Math.abs(s-x)<EPS*2);
 // Une F2 est continue sur tous les appuis de chaque pièce. Les raccords libres séparent les pièces.
 for(let k=0;k<f2pos.length;k++)for(const pc of splices[1].analysisPieces){
  const supports=pc.supports.map(s=>s-pc.a),bw=beam(pc.L,supports,[],qx*f2width[k]),bg=beam(pc.L,supports,[],v.o2==='H'?g*f2width[k]:0);
  bw.reactions.forEach(a=>jointGrid[indexAt(f1pos,a.x+pc.a)][k].Nx+=a.p);
  if(v.o2==='H')bg.reactions.forEach(a=>jointGrid[indexAt(f1pos,a.x+pc.a)][k].G+=a.p);
  else axialBar(pc.L,supports,[],g*f2width[k],v.verticalMode).reactions.forEach(a=>jointGrid[indexAt(f1pos,a.x+pc.a)][k].G+=a.p);
  spans[1].push({rail:k,span:pc.id,L:pc.L,start:pc.a,orientation:v.o2,windBeam:bw,gravityBeam:bg,axialQ:v.o2==='V'?g*f2width[k]:0,axialPoints:[],axialModel:v.o2==='V'?axialBar(pc.L,supports,[],g*f2width[k],v.verticalMode):null,label:`F2.${k+1} / ${splices[1].joint==='continuous'?'ligne continue':'pièce '+(pc.id+1)}`});
 }
 // Charges de F2 vers F1, puis vers les consoles ; toutes les réactions peuvent être signées.
 for(let j=0;j<f1pos.length;j++){
  if(!hasF2){
   const lo=j===0?0:(f1pos[j-1]+f1pos[j])/2,hi=j===f1pos.length-1?across:(f1pos[j]+f1pos[j+1])/2,b=hi-lo;
   for(const pc of splices[0].analysisPieces){
    const supports=pc.supports.map(x=>x-pc.a),bw=beam(pc.L,supports,[],qx*b),bg=beam(pc.L,supports,[],v.o1==='H'?g*b:0),axial=v.o1==='V'?axialBar(pc.L,supports,[],g*b,v.verticalMode):null;
    bw.reactions.forEach(a=>consoles[j*cpos.length+indexAt(cpos,a.x+pc.a)].Nx+=a.p);
    (axial?axial.reactions:bg.reactions).forEach(a=>consoles[j*cpos.length+indexAt(cpos,a.x+pc.a)].Vy-=a.p);
    spans[0].push({rail:j,span:pc.id,L:pc.L,start:pc.a,orientation:v.o1,windBeam:bw,gravityBeam:bg,axialQ:axial?g*b:0,axialPoints:[],axialModel:axial,tributaryWidth:b,label:`F1.${j+1} / ${splices[0].joint==='continuous'?'ligne continue':'pièce '+(pc.id+1)}`});
   }
   continue;
  }
  for(let k=0;k<f2pos.length;k++){const a=jointGrid[j][k];joints.push({id:j*f2pos.length+k,j,k,y:v.o1==='H'?f1pos[j]:f2pos[k],z:v.o1==='H'?f2pos[k]:f1pos[j],Nx:a.Nx,Vy:-a.G,Vz:0,MzLocal:-a.G*v.d2/1000});}
  for(const pc of splices[0].analysisPieces){
   const points=[];for(let k=0;k<f2pos.length;k++){const x=f2pos[k];if(x<pc.a-EPS||x>pc.b+EPS)continue;const isShared=(Math.abs(x-pc.a)<EPS&&pc.a>EPS)||(Math.abs(x-pc.b)<EPS&&pc.b<along-EPS),factor=isShared?.5:1;points.push({x:Math.max(0,Math.min(pc.L,x-pc.a)),wind:jointGrid[j][k].Nx*factor,gravity:jointGrid[j][k].G*factor});}
   const supports=pc.supports.map(s=>s-pc.a),bw=beam(pc.L,supports,points.map(p=>({x:p.x,p:p.wind}))),bg=beam(pc.L,supports,points.map(p=>({x:p.x,p:v.o1==='H'?p.gravity:0})));
   bw.reactions.forEach(a=>consoles[j*cpos.length+indexAt(cpos,a.x+pc.a)].Nx+=a.p);
   if(v.o1==='H')bg.reactions.forEach(a=>consoles[j*cpos.length+indexAt(cpos,a.x+pc.a)].Vy-=a.p);
   else axialBar(pc.L,supports,points.map(p=>({x:p.x,p:p.gravity})),0,v.verticalMode).reactions.forEach(a=>consoles[j*cpos.length+indexAt(cpos,a.x+pc.a)].Vy-=a.p);
   spans[0].push({rail:j,span:pc.id,L:pc.L,start:pc.a,orientation:v.o1,windBeam:bw,gravityBeam:bg,axialQ:0,axialPoints:v.o1==='V'?points.map(p=>({x:p.x,p:p.gravity})):[],axialModel:v.o1==='V'?axialBar(pc.L,supports,points.map(p=>({x:p.x,p:p.gravity})),0,v.verticalMode):null,label:`F1.${j+1} / ${splices[0].joint==='continuous'?'ligne continue':'pièce '+(pc.id+1)}`});
  }
 }
 const lever=(v.h/2+(v.bolts-1)*v.pitch/2)/1000;
 for(const c of consoles){c.Mz=e*c.Vy;c.T=Math.max(0,c.Nx)+Math.abs(c.Mz)/lever;c.boltV=Math.abs(c.Vy)/v.bolts;c.MzLocal=c.Vy*((v.embed25??v.d1)+(hasF2?v.d2:0))/1000;c.demand=consoleDemand(c,lever);}
 const critical=consoles.reduce((a,b)=>b.demand>a.demand?b:a),jointCritical=joints.length?joints.reduce((a,b)=>Math.hypot(b.Nx,b.Vy)>Math.hypot(a.Nx,a.Vy)?b:a):null;
 const curve=(s,axis,x)=>axis==='Mx'?(s.orientation==='H'?-s.gravityBeam.at(x):0):axis==='My'?(s.orientation==='H'?-s.windBeam.at(x):0):(s.orientation==='V'?s.windBeam.at(x):0);
 const railResults=spans.slice(0,hasF2?2:1).map((all,k)=>{const out={orientation:k?v.o2:v.o1,spans:all};for(const axis of ['My','Mz','Mx']){let best={value:0,x:0,section:all[0]};for(const s of all)for(const x of [...s.windBeam.candidates,...s.gravityBeam.candidates]){const value=curve(s,axis,x);if(Math.abs(value)>Math.abs(best.value))best={value,x,section:s};}out[axis]=best;}return out;});
 const totals={Nx:consoles.reduce((a,c)=>a+c.Nx,0),Vy:consoles.reduce((a,c)=>a+c.Vy,0)};
 if(Math.abs(totals.Nx-qx*A)>1e-5*Math.max(1,Math.abs(qx*A))||Math.abs(totals.Vy+g*A)>1e-5*Math.max(1,g*A))throw Error('Le contrôle d’équilibre a échoué : géométrie numériquement mal conditionnée. Ajustez les entraxes.');
 return{...result,critical,jointCritical,railResults,curve,lever,totals};
}
root.Facade={calculate,pointBeam,beam,plotData,axialBar,consoleDemand,diagram,layout,range};if(typeof module!=='undefined')module.exports=root.Facade;
})(typeof window!=='undefined'?window:globalThis);
