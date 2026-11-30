import test from 'node:test';
import assert from 'node:assert/strict';
import {initialFrame,addMember,calculateFrame,setDimension,dimensionFields,changeCarrier,geometry,frameView,frameResults} from '../frontend/canopy-frame.mjs';

function sampleFrame(){
 const frame=initialFrame();
 frame.rows.push(addMember(frame,'purlin'));
 frame.rows.push(addMember(frame,'purlin'));
 frame.rows.push({...addMember(frame,'cross'),y:1700});
 return frame;
}
test('New studies start empty',()=>assert.deepEqual(initialFrame().rows,[]));
const profile={id:'S',area:1000,iy:1e6,iz:2e6,wy:1e4,wz:2e4,E:70000,j:1e5};
function solve(frame,pressure){
 for(const bar of frame.rows)bar.profile=profile.id;
 return calculateFrame(frame,[profile],pressure);
}
function near(value,expected){
 assert.ok(Math.abs(value-expected)<1e-6*Math.max(Math.abs(expected),1),String(value)+' / '+expected);
}
test('Cantilever under tributary pressure agrees with closed-form displacement and reaction',()=>{
 const frame=sampleFrame();
 frame.rows.splice(1);
 const result=solve(frame,1),q=.3,L=2000;
 near(result.reactions[0].values[2],q*L);
 near(result.results[0].deflection,q*L**4/(8*profile.E*profile.iy));
 near(result.results[0].my,q*L**2/2);
});
test('3D column and tie share a roof load, tie goes slack under uplift',()=>{
 for(const kind of ['column','tie']){
  const f=sampleFrame();
  f.rows.push(addMember(f,kind));
  const gravity=solve(f,1);
  near(gravity.force,-3000);
  near(gravity.reactions.reduce((sum,r)=>sum+r.values[2],0),3000);
  assert.ok(gravity.results.at(-1).axial>0);
  if(kind==='tie'){
   const uplift=solve(f,-1);
   assert.ok(uplift.results.at(-1).slack);
   near(uplift.results.at(-1).axial,0);
   near(uplift.reactions.reduce((sum,r)=>sum+r.values[2],0),-3000);
  }
 }
});
test('Purlin spacing shifts subsequent purlins and updates loaded width',()=>{
 const f=sampleFrame();
 f.rows.push(addMember(f,'purlin'));
 setDimension(f,f.rows[1],'pitch',1400);
 assert.equal(f.rows.at(-1).x,2750);
 near(solve(f,1).force,-5800);
});

test('A traverse between named axes and its attached column follow a spacing edit',()=>{
 const f=sampleFrame();
 Object.assign(f.rows[2],{position:'between',from:'P1',to:'P2'});
 const c=addMember(f,'column');
 f.rows.push({...c,intersection:'P2'});
 setDimension(f,f.rows[1],'pitch',1500);
 const bars=geometry(f);
 assert.deepEqual(bars[2].end,[1650,1700,0]);
 assert.deepEqual(bars[3].start,bars[2].end);
 near(solve(f,1).force,-3600);
 const svg=frameView(f,[profile],'T1');
 assert.match(svg,/data-bar="P2"[^>]+data-frame-dim="pitch"/);
 assert.match(svg,/Entre axes P1 – P2/);
});
test('Member-specific section properties are used without changing the library',()=>{
 const f=sampleFrame();
 f.rows.splice(1);
 const before=solve(f,1).results[0].deflection;
 f.rows[0].properties={iy:2*profile.iy};
 near(solve(f,1).results[0].deflection,before/2);
 assert.equal(profile.iy,1e6);
});

test('A legacy merchant IPE 80 supplies missing section properties and self-weight',()=>{
 const f=sampleFrame();
 const profiles=[{id:'old',name:'Panne de rive',catalogSection:'IPE 80',j:'',material:'Acier S235'}];
 for(const b of f.rows)b.profile='old';
 const result=calculateFrame(f,profiles,0,1.35);
 near(result.weight,5.5*6*9.80665);
 near(result.force,-result.weight*1.35);
 near(result.reactions.reduce((sum,r)=>sum+r.values[2],0),-result.force);
 const html=frameView(f,profiles,'P1');
 assert.match(html,/data-frame-property="j"[^>]*value="6700"/);
 for(const position of ['above','below']){
  f.rows[2].position=position;
  const order=[...frameView(f,profiles,'T1').matchAll(/data-frame-pick="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(position==='below'?order[0]:order.at(-1),'T1');
 }
});
test('Gravity stays in equilibrium for columns and ties under uplift',()=>{
 for(const type of ['column','tie']){
  const f=sampleFrame();f.rows.push(addMember(f,type));
  for(const b of f.rows)b.profile='ipe';
  const r=calculateFrame(f,[{id:'ipe',name:'IPE 80'}],-1,1);
  near(r.force,3000-r.weight);
  near(r.reactions.reduce((sum,v)=>sum+v.values[2],0),-r.force);
 }
});

test('Independent traverse overhangs stay relative to the purlin axes',()=>{
 const f=sampleFrame(),t=f.rows[2];
 setDimension(f,t,'leftOver',500);setDimension(f,t,'rightOver',90);
 setDimension(f,f.rows[1],'pitch',1600);
 const bar=geometry(f)[2];
 assert.equal(bar.start[0],150-500);assert.equal(bar.end[0],1750+90);
 assert.equal(bar.length,2190);
});
test('Releasing the vertical slide at P2 prevents vertical force transfer there',()=>{
 const f=sampleFrame(),t=f.rows[2];
 for(const r of f.rows)r.profile='s';
 const profiles=[{...profile,id:'s',mass:10}];
 t.joints={P2:{basis:'purlin',locked:[true,true,false,true,true,true]}};
 const r=calculateFrame(f,profiles,0,1);
 near(r.reactions.find(b=>b.id==='P2').values[2],2*10*9.80665);
 near(r.reactions.reduce((a,b)=>a+b.values[2],0),r.weight);
 t.joints.P1={basis:'global',locked:Array(6).fill(false)};
 t.joints.P2.locked.fill(false);
 assert.throws(()=>calculateFrame(f,profiles,0,1),/instable|mécanisme/i);
});

test('Local carrier dimensions and independent preview of incomplete ties',()=>{
 const f=sampleFrame(), cross=f.rows[2];
 Object.assign(cross,{position:'between',from:'P1',to:'P2'});
 const tie=addMember(f,'tie');f.rows.push(tie);
 tie.parent=cross.id;delete tie.intersection;
 setDimension(f,tie,'at',500);
 const bars=geometry(f);
 assert.equal(bars.at(-1).start[0],bars[2].start[0]+500);
 assert.equal(dimensionFields(f,tie)[0][2],500);
 changeCarrier(f,tie,'P2');
 assert.equal(tie.at,cross.y);
 tie.at=0;
 const issues=[];
 assert.deepEqual(geometry(f,issues).map(b=>b.id),f.rows.slice(0,3).map(b=>b.id));
 assert.match(issues[0],/angle/);
 assert.throws(()=>geometry(f),/angle/);
});

test('Brace freedoms affect the calculated load path and appear with the chosen face',()=>{
 const f=sampleFrame(),c=addMember(f,'column');
 c.face='bottom';c.connection={basis:'carrier',locked:[true,true,false,true,true,true]};
 f.rows.push(c);
 const result=solve(f,1);
 near(result.reactions.find(r=>r.id===c.id).values[2],0);
 assert.match(frameView(f,[profile],c.id),/Sous le profilé/);
 assert.match(frameView(f,[profile],c.id),/data-brace-dof="5"/);
 const elu=frameResults(f,result,'ELU',null,10,200);
 assert.match(elu,/Mt/);assert.match(elu,/Schéma statique et charges ELU/);assert.match(elu,/Ed \/ Rd/);
 assert.match(frameResults(f,result,'ELU','loads',10,200),/data-load-layer/);
 assert.doesNotMatch(elu,/NaN|Infinity/);
 assert.match(frameResults(f,result,'ELS',null,10,200),/Déformée ELS/);
});

test('Une couverture carrée sur trois côtés attribue un quart de la surface à la traverse',()=>{
 const f=sampleFrame();
 Object.assign(f.rows[0],{x:0,length:2000});Object.assign(f.rows[1],{x:2000,length:2000});
 Object.assign(f.rows[2],{x:0,y:2000,length:2000,leftOver:0,rightOver:0});
 f.roofLeft=0;f.roofRight=0;
 const r=solve(f,2);
 const area=id=>r.zones.filter(z=>z.bar.id===id).reduce((sum,z)=>sum+z.area/1e6,0);
 near(area('T1'),1);near(area('P1'),1.5);near(area('P2'),1.5);
 near(r.force,-8000);
 const q=r.loads.filter(l=>l.owner==='T1');
 near(q.reduce((s,l)=>s+(l.q0[2]+l.q1[2])*(l.b-l.a)/2,0),-2000);
 assert.match(frameResults(f,r,'ELU','reactions'),/Réactions aux appuis ELU/);
 assert.match(frameResults(f,r,'ELU','loads'),/Vue de dessus/);
 f.roofDistribution='purlins';const strips=solve(f,2);
 assert.ok(strips.zones.every(z=>z.bar.kind==='purlin'));near(strips.force,r.force);
});
