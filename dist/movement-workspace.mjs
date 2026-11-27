import {reportSection} from './facade-report.mjs';
import {mountToolNotes,toolNotesMarkup} from './personal-notes.mjs';
export function panelsTouch(a,b){
 // Rectangles inclinés dans le plan de façade, extrudés suivant la profondeur.
 const epsilon=1e-7;
 if(a.far<b.near-epsilon||b.far<a.near-epsilon)return false;
 for(const outline of [a.outline,b.outline])for(let i=0;i<2;i++){
  const p=outline[i],q=outline[i+1],length=Math.hypot(q[0]-p[0],q[1]-p[1]);
  const project=([x,z])=>((q[1]-p[1])*x-(q[0]-p[0])*z)/length;
  const u=a.outline.map(project),v=b.outline.map(project);
  if(Math.max(...u)<Math.min(...v)-epsilon||Math.max(...v)<Math.min(...u)-epsilon)return false;
 }
 return true;
}
import {elementProfileDepth} from './installation-workspace.mjs';
import {supportLocks} from './facade-editor.mjs?v=junction-2';
import {bindCalculationVersions} from './calculation-versions.mjs';
import {esc,printReport,reportButtons,table} from './facade-report.mjs';
import {fingerprint,plausibilityMarkup,savePlausibility,validationFor,attestationText} from './plausibility.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const tool='Tolérances et mouvements',route='#tolerances-mouvements';
const tabs=['Général','Situation générale','Pose des éléments','Déformations','Résultats','Plans et annexes','Contrôle de plausibilité','Notes'];
const situations=[['early','À 30 jours'],['final','Final'],['load','Sous charge']];
const axes=[['x','X · le long de la façade'],['y','Y · hors plan'],['z','Z · vertical']];
const fmt=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2});
const numeric=value=>String(value??'').trim()===''?NaN:Number(value);
const option=(choices,value)=>choices.map(([key,label])=>'<option value="'+esc(key)+'"'+(key===value?' selected':'')+'>'+esc(label)+'</option>').join('');
const panel=content=>'<div class="form-grid">'+content+'</div>';
const field=(name,label,value,kind='text',min)=>'<label class="field">'+esc(label)+'<input name="'+esc(name)+'" type="'+kind+'" value="'+esc(value)+'"'+
 (kind==='number'?' step="any"'+(min===undefined?'':' min="'+min+'"'):'')+'></label>';
const menu=(name,label,values,value)=>'<label class="field">'+esc(label)+'<select name="'+name+'">'+option(values,value)+'</select></label>';

const toleranceFor=(study,slab)=>study.sharedTolerance?study.commonTolerance:slab.tolerance;
const movesFor=(study,slab)=>study.commonDeformation?study.commonMoves:slab.moves;

const installationStages=[['initial','Avant déformation'],...situations.slice(0,2)];
function slabDisplacement(study,slab,stage,axis){
 if(stage==='initial')return 0;
 const moves=movesFor(study,slab);
 const value=numeric(moves?.[stage]?.[axis]);
 return stage==='load'?numeric(moves?.final?.[axis])+value:value;
}
function installed(item,stage){
 return situations.findIndex(([key])=>key===stage)>=situations.findIndex(([key])=>key===item.installStage);
}
function sinceInstallation(study,slab,item,stage,axis){
 return slabDisplacement(study,slab,stage,axis)-slabDisplacement(study,slab,item.installStage||'initial',axis);
}

// Appuis porteurs situés dans l’étage immédiatement sous la dalle.
function bearingLevel(levels,index){return levels[Math.max(0,index-1)].s;}
function spanFactor(xs,width,x){
 const stations=[...new Set(xs.filter(v=>v>=0&&v<=width))].sort((a,b)=>a-b);
 if(stations.length===1)return ((x-stations[0])/Math.max(width-stations[0],stations[0]))**2;
 for(let i=1;i<stations.length;i++)if(x>=stations[i-1]&&x<=stations[i]){
  const r=(x-stations[i-1])/(stations[i]-stations[i-1]);return 4*r*(1-r);
 }
 return 0;
}

export function movementChecks(study,elements){
 const rows=[],issues=[];
 const slabs=new Map(study.slabs.map(slab=>[slab.id,slab]));
 for(const item of study.items){
  const element=elements.find(e=>e.id===item.element),lower=slabs.get(item.lower),upper=slabs.get(item.upper);
  const label=[element?.name,element?.elementName].filter(Boolean).join(' · ')||'Élément à sélectionner';
  if(!element||!lower||!upper||!(numeric(upper.z)>numeric(lower.z))){
   issues.push(label+' · Sélectionne un élément du projet et deux niveaux distincts, dans l’ordre bas / haut.');
   continue;
  }
  for(const [key,caseName] of situations)for(const [axis,axisLabel] of axes){
   if(!installed(item,key))continue;
   const a=sinceInstallation(study,lower,item,key,axis),b=sinceInstallation(study,upper,item,key,axis);
   const fixed=item.datum==='upper'?b:a;
   const carried=Number.isFinite(fixed)?fmt.format(fixed):'—';
   const tolA=numeric(toleranceFor(study,lower)?.[axis]),tolB=numeric(toleranceFor(study,upper)?.[axis]);
   const negative=numeric(item.travel?.[axis]?.negative),positive=numeric(item.travel?.[axis]?.positive);
   if(![a,b,tolA,tolB,negative,positive].every(Number.isFinite)||Math.min(tolA,tolB,negative,positive)<0){
    rows.push([label,caseName,axisLabel,'—','—','À compléter',carried]);continue;
   }
   const relative=(item.datum==='upper'?a-b:b-a),tolerance=tolA+tolB;
   const low=relative-tolerance,high=relative+tolerance;
   rows.push([label,caseName,axisLabel,fmt.format(low)+' à '+fmt.format(high),fmt.format(-negative)+' à '+fmt.format(positive),
    low>=-negative-1e-9&&high<=positive+1e-9?'Course suffisante':'Course insuffisante',carried]);
  }
 }
 return {rows,issues,complete:rows.length>0&&!issues.length&&!rows.some(row=>row[5]==='À compléter')};
}

export function mountMovement(host,project,save,uid){
 let studies=project.movementStudies??[];
 let study=studies.find(item=>encodeURIComponent(item.id)===location.hash.split('/')[1]);
 let active=1,sketchSituation='final';
 const elements=project.elements??[];
 const elementChoices=[['','Choisir un élément'],...elements.map(e=>[e.id,[e.name,e.elementName].filter(Boolean).join(' · ')])];
 const levelChoices=()=>[['','Choisir un niveau'],...study.slabs.map(s=>[s.id,s.name||'Niveau sans nom'])];
 const label=item=>[item.number,item.name].filter(Boolean).join(' · ')||'Contrôle de déformations';
 const link=item=>route+'/'+encodeURIComponent(item.id);
 const status=message=>{const output=host.querySelector('[data-movement-status]');if(output)output.textContent=message;};
 const write=next=>{
  const list=studies.map(item=>item.id===next.id?next:item);
  if(!save(list)){status('Enregistrement impossible.');return false;}
  studies=list;study=next;status('');return true;
 };
 const newLevel=(previous,index)=>({id:uid(),name:'Niveau '+(index+1),z:(Number(previous?.z)||0)+(previous?3000:0),thickness:300,width:5000,depth:3200,setback:500,supports:'500; 4500',spacing:4000});
 const defaultLevels=()=>{const lower=newLevel(null,0);return [lower,newLevel(lower,1)];};
 const columnAxes=s=>String(s.supports??'').trim().split(/[;,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
 const columnX=s=>columnAxes(s).length?columnAxes(s):[(Number(s.width)||5000)*.15,(Number(s.width)||5000)*.85];
 const columnDepth=(s,i)=>Number(s.columnDepths?.[i]??s.setback??500);
 const general=()=>panel(field('number','Numéro de zone',study.number)+field('name','Nom du contrôle',study.name)+
  field('zone','Zone / façade',study.zone)+field('date','Date de l’étude',study.date,'date')+field('author','Auteur',study.author))+
  '<label class="field">Observations<textarea name="notes">'+esc(study.notes)+'</textarea></label>';
 const details=()=>'<button type="button" class="compact" data-add-slab>Ajouter une dalle / un niveau</button><details><summary>Valeurs des niveaux</summary><p>Renseigne les cotes depuis un même repère, dessus de dalle à dessus de dalle.</p>'+
  study.slabs.map((slab,i)=>'<fieldset class="geometry-card" data-slab="'+i+'"><legend>'+esc(slab.name||'Niveau '+(i+1))+'</legend>'+panel(
   field('name','Nom du niveau',slab.name)+field('z','Altitude du dessus de dalle (mm)',slab.z,'number')+
   field('thickness','Épaisseur de dalle (mm)',slab.thickness,'number',0)+field('width','Largeur de la dalle (mm)',slab.width,'number',0)+
   field('depth','Profondeur de dalle (mm)',slab.depth,'number',0)+field('setback','Recul des appuis (mm)',slab.setback,'number',0)+field('supports','Positions des appuis depuis la rive (mm)',slab.supports)+field('spacing','Entraxe de référence (mm)',slab.spacing,'number',0))+
   '<button type="button" class="compact" data-remove-slab="'+i+'"'+(study.items.some(item=>item.lower===slab.id||item.upper===slab.id)?' disabled':'')+'>Retirer le niveau</button></fieldset>').join('')+'</details>';
 function anchorPosition(item,slabs=study.slabs){
  const fixed=slabs.find(s=>s.id===(item.datum==='upper'?item.upper:item.lower));
  const xs=fixed?columnX(fixed):[];
  const index=xs[Number(item.axisIndex)]!==undefined?Number(item.axisIndex):0;
  const axis=xs[index]??0;
  const legacy=numeric(item.offset);
  const shift=numeric(item.axisOffset);
  const offset=Number.isFinite(shift)?shift:Number.isFinite(legacy)?legacy-axis:0;
  return {fixed,xs,index,axis,offset,start:axis+offset};
 }
 function placedBounds(source=study){
  const placed=[];
  for(const [index,item] of source.items.entries()){
   const element=elements.find(e=>e.id===item.element),anchor=anchorPosition(item,source.slabs);
   const high=item.datum==='upper',width=numeric(item.sketchWidth??element?.width),height=numeric(element?.height);
   const attachments=(element?.facade?.supports??[]).filter(a=>Number.isFinite(a.x)&&Number.isFinite(a.y)).sort((a,b)=>high?b.y-a.y:a.y-b.y);
   const ref=attachments.find(a=>a.y===attachments[0].y&&supportLocks(a).includes('uz'))??attachments[0];
   const h=(ref?.x??0)*1000,v=ref?ref.y*1000:high?height:0;
   const previous=item.neighborOf&&placed.find(r=>r.item.placementId===item.neighborOf);
   const left=previous?(item.neighborSide==='above'?previous.left:previous.right+Number(item.sideGap||0)):anchor.start-h;
   const lower=source.slabs.find(s=>s.id===item.lower),upper=source.slabs.find(s=>s.id===item.upper);
   const levels=source.slabs.map(s=>({s})).sort((a,b)=>Number(a.s.z)-Number(b.s.z));
   const support=anchor.fixed&&bearingLevel(levels,levels.findIndex(r=>r.s===anchor.fixed));
   const pose=support?slabDisplacement(source,anchor.fixed,item.installStage||'initial','z'):NaN;
   const factor=support?spanFactor(columnX(support),Number(anchor.fixed.width)||5000,left+h):0;
   const bottom=numeric(anchor.fixed?.z)-v+(factor===0?0:pose*factor);
   placed.push({item,index,left,right:left+width,bottom,top:bottom+height,h,valid:lower&&upper&&numeric(lower.z)<numeric(upper.z)&&width>0&&height>0});
  }
  return placed;
 }
 function jointSummary(){
  const poses=placedBounds(),rows=[];
  for(const a of poses.filter(r=>r.valid)){
   const previous=a.item.neighborOf&&poses.find(r=>r.item.placementId===a.item.neighborOf);
   if(previous&&a.item.neighborSide==='right')rows.push([previous.index+1,a.index+1,'Latéral',fmt.format(a.left-previous.right)]);
   for(const b of poses.filter(r=>r.valid&&r.item.lower===a.item.upper&&Math.min(a.right,r.right)>Math.max(a.left,r.left))){
    const gap=b.bottom-a.top;
    rows.push([a.index+1,b.index+1,'Vertical',Number.isFinite(gap)?fmt.format(gap)+(gap<0?' · chevauchement':''):'À compléter']);
   }
  }
  return rows.length?'<h3>Jeux entre éléments à la pose</h3>'+table(['Élément','Voisin','Sens','Jeu (mm)'],rows):'';
 }
 const placement=()=>'<button type="button" class="compact" data-add-item>Poser un élément du projet</button>'+
  study.items.map((item,i)=>{
   const el=elements.find(e=>e.id===item.element),anchor=anchorPosition(item);
   return '<fieldset class="geometry-card" data-item="'+i+'"><legend>Élément '+(i+1)+'</legend>'+panel(
    menu('element','Élément du projet',elementChoices,item.element)+menu('mount','Situation de pose',[['between','Entre les deux dalles'],['outside','Devant les nez de dalle']],item.mount)+
    menu('lower','Niveau de la dalle basse',levelChoices(),item.lower)+menu('upper','Niveau de la dalle haute',levelChoices(),item.upper)+
    menu('installStage','État du béton à la pose',installationStages,item.installStage||'initial')+menu('datum','Attache fixe posée sur la dalle',[['lower','Attache basse'],['upper','Attache haute']],item.datum)+
    (item.neighborOf?'':menu('axisIndex','Axe de référence sur la dalle fixe',anchor.xs.map((x,k)=>[String(k),'Axe '+(k+1)+' · '+fmt.format(x)+' mm']),String(anchor.index))+
    field('axisOffset','Décalage longitudinal de l’attache depuis cet axe (mm, signé)',anchor.offset,'number'))+field('lowerFix','Repère / position des attaches basses',item.lowerFix)+field('upperFix','Repère / position des attaches hautes',item.upperFix))+
    panel(field('panelDepth','Épaisseur de l’élément (mm)',item.panelDepth||elementProfileDepth(project,el??{},el?.facade),'number',0)+
     (item.neighborSide==='right'?field('sideGap','Jeu latéral avec le voisin de gauche (mm)',item.sideGap,'number',0):''))+
    '<p>Le décalage situe l’attache de référence, ou le bord de départ si aucune attache n’est définie. Une valeur positive suit le sens des abscisses croissantes le long de la rive.</p>'+(el?'<p>Dimensions de l’élément : '+esc([el.width,el.height].map(value=>numeric(value)>0?fmt.format(numeric(value)):'—').join(' × '))+' mm.</p>':'')+
    '<p>Renseigne les courses disponibles à l’autre attache. Saisis 0 pour un sens bloqué.</p>'+panel(axes.map(([axis,name])=>
     field(axis+'.negative',name+' · course négative (mm)',item.travel?.[axis]?.negative,'number',0)+
     field(axis+'.positive',name+' · course positive (mm)',item.travel?.[axis]?.positive,'number',0)).join(''))+
    '<div class="row"><button type="button" data-neighbor="right" data-index="'+i+'" '+(!el?'disabled':'')+'>Ajouter un élément à droite</button>'+
    '<button type="button" data-neighbor="above" data-index="'+i+'" '+(!el?'disabled':'')+'>Poser un élément à l’étage supérieur</button>'+
    '<button type="button" class="compact" data-remove-item="'+i+'">Retirer cet élément</button></div></fieldset>';
  }).join('')+'<div data-joint-summary>'+jointSummary()+'</div>';
 const moveFields=moves=>situations.map(([key,name])=>'<h3>'+(key==='load'?'Supplément dû à la charge':name)+'</h3>'+panel(axes.map(([axis,caption])=>field(key+'.'+axis,caption+' (mm)',moves?.[key]?.[axis],'number')).join(''))).join('');
 const toleranceFields=values=>panel(axes.map(([axis,name])=>field('tolerance.'+axis,name+' (mm)',values?.[axis],'number',0)).join(''));
 const movements=()=>'<label class="field">Déformations des niveaux<select data-common-deformation><option value="individual">Propres à chaque niveau</option><option value="common" '+(study.commonDeformation?'selected':'')+'>Identiques pour tous les niveaux</option></select></label><p>Déplacements depuis le même état de référence, Z positif vers le haut. Sous charge, le calcul additionne le déplacement final et le supplément dû à la charge.</p>'+
  (study.commonDeformation?'<fieldset data-common-moves><legend>Déplacements communs à tous les niveaux</legend>'+moveFields(study.commonMoves)+'</fieldset>':'')+
  '<label class="field">Tolérances du béton<select data-tolerance-mode><option value="individual">Propres à chaque dalle</option><option value="common" '+(study.sharedTolerance?'selected':'')+'>Identiques pour toutes les dalles</option></select></label>'+
  (study.sharedTolerance?'<fieldset data-common-tolerance><legend>Tolérances communes à toutes les dalles (±)</legend>'+toleranceFields(study.commonTolerance)+'</fieldset>':'')+
  (study.commonDeformation&&study.sharedTolerance?'':study.slabs.map((slab,index)=>'<fieldset class="geometry-card" data-slab="'+index+'"><legend>'+esc(slab.name||'Niveau '+(index+1))+'</legend>'+
   (study.commonDeformation?'':moveFields(slab.moves))+
   (study.sharedTolerance?'':'<h3>Tolérances béton ±</h3>'+toleranceFields(slab.tolerance))+'</fieldset>').join(''));
 const initialCamera={yaw:.46,pitch:.38,zoom:1};
 let camera={...initialCamera};
 function projectPlan(x,y,z,cam,cx,cy){
  const dx=x-cx,dy=y-cy,c=Math.cos(cam.yaw),sn=Math.sin(cam.yaw);
  return [dx*c+dy*sn,(dx*sn-dy*c)*Math.sin(cam.pitch)-z*Math.cos(cam.pitch)];
 }
 let chosenFloor=null;
 function slabViews(situation,interactive=true,source=study){
  const levels=source.slabs.map((s,i)=>({s,i})).sort((a,b)=>(numeric(a.s.z)||0)-(numeric(b.s.z)||0));
  if(!levels.length)return interactive?'<button type="button" data-start-levels>Créer les deux dalles et les deux piliers</button>':'';
  const pairs=levels.length===1?[[levels[0],null]]:levels.slice(1).map((upper,i)=>[levels[i],upper]);
  const stack=pairs.length>1;
  const poses=placedBounds(source);
  const cam=interactive?camera:initialCamera;
  const peak=Math.max(1,...levels.map(({s})=>Math.abs(slabDisplacement(source,s,situation,'z')||0)));
  const amplit=30/Math.max(10,peak);
  const zoomBox=(x,y,w,h)=>[x+w*(1-1/cam.zoom)/2,y+h*(1-1/cam.zoom)/2,w/cam.zoom,h/cam.zoom].join(' ');
  const controls=interactive?' data-orbit style="width:100%;max-height:46rem;font:14px system-ui;touch-action:none;cursor:grab"':' style="width:100%;max-height:46rem;font:14px system-ui"';
  const hint=interactive?' Glisser pour tourner, molette pour zoomer. Maj + glisser pour déplacer un appui ou une dalle en situation générale.':'';
  const note=situation?'Déformée verticale amplifiée · interpolation schématique entre les axes des appuis. Élément rigide. Point plein : attache côté béton. Si les positions s’écartent, un trait rejoint le point creux côté élément.':'Vue schématique · cotes en mm.';
  const selected=pairs.find(([low])=>low.s.id===chosenFloor)?.[0]??pairs.at(-1)[0];
  const supportSelect=interactive&&!situation&&pairs.at(-1)[1]?'<div class="row">'+
   (stack?'<label>Étage <select data-floor-choice>'+pairs.map(([low,high])=>'<option value="'+esc(low.s.id)+'" '+(low===selected?'selected':'')+'>'+esc(low.s.name)+' → '+esc(high.s.name)+'</option>').join('')+'</select></label>':'')+
   '<label>Appuis <select data-support-kind="'+selected.i+'"><option value="column">Colonnes</option><option value="wall" '+(selected.s.supportKind==='wall'?'selected':'')+'>Murs perpendiculaires à la rive</option></select></label></div>':'';
  const fields=[];
  const editPanel=interactive&&!situation;
  let offset=0,lastOffset=0;
  const panels=[];
  const content=pairs.map(([low,high],pairIndex)=>{
   const height=high?numeric(high.s.z)-numeric(low.s.z):NaN;
   const rows=[low,high].filter(Boolean);
   const extent=stack?levels:rows;
   const width=Math.max(1,...extent.map(({s})=>Number(s.width)||Number(s.spacing)*1.4||5000));
   const maxDepth=Math.max(...extent.map(({s})=>Number(s.depth)||width*.65));
   const scale=Math.min(330/width,175/(stack?Math.max(...pairs.map(([a,b])=>Number(b.s.z)-Number(a.s.z)||3000),1):(height>0?height:3000)),95/(maxDepth*.5));
   const rise=(height>0?height:3000)*scale;
   const front=(x,d,z)=>{
    const [px,py]=projectPlan(x*scale,d*maxDepth*scale,z,cam,width*scale/2,maxDepth*scale/2);
    return [335+px,250+py];
   };
   const poly=(points,fill)=>'<polygon points="'+points.map(p=>p.join(',')).join(' ')+'" fill="'+fill+'" stroke="#435967"/>';
   const line=(a,b,color='#526876',weight=1)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+weight+'"/>';
   const caption=(p,label)=>'<text x="'+p[0]+'" y="'+p[1]+'" fill="#163e50">'+esc(label)+'</text>';
   const dim=(row,key,title,value,a,b,pos)=>{
    let label=title+' · '+(Number.isFinite(value)?fmt.format(value)+' mm':'à saisir');
    if(editPanel&&low===selected){
     const number=fields.length+1;
     const name=title+' · '+(row.s.name||'Niveau '+(row.i+1));
     fields.push('<label style="display:grid;grid-template-columns:minmax(7rem,1fr) 6rem auto;align-items:center;gap:.4rem"><span>'+esc(name)+' ('+number+')</span><input style="width:100%;min-width:0" type="number" step="any" data-panel-cote="'+key+'" data-base="'+low.i+'" data-level="'+row.i+'" aria-label="'+esc(name)+'" value="'+(Number.isFinite(value)?value:'')+'"><span>mm</span></label>');
     label=String(number);
     pos=[(a[0]+b[0])/2+4,(a[1]+b[1])/2-4];
    }
    return line(a,b)+[a,b].map(([x,y])=>line([x-3,y+4],[x+3,y-4])).join('')+
     '<g data-value="'+(Number.isFinite(value)?value:'')+'" transform="translate('+pos.join(' ')+')" '+(interactive?'role="button" tabindex="0" style="cursor:pointer" aria-label="'+esc(title)+'" data-slab-cote="'+key+'" data-level="'+row.i+'" data-base="'+low.i+'"':'')+'><rect x="-4" y="-14" width="'+(label.length*7.6+10)+'" height="20" fill="white"/>'+caption([0,0],label)+'</g>';
   };
   let drawing='',dimensions='';
   const dragAttr=(row,key,index='')=>interactive&&!situation?'data-solid="'+key+'" data-index="'+index+'" data-level="'+row.i+'" data-base="'+low.i+'" data-scale="'+scale+'" style="cursor:grab;touch-action:none" tabindex="0" role="button" aria-label="'+esc((key==='column'?(row.s.supportKind==='wall'?'Mur ':'Pilier ')+(index+1):'Dalle')+' · '+row.s.name)+'"':'';

   for(const [j,row] of rows.entries()){
    const s=row.s,z=j*rise,w=Number(s.width)||width,t=Math.min(28,Math.max(4,(Number(s.thickness)||200)*scale));
    const depth=Number(s.depth)||width*.65;
    const pt=(x,d,h=z)=>front(x,d*depth/maxDepth,h);
    const xs=columnX(s),setback=columnDepth(s,0),d=setback/depth;
    const dz=situation?slabDisplacement(source,s,situation,'z'):NaN;
    const bearingAxes=columnX(bearingLevel(levels,levels.indexOf(row)));
    const supports=[...new Set(bearingAxes.filter(x=>x>=0&&x<=w))].sort((a,b)=>a-b);
    const stops=[...new Set([0,...supports,w])].sort((a,b)=>a-b);
    const stations=[0],lift=[0];
    for(let k=1;k<stops.length;k++){
     const a=stops[k-1],b=stops[k],bends=Number.isFinite(dz)&&dz!==0&&supports.includes(a)&&supports.includes(b);
     const cantilever=Number.isFinite(dz)&&dz!==0&&supports.length===1;
     const n=bends||cantilever?18:1;
     for(let i=1;i<=n;i++){
      const f=i/n;stations.push(a+(b-a)*f);
      if(k===1&&i===1)lift[0]=(dz||0)*amplit*spanFactor(supports,w,0);
      lift.push((dz||0)*amplit*spanFactor(supports,w,stations.at(-1)));
     }
    }
    const edge=(depth,offset)=>stations.map((x,i)=>pt(x,depth,z+lift[i]+offset));
    const near=Math.cos(cam.yaw)>=0?0:1,side=Math.sin(cam.yaw)>=0?w:0;
    const top=edge(near,0),bottom=edge(near,-t);
    if(!stack||!j||pairIndex===pairs.length-1){
     drawing+='<g data-slab-body="'+row.i+'" '+dragAttr(row,'slab')+'>'+
      poly([...edge(0,0),...edge(1,0).reverse()],'#edf3f5')+
      poly([...top,...bottom.reverse()],'#c4d3da')+
      poly([pt(side,0),pt(side,1),pt(side,1,z-t),pt(side,0,z-t)],'#d8e2e7')+'</g>';
     for(const item of source.items){
      const anchor=anchorPosition(item,source.slabs);
      if((situation&&!installed(item,situation))||anchor.fixed!==s||!item.element||item.lower===item.upper||!source.slabs.some(r=>r.id===item.lower)||!source.slabs.some(r=>r.id===item.upper))continue;
      const element=elements.find(e=>e.id===item.element);
      const ew=numeric(item.sketchWidth??element?.width),eh=numeric(element?.height);
      if(!(ew>0&&eh>0))continue;
      const refHigh=item.datum==='upper';
      const attachments=(element.facade?.supports??[]).filter(a=>Number.isFinite(a.x)&&Number.isFinite(a.y)).map(a=>({...a,h:a.x*1000,v:a.y*1000,locks:supportLocks(a)}));
      const sorted=[...attachments].sort((a,b)=>refHigh?b.v-a.v:a.v-b.v);
      const reference=sorted.find(a=>a.v===sorted[0].v&&a.locks.includes('uz'))??sorted[0];
      const origin=poses.find(p=>p.item===item).left,baseV=reference?.v??(refHigh?eh:0);
      const attachSlab=a=>a===reference?s:source.slabs.find(r=>r.id===(Math.abs(a.v-baseV)<=Math.abs(a.v-(refHigh?0:eh))?s.id:refHigh?item.lower:item.upper));
      const depthMm=numeric(item.panelDepth)||elementProfileDepth(project,element,element.facade)||0;
      const face=item.mount==='outside'?-depthMm/depth:0;
      const displacement=(slab,h,axis)=>{
       if(!situation||!slab)return 0;
       const sw=Number(slab.width)||width;
       const k=axis==='z'?spanFactor(columnX(bearingLevel(levels,levels.findIndex(r=>r.s===slab))),sw,origin+h):1;
       return (sinceInstallation(source,slab,item,situation,axis)||0)*k;
      };
      const amp=amplit/scale;
      const fixedH=reference?.h??0;
      const transform=factor=>{
       const motion=a=>axes.map(([axis])=>factor*displacement(attachSlab(a),a.h,axis));
       const sameLevel=attachments.filter(a=>a.v===baseV&&a.locks.includes('uz'));
       const opposite=sameLevel.filter(a=>a.h!==fixedH).sort((a,b)=>Math.abs(b.h-fixedH)-Math.abs(a.h-fixedH))[0];
       let tilt=0;
       if(reference?.locks.includes('uz')&&opposite&&!attachments.some(a=>a.locks.includes('rx'))){
        const span=opposite.h-fixedH;
        tilt=Math.atan((motion(opposite)[2]-motion(reference)[2])/span);
       }
       const cos=Math.cos(tilt),sin=Math.sin(tilt);
       const rotated=(h,v)=>[(h-fixedH)*(cos-1)-(v-baseV)*sin,0,(h-fixedH)*sin+(v-baseV)*(cos-1)];
       const shift=['uy','ux','uz'].map((lock,i)=>{
        const driver=reference?.locks.includes(lock)?reference:sorted.find(a=>a.locks.includes(lock));
        if(driver)return motion(driver)[i]-rotated(driver.h,driver.v)[i];
        return attachments.length?0:factor*displacement(s,0,axes[i][0]);
       });
       return {motion,rotated,shift};
      };
      const {motion,rotated,shift}=transform(amp),actual=transform(1);
      const pose=slabDisplacement(source,s,item.installStage||'initial','z')||0;
      const initialLift=situation?pose*amp*spanFactor(bearingAxes,w,origin+fixedH):0;
      const projectPoint=(h,v,thick,d)=>pt(origin+h+d[0],face+(thick+d[1])/depth,z+(v-baseV+initialLift+d[2])*scale);
      const point=(h,v,thick=0)=>projectPoint(h,v,thick,rotated(h,v).map((value,i)=>value+shift[i]));
      const facePoints=(d)=>[[0,0],[ew,0],[ew,eh],[0,eh]].map(([h,v])=>point(h,v,d));
      const f=facePoints(0),back=facePoints(depthMm);
      const body=(palette)=>{let body=poly(back,palette[0]);
      for(let k=0;k<4;k++){const n=(k+1)%4;body+=poly([f[k],f[n],back[n],back[k]],palette[1]);}
      return body+poly(f,palette[2]);};
      const markers=attachments.map(a=>{
       const panelPoint=point(a.h,a.v),concretePoint=projectPoint(a.h,a.v,0,motion(a));
       const [x,y]=concretePoint,[px,py]=panelPoint;
       const relative=Math.hypot(x-px,y-py)>.5;
       return '<g><title>'+esc(a.name||a.id)+' · '+esc(a.locks.join(', ')||'libre')+'</title>'+
        (relative?line(panelPoint,concretePoint,'#862449',1.5)+'<circle cx="'+px+'" cy="'+py+'" r="2.5" fill="white" stroke="#862449"/>':'')+
        '<circle cx="'+x+'" cy="'+y+'" r="3" fill="#862449"/></g>';
      }).join('');
      const outline=[[0,0],[ew,0],[ew,eh],[0,eh]].map(([h,v])=>{
       const delta=actual.rotated(h,v);
       return [origin+h+delta[0]+actual.shift[0],Number(s.z)+v-baseV+(situation?pose*spanFactor(bearingAxes,w,origin+fixedH):0)+delta[2]+actual.shift[2]];
      });
      const nearFace=face*depth+actual.shift[1];
      panels.push({outline,near:nearFace,far:nearFace+depthMm,contacts:[],index:source.items.indexOf(item)+1,
       render(status,names){const palette=status==='contact'?['#efaba5','#c45750','#e67870']:status==='clear'?['#a4d6b1','#4e9762','#78c18c']:['#cad1d3','#87979b','#aab9bd'];
        return '<g data-placed-element="'+esc(item.element)+'" data-contact="'+status+'" transform="translate(0 '+(-panelOffset)+')"><title>'+esc(element.name)+' · '+fmt.format(depthMm)+' mm · '+esc(names)+'</title><g opacity=".75">'+body(palette)+'</g>'+markers+'</g>'; }});
      const panelOffset=offset;
     }
     drawing+=caption(pt(0,1,z+8),(s.name||'Dalle')+(Number.isFinite(dz)?' · ΔZ '+fmt.format(dz)+' mm':''));
    }
    if(!j&&high){
     for(const [i,x] of xs.entries()){
      const cd=columnDepth(s,i)/depth,a=pt(x,cd),b=pt(x,cd,rise);
      if(s.supportKind==='wall'){
       const half=(Number(s.wallThickness)||200)/2,end=cd+(Number(s.wallWidth)||1200)/depth;
       const wallFace=(d1,d2,x1,x2)=>[pt(x1,d1),pt(x2,d2),pt(x2,d2,rise),pt(x1,d1,rise)];
       const sideX=Math.sin(cam.yaw)>=0?x+half:x-half,nearY=Math.cos(cam.yaw)>=0?cd:end;
       drawing+='<g '+dragAttr(row,'column',i)+'>'+poly(wallFace(cd,end,sideX,sideX),'#9bb2bd')+poly(wallFace(nearY,nearY,x-half,x+half),'#668594')+'</g>';
       if(i===0)dimensions+=dim(row,'wallWidth','Largeur du mur',Number(s.wallWidth)||1200,pt(x,cd),pt(x,end),[30,290])+dim(row,'wallThickness','Épaisseur du mur',half*2,pt(x-half,cd),pt(x+half,cd),[30,316]);
      }else drawing+='<g '+dragAttr(row,'column',i)+'>'+line(a,b,'#345464',11)+line([a[0]-2,a[1]],[b[0]-2,b[1]],'#8ca5ac',4)+line(a,b,'transparent',20)+'</g>';
     }
     for(let i=1;i<xs.length;i++)if(s.columnDepths&&(editPanel||columnDepth(s,i)!==setback))dimensions+=dim(row,'depthP-'+i,'Recul P'+(i+1),columnDepth(s,i),pt(xs[i],0),pt(xs[i],columnDepth(s,i)/depth),[525,320+20*(i-1)]);
     for(let i=1;i<xs.length;i++)dimensions+=dim(row,'pitch-'+i,'Entraxe '+i+'–'+(i+1),Math.abs(xs[i]-xs[i-1]),pt(xs[i-1],0,-26),pt(xs[i],0,-26),[pt((xs[i-1]+xs[i])/2,0,-26)[0]-50,355+(i%2)*16]);
     if(xs.length===1&&interactive&&!situation)dimensions+='<g transform="translate(115 362)" role="button" tabindex="0" style="cursor:pointer" data-extra-column="'+row.i+'"><rect y="-15" width="175" height="21" fill="white"/><text>+ Ajouter un second '+(s.supportKind==='wall'?'mur':'pilier')+'</text></g>';
    }
    dimensions+=dim(row,'thickness','Épaisseur',numeric(s.thickness),pt(w,0),pt(w,0,z-t),[pt(w,0)[0]+8,pt(w,0)[1]+14]);
    if(editPanel){
     dimensions+=dim(row,'z','Altitude du dessus de dalle',numeric(s.z),pt(0,1),pt(0,1,z+6),[0,0]);
     if(j)dimensions+=dim(row,'width','Largeur de dalle',numeric(s.width),pt(0,0,z+16),pt(w,0,z+16),[0,0])+dim(row,'depth','Profondeur de dalle',numeric(s.depth),pt(w,0),pt(w,1),[0,0]);
     if(!j&&high)xs.forEach((x,i)=>{dimensions+=dim(row,'column-'+i,'Position de l’axe '+(i+1),x,pt(0,0,-12-i*8),pt(x,0,-12-i*8),[0,0]);});
    }
    if(!j){
     dimensions+=dim(row,s.columnDepths?'depthP-0':'setback',s.supportKind==='wall'?'Recul du mur':s.columnDepths?'Recul P1':'Recul des piliers',setback,pt(0,0),pt(0,d),[5,215])+
      dim(row,'width','Largeur',numeric(s.width),pt(0,0,-55),pt(w,0,-55),[285,404])+
      dim(row,'depth','Profondeur',numeric(s.depth),pt(w,0),pt(w,1),[510,280]);
    }
   }
   if(high)dimensions+=dim(high,'height','Hauteur d’étage',height,front(width,1,0),front(width,1,rise),[550,184]);
   if(stack){
    lastOffset=offset;offset+=rise*Math.cos(cam.pitch);
    return '<g transform="translate(0 '+(-lastOffset)+')">'+drawing+(!situation&&low===selected?dimensions:'')+'</g>';
   }
   return drawing+(situation?'':dimensions);
  }).join('');
  const warning=pairs.some(([a,b])=>b&&!(numeric(b.s.z)>numeric(a.s.z)))?'<p>Les altitudes sont identiques ou incomplètes. Les niveaux sont espacés sur le schéma.</p>':'';
  const known=panels.every(panel=>panel.outline.every(point=>point.every(Number.isFinite)))&&!warning;
  for(let i=0;i<panels.length;i++)for(let j=i+1;j<panels.length;j++){
   const a=panels[i],b=panels[j];
   if(known&&panelsTouch(a,b)){a.contacts.push(b.index);b.contacts.push(a.index);}
  }
  const placed=panels.map(panel=>panel.render(!known?'unknown':panel.contacts.length?'contact':'clear',
   !known?'Altitudes à compléter':panel.contacts.length?'Contact avec élément '+panel.contacts.join(', '):'Sans contact')).join('');
  const figure='<figure style="margin:0"><svg aria-label="Niveaux superposés" viewBox="'+zoomBox(0,-lastOffset-35,775,460+lastOffset)+'"'+controls+'>'+content+placed+'</svg><figcaption>'+note+hint+(panels.length?' Vert · sans contact. Rouge · contact ou chevauchement. Gris · altitudes à vérifier.':'')+'</figcaption></figure>';
  return supportSelect+warning+(editPanel?'<div style="display:flex;flex-wrap:wrap;gap:1rem;align-items:flex-start"><section style="flex:1 1 17rem;display:grid;gap:.45rem"><h3>Cotations</h3>'+fields.join('')+'</section><div style="flex:3 1 32rem;min-width:0">'+figure+'</div></div>':figure);

 }
 function deformationSketch(situation,interactive=false){
  const caseName=situations.find(([key])=>key===situation)?.[1]??'';
  const figures=study.items.map((item,index)=>{
   if(elements.find(e=>e.id===item.element)?.facade?.supports?.length)return '';
   if(!installed(item,situation))return '<p>'+esc(elements.find(e=>e.id===item.element)?.name||'Élément')+' · pose ultérieure.</p>';
   const lower=study.slabs.find(s=>s.id===item.lower),upper=study.slabs.find(s=>s.id===item.upper);
   const element=elements.find(e=>e.id===item.element);
   const height=numeric(upper?.z)-numeric(lower?.z),width=numeric(item.sketchWidth??element?.width);
   if(!(height>0&&width>0))return '';
   const scale=Math.min(280/width,185/height),w=width*scale,h=height*scale;
   const cam=interactive?camera:initialCamera;
   const project=([x,y,z])=>{
    const [px,py]=projectPlan(x,y,z,cam,w/2,32);
    return [255+px*cam.zoom,215+(py+h*Math.cos(cam.pitch)/2)*cam.zoom];
   };
   const polygon=(points,fill)=>'<polygon points="'+points.map(p=>project(p).join(',')).join(' ')+'" fill="'+fill+'" stroke="#4b6773"/>';
   const line=(a,b,style='')=>'<line x1="'+project(a)[0]+'" y1="'+project(a)[1]+'" x2="'+project(b)[0]+'" y2="'+project(b)[1]+'" '+style+'/>';
   const dot=(p,solid)=>{const [x,y]=project(p);return '<circle cx="'+x+'" cy="'+y+'" r="5" fill="'+(solid?'#244b60':'white')+'" stroke="#244b60" stroke-width="2"/>';};
   const text=(p,label)=>{const [x,y]=project(p);return '<text x="'+x+'" y="'+y+'" fill="#234a5c">'+esc(label)+'</text>';};
   const dimension=(point,key,value,label)=>{
    const caption=fmt.format(value)+' mm';
    if(!interactive)return text(point,caption);
    const [x,y]=project(point),width=Math.max(53,caption.length*7.4+12);
    return '<g role="button" tabindex="0" aria-label="'+esc('Modifier '+label)+'" data-sketch-dimension="'+key+'" data-sketch-item="'+index+'" data-value="'+value+'" transform="translate('+x+' '+y+')" style="cursor:text">'+
     '<title>'+esc(label)+'</title><rect x="-5" y="-14" width="'+width+'" height="20" rx="3" fill="white"/><text fill="#125980" font-weight="650">'+caption+'</text></g>';
   };
   const slab=(z,item)=>{const t=Math.max(3,Math.min(28,(numeric(item.thickness)||0)*scale));
    return polygon([[0,0,z],[w,0,z],[w,65,z],[0,65,z]],'#eef3f5')+
     polygon([[0,0,z],[w,0,z],[w,0,z-t],[0,0,z-t]],'#b7ccd4')+text([0,0,z+10],item.name||'Dalle');};
   const refHigh=item.datum==='upper';
   const delta=axes.map(([axis])=>{
    const a=sinceInstallation(study,lower,item,situation,axis),b=sinceInstallation(study,upper,item,situation,axis);
    return refHigh?a-b:b-a;
   });
   const fixedMotion=axes.map(([axis])=>sinceInstallation(study,refHigh?upper:lower,item,situation,axis));
   const known=delta.every(Number.isFinite);
   const max=Math.max(...delta.concat(fixedMotion).filter(Number.isFinite).map(Math.abs),0);
   const magnification=max?Math.min(10,45/(max*scale)):1;
   const y=item.mount==='outside'?-13:0,fixedZ=refHigh?h:0;
   const heightOfElement=numeric(element?.height)>0?numeric(element.height)*scale:h;
   const freeZ=fixedZ+(refHigh?-1:1)*heightOfElement;
   const ref=[0,y,fixedZ],mobile=[0,y,freeZ];
   const translated=p=>p.map((v,i)=>v+(Number.isFinite(fixedMotion[i])?fixedMotion[i]*scale*magnification:0));
   const free=translated(mobile),fixed=translated(ref);
   const motionOfMobile=free.map((v,i)=>v+(Number.isFinite(delta[i])?delta[i]*scale*magnification:0));
   const hangers=line(ref,mobile,'stroke="#687e88" stroke-dasharray="4 3"')+
    polygon([fixed,translated([w,y,fixedZ]),translated([w,y,freeZ]),free],'#dfb7c5')+
    line([0,0,fixedZ],fixed,'stroke="#862449"')+dot(fixed,true)+dot(motionOfMobile,false)+
    line(free,motionOfMobile,'stroke="#9a2d50" stroke-width="2"')+
    text([0,y,fixedZ+14],'Attache fixe · ΔZ depuis la pose '+(Number.isFinite(fixedMotion[2])?fmt.format(fixedMotion[2])+' mm':'à saisir'));
   const measurements=line([w+28,0,0],[w+28,0,h],'stroke="#647f8b"')+
    [0,h].map(z=>line([w+10,0,z],[w+36,0,z],'stroke="#647f8b"')).join('')+
    dimension([w+35,0,h/2],'height',height,'la hauteur entre dalles')+
    line([0,0,-34],[w,0,-34],'stroke="#647f8b"')+dimension([w*.35,0,-48],'width',width,'la largeur représentée');
   const name=[element?.name,element?.elementName].filter(Boolean).join(' · ');
   return '<figure style="margin:.85rem 0;break-inside:avoid"><figcaption><strong>'+esc(name)+'</strong> · '+esc(caseName)+'</figcaption>'+
    '<svg '+(interactive?'data-orbit':'')+' role="img" aria-label="Croquis 3D des dalles, des attaches et de leur mouvement relatif" viewBox="0 0 570 430" style="width:100%;max-height:28rem;touch-action:none;cursor:grab;background:#f3f6f7;font:13px system-ui">'+
    slab(0,lower)+slab(h,upper)+hangers+measurements+'</svg>'+
    '<p>Point plein · référence. Point creux · attache contrôlée. Vue locale de l’élément depuis sa position de pose.'+
    (known?' Déplacement relatif X '+fmt.format(delta[0])+' mm · Y '+fmt.format(delta[1])+' mm · Z '+fmt.format(delta[2])+
     ' mm.'+(max?' Amplification des déplacements × '+fmt.format(magnification)+'.':''):
     ' Saisis les déplacements des deux niveaux pour afficher la déformée.')+'</p></figure>';
  }).join('');
  return figures||(study.items.some(item=>elements.find(e=>e.id===item.element)?.facade?.supports?.length)?'':'<p>Associe un élément dimensionné à deux niveaux pour afficher le croquis.</p>');
 }
 function sketchPane(){
  return '<h3>Croquis de contrôle des déformations</h3><label class="field">Situation affichée<select data-movement-sketch-situation>'+
   option(situations,sketchSituation)+'</select></label><p>Clique sur une cote pour la modifier.</p><div data-movement-sketch>'+slabViews(sketchSituation)+deformationSketch(sketchSituation,true)+'</div>';
 }
 function results(onlyStage){
  const {rows,issues}=movementChecks(study,elements);
  return '<p>Le tableau donne l’enveloppe de course à partir des déplacements saisis pour les niveaux. Le schéma situe les attaches sur la déformée locale des dalles. La course à l’attache mobile dépend de la différence entre les mouvements des deux dalles depuis cette même date. L’intervalle ajoute les tolérances des deux dalles dans les deux sens. Ce contrôle porte sur les courses déclarées.</p>'+
   issues.map(issue=>'<p>'+esc(issue)+'</p>').join('')+
   (rows.length?table(['Élément','Situation','Direction','Mouvement de l’élément depuis la pose (mm)','Course requise à l’attache mobile (mm)','Course disponible (mm)','Vérification'],rows.filter(r=>!onlyStage||r[1]===situations.find(([key])=>key===onlyStage)?.[1]).map(r=>[...r.slice(0,3),r[6],...r.slice(3,6)]),row=>row[6]==='Course insuffisante'):'<p>Aucun contrôle calculable.</p>');
 }
 const context=()=>movementChecks(study,elements).complete?{project:project.id,tool,id:study.id,label:label(study),href:link(study),
  signature:fingerprint(['déplacements depuis la pose v2',study,study.items.map(item=>elements.find(e=>e.id===item.element))])}:null;
 function render(){
  if(!study){
   host.innerHTML='<section class="panel"><div class="row between"><h2>Contrôles du projet</h2><button class="primary" type="button" data-new-movement>Nouveau contrôle</button></div>'+
    (studies.length?'<ul class="list">'+studies.map(item=>'<li class="row between"><div><strong>'+esc(label(item))+'</strong><span class="muted">'+
     esc([item.zone,item.slabs.length+' niveau(x)',item.items.length+' élément(s)'].filter(Boolean).join(' · '))+'</span></div><a class="compact" href="'+esc(link(item))+'">Modifier</a><div data-calculation-versions="'+esc(item.id)+'"></div></li>').join('')+'</ul>':'<p>Aucun contrôle enregistré.</p>')+
    '<p data-movement-status role="status"></p></section>';
   for(const container of host.querySelectorAll('[data-calculation-versions]')){
    bindCalculationVersions(host,{container,read:()=>studies.find(item=>item.id===container.dataset.calculationVersions),
     refresh:render,write:next=>{
      if(!write(next))return false;
      study=null;
     }});
   }
   return;
  }
  const panes=[general,details,placement,movements,()=>'<div data-stage-results>'+results(sketchSituation)+'</div>',()=>'<div data-movement-annex></div>',()=>plausibilityMarkup(context())+
   (validationFor(context())?reportButtons('data-movement-print'):''),()=>'<div data-tool-notes></div>'];
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a class="facade-sidebar-title" href="'+route+'">'+esc(label(study))+'<span>Tous les contrôles</span></a><nav aria-label="Étapes du contrôle">'+
   [0,1,2,3,4,7,5,6].map(i=>'<button type="button" data-movement-tab="'+i+'"'+(active===i?' aria-current="step"':'')+'>'+esc(tabs[i])+'</button>').join('')+'</nav></aside>'+
   '<div class="facade-content"><section class="panel">'+(active===6?'':'<h2>'+tabs[active]+'</h2>')+(active===1?'<div data-slab-views>'+slabViews(null)+'</div>':'')+panes[active]()+
   ([2,3,4].includes(active)?sketchPane():'')+'<p data-movement-status role="status"></p></section></div></div>';
  mountToolNotes(host.querySelector('[data-tool-notes]'),project,study.id,'Tolérances et mouvements',label(study),{annexKey:'mouvements-'+study.id});
  const annex=host.querySelector('[data-movement-annex]');
  if(annex)mountAnnexes(annex,project.id,'mouvements-'+study.id).catch(error=>{annex.textContent=error.message;});
 }
 function refreshSketch(){
  const sketch=host.querySelector('[data-movement-sketch]');
  const overview=host.querySelector('[data-slab-views]');if(overview)overview.innerHTML=slabViews(null);
  if(sketch)sketch.innerHTML=slabViews(sketchSituation)+deformationSketch(sketchSituation,true);
 }
 function editSketchDimension(target){
  if(!target.isConnected||target.querySelector('foreignObject'))return;
  const {sketchDimension:dimension,sketchItem:index,value}=target.dataset;
  const box=document.createElementNS('http://www.w3.org/2000/svg','foreignObject');
  for(const [key,val] of Object.entries({x:-5,y:-17,width:86,height:27}))box.setAttribute(key,val);
  const input=document.createElement('input');
  input.type='number';input.step='any';input.min='0';input.value=value;
  input.setAttribute('aria-label',target.getAttribute('aria-label'));
  input.style.cssText='width:100%;height:25px;box-sizing:border-box;padding:1px 3px;text-align:center;font:14px system-ui;border:1px solid #125980;border-radius:3px';
  box.append(input);target.replaceChildren(box);
  target.removeAttribute('role');target.removeAttribute('tabindex');
  let key;
  input.onkeydown=event=>{
   if(!['Enter','Escape'].includes(event.key))return;
   key=event.key;event.preventDefault();event.stopPropagation();input.blur();
  };
  input.onblur=()=>{
   if(!target.isConnected)return;
   const number=input.valueAsNumber;
   if(key!=='Escape'&&number>0&&number!==Number(value)){
    const next=structuredClone(study),item=next.items[Number(index)];
    if(dimension==='width')item.sketchWidth=number;
    else{
     const lower=next.slabs.find(s=>s.id===item.lower),upper=next.slabs.find(s=>s.id===item.upper);
     upper.z=Number(lower.z)+number;
     if(next.items.some(row=>{
      const a=next.slabs.find(s=>s.id===row.lower),b=next.slabs.find(s=>s.id===row.upper);
      return a&&b&&a.id!==b.id&&Number.isFinite(numeric(a.z))&&Number.isFinite(numeric(b.z))&&numeric(a.z)>=numeric(b.z);
     })){
      status('Cette cote inverserait les niveaux d’un élément associé.');refreshSketch();return;
     }
    }
    write(next);
   }
   refreshSketch();
   if(key)host.querySelector('[data-sketch-dimension="'+dimension+'"][data-sketch-item="'+index+'"]')?.focus();
  };
  input.focus();input.select();
 }
 function saveSlabDimension(next,index,base,key,v){
  const s=next.slabs[index],xs=columnX(s);
  if(!Number.isFinite(v)||(key!=='z'&&v<0)||(['width','height','depth','thickness','wallWidth','wallThickness'].includes(key)&&v<=0))throw Error('Saisis une cote valide en millimètres.');
  if(key==='height'){
   const lower=numeric(next.slabs[base].z);
   if(!Number.isFinite(lower))throw Error('Renseigne l’altitude de la dalle basse.');
   s.z=lower+v;
  }else if(key.startsWith('pitch-')||key.startsWith('column-')){
   const i=Number(key.split('-')[1]);
   const x=key.startsWith('pitch-')?xs[i-1]+(xs[i]<xs[i-1]?-v:v):v;
   if(x<0||x>(Number(s.width)||5000)||xs.some((other,j)=>i!==j&&Math.abs(other-x)<.01))throw Error('Place le pilier sur la dalle, à une position distincte.');
   xs[i]=x;s.supports=xs.join('; ');
   if(xs.length===2)s.spacing=Math.abs(xs[1]-xs[0]);
  }else if(key.startsWith('depthP-')){
   if(v>(Number(s.depth)||3200))throw Error('Le recul dépasse la profondeur de dalle.');
   s.columnDepths=xs.map((_,i)=>i===Number(key.slice(7))?v:columnDepth(s,i));
  }else if(key==='setback'){
   if(v>(Number(s.depth)||3200))throw Error('Le recul dépasse la profondeur de dalle.');
   delete s.columnDepths;s.setback=v;
  }else s[key]=v;
 }
 function editSlab(target){
  const svg=target.ownerSVGElement;
  if(!svg||svg.querySelector('foreignObject'))return;
  const level=Number(target.dataset.level),base=Number(target.dataset.base),s=study.slabs[level];
  const key=target.dataset.slabCote||(target.dataset.solid==='column'?'column-'+target.dataset.index:'z');
  const initial=target.hasAttribute('data-value')?target.dataset.value:key==='z'?s.z:columnX(s)[Number(target.dataset.index)];
  const bounds=target.getBoundingClientRect(),pos=new DOMPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2).matrixTransform(svg.getScreenCTM().inverse());
  const box=document.createElementNS(svg.namespaceURI,'foreignObject');
  box.setAttribute('x',Math.max(2,Math.min(676,pos.x-48)));box.setAttribute('y',Math.max(svg.viewBox.baseVal.y+1,Math.min(390,pos.y-15)));box.setAttribute('width',96);box.setAttribute('height',30);
  const input=document.createElement('input');input.type='number';input.step='any';input.value=initial??'';
  input.setAttribute('aria-label',target.getAttribute('aria-label'));input.style.cssText='width:100%;height:28px;text-align:center;box-sizing:border-box';
  box.append(input);svg.append(box);
  let cancel=false;
  input.onkeydown=e=>{e.stopPropagation();if(['Escape','Enter'].includes(e.key)){e.preventDefault();cancel=e.key==='Escape';input.blur();}};
  input.onblur=()=>{
   const v=input.valueAsNumber;box.remove();
   if(cancel||input.value===String(initial??''))return;
   const next=structuredClone(study);
   try{saveSlabDimension(next,level,base,key,v);if(write(next))render();}catch(e){status(e.message);}
  };
  input.focus();input.select();
 }
 let drag=null,orbit=null;
 host.onwheel=e=>{
  if(!e.target.closest('svg[data-orbit]')||e.target.closest('foreignObject')||!e.deltaY)return;
  e.preventDefault();
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?250:1);
  camera.zoom=Math.max(.35,Math.min(5,camera.zoom*Math.exp(-delta*.0015)));
  refreshSketch();
 };
 host.onpointerdown=e=>{
  const solid=e.target.closest('[data-solid]');
  if(e.button!==0||drag||orbit)return;
  if(e.target.closest('svg[data-orbit]')&&!e.target.closest('foreignObject,[data-slab-cote],[data-extra-column],[data-sketch-dimension]')&&!(solid&&e.shiftKey)){
   orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:camera.yaw,pitch:camera.pitch,solid,moved:false};
   host.setPointerCapture(e.pointerId);e.preventDefault();return;
  }
  if(!solid)return;
  const el=solid.ownerSVGElement,level=Number(solid.dataset.level),s=study.slabs[level],i=Number(solid.dataset.index);
  drag={id:e.pointerId,solid,level,i,scale:Number(solid.dataset.scale),kind:solid.dataset.solid,matrix:el.getScreenCTM().inverse(),x:e.clientX,y:e.clientY,origin:s};
  e.preventDefault();host.setPointerCapture(e.pointerId);
 };
 host.onpointermove=e=>{
  if(orbit?.id===e.pointerId){
   const dx=e.clientX-orbit.x,dy=e.clientY-orbit.y;
   if(!orbit.moved&&Math.hypot(dx,dy)<4)return;
   orbit.moved=true;camera.yaw=orbit.yaw+dx*.009;
   camera.pitch=Math.max(.10,Math.min(1.35,orbit.pitch+dy*.006));
   refreshSketch();return;
  }
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;
  if(!d.next&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;
  const start=new DOMPoint(d.x,d.y).matrixTransform(d.matrix),end=new DOMPoint(e.clientX,e.clientY).matrixTransform(d.matrix);
  const dx=(end.x-start.x)/d.scale,dy=(end.y-start.y)/d.scale,next=structuredClone(study),s=next.slabs[d.level];
  if(d.kind==='slab')s.z=Math.round((Number(d.origin.z)||0)-dy/Math.cos(camera.pitch));
  else{
   const xs=columnX(d.origin),depths=xs.map((_,i)=>columnDepth(d.origin,i)),shiftDepth=dx*Math.sin(camera.yaw)-dy*Math.cos(camera.yaw)/Math.sin(camera.pitch);
   xs[d.i]=Math.max(0,Math.min(Number(s.width)||5000,Math.round(xs[d.i]+dx*Math.cos(camera.yaw)+dy*Math.sin(camera.yaw)/Math.sin(camera.pitch))));
   depths[d.i]=Math.max(0,Math.min(Number(s.depth)||3200,Math.round(depths[d.i]+shiftDepth)));
   s.supports=xs.join('; ');s.columnDepths=depths;
   if(xs.length===2)s.spacing=Math.abs(xs[1]-xs[0]);
  }
  d.next=next;
  const overview=host.querySelector('[data-slab-views]');if(overview)overview.innerHTML=slabViews(null,true,next);
 };
 host.onpointerup=e=>{
  if(orbit?.id===e.pointerId){
   const finished=orbit;orbit=null;host.releasePointerCapture(e.pointerId);
   if(!finished.moved&&finished.solid)editSlab(finished.solid);
   return;
  }
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;host.releasePointerCapture(e.pointerId);
  if(d.next){if(write(d.next))render();else refreshSketch();}
  else editSlab(d.solid);
 };
 host.onpointercancel=()=>{orbit=null;if(drag){drag=null;refreshSketch();}};
 host.onkeydown=event=>{
  if(event.target.hasAttribute('data-extra-column')&&['Enter',' '].includes(event.key)){event.preventDefault();event.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;}
  const cote=event.target.closest('[data-slab-cote],[data-solid]');if(cote&&['Enter',' '].includes(event.key)){event.preventDefault();editSlab(cote);return;}
  const dimension=event.target.closest('[data-sketch-dimension]');
  if(dimension&&['Enter',' '].includes(event.key)){event.preventDefault();editSketchDimension(dimension);}
 };
 host.onclick=async event=>{
  const extra=event.target.closest('[data-extra-column]');
  if(extra){
   const next=structuredClone(study),s=next.slabs[Number(extra.dataset.extraColumn)],xs=columnX(s),width=Number(s.width)||5000;
   const ref=Number(s.spacing)||width*.6;
   const x=xs[0]+ref<=width?xs[0]+ref:xs[0]-ref>=0?xs[0]-ref:xs[0]<width/2?width:0;
   s.supports=[xs[0],x].join('; ');s.spacing=Math.abs(x-xs[0]);
   if(write(next))render();return;
  }
  const cote=event.target.closest('[data-slab-cote]');if(cote){editSlab(cote);return;}
  const dimension=event.target.closest('[data-sketch-dimension]');
  if(dimension){editSketchDimension(dimension);return;}

  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-new-movement')){
   const item={id:uid(),name:'Contrôle de déformations '+(studies.length+1),slabs:defaultLevels(),sharedTolerance:true,items:[]};
   if(save([...studies,item]))location.hash=link(item);
   else status('Enregistrement impossible.');
   return;
  }
  if(button.dataset.movementTab!==undefined){active=Number(button.dataset.movementTab);render();host.querySelector('[aria-current=step]')?.focus();return;}
  if(button.hasAttribute('data-start-levels')&&write({...study,slabs:defaultLevels()}))render();
  if(button.hasAttribute('data-add-slab')){
   const sorted=[...study.slabs].sort((a,b)=>Number(a.z)-Number(b.z)),top=sorted.at(-1),added=newLevel(top,sorted.length);
   if(top){
    const previous=sorted.findLast(s=>Number(s.z)<Number(top.z));
    added.z=Number(top.z||0)+(previous?Number(top.z)-Number(previous.z):3000);
    for(const key of ['width','depth','thickness','supports','spacing','setback','columnDepths','supportKind','wallWidth','wallThickness'])if(top[key]!=null)added[key]=structuredClone(top[key]);
    chosenFloor=top.id;
   }
   if(write({...study,slabs:[...study.slabs,added]}))render();
  }
  if(button.dataset.neighbor){
   const next=structuredClone(study),i=Number(button.dataset.index),parent=next.items[i],side=button.dataset.neighbor;
   const upper=next.slabs.find(s=>s.id===parent.upper);
   if(!upper||!next.slabs.some(s=>s.id===parent.lower)){status('Choisis les deux niveaux de l’élément.');return;}
   parent.placementId??=uid();
   const added={...structuredClone(parent),placementId:uid(),neighborOf:parent.placementId,neighborSide:side,sideGap:0};
   if(side==='above'){
    const above=next.slabs.filter(s=>numeric(s.z)>numeric(upper.z)).sort((a,b)=>a.z-b.z)[0];
    if(!above){status('Ajoute d’abord le niveau supérieur dans Situation générale.');return;}
    added.lower=upper.id;added.upper=above.id;
   }else{
    // Append to the existing row when the same add button is used repeatedly.
    let last=parent,following;
    while((following=next.items.find(r=>r.neighborOf===last.placementId&&r.neighborSide==='right')))last=following;
    added.neighborOf=last.placementId;added.lower=last.lower;added.upper=last.upper;
   }
   next.items.push(added);
   if(write(next)){render();host.querySelector('[data-item="'+(next.items.length-1)+'"]')?.scrollIntoView({block:'start'});}
   return;
  }
  if(button.hasAttribute('data-add-item')&&write({...study,items:[...study.items,{mount:'between',datum:'lower'}]}))render();
  if(button.dataset.removeSlab!==undefined&&write({...study,slabs:study.slabs.filter((_,i)=>i!==Number(button.dataset.removeSlab))}))render();
  if(button.dataset.removeItem!==undefined){
   const i=Number(button.dataset.removeItem),next=structuredClone(study),removed=next.items[i],poses=placedBounds();
   for(const [j,item] of next.items.entries())if(removed.placementId&&item.neighborOf===removed.placementId){
    item.axisOffset=poses[j].left+poses[j].h-anchorPosition(item).axis;
    delete item.neighborOf;delete item.neighborSide;
   }
   next.items.splice(i,1);if(write(next))render();
  }
  if(button.hasAttribute('data-movement-print')){
   const reportContext=context(),approved=validationFor(reportContext);
   if(!approved)return;
   try{
    const annexKey='mouvements-'+study.id;
    const notes=await toolNotesMarkup(project,study.id,'Tolérances et mouvements',label(study),{annexKey});
    const annex=await annexMarkup(project.id,annexKey);
    if(!host.isConnected||validationFor(context())?.date!==approved.date)return;
    printReport(project,tool+' · '+label(study),'<h2>Général</h2>'+table(['Champ','Valeur'],[['Zone',study.zone],['Auteur',study.author],['Date',study.date],['Observations',study.notes]])+
     '<h2>Situation générale</h2>'+table(['Niveau','Altitude (mm)','Épaisseur (mm)','Largeur (mm)','Appuis (axes en mm)','Entraxe (mm)'],
      study.slabs.map(s=>[s.name,s.z,s.thickness,s.width,(s.supportKind==='wall'?'Murs '+(s.wallWidth||1200)+' × '+(s.wallThickness||200)+' mm · ':'Colonnes · ')+s.supports,s.spacing]))+slabViews(null,false)+
     '<h2>Pose des éléments</h2>'+table(['Élément','Pose','Attaches basses','Attaches hautes','Attache fixe','Axe','Décalage (mm)','Pose'],
      study.items.map(i=>[elementChoices.find(([id])=>id===i.element)?.[1],i.mount==='outside'?'Devant les nez de dalle':'Entre dalles',i.lowerFix,i.upperFix,i.datum==='upper'?'Haute':'Basse',anchorPosition(i).index+1,anchorPosition(i).offset,installationStages.find(([k])=>k===(i.installStage||'initial'))?.[1]]))+
     jointSummary()+'<h2>Déformations des dalles</h2>'+table(['Niveau','Situation','X (mm)','Y (mm)','Z (mm)'],
      study.slabs.flatMap(s=>[...situations,['tolerance','Tolérance ±']].map(([key,label])=>[s.name,label,...axes.map(([axis])=>key==='tolerance'?toleranceFor(study,s)?.[axis]:Number.isFinite(slabDisplacement(study,s,key,axis))?fmt.format(slabDisplacement(study,s,key,axis)):'—')])))+
     '<h3>Croquis de contrôle</h3>'+situations.map(([key,name])=>'<h3>'+name+'</h3>'+slabViews(key,false)+deformationSketch(key)).join('')+'<h2>Résultats</h2>'+results()+notes+annex+'<h2>Contrôle de plausibilité</h2><p>'+esc(attestationText)+'</p>',{record:study,archive:button.hasAttribute('data-archive-report')?{button,context:reportContext,validation:approved}:null});
   }catch(error){status(error.message);}
  }
 };
 host.onchange=event=>{
  const input=event.target;
  if(input.matches('[data-panel-cote]')){
   const next=structuredClone(study);
   try{
    saveSlabDimension(next,Number(input.dataset.level),Number(input.dataset.base),input.dataset.panelCote,input.valueAsNumber);
    if(write(next))render();
   }catch(error){input.setCustomValidity(error.message);input.reportValidity();}
   return;
  }
  if(input.matches('[data-tolerance-mode]')){
   const next=structuredClone(study);
   next.sharedTolerance=input.value==='common';
   if(next.sharedTolerance)next.commonTolerance??=structuredClone(next.slabs[0]?.tolerance??{});
   else for(const slab of next.slabs)slab.tolerance??=structuredClone(next.commonTolerance??{});
   if(write(next))render();
   return;
  }
  if(event.target.matches('[data-common-deformation]')){
   const next=structuredClone(study);
   next.commonDeformation=event.target.value==='common';
   if(next.commonDeformation)next.commonMoves??=structuredClone(next.slabs[0]?.moves??{});
   if(write(next))render();return;
  }
  if(event.target.matches('[data-floor-choice]')){chosenFloor=event.target.value;render();return;}
  if(event.target.matches('[data-support-kind]')){
   const next=structuredClone(study);
   next.slabs[Number(event.target.dataset.supportKind)].supportKind=event.target.value;
   if(write(next))render();return;
  }
  if(!event.target.matches('[data-movement-sketch-situation]'))return;
  sketchSituation=event.target.value;
  const output=host.querySelector('[data-stage-results]');if(output)output.innerHTML=results(sketchSituation);
  refreshSketch();
 };
 host.oninput=event=>{
  const input=event.target,key=input.name;
  if(input.matches('[data-panel-cote]')){input.setCustomValidity('');return;}
  if(input.matches('[data-movement-sketch-situation]'))return;
  if(!key||!input.validity?.valid||active>3)return;
  let next=structuredClone(study);
  const slab=input.closest('[data-slab]'),item=input.closest('[data-item]');
  if(input.closest('[data-common-tolerance]')){
   (next.commonTolerance??={})[key.split('.')[1]]=input.value;
  }else if(input.closest('[data-common-moves]')){
   const [group,axis]=key.split('.');((next.commonMoves??={})[group]??={})[axis]=input.value;
  }else if(slab){
   const row=next.slabs[Number(slab.dataset.slab)],[group,axis]=key.split('.');
   if(!axis){row[key]=input.value;if(key==='setback'||key==='supports')delete row.columnDepths;}
   else if(group==='tolerance')(row.tolerance??={})[axis]=input.value;
   else ((row.moves??={})[group]??={})[axis]=input.value;
  }else if(item){
   const row=next.items[Number(item.dataset.item)],[axis,direction]=key.split('.');
   if(!direction)row[key]=input.value;
   else ((row.travel??={})[axis]??={})[direction]=input.value;
  }else next[key]=input.value;
  if(write(next)){
   const summary=host.querySelector('[data-joint-summary]');if(summary)summary.innerHTML=jointSummary();
   refreshSketch();
   if(item&&['element','datum','upper','lower','axisIndex'].includes(key)){render();host.querySelector('[data-item="'+item.dataset.item+'"] select[name="'+key+'"]')?.focus();}
  }
 };
 host.onsubmit=event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  const error=savePlausibility(context(),event.target);
  if(error)event.target.querySelector('[role=status]').textContent=error;
  else render();
 };
 render();
}
