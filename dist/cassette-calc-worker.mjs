import {foldedSheetSolve} from './cassette-shell.mjs?v=raffinement-local';

self.onmessage=({data})=>{
 for(const [key,options] of data){
  try{
   const {pointFields,...result}=foldedSheetSolve(options);
   self.postMessage({key,result});
  }catch(error){
   self.postMessage({key,error:error.message});
  }
 }
};
