import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

const html=readFileSync(new URL('../frontend/atelier-de-coupe/index.html',import.meta.url),'utf8');
const context=createContext({});
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(/globalThis\.(Geo|Repair|PDFEngine) =/.test(script))runInContext(script,context);
}
const {Geo,Repair}=context;
const path=points=>({points,closed:false});
const rectangle=path([[.3,0],[4,0],[4,3],[0,3],[0,.2]]);

test('a line can be deselected between two junctions on the same PDF segment',()=>{
  const long=path([[0,0],[100,0]]);
  const pieces=Repair.splitAtJunctions(long,[path([[20,5],[20,0]]),path([[75,-10],[75,10]])]);
  assert.deepEqual(Array.from(pieces,p=>Array.from(p.points,v=>v[0])),[[0,20],[20,75],[75,100]]);
});

test('an open line on a closed border can be excluded without changing its area',()=>{
  const ring={closed:true,points:[[0,0],[30,0],[100,0],[100,20],[0,20]]};
  const duplicate=path([[10,0],[90,0]]);
  const change=Repair.coveredLines([ring,duplicate]);
  assert.equal(change.excluded[0],duplicate);
  assert.equal(Geo.analyze([change.after]).area,2000);
  assert.equal(Repair.coveredLines([ring,path([[10,0],[90,1]])]),null);
});

test('a long doubled terminal edge closes without changing the section or filling a gap',()=>{
  const outline=path([[2,0],[10,0],[10,5],[0,5],[0,0],[8,0]]);
  const [change]=Repair.trimIntersections([outline],.1);
  assert.ok(change.after.closed);
  assert.equal(Geo.analyze([change.after]).area,50);
  assert.equal(Geo.analyze([change.after]).contours[0].perimeter,30);
  const gap=[path([[0,0],[2,0]]),path([[8,0],[10,0]])];
  const distinct=[path([[0,0],[8,0]]),path([[2,.02],[10,.02]])];
  assert.equal(Repair.trimIntersections(gap,.1).length,0);
  assert.equal(Repair.trimIntersections(distinct,.1).length,0);
});

test('a hollow profile separates external and internal lengths and measures overall dimensions',()=>{
  const rect=(x,y,w,h)=>({closed:true,points:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]});
  const result=Geo.analyze([rect(8,12,120,60),rect(13,17,53,50),rect(70,17,53,50)]);
  assert.ok(result.ok);
  assert.equal(result.width,120);
  assert.equal(result.height,60);
  assert.equal(result.area,1900);
  assert.equal(result.contours.find(c=>!c.interior).perimeter,360);
  assert.deepEqual(Array.from(result.contours.filter(c=>c.interior),c=>c.perimeter),[206,206]);
});

test('a missing corner follows its two edges and restores the rectangle area',()=>{
  assert.equal(Geo.analyze([rectangle]).openContours.length,1);
  const {bridges}=Repair.suggest([rectangle],1);
  assert.equal(bridges.length,1);
  assert.equal(bridges[0].points.length,3);
  assert.ok(Math.hypot(...bridges[0].points[1])<1e-12);
  assert.ok(Math.abs(Geo.analyze([rectangle,...bridges]).area-12)<1e-12);
  assert.equal(Repair.suggest([rectangle],.4).bridges.length,0);
});
test('a crossing prevents a corner and the closest of competing tips is joined',()=>{
  const barrier=path([[.1,-2],[.1,2]]);
  assert.equal(Repair.suggest([rectangle,barrier],1).bridges.length,0);
  const pieces=[path([[-2,0],[0,0]]),path([[.2,0],[2,0]]),path([[.32,.25],[2,1]])];
  const {bridges}=Repair.suggest(pieces,1);
  assert.equal(bridges.length,1);
  assert.deepEqual(Array.from(bridges[0].points,p=>Array.from(p)),[[0,0],[.2,0]]);
});
test('only contours still open after joining are reported',()=>{
  const outline=[path([[0,0],[2,0]]),path([[2,0],[2,2],[0,2],[0,0]])];
  const result=Geo.analyze([...outline,path([[4,1],[4,2]])]);
  assert.equal(result.openContours.length,1);
  assert.equal(result.openContours[0].points[0][0],4);
});

test('PDF drawing order closes a fragmented outline and keeps a separate hole',()=>{
  const pieces=[[[0,.08],[0,3]],[[0,3.05],[4,3.05]],[[4,.05],[4,3]],[[4,0],[0,0]]]
    .map((points,i)=>({...path(points),sourceIds:[i]}));
  const hole={closed:true,points:[[1,1],[2,1],[2,2],[1,2]]};
  const change=Repair.tracePdfOrder([pieces[2],hole,pieces[0],pieces[3],pieces[1]],.1);
  assert.ok(change.after.closed);
  assert.equal(change.excluded.length,0);
  assert.equal(change.before.length,4);
  assert.ok(Geo.analyze([change.after,hole]).ok);
  assert.equal(Repair.tracePdfOrder(pieces,.01),null);
});

test('welding a nearby pair does not collapse an isolated short segment',()=>{
  const short=path([[0,0],[.1,0]]);
  assert.equal(Repair.weld([short],.2).length,0);
  const change=Repair.weld([path([[0,0],[2,0]]),path([[2.05,0],[3,1]])],.2);
  assert.equal(change.length,1);
  assert.equal(change[0].before.length,2);
});
