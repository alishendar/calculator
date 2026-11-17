import {analyseCorner,cornerGeometry,dofs,nodesNames,barsNames} from './corner-model.mjs';
import {annexMarkup,mountAnnexes} from './plan-annexes.mjs';
import {esc,fmt,label,printReport,table} from './facade-report.mjs';
import {cornerSignature,reactionExercise,plausibilityMarkup,savePlausibility,validationFor} from './plausibility.mjs';
const options=(entries,current)=>entries.map(([key,name])=>'<option value="'+esc(key)+'"'+(String(key)===String(current)?' selected':'')+'>'+esc(name)+'</option>').join('');
const xyz=['X','Y','Z'],axes=[...xyz,...xyz.map(a=>'M'+a)],dimensions=[['widthA','Largeur face A (mm)'],['widthB','Largeur face B (mm)'],['height','Hauteur (mm)'],['angle','Angle en plan (°)']];
const lengthFactor=p=>({m:1000,cm:10})[p.preferences?.lengthUnit]??1;

function diagram(g,displacements,angle=38){
 const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const view=([x,y,z])=>[c*x-s*y,.55*(s*x+c*y)-z];
 const initial=g.nodes.map(view);
 const extent=Math.max(...initial.flatMap((p,i)=>initial.slice(i).map(q=>Math.hypot(p[0]-q[0],p[1]-q[1]))),1);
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
  lines(initial,'#516777',false)+(moved.length?lines(moved,'#c64b2c',true):'')+initial.map((p,i)=>{
   const [x,y]=point(p);
   return '<circle cx="'+x+'" cy="'+y+'" r="4" fill="#173942"/><text x="'+(x+8)+'" y="'+(y-8)+'" font-size="11">'+esc(nodesNames[i])+'</text>';
  }).join('')+'</svg><p>Repère global · X le long de la face A · Y horizontal perpendiculaire à X · Z vertical.'+
  (moved.length?' Déformée nodale en orange, amplification × '+fmt(gain,1)+'.':'')+'</p>';
}
export function cornerGeometryReport(element,project){
 const c=element.corner,g=cornerGeometry(c);
 return '<h2>Géométrie de l’angle</h2>'+table(['Paramètre','Valeur'],dimensions.map(([key,title])=>[title,fmt(c[key])]))+diagram(g)+
  '<h3>Profilés</h3>'+table(['Barre','Profilé','Longueur (mm)','Rotation (°)'],g.bars.map((b,i)=>[
   b.name,project?.profiles.find(p=>p.id===b.profile)?.name??'—',fmt(b.L*1000),fmt(c.rotations?.[i]??0)]))+
  '<h3>Appuis</h3>'+table(['Nœud','Degrés bloqués'],nodesNames.flatMap((name,i)=>c.supports[i]?.length?
   [[name,c.supports[i].map(j=>dofs[j]).join(', ')]]:[]));
}
export function mountCornerGeometry(host,project,old){
 const c=old?.corner??{widthA:2000,widthB:1500,height:3000,angle:90,profiles:[],rotations:[],supports:nodesNames.map((_,i)=>i<3?[0,1,2,3,4,5]:[])};
 const factor=lengthFactor(project),unit=project.preferences?.lengthUnit??'mm';
 const choices=[['','Choisir'],...project.profiles.map(p=>[p.id,[p.name,p.sectionName].filter(Boolean).join(' · ')])];
 host.innerHTML='<section class="panel"><h3>Géométrie de l’angle</h3><div class="form-grid">'+dimensions.map(([key,title])=>
  '<label class="field">'+(key==='angle'?title:title.replace('(mm)','('+unit+')'))+'<input type="number" step="any" data-corner-key="'+key+'" value="'+c[key]/(key==='angle'?1:factor)+'"></label>').join('')+
  '</div><label class="field">Angle de vue<input type="range" min="-180" max="180" value="38" data-corner-view-angle></label><div data-corner-view></div><p>Les traverses et les montants sont reliés par des nœuds rigides. Les blocages d’appui sont exprimés dans le repère global.</p>'+
  '<h3>Sections et orientations</h3><div class="row"><select aria-label="Section commune" data-all-sections>'+options(choices,'')+'</select><button type="button" data-assign-all>Appliquer à toutes les barres</button></div>'+
  '<div class="form-grid">'+barsNames.map((name,i)=>'<fieldset><legend>'+esc(name)+'</legend><label class="field">Profilé<select data-corner-profile>'+options(choices,c.profiles[i]??'')+'</select></label>'+
   '<label class="field">Rotation de la section (°)<input type="number" step="any" data-corner-roll value="'+esc(c.rotations?.[i]??0)+'"></label></fieldset>').join('')+
  '</div><h3>Appuis par nœud</h3><div class="form-grid">'+nodesNames.map((name,i)=>'<fieldset data-corner-support><legend>'+name+'</legend>'+
   dofs.map((d,j)=>'<label><input type="checkbox" data-corner-lock="'+j+'"'+((c.supports[i]??[]).includes(j)?' checked':'')+'> '+d+' </label>').join('')+'</fieldset>').join('')+'</div></section>';
 const read=()=>{
  const data=Object.fromEntries([...host.querySelectorAll('[data-corner-key]')].map(i=>[i.dataset.cornerKey,i.valueAsNumber*(i.dataset.cornerKey==='angle'?1:factor)]));
  data.profiles=[...host.querySelectorAll('[data-corner-profile]')].map(i=>i.value);
  data.rotations=[...host.querySelectorAll('[data-corner-roll]')].map(i=>i.valueAsNumber||0);
  data.supports=[...host.querySelectorAll('[data-corner-support]')].map(el=>[...el.querySelectorAll(':checked')].map(i=>Number(i.dataset.cornerLock)));
  cornerGeometry(data);
  return {corner:data,width:data.widthA,height:data.height,grid:null};
 };
 const draw=()=>{
  const view=host.querySelector('[data-corner-view]');
  try{view.innerHTML=diagram(cornerGeometry(read().corner),null,host.querySelector('[data-corner-view-angle]').valueAsNumber);}catch(error){view.textContent=error.message;}
 };
 host.addEventListener('input',draw);
 host.querySelector('[data-assign-all]').onclick=()=>{
  const selected=host.querySelector('[data-all-sections]').value;
  if(selected)for(const select of host.querySelectorAll('[data-corner-profile]'))select.value=selected;
 };
 draw();
 return read;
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
 const inputCases=()=>'<p>Composantes dans le repère global. Les charges linéiques sont uniformes sur toute la barre. Saisis les valeurs déjà pondérées pour le cas choisi.</p>'+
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
    element.corner.supports[i]?.length?[[nodesNames[i],...row.map(n=>fmt(n))]]:[]))+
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
   const exercise=reactionExercise(loads,result.nodes.map((position,i)=>({name:nodesNames[i],locks:element.corner.supports[i]??[],position})));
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
