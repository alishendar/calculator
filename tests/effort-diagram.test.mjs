import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courseModel,solve} from '../frontend/atelier-poutres/mechanics.mjs';
import {sectionEffort,ordinateDirection,localEffortDirection} from '../frontend/effort-diagram.mjs';

const close=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-8,`${value} ≠ ${expected}`);

test('diagram convention reproduces the 10 m reference beam and the shear jumps',()=>{
 const result=solve(courseModel());
 const at=(x,key,side)=>sectionEffort(key,result.at(x,side)[key]);
 close(at(1,'N'),-16*Math.cos(Math.PI/6));
 close(at(2,'Vz','left'),20);
 close(at(2,'Vz','right'),0);
 close(at(5,'Vz','left'),0);
 close(at(5,'Vz','right'),-8);
 close(at(6,'N'),0);
 close(at(2,'My'),40);
 close(at(5,'My'),40);
 assert.ok(ordinateDirection('N')*at(1,'N')>0);
 assert.ok(ordinateDirection('Vz')*at(1,'Vz')>0);
 assert.ok(ordinateDirection('Vz')*at(6,'Vz')<0);
 assert.ok(ordinateDirection('My')*at(3,'My')>0);
});

test('positive shear and bending share the same transverse direction in each local plane',()=>{
 const axes=[[0,1,0],[0,0,1],[1,0,0]];
 for(const [shear,moment,axis] of [['Vy','Mz',1],['Vz','My',2]]){
  assert.deepEqual(localEffortDirection(axes,shear),axes[axis].map(v=>-v));
  assert.deepEqual(localEffortDirection(axes,moment),localEffortDirection(axes,shear));
 }
 close(sectionEffort('Vy',-20),20);
 close(sectionEffort('Mz',40),40);
});
