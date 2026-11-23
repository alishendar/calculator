export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const interpolate=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:(a.z??0)+((b.z??0)-(a.z??0))*t});
export const scaleFor=(points,metres)=>points.length===2&&metres>0&&distance(...points)>0?metres/distance(...points):0;

export function validContour(points){
 if(points.length<3)return false;
 const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const intersects=(a,b,c,d)=>{
  const between=(p,x,y)=>p.x>=Math.min(x.x,y.x)&&p.x<=Math.max(x.x,y.x)&&p.y>=Math.min(x.y,y.y)&&p.y<=Math.max(x.y,y.y);
  const p=orient(a,b,c),q=orient(a,b,d),r=orient(c,d,a),s=orient(c,d,b);
  return (p===0&&between(c,a,b))||(q===0&&between(d,a,b))||(r===0&&between(a,c,d))||
   (s===0&&between(b,c,d))||(p*q<0&&r*s<0);
 };
 for(let i=0;i<points.length;i++){
  const next=(i+1)%points.length;
  if(distance(points[i],points[next])<.01)return false;
  for(let j=i+2;j<points.length;j++){
   const end=(j+1)%points.length;
   if(end!==i&&intersects(points[i],points[next],points[j],points[end]))return false;
  }
 }
 return Math.abs(points.reduce((area,p,i)=>{const q=points[(i+1)%points.length];return area+p.x*q.y-p.y*q.x;},0))>1;
}

export function placement(phase,floor,element,scale){
 if(!Number.isSafeInteger(phase.quantity)||phase.quantity<1||phase.quantity>250)return null;
 const points=floor?.points??[];
 const a=points[phase.edge],b=points[(phase.edge+1)%points.length];
 const width=Number(element?.width)/1000,height=Number(element?.height)/1000;
 const clear=Number(phase.offset),gap=Number(phase.gap),bottom=Number(phase.bottom);
 if(!a||!b||!(width>0&&height>0&&scale>0)||![width,height,clear,gap,bottom].every(Number.isFinite)||
    !(clear>=0&&gap>=0&&bottom>=0))return null;
 const run=distance(a,b)*scale,required=clear+phase.quantity*width+(phase.quantity-1)*gap;
 if(required>run+1e-8||bottom+height>floor.height+1e-8)return null;
 const [start,end]=phase.reverse?[b,a]:[a,b];
 return Array.from({length:phase.quantity},(_,i)=>{
  const from=(clear+i*(width+gap))/run,to=from+width/run;
  return {a:{...interpolate(start,end,from),z:floor.z+bottom},b:{...interpolate(start,end,to),z:floor.z+bottom},height};
 });
}

export function sequence(phases){
 const daySteps=new Map();
 for(const phase of phases){
  const count=phase.kind==='pose'?Math.ceil(phase.quantity/phase.rate):1;
  for(let i=0;i<count;i++){
   const day=phase.day+i;
   const tasks=daySteps.get(day)??[];
   const first=i*phase.rate;
   const units=phase.kind==='pose'?Math.min(phase.rate,phase.quantity-first):1;
   for(let unit=0;unit<units;unit++)tasks.push({phase,index:phase.kind==='pose'?first+unit:null});
   daySteps.set(day,tasks);
  }
 }
 return [...daySteps].sort(([a],[b])=>a-b).map(([day,tasks])=>({day,tasks}));
}

export function liftPosition(load,pickup,progress,clearHeight=2){
 const target=interpolate(load.a,load.b,.5);
 const altitude=Math.max(target.z,0)+clearHeight;
 const path=[{...pickup,z:0},{...pickup,z:altitude},{...target,z:altitude},target];
 const step=Math.min(2,Math.floor(Math.max(0,progress)*3));
 return {path,position:interpolate(path[step],path[step+1],Math.min(1,Math.max(0,progress*3-step)))};
}
