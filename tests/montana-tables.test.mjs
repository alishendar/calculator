import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {montanaPanels,montanaPanelSource,montanaAdmissibleRows} from '../frontend/sandwich-catalog.mjs';
import {evaluatePanel} from '../frontend/sandwich-workspace.mjs';

const panel=id=>montanaPanels.find(p=>p.id===id);
test('every catalogued panel has its PDF and tables for the three support layouts',()=>{
 for(const p of montanaPanels){
  const url=new URL(montanaPanelSource(p));
  assert.match(url.hash,/^#page=[1-3]$/);
  url.hash='';
  assert.equal(readFileSync(url).subarray(0,4).toString(),'%PDF');
  for(const layout of ['single','double','triple']){
   const rows=montanaAdmissibleRows(p,layout);
   assert.ok(rows.some(r=>r.pressure>0));
   assert.ok(rows.some(r=>r.suction>0));
   assert.ok(rows.every((row,i)=>i===0||rows[i-1].span<row.span));
  }
 }
});

test('Montana wall example, unlimited bearings, blank cells and suction',()=>{
 const wall=montanaAdmissibleRows(panel('MTW V 120/1000'),'triple');
 assert.deepEqual(wall.find(r=>r.span===4.5),{span:4.5,pressure:1.8,suction:1.38,end:40,middle:78});
 const wide=montanaAdmissibleRows(panel('MTW V 100/1000'),'double','variable');
 assert.deepEqual(wide[0],{span:1.5,pressure:7.66,suction:7.67,end:66,middle:132});
 assert.equal(evaluatePanel(wide,{span:5.25,load:1,checkSupports:false}).status,'untabled');
 assert.equal(evaluatePanel(wide,{span:5.25,load:-.8,checkSupports:false}).status,'pass');
});
test('roof tables preserve the split decimal cell and the Eco panel on the SL sheet',()=>{
 const tl=montanaAdmissibleRows(panel('MTD TL 105/1000'),'triple');
 assert.deepEqual(tl.find(r=>r.span===4),{span:4,pressure:1,suction:1.1,end:40,middle:60});
 const eco=montanaAdmissibleRows(panel('MTD SG 83/1000 Eco'),'single');
 assert.deepEqual(eco[0],{span:1.5,pressure:1.97,suction:2.31,end:60,middle:null});
});
