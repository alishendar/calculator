import {facadeFabrication} from './facade-fabrication.mjs';

const GRAVITY=9.81;
// Generic, editable material compositions; these are assumptions, not manufacturer product weights.
const FILL_TEMPLATES={
 double:{name:'Double vitrage 4 / 16 / 4 · verre seul',layers:[{name:'Verre extérieur',mm:4,rho:2500},{name:'Verre intérieur',mm:4,rho:2500}]},
 triple:{name:'Triple vitrage 4 / 12 / 4 / 12 / 4 · verre seul',layers:[{name:'Verre extérieur',mm:4,rho:2500},{name:'Verre central',mm:4,rho:2500},{name:'Verre intérieur',mm:4,rho:2500}]},
 steelPIR:{name:'Sandwich acier 0,5 / PIR 100 / acier 0,5',layers:[{name:'Peau acier extérieure',mm:.5,rho:7850},{name:'Âme PIR',mm:100,rho:40},{name:'Peau acier intérieure',mm:.5,rho:7850}]},
 steelWool:{name:'Sandwich acier 0,5 / laine minérale 100 / acier 0,5',layers:[{name:'Peau acier extérieure',mm:.5,rho:7850},{name:'Âme laine minérale',mm:100,rho:120},{name:'Peau acier intérieure',mm:.5,rho:7850}]},
 aluPIR:{name:'Sandwich aluminium 1 / PIR 100 / aluminium 1',layers:[{name:'Peau aluminium extérieure',mm:1,rho:2700},{name:'Âme PIR',mm:100,rho:40},{name:'Peau aluminium intérieure',mm:1,rho:2700}]},
 aluWool:{name:'Sandwich aluminium 1 / laine minérale 100 / aluminium 1',layers:[{name:'Peau aluminium extérieure',mm:1,rho:2700},{name:'Âme laine minérale',mm:100,rho:120},{name:'Peau aluminium intérieure',mm:1,rho:2700}]},
 opaque:{name:'Panneau opaque aluminium 2 / isolant 80 / aluminium 2',layers:[{name:'Aluminium extérieur',mm:2,rho:2700},{name:'Isolant',mm:80,rho:40},{name:'Aluminium intérieur',mm:2,rho:2700}]}
};
function defaultFacade(){return {width:3,height:2.4,defaultTemplate:'double',activeCell:'',extraPercent:0,supports:[],reactionMethod:'two',gammaG:1,
 posts:[{id:'left',name:'Montant gauche',x:0,face:.05,value:2,unit:'kg/m'},{id:'right',name:'Montant droit',x:3,face:.05,value:2,unit:'kg/m'}],
 beams:[{id:'bottom',name:'Traverse inférieure',y:0,start:'left',end:'right',face:.05,value:2,unit:'kg/m'},{id:'top',name:'Traverse supérieure',y:2.4,start:'left',end:'right',face:.05,value:2,unit:'kg/m'}],fills:{}}}
function componentMass(value,unit,length,face){
 if(unit==='kg/m')return value*length;if(unit==='kN/m')return value*1000/GRAVITY*length;
 if(unit==='kg/m²')return value*length*face;if(unit==='kN/m²')return value*1000/GRAVITY*length*face;
 if(unit==='kg')return value;if(unit==='kN')return value*1000/GRAVITY;return NaN;
}
function fillMassRate(fill){
 if(fill.mode==='manual')return fill.unit==='kN/m²'?fill.value*1000/GRAVITY:fill.value;
 const layers=fill.layers||FILL_TEMPLATES[fill.template]?.layers||[];
 return layers.reduce((sum,l)=>sum+l.mm/1000*l.rho,0);
}
const PROFILE_MATERIALS={
 aluminium:{name:'Aluminium',rho:2700,source:'https://www.hydro.com/globalassets/08-about-hydro/hydro-worldwide/americas/ena-united-states/120.1_mill-finished_fabricated-profiles_city-of-industry.pdf'},
 steel:{name:'Acier',rho:7850,source:'https://sections.arcelormittal.com/repo/Sections/6_58_EPD%20Structural%20Steel%20Sections%20in%20HISTAR%20grades.pdf'},
 inox:{name:'Inox · valeur de départ',rho:7900,source:'https://otke-cdn.outokumpu.com/-/media/files/sustainability/epd-stainless-steel-long-product.pdf'},
 c24:{name:'Bois résineux C24 · masse volumique moyenne',rho:420,source:'https://www.swedishwoodproducts.com/Produkt/Finger-jointed-structural-timber/Finger-jointed-structural-timber-Untreated/X/SE00701/SE00701/123/2'}
};
function profileDensity(m){return m.density??PROFILE_MATERIALS[m.material||'aluminium']?.rho}
function profileKgM(m){return m.massMode==='section'?m.section*1e-6*profileDensity(m):componentMass(m.value,m.unit,1,m.face)}
export const beamLevel=(beam,height)=>beam.id==='bottom'?beam.edgeLevel??0:beam.id==='top'?beam.edgeLevel??height:beam.y;
function facadeModel(f){
 const issues=[],eps=1e-8,valid=v=>Number.isFinite(v),tag=m=>({left:'MG',right:'MD',bottom:'TI',top:'TS'})[m.id]||m.id.toUpperCase();
 if(!valid(f.width)||f.width<=0||!valid(f.height)||f.height<=0)issues.push('Saisir une largeur et une hauteur de façade strictement positives.');
 const posts=f.posts.map(p=>({...p,x:p.id==='left'?0:p.id==='right'?f.width:p.x})).sort((a,b)=>a.x-b.x),beams=f.beams.map(b=>({...b,y:beamLevel(b,f.height)}));
 const postMap=Object.fromEntries(posts.map(p=>[p.id,p])),beamMap=Object.fromEntries(beams.map(b=>[b.id,b]));
 const leftEdge=p=>p.id==='left'?0:p.id==='right'?f.width-p.face:p.x-p.face/2,rightEdge=p=>p.id==='left'?p.face:p.id==='right'?f.width:p.x+p.face/2;
 const beamRange=b=>[b.id==='bottom'?b.y:b.id==='top'?b.y-b.face:b.y-b.face/2,b.id==='bottom'?b.y+b.face:b.id==='top'?b.y:b.y+b.face/2];
 if(beamMap.bottom&&beamMap.top&&beamRange(beamMap.bottom)[1]>=beamRange(beamMap.top)[0]-eps)
  issues.push('Laisser une hauteur libre entre les traverses inférieure et supérieure.');
 for(const b of beams)if(postMap[b.start]&&postMap[b.end]&&postMap[b.start].x>postMap[b.end].x)[b.start,b.end]=[b.end,b.start];
 for(const m of [...posts,...beams]){
  if(!valid(m.face)||m.face<=0||m.massMode==='section'&&(!valid(m.section)||m.section<=0||!valid(profileDensity(m))||profileDensity(m)<=0)||m.massMode!=='section'&&(!valid(m.value)||m.value<0))issues.push('Vérifier la largeur, la section et le poids de '+tag(m)+'.');
 }
 for(const p of posts){
  if(!valid(p.x)||p.x<0||p.x>f.width||leftEdge(p)<-eps||rightEdge(p)>f.width+eps)issues.push('Vérifier la position du montant '+tag(p)+'.');
  p.y0=0;p.y1=f.height;
  if(p.spanMode==='between'&&!['left','right'].includes(p.id)){
   const a=beamMap[p.startBeam||'bottom'],b=beamMap[p.endBeam||'top'];
   if(!a||!b||a.y>=b.y){issues.push('Choisir une traverse basse et une traverse haute différentes pour '+tag(p)+'.');continue;}
   p.y0=beamRange(a)[1];p.y1=beamRange(b)[0];
   if(p.y1<=p.y0)issues.push('La longueur nette du montant '+tag(p)+' doit être positive.');
   for(const t of [a,b])if(!postMap[t.start]||!postMap[t.end]||p.x<=postMap[t.start].x||p.x>=postMap[t.end].x)issues.push('Le montant '+tag(p)+' doit se trouver dans la portée de '+tag(t)+'.');
  }
 }
 for(let i=0;i<posts.length;i++)for(let j=i+1;j<posts.length;j++)if(leftEdge(posts[j])<=rightEdge(posts[i])+eps&&Math.min(posts[i].y1,posts[j].y1)>Math.max(posts[i].y0,posts[j].y0)+eps)issues.push('Des montants se chevauchent ou ne laissent pas de baie : '+tag(posts[i])+' / '+tag(posts[j])+'.');
 const solids=posts.map(p=>({owner:p.id,kind:'post',x:leftEdge(p),y:p.y0,width:rightEdge(p)-leftEdge(p),height:p.y1-p.y0})),beamSegments={};
 for(const b of beams){
  const a=postMap[b.start],z=postMap[b.end],[y0,y1]=beamRange(b);beamSegments[b.id]=[];
  if(!valid(b.y)||y0<-eps||y1>f.height+eps||!a||!z||a.x>=z.x){issues.push('Vérifier les appuis et le niveau de la traverse '+tag(b)+'.');continue;}
  if([a,z].some(p=>p.y0>y0+eps||p.y1<y1-eps)){issues.push('La traverse '+tag(b)+' doit rejoindre des montants présents sur toute sa hauteur de profil.');continue;}
  let cursor=rightEdge(a);const end=leftEdge(z),cross=posts.filter(p=>p.x>a.x&&p.x<z.x&&p.y0<y1-eps&&p.y1>y0+eps);
  for(const p of cross){if(p.y0>y0+eps||p.y1<y1-eps)issues.push('Intersection partielle non rectangulaire entre '+tag(p)+' et '+tag(b)+'.');if(leftEdge(p)>cursor+eps)beamSegments[b.id].push({owner:b.id,kind:'beam',x:cursor,y:y0,width:leftEdge(p)-cursor,height:y1-y0});cursor=Math.max(cursor,rightEdge(p));}
  if(end>cursor+eps)beamSegments[b.id].push({owner:b.id,kind:'beam',x:cursor,y:y0,width:end-cursor,height:y1-y0});
  solids.push(...beamSegments[b.id]);
 }
 const beamRects=solids.filter(s=>s.kind==='beam');for(let i=0;i<beamRects.length;i++)for(let j=i+1;j<beamRects.length;j++){const a=beamRects[i],b=beamRects[j];if(a.owner!==b.owner&&Math.min(a.x+a.width,b.x+b.width)>Math.max(a.x,b.x)+eps&&Math.min(a.y+a.height,b.y+b.height)>Math.max(a.y,b.y)+eps)issues.push('Des traverses se chevauchent : '+tag(beamMap[a.owner])+' / '+tag(beamMap[b.owner])+'.');}
 if(!valid(f.extraPercent)||f.extraPercent<0)issues.push('Le pourcentage d’accessoires doit être positif ou nul.');
 const cells=[];
 if(!issues.length){
  const levels=[...new Set([0,f.height,...solids.flatMap(s=>[s.y,s.y+s.height])].map(y=>Math.round(y*1e9)/1e9))].sort((a,b)=>a-b);let previous=[];
  for(let j=0;j<levels.length-1;j++){
   const low=levels[j],high=levels[j+1],mid=(low+high)/2;if(high-low<eps)continue;
   if(mid<(beamMap.bottom?.y??0)||mid>(beamMap.top?.y??f.height))continue;
   const occupied=solids.filter(s=>s.y<mid&&s.y+s.height>mid).map(s=>[s.x,s.x+s.width]).sort((a,b)=>a[0]-b[0]);let cursor=0;const gaps=[];
   for(const [a,b] of occupied){if(a>cursor+eps)gaps.push([cursor,a]);cursor=Math.max(cursor,b)}if(cursor<f.width-eps)gaps.push([cursor,f.width]);
   const current=[];for(const [a,b] of gaps){const old=previous.find(c=>Math.abs(c.x-a)<eps&&Math.abs(c.width-(b-a))<eps&&Math.abs(c.y+c.height-low)<eps);if(old){old.height=high-old.y;current.push(old)}else{const c={x:a,y:low,width:b-a,height:high-low};cells.push(c);current.push(c)}}previous=current;
  }
  cells.sort((a,b)=>a.x-b.x||a.y-b.y);
  for(const c of cells){const mx=c.x+c.width/2,my=c.y+c.height/2;
   const l=posts.find(p=>Math.abs(rightEdge(p)-c.x)<eps&&p.y0<=my&&p.y1>=my),r=posts.find(p=>Math.abs(leftEdge(p)-(c.x+c.width))<eps&&p.y0<=my&&p.y1>=my);
   const below=beams.find(b=>Math.abs(beamRange(b)[1]-c.y)<eps&&beamSegments[b.id]?.some(s=>s.x<=mx&&s.x+s.width>=mx)),above=beams.find(b=>Math.abs(beamRange(b)[0]-(c.y+c.height))<eps&&beamSegments[b.id]?.some(s=>s.x<=mx&&s.x+s.width>=mx));
   c.id=l&&r?l.id+'|'+r.id+'|'+(below?.id||'floor')+'|'+(above?.id||'ceiling'):'cell_'+[c.x,c.y,c.width,c.height].map(v=>Math.round(v*1e6)).join('_');c.bearingSegment=below&&beamSegments[below.id].find(segment=>segment.x<=mx&&segment.x+segment.width>=mx);c.left=l?.id;c.right=r?.id;c.name=(l?tag(l):'Bord')+' → '+(r?tag(r):'Bord')+' · '+(below?tag(below):'bas')+' / '+(above?tag(above):'haut');
  }
 }
 function memberComponent(m,type,segments){const length=segments.reduce((n,s)=>n+(type==='Montant'?s.height:s.width),0),kgM=profileKgM(m),mass=m.massMode==='section'?kgM*length:componentMass(m.value,m.unit,length,m.face),sum=segments.reduce((v,s)=>{const len=type==='Montant'?s.height:s.width;v.x+=(s.x+s.width/2)*len;v.y+=(s.y+s.height/2)*len;return v},{x:0,y:0});return {id:m.id,tag:tag(m),name:m.name,type,length,face:m.face,mass,kgM:length?mass/length:0,x:length?sum.x/length:0,y:length?sum.y/length:0,value:m.massMode==='section'?kgM:m.value,unit:m.massMode==='section'?'kg/m':m.unit,section:m.massMode==='section'?m.section:undefined,density:m.massMode==='section'?profileDensity(m):undefined,material:m.massMode==='section'?PROFILE_MATERIALS[m.material||'aluminium']?.name:undefined};}
 const components=posts.map(p=>memberComponent(p,'Montant',solids.filter(s=>s.kind==='post'&&s.owner===p.id)));
 for(const b of beams)components.push(memberComponent(b,'Traverse',beamSegments[b.id]||[]));
 cells.forEach((cell,i)=>{
  cell.index=i+1;cell.area=cell.width*cell.height;cell.fill=f.fills[cell.id]||{mode:'composition',template:f.defaultTemplate};cell.visibleArea=cell.area;
  const rebate=cell.fill.rebateMm??0;
  const values=['left','right','bottom','top'].map(side=>cell.fill.customRebate?cell.fill.rebateSides?.[side]??rebate:rebate);
  if(values.some(value=>!valid(value)||value<0))issues.push('Vérifier la prise en feuillure du remplissage R'+cell.index+'.');
  const [leftOverlap,rightOverlap,bottomOverlap,topOverlap]=values.map(value=>valid(value)&&value>=0?value/1000:0);
  cell.fabricationWidth=cell.width+leftOverlap+rightOverlap;
  cell.fabricationHeight=cell.height+bottomOverlap+topOverlap;
  cell.area=cell.fabricationWidth*cell.fabricationHeight;
  const segment=cell.bearingSegment;
  const fillLeft=cell.x-leftOverlap,fillRight=cell.x+cell.width+rightOverlap;
  const legacy=cell.fill.bearingMode==='blocks'||cell.fill.leftBlockMm!=null||cell.fill.rightBlockMm!=null;
  const leftMm=cell.fill.leftFillBlockMm??(legacy&&segment?(cell.fill.leftBlockMm??200)+(segment.x-fillLeft)*1000:200);
  const rightMm=cell.fill.rightFillBlockMm??(legacy&&segment?(cell.fill.rightBlockMm??200)+(fillRight-segment.x-segment.width)*1000:200);
  cell.bearingOffsetsMm={leftFillBlockMm:leftMm,rightFillBlockMm:rightMm};
  if(cell.fill.bearingMode==='blocks'){
   const left=leftMm/1000,right=rightMm/1000;
   const length=(cell.fill.blockLengthMm??120)/1000;
   if(!segment)cell.bearingIssue='Aucune traverse sous ce remplissage.';
   else{
    const centers=[fillLeft+left,fillRight-right];
    const start=Math.max(segment.x,fillLeft),end=Math.min(segment.x+segment.width,fillRight);
    if(![left,right,length].every(Number.isFinite)||length<=0||centers[0]-length/2<start-eps||
       centers[1]+length/2>end+eps||centers[1]-centers[0]<length-eps){
     cell.bearingIssue='Les deux cales doivent tenir sous le remplissage, sur la traverse, sans se chevaucher.';
    }else cell.bearingBlocks=centers.map(x=>({x,length}));
   }
  }
  cell.rate=fillMassRate(cell.fill);cell.mass=cell.rate*cell.area;
  if(!valid(cell.rate)||cell.rate<0||cell.fill.mode!=='manual'&&cell.fill.layers?.some(l=>!valid(l.mm)||l.mm<0||!valid(l.rho)||l.rho<0))issues.push('Vérifier le poids ou la composition du remplissage R'+cell.index+'.');
  components.push({id:cell.id,tag:'R'+cell.index,name:cell.fill.name||'Remplissage R'+cell.index,type:'Remplissage',area:cell.area,rate:cell.rate,mass:cell.mass,x:cell.x+(cell.width+rightOverlap-leftOverlap)/2,y:cell.y+(cell.height+topOverlap-bottomOverlap)/2,template:cell.fill.mode==='manual'?'Poids surfacique saisi':FILL_TEMPLATES[cell.fill.template]?.name||'Composition personnalisée'});
 });
 const baseMass=components.reduce((sum,c)=>sum+c.mass,0),cg=baseMass>0?{x:components.reduce((v,c)=>v+c.mass*c.x,0)/baseMass,y:components.reduce((v,c)=>v+c.mass*c.y,0)/baseMass}:{x:f.width/2,y:f.height/2},accessoryMass=baseMass*(f.extraPercent??0)/100;
 if(f.extraPercent)components.push({name:'Accessoires / quincaillerie / autres',tag:'ACC',type:'Complément',percent:f.extraPercent,mass:accessoryMass,x:cg.x,y:cg.y});
 if(components.some(c=>!valid(c.mass)))issues.push('Une valeur de poids ou une unité est invalide.');
 const mass=components.reduce((sum,c)=>sum+c.mass,0),area=f.width*f.height;
 const model={issues:[...new Set(issues)],posts,beams,cells,components,solids,beamSegments,cg,mass,baseMass,accessoryMass,weight:mass*GRAVITY/1000,area,kgM2:mass/area,knM2:mass*GRAVITY/1000/area,kgM:mass/f.width,knM:mass*GRAVITY/1000/f.width,fillArea:cells.reduce((v,c)=>v+c.area,0),postMap,beamMap,leftEdge,rightEdge,beamRange};
 model.fabrication=facadeFabrication(f,model);
 return model;
}
// Global in-plane gravity model: rigid panel and vertical supports. No frame/member stiffness analysis.
function facadeReactions(f,model){
 const config=f.supports||[],supports=config.filter(a=>a.carries!==false),issues=[],warnings=[],gamma=f.gammaG===1.35?1.35:1,W=model.weight;
 for(const a of config)if(![a.x,a.y].every(Number.isFinite)||a.x<0||a.x>f.width||a.y<0||a.y>f.height||a.carries!==false&&(!(a.stiffness>0)||!Number.isFinite(a.stiffness)))issues.push('Vérifier les coordonnées et la rigidité relative de '+a.id.toUpperCase()+'.');
 if(model.issues.length)issues.push('Compléter la géométrie et les masses avant de calculer les réactions.');
 if(!supports.length)return {issues,warnings,rows:[],gamma,weight:W,designWeight:W*gamma,cg:model.cg};
 if(supports.length===1)issues.push('Un seul point porteur ne suffit pas à définir les réactions sans moment de fixation. Ajouter un second point porteur d’coordonnée horizontale y différente.');
 if(supports.length>2&&f.reactionMethod!=='elastic')issues.push('Plus de deux points porteurs : choisir explicitement le modèle panneau rigide sur ressorts verticaux et renseigner leurs rigidités relatives.');
 const S=supports.reduce((v,a)=>v+a.stiffness,0),xbar=supports.reduce((v,a)=>v+a.stiffness*a.x,0)/S,J=supports.reduce((v,a)=>v+a.stiffness*(a.x-xbar)**2,0);
 if(supports.length>=2&&J<1e-12*S)issues.push('Les points porteurs doivent avoir au moins deux coordonnées horizontales y distinctes pour équilibrer le moment du poids.');
 if(issues.length)return {issues:[...new Set(issues)],warnings,rows:[],gamma,weight:W,designWeight:W*gamma,cg:model.cg};
 const rows=supports.map(a=>{const rk=a.stiffness*(W/S+W*(model.cg.x-xbar)*(a.x-xbar)/J);return {...a,rk,rd:gamma*rk}});
 if(rows.some(a=>a.rk< -1e-9))warnings.push('Réaction négative : une attache doit reprendre un effort vers le bas sur le panneau (retenue / traction). Le modèle bilatéral n’est pas valable pour un simple appui sans retenue.');
 return {issues,warnings,rows,gamma,weight:W,designWeight:W*gamma,cg:model.cg,sum:rows.reduce((v,a)=>v+a.rk,0),moment:rows.reduce((v,a)=>v+a.rk*a.x,0),method:supports.length===2?'Deux appuis verticaux · équilibre statique':'Panneau rigide · ressorts verticaux bilatéraux'};
}
// Keep the physical mass when switching input mode or units.
function setFillMode(fill,mode){
 if(mode==='manual'&&fill.mode!=='manual'){fill.value=fillMassRate(fill);fill.unit='kg/m²'}
 fill.mode=mode;
}
function setFillUnit(fill,unit){
 const kg=fillMassRate(fill);fill.unit=unit;fill.value=unit==='kN/m²'?kg*GRAVITY/1000:kg;
}

export {defaultFacade,facadeModel,facadeReactions,PROFILE_MATERIALS,profileDensity,profileKgM,fillMassRate,FILL_TEMPLATES,GRAVITY};

export {junctionFrame} from './facade-junction-frame.mjs';
