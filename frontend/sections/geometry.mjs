export const rotation=angle=>{const a=(angle||0)*Math.PI/180;return {c:Math.cos(a),s:Math.sin(a)};};
export function toLocal(y,z,angle=0){const {c,s}=rotation(angle);return [c*y+s*z,-s*y+c*z];}
export function toGlobal(y,z,angle=0){const {c,s}=rotation(angle);return [c*y-s*z,s*y+c*z];}
export function localActions(f,angle=f.roll??0){const [My,Mz]=toLocal(f.My,f.Mz,angle),[Vy,Vz]=toLocal(f.Vy,f.Vz,angle);return {...f,My,Mz,Vy,Vz,roll:0};}
export function inertiaGlobal(p,angle=0){const {c,s}=rotation(angle),v=p.Iyz||0;return {Iy:p.Iz*s*s+p.Iy*c*c+2*v*s*c,Iz:p.Iz*c*c+p.Iy*s*s-2*v*s*c,Iyz:(p.Iz-p.Iy)*s*c+v*(c*c-s*s)};}
export function compliance(s){const p=inertiaGlobal(s.section,s.roll),k=s.E*1e-5,D=p.Iy*p.Iz-p.Iyz*p.Iyz;return {yy:p.Iy/D/k,yz:-p.Iyz/D/k,zz:p.Iz/D/k};}
export function normalParts(p,f,y,z){
 const N=f.N*10/p.A;
 if(p.shape!=='FOLD')return {N,My:f.My*1000/p.Wy*2*z/p.h,Mz:-f.Mz*1000/p.Wz*2*y/p.b};
 const Iy=p.Iy*1e4,Iz=p.Iz*1e4,Iyz=p.Iyz*1e4,D=Iy*Iz-Iyz*Iyz;
 return {N,My:f.My*1e6*(Iz*z-Iyz*y)/D,Mz:f.Mz*1e6*(Iyz*z-Iy*y)/D};
}
export function polygonProperties(points){let a=0,cy=0,cz=0,iy=0,iz=0,iyz=0;points.forEach(([y,z],i)=>{const [v,w]=points[(i+1)%points.length],q=y*w-v*z;a+=q;cy+=(y+v)*q;cz+=(z+w)*q;iy+=(z*z+z*w+w*w)*q;iz+=(y*y+y*v+v*v)*q;iyz+=(2*y*z+y*w+v*z+2*v*w)*q;});const A=a/2,Y=cy/(6*A),Z=cz/(6*A),sign=Math.sign(A);return {A:Math.abs(A),cy:Y,cz:Z,Iy:sign*(iy/12-A*Z*Z),Iz:sign*(iz/12-A*Y*Y),Iyz:sign*(iyz/24-A*Y*Z)};}
export function polygonContains(loop,y,z){let inside=false;for(let i=0,j=loop.length-1;i<loop.length;j=i++){const [a,b]=loop[i],[c,d]=loop[j];if((b>z)!==(d>z)&&y<(c-a)*(z-b)/(d-b)+a)inside=!inside;const cross=(y-a)*(d-b)-(z-b)*(c-a);if(Math.abs(cross)<1e-7&&y>=Math.min(a,c)-1e-8&&y<=Math.max(a,c)+1e-8&&z>=Math.min(b,d)-1e-8&&z<=Math.max(b,d)+1e-8)return true;}return inside;}
// Exact Saint-Venant rectangle torsion constant, 60 odd Fourier terms. cm4.
export function rectangleJ(b,h){const B=Math.max(b,h),H=Math.min(b,h);let sum=0;for(let k=0;k<60;k++){const n=2*k+1;sum+=Math.tanh(n*Math.PI*B/(2*H))/n**5;}return B*H**3/3*(1-192*H/(Math.PI**5*B)*sum)/1e4;}
