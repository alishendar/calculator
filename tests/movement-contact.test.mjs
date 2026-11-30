import test from 'node:test';
import assert from 'node:assert/strict';
import {panelsTouch} from '../frontend/movement-workspace.mjs';

test('Le contact inclut les bords et tient compte de la profondeur et de la rotation',()=>{
 const panel=(x,z,near=0)=>({outline:[[x,z],[x+100,z],[x+100,z+200],[x,z+200]],near,far:near+80});
 const a=panel(0,0);
 for(const [x,z] of [[100,0],[0,200],[100,200],[80,180]])assert.ok(panelsTouch(a,panel(x,z)));
 assert.equal(panelsTouch(a,panel(100.01,0)),false);
 assert.equal(panelsTouch(a,panel(0,0,81)),false);
 const tilted={...a,outline:[[90,230],[110,190],[190,230],[170,270]]};
 assert.equal(panelsTouch(a,tilted),false);
});
