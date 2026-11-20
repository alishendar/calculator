import {makeFold} from './folded.mjs';
// F1: H = outer base width, B = return depth. Canonical y points inward.
export function makeU({H,B,tool},material){
 let raw;try{raw=makeFold({type:'U',H:B,B:H,C:20,tool},material);}catch(e){throw Error(e.message.replace('U : couple largeur B / hauteur H hors du tableau d’encombrement fourni (H ≤ 80 mm).','U F1 : largeur extérieure H / profondeur B hors du tableau atelier (B ≤ 80 mm).'));}const swap=([y,z])=>[z,y];
 return {...raw,name:`U ${H}×${B}×${raw.t}`,boundary:raw.boundary.map(swap),midline:raw.midline.map(swap),Iy:raw.Iz,Iz:raw.Iy,Wy:raw.Wz,Wz:raw.Wy,h:raw.b,b:raw.h,yMin:raw.zMin,yMax:raw.zMax,zMin:raw.yMin,zMax:raw.yMax,shearCenter:{y:raw.shearCenter.z,z:raw.shearCenter.y},fold:{...raw.fold,H,B}};
}
