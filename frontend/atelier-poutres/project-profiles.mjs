import {profileAtMemberLength} from '../profile-dxf/studio-record.mjs';
import {torsionConstant} from '../facade-analysis.mjs';
import {properties} from '../profile-dxf/geometry.js';

export const projectFamilies=['Profilés isolants','SOTTAS 50'];
export const projectProfileKey=record=>'sottas:'+record.id;
export function projectSection(record,length){
 const p=profileAtMemberLength(record,length*1000);
 const read=(key,scale=1)=>p[key]!=null&&p[key]!==''?Number(p[key])/scale:NaN;
 const loops=(p.dxfSection??[]).filter(points=>points.length>=3);
 const all=loops.flat();
 const extent=axis=>all.length?Math.max(...all.map(point=>point[axis]))-Math.min(...all.map(point=>point[axis])):0;
 const zoneRings=p.insulatedStudio?.zones??p.insulatedSection?.zones;
 const regions=zoneRings?.length?zoneRings.map(zone=>({points:zone.points,sign:zone.hole?-1:1})):[];
 let area=0,y=0,z=0;
 for(const {points,sign} of regions){
  const a=properties(points);
  area+=sign*a.A;y+=sign*a.X;z+=sign*a.Y;
 }
 const origin=area>0?[y/area,z/area]:[0,0];
 const hasKnownOrigin=area>0;
 const family=p.category==='sottas-50'?'SOTTAS 50':'Profilés isolants';
 return {section:{shape:'PROJECT',family,name:p.name,source:p.source,A:read('area',100),Iy:read('iy',1e4),Iz:read('iz',1e4),Iyz:Number(p.iyz||0)/1e4,
  Wy:read('wy',1000),Wz:read('wz',1000),K:torsionConstant(p)/1e4,b:extent(0),h:extent(1),
  loops:hasKnownOrigin?loops.map(points=>points.map(([u,v])=>[u-origin[0],v-origin[1]])):[],
  connection:p.calculatedConnection},
  E:read('E'),rho:read('mass')>0&&read('area')>0?read('mass')*1e6/read('area'):read('rho'),nu:Number(p.nu??.3),materialLabel:p.material||'Profilé du projet'};
}
