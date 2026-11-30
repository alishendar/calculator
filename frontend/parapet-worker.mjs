import {solveParapet,parapetMeshes} from './parapet-solver.mjs?v=solveur-disque';
import {withSheetScratch} from './sheet-factor-storage.mjs';
self.onmessage=async({data})=>{
 try{
  const result=await withSheetScratch(parapetMeshes[data.meshPreset]?.step<=10,
   storage=>solveParapet(data,storage),
   ()=>self.postMessage({progress:'Maillage fin · factorisation sur disque en cours…'}));
  self.postMessage({result});
 }
 catch(error){self.postMessage({error:error.message});}
};
