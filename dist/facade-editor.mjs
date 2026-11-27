import {junctionFrame} from './facade-junction-frame.mjs';
import {cutJointTypes} from './facade-fabrication.mjs';
import {restraintSymbol} from './restraint-symbol.mjs';
import {sectionOutline,sectionFaceWidth} from './sections/sketch.mjs';
import {thumbnail} from './profile-dxf/preview.mjs';
import {defaultFacade,facadeModel,beamLevel,facadeReactions,PROFILE_MATERIALS,profileDensity,profileKgM,GRAVITY} from './facade-model.mjs?v=raccords-angle';

const supportDofs=['ux','uy','uz','rx','ry','rz'];
const supportTypes={
 fixed:['Rotule fixe',['ux','uy','uz']],
 slidingY:['Rotule mobile suivant Y',['ux','uz']],
 roller:['Rotule mobile · Y et Z',['uy','uz']],
 fork:['Fourche',['uy','uz','rx']],
 clamp:['Encastrement',supportDofs],
 guide:['Guide horizontal',['uy']],
 custom:['Personnalisé',[]]
};
const supportType=a=>a.type??(a.carries===false?'guide':'fixed');
export const supportLocks=a=>a.locks??supportTypes[supportType(a)]?.[1]??[];

function supportControls(a,attr){
 const options=Object.entries(supportTypes).map(([key,[label]])=>
  '<option value="'+key+'" '+(supportType(a)===key?'selected':'')+'>'+label+'</option>').join('');
 const checks=supportDofs.map((d,i)=>
  '<label class="check"><input type="checkbox" '+attr(d)+' '+(supportLocks(a).includes(d)?'checked':'')+'>'+['ux','uy','uz','θx','θy','θz'][i]+'</label>').join('');
 return '<label class="field">Type d’appui<select '+attr('type')+'>'+options+'</select></label><div style="display:flex;flex-wrap:wrap;gap:8px">'+checks+'</div><p class="help">Cases cochées = déplacements ou rotations bloqués. Le calcul des réactions verticales au poids propre utilise le blocage uz.</p>';
}

export function mountFacade(form,project,old,{readOnly=false,externalDimensions=false,faceTitle='',navigation=false}={}){
 const host=form.querySelector('[data-facade-grid]'), type=form.elements.kind.value, roof=type==='Verrière';
 if(!roof&&type!=='Panneau de façade'){host.hidden=true;return ()=>({});}
 const unit=['m','cm','mm'].includes(project.preferences?.lengthUnit)?project.preferences.lengthUnit:null;
 const factor=({mm:1,cm:10,m:1000})[unit]??1, perMetre=1000/factor;
 const dimensions=['width','height'].map(k=>form.elements[k]);
 const existingFacade=old.facade&&typeof old.facade==='object'?old.facade:null;
 const f=structuredClone(existingFacade??defaultFacade());
 if(!existingFacade){
  f.posts=(old.grid?.posts??[{ref:old.profile},{ref:old.profile}]).map((p,i,a)=>({...f.posts[0],id:i===0?'left':i===a.length-1?'right':'m'+i,name:i===0?'Montant gauche':i===a.length-1?'Montant droit':'Montant intermédiaire '+i,ref:p.ref,x:(p.at??0)/1000}));
  f.beams=(old.grid?.rails??[{ref:old.secondary},{ref:old.secondary}]).map((p,i,a)=>({...f.beams[0],id:i===0?'bottom':i===a.length-1?'top':'t'+i,name:i===0?'Traverse inférieure':i===a.length-1?'Traverse supérieure':'Traverse intermédiaire '+i,ref:p.ref,start:'left',end:'right',y:(p.at??0)/1000}));
 }
 let slope=old.grid?.slope??0, migrated=Boolean(existingFacade);
 const state={facade:f,tab:'dead',deadMode:'facade'};
 let facadePlacementId='';
 const $=id=>host.querySelector('#'+id);
 const document={querySelectorAll:s=>host.querySelectorAll(s)};
 let activeSection=0,nav,baseFields;
 if(navigation){
  baseFields=host.previousElementSibling;
  const layout=form.ownerDocument.createElement('div');
  layout.className='geometry-record';
  layout.innerHTML='<nav class="geometry-record-nav" aria-label="Géométrie de l’élément">'+
   ['Informations de base','Dimensions, montants et traverses','Remplissages','Points d’attache et réactions'].map((label,i)=>
    '<button type="button" data-geometry-tab="'+i+'">'+label+'</button>').join('')+'</nav><div></div>';
  host.before(layout);
  layout.lastElementChild.append(baseFields,host);
  nav=layout.firstElementChild;
  nav.onclick=event=>{
   const button=event.target.closest('button');
   if(button){activeSection=Number(button.dataset.geometryTab);showSection();}
  };
  layout.addEventListener('invalid',event=>{
   if(!event.target.getClientRects().length){
    activeSection=baseFields.contains(event.target)?0:1;
    showSection();
   }
  },true);
 }
 function showSection(){
  if(!navigation)return;
  nav.querySelectorAll('button').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===activeSection)));
  baseFields.hidden=activeSection!==0;
  host.hidden=activeSection===0;
  host.querySelectorAll('.facade-settings > .geometry-card').forEach((section,i)=>{section.hidden=(i<3?1:i-1)!==activeSection;});
  const reactions=host.querySelector('.reaction-results');
  if(reactions)reactions.hidden=activeSection!==3;
 }
 const fmt=(v,n=3)=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:n}).format(v);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const card=(n,title,ref,html)=>'<section class="geometry-card"><h3><span>'+n+'</span>'+title+' <small>'+ref+'</small></h3><div>'+html+'</div></section>';
 const persist=()=>{}, toast=msg=>{const el=$('geometry-feedback');if(el)el.textContent=msg};
 const pick=(rows,value,attrs)=>'<select '+attrs+'><option value="">Sélectionner</option>'+rows.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===value?'selected':'')+'>'+esc(r.name+(r.sectionName?' · '+r.sectionName:''))+'</option>').join('')+'</select>';
 let missing=[];
 const automaticWidths=new Set();
 function model(){
  missing=[];
  automaticWidths.clear();
  for(const m of [...f.posts,...f.beams]){
   const p=project.profiles.find(p=>p.id===m.ref);
   const width=p?sectionFaceWidth(p,m.rotation):null;
   if(width!==null){
    if(!Object.hasOwn(m,'manualFace'))m.manualFace=m.face??null;
    m.face=width/1000;
    automaticWidths.add(m.id);
   }else if(Object.hasOwn(m,'manualFace'))m.face=m.manualFace;
   if(m.massMode==='project'||!m.massMode){m.value=Number(p?.mass)||0;m.unit='kg/m';if(p?.mass==null||p.mass===''||!Number.isFinite(Number(p.mass)))missing.push(m.name);}
  }
  const result=facadeModel(f);
  if(!migrated&&result.cells.length&&!result.issues.length){
   const columns=[...new Set(result.cells.map(c=>c.x))];
   for(const cell of result.cells){const col=columns.indexOf(cell.x),row=result.cells.filter(c=>c.x===cell.x).indexOf(cell),ref=old.grid?.fills[col+':'+row]??old.fill;if(ref)f.fills[cell.id]={ref};}
   migrated=true;
  }
  for(const cell of result.cells){
   const fill=f.fills[cell.id]??={};
   const ref=project.fills.find(r=>r.id===fill.ref),mass=ref?.mass!==''&&ref?.mass!=null?ref.mass:ref?.glassMass;
   if(mass==null||!Number.isFinite(Number(mass)))missing.push('R'+cell.index);
   Object.assign(fill,{name:ref?.name??'',mode:'manual',unit:'kg/m²',value:Number(mass)||0});
  }
  const calculated=facadeModel(f);
  for(const cell of calculated.cells){
   if(cell.bearingSegment&&(cell.fill.bearingMode==='blocks'||cell.fill.leftBlockMm!=null||cell.fill.rightBlockMm!=null)){
    Object.assign(cell.fill,cell.bearingOffsetsMm);
    delete cell.fill.leftBlockMm;
    delete cell.fill.rightBlockMm;
   }
  }
  return calculated;
 }
 function linkedMember(m,i,kind,model){
  return memberEditor(m,i,kind).replace(/<\/div><\/details>$/,memberJunctionFields(model,m,kind)+'</div></details>').replace('<div class="fields three">','<div class="fields three"><label class="field">Profilé du projet'+pick(project.profiles,m.ref,'data-profile-ref="'+m.id+'"')+'</label>'+(m.ref?facadeField('Rotation autour de l’axe longitudinal','data-member-kind="'+kind+'" data-member-id="'+m.id+'" data-member-prop="rotation"',m.rotation??0,'°').replace(' min="0"',''):''));
 }
 function bearingFields(cell){
  const fill=cell.fill,id=esc(cell.id),blocks=fill.bearingMode==='blocks';
  const field=(label,key,initial)=>facadeField(label,'data-bearing-id="'+id+'" data-bearing-key="'+key+'" required',fill[key]??initial,'mm');
  const selector='<label class="field">Appui du remplissage sur la traverse<select data-bearing-id="'+id+'" data-bearing-key="bearingMode"><option value="linear">Appui linéaire</option><option value="blocks" '+(blocks?'selected':'')+'>Deux cales</option></select></label>';
  if(!blocks)return selector;
  const segment=cell.bearingSegment;
  const beam=segment?'<p>Traverse porteuse '+esc(facadeMemberTag(f.beams.find(b=>b.id===segment.owner)))+' · longueur nette '+fmt(segment.width*perMetre,6)+' '+(unit??'mm')+'</p>':'';
  return selector+beam+'<div class="fields three">'+field('Bord gauche du remplissage → axe de la cale','leftFillBlockMm',200)+
   field('Bord droit du remplissage → axe de la cale','rightFillBlockMm',200)+field('Longueur de chaque cale','blockLengthMm',120)+
   '</div><p class="help">Les cales reprennent le poids propre du remplissage.</p>'+
   (cell.bearingIssue?'<p class="notice error" role="status">'+esc(cell.bearingIssue)+'</p>':'');
 }
 function rebateFields(cell){
  const {fill}=cell,id=esc(cell.id),uniform=fill.rebateMm??0;
  const toggle='<label class="check"><input type="checkbox" data-rebate-toggle="'+id+'" '+(fill.customRebate?'checked':'')+'> Prise en feuillure différente selon le côté</label>';
  if(!fill.customRebate)return toggle+facadeField('Prise en feuillure par bord','data-fill-rebate="'+id+'"',uniform,'mm');
  return toggle+'<div class="fields">'+[['left','Gauche'],['right','Droite'],['bottom','Bas'],['top','Haut']].map(([key,label])=>facadeField('Prise en feuillure · '+label,'data-fill-rebate="'+id+'" data-rebate-side="'+key+'"',fill.rebateSides?.[key]??uniform,'mm')).join('')+'</div>';
 }
 function linkedFills(m){
  return m.cells.map(c=>'<details class="member-editor" data-fill-editor="'+esc(c.id)+'" '+(f.openFills?.[c.id]?'open':'')+'><summary>R'+c.index+' · '+esc(c.fill.name||'Remplissage')+' <span>'+fmt(c.fabricationWidth*perMetre,6)+' × '+fmt(c.fabricationHeight*perMetre,6)+' '+(unit??'mm')+'</span></summary><div class="pad"><label class="field">Remplissage du projet'+pick(project.fills,c.fill.ref,'data-fill-ref="'+esc(c.id)+'"')+'</label>'+rebateFields(c)+bearingFields(c)+'</div></details>').join('');
 }
 function cutJointFields(key,joint,side){
  if(!joint?.corner)return '<p>Traverse contre montant · coupe à 90°.</p>';
  const shapes={
   'rail-to-post':['M5 5H21V58H5Z','M21 42H94V58H21Z'],
   'post-to-rail':['M5 5H21V42H5Z','M5 42H94V58H5Z'],
   mitre:['M5 5H21V42L5 58Z','M5 58L21 42H94V58Z']
  };
  const mirrorX=side?'translate(99 0) scale(-1 1)':'';
  const mirrorY=joint.bottom?'':'translate(0 63) scale(1 -1)';
  return '<div style="margin:8px 0"><p><strong>Raccord d’angle</strong> · '+(joint.confirmed?'Choix validé':'Coche le croquis correspondant au raccord prévu.')+'</p>'+
   '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:6px">'+Object.entries(cutJointTypes).map(([type,label])=>
    '<label class="check" style="border:1px solid #a4b6bd;padding:6px;display:grid;justify-items:center;text-align:center;align-content:start">'+
    '<input type="radio" data-cut-joint="'+esc(key)+'" name="cut-joint-'+esc(faceTitle+'-'+key)+'" value="'+type+'"'+
    (joint.selected===type?' checked':'')+(type==='mitre'&&!joint.equal?' disabled':'')+'><svg width="100%" viewBox="0 0 99 63" aria-hidden="true" style="max-width:86px">'+
    '<g transform="'+mirrorX+' '+mirrorY+'" stroke="#31545e" stroke-width="1.2"><path d="'+shapes[type][0]+'" fill="#86a9b7"/>'+
    '<path d="'+shapes[type][1]+'" fill="#a4c9bd"/></g></svg><span>'+esc(label)+'</span></label>').join('')+'</div>'+
   (!joint.equal?'<p class="help">L’onglet à 45° requiert des largeurs visibles égales.</p>':'')+'</div>';
 }
 function memberJunctionFields(m,member,kind){
  if(!m||m.issues.length)return '<p>Complétez la géométrie pour afficher les blocages en début et en fin.</p>';
  const post=kind==='post';
  member=(post?m.postMap:m.beamMap)[member.id];
  if(!member)return '';
  if(post){
   if(externalDimensions)return '';
   return (member.spanMode==='between'?'<p>Montant fixé contre les traverses sélectionnées · coupes à 90°.</p>':'')+
    '<h4>Appuis aux extrémités du montant</h4><p>Case cochée = mouvement bloqué par rapport au bâtiment, dans le repère global. Laisse les cases décochées à une extrémité libre. Une attache au même nœud définit à elle seule les blocages de cette extrémité. Les liaisons avec les traverses se règlent dans chaque traverse.</p>'+
    [['start','En bas · début (pied)'],['end','En haut · fin (tête)']].map(([end,label])=>'<fieldset class="geometry-junction"><legend>'+label+' du montant</legend><div class="row">'+
     supportDofs.map((d,i)=>'<label class="check"><input type="checkbox" data-post-end="'+end+'" data-post-id="'+esc(member.id)+'" value="'+d+'"'+(member.endLocks?.[end]?.includes(d)?' checked':'')+'>'+['UX','UY','UZ','θX','θY','θZ'][i]+'</label>').join('')+'</div></fieldset>').join('');
  }
  const ends=[member.start,member.end];
  const connections=ends.map(id=>{
   const p=m.postMap[id];
   const b=member;
   const first=b&&m.postMap[b.start],last=b&&m.postMap[b.end];
   const crosses=p&&first&&last&&p.x>=first.x&&p.x<=last.x;
   const reaches=crosses&&((b.y>=p.y0-1e-8&&b.y<=p.y1+1e-8)||
    p.spanMode==='between'&&[p.startBeam??'bottom',p.endBeam??'top'].includes(b.id));
   return reaches?{key:p.id+'|'+b.id,name:p.name}:null;
  });
  const frameFor=connection=>junctionFrame(f,connection.key);
  const frames=new Set(connections.filter(Boolean).map(frameFor));
  const frame=frames.size===1?[...frames][0]:'';
  const frameNames={global:'Global',post:'Local du montant',rail:'Local de la traverse'};
  const choices=['post','rail','global'];
  const foreignFrame=frame&&!choices.includes(frame);
  const frameField=frames.size?'<label class="field">Repère commun aux deux extrémités<select data-member-junction-frame aria-label="'+esc('Repère · '+member.name)+'">'+
   (!frame||foreignFrame?'<option value="" disabled selected>'+(foreignFrame?'Repère enregistré depuis l’autre barre':'Repères différents aux deux extrémités')+'</option>':'')+
   choices.map(id=>'<option value="'+id+'" '+(id===frame?'selected':'')+'>'+frameNames[id]+'</option>').join('')+'</select></label>':'';
  return '<h4>Liaisons traverse–montant</h4><p>Case cochée = mouvement relatif bloqué entre la traverse et le montant, au niveau de la traverse. En local, x suit la barre choisie comme repère. Changer de repère réoriente les blocages cochés.</p>'+
   '<div data-member-junctions>'+frameField+['Côté gauche · début','Côté droit · fin'].map((position,index)=>{
    const connection=connections[index];
    if(!connection)return '<p><strong>'+position+'</strong> · Aucune jonction avec un autre profilé.</p>';
    const {key,name}=connection,rowFrame=frameFor(connection);
    const labels=rowFrame==='global'?['uX','uY','uZ','θX','θY','θZ']:['ux','uy','uz','θx','θy','θz'];
    const foreign=!choices.includes(rowFrame);
    const currentFrame=frame&&!foreign?'':' · '+frameNames[rowFrame];
    return '<div class="geometry-junction"><strong>'+esc(position+' · '+name+currentFrame)+'</strong>'+cutJointFields(key,m.fabrication.joints[key],index)+'<div class="row">'+
     supportDofs.map((d,i)=>'<label class="check"><input type="checkbox" data-junction="'+esc(key)+'" value="'+d+'" '+(!f.junctions?.[key]?.includes(d)?'checked':'')+(foreign?' disabled':'')+'>'+labels[i]+'</label>').join('')+'</div>'+
     '<div class="row"><button type="button" data-junction-preset="'+esc(key)+'" data-free-rotations="ry,rz">Libérer θY et θZ</button>'+
     '<button type="button" data-junction-preset="'+esc(key)+'" data-free-rotations="rx,ry,rz">Libérer les trois rotations</button></div></div>';
   }).join('')+'</div>';
 }
 async function updateStability(){
  const status=host.querySelector('[data-geometry-stability]');
  if(!status)return;
  const show=(kind,title,detail)=>{
   status.dataset.state=kind;
   status.querySelector('strong').textContent=title;
   status.querySelector('span').textContent=detail;
  };
  if(!(f.width>0&&f.height>0)){show('pending','Stabilité à vérifier','Renseignez les dimensions.');return;}
  if(roof&&slope!==90){show('pending','Stabilité à vérifier','Ce contrôle 3D est disponible pour les éléments verticaux.');return;}
  try{
   const {facadeStability}=await import('./facade-analysis.mjs?v=rotules-sans-torsion');
   if(!status.isConnected)return;
   const result=facadeStability(f,project.profiles);
   show(result.state,({stable:'Modèle stable',unstable:'Modèle instable',pending:'Stabilité à vérifier'})[result.state],result.message);
  }catch(error){if(status.isConnected)show('pending','Contrôle indisponible',error.message);}
 }
 function render(){
  f.width=dimensions[0].valueAsNumber*factor/1000;f.height=dimensions[1].valueAsNumber*factor/1000;
  const valid=f.width>0&&f.height>0, m=valid?model():null;
  const pendingCorners=Object.values(m?.fabrication.joints??{}).filter(joint=>joint.corner&&!joint.confirmed).length;
  const cornerHint=pendingCorners?'<p class="help" data-pending-corners>'+pendingCorners+
   (pendingCorners===1?' raccord d’angle à valider':' raccords d’angle à valider')+' dans les traverses.</p>':'';
  const slopeControl=roof?'<label class="field">Inclinaison (°) · 0° = horizontale · 90° = verticale<input id="geometry-slope" type="number" min="0" max="90" step="any" value="'+esc(slope)+'"></label>':'';
  host.innerHTML='<div class="facade-editor"><div class="facade-settings">'+
   card('01',faceTitle||'Dimensions','', (externalDimensions?'':'<div class="form-grid" id="geometry-dimensions"></div>')+slopeControl+facadeField('Accessoires / quincaillerie / compléments','data-facade-prop="extraPercent"',f.extraPercent,'%'))+
   card('02','Montants','',f.posts.map((p,i)=>linkedMember(p,i,'post',m)).join('')+'<button type="button" id="post-add">+ Montant intermédiaire</button>')+
   card('03','Traverses','',cornerHint+f.beams.map((b,i)=>linkedMember(b,i,'beam',m)).join('')+'<button type="button" id="beam-add">+ Traverse intermédiaire</button>')+
   card('04','Remplissages','',m?linkedFills(m):'Renseignez les dimensions.')+card('05','Points d’attache et réactions','',supportsEditor())+
   '</div><div class="facade-visualization">'+card('',roof?'Plan de la verrière':'Élévation de la façade','R1…Rn','<p id="geometry-feedback" role="status"></p>'+(readOnly?'':'<p class="geometry-stability" data-geometry-stability data-state="pending" role="status"><strong>Contrôle de stabilité…</strong> <span></span></p>')+(m&&!m.issues.length?cutControls():'')+(m?facadeDiagram(m):'Renseignez les dimensions.')+(roof&&valid&&Number.isFinite(slope)?roofProfile(f.height*1000,slope,unit??'mm'):''))+
   (m?card('','Poids propre','',m.issues.length?m.issues.map(esc).join('<br>'):missing.length?'Masse à renseigner : '+esc(missing.join(', ')): '<div class="geometry-mass"><strong>'+fmt(m.mass,2)+' kg</strong> · '+fmt(m.weight)+' kN<br>Accessoires : '+fmt(m.accessoryMass,2)+' kg</div>'+facadeComponentsTable(m)+(roof&&slope!==90?'<p>Le modèle de réactions de l’Atelier s’applique aux éléments verticaux.</p>':reactionResults(f,m))):'')+'</div></div>';
  if(!externalDimensions)$('geometry-dimensions').append(...dimensions.map(el=>el.closest('label')));
  showSection();
  if(!readOnly)updateStability();
  if(readOnly){
   const inputs=host.querySelector('.facade-editor > div');
   inputs.hidden=true;
   host.querySelector('.facade-editor').style.gridTemplateColumns='minmax(0, 1fr)';
  }
  host.querySelectorAll('button').forEach(b=>b.type='button');
  host.querySelectorAll('[data-cut-joint]').forEach(input=>input.onchange=()=>{
   (f.cutJoints??={})[input.dataset.cutJoint]=input.value;
   render();
   [...host.querySelectorAll('[data-cut-joint]:checked')].find(el=>el.dataset.cutJoint===input.dataset.cutJoint)?.focus({preventScroll:true});
  });
  host.querySelectorAll('[data-post-end]').forEach(input=>input.onchange=()=>{
   const post=f.posts.find(p=>p.id===input.dataset.postId);
   post.endLocks??={};
   post.endLocks[input.dataset.postEnd]=[...input.closest('fieldset').querySelectorAll('input:checked')].map(el=>el.value);
   updateStability();
  });
  host.querySelectorAll('[data-junction-preset]').forEach(button=>button.onclick=()=>{
   const key=button.dataset.junctionPreset;
   (f.junctionFrames??={})[key]=junctionFrame(f,key);
   (f.junctions??={})[key]=button.dataset.freeRotations.split(',');
   render();
  });
  host.querySelectorAll('[data-member-junction-frame]').forEach(select=>select.onchange=()=>{
   const editor=select.closest('[data-member-editor]').dataset.memberEditor;
   const keys=new Set([...select.closest('[data-member-junctions]').querySelectorAll('[data-junction]')].map(input=>input.dataset.junction));
   f.junctionFrames??={};
   for(const key of keys){
    f.junctionFrames[key]=select.value;
   }
   render();
   [...host.querySelectorAll('[data-member-junction-frame]')].find(el=>el.closest('[data-member-editor]').dataset.memberEditor===editor)?.focus();
  });
  host.querySelectorAll('[data-junction]').forEach(input=>input.onchange=()=>{
   const key=input.dataset.junction;
   f.junctionFrames??={};
   f.junctionFrames[key]=junctionFrame(f,key);
   f.junctions??={};
   const free=[...input.closest('.geometry-junction').querySelectorAll('[data-junction]:not(:checked)')].map(el=>el.value);
   for(const other of host.querySelectorAll('[data-junction]'))if(other.dataset.junction===key)other.checked=!free.includes(other.value);
   if(free.length)f.junctions[key]=free;else delete f.junctions[key];
   updateStability();
  });
  host.querySelectorAll('[data-profile-ref]').forEach(el=>el.onchange=()=>{const item=[...f.posts,...f.beams].find(m=>m.id===el.dataset.profileRef);item.ref=el.value;item.massMode='project';render()});
  host.querySelectorAll('[data-rebate-toggle]').forEach(el=>el.onchange=()=>{
   const id=el.dataset.rebateToggle;
   f.fills[id].customRebate=el.checked;
   f.openFills={...f.openFills,[id]:true};
   render();
  });
  host.querySelectorAll('[data-fill-rebate]').forEach(el=>el.onchange=()=>{
   if(!el.checkValidity()){el.reportValidity();return;}
   const id=el.dataset.fillRebate;
   const value=el.value===''?0:el.valueAsNumber*factor,side=el.dataset.rebateSide;
   if(side)f.fills[id].rebateSides={...f.fills[id].rebateSides,[side]:value};
   else f.fills[id].rebateMm=value;
   f.openFills={...f.openFills,[id]:true};
   render();
  });
  host.querySelectorAll('[data-bearing-key]').forEach(el=>el.onchange=()=>{
   if(!el.checkValidity()){el.reportValidity();return;}
   const id=el.dataset.bearingId,key=el.dataset.bearingKey;
   const fill=f.fills[id];
   if(key==='bearingMode'&&el.value==='blocks'){
    fill.leftFillBlockMm??=200;
    fill.rightFillBlockMm??=200;
   }
   fill[key]=key==='bearingMode'?el.value:el.valueAsNumber*factor;
   f.openFills={...f.openFills,[id]:true};
   render();
  });
  host.querySelectorAll('[data-fill-ref]').forEach(el=>el.onchange=()=>{f.fills[el.dataset.fillRef].ref=el.value;render()});
  if(roof)$('geometry-slope').onchange=e=>{slope=e.target.valueAsNumber;render()};
  host.querySelectorAll('[data-cut]').forEach(input=>input.onchange=()=>{
   const key=input.dataset.cut;
   updateCut(key,input.valueAsNumber*factor,m);
  });
  host.querySelectorAll('[data-cut-slider]').forEach(slider=>slider.oninput=()=>updateCut(slider.dataset.cutSlider,slider.valueAsNumber*factor,m));
  bindFacade();
  host.querySelectorAll('[data-facade-cell]').forEach(el=>{el.onclick=()=>{if(navigation)activeSection=2;f.activeCell=el.dataset.facadeCell;f.openFills={...f.openFills,[f.activeCell]:true};render();host.querySelector('[data-fill-editor="'+CSS.escape(f.activeCell)+'"]')?.scrollIntoView({block:'nearest'})}});
 }
function facadeField(label,attr,value,sourceUnit='',type='number',disabled=false){const scale=unit&&sourceUnit==='mm'?1/factor:unit&&sourceUnit==='m'?perMetre:1;const fieldUnit=unit&&['mm','m'].includes(sourceUnit)?unit:sourceUnit;if(value!=null&&type==='number')value=Number((value*scale).toPrecision(14));return `<label class="field">${label}<span class="unit">${fieldUnit}</span><input ${attr} type="${type}" ${type==='number'?'step="any" min="0"':''} value="${value===null||value===undefined?'':esc(value)}" ${disabled?'disabled':''}></label>`}
function facadeUnitSelect(attr,value,fill=false){const units=fill?['kg/m²','kN/m²']:['kg/m','kN/m','kg/m²','kN/m²','kg','kN'];return `<label class="field">Unité<select ${attr}>${units.map(u=>`<option ${value===u?'selected':''}>${u}</option>`).join('')}</select></label>`}
function facadeMemberTag(m){return ({left:'MG',right:'MD',bottom:'TI',top:'TS'})[m.id]||m.id.toUpperCase()}
// Saved geometry remains in its historical x/horizontal, y/vertical storage convention.
// The displayed engineering plane is y to the right, z upwards, from the lower-left edge.
function cutPosition(value,extent){
 return Number.isFinite(value)?Math.max(0,Math.min(extent*1000,value)):extent*500;
}
function updateCut(key,value,model){
 const position=cutPosition(value,key==='verticalCut'?f.width:f.height);
 f[key]=position;
 host.querySelector('[data-cut="'+key+'"]').value=Number((position/factor).toFixed(6));
 host.querySelector('[data-cut-slider="'+key+'"]').value=position/factor;
 const {scale,ox,oy,W,base}=facadeDrawingMetrics(f);
 host.querySelector('[data-facade-cuts]').outerHTML=cutOverlay(model,x=>ox+x*scale,y=>base-y*scale,ox,oy,W,base);
}
function cutSlider(key,extent,label,vertical=false){
 return '<input type="range" data-cut-slider="'+key+'" min="0" max="'+extent*perMetre+'" step="any" value="'+cutPosition(f[key],extent)/factor+'" aria-label="'+label+'" '+(vertical?'class="facade-cut-slider-vertical"':'')+'>';
}
function cutControls(){
 return '<div class="pad facade-cut-controls">'+
 '<div class="facade-cut-field">'+facadeField('Coupe verticale B–B · depuis la gauche','data-cut="verticalCut" max="'+f.width*perMetre+'"',cutPosition(f.verticalCut,f.width),'mm')+cutSlider('verticalCut',f.width,'Déplacer la coupe verticale B–B de gauche à droite')+'</div>'+
 '<div class="facade-cut-field">'+facadeField('Coupe horizontale A–A · depuis le bas','data-cut="horizontalCut" max="'+f.height*perMetre+'"',cutPosition(f.horizontalCut,f.height),'mm')+cutSlider('horizontalCut',f.height,'Déplacer la coupe horizontale A–A de bas en haut',true)+'</div>'+
 '</div>';
}
function facadeDrawingMetrics(f){
 const scale=Math.min(420/f.width,310/f.height),ox=140,oy=145;
 return {scale,ox,oy,W:f.width*scale,H:f.height*scale,base:oy+f.height*scale};
}
function cutOverlay(...args){
 return '<g data-facade-cuts="">'+facadeCuts(...args)+'</g>';
}
function facadeCuts(model,xx,yy,ox,oy,W,base){
 const x=cutPosition(f.verticalCut,f.width)/1000,y=cutPosition(f.horizontalCut,f.height)/1000;
 const cutX=xx(x),cutY=yy(y);
 let svg='<g pointer-events="none" stroke="#007f84" stroke-width="1" stroke-dasharray="5 4">'+
 '<path d="M'+(ox-12)+' '+cutY+'H'+(ox+W+12)+'M'+cutX+' '+(oy-10)+'V'+(base+10)+'"/></g>'+
 '<g fill="#007078" font-size="10"><text x="'+(ox-25)+'" y="'+(cutY-4)+'">A</text>'+
 '<text x="'+(cutX+4)+'" y="'+(base+20)+'">B</text></g>';
 const profiles=new Map(project.profiles.map(record=>[record.id,record]));
 const label=(member,record)=>facadeMemberTag(member)+(record?' · '+record.name:'');
 const draw=(member,x,y,rotation)=>{
  const record=profiles.get(member.ref);
  const graphic=sectionGraphic(member,record);
  return '<g transform="translate('+x+' '+y+')" pointer-events="none"><title>'+esc(label(member,record))+'</title>'+
   (graphic?'<g transform="rotate('+rotation+') scale(.56)">'+graphic+sectionAxes+'</g>':'')+
   '<text y="30" text-anchor="middle" font-size="9" fill="#193d43">'+esc(facadeMemberTag(member))+'</text></g>';
 };
 const crosses=(position,start,length)=>position>=start-1e-8&&position<=start+length+1e-8;
 for(const post of model.posts){
  const solid=model.solids.find(r=>r.kind==='post'&&r.owner===post.id);
  if(solid&&crosses(y,solid.y,solid.height))svg+=draw(post,xx(solid.x+solid.width/2),oy-62,0);
 }
 for(const beam of model.beams){
  const solid=model.beamSegments[beam.id].find(r=>crosses(x,r.x,r.width));
  if(solid)svg+=draw(beam,ox-75,yy(solid.y+solid.height/2),90);
 }
 return svg+'<g font-size="10" fill="#007078"><text x="'+ox+'" y="22">A–A · Coupe horizontale</text>'+
 '<text x="12" y="'+(oy-19)+'">B–B · Coupe verticale</text></g>';
}
function facadeSupportSvgPoint(a,f){const m=facadeDrawingMetrics(f);return {cx:m.ox+a.x*m.scale,cy:m.base-a.y*m.scale}}
function facadePointFromSvg(p,f){const m=facadeDrawingMetrics(f);return {x:(p.x-m.ox)/m.scale,y:(m.base-p.y)/m.scale}}
function facadeDiagram(model){
 const f=state.facade;if(model.issues.length)return `<div class="pad"><p class="help">Le schéma se met à jour lorsque la géométrie est cohérente.</p></div>`;
 const {scale,ox,oy,W,H,base}=facadeDrawingMetrics(f),xx=x=>ox+x*scale,yy=y=>base-y*scale,mm=v=>fmt(v*perMetre,6);
 let svg=model.cells.map(c=>`<g data-facade-cell="${esc(c.id)}" role="button" tabindex="0" aria-label="Sélectionner remplissage R${c.index}"><rect x="${xx(c.x)}" y="${yy(c.y+c.height)}" width="${c.width*scale}" height="${c.height*scale}" fill="${c.id===f.activeCell?'#f5d4b7':c.fill.template?.includes('double')||c.fill.template==='triple'?'#c6e1e9':'#d8e1c9'}" stroke="#fff"/><text x="${xx(c.x+c.width/2)}" y="${yy(c.y+c.height/2)}" text-anchor="middle" font-size="12" fill="#356171">R${c.index}</text>${c.fill.name?`<text x="${xx(c.x+c.width/2)}" y="${yy(c.y+c.height/2)+14}" text-anchor="middle" font-size="9" fill="#356171">${esc(c.fill.name)}</text>`:''}</g>`).join('');
 svg+=model.fabrication.parts.map(part=>`<polygon points="${part.points.map(([x,y])=>xx(x)+','+yy(y)).join(' ')}" fill="${part.kind==='post'?'#507168':'#587a70'}" stroke="#284e4f" stroke-width=".65" data-fabrication-member="${esc(part.owner)}"/>`).join('');
 for(const cell of model.cells){
  for(const block of cell.bearingBlocks??[]){
   svg+='<rect x="'+xx(block.x-block.length/2)+'" y="'+(yy(cell.y)-2)+'" width="'+block.length*scale+'" height="4" fill="#b54b2b" stroke="#fff" stroke-width=".5" pointer-events="none"><title>Cale · R'+cell.index+'</title></rect>';
  }
 }
 const badge=(x,y,label,title)=>`<g class="profile-tag"><title>${esc(title)}</title><rect x="${x-15}" y="${y-8}" width="30" height="16" rx="3" fill="white" stroke="#587a70"/><text x="${x}" y="${y+4}" text-anchor="middle" font-size="10" fill="#193d43">${esc(label)}</text></g>`;
 for(const b of model.beams){const mid=(model.postMap[b.start].x+model.postMap[b.end].x)/2;svg+=badge(xx(mid),yy(b.y),facadeMemberTag(b),b.name+' · z = '+mm(b.y)+' mm')}
 for(const p of model.posts)svg+=badge(xx(p.x),yy((p.y0+p.y1)/2),facadeMemberTag(p),p.name+' · y = '+mm(p.x)+' mm');
 const positionsX=[...new Set(model.posts.map(p=>p.x))].sort((a,b)=>a-b);
 svg+=positionsX.map(x=>`<text x="${xx(x)}" y="${oy-15}" text-anchor="middle" font-size="10" fill="#344e42">y ${mm(x)}</text>`).join('');
 for(const a of f.supports||[])if(Number.isFinite(a.x)&&Number.isFinite(a.y)){
 const {cx,cy}=facadeSupportSvgPoint(a,f),label=esc(a.id.toUpperCase()),overlaps=(f.supports||[]).filter(b=>b.id!==a.id&&Math.abs(b.x-a.x)<.0005&&Math.abs(b.y-a.y)<.0005),offset=(f.supports||[]).filter(b=>b.x===a.x&&b.y===a.y).findIndex(b=>b.id===a.id)*15;
 svg+=`<g class="support-marker" data-support-marker="${esc(a.id)}" data-y-mm="${a.x*1000}" data-z-mm="${a.y*1000}"><title>${label} : y = ${fmt(a.x*perMetre,6)} ${unit??'mm'} ; z = ${fmt(a.y*perMetre,6)} ${unit??'mm'}${overlaps.length?' · superposé à '+overlaps.map(b=>esc(b.id.toUpperCase())).join(', '):''}</title><path d="M${cx} ${yy(0)}V${cy}H${xx(0)}" stroke="#dc653e" stroke-width=".7" stroke-dasharray="3 3" opacity=".65" fill="none" pointer-events="none"/>${restraintSymbol(cx,cy,supportLocks(a))}<text x="${cx+(a.x>f.width/2?-10:10)}" y="${cy-11-offset}" text-anchor="${a.x>f.width/2?'end':'start'}" font-size="10" fill="#b54b2b">${label}</text></g>`;
 }
 const line=(x1,y1,x2,y2)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#81978b" stroke-width=".8"/>`;
 const bottom=yy(0)+35;
 for(let i=0;i<positionsX.length;i++){const x=positionsX[i];svg+=line(xx(x),yy(0)+8,xx(x),bottom+6)+line(xx(x)-3,bottom+3,xx(x)+3,bottom-3);if(i){const a=positionsX[i-1];svg+=line(xx(a),bottom,xx(x),bottom)+`<text x="${xx((a+x)/2)}" y="${bottom-7}" text-anchor="middle" font-size="12" fill="#344e42">${mm(x-a)}</text>`}}
 const levels=[...new Set(model.beams.map(b=>b.y))].sort((a,b)=>a-b),right=xx(f.width)+30;
 for(let i=0;i<levels.length;i++){const y=levels[i],tags=model.beams.filter(b=>b.y===y).map(facadeMemberTag).join(' / ');svg+=line(xx(f.width)+8,yy(y),right+6,yy(y))+line(right-3,yy(y)+3,right+3,yy(y)-3)+`<text x="${right+12}" y="${yy(y)+4}" font-size="12" fill="#344e42">${esc(tags)} · z ${mm(y)}</text>`;if(i){const prev=levels[i-1],mid=yy((prev+y)/2);svg+=line(right,yy(prev),right,yy(y))+`<text x="${right-7}" y="${mid}" text-anchor="middle" transform="rotate(-90 ${right-7} ${mid})" font-size="12" fill="#344e42">${mm(y-prev)}</text>`}}
 const positions=[...model.posts.map(p=>({tag:facadeMemberTag(p),name:p.name,position:'y = '+mm(p.x),span:p.spanMode==='between'?facadeMemberTag(model.beamMap[p.startBeam||'bottom'])+' → '+facadeMemberTag(model.beamMap[p.endBeam||'top']):'Sur toute la hauteur'})),...model.beams.map(b=>({tag:facadeMemberTag(b),name:b.name,position:'z = '+mm(b.y),span:facadeMemberTag(model.postMap[b.start])+' → '+facadeMemberTag(model.postMap[b.end])}))];
 const axisX=20,axisY=base+67;
 svg+=`<g class="facade-axes" stroke="#b54b2b" stroke-width="1.6" fill="none"><path d="M${axisX} ${axisY-38}V${axisY}H${axisX+38}"/><path d="M${axisX-3} ${axisY-32}L${axisX} ${axisY-38}L${axisX+3} ${axisY-32}M${axisX+32} ${axisY-3}L${axisX+38} ${axisY}L${axisX+32} ${axisY+3}"/></g><g fill="#b54b2b" font-size="11"><text x="${axisX+43}" y="${axisY+4}">y</text><text x="${axisX-4}" y="${axisY-44}">z</text></g><text x="${ox-13}" y="${base+14}" fill="#607d72" font-size="9">O</text>`;
 svg+=cutOverlay(model,xx,yy,ox,oy,W,base);
 const placement=(f.supports||[]).find(a=>a.id===facadePlacementId);
 return `${placement?`<div class="placement-hint">Cliquer dans la façade pour placer <b>${esc(placement.id.toUpperCase())}</b> · y horizontal, z vertical. <button class="quiet" id="cancel-support-placement">Annuler</button></div>`:''}<div class="facade-drawing"><svg data-facade-drawing="" class="facade-svg ${placement?'placing-support':''}" viewBox="0 0 ${W+ox+190} ${H+oy+120}" role="img" aria-label="${roof?'Plan de la verrière':'Élévation de la façade'} coté en millimètres"><rect width="100%" height="100%" fill="white"/>${svg}<text x="${ox+W/2}" y="${bottom+27}" text-anchor="middle" font-size="11" fill="#587a70">L = ${mm(f.width)} ${unit??'mm'} · H = ${mm(f.height)} ${unit??'mm'}</text></svg></div><p class="help" style="padding:0 20px">Cotes en ${unit??'mm'}. Repère : y horizontal vers la droite, z vertical vers le haut ; origine O au coin inférieur gauche. Profils intermédiaires repérés à leur axe ; profils de rive au bord extérieur. MG / MD : montants de rive ; TI / TS : traverses de rive. Les symboles d’attache indiquent le type d’appui. Cliquez sur un remplissage pour l’ouvrir.</p>${(f.supports||[]).length?`<div class="support-coordinates"><b>Position des attaches depuis O · ${unit??'mm'}</b><table><thead><tr><th>Attache</th><th>y →</th><th>z ↑</th></tr></thead><tbody>${f.supports.map(a=>`<tr><td>${esc(a.id.toUpperCase())}</td><td>${fmt(a.x*perMetre,6)}</td><td>${fmt(a.y*perMetre,6)}</td></tr>`).join('')}</tbody></table></div>`:''}<details class="facade-positions"><summary>Toutes les positions et portées</summary><table><thead><tr><th>Repère / élément</th><th>Position (${unit??'mm'})</th><th>Entre profils</th></tr></thead><tbody>${positions.map(p=>`<tr><td><b>${esc(p.tag)}</b> · ${esc(p.name)}</td><td>${p.position}</td><td>${esc(p.span)}</td></tr>`).join('')}</tbody></table></details>`;
}
function memberEditor(member,index,kind){
 const f=state.facade,post=kind==='post',fixed=post?['left','right'].includes(member.id):['top','bottom'].includes(member.id),attribute=prop=>`data-member-kind="${kind}" data-member-id="${member.id}" data-member-prop="${prop}"`,model=facadeModel(f),comp=model.components.find(c=>c.id===member.id&&c.type===(post?'Montant':'Traverse')),material=PROFILE_MATERIALS[member.material||'aluminium'];
 const select=(label,prop,value,items)=>`<label class="field">${label}<select ${attribute(prop)}>${items.map(([id,name])=>`<option value="${id}" ${id===value?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
 return `<details class="member-editor" data-member-editor="${kind}-${member.id}" ${(f.openMembers?.[kind+'-'+member.id]??index===0)?'open':''}><summary>${esc(facadeMemberTag(member))} · ${esc(member.name)} <span>${fmt((comp?.length||0)*(unit?perMetre:1),6)} ${unit??'m'} · ${fmt(comp?.kgM||0,3)} kg/m${member.massMode==='section'?' · '+fmt(member.section,0)+' mm²':''}</span></summary><div class="pad"><div class="fields three">${facadeField('Désignation',attribute('name'),member.name,'','text')}${facadeField(post?'Position y depuis la gauche':fixed?(member.id==='bottom'?'Niveau z · face inférieure depuis le bas':'Niveau z · face supérieure depuis le bas'):'Niveau z depuis le bas',attribute(post?'x':fixed?'edgeLevel':'y'),post?(fixed?(member.id==='left'?0:f.width):member.x):beamLevel(member,f.height),'m','number',fixed&&post)}${facadeField(automaticWidths.has(member.id)?'Largeur vue calculée':'Largeur vue du profil',attribute('face'),member.face==null?null:+(member.face*1000).toFixed(3),'mm','number',automaticWidths.has(member.id))}${select('Définition du poids','massMode',member.massMode||'project',[['project','Masse du profilé du projet'],['value','Poids unitaire fourni'],['section','Matériau + surface de coupe']])}${member.massMode==='section'?select('Matériau','material',member.material||'aluminium',Object.entries(PROFILE_MATERIALS).map(([id,m])=>[id,m.name]))+facadeField('Surface nette de matériau A',attribute('section'),member.section,'mm²')+facadeField('Masse volumique ρ',attribute('density'),profileDensity(member),'kg/m³'):!member.massMode||member.massMode==='project'?'':facadeField('Poids ou masse unitaire',attribute('value'),member.value)+facadeUnitSelect(attribute('unit'),member.unit)}</div>${member.massMode==='section'?`<div class="formula">m′ = A × 10⁻⁶ × ρ = <b>${fmt(profileKgM(member),3)} kg/m</b><br>M = m′ × ${fmt(comp?.length||0,3)} m = <b>${fmt(comp?.mass||0,2)} kg</b> · ${fmt((comp?.mass||0)*GRAVITY/1000,3)} kN</div><p class="help">A est la surface de matériau dans la coupe, hors vides. Pour un profil composite, saisir le poids fournisseur ou calculer séparément ses matériaux. ρ est modifiable selon la nuance, l’essence et l’humidité ; C24 : valeur moyenne initiale, pas une masse volumique garantie. <a href="${material.source}" target="_blank" rel="noopener">Source du matériau ↗</a></p>`:''}${post&&!fixed?`<div class="fields" style="margin-top:14px">${select('Étendue du montant','spanMode',member.spanMode||'full',[['full','Continu de bas en haut'],['between','Entre deux traverses']])}${member.spanMode==='between'?select('Traverse basse','startBeam',member.startBeam||'bottom',f.beams.map(b=>[b.id,facadeMemberTag(b)+' · '+b.name]))+select('Traverse haute','endBeam',member.endBeam||'top',f.beams.map(b=>[b.id,facadeMemberTag(b)+' · '+b.name])):''}</div><p class="help">Entre traverses : longueur nette entre faces des profils. Les remplissages sont recalculés dans chaque zone.</p>`:post?'':`<div class="fields" style="margin-top:14px">${select('Du montant','start',member.start,f.posts.map(p=>[p.id,facadeMemberTag(p)+' · '+p.name]))}${select('Au montant','end',member.end,f.posts.map(p=>[p.id,facadeMemberTag(p)+' · '+p.name]))}</div>`}${!fixed?`<button class="quiet" data-member-remove="${member.id}" data-member-kind="${kind}" style="margin-top:12px">Supprimer cet élément</button>`:''}</div></details>`;
}
function supportsEditor(){
 const f=state.facade;
 return `<div class="pad"><p class="help" style="margin-top:0">Positionnez les attaches A1, A2… dans le plan de la façade, en ${unit??'mm'} : y depuis le bord gauche, z depuis le bas (origine O). Choisissez le type d’appui puis ajustez les blocages.</p><div class="fields"><label class="field">Répartition des réactions<select id="reaction-method"><option value="two" ${f.reactionMethod!=='elastic'?'selected':''}>Deux points porteurs · équilibre statique</option><option value="elastic" ${f.reactionMethod==='elastic'?'selected':''}>Panneau rigide · ressorts verticaux</option></select></label><label class="field">Facteur du poids propre<select id="facade-gamma"><option value="1" ${f.gammaG!==1.35?'selected':''}>Caractéristique · γG = 1,00</option><option value="1.35" ${f.gammaG===1.35?'selected':''}>Majoré · γG = 1,35</option></select></label></div>${(f.supports||[]).map(a=>{const attr=p=>`data-support-id="${a.id}" data-support-prop="${p}"`;return `<details class="member-editor" data-support-editor="${esc(a.id)}" ${f.openSupports?.[a.id]?'open':''}><summary>${esc(a.id.toUpperCase())} · ${esc(a.name)} <span>y ${fmt(a.x*perMetre,6)} / z ${fmt(a.y*perMetre,6)} ${unit??'mm'} · ${a.carries!==false?'porteur':'guide'}</span></summary><div class="pad"><div class="fields">${facadeField('Nom',attr('name'),a.name,'','text')}${facadeField('Position y → · depuis la gauche',attr('x'),a.x==null?null:a.x*1000,'mm')}${facadeField('Position z ↑ · depuis le bas',attr('y'),a.y==null?null:a.y*1000,'mm')}${f.reactionMethod==='elastic'?facadeField('Rigidité verticale relative k',attr('stiffness'),a.stiffness,'relative'):''}</div>${supportControls(a,attr)}<button class="secondary" data-place-support="${a.id}">Placer sur le schéma</button><button class="quiet" data-support-remove="${a.id}">Supprimer cette attache</button></div></details>`}).join('')}<div class="actions"><button class="secondary" id="support-add">+ Attache</button>${!(f.supports||[]).length?'<button class="secondary" id="supports-two">Deux attaches en pied</button>':''}</div><div class="dimension-guide"><b>Modèle de réaction au poids propre</b><p>Équilibre global dans le plan : ΣRz = G et Σ(y Rz) = G yG. Deux points porteurs : solution statique. Au-delà : panneau indéformable sur ressorts verticaux bilatéraux, Rz,ᵢ = kᵢ (v + θ yᵢ). La position z sert au repérage ; elle ne change pas les réactions verticales dans ce modèle. Les guides stabilisent horizontalement sans reprendre G. Les rigidités des profils, les jeux, les moments locaux de console, le vent et la résistance des fixations ne sont pas calculés.</p></div></div>`;
}
function reactionResults(f,model){
 const r=facadeReactions(f,model);
 return `<div class="reaction-results"><h3>Réactions aux attaches · poids propre</h3>${r.issues.map(s=>`<p class="notice error">${esc(s)}</p>`).join('')}${!(f.supports||[]).length?'<p class="help">Ajoutez les points d’attache pour calculer leurs réactions.</p>':''}${r.rows.length?`<p class="help">${esc(r.method)} · Gₖ = ${fmt(r.weight)} kN · γG = ${fmt(r.gamma,2)} · ${r.gamma===1.35?"Gd":"Gk"} = ${fmt(r.designWeight)} kN<br>Centre de gravité : yG = ${fmt(r.cg.x,3)} m, zG = ${fmt(r.cg.y,3)} m. Accessoires répartis au prorata des masses.</p><table><thead><tr><th>Attache</th><th>y / z (${unit??'mm'})</th><th>k relatif</th><th>Rz,k (kN)</th><th>${r.gamma===1.35?"Rz,d":"Rz,k"} (kN)<br>γG = ${fmt(r.gamma,2)}</th></tr></thead><tbody>${r.rows.map(a=>`<tr><td>${esc(a.id.toUpperCase())} · ${esc(a.name)}</td><td>${fmt(a.x*perMetre,6)} / ${fmt(a.y*perMetre,6)}</td><td>${r.rows.length>2?fmt(a.stiffness,2):'—'}</td><td>${fmt(a.rk)}</td><td>${fmt(a.rd)}</td></tr>`).join('')}${(f.supports||[]).filter(a=>a.carries===false).map(a=>`<tr><td>${esc(a.id.toUpperCase())} · guide</td><td>${fmt(a.x*perMetre,6)} / ${fmt(a.y*perMetre,6)}</td><td>—</td><td>0,000</td><td>0,000</td></tr>`).join('')}<tr class="totalrow"><td colspan="3">ΣRz</td><td>${fmt(r.sum)}</td><td>${fmt(r.sum*r.gamma)}</td></tr></tbody></table><p class="help">Réaction positive vers le haut sur le panneau ; effort opposé sur le support. Équilibre global : ΣRz = G et Σ(y Rz) = G yG. Les coordonnées z sont des repères sans effet sur ce modèle vertical ; guides hors reprise du poids. Aucun calcul de résistance des attaches ou de rigidité de l’ossature.</p>`:''}${r.warnings.map(s=>`<p class="notice">${esc(s)}</p>`).join('')}</div>`;
}
function facadeComponentsTable(model){return `<table class="component-table"><thead><tr><th>Repère / élément</th><th>Quantité nette</th><th>Poids retenu</th><th>Masse<br>kg</th><th>Poids<br>kN</th></tr></thead><tbody>${model.components.map(c=>`<tr><td><b>${esc(c.tag)}</b> · ${esc(c.name)}<span class="case-label">${esc(c.type)}${c.material?' · '+esc(c.material)+' · A '+fmt(c.section,0)+' mm² · ρ '+fmt(c.density,0)+' kg/m³':c.template?' · '+esc(c.template):''}</span></td><td>${c.length!==undefined?fmt(c.length*(unit?perMetre:1),6)+' '+(unit??'m'):c.area!==undefined?fmt(c.area,3)+' m²':c.percent!==undefined?fmt(c.percent,2)+' % de la masse hors accessoires':'Forfait'}</td><td>${c.value!==undefined?fmt(c.value,3)+' '+c.unit:c.rate!==undefined?fmt(c.rate,2)+' kg/m²':c.percent!==undefined?fmt(c.percent,2)+' %':'—'}</td><td>${fmt(c.mass,2)}</td><td>${fmt(c.mass*GRAVITY/1000,3)}</td></tr>`).join('')}<tr class="totalrow"><td colspan="3">Total · poids propre caractéristique</td><td>${fmt(model.mass,2)}</td><td>${fmt(model.weight,3)}</td></tr></tbody></table>`}
function bindFacade(){
 if(state.tab!=='dead'||state.deadMode!=='facade')return;
 const f=state.facade,update=()=>{persist();render()};
 document.querySelectorAll('[data-member-editor]').forEach(el=>el.ontoggle=()=>{f.openMembers=f.openMembers||{};f.openMembers[el.dataset.memberEditor]=el.open;persist()});
 document.querySelectorAll('[data-fill-editor]').forEach(el=>el.ontoggle=()=>{f.openFills=f.openFills||{};f.openFills[el.dataset.fillEditor]=el.open;persist()});
 document.querySelectorAll('[data-support-editor]').forEach(el=>el.ontoggle=()=>{f.openSupports=f.openSupports||{};f.openSupports[el.dataset.supportEditor]=el.open;persist()});
 document.querySelectorAll('[data-facade-prop]').forEach(el=>el.onchange=()=>{f[el.dataset.facadeProp]=el.value===''?null:Number(el.value);update()});
 document.querySelectorAll('[data-member-prop=edgeLevel]').forEach(el=>el.oninput=()=>{
  const beam=f.beams.find(b=>b.id===el.dataset.memberId);
  beam.edgeLevel=el.value===''?null:Number(el.value)/(unit?perMetre:1);
 });
 document.querySelectorAll('[data-member-prop]').forEach(el=>el.onchange=()=>{const list=el.dataset.memberKind==='post'?f.posts:f.beams,item=list.find(m=>m.id===el.dataset.memberId),prop=el.dataset.memberProp;
 if(prop==='material'){item.material=el.value;item.density=PROFILE_MATERIALS[el.value].rho}
 else if(prop==='massMode'){const current=facadeModel(f).components.find(c=>c.id===item.id);if(el.value==='value'&&item.massMode==='section'){item.value=current?.kgM||0;item.unit='kg/m'}item.massMode=el.value;if(el.value==='section'){item.material=item.material||'aluminium';if(item.section===undefined)item.section=Math.max(0,current?.kgM||0)*1e6/profileDensity(item)}}
 else if(prop==='face'){item.face=el.value===''?null:Number(el.value)*factor/1000;item.manualFace=item.face}
 else item[prop]=['name','unit','start','end','spanMode','startBeam','endBeam'].includes(prop)?el.value:el.value===''?null:Number(el.value)/(unit&&['x','y','edgeLevel'].includes(prop)?perMetre:1);
 if(prop==='rotation'){f.openMembers={...f.openMembers,[el.dataset.memberKind+'-'+item.id]:true}}
 update()});
 document.querySelectorAll('[data-member-remove]').forEach(b=>b.onclick=()=>{if(b.dataset.memberKind==='post'){f.posts=f.posts.filter(p=>p.id!==b.dataset.memberRemove);f.beams.forEach(t=>{if(t.start===b.dataset.memberRemove)t.start='left';if(t.end===b.dataset.memberRemove)t.end='right'})}else{f.beams=f.beams.filter(t=>t.id!==b.dataset.memberRemove);f.posts.forEach(p=>{if(p.startBeam===b.dataset.memberRemove)p.startBeam='bottom';if(p.endBeam===b.dataset.memberRemove)p.endBeam='top'})}update()});
 if($('post-add'))$('post-add').onclick=()=>{const n=Math.max(0,...f.posts.map(p=>parseInt(p.id.slice(1))||0))+1,ordered=[0,...f.posts.filter(p=>!['left','right'].includes(p.id)).map(p=>p.x),f.width].sort((a,b)=>a-b);let best=[0,0];for(let i=0;i<ordered.length-1;i++)if(ordered[i+1]-ordered[i]>best[1]-best[0])best=[ordered[i],ordered[i+1]];f.posts.push({id:'m'+n,name:'Montant intermédiaire '+n,x:(best[0]+best[1])/2,face:.05,value:2,unit:'kg/m',spanMode:'full',startBeam:'bottom',endBeam:'top'});update()};
 if($('beam-add'))$('beam-add').onclick=()=>{const n=Math.max(0,...f.beams.map(p=>parseInt(p.id.slice(1))||0))+1,levels=[...new Set(f.beams.map(b=>beamLevel(b,f.height)))].sort((a,b)=>a-b);let best=[0,0];for(let i=0;i<levels.length-1;i++)if(levels[i+1]-levels[i]>best[1]-best[0])best=[levels[i],levels[i+1]];f.beams.push({id:'t'+n,name:'Traverse intermédiaire '+n,y:(best[0]+best[1])/2,start:'left',end:'right',face:.05,value:2,unit:'kg/m'});update()};
 document.querySelectorAll('[data-facade-cell]').forEach(el=>{el.onclick=()=>{f.activeCell=el.dataset.facadeCell;f.openFills=f.openFills||{};f.openFills[f.activeCell]=true;update()};el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}}});
 if($('reaction-method'))$('reaction-method').onchange=e=>{f.reactionMethod=e.target.value;update()};
 if($('facade-gamma'))$('facade-gamma').onchange=e=>{f.gammaG=+e.target.value;update()};
 if($('support-add'))$('support-add').onclick=()=>{f.supports=f.supports||[];const n=Math.max(0,...f.supports.map(a=>+a.id.slice(1)||0))+1;f.openSupports=f.openSupports||{};f.openSupports['a'+n]=true;f.supports.push({id:'a'+n,name:'Attache '+n,x:f.width/2,y:0,stiffness:1,carries:true});update()};
 if($('supports-two'))$('supports-two').onclick=()=>{f.supports=[{id:'a1',name:'Attache gauche',x:0,y:0,stiffness:1,carries:true},{id:'a2',name:'Attache droite',x:f.width,y:0,stiffness:1,carries:true}];update()};
 document.querySelectorAll('[data-place-support]').forEach(el=>el.onclick=()=>{facadePlacementId=el.dataset.placeSupport;update()});
 if($('cancel-support-placement'))$('cancel-support-placement').onclick=()=>{facadePlacementId='';update()};
 document.querySelectorAll('[data-facade-drawing]').forEach(svg=>svg.addEventListener('click',e=>{
  const a=f.supports?.find(a=>a.id===facadePlacementId);if(!a)return;
  e.preventDefault();e.stopImmediatePropagation();const matrix=svg.getScreenCTM();if(!matrix)return;
  const cursor=svg.createSVGPoint();cursor.x=e.clientX;cursor.y=e.clientY;const p=facadePointFromSvg(cursor.matrixTransform(matrix.inverse()),f);
  if(p.x<-.00001||p.x>f.width+.00001||p.y<-.00001||p.y>f.height+.00001){toast('Cliquez dans le cadre de la façade.');return;}
  a.x=Math.round(Math.max(0,Math.min(f.width,p.x))*1000)/1000;a.y=Math.round(Math.max(0,Math.min(f.height,p.y))*1000)/1000;facadePlacementId='';update();
 },true));
 document.querySelectorAll('[data-support-prop]').forEach(el=>el.onchange=()=>{const a=f.supports.find(a=>a.id===el.dataset.supportId),p=el.dataset.supportProp;if(p==='type'||supportDofs.includes(p)){
  const previous=supportLocks(a);
  if(p==='type'){
   a.type=el.value;
   a.locks=[...(el.value==='custom'?previous:supportTypes[el.value][1])];
  }else{
   a.type='custom';
   a.locks=supportDofs.filter(d=>d===p?el.checked:previous.includes(d));
  }
  a.carries=a.locks.includes('uz');
  f.openSupports={...f.openSupports,[a.id]:true};
 }else a[p]=p==='name'?el.value:el.value===''?null:Number(el.value)/(['x','y'].includes(p)?perMetre:1);
 update()});
 document.querySelectorAll('[data-support-remove]').forEach(el=>el.onclick=()=>{f.supports=f.supports.filter(a=>a.id!==el.dataset.supportRemove);update()});
}


 dimensions.forEach(el=>el.addEventListener('change',render));
 render();
 const read=()=>{
  const m=model();
  if(readOnly&&missing.length)throw Error('Masse à renseigner pour '+missing.join(', ')+'.');
  const badAnchor=f.supports.some(a=>!Number.isFinite(a.x)||!Number.isFinite(a.y)||a.x<0||a.x>f.width||a.y<0||a.y>f.height||(a.carries&&f.reactionMethod==='elastic'&&!(a.stiffness>0)));
  if(badAnchor)throw Error('Vérifiez les coordonnées et la rigidité des attaches.');
  if(m.issues.length)throw Error(m.issues[0]);
  const unsupported=m.cells.find(c=>c.bearingIssue);
  if(unsupported)throw Error('R'+unsupported.index+' · '+unsupported.bearingIssue);
  if(roof&&!(slope>=0&&slope<=90))throw Error('Indiquez une inclinaison entre 0° (horizontale) et 90° (verticale).');
  if([...f.posts,...f.beams].some(m=>!project.profiles.some(p=>p.id===m.ref))||m.cells.some(c=>!project.fills.some(r=>r.id===f.fills[c.id]?.ref)))throw Error('Sélectionnez les profilés et remplissages du projet.');
  const fills=Object.fromEntries(m.cells.map(c=>[c.id,f.fills[c.id].ref]));
  return {facade:f,grid:{posts:f.posts,rails:f.beams,fills,...(roof?{slope}:{})},profile:'',secondary:'',fill:''};
 };
 read.snapshot=()=>({facade:f});
 return read;
}
export function roofProfile(length,angle,unit='mm'){
 const factor=({m:1000,cm:10,mm:1})[unit]??1;
 const theta=angle*Math.PI/180, run=length*Math.cos(theta), rise=length*Math.sin(theta), k=100/length;
 const fmt=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:6});
 return '<svg viewBox="0 0 250 130" role="img" aria-label="Profil de pente"><path d="M20 110H120" stroke="#aaa" stroke-dasharray="4 4"/><path d="M20 110L'+(20+run*k)+' '+(110-rise*k)+'" stroke="#bc1327" stroke-width="3"/><text x="127" y="30" font-size="12">'+fmt.format(angle)+'°</text><text x="127" y="53" font-size="12">Projection '+fmt.format(run/factor)+' '+unit+'</text><text x="127" y="75" font-size="12">Dénivelé '+fmt.format(rise/factor)+' '+unit+'</text></svg>';
}

function sectionGraphic(member,profile){
 if(!member||!profile)return '';
 const outline=sectionOutline(profile);
 const angle=Number.isFinite(member.rotation)?member.rotation:0;
 if(outline){
  const {p,x,y,shape}=outline;
  const scale=60/Math.max(p.b,p.h);
  return '<g transform="rotate('+(-angle)+') scale('+scale+') translate('+(-x-p.b/2)+' '+(-y-p.h/2)+')" fill="#b4e4e2" stroke="#007f84">'+shape.replaceAll('class="section-hole"','fill="white"')+'</g>';
 }
 const dxf=thumbnail(profile.dxfPreview);
 return dxf?'<g transform="rotate('+(-angle)+') scale(.55) translate(-60 -60)">'+dxf.slice(dxf.indexOf('>')+1,dxf.lastIndexOf('</svg>'))+'</g>':'';
}

const sectionAxes='<path d="M0 -39V0H39 M-3 -34L0 -39L3 -34 M34 -3L39 0L34 3" fill="none" stroke="#193d43"/><text x="4" y="-38" font-size="10">z</text><text x="42" y="4" font-size="10">y</text>';
