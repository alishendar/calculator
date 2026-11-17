import {mountFacade} from './facade-editor.mjs';
import {analyseCorner,cornerGeometry,dofs,nodesNames,barsNames,cornerFace,cornerPreview,cornerWeight} from './corner-model.mjs';
import {annexMarkup,mountAnnexes} from './plan-annexes.mjs';
import {esc,fmt,label,printReport,table,geometryView,geometryReport} from './facade-report.mjs';
import {cornerSignature,reactionExercise,plausibilityMarkup,savePlausibility,validationFor} from './plausibility.mjs';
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
 const saved=Object.fromEntries(faces.map(face=>[face,cornerFace(c,face)]));
 const factor=lengthFactor(project);
 host.innerHTML='<section class="panel"><h3>Géométrie de l’angle</h3><div class="form-grid">'+
  '<label class="field">Angle en plan (°)<input type="number" step="any" data-corner-angle value="'+c.angle+'"></label>'+
  '<label class="field">Angle de vue<input type="range" min="-180" max="180" value="38" data-corner-view-angle></label></div>'+
  '<div data-corner-view></div><div data-corner-weight></div><p>Le montant gauche correspond à l’arête commune. Pour un montant d’angle unique, choisis le même profilé sur les deux faces.</p>'+
  '<div class="row" aria-label="Faces de l’angle">'+faces.map(face=>'<button type="button" data-corner-face="'+face+'">Face '+face+'</button>').join('')+
  '</div></section><div data-corner-face-editor></div>';
 const pane=host.querySelector('[data-corner-face-editor]'),angle=host.querySelector('[data-corner-angle]');
 let active='A',height=c.height,readFace;
 const data=()=>({
  ...c,angle:angle.valueAsNumber,height,widthA:saved.A.width*1000,widthB:saved.B.width*1000,
  faces:Object.fromEntries(faces.map(face=>[face,{...saved[face],height:height/1000}]))
 });
 const capture=()=>{
  saved[active]=readFace.snapshot().facade;
  height=saved[active].height*1000;
 };
 const draw=()=>{
  const view=host.querySelector('[data-corner-view]');
  try{view.innerHTML=diagram(cornerPreview(data()),null,host.querySelector('[data-corner-view-angle]').valueAsNumber);}catch(error){view.textContent=error.message;}
  host.querySelector('[data-corner-weight]').innerHTML=weightSummary(data(),project);
 };
 function mount(){
  const unit=project.preferences?.lengthUnit??'mm';
  pane.innerHTML='<h3>'+faceName(active)+'</h3><div data-corner-dimensions hidden>'+
   '<label class="field">Largeur face '+active+' ('+unit+')<input type="number" step="any" min="0" name="width"></label>'+
   '<label class="field">Hauteur commune ('+unit+')<input type="number" step="any" min="0" name="height"></label></div><div data-facade-grid></div>';
  const width=pane.querySelector('[name="width"]'),heightInput=pane.querySelector('[name="height"]');
  width.value=saved[active].width*1000/factor;
  heightInput.value=height/factor;
  const form={elements:{width,height:heightInput,kind:{value:faceKind}},querySelector:selector=>pane.querySelector(selector)};
  readFace=mountFacade(form,project,{facade:saved[active]});
  host.querySelectorAll('[data-corner-face]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.cornerFace===active)));
 }
 host.querySelectorAll('[data-corner-face]').forEach(button=>button.onclick=()=>{
  if(active===button.dataset.cornerFace)return;
  capture();
  active=button.dataset.cornerFace;
  mount();
  draw();
 });
 pane.onchange=()=>{capture();draw();};
 pane.onclick=event=>{
  if(event.target.closest('#post-add,#beam-add,[data-member-remove]')){capture();draw();}
 };
 angle.oninput=draw;
 host.querySelector('[data-corner-view-angle]').oninput=draw;
 mount();
 draw();
 return ()=>{
  capture();
  const corner=data();
  cornerGeometry(corner);
  return {corner,width:corner.widthA,height:corner.height,grid:null};
 };
}

export function mountCornerCalculation(host,project,save){
 const elements=project.elements.filter(e=>e.corner);
 let element=elements.find(e=>encodeURIComponent(e.id)===location.hash.split('/')[1])??elements[0];
 const studies=structuredClone(project.cornerStudies??{});
 const cases=()=>studies[element.id]??=[];
 let tab=0,active='',message='';
 const tabs=['Modèle 3D','Cas et charges','Résultats 3D','Contrôle de plausibilité','Plans et annexes'];
 const action=(name,data)=>'<button type="button" '+data+'>'+name+'</button>';
 const state=()=>cases().find(c=>c.id===active)??cases()[0];
 const numeric=(value,data)=>'<input type="number" step="any" value="'+esc(value)+'" '+data+'>';
 const blank=()=>({kind:'node',target:0,values:[0,0,0]});
 const inputCases=()=>'<p>Le poids des remplissages et de l’ossature doit être saisi dans les cas de charge.</p><p>Composantes dans le repère global. Les charges linéiques sont uniformes sur toute la barre. Saisis les valeurs déjà pondérées pour le cas choisi.</p>'+
  action('+ Cas de charge','data-corner-case-add')+cases().map(c=>'<fieldset data-corner-case="'+esc(c.id)+'"><legend>'+esc(c.name)+'</legend><div class="row">'+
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
 function results(c){
  const r=calculate(c);
  return '<h3>'+esc(c.name)+' · '+esc(c.state)+'</h3>'+table(['Charge','Cible','X','Y','Z','Unité'],c.loads.map(l=>[
   l.kind==='node'?'Ponctuelle':'Uniforme',(l.kind==='node'?nodesNames:barsNames)[l.target],...l.values.map(v=>fmt(v)),l.kind==='node'?'kN':'kN/m']))+
   diagram(r,r.displacements)+
   '<h3>Réactions aux appuis (kN / kN·m)</h3>'+table(['Nœud',...axes],r.reactions.flatMap((row,i)=>
    r.supports[i]?.length?[[nodesNames[i],...row.map(n=>fmt(n))]]:[]))+
   '<h3>Déplacements nodaux (mm)</h3>'+table(['Nœud','uX','uY','uZ'],r.displacements.map((row,i)=>[nodesNames[i],...row.map(n=>fmt(n))]))+
   '<h3>Efforts locaux maximaux absolus (kN / kN·m)</h3>'+table(['Barre','N','Vy','Vz','Mt','My','Mz'],r.bars.map(b=>[b.name,...b.max.map(n=>fmt(n))]));
 }
 function plausibility(){
  try{
   const solved=cases().map(c=>[c,calculate(c)]);
   if(!solved.length)return null;
   const [c,result]=solved.find(([c])=>c.state==='ELU')??solved[0];
   const loads=c.loads.flatMap(l=>{
    const b=result.bars[l.target],center=l.kind==='node'?result.nodes[l.target]:
     result.nodes[b.a].map((v,j)=>(v+result.nodes[b.b][j])/2);
    return l.values.map((value,axis)=>({value,axis,center,length:l.kind==='bar'?b.L:null,name:l.kind==='node'?nodesNames[l.target]:b.name}));
   });
   const exercise=reactionExercise(loads,result.nodes.map((position,i)=>({name:nodesNames[i],locks:result.supports[i]??[],position})));
   if(!exercise)return null;
   return {...exercise,project:project.id,id:element.id,tool:'Angle 3D',label:label(element),href:'#calcul-angle/'+encodeURIComponent(element.id),
    contextText:c.name+' · '+exercise.context,signature:cornerSignature(project,element,cases()),review:'J’ai vérifié la direction des charges et l’implantation des appuis sur l’angle.'};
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
   }else if(tab===3)content=plausibilityMarkup(plausibility());
   else content='<div data-corner-annex></div>';
  }catch(error){content='<p>'+esc(error.message)+'</p>';}
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><nav aria-label="Angle 3D">'+tabs.map((name,i)=>action(name,'data-corner-tab="'+i+'"'+(i===tab?' aria-current="step"':''))).join('')+
   '</nav></aside><section class="facade-content"><div class="facade-toolbar"><label>Élément<select data-corner-element>'+options(elements.map(e=>[e.id,label(e)]),element.id)+'</select></label>'+
   action('Imprimer le rapport de calcul','data-corner-print')+'</div><h1>'+tabs[tab]+'</h1><section class="panel"><p role="status">'+esc(message)+'</p>'+
   '<p>Modèle de barres élastiques 3D à nœuds rigides. Les résultats donnent les efforts et déplacements du modèle.</p>'+content+'</section></section></div>';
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
   const check=validationFor(plausibility());
   if(!check){tab=3;render();return;}
   button.disabled=true;
   try{
    const selected=element,geometry=cornerGeometryReport(selected,project),details=cases().map(results).join('');
    const annexes=await annexMarkup(project.id,selected.id);
    printReport(project,'Calcul d’angle 3D · '+label(selected),geometry+'<h2>Résultats par cas</h2>'+details+annexes);
   }catch(error){message=error.message;render();}
   finally{button.disabled=false;}
   return;
  }
  const c=cases().find(c=>c.id===button.closest('[data-corner-case]')?.dataset.cornerCase);
  if(d.cornerCaseAdd!=null)cases().push({id:crypto.randomUUID(),name:'Cas '+(cases().length+1),state:'ELU',loads:[blank()]});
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
}
