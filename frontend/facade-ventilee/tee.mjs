import {polygonProperties} from '../sections/geometry.mjs';
// T à angles vifs : aile H×tf côté revêtement, âme (B−tf)×tw vers la console.
export function makeT({H,B,tw,tf}){
 if(![H,B,tw,tf].every(v=>Number.isFinite(v)&&v>0&&v<=2000)||tw>=H||tf>=B)throw Error('Section T : H > t âme > 0 et B > t aile > 0, dimensions au plus 2 000 mm.');
 const raw=[[0,-H/2],[tf,-H/2],[tf,-tw/2],[B,-tw/2],[B,tw/2],[tf,tw/2],[tf,H/2],[0,H/2]],g=polygonProperties(raw),boundary=raw.map(([y,z])=>[y-g.cy,z-g.cz]);
 const rects=[{a:0,b:tf,c:-H/2,d:H/2},{a:tf,b:B,c:-tw/2,d:tw/2}];
 const shear=axis=>{const center=axis===0?g.cy:g.cz,I=axis===0?g.Iz:g.Iy,breaks=axis===0?[0,tf,B]:[-H/2,-tw/2,tw/2,H/2],cuts=[center,...breaks.flatMap(x=>[x-1e-7,x+1e-7])];let max=0;for(const x of cuts){let Q=0,width=0;for(const r of rects){const lo=axis===0?r.a:r.c,hi=axis===0?r.b:r.d,w=axis===0?r.d-r.c:r.b-r.a;if(x>=lo&&x<=hi)width+=w;const cut=Math.max(lo,x);if(cut<hi)Q+=w*((hi-center)**2-(cut-center)**2)/2;}if(width>0)max=Math.max(max,Math.abs(Q/width/I)*1000);}return max;};
 const ys=boundary.map(p=>p[0]),zs=boundary.map(p=>p[1]);return{shape:'T',name:`T ${H}×${B} · âme ${tw} / aile ${tf}`,boundary,midline:[],A:g.A/100,Iy:g.Iy/1e4,Iz:g.Iz/1e4,Iyz:g.Iyz/1e4,h:H,b:B,t:Math.max(tw,tf),tw,tf,ri:0,r:0,yMin:Math.min(...ys),yMax:Math.max(...ys),zMin:Math.min(...zs),zMax:Math.max(...zs),fold:{type:'T',H,B,C:0},fabrication:{t:Math.max(tw,tf),bends:0,V:0,ri:0,BD:0,k:0,developed:0,min:0},shearY:shear(0),shearZ:shear(1)};
}
