import {etaReferenceTables,etaSuggestions} from './eta-fasteners.mjs';

const EPS=1e-7;

function contactRuns(section,axis){
 const {boundary}=section;
 const plane=Math.min(...boundary.map(point=>point[axis]));
 const other=1-axis,runs=[];
 for(const [i,a] of boundary.entries()){
  const b=boundary[(i+1)%boundary.length];
  if(Math.abs(a[axis]-plane)>EPS||Math.abs(b[axis]-plane)>EPS||Math.abs(a[other]-b[other])<=EPS)continue;
  runs.push([Math.min(a[other],b[other]),Math.max(a[other],b[other])]);
 }
 return runs.sort((a,b)=>a[0]-b[0]).reduce((merged,run)=>{
  if(merged.at(-1)?.[1]>=run[0]-EPS)merged.at(-1)[1]=Math.max(merged.at(-1)[1],run[1]);
  else merged.push(run);
  return merged;
 },[]);
}

export function connectionSnapshot(state){
 if(!state?.r.valid||!state.r.hasF2||!state.v.sections?.[1])return null;
 const {v,r}=state,[f1,f2]=v.sections.map(item=>item.p);
 const crossDatum1=f1.fold.type==='L'?(v.o1==='H'?v.h/4:f1.h/2)+f1.zMin:0;
 const datum2=(f2.yMin+f2.yMax)/2;
 const runs1=contactRuns(f1,0).map(([a,b])=>[crossDatum1-b,crossDatum1-a]);
 const runs2=contactRuns(f2,1).map(([a,b])=>[a-datum2,b-datum2]);
 const sections=[
  f1.boundary.map(([a,b])=>[f1.yMin-a,crossDatum1-b]),
  f2.boundary.map(([a,b])=>[b-f2.zMin,a-datum2])
 ];
 const outerPieces=r.splices[1].pieces;
 const baseEdges=sections[0].map(point=>point[1]/1000);
 // Les extrémités de F2 couvrent la section de F1 de rive. Les raccords intérieurs restent à leur abscisse.
 const outerStart=Math.min(outerPieces[0].a,r.f1pos[0]+Math.min(...baseEdges));
 const outerEnd=Math.max(outerPieces.at(-1).b,r.f1pos.at(-1)+Math.max(...baseEdges));
 const verticalFixed=v.o2!=='V'||v.verticalMode==='all'?null:r.splices[1].analysisPieces.map(piece=>piece.supports.at(-1));
 const xOnly=joint=>verticalFixed!==null&&!verticalFixed.some(position=>Math.abs(position-joint.y)<EPS);
 function limits(pieces,at,extend=false){
  const piece=pieces.find(p=>at>=p.a-EPS&&at<=p.b+EPS);
  if(!piece)return [0,0];
  const a=extend&&piece===outerPieces[0]?outerStart:piece.a;
  const b=extend&&piece===outerPieces.at(-1)?outerEnd:piece.b;
  return [(a-at)*1000,(b-at)*1000];
 }
 const joints=r.joints.map(joint=>{
  const along1=v.o1==='H'?joint.z:joint.y,along2=v.o2==='H'?joint.z:joint.y;
  const limit1=limits(r.splices[0].pieces,along1),limit2=limits(outerPieces,along2,true);
  const splice=r.splices.some((family,i)=>family.positions.some(p=>Math.abs(p.s-(i===0?along1:along2))<EPS));
  const pads=runs1.flatMap(a=>runs2.map(b=>{
   const transverse1=[Math.max(a[0],limit2[0]),Math.min(a[1],limit2[1])];
   const transverse2=[Math.max(b[0],limit1[0]),Math.min(b[1],limit1[1])];
   const [Y,Z]=v.o1==='H'?[transverse1,transverse2]:[transverse2,transverse1];
   return {y0:Y[0],y1:Y[1],z0:Z[0],z1:Z[1],leg:runs2.indexOf(b)+1};
  })).filter(p=>p.y1-p.y0>EPS&&p.z1-p.z0>EPS);
  const height=pads.length?Math.max(...pads.map(p=>p.y1))-Math.min(...pads.map(p=>p.y0)):0;
  const traction=Math.max(0,joint.Nx),shear=Math.abs(joint.Vy),moment=Math.abs(joint.MzLocal);
  const demand=Math.hypot(traction,shear,height?1000*moment/height:moment?Infinity:0);
  const geometry=[limit1,limit2].map((limits,i)=>({
   limits,section:sections[i],horizontal:(i===0?v.o1:v.o2)==='H'
  }));
  return {...joint,label:'F1.'+(joint.j+1)+' × F2.'+(joint.k+1),pads,geometry,splice,demand,slotted:xOnly(joint)};
 });
 joints.sort((a,b)=>b.demand-a.demand||a.id-b.id);
 return {joints,rails:[
  {label:'F1',grade:v.mat1,t:f1.tf??f1.t,asymmetric:f1.fold.type!=='T'},
  {label:'F2',grade:v.mat2,t:f2.t}
 ]};
}

export function screwDemand(joint,points){
 if(!points.length)return null;
 const traction=Math.max(0,joint.Nx),moment=joint.MzLocal;
 const toe=moment<=0?Math.min(...joint.pads.map(p=>p.y0)):Math.max(...joint.pads.map(p=>p.y1));
 const arms=points.map(point=>Math.max(0,moment<=0?point.y-toe:toe-point.y));
 const divisor=arms.reduce((sum,arm)=>sum+arm**2,0);
 if(moment&&!divisor)return null;
 return points.map((point,i)=>({...point,N:traction/points.length+(moment?1000*Math.abs(moment)*arms[i]/divisor:0),
  V:Math.abs(joint.Vy)>EPS?Math.abs(joint.Vy)/points.length:0}));
}

function placementPads(joint,settings){
 const r=settings.diameter/2,extra=joint.slotted?Math.max(0,(settings.slotLength-settings.diameter)/2):0;
 return joint.pads.map(p=>({...p,y0:p.y0+settings.edge+extra,y1:p.y1-settings.edge-extra,z0:p.z0+settings.edge,z1:p.z1-settings.edge}))
  .filter(p=>settings.edge>=r&&p.y1>=p.y0-EPS&&p.z1>=p.z0-EPS);
}
const contains=(p,q)=>q.y>=p.y0-EPS&&q.y<=p.y1+EPS&&q.z>=p.z0-EPS&&q.z<=p.z1+EPS;
function gap(a,b,slotExtra){
 return Math.hypot(a.z-b.z,Math.max(0,Math.abs(a.y-b.y)-slotExtra));
}

export function placementQuality(joint,points,settings){
 if(points.length!==settings.count||points.some(point=>!Number.isFinite(point.y)||!Number.isFinite(point.z)))
  return 'Complète les coordonnées des '+settings.count+' fixations.';
 const extra=joint.slotted?Math.max(0,settings.slotLength-settings.diameter):0;
 if(joint.slotted&&settings.slotLength<=settings.diameter)return 'La longueur de l’oblong doit dépasser son diamètre.';
 if(settings.pitch<settings.diameter)return 'L’entraxe minimal doit au moins atteindre le diamètre.';
 const pads=placementPads(joint,settings);
 if(!points.every(point=>pads.some(pad=>contains(pad,point))))return 'Une fixation sort du plat de contact ou de la distance minimale au bord.';
 if(points.some((a,i)=>points.slice(i+1).some(b=>gap(a,b,extra)<settings.pitch-EPS)))return 'Les distances minimales entre fixations ne sont pas respectées.';
 return '';
}

export function proposeFasteners(joint,settings){
 const pads=placementPads(joint,settings);
 const sample=(a,b)=>Array.from({length:9},(_,i)=>a+(b-a)*i/8);
 const candidates=pads.flatMap(p=>sample(p.y0,p.y1).flatMap(y=>sample(p.z0,p.z1).map(z=>({y,z}))));
 if(!candidates.length)return [];
 const extra=joint.slotted?Math.max(0,settings.slotLength-settings.diameter):0;
 const centerY=(Math.min(...joint.pads.map(p=>p.y0))+Math.max(...joint.pads.map(p=>p.y1)))/2;
 const centerZ=(Math.min(...joint.pads.map(p=>p.z0))+Math.max(...joint.pads.map(p=>p.z1)))/2;
 const ordered=candidates.slice().sort((a,b)=>Math.hypot(a.y-centerY,a.z-centerZ)-Math.hypot(b.y-centerY,b.z-centerZ));
 if(settings.count===1&&Math.abs(joint.MzLocal)<EPS)return [ordered[0]];
 let best,bestScore=Infinity;
 for(const first of [...ordered.slice(0,9),...ordered.slice(-12)]){
  const points=[first];
  while(points.length<settings.count){
   let candidate,furthest=-Infinity;
   for(const next of candidates){
    const value=Math.min(...points.map(point=>gap(next,point,extra)));
    if(value>furthest){candidate=next;furthest=value;}
   }
   if(furthest+EPS<settings.pitch)break;
   points.push(candidate);
  }
  if(points.length!==settings.count)continue;
  const loads=screwDemand(joint,points);
  if(!loads)continue;
  const center=points.reduce(([y,z],p)=>[y+p.y/points.length,z+p.z/points.length],[0,0]);
  const score=Math.max(...loads.map(item=>item.N))*1000+Math.hypot(center[0]-centerY,center[1]-centerZ);
  if(score<bestScore){best=points;bestScore=score;}
 }
 return best??[];
}

// ETA-10/0200, 23.03.2018, annexe 146, p. 159. Les suffixes indiquent les montages de l’ETA.
const aluminiumTable={
 annex:146,page:159,products:['JT4-(FR)-4-4,8×L','JT9-(FR)-4-4,8×L'],
 axisI:[.5,.6,.7,.8,.9,1,1.2,1.5,2],axisII:[2,2.5,3],pullOut:[1.4,1.9,2.39],
 v:[['0,67 ac','0,67 ac','0,67 ac'],['0,87 ac','0,87 ac','0,87 ac'],['1,06 ac','1,06 ac','1,06 ac'],
  ['1,37','1,37','1,37 ac'],['1,67','1,67','1,67 a'],['1,98','1,98','1,98 a'],
  ['2,21','2,41','2,60 a'],['2,56','3,04','3,52 a'],[null,null,null]]
};

export function connectionReferenceTables(){
 const [steel]=etaReferenceTables('vis-tole');
 const withNotes=(matrix,values)=>[Array(steel.axisII.length).fill(null),Array(steel.axisII.length).fill(null),
  ...matrix.map((row,i)=>row.map((value,j)=>values[i]?.[j]??value))];
 return [{
  ...steel,axisI:[.5,.55,...steel.axisI],
  n:withNotes(steel.n,[
   {5:'1,40 ac',6:'1,40 ac',7:'1,40 ac'},{5:'1,50 ac',6:'1,50 ac',7:'1,50 ac'},
   {5:'1,60 a',6:'1,60 a',7:'1,60 a'},{6:'1,80 a',7:'1,80 a'}
  ]),
  v:withNotes(steel.v,[
   {5:'1,90 ac',6:'1,90 ac',7:'1,90 ac'},{5:'2,00 ac',6:'2,00 ac',7:'2,00 ac'},
   {5:'2,30 a',6:'2,30 a',7:'2,30 a'},{5:'2,60 a',6:'2,60 a',7:'2,60 a'}
  ])
 },aluminiumTable];
}

function interpolate(x,axis,values){
 const upper=axis.findIndex(value=>value>=x);
 if(upper<0||x<axis[0])return null;
 if(axis[upper]===x)return values[upper];
 const a=axis[upper-1],b=axis[upper];
 return values[upper-1]+(values[upper]-values[upper-1])*(x-a)/(b-a);
}

export function screwCatalogue(snapshot,joint,settings){
 // Component I is the outer F2 plate. Component II is the F1 plate into which the screw threads.
 const grades=[settings.grade2||snapshot.rails[1].grade,settings.grade1||snapshot.rails[0].grade];
 const plates=[snapshot.rails[1],snapshot.rails[0]].map((rail,i)=>({etaGrade:grades[i],material:'Acier',thickness:rail.t}));
 if(settings.diameter!==4.8)return [];
 if(snapshot.rails.every(rail=>/^S\d{3}(?:GD)?$/.test(rail.grade))){
  return etaSuggestions('vis-tole',{stack:'2',screwType:'Autoforeuse',diameter:4.8,plates},[],[]);
 }
 if(!joint.slotted||!snapshot.rails.every(rail=>/^(?:EN\s+AW[- ]?)?\d{4}/i.test(rail.grade))||
    !(Number(settings.rm1)>=165&&Number(settings.rm2)>=165))return [];
 const [t1,t2]=plates.map(plate=>plate.thickness),{axisI,axisII,pullOut,page,annex,products}=aluminiumTable;
 if(t1<axisI[0]||t1>axisI.at(-1)||t1+t2>4.5+EPS)return [];
 const n=interpolate(t2,axisII,pullOut);
 if(n===null)return [];
 return [{product:products.join(' / '),page,annex,t1,t2,n,v:null,pullOutOnly:true}];
}

