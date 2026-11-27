import {collectCutDemand,insulationGroups,planBars,planInsulation} from './cut-list-model.mjs';
import {esc,fmt,table,printReport,reportSection,cloneReportContent} from './facade-report.mjs';

const tabs=[['merchant','Profilés marchands'],['insulated','Profilés isolants'],['sottas','Profilés SOTTAS 50'],['glass','Verre'],['panels','Panneaux']];
const qty=items=>items.reduce((sum,item)=>sum+item.count,0);
const area=value=>fmt(value/1e6,3)+' m²';
const mm=value=>fmt(value,2)+' mm';
const sourceLabel=(source,mark)=>[source.label,mark].filter(Boolean).join(' · ');
const number=(key,label,value,min=1)=>'<label class="field">'+esc(label)+'<input type="number" data-cut-setting="'+esc(key)+'" min="'+min+'" step="any" value="'+esc(value)+'"></label>';
const details=(title,body)=>'<details class="cut-details"><summary>'+esc(title)+'</summary>'+body+'</details>';
const metric=(caption,value)=>'<div><dt>'+esc(caption)+'</dt><dd>'+esc(value)+'</dd></div>';
const color=index=>['#afccda','#bdd9bb','#efcfa4','#d3c5e2','#e8b6ba','#a9dad4'][index%6];

function consolidate(items,key){
 const rows=new Map();
 for(const item of items){
  const id=key(item);
  if(rows.has(id))rows.get(id).count+=item.count;
  else rows.set(id,{...item});
 }
 return [...rows.values()];
}
function groupedPlans(plans,key){
 return consolidate(plans.map(plan=>({plan,count:1})),item=>key(item.plan));
}
function plateDrawing(width,height,tiles,label){
 const stroke=Math.max(width,height)/280;
 return '<svg class="cut-sheet-svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(label)+'">'+
  '<rect width="'+width+'" height="'+height+'" fill="#f7f7f4" stroke="#3f525e" stroke-width="'+stroke+'"/>'+
  tiles.map((p,i)=>{
   const font=Math.min(p.w/4,p.h/2,Math.max(width,height)/23);
   return '<g><title>'+esc(p.label??p.code)+'</title><rect x="'+p.x+'" y="'+p.y+'" width="'+p.w+'" height="'+p.h+'" fill="'+color(p.color??i)+'" stroke="#3f525e" stroke-width="'+stroke+'"/>'+
    (font>=Math.max(width,height)/85?'<text x="'+(p.x+p.w/2)+'" y="'+(p.y+p.h/2)+'" dominant-baseline="central" text-anchor="middle" font-size="'+font+'" fill="#182d38">'+esc(p.code)+'</text>':'')+'</g>';
  }).join('')+'</svg>';
}

function cutLabel(piece){
 if(!piece.cut)return '—';
 const {ends,edges,kind}=piece.cut;
 const [start,end]=kind==='post'?['Bas','Haut']:['Gauche','Droite'];
 const sides=kind==='post'?['gauche','droite']:['bas','haut'];
 return start+' '+ends[0]+'° · '+end+' '+ends[1]+'°'+(ends.includes(45)?
  ' · Arêtes '+sides.map((label,i)=>label+' '+mm(edges[i])).join(' / '):'');
}

function barDrawing(bar,length,kerf){
 const legend=new Map();
 let cursor=0;
 const width=900,k=width/length;
 const blocks=bar.cuts.map(piece=>{
  const key=JSON.stringify([piece.source.id,piece.mark,piece.length]);
  if(!legend.has(key))legend.set(key,{piece,index:legend.size,count:0});
  const entry=legend.get(key);
  entry.count++;
  const x=cursor*k,w=piece.length*k;
  const end=cursor+piece.length;
  const blade=Math.min(Math.max(0,length-end),kerf)*k;
  cursor=end+blade/k;
  const tag='P'+(entry.index+1);
  const size=fmt(piece.length,2)+' mm';
  const label=w>=68?tag+' · '+size:w>=24?tag:'';
  return '<g><title>'+esc(tag+' · '+size+' · '+sourceLabel(piece.source,piece.mark))+'</title>'+
   '<rect x="'+x+'" y="8" width="'+w+'" height="30" fill="'+color(entry.index)+'" stroke="#2d4c5a" stroke-width="1"/>'+
   (blade>0?'<rect x="'+(x+w)+'" y="8" width="'+blade+'" height="30" fill="#a3182b"><title>Trait de scie</title></rect>':'')+
   (label?'<text x="'+(x+w/2)+'" y="24" text-anchor="middle" dominant-baseline="central" fill="#173342">'+esc(label)+'</text>':'')+'</g>';
 }).join('');
 const remaining=Math.max(0,length-cursor);
 return '<svg class="cut-bar-svg" viewBox="0 0 902 46" role="img" aria-label="'+esc('Barre de '+mm(length)+' avec '+bar.cuts.length+' pièces surlignées')+'">'+
  '<g transform="translate(1 0)"><rect x="0" y="8" width="900" height="30" fill="#e2e6e8" stroke="#2d4c5a"><title>Chute utile · '+esc(mm(remaining))+'</title></rect>'+
  '<g font-size="12" font-weight="700">'+blocks+'</g>'+
  (remaining*k>74?'<text x="'+((cursor+remaining/2)*k)+'" y="24" dominant-baseline="central" font-size="12" text-anchor="middle" fill="#394f5a">Chute</text>':'')+'</g></svg>'+
  '<ul class="cut-bar-legend">'+[...legend.values()].map(({piece,index,count})=>'<li><span class="cut-bar-key" style="background:'+color(index)+'" aria-hidden="true"></span>'+
   '<strong>P'+(index+1)+' · '+esc(mm(piece.length))+'</strong> · '+esc(sourceLabel(piece.source,piece.mark))+(count>1?' × '+count:'')+
   (piece.cut?' · '+esc(cutLabel(piece)):'')+'</li>').join('')+'</ul>';
}

function barPlans(patterns,length,kerf){
 return '<div class="cut-bar-patterns">'+patterns.map(({plan:bar,count},i)=>
  '<figure><figcaption><strong>Plan '+(i+1)+'</strong> · '+count+' '+(count===1?'barre':'barres identiques')+
  ' de '+esc(mm(length))+' · Chute utile par barre '+esc(mm(Math.max(0,bar.free-kerf)))+'</figcaption>'+
  barDrawing(bar,length,kerf)+'</figure>').join('')+'</div><p>Les traits de scie sont indiqués en rouge et inclus dans le taux de chute.</p>';
}

function barChapter(group,config){
 const items=consolidate(group.pieces,item=>JSON.stringify([item.length,item.source.id,item.mark]));
 const length=Number(config.profileLengths?.[group.id]??config.barLength);
 const plan=planBars(items,length,Number(config.kerf));
 const name=[group.profile.name,group.profile.sectionName!==group.profile.name?group.profile.sectionName:'',group.profile.material].filter(Boolean).join(' · ');
 const cuts=table(['Pièce','Longueur hors tout (mm)','Coupes aux extrémités','Quantité','Élément / marquise'],items.map(piece=>[
  piece.mark,fmt(piece.length,2),cutLabel(piece),piece.count,piece.source.label]));
 const setup='<section class="panel"><h3>'+esc(name)+'</h3>'+number('profile:'+group.id,'Longueur de la barre pour ce profilé (mm)',length);
 if(plan.error)return setup+'<p role="status">'+esc(plan.error)+'</p>'+cuts+'</section>';
 const patterns=groupedPlans(plan.bars,bar=>JSON.stringify(bar.cuts.map(piece=>[piece.length,piece.source.id,piece.mark])));
 const waste=plan.unplaced.length?'Commande partielle · '+qty(plan.unplaced)+' pièce(s) dépassent la longueur de barre.':'';
 return setup+(waste?'<p class="cut-warning">'+esc(waste)+'</p>':'')+
  '<dl class="cut-metrics">'+metric('Pièces à débiter',qty(items)-qty(plan.unplaced))+metric('Barres à commander',plan.bars.length)+
   metric('Taux de chute',fmt(plan.loss,2)+' %')+metric('Chutes et traits de scie',mm(plan.waste))+'</dl>'+
  '<h4>Liste de pièces</h4>'+cuts+
  (plan.unplaced.length?'<h4>Pièces hors format</h4>'+table(['Pièce','Longueur (mm)','Quantité','Origine'],plan.unplaced.map(p=>[p.mark,fmt(p.length,2),p.count,p.source.label])):'')+
  (patterns.length?details('Plan de débit par barre',barPlans(patterns,length,Number(config.kerf))):'')+'</section>';
}

function glassChapter(items){
 const rows=consolidate(items,item=>JSON.stringify([item.fill.id,item.width,item.height]));
 const assembly=fill=>[
  fill.glazing?.panes?.map((pane,i)=>[(i+1)+'.',pane.mm+' mm',pane.finish,pane.type==='Feuilleté'&&('+'+pane.second+' mm feuilleté')].filter(Boolean).join(' ')).join(' / '),
  fill.thickness&&'Épaisseur totale '+mm(Number(fill.thickness))
 ].filter(Boolean).join(' · ');
 return '<h3>Liste de commande des vitrages</h3>'+
  table(['Référence','Composition','Largeur × hauteur (mm)','Quantité','Surface totale'],rows.map(item=>[
   item.fill.name,assembly(item.fill),fmt(item.width,2)+' × '+fmt(item.height,2),item.count,area(item.width*item.height*item.count)]))+
  details('Origine de chaque vitrage',table(['Élément','Repère','Référence','Dimensions (mm)','Quantité'],items.map(item=>[
   item.source.label,item.mark,item.fill.name,fmt(item.width,2)+' × '+fmt(item.height,2),item.count])));
}

function panelChapter(group,config){
 const {sheetWidth:width,sheetHeight:height}=config;
 const result=planInsulation(group.panels,Number(width),Number(height));
 const title=group.name+(group.thickness?' · '+mm(Number(group.thickness)):'');
 const list=table(['Élément','Repère','Panneau','Largeur × hauteur (mm)','Quantité'],group.panels.map(item=>[
  item.source.label,item.mark,item.fill.name,fmt(item.width,2)+' × '+fmt(item.height,2),item.count]));
 const heading='<section class="panel"><h3>'+esc(title)+'</h3>';
 if(result.error)return heading+'<p role="status">'+esc(result.error)+'</p>'+list+'</section>';
 const panelColors=new Map(group.panels.map((panel,i)=>[panel.id,i]));
 const plans=result.layouts.map(({panel,tiles})=>{
  const title=sourceLabel(panel.source,panel.mark);
  return '<figure><figcaption><strong>'+esc(title)+'</strong> · '+panel.count+' panneau(x) · '+fmt(panel.width)+' × '+fmt(panel.height)+' mm</figcaption>'+
   plateDrawing(panel.width,panel.height,tiles.map((p,i)=>({...p,code:i+1,label:fmt(p.w,2)+' × '+fmt(p.h,2)+' mm'})),title)+
   table(['Découpe','Largeur × hauteur (mm)','X / Y (mm)'],tiles.map((p,i)=>[i+1,fmt(p.w,2)+' × '+fmt(p.h,2),fmt(p.x,2)+' / '+fmt(p.y,2)]))+'</figure>';
 }).join('');
 const patterns=groupedPlans(result.sheets,sheet=>JSON.stringify(sheet.cuts.map(c=>[c.sheetX,c.sheetY,c.sheetW,c.sheetH,c.panel.id,c.index])));
 const stocks=patterns.map(({plan,count},i)=>{
  const code=c=>c.index;
  return '<figure><figcaption><strong>Plan de coupe '+(i+1)+'</strong> · '+count+' plaque(s) identique(s)</figcaption>'+
   plateDrawing(Number(width),Number(height),plan.cuts.map(c=>({
    x:c.sheetX,y:c.sheetY,w:c.sheetW,h:c.sheetH,code:code(c),color:panelColors.get(c.panel.id),
    label:sourceLabel(c.panel.source,c.panel.mark)+' · Découpe '+c.index
   })), 'Plan de coupe '+(i+1))+
   table(['Panneau','Découpe','Sur plaque (mm)','Placement'],plan.cuts.map(c=>[
    sourceLabel(c.panel.source,c.panel.mark),c.index,fmt(c.sheetW,2)+' × '+fmt(c.sheetH,2),c.rotated?'Tournée de 90°':'Dans le sens du panneau']))+'</figure>';
 }).join('');
 return heading+(group.provisional?'<p class="cut-warning">Calepinage indicatif. Précise la composition isolante avant la commande.</p>':'')+
  '<dl class="cut-metrics">'+metric(group.provisional?'Estimation de plaques':'Plaques à commander',result.sheets.length)+
  metric('Découpes',result.pieces)+metric('Surface utile',area(result.used))+metric('Taux de chute',fmt(result.loss,2)+' %')+'</dl>'+
  list+details('Proposition de pose dans les panneaux','<div class="cut-plans">'+plans+'</div>')+
  details('Plans de coupe des plaques d’isolant','<div class="cut-plans">'+stocks+'</div>')+'</section>';
}

export function mountCutList(host,project,save){
 const demand=collectCutDemand(project);
 let config={barLength:6000,kerf:3,sheetWidth:600,sheetHeight:1250,...project.cutList};
 let active=tabs.some(([id])=>id===location.hash.split('/')[1])?location.hash.split('/')[1]:'merchant';
 let source='';
 const allSources=new Map([...demand.barGroups.flatMap(group=>group.pieces),...demand.glass,...demand.panels,...demand.issues].map(item=>[item.source.id,item.source]));
 const select=()=>'<label class="field">Élément ou marquise<select data-cut-source><option value="">Tout le projet</option>'+
  [...allSources.values()].map(item=>'<option value="'+esc(item.id)+'"'+(source===item.id?' selected':'')+'>'+esc(item.label)+'</option>').join('')+'</select></label>';
 const filtered=items=>source?items.filter(item=>item.source.id===source):items;
 function content(){
  if(active==='glass'){
   const items=filtered(demand.glass);
   return items.length?'<section class="panel">'+glassChapter(items)+'</section>':'<p>Aucun remplissage vitré défini pour cette sélection.</p>';
  }
  if(active==='panels'){
   const items=filtered(demand.panels);
   return '<section class="panel"><div class="form-grid">'+number('sheetWidth','Largeur de la plaque d’isolant (mm)',config.sheetWidth)+
    number('sheetHeight','Longueur de la plaque d’isolant (mm)',config.sheetHeight)+'</div>'+
    '<p>Les découpes peuvent tourner sur la plaque. Le plan réutilise les chutes entre panneaux du même isolant et de même épaisseur.</p></section>'+
    (items.length?insulationGroups(items).map(group=>panelChapter(group,config)).join(''):'<p>Aucun panneau défini pour cette sélection.</p>');
  }
  const groups=demand.barGroups.filter(group=>group.category===active).map(group=>({...group,pieces:filtered(group.pieces)})).filter(group=>group.pieces.length);
  return '<section class="panel"><div class="form-grid">'+number('barLength','Longueur de barre par défaut (mm)',config.barLength)+
   number('kerf','Trait de scie (mm)',config.kerf,0)+'</div></section>'+
   (groups.length?groups.map(group=>barChapter(group,config)).join(''):'<p>Aucune pièce de cette famille pour la sélection.</p>');
 }
 function render(){
  const issues=filtered(demand.issues),selected=allSources.get(source);
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><strong class="facade-sidebar-title">Débitage et commandes</strong>'+
   '<nav aria-label="Familles de matériel">'+tabs.map(([id,label])=>'<button type="button" data-cut-tab="'+id+'"'+(id===active?' aria-current="page"':'')+'>'+label+'</button>').join('')+
   '</nav></aside><div class="facade-content"><section class="panel"><div class="row between"><h2>'+tabs.find(([id])=>id===active)[1]+'</h2>'+
   '<button type="button" data-cut-print>Imprimer la liste</button></div>'+select()+
   (selected?'<p><a href="'+esc(selected.href)+'">Ouvrir la fiche source</a></p>':'')+
   '<p role="status" data-cut-status></p></section><div data-cut-content>'+content()+
   (issues.length?details('Données à compléter · '+issues.length,table(['Élément ou marquise','Point à compléter'],issues.map(item=>[item.source.label,item.detail]))):'')+
   '</div></div></div>';
 }
 host.onclick=event=>{
  const target=event.target.closest('button');
  if(target?.dataset.cutTab){active=target.dataset.cutTab;render();host.querySelector('[aria-current="page"]').focus();return;}
  if(target?.hasAttribute('data-cut-print')){
   const title=tabs.find(([id])=>id===active)[1],selected=allSources.get(source);
   const summary=active==='panels'?'Format des plaques · '+mm(Number(config.sheetWidth))+' × '+mm(Number(config.sheetHeight)):
    active==='glass'?'':'Longueur de barre par défaut · '+mm(Number(config.barLength))+' · Trait de scie · '+mm(Number(config.kerf));
   const style='<style>.cut-metrics{display:flex;flex-wrap:wrap;gap:4mm}.cut-metrics dd{margin:0;font-weight:bold}.cut-plans{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4mm}.cut-plans figure{margin:0;break-inside:avoid}.cut-sheet-svg{display:block;max-height:67mm}.cut-warning{font-weight:bold;color:#8d3d16}.cut-bar-patterns figure{break-inside:avoid;margin:3mm 0}.cut-bar-svg{max-height:18mm;display:block;width:100%}.cut-bar-legend{margin:0;padding-left:4mm}</style>';
   printReport(project,'Débitage et commandes · '+title,style+reportSection(title,'<p>'+esc([selected?.label??'Tout le projet',summary].filter(Boolean).join(' · '))+'</p>'+
    cloneReportContent(host.querySelector('[data-cut-content]'),{omit:'input,[data-cut-setting]'})));
  }
 };
 host.onchange=event=>{
  const field=event.target;
  if(field.hasAttribute('data-cut-source')){source=field.value;render();host.querySelector('[data-cut-source]').focus();return;}
  const key=field.dataset.cutSetting;
  if(!key)return;
  if(!field.value||!field.checkValidity()){field.reportValidity();return;}
  const value=field.valueAsNumber;
  const next=key.startsWith('profile:')?{...config,profileLengths:{...config.profileLengths,[key.slice(8)]:value}}:{...config,[key]:value};
  if(!save(next)){host.querySelector('[data-cut-status]').textContent='Enregistrement impossible.';return;}
  config=next;render();
  [...host.querySelectorAll('[data-cut-setting]')].find(input=>input.dataset.cutSetting===key)?.focus({preventScroll:true});
 };
 render();
}

