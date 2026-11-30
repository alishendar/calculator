import assert from 'node:assert/strict';
import test from 'node:test';
import {condenseSleeves} from '../frontend/cassette-condensation.mjs';
import {SheetSparseMatrix} from '../frontend/sheet-sparse.mjs';

test('paging with eviction preserves the Schur complement, loads and recovered solution',()=>{
 const nodes=Array.from({length:12},(_,i)=>[i%4,Math.floor(i/4),0]);
 const order=Int32Array.from(nodes,(_,i)=>i);
 const K=new SheetSparseMatrix(nodes.length*6);
 const F=Float64Array.from({length:K.n},(_,i)=>Math.cos(i));
 for(let i=0;i<K.n;i++){
  K.add(i,i,8);
  for(const offset of [1,6,19])if(i>=offset)K.add(i,i-offset,-.5);
 }
 const pages=new Map();
 let reads=0;
 const file={
  write(bytes,{at}){pages.set(at,bytes.slice());return bytes.length;},
  read(bytes,{at}){reads++;bytes.set(pages.get(at));return bytes.length;}
 };
 const kept=[4,39,62];
 const args=[K,F,kept,new Set([0,7]),nodes,order];
 const memory=condenseSleeves(...args);
 const disk=condenseSleeves(...args,{file,pageSize:8,maxPages:2,memoryEntries:0});
 assert.deepEqual(disk.S.rows,memory.S.rows);
 assert.deepEqual(disk.load,memory.load);
 for(const boundary of [[0,0,0],[.01,.02,-.07]]){
  assert.deepEqual(disk.recover(boundary),memory.recover(boundary));
 }
 assert.ok(pages.size>2 && reads>0);
});
