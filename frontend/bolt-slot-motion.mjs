import {fmt,esc} from './facade-report.mjs';

export function slotTravel(model, load, points){
 const axis=model.holeTypes[0];
 if(model.stack==='3'||!['x','y'].includes(axis)||!model.holeTypes.every(type=>type===axis))
  throw Error('La vue de glissement couvre deux plaques et des oblongs parallèles à toutes les fixations.');
 const diameter=Number(model.diameter), bore=Number(model.hole);
 if(!(diameter>0&&bore>=diameter))throw Error('Renseigne un diamètre de trou au moins égal au diamètre nominal.');
 const lengths=points.map((_,i)=>model.slotLengths[i]);
 if(!lengths.every(length=>Number.isFinite(length)&&length>=bore))
  throw Error('Renseigne la longueur totale de chaque oblong. Elle doit être au moins égale à sa largeur.');
 const force=axis==='x'?load.vx:load.vy;
 if(!Number.isFinite(force)||!force)throw Error('Aucune force suivant l’axe des oblongs pour ce cas de charge.');
 const travel=(Math.min(...lengths)-diameter)/2;
 const contacts=lengths.flatMap((length,i)=>Math.abs((length-diameter)/2-travel)<1e-8?[i]:[]);
 return {axis,sign:Math.sign(force),diameter,bore,travel,contacts,lengths};
}

export function slotMotionMarkup(model,load,points,plates,thickness){
 let motion;
 try{motion=slotTravel(model,load,points);}catch(error){
  return '<section class="panel"><h3>Glissement des oblongs</h3><p>'+esc(error.message)+'</p></section>';
 }
 const {axis,sign,travel,diameter,bore,contacts,lengths}=motion;
 const horizontal=axis==='x';
 const bounds=plates.map(p=>[p.originX,p.originY,p.originX+p.width,p.originY+p.height]);
 const minX=Math.min(...bounds.map(p=>p[0])),minY=Math.min(...bounds.map(p=>p[1]));
 const width=Math.max(...bounds.map(p=>p[2]))-minX;
 const height=Math.max(...bounds.map(p=>p[3]))-minY;
 const scale=Math.min(320/(width+height*.35+travel),185/(height+travel));
 const project=(x,y,z)=>[90+(x-minX+(y-minY)*.35)*scale,260-(y-minY)*scale*.64-z];
 const depths=thickness.map(t=>t>0?Math.max(3,Math.min(45,t*scale)):4);
 const face=(coordinates,fill,opacity)=>'<polygon points="'+coordinates.map(p=>p.join(',')).join(' ')+'" fill="'+fill+'" fill-opacity="'+opacity+'" stroke="#34546b"/>';
 function plateShape(p,z,depth,color){
  const a=project(p.originX,p.originY,z),b=project(p.originX+p.width,p.originY,z);
  const c=project(p.originX+p.width,p.originY+p.height,z),d=project(p.originX,p.originY+p.height,z);
  const lower=([x,y])=>[x,y+depth];
  return face([a,b,lower(b),lower(a)],color,.62)+face([b,c,lower(c),lower(b)],color,.52)+face([a,b,c,d],color,.32);
 }
 const upper=depths[0]+depths[1]+14;
 const delta=project(minX+(horizontal?sign*travel:0),minY+(horizontal?0:sign*travel),0);
 const dx=delta[0]-90,dy=delta[1]-260;
 const slots=points.map(([x,y],i)=>{
  const [a,b]=project(x,y,upper);
  const half=(lengths[i]-bore)/2;
  const from=project(x-(horizontal?half:0),y-(horizontal?0:half),upper);
  const to=project(x+(horizontal?half:0),y+(horizontal?0:half),upper);
  return '<path d="M'+from.join(' ')+'L'+to.join(' ')+'" stroke="#385870" stroke-linecap="round" stroke-width="'+(bore*scale*.66+2)+'"/>'+
   '<path d="M'+from.join(' ')+'L'+to.join(' ')+'" stroke="#fff" stroke-linecap="round" stroke-width="'+(bore*scale*.66)+'"/>'+
   '<text x="'+(a+8)+'" y="'+(b-8)+'">'+(i+1)+'</text>';
 }).join('');
 const shafts=points.map(([x,y],i)=>{
  const [a,b]=project(x,y,upper);
  return '<path d="M'+a+' '+(b-5)+'v'+(upper+5)+'" stroke="#273c50" stroke-opacity=".85" stroke-width="'+Math.max(2,diameter*scale*.55)+'"/>'+
   '<ellipse cx="'+a+'" cy="'+b+'" rx="'+(diameter*scale/2)+'" ry="'+(diameter*scale*.28)+'" fill="#273c50"/>'+
   (contacts.includes(i)?'<circle data-slot-contact cx="'+a+'" cy="'+b+'" r="'+Math.max(6,diameter*scale*.7)+'" fill="none" stroke="#b32035" stroke-width="2"/>':'');
 }).join('');
 const plate=plates[1];
 const edge=contacts.map(i=>{
  const coordinate=points[i][horizontal?0:1], origin=horizontal?plate.originX:plate.originY;
  const span=horizontal?plate.width:plate.height;
  const clearance=(sign>0?coordinate-origin:origin+span-coordinate)-lengths[i]/2;
  return (i+1)+' : '+fmt(clearance,2)+' mm';
 }).join(' · ');
 const index=contacts[0], detailScale=220/lengths[index];
 const detailBore=bore*detailScale, detailRadius=diameter*detailScale/2;
 const detailShift=sign*travel*detailScale;
 const detailHeight=Math.max(86,detailBore+28), mid=detailHeight/2;
 const zoom='<svg viewBox="0 0 330 '+detailHeight+'" role="img" aria-label="Détail agrandi de la vis au fond de l’oblong" style="display:block;width:100%;max-width:19rem;margin:auto">'+
  '<rect x="55" y="'+(mid-detailBore/2)+'" width="220" height="'+detailBore+'" rx="'+detailBore/2+'" fill="#fff" stroke="#385870" stroke-width="2"/>'+
  '<path d="M55 '+mid+'H275" stroke="#76909f" stroke-dasharray="4 3"/>'+
  '<circle data-slot-detail data-shift="'+detailShift+'" cx="'+(165-detailShift)+'" cy="'+mid+'" r="'+detailRadius+'" fill="#7897ad" stroke="#253e55" stroke-width="1.5"/>'+
  '<circle data-slot-contact cx="'+(165-sign*110)+'" cy="'+mid+'" r="3.5" fill="#b32035"/></svg>';
 return '<section class="panel" data-slot-simulation data-dx="'+dx+'" data-dy="'+dy+'" data-travel="'+travel+'">'+
  '<h3>Glissement jusqu’au premier contact</h3><p><strong>'+fmt(travel,2)+' mm selon '+(sign>0?'+':'−')+axis.toUpperCase()+'</strong> · Fixations en contact : '+contacts.map(i=>i+1).join(', ')+'.</p>'+
  '<svg viewBox="0 0 480 290" role="img" aria-label="Plaques en perspective, épaisseurs et position des vis" style="display:block;width:100%;font:12px system-ui">'+
  '<text x="14" y="21" fill="#34546b">P1 fixe · '+(thickness[0]>0?'e = '+fmt(thickness[0])+' mm':'épaisseur à saisir')+'</text>'+
  '<text x="14" y="40" fill="#78531e">P2 mobile · '+(thickness[1]>0?'e = '+fmt(thickness[1])+' mm':'épaisseur à saisir')+'</text>'+
  plateShape(plates[0],depths[0],depths[0],'#8ebdda')+
  '<g data-slot-moving transform="translate('+dx+' '+dy+')">'+plateShape(plate,upper,depths[1],'#e9b565')+slots+'</g>'+shafts+'</svg>'+
  '<p>Détail en plan · fixation '+(index+1)+' · axe '+axis.toUpperCase()+' représenté à l’horizontale</p>'+zoom+
  '<label class="field">Position entre le départ centré et le contact<input type="range" data-slot-progress min="0" max="100" value="100"></label>'+
  '<p data-slot-position aria-live="polite">'+fmt(travel,2)+' mm · Premier contact en bout d’oblong</p>'+
  '<p>Distance libre jusqu’au bord extérieur de P2, côté contact · '+esc(edge)+'.</p>'+
  '<p>Translation rigide de P2 par rapport aux vis supposées fixes dans P1. Les lumières sont centrées au départ. La vue isole le mouvement longitudinal et laisse les effets de Vy transversal, de rotation, de frottement et de déformation hors du modèle. La résistance après contact reste à vérifier.</p></section>';
}
