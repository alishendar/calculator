
import {esc,fmt,geometryView,printReport,table} from './facade-report.mjs';
import {facadeModel} from './facade-model.mjs';
import {annexMarkup,mountAnnexes} from './plan-annexes.mjs';

const supported=new Set(['Panneau de façade','Verrière']);
const number=value=>value==null||String(value).trim()===''?NaN:Number(value);
const title=e=>[e.name,e.elementName].filter(Boolean).join(' · ');
const options=(items,selected)=>items.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
const detailFields=[
 ['name','Nom du détail','text'],['source','Logiciel / référence','text'],
 ['ti','Température intérieure (°C)'],['te','Température extérieure (°C)'],
 ['tsi','Température intérieure minimale de surface (°C)'],['limit','fRsi minimal exigé'],
 ['psi','ψ de la liaison (W/(m·K))'],['chi','χ du point singulier (W/K)']
];
const field=(name,label,value,type='number')=>'<label class="field">'+esc(label)+'<input name="'+name+'" type="'+type+'"'+
 (type==='number'?' step="any"':'')+' value="'+esc(value)+'"></label>';

function fillingU(fill){
 const declared=number(fill?.performances?.values?.ug??fill?.performances?.values?.up??fill?.uValue);
 if(declared>0)return {value:declared,source:fill.performances?.source||'Bibliothèque du projet'};
 if(!fill?.layers?.length)return {};
 const {rsi,rse}=fill.climate??{};
 const resistance=fill.layers.map(layer=>number(layer.r)>0?number(layer.r):number(layer.mm)/1000/number(layer.lambda));
 if(![rsi,rse].every(v=>Number.isFinite(v)&&v>=0)||!resistance.every(v=>Number.isFinite(v)&&v>0))return {};
 return {value:1/(rsi+rse+resistance.reduce((sum,v)=>sum+v,0)),source:'Composition de la bibliothèque · couches et résistances superficielles'};
}

function geometry(project,element){
 const view=geometryView(project,element);
 const facade=view.read.snapshot().facade;
 const model=facadeModel(facade);
 const rows=model.cells.flatMap(cell=>{
  const fill=project.fills.find(ref=>ref.id===cell.fill.ref);
  return [
   {id:'fill:'+cell.id,label:'R'+cell.index+' · '+(fill?.name??'Remplissage'),kind:'fill',area:cell.visibleArea,...fillingU(fill)},
   {id:'edge:'+cell.id,label:'R'+cell.index+' · Jonction au pourtour',kind:'edge',length:2*(cell.width+cell.height)}
  ];
 });
 for(const member of model.components){
  const profile=[...model.posts,...model.beams].find(m=>m.id===member.id);
  const ref=project.profiles.find(item=>item.id===profile?.ref);
  if(member.length>0)rows.push({id:'member:'+member.type+':'+member.id,label:member.tag+' · '+(ref?.name??member.name),
   kind:'member',area:member.face*member.length,length:member.length});
 }
 const diagram=view.form.querySelector('[data-facade-drawing]')?.outerHTML??'';
 return {rows,area:model.area,issues:model.issues,diagram};
}

export function thermalBalance(rows,inputs,area){
 const results=rows.map(row=>{
  const input=inputs[row.id]??{};
  const mode=row.kind==='fill'?'u':input.mode;
  const value=number(input.value??row.value);
  const quantity=mode==='u'?row.area:row.length;
  const term=mode==='included'&&row.kind==='edge'?0:
   (mode==='u'&&value>0||mode==='psi'&&Number.isFinite(value))&&quantity>0?value*quantity:NaN;
  return {...row,mode,quantity,value,term,source:input.source||row.source||''};
 });
 const total=results.reduce((sum,row)=>sum+row.term,0);
 return {rows:results,u:area>0&&results.length&&total>0?total/area:NaN};
}

export function coldPoint(detail){
 const [ti,te,tsi,limit]=['ti','te','tsi','limit'].map(key=>number(detail[key]));
 const factor=ti>te&&Number.isFinite(tsi)?(tsi-te)/(ti-te):NaN;
 return {factor,status:!Number.isFinite(factor)||!Number.isFinite(limit)||limit<0||limit>1?'À compléter':
  factor>=limit?'Seuil satisfait':'Sous le seuil'};
}

const methods={
 fill:[['u','U · par surface']],
 member:[['','Choisir'],['u','Uf · par surface'],['psi','ψ équivalent du profil · par longueur']],
 edge:[['','Choisir'],['psi','ψ de jonction · par longueur'],['included','Déjà inclus dans un coefficient saisi']]
};
const assumptions='Bilan sur la surface projetée. Les profils sont métrés hors recouvrements aux intersections. Le ψ équivalent d’un profil doit correspondre au métré de cette étude. Pour chaque pourtour, indiquez un ψ moyen justifié ou précisez qu’il est déjà inclus. Les ψ et χ des détails thermiques restent documentaires.';

export function mountThermal(host,project){
 const elements=project.elements.filter(e=>supported.has(e.kind));
 if(!elements.length){host.innerHTML='<section class="panel"><p>Ajoute un panneau de façade ou une verrière dans la géométrie du projet.</p><a href="#geometrie">Ouvrir la géométrie</a></section>';return;}
 const storage='sottas-thermal:'+project.id;
 let records={};
 try{records=JSON.parse(localStorage.getItem(storage)??'{}')??{};}catch{}
 const element=elements.find(e=>encodeURIComponent(e.id)===location.hash.split('/')[1]);
 const g=element?geometry(project,element):null;
 let tab=0;
 const tabs=['Élément et géométrie','Valeur U de l’élément','Ponts thermiques et points froids','Résultats et rapport','Plans et annexes'];
 const study=()=>records[element.id]??={values:{},details:[]};
 const persist=()=>{
  try{localStorage.setItem(storage,JSON.stringify(records));return true;}
  catch{host.querySelector('[data-thermal-status]').textContent='Impossible d’enregistrer cette étude dans le navigateur.';return false;}
 };
 const annexKey=()=>'thermique:'+element.id;
 const metric=(row,mode)=>mode==='included'?'—':mode==='u'?fmt(row.area,3)+' m²':mode==='psi'?fmt(row.length,3)+' m':'—';
 const detailResults=details=>table(['Détail','Référence','Ti / Te / Tsi (°C)','ψ (W/(m·K))','χ (W/K)','fRsi','Seuil','Résultat'],
  details.map(d=>{const result=coldPoint(d);return [d.name||'Détail',d.source,[d.ti,d.te,d.tsi].map(v=>fmt(number(v),2)).join(' / '),
   fmt(number(d.psi),3),fmt(number(d.chi),3),fmt(result.factor,3),fmt(number(d.limit),3),result.status];}));
 function results(g){
  const balance=thermalBalance(g.rows,study().values,g.issues.length?NaN:g.area);
  return '<p><strong>U global · '+(Number.isFinite(balance.u)?fmt(balance.u,3)+' W/(m²·K)':'À compléter')+'</strong> · Surface de référence '+fmt(g.area,3)+' m²</p>'+
   (g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+
   table(['Repère','Métré','Coefficient','Contribution (W/K)','Source / justification'],balance.rows.map(row=>[
    row.label,metric(row,row.mode),row.mode==='included'?'Inclus':fmt(row.value,4),fmt(row.term,4),row.source]))+
   '<h3>Ponts thermiques et points froids</h3>'+detailResults(study().details);
 }
 function render(){
  if(!element){
   host.innerHTML='<section class="panel"><h2>Éléments du projet</h2><ul class="list">'+elements.map(e=>'<li class="row between"><div><strong>'+esc(title(e))+
    '</strong><span class="muted">'+esc(e.kind)+(records[e.id]?' · Étude enregistrée':'')+'</span></div><a href="#physique-batiment/'+encodeURIComponent(e.id)+'">Ouvrir</a></li>').join('')+'</ul></section>';
   return;
  }
  const data=study();
  let content='';
  if(tab===0)content='<p>Surface projetée · '+fmt(g.area,3)+' m²</p>'+
   (g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+'<div class="thermal-geometry">'+g.diagram+'</div>';
  if(tab===1)content='<p>'+assumptions+'</p>'+(g.issues.length?'<p>'+esc(g.issues.join(' '))+'</p>':'')+
   '<div class="report-table"><table><thead><tr><th>Contribution</th><th>Mode</th><th>Métré</th><th>Coefficient</th><th>Source / justification</th></tr></thead><tbody>'+
   g.rows.map(row=>{
    const input=data.values[row.id]??{},mode=row.kind==='fill'?'u':input.mode??'';
    const coefficient=mode==='psi'?'ψ (W/(m·K))':'U (W/(m²·K))';
    return '<tr data-thermal-row="'+esc(row.id)+'"><th scope="row">'+esc(row.label)+'</th><td><select name="mode" aria-label="Mode · '+esc(row.label)+'"'+(row.kind==='fill'?' disabled':'')+'>'+options(methods[row.kind],mode)+
     '</select></td><td>'+metric(row,mode)+'</td><td>'+(mode&&mode!=='included'?field('value',coefficient,input.value??row.value):'—')+
     '</td><td>'+field('source','Référence',input.source??row.source,'text')+'</td></tr>';
   }).join('')+'</tbody></table></div><div data-thermal-results>'+results(g)+'</div>';
  if(tab===2)content='<p>Saisis les résultats de la simulation et le seuil de ta fiche. Ajoute le rapport ou la coupe dans Plans et annexes.</p>'+
   data.details.map((d,i)=>'<fieldset data-thermal-detail="'+i+'"><legend>'+esc(d.name||'Détail '+(i+1))+'</legend><div class="form-grid">'+
    detailFields.map(([name,label,type])=>field(name,label,d[name],type)).join('')+'</div><p data-cold-result></p><button type="button" data-thermal-remove="'+i+'">Retirer le détail</button></fieldset>').join('')+
   '<button type="button" data-thermal-add>Ajouter un détail</button>';
  if(tab===3)content=results(g)+'<button type="button" class="primary" data-thermal-print>Imprimer le rapport</button>';
  if(tab===4)content='<div data-thermal-annex></div>';
  host.innerHTML='<p><a href="#physique-batiment">Tous les éléments</a> · <strong>'+esc(title(element))+'</strong></p>'+
   '<div class="technical-workspace thermal-workspace"><nav aria-label="Étude thermique">'+tabs.map((name,i)=>
    '<button type="button" data-thermal-tab="'+i+'"'+(i===tab?' aria-current="page"':'')+'>'+name+'</button>').join('')+
   '</nav><section class="panel"><h2>'+tabs[tab]+'</h2>'+content+'<p data-thermal-status role="status"></p></section></div>';
  updateDetails();
  const annex=host.querySelector('[data-thermal-annex]');
  if(annex)mountAnnexes(annex,project.id,annexKey()).catch(error=>{annex.textContent=error.message;});
 }
 function updateDetails(){
  host.querySelectorAll('[data-thermal-detail]').forEach(panel=>{
   const result=coldPoint(study().details[Number(panel.dataset.thermalDetail)]);
   panel.querySelector('[data-cold-result]').textContent='fRsi '+fmt(result.factor,3)+' · '+result.status;
  });
 }
 host.oninput=event=>{
  const input=event.target,row=input.closest('[data-thermal-row]'),detail=input.closest('[data-thermal-detail]');
  if(row){
   const item=study().values[row.dataset.thermalRow]??={};
   if(input.name==='mode'&&item.mode!==input.value){delete item.value;delete item.source;}
   item[input.name]=input.value;
   persist();
   if(input.name==='mode')render();
   else host.querySelector('[data-thermal-results]').innerHTML=results(g);
  }else if(detail){
   study().details[Number(detail.dataset.thermalDetail)][input.name]=input.value;
   persist();
   updateDetails();
  }
 };
 host.onclick=async event=>{
  const button=event.target.closest('button');
  if(!button||!element)return;
  if(button.dataset.thermalTab!=null){tab=Number(button.dataset.thermalTab);render();}
  if(button.hasAttribute('data-thermal-add')){study().details.push({});persist();render();}
  if(button.dataset.thermalRemove!=null){study().details.splice(Number(button.dataset.thermalRemove),1);persist();render();}
  if(button.hasAttribute('data-thermal-print')){
   button.disabled=true;
   try{
    const annex=await annexMarkup(project.id,annexKey());
    printReport(project,'Étude thermique · '+title(element),'<h2>Élément et géométrie</h2>'+g.diagram+
     '<h2>Calcul thermique</h2><p>'+assumptions+'</p>'+results(g)+annex,{record:element});
   }catch(error){const status=host.querySelector('[data-thermal-status]');if(status)status.textContent=error.message;}
   finally{button.disabled=false;}
  }
 };
 render();
}

