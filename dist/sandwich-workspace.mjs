import {bindCalculationVersions} from './calculation-versions.mjs';
import {fingerprint,plausibilityMarkup,savePlausibility,validationFor,calculationDependencies} from './plausibility.mjs';
import {esc,printReport,reportButtons} from './facade-report.mjs';
import {windTable,combinationGrid,newLoadCase} from './charge-tables.mjs?v=elu-els';
import {factorFor,modes,validModes} from './sia260-factors.mjs';
import {montanaPanels,montanaDocuments,montanaAdmissibleRows,montanaPanelSource} from './sandwich-catalog.mjs?v=tables-montana';

const number=value=>value!=null&&String(value).trim()!==''?Number(String(value).replace(',','.')):NaN;
const fmt=(value,digits=2)=>Number.isFinite(value)?new Intl.NumberFormat(document.documentElement.lang||'fr-CH',{maximumFractionDigits:digits}).format(value):'–';
const positive=value=>Number.isFinite(value)&&value>0;
const steps=['Informations générales','Actions SIA','Cas de charge ELU / ELS','Résistance des panneaux','Catalogue Montana','Contrôle de plausibilité'];
const documents={
 wall:'Gamme façade et téléchargements par profil',roof:'Gamme toiture et téléchargements par profil',
 brochure:'Catalogue technique',installation:'Recommandations de pose',tables:'Tableaux de charges Montana',technicalRoof:'Dessin technique MTD TL',
 roof85:'Tableau MTD TL 85',roof165:'Tableau MTD TL 165',wall100:'Tableau MTW V 100',
 wallFire:'Renseignement AEAI façade',roofFire:'Renseignement AEAI toiture',downloads:'Documents Montana',
};
const specs=[['width','Largeur utile (mm)'],['depth','Épaisseur totale (mm)'],['rib','Hauteur de nervure (mm)'],
 ['mass','Masse surfacique (kg/m²)'],['u','U₁ (W/m²K)'],['u2','U₂ (W/m²K)'],
 ['maxLength','Longueur maximale de fabrication (m)'],['pack','Pièces par paquet'],['faceOuter','Tôle extérieure (mm)'],
 ['faceInner','Tôle intérieure (mm)'],['innerMax','Tôle intérieure inférieure à (mm)']];

export function parseMontanaRows(text,multiple){
 const rows=String(text??'').trim().split(/\r?\n/).filter(line=>line.trim()).map((line,i)=>{
  const [span,pressure,suction,end,middle,...extra]=line.split(';').map(number);
  const loadValues=[pressure,suction];
  if(extra.length||!positive(span)||!loadValues.some(positive)||loadValues.some(x=>!Number.isNaN(x)&&!positive(x))||
   !positive(end)||multiple&&!positive(middle))throw new Error('Ligne du tableau Montana invalide · '+(i+1));
  return {span,pressure:positive(pressure)?pressure:null,suction:positive(suction)?suction:null,end,middle:multiple?middle:null};
 });
 if(new Set(rows.map(row=>row.span)).size!==rows.length)throw new Error('Une portée figure plusieurs fois dans le tableau.');
 return rows.sort((a,b)=>a.span-b.span);
}

export function evaluatePanel(rows,{span,load,end,middle,multiple,checkSupports=true}){
 if(!positive(span)||!Number.isFinite(load)||load===0)return {status:'missing'};
 const key=load<0?'suction':'pressure';
 const demand=Math.abs(load);
 const matches=row=>positive(row[key])&&row[key]>=demand&&
  (!checkSupports||positive(end)&&row.end<=end&&(!multiple||positive(middle)&&positive(row.middle)&&row.middle<=middle));
 const usable=rows.filter(matches);
 const maxSpan=usable.length?Math.max(...usable.map(r=>r.span)):null;
 const row=rows.find(r=>Math.abs(r.span-span)<1e-9);
 if(!row||!positive(row[key]))return {status:'untabled',maxSpan};
 return {status:matches(row)?'pass':row[key]<demand||checkSupports&&(positive(end)&&row.end>end||multiple&&positive(middle)&&row.middle>middle)?'fail':'missing',row,capacity:row[key],maxSpan};
}

const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
const defaultData=()=>({id:crypto.randomUUID(),zoneNumber:'',zoneName:'',studyDate:today(),facade:'',orientation:'',
 name:'',panelKind:'',panel:'',layout:'single',material:'steel',span:2,targetU:'',basis:'published',actions:[],
 cases:[{id:crypto.randomUUID(),name:'ELU 1',state:'ELU',siaMode:'elu2',leading:'',terms:{}},{id:crypto.randomUUID(),name:'ELS 1',state:'ELS',siaMode:'rare',leading:'',terms:{}}],tables:{}});

export function mountSandwich(host,project,availableActions=[],translate=value=>value,compassField){
 const tr=value=>esc(translate(value)),key='sottas-sandwich:'+ (project?.id??'local');
 let stored;
 try{stored=JSON.parse(localStorage.getItem(key));}catch{}
 const records=Array.isArray(stored)?stored:stored?[{...defaultData(),...stored,zoneName:stored.zoneName??stored.name}]:[];
 let data,tab=0;
 const id=()=>crypto.randomUUID();
 for(const record of records){
  record.cases=record.cases.map(c=>{
   if(c.state)return c;
   const terms=Object.fromEntries(record.actions.filter(a=>a.id===c.loading||c.terms?.[a.id]?.enabled).map(a=>{
    const factor=c.mode==='manual'?number(c.terms?.[a.id]?.factor??c.factor):
     factorFor(a,{state:c.mode.startsWith('elu')?'ELU':'ELS',siaMode:c.mode,leading:c.loading,favourable:c.favourable});
    return [a.id,Number.isFinite(factor)?String(factor):''];
   }));
   return {id:id(),name:c.name,state:c.mode.startsWith('elu')?'ELU':'ELS',siaMode:c.mode,leading:c.loading,favourable:c.favourable,terms};
  });
 }
 const review=()=>data&&resistanceRows().some(row=>row.ok)?{
  project:project?.id??'local',id:data.id,tool:'Panneaux sandwich',label:data.name||data.zoneName||'Panneaux sandwich',
  href:'#panneaux-sandwich',signature:fingerprint(data),dependencies:project?calculationDependencies(project,null,data.actions):[]
 }:null;
 const save=()=>localStorage.setItem(key,JSON.stringify(records));
 const panels=()=>montanaPanels.filter(panel=>panel.kind===data.panelKind&&(data.material!=='aluminium'||panel.aluminiumOnRequest));
 const chosen=()=>panels().find(panel=>panel.id===data.panel)??panels()[0];
 const chooseUsage=()=>'<p>'+tr('Choisis « Toiture » ou « Mur » dans les informations générales de la zone.')+'</p>';
 const tableKey=panel=>[panel.id,data.material,data.layout,data.basis].join('|');
 const href=(name,page)=>'<a href="'+esc(montanaDocuments[name]+(page?'#page='+page:''))+'" target="_blank" rel="noopener">'+tr(documents[name])+'</a>';
 const select=(key,label,options,value)=>'<label class="field">'+tr(label)+'<select data-s="'+key+'">'+options.map(([v,name])=>
  '<option value="'+esc(v)+'"'+(value===v?' selected':'')+'>'+tr(name)+'</option>').join('')+'</select></label>';
 const field=(key,label,value,type='number')=>'<label class="field">'+tr(label)+'<input data-s="'+key+'" type="'+type+'" step="any" value="'+esc(value??'')+'"></label>';
 const button=(type,label)=>'<button type="button" data-s-action="'+type+'">'+tr(label)+'</button>';
 const table=(headers,rows,classes=[])=>'<div class="report-table"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+tr(h)+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map((row,i)=>'<tr'+(classes[i]?' class="'+classes[i]+'"':'')+'>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const sourceLink=panel=>'<a href="'+esc(montanaPanelSource(panel))+'" target="_blank" rel="noopener">'+tr('Tableau de charge Montana · PDF')+'</a>';
 const links=panel=>'<ul><li>'+sourceLink(panel)+'</li>'+[...panel.docs,'installation','downloads'].map(name=>'<li>'+href(name,name==='brochure'?panel.page:null)+'</li>').join('')+'</ul>';

 const imported=(panel=chosen())=>data.tables[tableKey(panel)]??{};
 const rowSource=panel=>{
  const saved=imported(panel);
  const source=saved.source?.trim();
  if(saved.rows?.trim()){
   if(!source)throw new Error('Indiquer le document et la page du tableau Montana.');
   return {rows:parseMontanaRows(saved.rows,data.layout!=='single'),source:esc(source),builtIn:false};
  }
  const builtIn=data.material==='steel'&&['published','elu'].includes(data.basis);
  return {rows:builtIn?montanaAdmissibleRows(panel,data.layout,data.bearings):[],builtIn,source:sourceLink(panel)};
 };
 const importedActions=[...new Map(availableActions.filter(a=>/^(?:kn\/m2|kn[·*]m-2)$/i.test(String(a.unit??'').normalize('NFKC').replace(/[\s^]/g,'').replace(/[−⁻]/g,'-'))&&
  Number.isFinite(number(a.value))).map(a=>[a.id,a])).values()];
 const groups=['Poids propre','Vent','Neige','Exploitation','Température','Séisme','Garde-corps','Valeurs du projet'];
 const groupOf=a=>a.family==='Permanente'?'Poids propre':groups.includes(a.group??a.family)?a.group??a.family:'Valeurs du projet';
 const profileInfo=panel=>table(['Caractéristique','Valeur'],[
  [tr('Noyau isolant'),esc(panel.core)],[tr('Parements de référence'),tr('Acier')],
  ...specs.filter(([key])=>panel[key]!=null).map(([key,label])=>[tr(label),fmt(panel[key])]),
  ...(panel.aluminiumOnRequest?[[tr('Variante aluminium'),tr('Sur demande auprès de Montana')]]:[])]);
 const sectionBody=[
  ()=>'<div class="form-grid">'+select('panelKind','Utilisation des panneaux',[['','Choisir'],['roof','Toiture'],['wall','Mur']],data.panelKind??'')+field('zoneNumber','Numéro de zone',data.zoneNumber,'text')+
   field('zoneName','Nom de la zone',data.zoneName,'text')+
   field('facade','Façade / niveau',data.facade,'text')+
   field('surface','Surface de la zone (m²)',data.surface)+
   compassField(data.orientation??'')+
   field('studyDate','Date de l’étude',data.studyDate,'date')+
   field('name','Référence de l’étude',data.name,'text')+
   select('layout','Configuration d’appuis',[['single','1 travée'],['double','2 travées égales'],['triple','3 travées égales']],data.layout)+
   select('material','Parements',[['steel','Acier'],['aluminium','Aluminium']],data.material)+
   field('span','Entraxe des appuis (m)',data.span)+field('targetU','Valeur U maximale exigée (W/m²K)',data.targetU)+'</div>',
  ()=>{
   const selected=data.actions.map(a=>a.id);
   const choices=groups.map(group=>{
    const rows=importedActions.filter(a=>groupOf(a)===group);
    if(!rows.length)return '';
    return '<section class="facade-action-group"><h2>'+tr(group)+'</h2>'+
     (group==='Vent'?windTable(rows,selected):rows.map(a=>'<label class="facade-action"><input class="sandwich-check" type="checkbox" data-sia-action="'+esc(a.id)+'"'+
      (selected.includes(a.id)?' checked':'')+'><span><strong>'+esc(a.name)+'</strong><small>'+fmt(number(a.value))+' kN/m²'+(a.source?' · '+esc(a.source):'')+'</small></span></label>').join(''))+'</section>';
   }).join('');
   const manual=data.actions.filter(a=>a.manual||!importedActions.some(row=>row.id===a.id));
   return '<p>'+tr('Sélectionne les actions surfaciques à reprendre dans les cas ELU et ELS.')+'</p><p><a href="#actions">'+tr('Ouvrir Actions SIA')+'</a></p>'+
    (choices||'<p>Aucune action surfacique disponible. Renseigne les actions du projet ou ajoute une action ci-dessous.</p>')+
    '<details><summary>'+tr('Actions surfaciques saisies')+'</summary>'+
    manual.map(a=>'<fieldset data-action="'+esc(a.id)+'"><legend>'+esc(a.name)+'</legend><div class="form-grid">'+field('name','Désignation',a.name,'text')+
     select('family','Famille SIA',[['Vent','Vent'],['Neige','Neige'],['Permanente','Permanente']],a.family)+
     field('value','Charge caractéristique signée (kN/m²)',a.value)+'</div>'+button('remove-action','Supprimer')+'</fieldset>').join('')+
    button('add-action','Ajouter une action')+'</details>';
  },
  ()=>combinationGrid(data.actions,data.cases),
  ()=>!chosen()?chooseUsage():select('basis','Base de comparaison du tableau',[['published','Valeurs admissibles Montana · cas ELS rare'],['elu','Tableau de valeurs de calcul · cas ELU'],['manual','Autre base documentée · cas manuel']],data.basis)+
   (['published','elu'].includes(data.basis)&&data.panelKind==='wall'&&data.material==='steel'?select('bearings','Tableau de pression du vent',[['limited','Appuis limités à 60 / 120 mm'],['variable','Largeurs d’appui variables selon le tableau']],data.bearings??'limited'):'')+
   '<p>'+tr('EAL et ZAL sont les largeurs minimales d’appui du tableau. Comparez ces largeurs aux appuis prévus et contrôlez les fixations.')+'</p>'+
   '<div data-sandwich-result>'+resultMarkup()+'</div>'+
   '<details><summary>'+tr('Ajouter les valeurs d’un tableau Montana')+'</summary>'+
   select('panel','Profil Montana',panels().map(p=>[p.id,p.id]),chosen().id)+links(chosen())+
   field('tableSource','Document, page et variante du tableau',imported().source,'text')+
   '<label class="field">'+tr('Colonnes par ligne · portée (m) ; pression ; succion (kN/m²) ; EAL (mm) ; ZAL (mm)')+
   '<textarea rows="6" data-s="tableRows" placeholder="2,00;1,20;;40;60">'+esc(imported().rows??'')+'</textarea></label>'+
   '<p>'+tr('Laisser la colonne vide si la charge correspondante est absente du tableau. Le contrôle s’effectue uniquement à une portée effectivement tabulée.')+'</p></details>',
  ()=>!chosen()?chooseUsage():
   '<label class="field">'+tr('Filtrer le catalogue')+'<input type="search" data-sandwich-filter></label>'+
   '<div data-sandwich-catalog>'+catalogue('')+'</div>',
  ()=>plausibilityMarkup(review())+(validationFor(review())?reportButtons('data-s-action="print"',{archive:Boolean(project?.id)}):''),
 ];
 function catalogue(query){
  return panels().filter(p=>p.id.toLowerCase().includes(query.toLowerCase())).map(p=>
   '<details><summary><strong>'+esc(p.id)+'</strong> · '+tr(p.kind==='roof'?'Toiture':'Façade')+' · '+fmt(p.depth)+' mm</summary>'+profileInfo(p)+links(p)+'</details>').join('');
 }
 function caseValue(c){
  const terms=data.actions.filter(a=>c.terms[a.id]!=null&&String(c.terms[a.id]).trim()!=='');
  return terms.length?terms.reduce((sum,a)=>{
   const factor=number(c.terms[a.id]);
   return sum+(factor===0?0:number(a.value)*factor);
  },0):NaN;
 }
 const caseLoads=()=>data.cases.map(c=>({name:c.name,state:c.state,load:caseValue(c),
  roofLoadsOnly:data.actions.filter(a=>Number.isFinite(number(c.terms[a.id]))&&number(c.terms[a.id])!==0).every(a=>['Vent','Neige','Poids propre','Exploitation'].includes(groupOf(a))),
  windOnly:data.actions.filter(a=>number(c.terms[a.id])!==0&&Number.isFinite(number(c.terms[a.id]))).every(a=>groupOf(a)==='Vent'),
  compatible:data.basis==='published'?c.state==='ELS'&&c.siaMode==='rare':data.basis==='elu'?c.state==='ELU':c.siaMode==='manual'}));
 function resistanceRows(){
  const span=number(data.span),limit=number(data.targetU),multiple=data.layout!=='single';
  const loads=caseLoads();
  const defined=loads.filter(c=>c.compatible&&Number.isFinite(c.load)&&c.load!==0);
  const complete=defined.length>0&&loads.filter(c=>c.compatible).every(c=>Number.isFinite(c.load));
  const max=(values)=>values.length?Math.max(...values):null;
  return panels().map(panel=>{
   const u=data.material==='steel'?panel.u2??panel.u:null;
   let results=[],source='',tableRows=[],builtIn=false;
   try{
    const selectedTable=rowSource(panel);
    source=selectedTable.source;
    tableRows=selectedTable.rows;
    builtIn=selectedTable.builtIn;
    results=defined.map(c=>builtIn&&!(panel.kind==='wall'||c.load<0?c.windOnly:c.roofLoadsOnly)?{status:'wrongLoad'}:evaluatePanel(tableRows,{span,load:c.load,multiple,
     checkSupports:false}));
   }catch(error){source=esc(error.message);}
   const thermalFail=positive(limit)&&positive(u)&&u>limit;
   const failure=results.find(r=>r.status==='fail');
   const indicative=builtIn&&data.basis==='elu';
   const status=thermalFail?'Non conforme · valeur U dépassée':failure&&!indicative?'Non conforme · charge supérieure à la limite':
    !positive(span)?'À vérifier · portée à renseigner':!defined.length?'À vérifier · aucun cas chargé compatible':
    !tableRows.length?(data.material==='aluminium'?'Aluminium · tableau spécifique à fournir':data.basis==='elu'?'ELU · valeurs de calcul à fournir':'À vérifier · tableau adapté à importer'):
    results.some(r=>r.status==='wrongLoad')?'À vérifier · nature de charge hors du tableau':
    results.some(r=>r.status==='untabled')?'À vérifier · portée ou sens de charge absent du tableau':
    !complete?'À vérifier · cas incomplet':
    positive(limit)&&!positive(u)?'À vérifier · valeur U du parement inconnue':
    indicative?(failure?'Charge ELU supérieure à la valeur admissible Montana · comparaison indicative':'OK en prédimensionnement · résistance ELU à justifier'):
    'Utilisable selon le tableau · appuis et fixations à contrôler';
   const ok=status.startsWith('Utilisable');
   const withinTable=complete && results.length===defined.length && results.every(r=>r.status==='pass') && (!positive(limit)||positive(u)&&u<=limit);
   const rowClass=thermalFail||failure?'sandwich-fail':withinTable?'sandwich-pass':'';
   const governing=results.reduce((best,r,i)=>{
    if(!positive(r.capacity))return best;
    const ratio=Math.abs(defined[i].load)/r.capacity;
    return !best||ratio>best.ratio?{capacity:r.capacity,ratio}:best;
   },null);
   const detail=results.some(r=>positive(r.capacity))?'<details><summary>'+tr('Comparer les charges')+'</summary><ul>'+
    results.map((r,i)=>positive(r.capacity)?'<li>'+esc(defined[i].name)+' · '+fmt(Math.abs(defined[i].load))+' / '+fmt(r.capacity)+' kN/m²</li>':'').join('')+'</ul></details>':'';
   const bearingRows=results.filter((r,i)=>r.row&&(!builtIn||defined[i].load>0));
   return {ok,rowClass,cells:[esc(panel.id),fmt(u,3),fmt(governing?.capacity),fmt(max(bearingRows.map(r=>r.row.end).filter(positive))),
    fmt(max(bearingRows.map(r=>r.row.middle).filter(positive))),
    governing?fmt(governing.ratio*100,1)+' %':'–',tr(status)+detail,source]};
  }).filter(Boolean).sort((a,b)=>Number(b.ok)-Number(a.ok));
 }
 function resultMarkup(){
  const span=number(data.span),limit=number(data.targetU),loads=caseLoads(),rows=resistanceRows();
  const note=data.material==='aluminium'?'Les tableaux Montana téléchargés concernent les parements acier. Une table propre au parement aluminium peut être saisie ci-dessous.':data.basis==='elu'?'Le rapport compare la charge ELU à la charge admissible Montana pour la portée et le nombre de travées saisis. Cette lecture est indicative. Si tu renseignes un tableau de résistances de calcul ELU, le contrôle utilise ces résistances.':data.basis==='published'?'Les tables Montana donnent des charges réparties admissibles, poids du panneau inclus. Vérifie les hypothèses de charge et les largeurs d’appui indiquées. La fixation doit être contrôlée séparément.':'';
  return (note?'<p>'+tr(note)+'</p>':'')+'<p>'+tr(data.material==='steel'?'Parements acier':'Parements aluminium')+' · '+tr(({single:'1 travée',double:'2 travées égales',triple:'3 travées égales'})[data.layout])+' · '+tr('Entraxe des appuis (m)')+' '+fmt(span)+' · '+tr('Valeur U maximale exigée (W/m²K)')+' '+fmt(limit,3)+'</p>'+
   table(['Cas de charge','État','Charge (kN/m²)','Base de comparaison du tableau'],loads.map(c=>[esc(c.name),esc(c.state),fmt(c.load),tr(c.compatible?'Compatible':'Base du cas incompatible')]))+
   (rows.length?table(['Profil Montana','U (W/m²K)','Charge tabulée du cas déterminant (kN/m²)','EAL min. (mm)','ZAL min. (mm)','Charge / valeur tabulée','Résultat','Source'],rows.map(r=>r.cells),rows.map(r=>r.rowClass)):'<p>'+tr('Aucune référence de ce parement.')+'</p>');
 }
 function render(){
  const back=host.ownerDocument.querySelector("[data-sandwich-back]");
  if(back){back.hidden=!data;back.onclick=()=>{data=null;render();};}
  if(!data){
   host.innerHTML='<section class="panel"><div class="row between"><h2>'+tr('Zones en panneaux sandwich')+'</h2>'+
    '<button type="button" class="primary" data-s-action="new-zone">'+tr('Nouvelle zone en panneaux sandwich')+'</button></div>'+
    (records.length?'<ul class="list">'+records.map(r=>'<li class="row between"><div><strong>'+
     esc([r.zoneNumber,r.zoneName||r.name].filter(Boolean).join(' · ')||'Zone sans nom')+'</strong><span class="muted">'+
     esc([r.facade,r.surface?fmt(number(r.surface))+' m²':'',r.orientation,r.studyDate].filter(Boolean).join(' · '))+'</span></div>'+
     '<div class="row"><button type="button" data-s-open="'+esc(r.id)+'">Ouvrir</button><div data-calculation-versions="'+esc(r.id)+'"></div></div></li>').join('')+'</ul>':'<p>Aucune zone enregistrée.</p>')+'</section>';
   for(const container of host.querySelectorAll('[data-calculation-versions]')){
    bindCalculationVersions(host,{container,read:()=>records.find(item=>item.id===container.dataset.calculationVersions),
     refresh:render,write:next=>{
      const index=records.findIndex(item=>item.id===next.id);
      const previous=records[index];records[index]=next;
      try{save();}catch(error){records[index]=previous;throw error;}
     }});
   }
   return;
  }
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><button type="button" class="facade-sidebar-title sandwich-sidebar-title" data-s-action="zones">Panneaux sandwich<span>Toutes les zones</span></button><nav aria-label="'+tr('Étapes du panneau sandwich')+'">'+
   steps.map((name,i)=>'<button type="button" data-s-tab="'+i+'"'+(tab===i?' aria-current="step"':'')+'>'+tr(name)+'</button>').join('')+
   '</nav></aside><div class="facade-content"><section class="panel sandwich-panel"><h2>'+tr(steps[tab])+'</h2>'+sectionBody[tab]()+'</section></div></div>';
 }
 host.onsubmit=event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  const error=savePlausibility(review(),event.target);
  if(error)event.target.querySelector('[role=status]').textContent=error;
  else render();
 };
 host.oninput=event=>{
  const input=event.target;
  if(input.hasAttribute('data-sandwich-filter')){
   host.querySelector('[data-sandwich-catalog]').innerHTML=catalogue(input.value.trim());
   return;
  }
  if(input.matches('input[data-s],textarea[data-s],input[data-factor],input[data-case-name]'))host.onchange(event);
 };
 function toggleAction(action){
  if(!action)return;
  if(data.actions.some(a=>a.id===action.id))removeAction(action.id);
  else data.actions.push({...action});
  save();render();
 }
 function removeAction(actionId){
  data.actions=data.actions.filter(a=>a.id!==actionId);
  for(const c of data.cases){
   if(c.leading===actionId)c.leading='';
   delete c.terms[actionId];
  }
 }
 host.onchange=event=>{
  const input=event.target,key=input.dataset.s;
  if(input.name==='orientation'){
   data.orientation=[...host.querySelectorAll('input[name=orientation]:checked')].map(field=>field.value).join(', ');
   save();return;
  }
  if(input.dataset.siaAction){toggleAction(importedActions.find(a=>a.id===input.dataset.siaAction));return;}
  const caseRow=input.closest('[data-case]');
  if(caseRow){
   const c=data.cases.find(item=>item.id===caseRow.dataset.case);
   if(input.hasAttribute('data-case-name'))c.name=input.value;
   if(input.hasAttribute('data-case-state')){c.state=input.value;if(!validModes(c.state).includes(c.siaMode))c.siaMode='manual';}
   if(input.hasAttribute('data-case-leading'))c.leading=input.value;
   if(input.hasAttribute('data-sia-mode'))c.siaMode=input.value;
   if(input.hasAttribute('data-sia-favourable'))c.favourable=input.checked;
   if(input.hasAttribute('data-factor'))c.terms[input.dataset.factor]=input.value;
   save();
   if(!input.hasAttribute('data-factor')&&!input.hasAttribute('data-case-name'))render();
   return;
  }
  if(!key)return;
  const action=input.closest('[data-action]');
  if(key==='tableRows'||key==='tableSource'){
   const item=data.tables[tableKey(chosen())]??={};
   item[key==='tableRows'?'rows':'source']=input.value;
   save();host.querySelector('[data-sandwich-result]').innerHTML=resultMarkup();return;
  }
  const target=action?data.actions.find(a=>a.id===action.dataset.action):data;
  target[key]=input.value;
  if(['panelKind','material'].includes(key)&&chosen())data.panel=chosen().id;
  save();
  if(['panelKind','panel','layout','material','basis','bearings'].includes(key))render();
 };
 host.onclick=event=>{
  const control=event.target.closest('button');
  if(!control)return;
  if(control.dataset.sOpen){data=records.find(r=>r.id===control.dataset.sOpen);tab=0;render();return;}
  if(control.dataset.sAction==='new-zone'){data=defaultData();records.push(data);tab=0;save();render();return;}
  if(control.dataset.sAction==='zones'){data=null;render();return;}
  if(!data)return;
  if(control.dataset.sTab!=null){tab=Number(control.dataset.sTab);render();return;}
  if(control.dataset.wind){toggleAction(importedActions.find(a=>a.id===control.dataset.wind));return;}
  if(control.hasAttribute('data-add-case')){
   data.cases.push(newLoadCase(data.cases,control.dataset.addCase,id()));save();render();return;
  }
  if(control.dataset.deleteCase){data.cases=data.cases.filter(c=>c.id!==control.dataset.deleteCase);save();render();return;}
  if(control.dataset.factorPreset){
   const c=data.cases.find(row=>row.id===control.closest('[data-case]').dataset.case);
   const action=data.actions.find(a=>a.id===control.dataset.factorPreset),factor=factorFor(action,c);
   if(factor!=null)c.terms[action.id]=String(factor);
   save();render();return;
  }
  switch(control.dataset.sAction){
   case 'add-action':data.actions.push({id:id(),manual:true,name:'Action '+(data.actions.length+1),family:'Vent',value:''});break;
   case 'remove-action':removeAction(control.closest('[data-action]').dataset.action);break;
   case 'print':{const context=review(),validation=validationFor(context);if(!validation)return;printReport(project??{},data.name||'Panneaux sandwich',
    '<h2>'+tr('Informations générales')+'</h2>'+table(['Champ','Valeur'],[['Utilisation des panneaux',data.panelKind==='wall'?tr('Mur'):tr('Toiture')],['Numéro de zone',data.zoneNumber],['Nom de la zone',data.zoneName],['Surface de la zone (m²)',fmt(number(data.surface))],['Façade / niveau',data.facade],['Orientations',data.orientation],['Date de l’étude',data.studyDate]].map(([label,value])=>[tr(label),esc(value)]))+
    '<h2>'+tr('Charges selon SIA')+'</h2>'+table(['Action','Famille SIA','Charge caractéristique signée (kN/m²)'],data.actions.map(a=>[esc(a.name),tr(a.family),fmt(number(a.value))]))+
    '<h2>'+tr('Cas de charge selon SIA')+'</h2>'+table(['Cas de charge','Combinaison SIA','Charge (kN/m²)'],data.cases.map(c=>[esc(c.name),tr(modes[c.siaMode]),fmt(caseValue(c))]))+
    '<h2>'+tr('Résistance des panneaux')+'</h2>'+resultMarkup(),{record:data,archive:control.hasAttribute('data-archive-report')?{button:control,context,validation}:null});return;}
   default:return;
  }
  save();render();
 };
 render();
}
