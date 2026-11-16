// Geometrical tributary regions: nearest selected edge of a rectangular panel.
// Distances are linear; exact clipping gives triangles/trapezoids (45° rule).
function clipRegion(poly,a,b,c){const out=[];for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],dp=a*p.y+b*p.z+c,dq=a*q.y+b*q.z+c,ip=dp<=1e-10,iq=dq<=1e-10;if(ip)out.push(p);if(ip!==iq){const t=dp/(dp-dq);out.push({y:p.y+t*(q.y-p.y),z:p.z+t*(q.z-p.z)});}}return out;}
export function polygonAreaYZ(poly){let a=0;for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length];a+=p.y*q.z-q.y*p.z;}return Math.abs(a)/2;}
export function tributaryRegions({y,z,width,height},mode='four'){
  if(![y,z,width,height].every(Number.isFinite)||width<=0||height<=0)throw Error('Baie rectangulaire invalide.');
  const edges={left:[1,0,-y],right:[-1,0,y+width],bottom:[0,1,-z],top:[0,-1,z+height]},active=mode==='vertical'?['left','right']:mode==='horizontal'?['bottom','top']:mode==='four'?Object.keys(edges):null;if(!active)throw Error('Mode de répartition inconnu.');
  const box=[{y,z},{y:y+width,z},{y:y+width,z:z+height},{y,z:z+height}];return active.map(edge=>{let polygon=box;for(const other of active){if(other===edge)continue;const a=edges[edge],b=edges[other];polygon=clipRegion(polygon,a[0]-b[0],a[1]-b[1],a[2]-b[2]);}return {edge,polygon,area:polygonAreaYZ(polygon)};});
}
function sliceWidth(poly,axis,s){const values=[],other=axis==='y'?'z':'y';for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],a=p[axis],b=q[axis];if(Math.abs(a-s)<1e-9)values.push(p[other]);if((a<s&&b>s)||(b<s&&a>s)){const t=(s-a)/(b-a);values.push(p[other]+t*(q[other]-p[other]));}}return values.length?Math.max(...values)-Math.min(...values):0;}
export function tributaryStrips(region){const axis=['left','right'].includes(region.edge)?'z':'y',levels=[...new Set(region.polygon.map(p=>p[axis]))].sort((a,b)=>a-b),out=[];for(let i=0;i<levels.length-1;i++){const a=levels[i],b=levels[i+1];if(b-a<1e-10)continue;out.push({axis,a,b,w0:sliceWidth(region.polygon,axis,a),w1:sliceWidth(region.polygon,axis,b)});}return out;}

// Output coordinates in mm; forces N, moments Nmm, line loads N/mm.
export function facadeAxes(model){
  const f=model,beamMap=Object.fromEntries(f.beams.map(b=>[b.id,b]));
  const members=[];for(const p of f.posts){const lo=p.spanMode==='between'?beamMap[p.startBeam||'bottom']?.y:p.y0,hi=p.spanMode==='between'?beamMap[p.endBeam||'top']?.y:p.y1;members.push({id:p.id,name:p.name,profileId:p.profileId,manualSection:p.manualSection,kind:'post',angle:p.rotation||0,start:[0,p.x*1000,lo*1000],end:[0,p.x*1000,hi*1000]});}
  for(const b of f.beams){const a=f.postMap[b.start],c=f.postMap[b.end];if(a&&c)members.push({id:b.id,name:b.name,profileId:b.profileId,manualSection:b.manualSection,kind:'beam',angle:b.rotation||0,start:[0,a.x*1000,b.y*1000],end:[0,c.x*1000,b.y*1000]});}
  return members;
}
export function geometricLoads(model,{pressure=0,modes={},gravity=true,wind=true,extraPercent=0}={}){
  if(model.issues?.length)return {issues:[...model.issues],pieces:[],regions:[]};if(!Number.isFinite(pressure))return {issues:['Pression de vent invalide.'],pieces:[],regions:[]};
  const members=facadeAxes(model),map=new Map(members.map(m=>[m.id,m])),pieces=[],regions=[],issues=[];
  const add=(id,a,b,q0,q1,source)=>{const m=map.get(id);if(!m){issues.push('Aucune barre porteuse pour '+source+'.');return;}const axis=m.kind==='post'?2:1,origin=m.start[axis];if(b-a>1e-6)pieces.push({owner:id,a:a-origin,b:b-origin,q0,q1,source});};
  for(const c of model.cells){const mode=modes[c.id]||'four',r=tributaryRegions({y:c.x,z:c.y,width:c.width,height:c.height},mode),midy=c.x+c.width/2;
    const bottom=model.beams.find(b=>Math.abs(model.beamRange(b)[1]-c.y)<1e-7&&model.beamSegments[b.id]?.some(s=>s.x<=midy&&s.x+s.width>=midy));
    const top=model.beams.find(b=>Math.abs(model.beamRange(b)[0]-(c.y+c.height))<1e-7&&model.beamSegments[b.id]?.some(s=>s.x<=midy&&s.x+s.width>=midy));
    const owners={left:c.left,right:c.right,bottom:bottom?.id,top:top?.id};
    for(const region of r){regions.push({...region,cellId:c.id,cellIndex:c.index,owner:owners[region.edge]});if(wind){if(!owners[region.edge]){issues.push(`R${c.index} : bord ${region.edge} sans barre ; choisissez un autre mode de répartition.`);continue;}for(const strip of tributaryStrips(region))add(owners[region.edge],strip.a*1000,strip.b*1000,[-pressure*strip.w0,0,0],[-pressure*strip.w1,0,0],'Vent R'+c.index);}}
    if(gravity){if(!bottom)issues.push(`R${c.index} : aucune traverse inférieure pour la descente du poids du remplissage.`);else {const w=c.mass*9.81*(1+extraPercent/100)/(c.width*1000);add(bottom.id,c.x*1000,(c.x+c.width)*1000,[0,0,-w],[0,0,-w],'Poids R'+c.index);}}
  }
  if(gravity)for(const comp of model.components.filter(c=>['Montant','Traverse'].includes(c.type))){const m=map.get(comp.id);if(!m)continue;const L=Math.hypot(...m.end.map((v,i)=>v-m.start[i]));const q=-comp.mass*9.81*(1+extraPercent/100)/L;pieces.push({owner:m.id,a:0,b:L,q0:[0,0,q],q1:[0,0,q],source:'Poids '+comp.tag});}
  const force=[0,0,0],moment=[0,0,0];for(const p of pieces){const m=map.get(p.owner),L=Math.hypot(...m.end.map((v,i)=>v-m.start[i])),dir=m.end.map((v,i)=>(v-m.start[i])/L),len=p.b-p.a;for(let k=0;k<3;k++)force[k]+=(p.q0[k]+p.q1[k])*len/2;for(const [xi,w]of [[-.5773502691896257,1],[.5773502691896257,1]]){const t=(xi+1)/2,pos=m.start.map((v,i)=>v+dir[i]*(p.a+len*t)),q=p.q0.map((v,i)=>v+(p.q1[i]-v)*t),F=q.map(v=>v*len*w/2);moment[0]+=pos[1]*F[2]-pos[2]*F[1];moment[1]+=pos[2]*F[0]-pos[0]*F[2];moment[2]+=pos[0]*F[1]-pos[1]*F[0];}}
  return {issues:[...new Set(issues)],members,pieces,regions,force,moment,panelArea:model.cells.reduce((a,c)=>a+c.width*c.height,0),expectedWindX:wind?-pressure*model.cells.reduce((a,c)=>a+c.width*c.height,0)*1000:0};
}
