import {profiles} from './catalog.mjs';
import {flatProfiles} from './flats.mjs';

const positive=value=>Number.isFinite(Number(value))&&Number(value)>0;
const gammaM1=1.05;

export function elasticSteelResistance(profile,section=profiles[profile?.catalogSection]??flatProfiles[profile?.catalogSection]){
 if(!/^S(?:235|355)$/.test(profile?.grade??''))return null;
 if(!positive(profile.fy))return null;
 const fd=profile.fy/gammaM1;
 const resistance=(value,factor)=>positive(value)?Number(value)*factor:null;
 return {
  Nt:resistance(profile.area,fd/1e3),
  Nc:resistance(profile.area,fd/1e3),
  Vy:resistance(section?.Avy,fd/Math.sqrt(3)/10),
  Vz:resistance(section?.Avz,fd/Math.sqrt(3)/10),
  My:profile.fold||Number(profile.iyz)?null:resistance(profile.wy,fd/1e6),
  Mz:profile.fold||Number(profile.iyz)?null:resistance(profile.wz,fd/1e6),
  fd,gammaM1
 };
}
