function validateNewProject(s){if(s.seismic!==undefined)validateSeismic(s.seismic);
 const fail=()=>{throw Error('Projet invalide')},number=(v,nullable=false)=>typeof v==='number'&&Number.isFinite(v)||nullable&&v===null;
 if(s.includeCpi!==undefined&&typeof s.includeCpi!=='boolean')fail();if(s.directionMode&&!['single','all'].includes(s.directionMode))fail();
 if(s.windFamily&&!['auto','all','flat','gable10','gable30','gable50','mono','asym','shed','hip','open','stand','canopy','overhang'].includes(s.windFamily))fail();
 for(const k of ['snowLength','snowRun1','snowRun2','snowDepth','stepDrop','snowPeak','snowDriftLength'])if(s[k]!==undefined&&!number(s[k],true))fail();
 if(s.upperRoof&&!['pitched','flat'].includes(s.upperRoof))fail();
 if(s.snowDensity!==undefined&&![1,2,3,3.5,4,5].includes(+s.snowDensity))fail();
 if(s.deadMode&&!['layers','facade'].includes(s.deadMode))fail();
 if(!s.facade)return;
 const f=s.facade,id=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{0,30}$/.test(v),text=v=>typeof v==='string',units=['kg/m','kN/m','kg/m²','kN/m²','kg','kN'];
 if(!number(f.width,true)||!number(f.height,true)||!(f.extraPercent===undefined?number(f.extraKg,true):number(f.extraPercent,true))||!FILL_TEMPLATES[f.defaultTemplate]||!Array.isArray(f.posts)||f.posts.length>200||!Array.isArray(f.beams)||f.beams.length>500||!f.fills||typeof f.fills!=='object'||Array.isArray(f.fills))fail();
 if(f.gammaG!==undefined&&![1,1.35].includes(f.gammaG))fail();
 if(f.reactionMethod!==undefined&&!['two','elastic'].includes(f.reactionMethod))fail();
 if(f.supports!==undefined){if(!Array.isArray(f.supports)||f.supports.length>100)fail();const supportIds=new Set();for(const a of f.supports){if(!id(a.id)||supportIds.has(a.id)||!text(a.name)||![a.x,a.y,a.stiffness].every(v=>number(v,true))||typeof a.carries!=='boolean')fail();supportIds.add(a.id)}}
 const profile=m=>{if(m.massMode!==undefined&&!['value','section'].includes(m.massMode))fail();if(m.material!==undefined&&!PROFILE_MATERIALS[m.material])fail();for(const k of ['section','density'])if(m[k]!==undefined&&!number(m[k],true))fail();};
 const ids=new Set();for(const p of f.posts){if(!id(p.id)||ids.has(p.id)||!text(p.name)||!number(p.x,true)||!number(p.face,true)||!number(p.value,true)||!units.includes(p.unit))fail();profile(p);if(p.spanMode!==undefined&&!['full','between'].includes(p.spanMode))fail();for(const k of ['startBeam','endBeam'])if(p[k]!==undefined&&!id(p[k]))fail();ids.add(p.id)}
 if(!ids.has('left')||!ids.has('right'))fail();
 const beamIds=new Set();for(const b of f.beams){if(!id(b.id)||beamIds.has(b.id)||!text(b.name)||!number(b.y,true)||!number(b.face,true)||!number(b.value,true)||!units.includes(b.unit)||!id(b.start)||!id(b.end))fail();profile(b);beamIds.add(b.id)}
 if(!beamIds.has('bottom')||!beamIds.has('top'))fail();
 for(const [key,fill] of Object.entries(f.fills)){
  if(!/^[a-z0-9_|-]+$/.test(key)||!['composition','manual'].includes(fill.mode)||fill.template!=='custom'&&!FILL_TEMPLATES[fill.template])fail();
  if(fill.name!==undefined&&!text(fill.name))fail();
  if(fill.mode==='manual'&&(!number(fill.value,true)||!['kg/m²','kN/m²'].includes(fill.unit)))fail();
  if(fill.layers&&(!Array.isArray(fill.layers)||fill.layers.length>100||!fill.layers.every(l=>text(l.name)&&number(l.mm,true)&&number(l.rho,true))))fail();
  for(const k of ['actualWidth','actualHeight'])if(fill[k]!==undefined&&!number(fill[k],true))fail();
 }
}
