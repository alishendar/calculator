// Clip a bay to points closer to its carrying edge than to each competing edge.
function clip(poly,distance){
 const out=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],u=distance(a),v=distance(b);
  if(u<=0)out.push(a);
  if((u<0&&v>0)||(u>0&&v<0))out.push(a.map((x,j)=>x+(b[j]-x)*u/(u-v)));
 }
 return out;
}
const rectangle=(x,y,X,Y)=>[[x,y],[X,y],[X,Y],[x,Y]];
export function roofTributaries(frame,purlins,bars){
 const zones=[];
 const add=(bar,polygon)=>{
  const area=Math.abs(polygon.reduce((s,p,i)=>{const q=polygon[(i+1)%polygon.length];return s+p[0]*q[1]-q[0]*p[1];},0))/2;
  if(area>1e-6)zones.push({bar,polygon,area});
 };
 const first=purlins[0],last=purlins.at(-1);
 add(first,rectangle(first.x-(frame.roofLeft??first.x),0,first.x,first.length));
 add(last,rectangle(last.x,0,last.x+(frame.roofRight??frame.edge),last.length));
 for(let i=1;i<purlins.length;i++){
  const left=purlins[i-1],right=purlins[i],x=left.x,X=right.x,mid=(x+X)/2,H=Math.min(left.length,right.length);
  if(left.length>H)add(left,rectangle(x,H,mid,left.length));
  if(right.length>H)add(right,rectangle(mid,H,X,right.length));
  const crosses=frame.roofDistribution==='purlins'?[]:bars.filter(b=>b.kind==='cross'&&b.x<=x&&b.x+b.length>=X&&b.y>=0&&b.y<=H);
  const stops=[...new Set([0,H,...crosses.map(b=>b.y)])].sort((a,b)=>a-b);
  for(let j=1;j<stops.length;j++){
   const y=stops[j-1],Y=stops[j];
   const edges=[[left,p=>p[0]-x],[right,p=>X-p[0]]];
   for(const [station,d] of [[y,p=>p[1]-y],[Y,p=>Y-p[1]]]){
    const beams=crosses.filter(b=>b.y===station);
    if(beams.length>1)throw Error('Deux traverses occupent la même ligne porteuse.');
    if(beams.length)edges.push([beams[0],d]);
   }
   for(const [bar,d] of edges){
    let poly=rectangle(x,y,X,Y);
    for(const [other,f] of edges)if(other!==bar)poly=clip(poly,p=>d(p)-f(p));
    add(bar,poly);
   }
  }
 }
 return zones;
}
// Slice each convex polygon perpendicular to the member to obtain its line load.
export function tributaryLoads(zones,pressure){
 const loads=[];
 for(const {bar,polygon} of zones){
  const axis=bar.kind==='cross'?0:1,across=1-axis;
  const stops=[...new Set(polygon.map(p=>p[axis]))].sort((a,b)=>a-b);
  const width=s=>{
   const hits=[];
   polygon.forEach((p,i)=>{
    const q=polygon[(i+1)%polygon.length];
    if(p[axis]===s)hits.push(p[across]);
    if((p[axis]-s)*(q[axis]-s)<0)hits.push(p[across]+(q[across]-p[across])*(s-p[axis])/(q[axis]-p[axis]));
   });
   return (Math.max(...hits)-Math.min(...hits))/1000;
  };
  for(let j=1;j<stops.length;j++){
   const lo=stops[j-1],hi=stops[j];if(hi-lo<1e-7)continue;
   const w0=width(lo),w1=width(hi);
   loads.push({owner:bar.id,a:lo-bar.start[axis],b:hi-bar.start[axis],w0,w1,q0:[0,0,-pressure*w0],q1:[0,0,-pressure*w1],label:'Pression combinée'});
  }
 }
 return loads;
}
