import {reportSection} from './facade-report.mjs';
import {mountToolNotes,toolNotesMarkup} from './personal-notes.mjs';
import {supportReactions} from './support-reactions.mjs';
import {addLoadCaseButtons,loadCaseName} from './charge-tables.mjs?v=elu-els';
import {mountFacade} from './facade-editor.mjs?v=stability-2';
import {analyseCorner,cornerGeometry,dofs,nodesNames,barsNames,cornerFace,cornerPreview,cornerWeight} from './corner-model.mjs';
import {annexMarkup,mountAnnexes} from './plan-annexes.mjs';
import {esc,fmt,label,printReport,reportButtons,table,geometryView,geometryReport} from './facade-report.mjs';
import {calculationDependencies,cornerSignature,plausibilityMarkup,savePlausibility,validationFor} from './plausibility.mjs';
const options=(entries,current)=>entries.map(([key,name])=>'<option value="'+esc(key)+'"'+(String(key)===String(current)?' selected':'')+'>'+esc(name)+'</option>').join('');
const xyz=['X','Y','Z'],axes=[...xyz,...xyz.map(a=>'M'+a)],dimensions=[['widthA','Largeur face A (mm)'],['widthB','Largeur face B (mm)'],['height','Hauteur (mm)'],['angle','Angle en plan (°)']];
const lengthFactor=p=>({m:1000,cm:10})[p.preferences?.lengthUnit]??1;

function diagram(g,displacements,angle=38){
 const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const view=([x,y,z])=>[c*x-s*y,.55*(s*x+c*y)-z];
 const initial=g.nodes.map(view);
 const extent=displacements?Math.max(...initial.flatMap((p,i)=>initial.slice(i).map(q=>Math.hypot(p[0]-q[0],p[1]-q[1]))),1):1;
 const peak=Math.max(0,...(displacements??[]).map(v=>Math.hypot(...v)));
 const gain=peak?extent*.12*1000/peak:0;
 const moved=gain?g.nodes.map((p,i)=>view(p.map((v,j)=>v+gain*displacements[i][j]/1000))):[];
 const all=[...initial,...moved],mins=[0,1].map(i=>Math.min(...all.map(p=>p[i]))),maxs=[0,1].map(i=>Math.max(...all.map(p=>p[i])));
 const scale=Math.min(470/Math.max(maxs[0]-mins[0],.1),238/Math.max(maxs[1]-mins[1],.1));
 const point=p=>[78+(p[0]-mins[0])*scale,27+(p[1]-mins[1])*scale];
 const lines=(points,color,overlay)=>g.bars.map(b=>{
  const [a,c]=[points[b.a],points[b.b]].map(point);
  return '<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+c[0]+'" y2="'+c[1]+'" stroke="'+color+'" stroke-width="'+(overlay?1.6:3)+'"><title>'+esc(b.name)+'</title></line>';
 }).join('');
 return '<svg viewBox="0 0 660 300" role="img" aria-label="Ossature à deux faces en trois dimensions" style="display:block;width:100%;max-height:420px;background:#f3f6f7">'+
  lines(initial,'#516777',false)+(moved.length?lines(moved,'#c64b2c',true):'')+(g.showNodeNames===false?[]:initial).map((p,i)=>{
   const [x,y]=point(p);
   return '<circle cx="'+x+'" cy="'+y+'" r="4" fill="#173942"/><text x="'+(x+8)+'" y="'+(y-8)+'" font-size="11">'+esc(nodesNames[i])+'</text>';
  }).join('')+'</svg><p>Repère global · X le long de la face A · Y horizontal perpendiculaire à X · Z vertical.'+
  (moved.length?' Déformée nodale en orange, amplification × '+fmt(gain,1)+'.':'')+'</p>';
}
const faces=['A','B'];
const faceKind='Panneau de façade';
const faceName=face=>'Face '+face+' · depuis l’angle';
const faceElement=(element,face)=>({
 ...element,kind:faceKind,name:faceName(face),elementName:'',width:element.corner['width'+face],
 height:element.corner.height,facade:cornerFace(element.corner,face),grid:null
});

function weightSummary(config,project){
 const heading='<h3>Poids propre de l’angle</h3>';
 try{
  const {rows,total,weight}=cornerWeight(config,project);
  return heading+table(['Face','Ossature (kg)','Remplissages (kg)','Accessoires (kg)','Masse (kg)'],rows.map((r,i)=>[
   faces[i],fmt(r.frame,2),fmt(r.fills,2),fmt(r.accessories,2),fmt(r.mass,2)
  ]))+'<p><strong>Total · '+fmt(total,2)+' kg · '+fmt(weight,3)+' kN</strong><br>Le montant d’angle commun est compté sur la face A.</p>';
 }catch(error){return heading+'<p>'+esc(error.message)+'</p>';}
}

export function cornerGeometryReport(element,project){
 const c=element.corner,g=cornerPreview(c);
 return '<h2>Géométrie de l’angle</h2>'+table(['Paramètre','Valeur'],dimensions.map(([key,title])=>[title,fmt(c[key])]))+diagram(g)+weightSummary(c,project)+
  faces.map(face=>{
   const side=faceElement(element,face);
   return '<section aria-label="'+faceName(face)+'">'+geometryReport(project,side,geometryView(project,side),{heading:faceName(face),metadata:false})+'</section>';
  }).join('');
}

export function mountCornerGeometry(host,project,old){
 const c=old?.corner??{widthA:2000,widthB:1500,height:3000,angle:90,profiles:[],rotations:[],supports:nodesNames.map((_,i)=>i<3?[0,1,2,3,4,5]:[])};
 const factor=lengthFactor(project),unit=project.preferences?.lengthUnit??'mm';
 host.innerHTML='<section class="panel"><h3>Géométrie de l’angle</h3><div class="corner-dimensions">'+dimensions.map(([key,title])=>{
  const length=key!=='angle';
  return '<label class="field">'+(length?title.replace('(mm)','('+unit+')'):title)+
   '<input type="number" step="any" data-corner-key="'+key+'" value="'+c[key]/(length?factor:1)+'"></label>';
 }).join('')+'</div><label class="field">Angle de vue<input type="range" min="-180" max="180" value="38" data-corner-view-angle></label>'+
  '<div data-corner-view></div><div data-corner-weight></div>'+
  '<p>Le montant gauche correspond à l’arête commune. Pour un montant d’angle unique, choisis le même profilé sur les deux faces.</p></section>'+
  '<div class="corner-faces">'+faces.map(face=>'<section class="corner-face" data-corner-face="'+face+'"><div data-facade-grid></div></section>').join('')+'</div>';
 const field=key=>host.querySelector('[data-corner-key="'+key+'"]');
 const editors=faces.map(face=>{
  const pane=host.querySelector('[data-corner-face="'+face+'"]');
  const width=document.createElement('input'),height=document.createElement('input');
  width.type=height.type='number';
  const sync=()=>{
   width.value=field('width'+face).value;
   height.value=field('height').value;
  };
  sync();
  const form={elements:{width,height,kind:{value:faceKind}},querySelector:selector=>pane.querySelector(selector)};
  const read=mountFacade(form,project,{facade:cornerFace(c,face)},{externalDimensions:true,idPrefix:'corner-'+face+'-',faceTitle:'Face '+face});
  return {face,pane,read,resize:()=>{sync();width.dispatchEvent(new Event('change'));}};
 });
 const data=()=>({
  ...c,angle:field('angle').valueAsNumber,height:field('height').valueAsNumber*factor,
  widthA:field('widthA').valueAsNumber*factor,widthB:field('widthB').valueAsNumber*factor,
  faces:Object.fromEntries(editors.map(({face,read})=>[face,read.snapshot().facade]))
 });
 const viewAngle=host.querySelector('[data-corner-view-angle]');
 const draw=()=>{
  const config=data(),view=host.querySelector('[data-corner-view]');
  try{view.innerHTML=diagram(cornerPreview(config),null,viewAngle.valueAsNumber);}catch(error){view.textContent=error.message;}
  host.querySelector('[data-corner-weight]').innerHTML=weightSummary(config,project);
 };
 for(const key of ['widthA','widthB','height']){
  field(key).onchange=()=>{
   for(const editor of editors)if(key==='height'||key==='width'+editor.face)editor.resize();
   draw();
  };
 }
 for(const {pane} of editors){
  pane.addEventListener('change',draw);
  pane.addEventListener('click',event=>{
   if(event.target.closest('[id$="-post-add"],[id$="-beam-add"],[data-member-remove]'))draw();
  });
 }
 field('angle').oninput=draw;
 viewAngle.oninput=draw;
 draw();
 const read=()=>{
  for(const editor of editors)editor.resize();
  const corner=data();
  cornerGeometry(corner);
  return {corner,width:corner.widthA,height:corner.height,grid:null};
 };
 read.snapshot=()=>({corner:data(),grid:null});
 return read;
}

export function mountCornerCalculation(host,project,save){
 const elements=project.elements.filter(e=>e.corner&&!e.geometryDraft);
 let element=elements.find(e=>encodeURIComponent(e.id)===location.hash.split('/')[1])??elements[0];
 const studies=structuredClone(project.cornerStudies??{});
 const cases=()=>studies[element.id]??=[];
 let versionRecord,versionKey;
 function readVersion(){
  const calculationVersion=studies.$versions?.[element.id],data=cases();
  const key=JSON.stringify([element.id,calculationVersion,data]);
  if(versionKey!==key){versionKey=key;versionRecord={data,calculationVersion};}
  return versionRecord;
 }
 const printRequested=location.hash.split('/')[2]==='imprimer';
 let tab=printRequested?3:0,active='',message='';
 const tabs=['Modèle 3D','Cas et charges','Résultats 3D','Contrôle de plausibilité','Plans et annexes','ELU · Réactions d’appui','Notes'];
 const action=(name,data)=>'<button type="button" '+data+'>'+name+'</button>';
 const state=()=>cases().find(c=>c.id===active)??cases()[0];
 const numeric=(value,data)=>'<input type="number" step="any" value="'+esc(value)+'" '+data+'>';
 const blank=()=>({kind:'node',target:0,values:[0,0,0]});
 const inputCases=()=>'<p>Le poids des remplissages et de l’ossature doit être saisi dans les cas de charge.</p><p>Composantes dans le repère global. Les charges linéiques sont uniformes sur toute la barre. Saisis les valeurs déjà pondérées pour le cas choisi.</p>'+
  addLoadCaseButtons('data-corner-case-add')+cases().map(c=>'<fieldset data-corner-case="'+esc(c.id)+'"><legend>'+esc(c.name)+'</legend><div class="row">'+
   '<label class="field">Nom du cas<input data-case-name value="'+esc(c.name)+'"></label><label class="field">État<select data-case-state>'+options([['ELU','ELU'],['ELS','ELS']],c.state)+'</select></label>'+
   action('Ajouter une charge','data-corner-load-add')+action('Retirer le cas','data-corner-case-remove')+'</div>'+
   tableControls(c)+'</fieldset>').join('');
 function tableControls(c){
  return '<div class="report-table"><table><thead><tr><th>Type</th><th>Cible</th><th>X</th><th>Y</th><th>Z</th><th></th></tr></thead><tbody>'+
   c.loads.map((l,i)=>'<tr data-corner-load="'+i+'"><td><select aria-label="Type de charge" data-load-kind>'+
    options([['node','Ponctuelle (kN)'],['bar','Répartie (kN/m)']],l.kind)+'</select></td><td><select aria-label="Cible" data-load-target>'+
    options((l.kind==='node'?nodesNames:barsNames).map((name,j)=>[j,name]),l.target)+'</select></td>'+
    l.values.map((v,j)=>'<td>'+numeric(v,'data-load-axis="'+j+'" aria-label="Charge '+xyz[j]+'"')+'</td>').join('')+
    '<td>'+action('Retirer','data-corner-load-remove')+'</td></tr>').join('')+'</tbody></table></div>';
 }
 function calculate(c){
  if(!c?.loads.length||c.loads.some(l=>l.values.some(v=>v===null))||!c.loads.some(l=>l.values.some(v=>v!==0)))
   throw Error('Renseigne au moins une charge non nulle dans ce cas.');
  return analyseCorner(element.corner,project.profiles,c.loads);
 }
 function results(c,includeLoads=true){
  const r=calculate(c);
  return '<h3>'+esc(c.name)+' · '+esc(c.state)+'</h3>'+(includeLoads?table(['Charge','Cible','X','Y','Z','Unité'],c.loads.map(l=>[
   l.kind==='node'?'Ponctuelle':'Uniforme',(l.kind==='node'?nodesNames:barsNames)[l.target],...l.values.map(v=>fmt(v,2)),l.kind==='node'?'kN':'kN/m'])):'')+
   diagram(r,r.displacements)+
   (includeLoads?'<h3>Réactions aux appuis (kN / kN·m)</h3>'+table(['Nœud',...axes],r.reactions.flatMap((row,i)=>
    r.supports[i]?.length?[[nodesNames[i],...row.map(n=>fmt(n))]]:[])):'')+
   '<h3>Déplacements nodaux (mm)</h3>'+table(['Nœud','uX','uY','uZ'],r.displacements.map((row,i)=>[nodesNames[i],...row.map(n=>fmt(n))]))+
   '<h3>Efforts locaux maximaux absolus (kN / kN·m)</h3>'+table(['Barre','N','Vy','Vz','Mt','My','Mz'],r.bars.map(b=>[b.name,...b.max.map(n=>fmt(n))]));
 }
 function plausibility(){
  try{
   const solved=cases().map(c=>[c,calculate(c)]);
   if(!solved.length)return null;
   return {project:project.id,id:element.id,tool:'Angle 3D',label:label(element),href:'#calcul-angle/'+encodeURIComponent(element.id),
    dependencies:calculationDependencies(project,element),signature:cornerSignature({...project,cornerStudies:studies},element,cases())};
  }catch{return null;}
 }
 function render(){
  let content;
  try{
   if(tab===0)content=cornerGeometryReport(element,project);
   else if(tab===1)content=inputCases();
   else if(tab===2){
    const select='<label class="field">Cas de charge<select data-corner-selected>'+options(cases().map(c=>[c.id,c.name]),state()?.id)+'</select></label>';
    try{content=select+results(state());}catch(error){content=select+'<p>'+esc(error.message)+'</p>';}
    }else if(tab===5){
    const elu=cases().filter(c=>c.state==='ELU'),c=elu.find(c=>c.id===active)??elu[0];
    content=c?'<label class="field">Cas de charge ELU<select data-corner-selected>'+options(elu.map(c=>[c.id,c.name]),c.id)+'</select></label>':'<p>Crée un cas ELU.</p>';
    if(c)try{const r=calculate(c);content+=supportReactions(r.bars.map(b=>[r.nodes[b.a],r.nodes[b.b]]),r.reactions.flatMap((values,i)=>r.supports[i]?.length?[{name:nodesNames[i],point:r.nodes[i],values}]:[]));}catch(error){content+='<p>'+esc(error.message)+'</p>';}
   }else if(tab===3)content=plausibilityMarkup(plausibility())+(validationFor(plausibility())?reportButtons('data-corner-print'):'');
   else content=tab===6?'<div data-tool-notes></div>':'<div data-corner-annex></div>';
  }catch(error){content='<p>'+esc(error.message)+'</p>';}
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><nav aria-label="Angle 3D">'+[0,1,2,5,6,4,3].map(i=>action(tabs[i],'data-corner-tab="'+i+'"'+(i===tab?' aria-current="step"':''))).join('')+
   '</nav></aside><section class="facade-content"><div class="facade-toolbar"><label>Élément<select data-corner-element>'+options(elements.map(e=>[e.id,label(e)]),element.id)+'</select></label>'+
   '</div><h1>'+tabs[tab]+'</h1><section class="panel"><p role="status">'+esc(message)+'</p>'+
   '<p>Modèle de barres élastiques 3D à nœuds rigides. Les résultats donnent les efforts et déplacements du modèle.</p>'+content+'</section></section></div>';

  mountToolNotes(host.querySelector('[data-tool-notes]'),project,element.id,'Calcul des angles 3D',label(element));
  const annex=host.querySelector('[data-corner-annex]');
  if(annex)mountAnnexes(annex,project.id,element.id).catch(error=>{annex.textContent=error.message;});
 }
 const persist=()=>{message=save(studies)?'':'Enregistrement du calcul impossible.';};
 host.onchange=event=>{
  const t=event.target,d=t.dataset;
  if(d.cornerElement!=null){element=elements.find(e=>e.id===t.value);active='';tab=0;render();return;}
  if(d.cornerSelected!=null){active=t.value;render();return;}
  const c=cases().find(c=>c.id===t.closest('[data-corner-case]')?.dataset.cornerCase);
  if(!c)return;
  const l=c.loads[Number(t.closest('[data-corner-load]')?.dataset.cornerLoad)];
  if(d.caseName!=null)c.name=t.value.trim()||'Cas';
  else if(d.caseState!=null)c.state=t.value;
  else if(d.loadKind!=null){l.kind=t.value;l.target=0;}
  else if(d.loadTarget!=null)l.target=Number(t.value);
  else if(d.loadAxis!=null)l.values[Number(d.loadAxis)]=Number.isFinite(t.valueAsNumber)?t.valueAsNumber:null;
  else return;
  persist();
  if(d.loadKind!=null)render();
  else host.querySelector('[role=status]').textContent=message;
 };
 host.onclick=async event=>{
  const button=event.target.closest('button');
  if(!button)return;
  const d=button.dataset;
  if(d.cornerTab!=null){tab=Number(d.cornerTab);render();return;}
  if(d.cornerPrint!=null){
   const context=plausibility(),check=validationFor(context);
   if(!check){tab=3;render();return;}
   button.disabled=true;
   try{
    const selected=element,geometry=cornerGeometryReport(selected,project);
    const caseDetails=cases().map(c=>'<h3>'+esc(c.name)+'</h3>'+table(['Charge','Cible','X','Y','Z'],c.loads.map(l=>[
     l.kind==='node'?'Ponctuelle (kN)':'Répartie (kN/m)',(l.kind==='node'?nodesNames:barsNames)[l.target],...l.values.map(v=>fmt(v,2))]))).join('');
    const details=cases().map(c=>results(c,false)).join('');
    const shocks=cases().filter(c=>c.state==='ELU').map(c=>{
     const r=calculate(c);
     return '<h3>'+esc(c.name)+'</h3>'+supportReactions(r.bars.map(b=>[r.nodes[b.a],r.nodes[b.b]]),
      r.reactions.flatMap((values,i)=>r.supports[i]?.length?[{name:nodesNames[i],point:r.nodes[i],values}]:[]));
    }).join('');
    const notes=await toolNotesMarkup(project,selected.id,'Calcul des angles 3D',label(selected));
    const annexes=await annexMarkup(project.id,selected.id);
    printReport(project,'Calcul d’angle 3D · '+label(selected),reportSection(tabs[0],geometry)+reportSection(tabs[1],caseDetails)+
     reportSection(tabs[2],details)+reportSection(tabs[5],shocks)+notes+annexes+reportSection(tabs[3],'<p>Attestation enregistrée.</p>'),
     {record:readVersion().calculationVersion?readVersion():selected,archive:button.hasAttribute('data-archive-report')?{button,context,validation:check}:null});
   }catch(error){message=error.message;render();}
   finally{button.disabled=false;}
   return;
  }
  const c=cases().find(c=>c.id===button.closest('[data-corner-case]')?.dataset.cornerCase);
  if(d.cornerCaseAdd!=null)cases().push({id:crypto.randomUUID(),name:loadCaseName(cases(),d.cornerCaseAdd),state:d.cornerCaseAdd,loads:[blank()]});
  else if(d.cornerCaseRemove!=null&&c){if(!confirm('Retirer ce cas et ses charges ?'))return;studies[element.id]=cases().filter(item=>item!==c);}
  else if(d.cornerLoadAdd!=null&&c)c.loads.push(blank());
  else if(d.cornerLoadRemove!=null&&c)c.loads.splice(Number(button.closest('[data-corner-load]').dataset.cornerLoad),1);
  else return;
  persist();render();
 };
 host.onsubmit=event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  const error=savePlausibility(plausibility(),event.target);
  if(error)event.target.querySelector('[role=status]').textContent=error;else render();
 };
 render();
 if(printRequested){
  history.replaceState(history.state,'',location.hash.replace(/[/]imprimer$/,''));
  requestAnimationFrame(()=>host.querySelector('[data-corner-print]')?.click());
 }
}
