import {drawingWheel} from './metre-calage.mjs';
import {mountSituation} from './metre-situation.mjs';
export function mountFloors(editor,{views,save,esc,fmt,downloadCSV,importPage,refresh,forPages}){
 const title='Contrôle des métrés NEW';
 if(editor.getRootNode()===document){document.title=title;document.querySelector('header h1').textContent=title;}
 const tabs=document.createElement('nav'),panel=document.createElement('main');
 tabs.className='metre-tool-nav';tabs.setAttribute('aria-label','Étapes du contrôle des métrés');
 tabs.innerHTML='<button type="button">Documents et relevés</button><button type="button">Étages et façades</button>';
 editor.before(tabs);editor.after(panel);panel.hidden=true;
 const [documents,floors]=tabs.children;
 const terrain=document.createElement('button'),situation=document.createElement('main');
 terrain.textContent='Situation du bâtiment';tabs.prepend(terrain);panel.after(situation);
 const layout=document.createElement('div'),content=document.createElement('div');
 layout.className='metre-tool-layout';tabs.before(layout);layout.append(tabs,content);content.append(editor,panel,situation);
 const drawSituation=mountSituation(situation,{views,save,esc,fmt,importPage,forPages,startZone:(p,f)=>{
  changeTab(true);openPlan(p.id);draft=blank(p);
  Object.assign(draft,{floor:p.floorLabel||'RDC',name:f.name,elevation:f.elevation,planPoints:structuredClone(f.ends)});
  render();
 }});
 const find=id=>views().find(v=>v.id===id);
 const urls=new Map();
 const crop=drawingWheel(panel,'[data-board]');
 let planId='',draft,first={},message='';
 function blank(plan){
  first={};message='';
  const previous=plan?.zones?.at(-1);
  return {id:crypto.randomUUID(),floor:previous?.floor||plan?.floorLabel||plan?.name||'',name:'',section:previous?.section||'',elevation:previous?.elevation||'',opening:0};
 }
 function openPlan(id){
  planId=id;const plan=find(id);
  draft=plan?.zones?.length?structuredClone(plan.zones[0]):blank(plan);first={};message='';
 }
 function changeTab(show){
  situation.hidden=true;terrain.setAttribute('aria-pressed','false');
  panel.hidden=!show;editor.hidden=show;
  documents.setAttribute('aria-pressed',String(!show));floors.setAttribute('aria-pressed',String(show));
  if(show){openPlan(find(planId)?.id||views().find(v=>v.zones?.length)?.id||views()[0]?.id);render();}
 }
 documents.onclick=()=>{refresh();changeTab(false);};floors.onclick=()=>changeTab(true);
 terrain.onclick=()=>{
  editor.hidden=true;panel.hidden=true;situation.hidden=false;
  documents.setAttribute('aria-pressed','false');floors.setAttribute('aria-pressed','false');
  terrain.setAttribute('aria-pressed','true');drawSituation();
 };
 terrain.click();
 function measures(plan,z){
  const cut=find(z.section);
  const length=plan?.scale>0&&z.planPoints?Math.hypot(z.planPoints[1][0]-z.planPoints[0][0],z.planPoints[1][1]-z.planPoints[0][1])*plan.scale:null;
  const height=cut?.scale>0&&z.sectionPoints?Math.abs(z.sectionPoints[1][1]-z.sectionPoints[0][1])*cut.scale:null;
  const gross=length&&height?length*height:null;
  let opening=z.opening;
  if(z.fromDrawing){
   const elevation=find(z.elevation);
   opening=null;
   if(elevation?.scale>0&&z.elevationPoints){
    const [[x,y],[u,w]]=z.elevationPoints;
    let pixels=0;
    for(const shape of elevation.shapes.filter(s=>s.subtract)){
     for(const [line,left,right] of shape.rows){
      const dy=Math.max(0,Math.min(line+1,Math.max(y,w))-Math.max(line,Math.min(y,w)));
      pixels+=dy*Math.max(0,Math.min(right,Math.max(x,u))-Math.max(left,Math.min(x,u)));
     }
    }
    opening=pixels*elevation.scale**2;
   }
  }
  return [length,height,gross,opening,gross!=null&&opening!=null?gross-opening:null];
 }
 function select(label,key,value){
  return '<label>'+label+'<select data-field="'+key+'"><option value="">Choisir un document</option>'+views().map(v=>'<option value="'+esc(v.id)+'" '+(v.id===value?'selected':'')+'>'+esc([v.building,v.floorLabel||v.facadeLabel,v.name].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>';
 }
 function overlay(kind,points,id,active,v){
  if(!points)return '';
  const [[x,y],[u,w]]=points;
  const color=active?'#ba1837':'#146e78',attr=id?' data-zone="'+esc(id)+'"':'';
  if(kind==='elevation')return '<rect x="'+Math.min(x,u)+'" y="'+Math.min(y,w)+'" width="'+Math.abs(u-x)+'" height="'+Math.abs(w-y)+'" stroke="'+color+'" fill="'+color+'" fill-opacity=".18" vector-effect="non-scaling-stroke"/>';
  const dx=u-x,dy=w-y,len=Math.hypot(dx,dy)||1,size=v.width*.035,mx=(x+u)/2,my=(y+w)/2;
  const ax=mx+dy/len*size,ay=my-dx/len*size;
  return '<g'+attr+' fill="'+color+'" stroke="'+color+'"><line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+w+'" stroke-width="5" vector-effect="non-scaling-stroke"/>'+
   (kind==='plan'?'<path d="M'+mx+' '+my+' L'+ax+' '+ay+'" stroke-width="2" vector-effect="non-scaling-stroke"/><polygon points="'+ax+','+ay+' '+(ax-dy/len*size*.35+dx/len*size*.18)+','+(ay+dx/len*size*.35+dy/len*size*.18)+' '+(ax-dy/len*size*.35-dx/len*size*.18)+','+(ay+dx/len*size*.35-dy/len*size*.18)+'"/>':'')+'</g>';
 }
 function board(kind,label,v){
  if(!v)return '';
  if(!urls.has(v.id))urls.set(v.id,URL.createObjectURL(v.blob));
  const others=kind==='plan'?(v.zones||[]).filter(z=>z.id!==draft.id).map(z=>overlay(kind,z.planPoints,z.id,false,v)).join(''):'';
  const point=first[kind];
  return '<section><h3>'+label+' · '+esc(v.name)+'</h3><svg style="width:100%;display:block;background:white;cursor:crosshair" data-board="'+kind+'" data-crop="'+esc(kind+v.id)+'" viewBox="'+crop(v,kind+v.id)+'"><image href="'+urls.get(v.id)+'" width="'+v.width+'" height="'+v.height+'"/>'+others+overlay(kind,draft[kind+'Points'],null,true,v)+(point?'<circle cx="'+point[0]+'" cy="'+point[1]+'" r="'+v.width/130+'" fill="#ba1837"/>':'')+'</svg></section>';
 }
 function render(){
  const plan=find(planId),cut=find(draft.section),elev=find(draft.elevation);
  const cell=n=>n==null?'—':fmt(n);
  const list=views().flatMap(v=>(v.zones||[]).map(z=>({v,z})));
  panel.innerHTML='<section class="metre-card"><h2>Tronçons de façade par étage</h2><p>Importe les documents dans « Documents et relevés » et étalonne le plan et la coupe avec une cote connue.</p><div class="metre-controls">'+
   select('Plan d’étage','plan',planId)+'<label>Étage<input data-field="floor" value="'+esc(draft.floor)+'"></label>'+select('Coupe de référence','section',draft.section)+select('Élévation','elevation',draft.elevation)+'</div>'+
   (plan?'<div class="metre-controls"><label>Façade · tronçon<input data-field="name" value="'+esc(draft.name)+'" placeholder="Cour · A–B"></label><label><input type="checkbox" data-field="fromDrawing" '+(draft.fromDrawing?'checked':'')+'> Déductions relevées sur l’élévation</label><label>Ouvertures à déduire (m²)<input data-field="opening" type="number" min="0" step="any" value="'+draft.opening+'" '+(draft.fromDrawing?'disabled':'')+'></label><button data-do="new">Nouveau tronçon</button><button data-do="reverse" '+(!draft.planPoints?'disabled':'')+'>Inverser le sens de vue</button></div><p>Sur le plan, clique les deux extrémités du tronçon dans l’ordre gauche–droite de l’élévation. Sur l’élévation, clique deux coins opposés de la zone. Sur la coupe, clique le niveau bas puis le niveau haut.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px">'+board('plan','Plan',plan)+board('elevation','Élévation',elev)+'</div>'+board('section','Coupe',cut)+'<button data-do="save">Enregistrer le tronçon</button>':'')+'<p role="status">'+esc(message)+'</p></section>'+
   '<section class="metre-card"><h2>Métré par tronçon</h2><div class="metre-table"><table><thead><tr>'+['Étage','Façade · tronçon','Longueur (m)','Hauteur (m)','Brut (m²)','Ouvertures (m²)','Net (m²)',''].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+
   list.map(({v,z})=>'<tr><td>'+esc(z.floor)+'</td><td><button data-zone="'+esc(z.id)+'">'+esc(z.name)+'</button></td>'+measures(v,z).map(n=>'<td>'+cell(n)+'</td>').join('')+'<td><button data-remove="'+esc(z.id)+'">Retirer</button></td></tr>').join('')+'</tbody></table></div><button data-do="export">Exporter le métré (CSV)</button></section>';
 }
 panel.oninput=e=>{
  const key=e.target.dataset.field;
  if(['floor','name','opening'].includes(key))draft[key]=key==='opening'?e.target.valueAsNumber:e.target.value;
 };
 panel.onchange=e=>{
  const key=e.target.dataset.field;
  if(key==='fromDrawing')draft.fromDrawing=e.target.checked;
  else if(key==='plan')openPlan(e.target.value);
  else if(['elevation','section'].includes(key)){draft[key]=e.target.value;delete draft[key+'Points'];delete first[key];}
  else return;
  render();
 };
 panel.onclick=async e=>{
  const plan=find(planId),action=e.target.closest('[data-do]')?.dataset.do;
  const row=e.target.closest('[data-zone],[data-remove]');
  if(action==='export'){downloadCSV(views(),csvRows());return;}
  if(row){
   const id=row.dataset.zone||row.dataset.remove,v=views().find(v=>v.zones?.some(z=>z.id===id));
   if(!v)return;
   if(row.dataset.remove){
    if(!confirm('Retirer ce tronçon du métré ?'))return;
    try{await save({...v,zones:v.zones.filter(z=>z.id!==id)});}catch{message='Suppression impossible.';render();return;}
    openPlan(v.id);
   }else{planId=v.id;draft=structuredClone(v.zones.find(z=>z.id===id));first={};message='';}
  }else if(action==='new'){draft=blank(plan);}
  else if(action==='reverse'){draft.planPoints.reverse();}
  else if(action==='save'){
   const [length,height,gross,opening]=measures(plan,draft);
   if(!draft.name.trim()||!draft.floor.trim())message='Renseigne l’étage et le nom du tronçon.';
   else if(!length||!height||!draft.elevationPoints)message='Étalonne le plan et la coupe puis place les deux repères sur chacun des trois documents.';
   else if(!Number.isFinite(opening)||opening<0||opening>gross)message='Vérifie l’échelle de l’élévation et la surface des ouvertures.';
   else{
    const zones=[...(plan.zones||[])],index=zones.findIndex(z=>z.id===draft.id);
    zones[index<0?zones.length:index]=structuredClone(draft);
    panel.inert=true;
    try{await save({...plan,zones});message='Tronçon enregistré.';}catch{message='Enregistrement impossible.';}finally{panel.inert=false;}
   }
  }else{
   const svg=e.target.closest('[data-board]');if(!svg)return;
   const kind=svg.dataset.board,p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()),point=[p.x,p.y];
   if(!first[kind]){first[kind]=point;message='Place le second repère.';}
   else{
    const a=first[kind];
    if((kind==='elevation'&&(a[0]===p.x||a[1]===p.y))||(kind==='section'&&a[1]===p.y)||(a[0]===p.x&&a[1]===p.y)){message='Choisis un second repère distinct.';}
    else{draft[kind+'Points']=[a,point];delete first[kind];message='Repères placés.';}
   }
  }
  render();
 };
 function csvRows(){
  const rows=[[],['Bâtiment','Étage','Plan','Coupe','Élévation','Tronçon','Longueur (m)','Hauteur (m)','Brut (m²)','Ouvertures (m²)','Net (m²)']];
  for(const plan of views())for(const z of plan.zones||[]){
   rows.push([plan.building,z.floor,plan.name,find(z.section)?.name,find(z.elevation)?.name,z.name,...measures(plan,z).map(n=>n==null?'':Number(n.toFixed(4)))]);
  }
  return rows;
 }
 return {csvRows};
}
