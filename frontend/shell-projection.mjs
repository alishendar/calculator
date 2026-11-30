// Orthographic view. Positive depth is farther from the observer.
export function cameraProjection(rotation,tilt){
 const a=rotation*Math.PI/180,b=tilt*Math.PI/180;
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
 return (x,y,z)=>{
  const along=x*sa+y*ca;
  return [x*ca-y*sa,-z*cb-along*sb,along*cb-z*sb];
 };
}

export function hidesPoint(vertices,[x,y,depth],tolerance){
 for(let i=1;i+1<vertices.length;i++){
  const [a,b,c]=[vertices[0],vertices[i],vertices[i+1]];
  if(x<Math.min(a[0],b[0],c[0])||x>Math.max(a[0],b[0],c[0])||
     y<Math.min(a[1],b[1],c[1])||y>Math.max(a[1],b[1],c[1]))continue;
  const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;
  if(Math.abs(det)<1e-12)continue;
  const u=((x-a[0])*cy-(y-a[1])*cx)/det,v=(bx*(y-a[1])-by*(x-a[0]))/det;
  if(u>=-1e-8&&v>=-1e-8&&u+v<=1+1e-8&&a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])<depth-tolerance)return true;
 }
 return false;
}
