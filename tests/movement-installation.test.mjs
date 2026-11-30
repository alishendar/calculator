import test from 'node:test';
import assert from 'node:assert/strict';
import {movementChecks} from '../frontend/movement-workspace.mjs';

test('Pose à 30 jours, mouvement porté et course différentielle sous charge',()=>{
 const slab=(id,z,early,final,load)=>({id,z,tolerance:{z:0},moves:{early:{z:early},final:{z:final},load:{z:load}}});
 const study={slabs:[slab('bas',0,-4,-6,-2),slab('haut',3000,-10,-20,-3)],items:[
  {element:'e',lower:'bas',upper:'haut',datum:'upper',installStage:'early',travel:{z:{negative:50,positive:50}}}
 ]};
 const vertical=()=>movementChecks(study,[{id:'e'}]).rows.filter(r=>r[2].startsWith('Z')).map(r=>[r[3],r[6]]);
 assert.deepEqual(vertical(),[['0 à 0','0'],['8 à 8','-10'],['9 à 9','-13']]);
 study.commonDeformation=true;study.commonMoves=study.slabs[1].moves;
 assert.deepEqual(vertical(),[['0 à 0','0'],['0 à 0','-10'],['0 à 0','-13']]);
 study.sharedTolerance=true;study.commonTolerance={z:3};
 assert.deepEqual(vertical().at(-1),['-6 à 6','-13']);
 study.sharedTolerance=false;
 assert.deepEqual(vertical().at(-1),['0 à 0','-13']);
 delete study.commonMoves.load.z;
 assert.deepEqual(vertical().at(-1),['—','—']);
});
