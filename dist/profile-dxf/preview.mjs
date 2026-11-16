import {sectionAxes} from '../sections/axes.mjs';
import {readDXF,importDXF} from './dxf.js';
export function dxfSectionFromText(text){
 const doc=readDXF(text);
 const {zones}=importDXF(doc,{scale:doc.unitScale??1,tolerance:.1});
 return zones.map(zone=>zone.points.map(p=>[p.x,p.y]));
}
export function previewFromDxf(text,section=dxfSectionFromText(text)){
 const zones=section.map(loop=>({points:loop.map(([x,y])=>({x,y}))}));
 const points=zones.flatMap(zone=>zone.points);
 const minX=Math.min(...points.map(p=>p.x)), maxX=Math.max(...points.map(p=>p.x));
 const minY=Math.min(...points.map(p=>p.y)), maxY=Math.max(...points.map(p=>p.y));
 const k=108/Math.max(maxX-minX,maxY-minY);
 return zones.map(zone=>zone.points.map(p=>[Math.round(60+(p.x-(minX+maxX)/2)*k),Math.round(60-(p.y-(minY+maxY)/2)*k)]));
}
export function thumbnail(loops){
 if(!Array.isArray(loops))return '';
 const path=loops.filter(loop=>Array.isArray(loop)&&loop.length>2&&loop.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))).map(loop=>'M'+loop.map(p=>p.join(',')).join('L')+'Z').join(' ');
 return path?'<svg class="dxf-thumbnail" viewBox="0 0 120 120" role="img" aria-label="Aperçu DXF"><path d="'+path+'" fill="#e9ecef" stroke="#272a2e" stroke-width="1.3" fill-rule="evenodd"/>'+sectionAxes(14,102,35,80,5)+'</svg>':'';
}