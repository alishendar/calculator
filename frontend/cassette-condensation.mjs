import {SheetBandMatrix} from './cassette-shell-band.mjs';
import {PagedSheetFactor} from './sheet-factor-storage.mjs';

// Eliminate the elastic interior once. Only the Y/Z translations on the seats
// enter the unilateral iterations. The Schur complement retains their full coupling.
export function condenseSleeves(K,F,contactDofs,gauge,nodes,order,storage){
 const n=F.length,kept=[...new Set(contactDofs)].sort((a,b)=>a-b),nf=n-kept.length;
 const keep=new Set(kept),sequence=[];
 const fixed=gauge instanceof Set?gauge:new Set([gauge]);
 const neighbors=nodes.map(()=>new Set());
 const nodeAt=new Int32Array(nodes.length);
 order.forEach((position,id)=>{nodeAt[position]=id;});
 function entries(fn){
  if(K.forEachLower){
   K.forEachLower((i,j,v)=>{if(i===j||!fixed.has(i)&&!fixed.has(j))fn(i,j,v);});
   return;
  }
  for(let i=0;i<n;i++){
   const row=K.rows[i],end=Math.min(i,K.bw);
   for(let d=0;d<=end;d++){
    const j=i-d;
    if(row[d]&&(!fixed.has(i)&&!fixed.has(j)||i===j))fn(i,j,row[d]);
   }
  }
 }
 entries((i,j)=>{
  if(i%6||j%6||i===j)return;
  const a=nodeAt[i/6],b=nodeAt[j/6];neighbors[a].add(b);neighbors[b].add(a);
 });
 // Geometric separators reduce fill relative to a full-width band on a fine return.
 function visit(ids){
  if(ids.length<32){sequence.push(...ids);return;}
  let best;
  for(const axis of [0,1,2]){
   const sorted=[...ids].sort((a,b)=>nodes[a][axis]-nodes[b][axis]||order[a]-order[b]);
   const mid=sorted.length>>1,left=sorted.slice(0,mid),right=sorted.slice(mid),leftSet=new Set(left);
   const inner=[],boundary=[];
   for(const id of right)([...neighbors[id]].some(q=>leftSet.has(q))?boundary:inner).push(id);
   if(!best||boundary.length<best.boundary.length)best={left,inner,boundary};
  }
  visit(best.left);visit(best.inner);sequence.push(...best.boundary);
 }
 visit(Array.from(order.keys()));
 const permutation=new Int32Array(n),source=[];
 for(const id of sequence)for(let d=0;d<6;d++){const i=order[id]*6+d;if(!keep.has(i))source.push(i);}
 for(const i of kept)source.push(i);
 source.forEach((id,j)=>permutation[id]=j);
 const scales=Float64Array.from(source,(id,j)=>j<nf?1/Math.sqrt(K.diagonal?K.diagonal(id):K.rows[id][0]):1);
 const offsets=new Int32Array(n+1);
 entries((i,j)=>offsets[Math.max(permutation[i],permutation[j])+1]++);
 for(let k=0;k<n;k++)offsets[k+1]+=offsets[k];
 const ptr=offsets.slice(),indices=new Int32Array(offsets[n]),values=new Float64Array(indices.length);
 entries((i,j,v)=>{
  const a=permutation[i],b=permutation[j],index=ptr[Math.max(a,b)]++;
  indices[index]=Math.min(a,b);values[index]=v*scales[a]*scales[b];
 });
 const parent=new Int32Array(nf).fill(-1),seen=new Int32Array(nf).fill(-1),counts=new Int32Array(nf);
 for(let k=0;k<n;k++){
  for(let entry=offsets[k];entry<offsets[k+1];entry++){
   let i=indices[entry];
   while(i<k&&i<nf&&seen[i]!==k){
    if(parent[i]<0)parent[i]=k;
    counts[i]++;seen[i]=k;i=parent[i];
   }
  }
 }
 const starts=new Float64Array(nf+1);
 for(let i=0;i<nf;i++)starts[i+1]=starts[i]+counts[i];
 const size=starts[nf],end=starts.slice();
 const useDisk=storage?.file && size>(storage.memoryEntries??24e6);
 if(!useDisk && size>90e6)throw Error('Ce maillage nécessite le stockage temporaire sur disque. Ouvre l’outil en HTTPS ou sur localhost dans un navigateur autorisant le stockage du site.');
 const disk=useDisk?new PagedSheetFactor(size,storage.file,storage.pageSize,storage.maxPages):null;
 if(disk)storage.onDisk?.(size*12);
 const L=disk?null:new Float64Array(size),rows=disk?null:new Int32Array(size);
 const work=new Float64Array(n),diag=new Float64Array(nf),pattern=new Int32Array(nf),path=new Int32Array(nf);
 const S=new SheetBandMatrix(kept.length,kept.length-1);
 seen.fill(-1);
 for(let k=0;k<n;k++){
  let top=nf;
  for(let entry=offsets[k];entry<offsets[k+1];entry++){
   let i=indices[entry],len=0;work[i]+=values[entry];
   while(i<k&&i<nf&&seen[i]!==k){path[len++]=i;seen[i]=k;i=parent[i];}
   while(len)pattern[--top]=path[--len];
  }
  let pivot=work[k];work[k]=0;
  for(;top<nf;top++){
   const i=pattern[top],v=work[i];work[i]=0;
   if(disk)disk.scatter(starts[i],end[i],work,v);
   else for(let t=starts[i];t<end[i];t++)work[rows[t]]-=L[t]*v;
   const l=v/diag[i];pivot-=l*v;
   if(disk)disk.set(end[i],k,l);
   else{rows[end[i]]=k;L[end[i]]=l;}
   end[i]++;
  }
  if(k<nf){
   if(!(pivot>1e-15))throw Error('Coque instable avant résolution du contact. Vérifie la géométrie et les douilles.');
   diag[k]=pivot;
  }else{
   for(let j=nf;j<k;j++){S.add(k-nf,j-nf,work[j]);work[j]=0;}
   S.add(k-nf,k-nf,pivot);
  }
 }
 const rhs=Float64Array.from(source,(id,k)=>fixed.has(id)?0:F[id]*scales[k]);
 for(let i=0;i<nf;i++){
  if(disk)disk.scatter(starts[i],end[i],rhs,rhs[i]);
  else for(let j=starts[i];j<end[i];j++)rhs[rows[j]]-=L[j]*rhs[i];
 }
 return {S,load:rhs.slice(nf),index:id=>permutation[id]-nf,recover(boundary){
  const solution=rhs.slice(),U=new Float64Array(n);solution.set(boundary,nf);
  for(let i=nf-1;i>=0;i--){
   let x=solution[i]/diag[i];
   if(disk)x=disk.subtractDot(starts[i],end[i],solution,x);
   else for(let j=starts[i];j<end[i];j++)x-=L[j]*solution[rows[j]];
   solution[i]=x;
  }
  source.forEach((id,i)=>{U[id]=solution[i]*scales[i];});
  return U;
 }};
}
