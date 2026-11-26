// Store the same Float64 factors and Int32 row indices in bounded, reusable pages.
// The dedicated solver worker owns the scratch file for the duration of one solve.
export class PagedSheetFactor{
 constructor(count,file,pageSize=8192,maxPages=1024){
  this.file=file;
  this.pageSize=pageSize;
  this.maxPages=maxPages;
  this.pages=new Map();
  this.written=new Uint8Array(Math.ceil(count/pageSize));
 }
 page(id){
  let page=this.pages.get(id);
  if(page){
   if(this.recent===id)return page;
   this.pages.delete(id);
  }else{
   if(this.pages.size===this.maxPages){
    const oldest=this.pages.keys().next().value;
    page=this.pages.get(oldest);
    this.pages.delete(oldest);
    if(page.dirty){
     const bytes=this.file.write(page.bytes,{at:oldest*page.bytes.length});
     if(bytes!==page.bytes.length)throw Error('Écriture incomplète du fichier temporaire du solveur.');
     this.written[oldest]=1;
    }
   }else{
    const buffer=new ArrayBuffer(this.pageSize*12);
    page={bytes:new Uint8Array(buffer),values:new Float64Array(buffer,0,this.pageSize),
     rows:new Int32Array(buffer,this.pageSize*8)};
   }
   if(this.written[id]){
    const bytes=this.file.read(page.bytes,{at:id*page.bytes.length});
    if(bytes!==page.bytes.length)throw Error('Lecture incomplète du fichier temporaire du solveur.');
   }
   // Unwritten slots are never read: column ends advance only after set().
   page.dirty=false;
  }
  this.recent=id;
  this.pages.set(id,page);
  return page;
 }
 set(index,row,value){
  const p=this.page(Math.floor(index/this.pageSize)),i=index%this.pageSize;
  p.rows[i]=row;p.values[i]=value;p.dirty=true;
 }
 scatter(start,end,vector,coefficient){
  while(start<end){
   const pageId=Math.floor(start/this.pageSize),p=this.page(pageId),base=pageId*this.pageSize;
   const stop=Math.min(end-base,this.pageSize);
   for(let j=start-base;j<stop;j++)vector[p.rows[j]]-=p.values[j]*coefficient;
   start=base+stop;
  }
 }
 subtractDot(start,end,vector,value){
  while(start<end){
   const pageId=Math.floor(start/this.pageSize),p=this.page(pageId),base=pageId*this.pageSize;
   const stop=Math.min(end-base,this.pageSize);
   for(let j=start-base;j<stop;j++)value-=p.values[j]*vector[p.rows[j]];
   start=base+stop;
  }
  return value;
 }
}

export async function withSheetScratch(enabled,solve,onDisk){
 if(!enabled)return solve();
 let directory,file,name;
 try{
  const root=await navigator.storage.getDirectory();
  directory=await root.getDirectoryHandle('sottas-solveur',{create:true});
  // An interrupted tab can leave a file. Locked files belong to a running worker.
  for await(const entry of directory.keys()){
   const stamp=/^factor-(\d+)-[\da-f-]+$/.exec(entry);
   if(stamp && Date.now()-Number(stamp[1])>86400000)await directory.removeEntry(entry).catch(()=>{});
  }
  name='factor-'+Date.now()+'-'+crypto.randomUUID();
  const handle=await directory.getFileHandle(name,{create:true});
  file=await handle.createSyncAccessHandle();
 }catch{/* In-memory solves still work when private storage is unavailable. */}
 try{
  return solve(file?{file,onDisk}:undefined);
 }catch(error){
  if(error.name==='QuotaExceededError')throw Error('Espace disque temporaire insuffisant. Libère de la place puis relance le même maillage.');
  throw error;
 }finally{
  try{file?.close();}finally{if(name)await directory.removeEntry(name).catch(()=>{});}
 }
}
