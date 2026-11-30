import {dxfShearAreas,isDxfShearValidated} from '../profile-dxf/shear-areas.mjs';
import {ALUMINIUM_STRENGTHS,MATERIAL_GRADES,materialGrade} from '../profile-studio/material-grades.js';
import {profiles} from './catalog.mjs';
import {flatProfiles} from './flats.mjs';

const positive=value=>Number.isFinite(Number(value))&&Number(value)>0;
const gammaM1=1.05;

export function elasticSteelResistance(profile,section=profiles[profile?.catalogSection]??flatProfiles[profile?.catalogSection]){
 if(!/^S(?:235|355)$/.test(profile?.grade??''))return null;
 if(!positive(profile.fy))return null;
 const fd=profile.fy/gammaM1;
 const dxf=dxfShearAreas(profile),approved=isDxfShearValidated(profile,dxf);
 const shearFactor=fd/Math.sqrt(3)/1e3;
 const resistance=(value,factor)=>positive(value)?Number(value)*factor:null;
 return {
  Nt:resistance(profile.area,fd/1e3),
  Nc:resistance(profile.area,fd/1e3),
  Vy:resistance(approved?dxf.Avy:null,shearFactor)??resistance(section?.Avy,fd/Math.sqrt(3)/10),
  Vz:resistance(approved?dxf.Avz:null,shearFactor)??resistance(section?.Avz,fd/Math.sqrt(3)/10),
  validatedShearAreas:approved?{Avy:dxf.Avy,Avz:dxf.Avz}:null,
  My:profile.fold||Number(profile.iyz)?null:resistance(profile.wy,fd/1e6),
  Mz:profile.fold||Number(profile.iyz)?null:resistance(profile.wz,fd/1e6),
  fd,gammaM1
 };
}

export function elasticAluminiumBending(profile){
 const section=profile?.insulatedStudio;
 const zones=(section?.zones??[]).filter(zone=>!zone.hole&&
  (zone.materialSpec||zone.material==='al'||zone.shell==='upper'||zone.shell==='lower'));
 const zoneSpecs=zones.map(zone=>zone.materialSpec).filter(Boolean);
 const keyFor=value=>String(value??'').toUpperCase().replace(/^EN\s*AW[\s-]*/,'').replace(/[^A-Z0-9]/g,'');
 const key=[profile?.grade,profile?.material].map(keyFor).find(key=>MATERIAL_GRADES[key]?.family==='aluminium');
 const specs=zoneSpecs.length?zoneSpecs:section?.materialSpec?[section.materialSpec]:[];
 const partial6060=key==='6060T66'&&specs.every(spec=>
  (!spec.grade||keyFor(spec.grade)===key)&&!spec.welded&&!spec.certificate&&
  (!spec.form||spec.form==='EP')&&(!(Number(spec.thickness)>0)||Number(spec.thickness)<=25));
 if(specs.length){
  const grades=specs.map(spec=>materialGrade(keyFor(spec.grade)||key,spec));
  const complete=!zoneSpecs.length||zoneSpecs.length===zones.length;
  if(complete&&grades.every(grade=>grade.valid&&grade.family==='aluminium'&&positive(grade.fy))){
   const governing=grades.reduce((a,b)=>b.fy/b.gammaM<a.fy/a.gammaM?b:a);
   return {fy:governing.fy,fd:governing.fy/governing.gammaM,gammaM:governing.gammaM,conditional:false};
  }
  if(!partial6060)return null;
 }
 if(key!=='6060T66')return null;
 const thickness=profile.thickness;
 if(!specs.length&&positive(thickness)){
  const grade=materialGrade(key,{form:'EP',thickness,welded:profile.welded});
  return grade.valid?{fy:grade.fy,fd:grade.fy/grade.gammaM,gammaM:grade.gammaM,conditional:false}:null;
 }
 if(profile.welded||Number(thickness)>25)return null;
 const minimum=Math.min(...ALUMINIUM_STRENGTHS.filter(row=>row.grade===key&&row.forms.includes('EP')).map(row=>row.fo));
 const {gammaM}=MATERIAL_GRADES[key];
 return {fy:minimum,fd:minimum/gammaM,gammaM,conditional:true};
}

export function aluminiumSectionResistance(profile,material=elasticAluminiumBending(profile)){
 if(!material)return null;
 const {fd}=material;
 const section=profile.insulatedStudio;
 const resistance=(value,factor)=>positive(value)?Number(value)*factor:null;
 const axial=resistance(profile.aeff??profile.Aeff??profile.area,fd/1e3);
 const shearFactor=fd/Math.sqrt(3)/1e3;
 const grossShear=resistance(profile.area,shearFactor);
 const dxf=dxfShearAreas(profile),approved=isDxfShearValidated(profile,dxf);
 const vy=resistance(profile.Avy??profile.avy??section?.sottasSection?.Avy??section?.manual?.Avy,shearFactor);
 const vz=resistance(profile.Avz??profile.avz??section?.sottasSection?.Avz??section?.manual?.Avz,shearFactor);
 return {
  ...material,Nt:resistance(profile.area,fd/1e3),Nc:axial,
  Vy:resistance(approved?dxf.Avy:null,shearFactor)??vy??resistance(dxf.Avy,shearFactor)??grossShear,
  Vz:resistance(approved?dxf.Avz:null,shearFactor)??vz??resistance(dxf.Avz,shearFactor)??grossShear,
  validatedShearAreas:approved?{Avy:dxf.Avy,Avz:dxf.Avz}:null,
  dxfShearAxes:(approved?[]:['Vy','Vz']).filter(axis=>axis==='Vy'?!vy&&dxf.Avy:!vz&&dxf.Avz),
  grossShearAxes:grossShear?['Vy','Vz'].filter(axis=>!(axis==='Vy'?vy||dxf.Avy:vz||dxf.Avz)):[],
  My:resistance(profile.wy,fd/1e6),Mz:resistance(profile.wz,fd/1e6),Mt:null
 };
}
