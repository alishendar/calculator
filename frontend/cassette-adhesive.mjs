import {SheetBandMatrix} from './cassette-shell-band.mjs';
import {polygonProperties} from './sections/geometry.mjs';

const gauss=[[-.8611363116,.3478548451],[-.3399810436,.6521451549],[.3399810436,.6521451549],[.8611363116,.3478548451]];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);

// Two Euler–Bernoulli beams linked by distributed shear and normal springs.
// DOFs per node: axial, transverse and rotation, first for the sheet, then the rib.
export function solveReinforcement({length,tributary,sheetThickness,sheetE,ribE,boundary,contacts,adhesive,pressure,elements=120}){
 const {thickness:t,E,G}=adhesive;
 const bondWidth=contacts.reduce((sum,[a,b])=>sum+Math.abs(b[0]-a[0]),0);
 if(![length,tributary,sheetThickness,sheetE,ribE,t,E,G,bondWidth].every(v=>Number.isFinite(v)&&v>0)||!Number.isFinite(pressure))
  throw Error('Complète l’épaisseur et les modules E et G du collage ainsi que la géométrie du renfort.');
 const rib=polygonProperties(boundary);
 const axial=[sheetE*tributary*sheetThickness,ribE*rib.A];
 const bending=[sheetE*tributary*sheetThickness**3/12,ribE*rib.Iy];
 const offset=[sheetThickness/2+t/2,-(rib.cz+t/2)];
 const q=pressure*tributary/1000;
 const step=length/elements,n=(elements+1)*6,K=new SheetBandMatrix(n,11),F=new Float64Array(n);
 const basis=s=>{
  const h=[1-3*s*s+2*s**3,step*(s-2*s*s+s**3),3*s*s-2*s**3,step*(-s*s+s**3)];
  const d=[(-6*s+6*s*s)/step,1-4*s+3*s*s,(6*s-6*s*s)/step,-2*s+3*s*s];
  const dd=[(-6+12*s)/step**2,(-4+6*s)/step,(6-12*s)/step**2,(-2+6*s)/step];
  const vectors=[0,3].map(j=>{
   const linear=Array(12).fill(0),gradient=[...linear],normal=[...linear],slope=[...linear],curvature=[...linear];
   linear[j]=1-s;linear[j+6]=s;gradient[j]=-1/step;gradient[j+6]=1/step;
   [j+1,j+2,j+7,j+8].forEach((id,i)=>{normal[id]=h[i];slope[id]=d[i];curvature[id]=dd[i];});
   return {linear,gradient,normal,slope,curvature};
  });
  const [a,b]=vectors;
  return {vectors,opening:b.normal.map((v,i)=>v-a.normal[i]),
   slip:b.linear.map((v,i)=>v-a.linear[i]-offset[1]*b.slope[i]+offset[0]*a.slope[i])};
 };
 for(let e=0;e<elements;e++)for(const [abscissa,weight] of gauss){
  const {vectors,opening,slip}=basis((1+abscissa)/2),w=weight*step/2;
  const terms=[[opening,bondWidth*E/t],[slip,bondWidth*G/t]];
  vectors.forEach(({gradient,curvature},i)=>terms.push([gradient,axial[i]],[curvature,bending[i]]));
  for(let i=0;i<12;i++){
   F[6*e+i]+=q*vectors[0].normal[i]*w;
   for(let j=0;j<=i;j++)K.add(6*e+i,6*e+j,w*terms.reduce((sum,[v,k])=>sum+k*v[i]*v[j],0));
  }
 }
 const fixed=new Set([0,1,n-5]); // Sheet: pin and roller. Reinforcement ends free.
 const U=K.solve(F,fixed);
 const rows=[];
 let transferredShear=0,transferredNormal=0;
 const fibres=[Math.min(...boundary.map(p=>p[1]))-rib.cz,Math.max(...boundary.map(p=>p[1]))-rib.cz];
 for(let e=0;e<elements;e++){
  const u=U.subarray(6*e,6*e+12);
  const integralNormal=s=>gauss.reduce((sum,[a,w])=>
   sum+w*bondWidth*E/t*dot(basis((1+a)*s/2).opening,u)*s*step/2,0);
  const normalAtStart=transferredNormal;
  for(const [s,weight] of [[0,0],...gauss.map(([a,w])=>[(a+1)/2,w]),[1,0]]){
   const {slip,opening,vectors}=basis(s),tau=G/t*dot(slip,u),sigma=E/t*dot(opening,u);
   transferredShear+=Math.abs(tau)*bondWidth*weight*step/2;
   transferredNormal+=sigma*bondWidth*weight*step/2;
   const ribBasis=vectors[1];
   const ribMoment=bending[1]*dot(ribBasis.curvature,u),ribAxial=axial[1]*dot(ribBasis.gradient,u);
   // M = EI w″, hence V = M′ and V′ = -qNormal, starting at the free end.
   const ribShear=-(normalAtStart+integralNormal(s));
   const ribStress=Math.max(...fibres.map(z=>Math.abs(ribAxial/rib.A-ribMoment*z/rib.Iy)));
   rows.push({x:(e+s)*step,tau,sigma,qShear:tau*bondWidth,qNormal:sigma*bondWidth,
    ribMoment,ribAxial,ribShear,ribStress,deflection:dot(vectors[0].normal,u)});
  }
 }
 const internal=K.multiply(U);
 return {rows,bondWidth,transferredShear,transferredNormal,balance:internal[1]-F[1]+internal[n-5]-F[n-5]+q*length};
}
