import test from 'node:test';
import assert from 'node:assert/strict';
import {foldedSheetSolve} from '../frontend/cassette-shell.mjs';
import {bayonet} from '../frontend/cassette-drawing.mjs';

const options={
 width:350,height:800,E:70000,nu:.3,thickness:2,gamma:1,levels:[90,710],
 returns:{left:50,right:50,top:35,bottom:35},fixingOffsets:{left:32,right:32},
 notchHeight:15,nx:8,ny:8,foldDivisions:4
};
const near=(actual,expected,tolerance=1e-4)=>assert.ok(Math.abs(actual-expected)<tolerance,
 `Expected ${actual} within ${tolerance} of ${expected}`);

test('wind reversal transfers compression to the opposite lip while gravity stays downward',()=>{
 for(const pressure of [.001177,-.001618]){
  const verticalForce=32,shell=foldedSheetSolve({...options,pressure,verticalForce});
  const appliedY=pressure*options.width*options.height;
  let totalY=0,totalZ=0,momentZ=0;
  for(const r of shell.reactions){
   const assigned=r.contact;
   assert.ok(assigned.length);
   let fy=0,fz=0;
   for(const c of assigned){
    const p=shell.surfaceNodes[c.node];
    const ny=(p.y-r.y)/bayonet.radius;
    const clearance=bayonet.radius-bayonet.axis/2;
    const nz=(p.z-r.z+clearance)/bayonet.radius;
    const opening=clearance*(1-nz)+ny*p.w+nz*p.uz;
    assert.ok(opening<=1e-7&&opening>-.01);
    assert.ok(c.force>0);
    assert.equal(Math.sign(ny),-Math.sign(pressure));
    fy-=ny*c.force;fz-=nz*c.force;momentZ-=p.x*ny*c.force;
   }
   near(fy,r.force);near(fz,r.fz);totalY+=fy;totalZ+=fz;
  }
  near(totalY,appliedY);near(totalZ,-verticalForce);
  near(momentZ,appliedY*options.width/2,.02);
  assert.ok(shell.residual<1e-4);
 }
});

test('gravity, wind only and an unloaded seated cassette',()=>{
 for(const [pressure,verticalForce] of [[0,32],[.001,0],[0,0]]){
  const shell=foldedSheetSolve({...options,pressure,verticalForce});
  near(shell.reactions.reduce((v,r)=>v+r.force,0),pressure*options.width*options.height);
  near(shell.reactions.reduce((v,r)=>v+r.fz,0),-verticalForce);
  if(!pressure&&!verticalForce){near(shell.sigma,0);near(shell.delta,0);}
 }
});
