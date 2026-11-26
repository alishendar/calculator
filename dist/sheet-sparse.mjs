// Six degrees of freedom per shell node. Store only connected node pairs.
export class SheetSparseMatrix{
 constructor(n){
  this.n=n;
  this.blocks=Array.from({length:n/6},()=>new Map());
 }
 add(i,j,value){
  if(!value)return;
  if(i<j)[i,j]=[j,i];
  const row=this.blocks[Math.floor(i/6)],column=Math.floor(j/6);
  let block=row.get(column);
  if(!block){block=new Float64Array(36);row.set(column,block);}
  block[(i%6)*6+j%6]+=value;
 }
 diagonal(i){
  const node=Math.floor(i/6);
  return this.blocks[node].get(node)[(i%6)*7];
 }
 forEachLower(visit){
  this.blocks.forEach((row,a)=>{
   for(const [b,block] of row){
    for(let k=0;k<36;k++)if(block[k])visit(6*a+Math.floor(k/6),6*b+k%6,block[k]);
   }
  });
 }
 multiply(u){
  const out=new Float64Array(this.n);
  this.forEachLower((i,j,v)=>{out[i]+=v*u[j];if(i!==j)out[j]+=v*u[i];});
  return out;
 }
}
