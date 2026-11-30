function pointDistance([x,y],[ax,ay],[bx,by]){
 const dx=bx-ax,dy=by-ay,length=dx*dx+dy*dy;
 const t=length?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/length)):0;
 return Math.hypot(x-ax-t*dx,y-ay-t*dy);
}
function segmentsTouch(a,b,c,d){
 if([0,1].some(i=>Math.max(a[i],b[i])<Math.min(c[i],d[i])||Math.max(c[i],d[i])<Math.min(a[i],b[i])))return false;
 const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;
}
export function eraserHits(points,a,b,radius){
 if(points.length===1)return pointDistance(points[0],a,b)<=radius;
 return points.slice(1).some((end,i)=>{
  const start=points[i];
  return segmentsTouch(a,b,start,end)||Math.min(pointDistance(a,start,end),pointDistance(b,start,end),pointDistance(start,a,b),pointDistance(end,a,b))<=radius;
 });
}
function inside([x,y],polygon){
 let result=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const [ax,ay]=polygon[i],[bx,by]=polygon[j];
  if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)result=!result;
 }
 return result;
}
export function lassoHits(points,polygon,closed=false){
 if(polygon.length<3)return false;
 if(points.some(p=>inside(p,polygon)))return true;
 if(closed&&polygon.some(p=>inside(p,points)))return true;
 const path=closed?[...points,points[0]]:points;
 return path.slice(1).some((p,i)=>polygon.some((a,j)=>segmentsTouch(path[i],p,a,polygon[(j+1)%polygon.length])));
}


export const lassoContains=(corners,polygon)=>polygon.length>=3&&corners.every(p=>inside(p,polygon));

export function transformSketchPoint([x,y],[cx,cy],scale,angle){
 const radians=angle*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
 return [cx+scale*((x-cx)*cos-(y-cy)*sin),cy+scale*((x-cx)*sin+(y-cy)*cos)];
}
