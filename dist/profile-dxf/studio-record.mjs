import {sottasConnectedSection} from '../profile-studio/connection-models.js';
import {MATERIAL_GRADES} from '../profile-studio/material-grades.js';
import {inside,properties} from './geometry.js';
import {previewFromDxf} from './preview.mjs';
function legacyZones(loops){
 const zones=[];
 const sorted=(loops??[]).map(loop=>loop.map(([x,y])=>({x,y}))).sort((a,b)=>properties(b).A-properties(a).A);
 for(const points of sorted){
  const parent=zones.findLast(zone=>points.every(point=>inside(point,zone.points,true)));
  zones.push({id:'legacy-'+zones.length,name:'Contour '+(zones.length+1),points,
   ...(parent&&!parent.hole?{hole:true,parent:parent.id}:{material:'al',shell:'unassigned'})});
 }
 return zones;
}

export function sectionForStudio(record){
 if(record.insulatedStudio){
  const section=structuredClone(record.insulatedStudio);
  if(!section.sottasSection&&Number(record.j)>0)section.sottasSection={j:Number(record.j)};
  return section;
 }
 const {zones,params,apply,filename}=record.insulatedSection??{};
 return {version:1,name:record.name,materials:{al:{name:'Aluminium',density:2700,color:'#8faab7'}},
  zones:structuredClone(zones??legacyZones(record.dxfSection)),image:null,calibrated:true,validated:false,length:1,
  mechanics:{type:params?.type||'',E:Number(params?.E||record.E)||70000,L:Number(params?.L)||3000,c:params?.c===''?null:params?.c??null,scopeConfirmed:!!params?.enConfirmed},
  connectionModel:{mode:apply||'rigid',eta:params?.eta===''?.5:(params?.eta??50)/100,c20:params?.c20===''?null:params?.c20??null,confirmed:!!params?.mbuConfirmed},
  sottasUseConnection:!!apply,
  ...(Number(record.j)>0?{sottasSection:{j:Number(record.j)}}:{}),
  dxfSources:filename?[{name:filename,contours:zones?.length??0,scale:1,tolerance:.1}]:[]};
}

export function profileFromStudio({id,section,geometry,properties},old){
 const contours=section.zones.map(z=>z.points.map(({x,y})=>[x,y]));
 const dxfSection=contours.length?contours:undefined;
 const dxfPreview=dxfSection?previewFromDxf('',dxfSection):undefined;
 const alloys=[...new Set(section.zones.filter(z=>!z.hole).map(z=>MATERIAL_GRADES[z.materialSpec?.grade]?.name).filter(Boolean))];
 const updates=properties?Object.fromEntries(Object.entries(properties).map(([key,value])=>[key,value==null?'':String(value)])):{};
 return {...old,id,name:section.name.trim(),kind:'À rupture thermique',category:'isolants-specifiques',
  source:old?.source||'Atelier Profilés · '+(section.dxfSources?.map(source=>source.name).join(', ')||'section dessinée'),
  dxfSection,dxfPreview,insulatedStudio:section,
  ...(alloys.length?{material:alloys.join(' / ')}:{}),
  ...(geometry?{area:String(geometry.area),mass:String(geometry.mass)}:{}),...updates};
}

export function profileAtMemberLength(profile,lengthMm){
 const section=profile?.insulatedStudio,mode=section?.sottasReportMode;
 if(!['rigid','rate','en','mbu'].includes(mode))return profile;
 const method={rigid:'Rigide',rate:'Rigidité à choix',en:'EN 14024',mbu:'MBU'}[mode];
 if(!Number.isFinite(lengthMm)||lengthMm<=0)throw Error(method+' · longueur de barre invalide.');
 const r=sottasConnectedSection({...section,connectionModel:{...section.connectionModel,mode}},lengthMm);
 if(r.issues.length)throw Error(method+' · '+r.issues.join(' '));
 return {...profile,E:section.mechanics.E,area:r.A,iy:r.Iy,iz:r.Iz,iyz:r.Iyz,wy:r.Wy,wz:r.Wz,
  calculatedConnection:{method,lengthMm,warnings:r.warnings??[],
     ...(mode==='mbu'?{worksheetWy:r.worksheet?.Wy,geometricWy:r.geometricWy,usesGeometricWy:r.invalidWy}:{} )}};
}
