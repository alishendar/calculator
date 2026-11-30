import {foldedSheetSolve} from './cassette-shell.mjs?v=solveur-disque';
import {withSheetScratch} from './sheet-factor-storage.mjs';

self.onmessage=async({data})=>{
 for(const [key,options] of data){
  try{
   const {pointFields,...result}=await withSheetScratch(options.targetStep!=null,
    storage=>foldedSheetSolve({...options,includePointFields:false},storage),
    ()=>self.postMessage({progress:'Maillage fin · factorisation sur disque en cours…'}));
   self.postMessage({key,result});
  }catch(error){
   self.postMessage({key,error:error.message});
  }
 }
};
