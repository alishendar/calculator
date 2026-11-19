// DXF x/y coordinates map to the section axes Y/Z.
const epsilon=1e-8;
const cache=new WeakMap();

function divisions(values){
 const sorted=[...new Set(values)].sort((a,b)=>a-b);
 const first=sorted[0],span=sorted.at(-1)-first;
 if(!(span>epsilon))return [];
 const extra=Array.from({length:97},(_,i)=>first+span*i/96);
 const selected=sorted.length<=240?sorted:sorted.filter((_,i)=>i%Math.ceil(sorted.length/240)===0);
 const marks=[...new Set([...selected,...extra,sorted.at(-1)])].sort((a,b)=>a-b);
 return marks.slice(1).flatMap((end,i)=>{
  const width=end-marks[i];
  return width>epsilon?[{center:(end+marks[i])/2,width}]:[];
 });
}

function chords(contours,station,scan,along){
 const intersections=[];
 for(const contour of contours)for(let i=0;i<contour.length;i++){
  const a=contour[i],b=contour[(i+1)%contour.length];
  if((a[scan]>station)===(b[scan]>station))continue;
  intersections.push(a[along]+(b[along]-a[along])*(station-a[scan])/(b[scan]-a[scan]));
 }
 intersections.sort((a,b)=>a-b);
 const intervals=[];
 for(let i=1;i<intersections.length;i+=2)intervals.push([intersections[i-1],intersections[i]]);
 return intervals;
}

export function directionalShearAreas(zones){
 let Avy=0,Avz=0;
 for(const solid of zones.filter(zone=>!zone.hole)){
  const contours=[solid.points,...zones.filter(zone=>zone.hole&&zone.parent===solid.id).map(zone=>zone.points)];
  const vertices=contours.flat();
  if(vertices.length<3||vertices.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))continue;
  const ys=divisions(vertices.map(p=>p.x)),zs=divisions(vertices.map(p=>p.y));
  const horizontal=zs.map(z=>chords(contours,z.center,'y','x'));
  const vertical=ys.map(y=>chords(contours,y.center,'x','y'));
  for(const [j,z] of zs.entries())for(const [i,y] of ys.entries()){
   const h=horizontal[j].find(([a,b])=>y.center>a&&y.center<b);
   if(!h)continue;
   const v=vertical[i].find(([a,b])=>z.center>a&&z.center<b);
   if(!v)continue;
   const runY=h[1]-h[0],runZ=v[1]-v[0],area=y.width*z.width;
   if(runY>runZ*1.05)Avy+=area;
   else if(runZ>runY*1.05)Avz+=area;
  }
 }
 return {Avy:Avy>epsilon?Avy:null,Avz:Avz>epsilon?Avz:null};
}

export function dxfShearAreas(profile){
 const section=profile?.insulatedStudio;
 if(!section?.dxfSources?.length||!section.zones?.length)return {};
 if(cache.has(section))return cache.get(section);
 const metal=section.zones.filter(zone=>!zone.hole&&
  !/polyamide|plastic|plastique|pvc|epdm|barrette/i.test(section.materials?.[zone.material]?.name??''));
 const parents=new Set(metal.map(zone=>zone.id));
 const result=directionalShearAreas([...metal,...section.zones.filter(zone=>zone.hole&&parents.has(zone.parent))]);
 cache.set(section,result);
 return result;
}
