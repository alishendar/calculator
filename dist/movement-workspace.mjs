import {esc,printReport,table} from './facade-report.mjs';
import {fingerprint,plausibilityMarkup,savePlausibility,validationFor,attestationText} from './plausibility.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const tool='Tolérances et mouvements',route='#tolerances-mouvements';
const tabs=['Général','Situation générale','Pose des éléments','Déformations','Résultats','Plans et annexes','Contrôle de plausibilité'];
const situations=[['early','À 30 jours'],['final','Final'],['load','Sous charge']];
const axes=[['x','X · le long de la façade'],['y','Y · hors plan'],['z','Z · vertical']];
const fmt=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2});
const numeric=value=>String(value??'').trim()===''?NaN:Number(value);
const option=(choices,value)=>choices.map(([key,label])=>'<option value="'+esc(key)+'"'+(key===value?' selected':'')+'>'+esc(label)+'</option>').join('');
const panel=content=>'<div class="form-grid">'+content+'</div>';
const field=(name,label,value,kind='text',min)=>'<label class="field">'+esc(label)+'<input name="'+esc(name)+'" type="'+kind+'" value="'+esc(value)+'"'+
 (kind==='number'?' step="any"'+(min===undefined?'':' min="'+min+'"'):'')+'></label>';
const menu=(name,label,values,value)=>'<label class="field">'+esc(label)+'<select name="'+name+'">'+option(values,value)+'</select></label>';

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
   const a=numeric(lower.moves?.[key]?.[axis]),b=numeric(upper.moves?.[key]?.[axis]);
   const tolA=numeric(lower.tolerance?.[axis]),tolB=numeric(upper.tolerance?.[axis]);
   const negative=numeric(item.travel?.[axis]?.negative),positive=numeric(item.travel?.[axis]?.positive);
   if(![a,b,tolA,tolB,negative,positive].every(Number.isFinite)||Math.min(tolA,tolB,negative,positive)<0){
    rows.push([label,caseName,axisLabel,'—','—','À compléter']);continue;
   }
   const relative=(item.datum==='upper'?a-b:b-a),tolerance=tolA+tolB;
   const low=relative-tolerance,high=relative+tolerance;
   rows.push([label,caseName,axisLabel,fmt.format(low)+' à '+fmt.format(high),fmt.format(-negative)+' à '+fmt.format(positive),
    low>=-negative-1e-9&&high<=positive+1e-9?'Course suffisante':'Course insuffisante']);
  }
 }
 return {rows,issues,complete:rows.length>0&&!issues.length&&!rows.some(row=>row[5]==='À compléter')};
}

export function mountMovement(host,project,save,uid){
 let studies=project.movementStudies??[];
 let study=studies.find(item=>encodeURIComponent(item.id)===location.hash.split('/')[1]);
 let active=0;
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
 const general=()=>panel(field('number','Numéro de zone',study.number)+field('name','Nom du contrôle',study.name)+
  field('zone','Zone / façade',study.zone)+field('date','Date de l’étude',study.date,'date')+field('author','Auteur',study.author))+
  '<label class="field">Observations<textarea name="notes">'+esc(study.notes)+'</textarea></label>';
 const details=()=>'<p>Renseigne les cotes depuis un même repère, dessus de dalle à dessus de dalle.</p>'+
  '<button type="button" class="compact" data-add-slab>Ajouter une dalle / un niveau</button>'+
  study.slabs.map((slab,i)=>'<fieldset class="geometry-card" data-slab="'+i+'"><legend>'+esc(slab.name||'Niveau '+(i+1))+'</legend>'+panel(
   field('name','Nom du niveau',slab.name)+field('z','Altitude du dessus de dalle (mm)',slab.z,'number')+
   field('thickness','Épaisseur de dalle (mm)',slab.thickness,'number',0)+field('width','Largeur de la dalle (mm)',slab.width,'number',0)+
   field('supports','Positions des piliers depuis la rive (mm)',slab.supports)+field('spacing','Entraxe de référence (mm)',slab.spacing,'number',0))+
   '<button type="button" class="compact" data-remove-slab="'+i+'"'+(study.items.some(item=>item.lower===slab.id||item.upper===slab.id)?' disabled':'')+'>Retirer le niveau</button></fieldset>').join('');
 const placement=()=>'<button type="button" class="compact" data-add-item>Poser un élément du projet</button>'+
  study.items.map((item,i)=>{
   const el=elements.find(e=>e.id===item.element);
   return '<fieldset class="geometry-card" data-item="'+i+'"><legend>Élément '+(i+1)+'</legend>'+panel(
    menu('element','Élément du projet',elementChoices,item.element)+menu('mount','Situation de pose',[['between','Entre les deux dalles'],['outside','Devant les nez de dalle']],item.mount)+
    menu('lower','Niveau de la dalle basse',levelChoices(),item.lower)+menu('upper','Niveau de la dalle haute',levelChoices(),item.upper)+
    menu('datum','Attache qui sert de référence',[['lower','Dalle basse'],['upper','Dalle haute']],item.datum)+
    field('offset','Position depuis la rive de dalle (mm)',item.offset,'number',0)+field('lowerFix','Repère / position des attaches basses',item.lowerFix)+field('upperFix','Repère / position des attaches hautes',item.upperFix))+
    (el?'<p>Dimensions de l’élément : '+esc([el.width,el.height].map(value=>numeric(value)>0?fmt.format(numeric(value)):'—').join(' × '))+' mm.</p>':'')+
    '<p>Renseigne les courses disponibles à l’autre attache. Saisis 0 pour un sens bloqué.</p>'+panel(axes.map(([axis,name])=>
     field(axis+'.negative',name+' · course négative (mm)',item.travel?.[axis]?.negative,'number',0)+
     field(axis+'.positive',name+' · course positive (mm)',item.travel?.[axis]?.positive,'number',0)).join(''))+
    '<button type="button" class="compact" data-remove-item="'+i+'">Retirer cet élément</button></fieldset>';
  }).join('');
 const movements=()=>'<p>Saisis, pour chaque situation, le déplacement de chaque dalle par rapport au même état de référence. Z positif vers le haut. Les situations sont comparées séparément.</p>'+
  study.slabs.map((slab,index)=>'<fieldset class="geometry-card" data-slab="'+index+'"><legend>'+esc(slab.name||'Niveau '+(index+1))+'</legend>'+
   situations.map(([key,name])=>'<h3>'+name+'</h3>'+panel(axes.map(([axis,caption])=>field(key+'.'+axis,caption+' (mm)',slab.moves?.[key]?.[axis],'number')).join(''))).join('')+
   '<h3>Tolérances béton ±</h3>'+panel(axes.map(([axis,name])=>field('tolerance.'+axis,name+' (mm)',slab.tolerance?.[axis],'number',0)).join(''))+'</fieldset>').join('');
 function orthogonal(){
  const slabs=study.slabs.filter(s=>Number.isFinite(numeric(s.z))).sort((a,b)=>numeric(a.z)-numeric(b.z));
  if(!slabs.length)return '<p>Renseigne les altitudes pour afficher les coupes.</p>';
  const low=numeric(slabs[0].z),high=numeric(slabs.at(-1).z),factor=170/Math.max(high-low,1000);
  const y=z=>207-(z-low)*factor;
  const section=slabs.map(s=>{
   const top=y(numeric(s.z)),depth=Math.max(3,(numeric(s.thickness)||0)*factor);
   return '<rect x="135" y="'+top+'" width="110" height="'+depth+'" fill="#a4bdc8"/>'+
    '<text x="128" y="'+(top+4)+'" text-anchor="end">'+esc(s.name||'Niveau')+' · '+fmt.format(numeric(s.z))+' mm</text>';
  }).join('');
  const placed=study.items.map((item,i)=>{
   const a=slabs.find(s=>s.id===item.lower),b=slabs.find(s=>s.id===item.upper);
   if(!a||!b||numeric(a.z)>=numeric(b.z))return '';
   const x=(item.mount==='outside'?252:224)+i*12,top=y(numeric(b.z)),bottom=y(numeric(a.z));
   return '<path d="M'+x+' '+top+'V'+bottom+'" stroke="#9a2d50" stroke-width="4"/>'+
    (item.datum==='upper'?[top,bottom]:[bottom,top]).map((at,index)=>'<circle cx="'+x+'" cy="'+at+'" r="4" fill="'+(index?'#fff':'#9a2d50')+'" stroke="#9a2d50"/>').join('');
  }).join('');
  const maxWidth=Math.max(1000,...slabs.map(s=>numeric(s.width)||0),...study.items.map(item=>
   (numeric(item.offset)||0)+(numeric(elements.find(e=>e.id===item.element)?.width)||0)));
  const x=value=>28+330*value/maxWidth;
  const elevation=slabs.map(s=>{
   const z=y(numeric(s.z)),width=numeric(s.width);
   if(!(width>0))return '';
   const supports=String(s.supports??'').split(/[;,\s]+/).filter(Boolean).map(Number).filter(v=>Number.isFinite(v)&&v>=0&&v<=width);
   return '<path d="M'+x(0)+' '+z+'H'+x(width)+'" stroke="#567d8f" stroke-width="3"/>'+
    supports.map(v=>'<path d="M'+x(v)+' '+z+'v12" stroke="#3e5966" stroke-width="5"><title>Pilier · '+fmt.format(v)+' mm</title></path>').join('');
  }).join('');
  const placedFront=study.items.map(item=>{
   const slab=slabs.find(s=>s.id===item.lower),el=elements.find(e=>e.id===item.element);
   const start=numeric(item.offset),width=numeric(el?.width),height=numeric(el?.height);
   if(!slab||!(start>=0&&width>0&&height>0))return '';
   return '<rect x="'+x(start)+'" y="'+y(numeric(slab.z)+height)+'" width="'+(x(start+width)-x(start))+'" height="'+(height*factor)+
    '" fill="#c36a87" fill-opacity=".45" stroke="#9a2d50"><title>'+esc(el.name)+'</title></rect>';
  }).join('');
  return '<h3>Coupe orthogonale · dalles et attaches</h3><svg role="img" aria-label="Coupe des niveaux et des attaches" viewBox="0 0 450 240" style="width:100%;max-height:28rem;background:#f3f6f7;font:11px system-ui">'+section+placed+'</svg>'+
   '<p>Point plein : attache de référence. Point creux : attache dont la course est contrôlée.</p>'+
   (elevation?'<h3>Élévation · rives et piliers</h3><svg role="img" aria-label="Élévation des dalles, piliers et éléments" viewBox="0 0 400 240" style="width:100%;max-height:24rem;background:#f3f6f7">'+elevation+placedFront+'</svg>':'');
 }
 function results(){
  const {rows,issues}=movementChecks(study,elements);
  return '<p>Déplacement relatif : dalle mobile moins dalle de référence. L’intervalle ajoute les tolérances des deux dalles dans les deux sens. Ce contrôle porte sur les courses déclarées.</p>'+
   issues.map(issue=>'<p>'+esc(issue)+'</p>').join('')+
   (rows.length?table(['Élément','Situation','Direction','Déplacement requis (mm)','Course disponible (mm)','Vérification'],rows,row=>row[5]==='Course insuffisante'):'<p>Aucun contrôle calculable.</p>');
 }
 const context=()=>movementChecks(study,elements).complete?{project:project.id,tool,id:study.id,label:label(study),href:link(study),
  signature:fingerprint([study,study.items.map(item=>elements.find(e=>e.id===item.element))])}:null;
 function render(){
  if(!study){
   host.innerHTML='<section class="panel"><div class="row between"><h2>Contrôles du projet</h2><button class="primary" type="button" data-new-movement>Nouveau contrôle</button></div>'+
    (studies.length?'<ul class="list">'+studies.map(item=>'<li class="row between"><div><strong>'+esc(label(item))+'</strong><span class="muted">'+
     esc([item.zone,item.slabs.length+' niveau(x)',item.items.length+' élément(s)'].filter(Boolean).join(' · '))+'</span></div><a class="compact" href="'+esc(link(item))+'">Modifier</a></li>').join('')+'</ul>':'<p>Aucun contrôle enregistré.</p>')+
    '<p data-movement-status role="status"></p></section>';
   return;
  }
  const panes=[general,details,placement,movements,results,()=>'<div data-movement-annex></div>',()=>plausibilityMarkup(context())+
   (validationFor(context())?'<button type="button" class="attestation-print" data-movement-print>Imprimer le rapport technique</button>':'')];
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a class="facade-sidebar-title" href="'+route+'">'+esc(label(study))+'<span>Tous les contrôles</span></a><nav aria-label="Étapes du contrôle">'+
   tabs.map((tab,i)=>'<button type="button" data-movement-tab="'+i+'"'+(active===i?' aria-current="step"':'')+'>'+esc(tab)+'</button>').join('')+'</nav></aside>'+
   '<div class="facade-content"><section class="panel">'+(active===6?'':'<h2>'+tabs[active]+'</h2>')+panes[active]()+
   ([1,2,4].includes(active)?'<div data-movement-cut>'+orthogonal()+'</div>':'')+'<p data-movement-status role="status"></p></section></div></div>';
  const annex=host.querySelector('[data-movement-annex]');
  if(annex)mountAnnexes(annex,project.id,'mouvements-'+study.id).catch(error=>{annex.textContent=error.message;});
 }
 host.onclick=async event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-new-movement')){
   const item={id:uid(),name:'Contrôle de déformations '+(studies.length+1),slabs:[],items:[]};
   if(save([...studies,item]))location.hash=link(item);
   else status('Enregistrement impossible.');
   return;
  }
  if(button.dataset.movementTab!==undefined){active=Number(button.dataset.movementTab);render();host.querySelector('[aria-current=step]')?.focus();return;}
  if(button.hasAttribute('data-add-slab')&&write({...study,slabs:[...study.slabs,{id:uid(),name:'Niveau '+(study.slabs.length+1)}]}))render();
  if(button.hasAttribute('data-add-item')&&write({...study,items:[...study.items,{mount:'between',datum:'lower'}]}))render();
  if(button.dataset.removeSlab!==undefined&&write({...study,slabs:study.slabs.filter((_,i)=>i!==Number(button.dataset.removeSlab))}))render();
  if(button.dataset.removeItem!==undefined&&write({...study,items:study.items.filter((_,i)=>i!==Number(button.dataset.removeItem))}))render();
  if(button.hasAttribute('data-movement-print')){
   const approved=validationFor(context());
   if(!approved)return;
   try{
    const annex=await annexMarkup(project.id,'mouvements-'+study.id);
    if(!host.isConnected||validationFor(context())?.date!==approved.date)return;
    printReport(project,tool+' · '+label(study),table(['Champ','Valeur'],[['Zone',study.zone],['Auteur',study.author],['Date',study.date],['Observations',study.notes]])+
     '<h2>Situation générale</h2>'+table(['Niveau','Altitude (mm)','Épaisseur (mm)','Largeur (mm)','Piliers (mm)','Entraxe (mm)'],
      study.slabs.map(s=>[s.name,s.z,s.thickness,s.width,s.supports,s.spacing]))+orthogonal()+
     '<h2>Pose des éléments</h2>'+table(['Élément','Pose','Attaches basses','Attaches hautes','Référence'],
      study.items.map(i=>[elementChoices.find(([id])=>id===i.element)?.[1],i.mount==='outside'?'Devant les nez de dalle':'Entre dalles',i.lowerFix,i.upperFix,i.datum==='upper'?'Haute':'Basse']))+
     '<h2>Déformations des dalles</h2>'+table(['Niveau','Situation','X (mm)','Y (mm)','Z (mm)'],
      study.slabs.flatMap(s=>[...situations,['tolerance','Tolérance ±']].map(([key,label])=>[s.name,label,...axes.map(([axis])=>key==='tolerance'?s.tolerance?.[axis]:s.moves?.[key]?.[axis])])))+
     '<h2>Résultats</h2>'+results()+'<h2>Contrôle de plausibilité</h2><p>'+esc(attestationText)+'</p>'+annex);
   }catch(error){status(error.message);}
  }
 };
 host.oninput=event=>{
  const input=event.target,key=input.name;
  if(!key||!input.validity?.valid||active>3)return;
  let next=structuredClone(study);
  const slab=input.closest('[data-slab]'),item=input.closest('[data-item]');
  if(slab){
   const row=next.slabs[Number(slab.dataset.slab)],[group,axis]=key.split('.');
   if(!axis)row[key]=input.value;
   else if(group==='tolerance')(row.tolerance??={})[axis]=input.value;
   else ((row.moves??={})[group]??={})[axis]=input.value;
  }else if(item){
   const row=next.items[Number(item.dataset.item)],[axis,direction]=key.split('.');
   if(!direction)row[key]=input.value;
   else ((row.travel??={})[axis]??={})[direction]=input.value;
  }else next[key]=input.value;
  if(write(next)){
   const cut=host.querySelector('[data-movement-cut]');
   if(cut)cut.innerHTML=orthogonal();
   if(key==='element'&&item){render();host.querySelector('[data-item="'+item.dataset.item+'"] select[name="element"]')?.focus();}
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
