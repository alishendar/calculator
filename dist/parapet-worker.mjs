import {solveParapet} from './parapet-solver.mjs?v=charges-3d';
self.onmessage=({data})=>{
 try{self.postMessage({result:solveParapet(data)});}
 catch(error){self.postMessage({error:error.message});}
};
