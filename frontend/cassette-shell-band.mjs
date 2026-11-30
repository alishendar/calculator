// Symmetric positive definite band matrix, diagonal scaling and Cholesky.
export class SheetBandMatrix{
 constructor(n,bw){this.n=n;this.bw=bw;this.rows=Array.from({length:n},()=>new Float64Array(bw+1));}
 add(i,j,v){if(i<j)[i,j]=[j,i];if(i-j>this.bw){if(Math.abs(v)>1e-10)throw Error('Bande de matrice insuffisante.');return;}this.rows[i][i-j]+=v;}
 multiply(u){const out=new Float64Array(this.n);for(let i=0;i<this.n;i++)for(let d=0;d<=Math.min(i,this.bw);d++){const j=i-d,v=this.rows[i][d];out[i]+=v*u[j];if(d)out[j]+=v*u[i];}return out;}
 solve(f,fixed){const n=this.n,bw=this.bw,L=Array.from({length:n},()=>new Float64Array(bw+1)),sc=Float64Array.from(this.rows,r=>Math.sqrt(r[0])),u=new Float64Array(n);for(let i=0;i<n;i++){if(!(sc[i]>0))throw Error('Matrice de tôle singulière : degré de liberté sans rigidité.');u[i]=fixed.has(i)?0:f[i]/sc[i];for(let j=Math.max(0,i-bw);j<=i;j++){let s=fixed.has(i)||fixed.has(j)?(i===j?1:0):this.rows[i][i-j]/(sc[i]*sc[j]);for(let k=Math.max(0,i-bw,j-bw);k<j;k++)s-=L[i][i-k]*L[j][j-k];if(i===j){if(!(s>1e-14))throw Error('Tôle : matrice singulière, vérifier les appuis.');L[i][0]=Math.sqrt(s);}else L[i][i-j]=s/L[j][0];}}for(let i=0;i<n;i++){for(let j=Math.max(0,i-bw);j<i;j++)u[i]-=L[i][i-j]*u[j];u[i]/=L[i][0];}for(let i=n-1;i>=0;i--){for(let j=i+1;j<=Math.min(n-1,i+bw);j++)u[i]-=L[j][j-i]*u[j];u[i]/=L[i][0];}return Float64Array.from(u,(v,i)=>v/sc[i]);}
 // Overwrites the matrix with its scaled factor. Keep the reaction rows before calling.
 solveInPlace(f,fixed){
  const {n,bw,rows}=this;
  const scale=Float64Array.from(rows,row=>1/Math.sqrt(row[0]));
  const blocked=Uint8Array.from(scale,(_,i)=>fixed.has(i)?1:0);
  const u=Float64Array.from(f,(value,i)=>blocked[i]?0:value*scale[i]);
  for(let i=0;i<n;i++){
   const row=rows[i],first=Math.max(0,i-bw);
   if(!Number.isFinite(scale[i]))throw Error('Tôle : degré de liberté sans rigidité.');
   if(blocked[i]){row.fill(0);row[0]=1;continue;}
   for(let j=first;j<i;j++){
    const d=i-j;
    if(blocked[j]){row[d]=0;continue;}
    const previous=rows[j];
    let value=row[d]*scale[i]*scale[j];
    for(let k=1;k<=j-first;k++)value-=row[d+k]*previous[k];
    row[d]=value/previous[0];
   }
   let diag=1;
   for(let k=1;k<=i-first;k++)diag-=row[k]*row[k];
   if(!(diag>1e-14))throw Error('Tôle : matrice singulière, vérifier les appuis.');
   row[0]=Math.sqrt(diag);
   for(let j=first;j<i;j++)u[i]-=row[i-j]*u[j];
   u[i]/=row[0];
  }
  for(let i=n-1;i>=0;i--){
   for(let j=i+1;j<=Math.min(n-1,i+bw);j++)u[i]-=rows[j][j-i]*u[j];
   u[i]/=rows[i][0];
  }
  for(let i=0;i<n;i++)u[i]*=scale[i];
  return u;
 }
}
