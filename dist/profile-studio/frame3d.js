// Linear 3D Euler–Bernoulli frames. Units: mm, N, Nmm, MPa.
// Cubic Hermite interpolation, exact Gaussian integration of linear loads,
// coupled Iy/Iz/Iyz bending and static condensation of flexural end releases.
export const dot3=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub3=(a,b)=>a.map((v,i)=>v-b[i]),norm3=a=>Math.hypot(...a),unit3=a=>{const n=norm3(a);if(n<1e-10)throw Error('Vecteur de longueur nulle.');return a.map(v=>v/n);};
const zeros=n=>Array.from({length:n},()=>new Float64Array(n)),mv=(A,x)=>A.map(row=>dot3(row,x));
const gauss3=[[-Math.sqrt(3/5),5/9],[0,8/9],[Math.sqrt(3/5),5/9]];
export function localFrame(start,end,angle=0){const x=unit3(sub3(end,start));let y,z;if(Math.abs(x[2])>.999999){y=unit3(sub3([0,1,0],x.map(v=>v*x[1])));z=cross3(x,y);}else {z=unit3(sub3([0,0,1],x.map(v=>v*x[2])));y=cross3(z,x);}const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return [x,y.map((v,i)=>c*v+s*z[i]),z.map((v,i)=>c*v-s*y[i])];}
function shapeEB(x,L){return [1-3*x*x+2*x*x*x,L*(x-2*x*x+x*x*x),3*x*x-2*x*x*x,L*(-x*x+x*x*x)];}
function quadraticRoots(y0,ym,y1){const a=2*(y0+y1-2*ym),b=y1-y0-a,c=y0,scale=Math.max(1,Math.abs(a),Math.abs(b),Math.abs(c));if(Math.abs(a)<1e-12*scale)return Math.abs(b)>1e-12*scale?[-c/b]:[];const d=b*b-4*a*c;if(d<0)return [];return [(-b-Math.sqrt(d))/(2*a),(-b+Math.sqrt(d))/(2*a)];}
function recoverStations(el,u,end){
  if(el.axialOnly){
    return [0,1].map(t=>{
      const disp=[0,1,2].map(i=>u[i]*(1-t)+u[i+6]*t);
      const globalDisp=[0,1,2].map(i=>el.R.reduce((sum,axis,k)=>sum+axis[i]*disp[k],0));
      return {s:el.at+el.L*t,N:-end[0],Vy:0,Vz:0,My:0,Mz:0,T:0,stress:Math.abs(end[0])/el.section.A,disp,globalDisp};
    });
  }
  const sec=el.section,det=sec.Iy*sec.Iz-(sec.Iyz||0)**2,stations=new Set(Array.from({length:11},(_,i)=>el.L*i/10));
  const forces=s=>{let N=-end[0],Vy=-end[1],Vz=-end[2],My=-end[4]-s*end[2],Mz=-end[5]+s*end[1];for(const p of el.pieces){const a=p.a,b=Math.min(s,p.b);if(b<=a)continue;const q0=el.R.map(row=>dot3(row,p.q0)),q1=el.R.map(row=>dot3(row,p.q1)),len=b-a,full=p.b-p.a,integ=k=>q0[k]*len+(q1[k]-q0[k])*len*len/(2*full),lever=k=>q0[k]*((s-a)*len-len*len/2)+(q1[k]-q0[k])/full*((s-a)*len*len/2-len**3/3);N-=integ(0);Vy-=integ(1);Vz-=integ(2);My-=lever(2);Mz+=lever(1);}return {N,Vy,Vz,My,Mz};};
  const breaks=[...new Set([0,el.L,...el.pieces.flatMap(p=>[p.a,p.b])])].sort((a,b)=>a-b);
  const addRoots=(lo,hi,fn)=>{for(const t of quadraticRoots(fn(lo),fn((lo+hi)/2),fn(hi)))if(t>1e-9&&t<1-1e-9)stations.add(+(lo+(hi-lo)*t).toFixed(7));};
  for(let k=0;k<breaks.length-1;k++){const lo=breaks[k],hi=breaks[k+1],mid=(lo+hi)/2,active=el.pieces.filter(p=>p.a<mid&&p.b>mid),q=s=>el.R.map(row=>active.reduce((sum,p)=>sum+dot3(row,p.q0.map((v,j)=>v+(p.q1[j]-v)*(s-p.a)/(p.b-p.a))),0));stations.add(lo);stations.add(hi);addRoots(lo,hi,s=>forces(s).Vz);addRoots(lo,hi,s=>forces(s).Vy);for(let axis=0;axis<3;axis++)addRoots(lo,hi,s=>q(s)[axis]);
    for(const p of sec.fibres||[])addRoots(lo,hi,s=>{const F=forces(s);return -q(s)[0]/sec.A+((sec.Iy*F.Vy-(sec.Iyz||0)*F.Vz)*p.y+(sec.Iz*F.Vz-(sec.Iyz||0)*F.Vy)*p.z)/det;});}
  // Exact extrema of the cubic finite-element displacement interpolation.
  for(let axis=0;axis<3;axis++)addRoots(0,el.L,s=>{const x=s/el.L,h=[(-6*x+6*x*x)/el.L,1-4*x+3*x*x,(6*x-6*x*x)/el.L,-2*x+3*x*x],v=[(u[6]-u[0])/el.L,[1,5,7,11].reduce((a,k,j)=>a+h[j]*u[k],0),[2,4,8,10].reduce((a,k,j)=>a+h[j]*(j%2?-1:1)*u[k],0)];return el.R.reduce((a,row,j)=>a+row[axis]*v[j],0);});
  return [...stations].sort((a,b)=>a-b).map(s=>{const x=s/el.L,h=shapeEB(x,el.L),disp=[u[0]*(1-x)+u[6]*x,[1,5,7,11].reduce((a,k,j)=>a+h[j]*u[k],0),[2,4,8,10].reduce((a,k,j)=>a+h[j]*(j%2?-1:1)*u[k],0)],globalDisp=[0,1,2].map(k=>el.R.reduce((v,row,j)=>v+row[k]*disp[j],0)),F=forces(s),a=(-sec.Iy*F.Mz-(sec.Iyz||0)*F.My)/det,b=(sec.Iz*F.My+(sec.Iyz||0)*F.Mz)/det;let stress=0;for(const p of sec.fibres||[])stress=Math.max(stress,Math.abs(F.N/sec.A+a*p.y+b*p.z+(sec.thermal?sec.E*(sec.thermal.e0+sec.thermal.by*p.y+sec.thermal.bz*p.z-(sec.thermal.strains[p.shell]??sec.thermal.strains.uniform??0)):0)));return {s:el.at+s,...F,T:-end[3],stress,disp,globalDisp};});
}
function Bending(x,L){const d=[(-6+12*x)/(L*L),(-4+6*x)/L,(6-12*x)/(L*L),(-2+6*x)/L],v=new Float64Array(12),w=new Float64Array(12);[1,5,7,11].forEach((k,i)=>v[k]=d[i]);[2,4,8,10].forEach((k,i)=>w[k]=d[i]*(i%2?-1:1));return {v,w};}
function axialStiffness(length,section){
  const k=zeros(12), stiffness=section.E*section.A/length;
  k[0][0]=k[6][6]=stiffness;
  k[0][6]=k[6][0]=-stiffness;
  return k;
}
export function beamStiffness(L,{E,G,A,Iy,Iz,Iyz=0,J}){
  if(![L,E,G,A,Iy,Iz].every(v=>Number.isFinite(v)&&v>0)||!Number.isFinite(J)||J<0||!Number.isFinite(Iyz)||Iy*Iz-Iyz*Iyz<=0)throw Error('A, E, G, Iy et Iz positifs et J ≥ 0 requis ; tenseur d’inertie positif.');
  const K=zeros(12);for(const [a,b,k]of [[0,6,E*A/L],[3,9,G*J/L]]){K[a][a]+=k;K[b][b]+=k;K[a][b]-=k;K[b][a]-=k;}
  for(const [p,weight]of gauss3){const {v,w}=Bending((p+1)/2,L),scale=weight*L/2*E;for(let i=0;i<12;i++)for(let j=0;j<12;j++)K[i][j]+=scale*(Iz*v[i]*v[j]+Iy*w[i]*w[j]+Iyz*(v[i]*w[j]+w[i]*v[j]));}return K;
}
function integrateLoads(L,pieces,R){const f=new Float64Array(12);for(const piece of pieces){const len=piece.b-piece.a;for(const [p,weight]of gauss3){const t=(p+1)/2,s=piece.a+len*t,h=shapeEB(s/L,L),qg=piece.q0.map((v,i)=>v+(piece.q1[i]-v)*t),q=R.map(v=>dot3(v,qg)),factor=len*weight/2;f[0]+=(1-s/L)*q[0]*factor;f[6]+=s/L*q[0]*factor;[1,5,7,11].forEach((k,i)=>f[k]+=h[i]*q[1]*factor);[2,4,8,10].forEach((k,i)=>f[k]+=h[i]*(i%2?-1:1)*q[2]*factor);}}return f;}
function inverseSmall(A){const n=A.length,M=A.map((row,i)=>[...row,...Array.from({length:n},(_,j)=>+(j===i))]);for(let k=0;k<n;k++){let p=k;for(let i=k+1;i<n;i++)if(Math.abs(M[i][k])>Math.abs(M[p][k]))p=i;if(Math.abs(M[p][k])<1e-20)throw Error('Libération de liaison singulière.');[M[p],M[k]]=[M[k],M[p]];const d=M[k][k];for(let j=0;j<2*n;j++)M[k][j]/=d;for(let i=0;i<n;i++)if(i!==k){const a=M[i][k];for(let j=0;j<2*n;j++)M[i][j]-=a*M[k][j];}}return M.map(row=>row.slice(n));}
function condense(K,f,released){if(!released.length)return {K,f,released,inv:null};const active=Array.from({length:12},(_,i)=>i).filter(i=>!released.includes(i)),inv=inverseSmall(released.map(i=>released.map(j=>K[i][j]))),C=zeros(12),g=new Float64Array(12);for(const i of active){g[i]=f[i]-released.reduce((v,r,a)=>v+K[i][r]*released.reduce((s,t,b)=>s+inv[a][b]*f[t],0),0);for(const j of active)C[i][j]=K[i][j]-released.reduce((v,r,a)=>v+K[i][r]*released.reduce((s,t,b)=>s+inv[a][b]*K[t][j],0),0);}return {K:C,f:g,released,active,inv};}
function recoverLocal(data,d){const u=Float64Array.from(d);if(data.released.length){const rhs=data.released.map(r=>data.f0[r]-data.active.reduce((s,a)=>s+data.K0[r][a]*d[a],0));data.released.forEach((r,i)=>u[r]=dot3(data.inv[i],rhs));}return u;}
function transform12(R){const T=zeros(12);for(let group=0;group<4;group++)for(let i=0;i<3;i++)for(let j=0;j<3;j++)T[group*3+i][group*3+j]=R[i][j];return T;}
function globalize(K,f,T){const out=zeros(12),g=new Float64Array(12);for(let i=0;i<12;i++){for(let a=0;a<12;a++)g[i]+=T[a][i]*f[a];for(let j=0;j<12;j++)for(let a=0;a<12;a++)if(T[a][i])for(let b=0;b<12;b++)out[i][j]+=T[a][i]*K[a][b]*T[b][j];}return {K:out,f:g};}
// Symmetric Jacobi scaling + Cholesky. Singular/indefinite systems are rejected.
function solveSPD(K,F,free){const n=free.length;if(n>1400)throw Error('Modèle trop grand (1400 degrés de liberté libres maximum).');const scales=free.map(i=>1/Math.sqrt(K[i][i]));if(scales.some(v=>!Number.isFinite(v)))throw Error('Mécanisme : translation non raidie ou attache insuffisante.');const L=zeros(n),b=free.map((i,k)=>F[i]*scales[k]);for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let a=K[free[i]][free[j]]*scales[i]*scales[j];for(let k=0;k<j;k++)a-=L[i][k]*L[j][k];if(i===j){if(a<1e-11)throw Error('Ossature instable ou mécanisme : vérifier les appuis, les glissements et les liaisons articulées (DDL '+free[i]+').');L[i][j]=Math.sqrt(a);}else L[i][j]=a/L[j][j];}const y=new Float64Array(n),x=new Float64Array(n);for(let i=0;i<n;i++){let a=b[i];for(let j=0;j<i;j++)a-=L[i][j]*y[j];y[i]=a/L[i][i];}for(let i=n-1;i>=0;i--){let a=y[i];for(let j=i+1;j<n;j++)a-=L[j][i]*x[j];x[i]=a/L[i][i];}return free.map((idx,i)=>[idx,x[i]*scales[i]]);}

export function connectionCandidates(members,tolerance=.01){const list=[];for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++){const a=members[i],b=members[j],u=sub3(a.end,a.start),v=sub3(b.end,b.start),d=sub3(b.start,a.start),uv=dot3(u,v),uu=dot3(u,u),vv=dot3(v,v),den=uu*vv-uv*uv;if(Math.abs(den)<1e-12*uu*vv){for(const [t,p]of [[0,a.start],[1,a.end]])for(const [ss,q]of [[0,b.start],[1,b.end]])if(norm3(sub3(p,q))<=tolerance){const point=p.map((x,k)=>(x+q[k])/2);list.push({id:[a.id,b.id].sort().join('|')+'@'+point.map(x=>x.toFixed(3)).join(','),a:a.id,b:b.id,t,s:ss,point});}continue;}const t=(dot3(d,u)*vv-dot3(d,v)*uv)/den,s=(dot3(d,u)*uv-dot3(d,v)*uu)/den;if(t< -1e-9||t>1+1e-9||s< -1e-9||s>1+1e-9)continue;const p=a.start.map((x,k)=>x+t*u[k]),q=b.start.map((x,k)=>x+s*v[k]);if(norm3(sub3(p,q))>tolerance)continue;const point=p.map((x,k)=>(x+q[k])/2);list.push({id:[a.id,b.id].sort().join('|')+'@'+point.map(x=>x.toFixed(3)).join(','),a:a.id,b:b.id,t,s,point});}return list;}
function atParameter(m,p,tol=.01){const d=sub3(m.end,m.start),l2=dot3(d,d),t=dot3(sub3(p,m.start),d)/l2;if(t< -1e-8||t>1+1e-8)return null;return norm3(sub3(p,m.start.map((x,i)=>x+t*d[i])))<=tol?Math.max(0,Math.min(1,t)):null;}
export function meshFrame({members,connections={},defaultConnection='screw',splices=[],supports=[],loads=[],pointLoads=[],maxSegment=400,connectionParents={}}){
  const candidates=connectionCandidates(members),breaks=new Map(members.map(m=>[m.id,[0,1]])),joints=[];
  if(new Set(members.map(m=>m.id)).size!==members.length)throw Error('Identifiants de barres dupliqués.');
  for(const source of candidates){const c=connectionParents[source.id]===source.b?{...source,a:source.b,b:source.a,t:source.s,s:source.t}:source;const type=connections[c.id]||defaultConnection;if(!['none','screw','sleeve','weld'].includes(type))throw Error('Type de liaison invalide.');if(type==='none')continue;breaks.get(c.a).push(c.t);breaks.get(c.b).push(c.s);joints.push({...c,type});}
  for(const splice of splices){const m=members.find(m=>m.id===splice.memberId);if(!m)throw Error('Barre de manchonnage introuvable.');const L=norm3(sub3(m.end,m.start)),t=splice.at/L;if(!(t>0&&t<1))throw Error('Le manchonnage doit être à l’intérieur de la barre.');breaks.get(m.id).push(t);joints.push({a:m.id,b:m.id,t,s:t,point:m.start.map((v,i)=>v+t*(m.end[i]-v)),type:splice.type||'sleeve',splice:true});}
  for(const support of supports){const targets=members.filter(m=>(!support.memberId||m.id===support.memberId)&&atParameter(m,support.point)!==null);if(!targets.length)throw Error(`${support.name||support.id} : attache hors des axes des barres.`);for(const m of targets)breaks.get(m.id).push(atParameter(m,support.point));}
  for(const p of pointLoads){const m=members.find(m=>m.id===p.owner);if(!m)throw Error('Barre de charge ponctuelle introuvable.');const L=norm3(sub3(m.end,m.start));if(!Number.isFinite(p.at)||p.at<0||p.at>L||!p.force?.every(Number.isFinite))throw Error('Charge ponctuelle invalide.');breaks.get(m.id).push(p.at/L);}
  for(const p of loads){const m=members.find(m=>m.id===p.owner);if(!m)throw Error('Barre de charge répartie introuvable.');const L=norm3(sub3(m.end,m.start));if(![p.a,p.b].every(Number.isFinite)||p.a< -1e-6||p.b>L+1e-6||p.b<=p.a)throw Error('Étendue de charge répartie hors de la barre.');breaks.get(m.id).push(Math.max(0,p.a/L),Math.min(1,p.b/L));}
  const nodes=[],ownerNodes=new Map(),elements=[],lookup=new Map(),bendingKeys=new Set();
  const key=(m,t)=>m+'@'+t.toFixed(10);
  function makeNode(m,t){const p=m.start.map((v,i)=>v+t*(m.end[i]-v)),joined=joints.filter(j=>norm3(sub3(j.point,p))<.01&&(j.a===m.id||j.b===m.id)),owners=new Set([m.id]);let progress=true;while(progress){progress=false;for(const j of joints)if(norm3(sub3(j.point,p))<.01&&(owners.has(j.a)||owners.has(j.b))){if(!owners.has(j.a)||!owners.has(j.b))progress=true;owners.add(j.a);owners.add(j.b);}}
    const nodeKey=[...owners].sort().join('|')+'@'+p.map(x=>x.toFixed(6)).join(',');let idx=lookup.get(nodeKey);if(idx===undefined){idx=nodes.length;nodes.push({id:idx,point:p,owners:[...owners]});lookup.set(nodeKey,idx);}ownerNodes.set(key(m.id,t),idx);return idx;}
  for(const m of members){const L=norm3(sub3(m.end,m.start));if(!(L>1e-6))throw Error('Barre de longueur nulle.');const ts=[...new Set(breaks.get(m.id).map(t=>+t.toFixed(10)))].sort((a,b)=>a-b);const refined=[ts[0]];for(let j=1;j<ts.length;j++){const n=Math.max(1,Math.ceil((ts[j]-ts[j-1])*L/(m.axialOnly?Infinity:maxSegment)));for(let k=1;k<=n;k++)refined.push(ts[j-1]+(ts[j]-ts[j-1])*k/n);}for(let i=0;i<refined.length-1;i++){const a=refined[i],b=refined[i+1],ni=makeNode(m,a),nj=makeNode(m,b);const endRelease=t=>joints.some(j=>j.type!=='weld'&&norm3(sub3(j.point,m.start.map((v,k)=>v+t*(m.end[k]-v))))<.01&&(j.a===m.id||j.b===m.id)&&(j.splice||t<1e-8||t>1-1e-8));
      const pieces=[];for(const p of loads.filter(p=>p.owner===m.id)){const lo=Math.max(a*L,p.a),hi=Math.min(b*L,p.b);if(hi-lo<1e-7)continue;const qAt=s=>p.q0.map((v,k)=>v+(p.q1[k]-v)*(s-p.a)/(p.b-p.a));pieces.push({...p,a:lo-a*L,b:hi-a*L,q0:qAt(lo),q1:qAt(hi)});}
      const bendKey=t=>{const p=m.start.map((v,k)=>v+t*(m.end[k]-v));if(joints.some(j=>j.type==='weld'&&norm3(sub3(j.point,p))<.01&&(j.a===m.id||j.b===m.id)))return null;const hit=joints.some(j=>j.type!=='weld'&&!j.splice&&j.b===m.id&&j.s>1e-8&&j.s<1-1e-8&&j.t>1e-8&&j.t<1-1e-8&&norm3(sub3(j.point,p))<.01);if(!hit)return null;const k=m.id+'@'+p.map(x=>x.toFixed(6)).join(',');bendingKeys.add(k);return k;};
      elements.push({axialOnly:m.axialOnly,bendI:bendKey(a),bendJ:bendKey(b),owner:m.id,name:m.name,ni,nj,at:a*L,L:(b-a)*L,section:m.section,angle:m.angle||0,releaseI:endRelease(a),releaseJ:endRelease(b),pieces});}}
  const restraints=[];for(const s of supports){const m=members.find(m=>(!s.memberId||m.id===s.memberId)&&atParameter(m,s.point)!==null),t=atParameter(m,s.point),idx=ownerNodes.get(key(m.id,t));if(idx===undefined)throw Error('Nœud d’attache introuvable.');restraints.push({...s,node:idx});}
  return {nodes,elements,restraints,pointLoads:pointLoads.map(p=>{const m=members.find(m=>m.id===p.owner),L=norm3(sub3(m.end,m.start));return {...p,node:ownerNodes.get(key(m.id,p.at/L))};}),candidates,bendingKeys:[...bendingKeys]};
}

export function solveFrame(mesh){
  const {nodes,elements,restraints}=mesh,baseDOFs=nodes.length*6,bendMap=new Map((mesh.bendingKeys||[]).map((k,i)=>[k,baseDOFs+i*2])),n=baseDOFs+bendMap.size*2;if(n>1800)throw Error('Ossature trop grande : augmenter le pas de maillage ou réduire le modèle.');const K=zeros(n),F=new Float64Array(n),data=[];
  for(const el of elements){const R=localFrame(nodes[el.ni].point,nodes[el.nj].point,el.angle),K0=el.axialOnly?axialStiffness(el.L,el.section):beamStiffness(el.L,el.section),f0=integrateLoads(el.L,el.pieces,R),thermal=el.section.thermal,released=[...(el.releaseI?[4,5]:[]),...(el.releaseJ?[10,11]:[])],c=(()=>{if(thermal){f0[0]-=thermal.N;f0[6]+=thermal.N;f0[5]-=thermal.Bv;f0[11]+=thermal.Bv;f0[4]+=thermal.Bw;f0[10]-=thermal.Bw;}return condense(K0,f0,released);})(),maps=[];for(let end=0;end<2;end++){const node=end?el.nj:el.ni,bend=bendMap.get(end?el.bendJ:el.bendI);for(let k=0;k<6;k++){if(bend!==undefined&&k>=4)maps.push([[bend+k-4,1]]);else maps.push(R[k%3].map((v,j)=>[node*6+(k<3?0:3)+j,v]).filter(v=>Math.abs(v[1])>1e-14));}}for(let i=0;i<12;i++)for(const [gi,ci]of maps[i]){F[gi]+=ci*c.f[i];for(let j=0;j<12;j++)for(const [gj,cj]of maps[j])K[gi][gj]+=ci*c.K[i][j]*cj;}data.push({...el,...c,K0,f0,R,maps});}
  for(const p of mesh.pointLoads||[])for(let k=0;k<3;k++)F[p.node*6+k]+=p.force[k];
  // Exact equality of selected global degrees at coincident but independently meshed joints.
  const master=Array.from({length:n},(_,i)=>i);
  const root=i=>{while(master[i]!==i)i=master[i];return i;};
  for(const [a,b] of mesh.equalDofs||[])master[root(b)]=root(a);
  const fixed=new Set(),aliases=[];
  for(let i=0;i<n;i++){
    const m=root(i);if(i===m)continue;
    master[i]=m;aliases.push(i);fixed.add(i);
    for(let j=0;j<n;j++){K[m][j]+=K[i][j];K[i][j]=0;}
    for(let j=0;j<n;j++){K[j][m]+=K[j][i];K[j][i]=0;}
    F[m]+=F[i];F[i]=0;
  }
  for(const r of restraints)for(let k=0;k<6;k++)if(r.fixed[k]){const dof=master[r.node*6+k];if(fixed.has(dof))throw Error('Deux attaches bloquent le même degré de liberté au même nœud : leurs réactions ne peuvent pas être distinguées.');fixed.add(dof);}
  const orphan=[];for(let i=0;i<n;i++)if(!fixed.has(i)&&Math.abs(K[i][i])<1e-12&&i<baseDOFs&&i%6>=3){if(Math.abs(F[i])>1e-7)throw Error('Moment appliqué sur une rotation totalement libérée.');orphan.push(i);fixed.add(i);}
  const free=Array.from({length:n},(_,i)=>i).filter(i=>!fixed.has(i)),D=new Float64Array(n);for(const [i,v]of solveSPD(K,F,free))D[i]=v;
  const residual=K.map((row,i)=>dot3(row,D)-F[i]),force=[0,0,0],moment=[0,0,0];for(let i=0;i<nodes.length;i++){const p=nodes[i].point;for(let k=0;k<3;k++)force[k]+=residual[i*6+k];const M=cross3(p,Array.from(residual.slice(i*6,i*6+3)));for(let k=0;k<3;k++)moment[k]+=M[k]+residual[i*6+3+k];}
  const appliedForce=[0,0,0],appliedMoment=[0,0,0];for(const el of data)for(const piece of el.pieces)for(const [xi,weight]of gauss3){const t=(xi+1)/2,ss=piece.a+(piece.b-piece.a)*t,pos=nodes[el.ni].point.map((v,k)=>v+el.R[0][k]*ss),q=piece.q0.map((v,k)=>(v+(piece.q1[k]-v)*t)*(piece.b-piece.a)*weight/2),m=cross3(pos,q);for(let k=0;k<3;k++){appliedForce[k]+=q[k];appliedMoment[k]+=m[k];}}
  for(const p of mesh.pointLoads||[]){const m=cross3(nodes[p.node].point,p.force);for(let k=0;k<3;k++){appliedForce[k]+=p.force[k];appliedMoment[k]+=m[k];}}
  const forceError=norm3(force.map((v,i)=>v+appliedForce[i])),momentError=norm3(moment.map((v,i)=>v+appliedMoment[i]));
  for(const i of aliases)D[i]=D[master[i]];
  const recoveries=data.map(el=>{const local=el.maps.map(map=>map.reduce((sum,[i,c])=>sum+c*D[i],0)),u=recoverLocal(el,local),endForces=mv(el.K0,u).map((v,i)=>v-el.f0[i]),samples=recoverStations(el,u,endForces);return {owner:el.owner,name:el.name,ni:el.ni,nj:el.nj,at:el.at,start:nodes[el.ni].point,end:nodes[el.nj].point,L:el.L,R:el.R,released:el.released,endForces:Array.from(endForces),samples};});
  return {nodes:nodes.map((v,i)=>({...v,displacement:Array.from(D.slice(i*6,i*6+6))})),reactions:restraints.map(r=>({...r,values:r.fixed.map((locked,k)=>locked?residual[master[r.node*6+k]]:0)})),elements:recoveries,forceError,momentError,appliedForce,appliedMoment,orphanRotations:orphan.length};
}
