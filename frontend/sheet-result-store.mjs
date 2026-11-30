export async function storedSheetResult(key,result){
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open('sottas-parapet-results',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('cases');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('cases',result?'readwrite':'readonly'),store=tx.objectStore('cases');
   const request=result?store.put(result,key):store.get(key);
   tx.oncomplete=()=>resolve(request.result);
   tx.onabort=()=>reject(tx.error??request.error);
  });
 }finally{db.close();}
}
