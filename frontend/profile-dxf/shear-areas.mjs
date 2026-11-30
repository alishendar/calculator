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

export function directionalShearAreas(zones,draw=false){
 let Avy=0,Avz=0;
 const cells=[];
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
   const axis=runY>runZ*1.05?'Y':runZ>runY*1.05?'Z':null;
   if(!axis)continue;
   if(axis==='Y')Avy+=area;else Avz+=area;
   if(draw){
    const x=y.center-y.width/2,top=z.center-z.width/2,previous=cells.at(-1);
    if(previous?.axis===axis&&Math.abs(previous.top-top)<epsilon&&Math.abs(previous.x+previous.width-x)<epsilon)
     previous.width+=y.width;
    else cells.push({x,top,width:y.width,height:z.width,axis});
   }
  }
 }
 return {Avy:Avy>epsilon?Avy:null,Avz:Avz>epsilon?Avz:null,...(draw?{cells}:{})};
}

export function dxfShearAreas(profile){
 const section=profile?.insulatedStudio;
 if(!section?.dxfSources?.length||!section.zones?.length)return {};
 if(cache.has(section))return cache.get(section);
 const metal=section.zones.filter(zone=>!zone.hole&&
  !/polyamide|plastic|plastique|pvc|epdm|barrette/i.test(section.materials?.[zone.material]?.name??''));
 const parents=new Set(metal.map(zone=>zone.id));
 const zones=[...metal,...section.zones.filter(zone=>zone.hole&&parents.has(zone.parent))];
 const result={...directionalShearAreas(zones,true),zones,
  signature:JSON.stringify(['shear-walls-v1',zones.map(({id,hole,parent,points})=>[id,Boolean(hole),parent,points.map(({x,y})=>[x,y])])])};
 cache.set(section,result);
 return result;
}

export function isDxfShearValidated(profile,areas=dxfShearAreas(profile)){
 return Boolean(areas.signature&&profile?.dxfShearValidation?.signature===areas.signature);
}

export const shearColors={Y:'#09869c',Z:'#a54b19'};

export function shearWallMarkup(areas,clipId){
 if(!areas.cells?.length)return '';
 const borders=areas.zones.map(zone=>'M'+zone.points.map(p=>p.x+' '+p.y).join('L')+'Z').join('');
 const paths=Object.entries(shearColors).map(([axis,color])=>{
  const d=areas.cells.filter(cell=>cell.axis===axis)
   .map(({x,top,width,height})=>'M'+x+' '+top+'h'+width+'v'+height+'h'+(-width)+'Z').join('');
  return d?'<path data-shear-axis="'+axis+'" fill="'+color+'" d="'+d+'"/>':'';
 }).join('');
 return '<defs><clipPath id="'+clipId+'"><path clip-rule="evenodd" d="'+borders+'"/></clipPath></defs>'+
  '<g clip-path="url(#'+clipId+')" pointer-events="none" aria-hidden="true">'+paths+'</g>';
}

export function shearOverlay(areas){
 if(!areas.zones?.length)return '';
 const points=areas.zones.flatMap(zone=>zone.points);
 const left=Math.min(...points.map(p=>p.x)),right=Math.max(...points.map(p=>p.x));
 const bottom=Math.min(...points.map(p=>p.y)),top=Math.max(...points.map(p=>p.y));
 const pad=Math.max(right-left,top-bottom)*.06;
 const lines=areas.zones.map(zone=>'<polygon points="'+zone.points.map(p=>p.x+','+p.y).join(' ')+'" fill="none" stroke="#263b46" stroke-width="0.7" vector-effect="non-scaling-stroke"/>').join('');
 return '<svg viewBox="'+[left-pad,-top-pad,right-left+2*pad,top-bottom+2*pad].join(' ')+'" role="img" aria-label="Aires de cisaillement des parois DXF"><g transform="scale(1,-1)">'+
  shearWallMarkup(areas,'dxf-shear-review-clip')+lines+'</g></svg>';
}
