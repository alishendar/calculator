import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {claddingSupport,checkCladding} from '../frontend/facade-ventilee/cladding.mjs';

const data=JSON.parse(readFileSync(new URL('../frontend/facade-ventilee/data/cladding.json',import.meta.url)));
const model={v:{o1:'H',o2:'V'},r:{hasF2:true,f1pos:[0,2.2,4.4],f2pos:[0,1.4,2.8,4.2]}};
const state={mode:'bank',productId:'SP_27_111-Acier-0.7',spansCount:3,limit:300,endSupport:40,midSupport:60,confirmed:true};
test('horizontal sheets span between the outer vertical rails and use the matching table',()=>{
 const support=claddingSupport(model,'H',3);
 assert.equal(support.rail,'F2');
 assert.deepEqual(support.issues,[]);
 const result=checkCladding(data,state,1,support);
 assert.equal(result.referenceSpan,1.4);
 assert.equal(result.pass,true);
 assert.equal(checkCladding(data,state,100,support).pass,false);
});
test('one layer, parallel ribs, unequal spans and missing orientation',()=>{
 const single={...model,r:{...model.r,hasF2:false}};
 assert.equal(claddingSupport(single,'V',2).rail,'F1');
 assert.equal(claddingSupport(single,'V',2).span,2.2);
 for(const pose of ['V','']){
  assert.equal(checkCladding(data,state,1,claddingSupport(model,pose,3)).pass,null);
 }
 assert.ok(claddingSupport({...model,r:{...model.r,f2pos:[0,1,2,2.5]}},'H',3).issues.length);
});

test('a short span uses the first published capacity without increasing it',()=>{
 const sheet={...state,spansCount:1,span:0.8};
 const check=(changes={},wind=0.8)=>checkCladding(data,{...sheet,...changes},wind);
 const short=check();
 assert.equal(short.belowMinimum,true);
 assert.equal(short.referenceSpan,1.2);
 assert.equal(short.capacity,2.07);
 assert.equal(short.pass,true);
 assert.equal(check({},2.07).pass,true);
 assert.equal(check({},2.08).pass,false);
 assert.equal(check({endSupport:30}).narrow,true);
 assert.equal(check({confirmed:false}).loadPass,true);
 assert.equal(check({confirmed:false}).pass,null);
 assert.equal(check({span:1.2}).belowMinimum,false);
 assert.equal(check({span:4.1}).capacity,null);
 assert.equal(check({span:0}).referenceSpan,null);
});

test('the Montana aluminium table checks pressure and requires documentation for suction',()=>{
 const sheet={...state,productId:'SP_27_111-Aluminium-0.8',spansCount:1,span:1.2};
 const pressure=checkCladding(data,sheet,.75,undefined,{direction:'pressure'});
 assert.equal(pressure.capacity,.78);
 assert.equal(pressure.pass,true);
 assert.equal(checkCladding(data,sheet,.75,undefined,{direction:'suction'}).pass,null);
 const documented={...sheet,resistanceMode:'manual',manualCapacity:.8,manualReference:'Fiche de succion du montage'};
 assert.equal(checkCladding(data,documented,.75,undefined,{direction:'suction'}).pass,true);
 assert.equal(checkCladding(data,sheet,.75,undefined,{seismic:true}).pass,null);
});
