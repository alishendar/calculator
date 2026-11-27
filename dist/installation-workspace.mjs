import {reportSection} from './facade-report.mjs';
import {mountToolNotes,toolNotesMarkup} from './personal-notes.mjs';
import {revisionSlot,bindRecordRevisions} from './calculation-versions.mjs';
import {fingerprint,plausibilityMarkup,savePlausibility,validationFor,attestationText} from './plausibility.mjs';
import {annexMarkup,mountAnnexes,copyAnnexes} from './plan-annexes.mjs';

import {esc,geometryView,printReport,reportButtons,table} from './facade-report.mjs';
import {sectionFaceWidth} from './sections/sketch.mjs';

const defaults={thickness:300,slabPitch:3000,levels:3,scaffold:'none',consoleCount:0,console1:300,console2:300,gap:100,deckOffset:0,parapet:false,parapetWidth:150,parapetHeight:900,elementId:'',orientation:'vertical',attachment:'slings',vacuumThickness:'',innerPlay:'',installLevel:1,elementSituation:'lifting'};
const deckPitch=2000;
const guardrailHeight=1000;
const clearanceLimit=300;
const parapetLimit=900;
const format=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:1});
const mm=n=>format.format(n)+' mm';
const positive=(value,fallback)=>Number.isFinite(Number(value))&&String(value).trim()!==''&&Number(value)>0?Number(value):fallback;
const nonnegative=(value,fallback)=>Number(value)===0&&String(value).trim()!==''?0:positive(value,fallback);

export function installationGeometry(data){
 const thickness=positive(data.thickness,defaults.thickness);
 const legacyPitch=data.clearHeight==null?defaults.slabPitch:thickness+positive(data.clearHeight,2700);
 const pitch=positive(data.slabPitch,legacyPitch);
 const clearHeight=pitch-thickness;
 const levels=Math.min(12,Math.max(2,Math.round(positive(data.levels,defaults.levels))));
 const width=[600,900].includes(Number(data.scaffold))?Number(data.scaffold):0;
 const count=width?Math.min(2,Math.round(nonnegative(data.consoleCount,0))):0;
 const consoles=Array.from({length:count},(_,i)=>positive(data['console'+(i+1)],300));
 const gap=width?nonnegative(data.gap,defaults.gap):0;
 const setback=gap+consoles.reduce((sum,length)=>sum+length,0);
 const parapet=data.parapet?{width:positive(data.parapetWidth,150),height:positive(data.parapetHeight,900)}:null;
 const offset=Number(data.deckOffset);
 const deckOffset=Number.isFinite(offset)?offset:0;
 return {thickness,clearHeight,levels,width,consoles,gap,setback,parapet,deckPitch,deckOffset,pitch};
}

export function installationDeckLevels({width,pitch,levels,deckOffset}){
 if(!width||!Number.isFinite(pitch))return [];
 const topSlab=(levels-1)*pitch;
 const intervals=Math.max(0,Math.ceil((topSlab-deckOffset)/deckPitch));
 if(!Number.isFinite(intervals)||intervals>1200)return [];
 return Array.from({length:intervals+1},(_,i)=>deckOffset+i*deckPitch);
}

export function installationElement(data,element,depth,geometry=installationGeometry(data)){
 if(!element||data.elementSituation==='none')return null;
 const dimensions=data.placementSizes?.[element.id]??{};
 const length=positive(element.width,dimensions.width),height=positive(element.height,dimensions.height);
 if(!(depth>0))return {error:'Renseigne l’épaisseur de l’élément pour afficher la coupe.'};
 if(!(data.orientation==='horizontal'?length>0:height>0))return {error:data.orientation==='horizontal'?'Renseigne la largeur de l’élément pour afficher la coupe.':'Renseigne la hauteur de l’élément pour afficher la coupe.'};
 const installed=data.elementSituation==='installed',planned=data.elementSituation==='planned';
 const suction=!installed&&!planned&&data.attachment==='vacuum';
 const extra=suction?positive(data.vacuumThickness,null):0;
 if(extra==null)return {error:'Renseigner l’épaisseur de la ventouse.'};
 const flat=data.orientation==='flat';
 const width=flat?height:depth;
 const vertical=flat?depth:data.orientation==='horizontal'?length:height;
 const envelope=width+(flat?0:extra);
 const inner=nonnegative(data.innerPlay,geometry.width?(geometry.gap-envelope)/2:0);
 const outer=geometry.width?geometry.gap-inner-envelope:null;
 const level=Math.min(geometry.levels,Math.round(positive(data.installLevel,1)));
 return {width,vertical,extra,flat,suction,installed,planned,depth,envelope,inner,outer,level};
}

export function installationGuardrails(data,geometry=installationGeometry(data)){
 const wide=geometry.width>0&&geometry.gap>clearanceLimit;
 const parapetEligible=(geometry.parapet?.height??0)>parapetLimit;
 const hasConsole=geometry.consoles.length>0;
 const slab=wide&&!parapetEligible&&!data.slabGuardrail;
 const platform=wide&&!(hasConsole?data.consoleGuardrail:data.scaffoldGuardrail);
 return {wide,slab,platform,hasConsole,parapetEligible};
}

function guardrailMessage(geometry,rails){
 if(!rails.wide)return '';
 const platform=rails.hasConsole?'sur la console':'sur le plateau, côté bâtiment';
 const required=[rails.parapetEligible?'': 'sur la dalle',platform].filter(Boolean);
 const missing=[rails.slab?'sur la dalle':'',rails.platform?platform:''].filter(Boolean);
 return 'Jeu de '+mm(geometry.gap)+' (> '+mm(clearanceLimit)+'). Garde-corps requis '+required.join(' et ')+'. '+
  (rails.parapetEligible?'Selon la règle de la fiche, le parapet de plus de '+mm(parapetLimit)+' dispense du garde-corps sur la dalle. ':'')+
  (missing.length?'À prévoir '+missing.join(' et ')+'. Les protections manquantes sont dessinées en pointillés.':'Protections requises déclarées.');
}

let sectionId=0;
function section(data,element,rails){
 const geometry=installationGeometry(data);
 const {thickness,clearHeight,levels,width,consoles,gap,setback,parapet,pitch}=geometry;
 const decks=installationDeckLevels(geometry);
 if(!Number.isFinite((levels-1)*pitch+thickness)||width&&!decks.length)return '<p>Réduire la hauteur représentée pour afficher la coupe.</p>';
 if(clearHeight<=0)return '<p>L’entraxe des dalles doit être supérieur à leur épaisseur.</p>';
 const slabTop=(levels-1)*pitch;
 const height=slabTop+thickness;
 const topDeck=width?Math.min(0,slabTop-decks.at(-1)):0;
 const bottom=Math.max(height,width?slabTop-decks[0]+thickness:0);
 const font=Math.max(140,height*.032);
 const concreteId='pose-concrete-'+(++sectionId);
 const railOffset=data.slabGuardrail?nonnegative(data.slabGuardrailOffset,parapet?.width??0):(parapet?.width??0);
 const slabLength=Math.max(900,font*7,Math.max(parapet?.width??0,railOffset)+font*2);
 const right=setback+width;
 const deckGuardrails=width&&(data.scaffoldGuardrail||consoles.length&&data.consoleGuardrail||rails.platform);
 const liftBase=element&&!element.error?slabTop-(element.level-1)*pitch:null;
 const liftTop=liftBase==null?0:liftBase-element.vertical-(element.flat?element.extra:0);
 const dimensionTop=Math.min(liftTop-(liftBase==null||element.installed?0:400),topDeck-(deckGuardrails?guardrailHeight:0),
  -(parapet?.height??0),(data.slabGuardrail||rails.slab)?-guardrailHeight:0);
 const sky=-Math.max(font*5.4,-dimensionTop+font*(width?8:2));
 const shapes=[];
 const rect=(x,y,w,h,fill)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+
  '" fill="'+fill+'" stroke="#314652" vector-effect="non-scaling-stroke"/>';
 const label=(x,y,text,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="#204957">'+esc(text)+'</text>';
 const dim=(a,b,offset,text,vertical=false,tier=0)=>{
  const [x1,y1]=a,[x2,y2]=b;
  const n=font*.18;
  const d=vertical?
   'M'+x1+' '+y1+'H'+(offset-n)+'M'+x2+' '+y2+'H'+(offset-n)+'M'+offset+' '+y1+'V'+y2+
   'M'+(offset-n)+' '+y1+'h'+(2*n)+'M'+(offset-n)+' '+y2+'h'+(2*n):
   'M'+x1+' '+y1+'V'+(offset+n)+'M'+x2+' '+y2+'V'+(offset+n)+'M'+x1+' '+offset+'H'+x2+
   'M'+x1+' '+(offset-n)+'v'+(2*n)+'M'+x2+' '+(offset-n)+'v'+(2*n);
  const caption=vertical?label(offset-font*.22,(y1+y2)/2-0.2*font,text,'end'):
   label((x1+x2)/2,offset-font*(.25+tier),text);
  const middle=(x1+x2)/2;
  const leader=tier?'M'+middle+' '+offset+'V'+(offset-font*(tier+.08)):'';
  return '<path d="'+d+leader+'" fill="none" stroke="#247a8c" vector-effect="non-scaling-stroke"/>'+caption;
 };
 const guardrail=(x,y,missing=false)=>'<path d="M'+x+' '+y+'v-'+guardrailHeight+
  'm0 0h'+(font*.25)+'m-'+(font*.25)+' 460h'+(font*.25)+
  '" fill="none" stroke="#b34d19" ' +(missing?'stroke-dasharray="5 3" ':'')+'stroke-width="2.2" vector-effect="non-scaling-stroke"/>';
 for(let i=0;i<levels;i++){
  const y=i*pitch;
  shapes.push(rect(-slabLength,y,slabLength,thickness,'url(#'+concreteId+')'));
  if(parapet)shapes.push(rect(-parapet.width,y-parapet.height,parapet.width,parapet.height,'url(#'+concreteId+')'));
  if(data.slabGuardrail||rails.slab)shapes.push(guardrail(-railOffset,y,rails.slab));
 }
 if(data.slabGuardrail&&railOffset>0)shapes.push(dim([-railOffset,0],[0,0],-guardrailHeight-font*.55,'Recul GC '+mm(railOffset)));
 if(parapet){
  shapes.push(dim([-parapet.width,-parapet.height],[0,-parapet.height],-parapet.height-font*.7,mm(parapet.width)));
  shapes.push(dim([-parapet.width,-parapet.height],[-parapet.width,0],-slabLength-font,'Parapet '+mm(parapet.height),true));
 }
 if(width){
  const plank=Math.min(thickness*.55,65);
  for(const altitude of decks){
   const y=slabTop-altitude;
   const brace=Math.min(deckPitch*.35,width*.6,bottom-y);
   shapes.push(rect(setback,y,width,plank,'#6b8997'));
   let edge=setback;
   consoles.forEach((length,index)=>{
    shapes.push(rect(edge-length,y,length,plank,index?'#92b4c1':'#a9c4cf'));
    edge-=length;
   });
   if(data.scaffoldGuardrail||rails.platform&&!rails.hasConsole)shapes.push(guardrail(setback,y,rails.platform&&!rails.hasConsole));
   if(rails.hasConsole&&(data.consoleGuardrail||rails.platform))shapes.push(guardrail(edge,y,rails.platform));
   if(consoles.length)shapes.push('<path d="M'+edge+' '+(y+plank)+'L'+setback+' '+(y+brace)+
    '" stroke="#607e8d" fill="none" vector-effect="non-scaling-stroke"/>');
  }
  shapes.push('<path d="M'+setback+' '+topDeck+'V'+bottom+'M'+right+' '+topDeck+'V'+bottom+
   '" stroke="#314652" stroke-width="2" vector-effect="non-scaling-stroke"/>');
  const chain=dimensionTop-font*1.7;
  let edge=0,narrowIndex=0;
  for(const length of [gap,...[...consoles].reverse(),width]){
   if(length<=0)continue;
   const end=edge+length;
   const value=format.format(length);
   const tier=length<font*(.65*value.length+.25)?1.05+1.05*(narrowIndex++%3):0;
   shapes.push(dim([edge,edge===0?dimensionTop:topDeck],[end,topDeck],chain,value,false,tier));
   edge=end;
  }
  if(setback>0)shapes.push(dim([0,dimensionTop],[setback,topDeck],chain-font*4.4,'Recul '+mm(setback)));
  shapes.push(label(right+font*.45,chain,'mm','start'));
 }
 if(liftBase!=null){
  const {inner,outer,width,vertical,extra,flat,suction,envelope}=element;
  const x=inner,y=liftBase-vertical;
  const accessoryHeight=flat?extra:Math.min(vertical*.45,700);
  const accessoryTop=flat?y-extra:y+(vertical-accessoryHeight)/2;
  const fill=inner<0||outer<0?'#ea9797':element.installed?'#408a66':element.planned?'#edf4f8':'#42b4b4';
  const block=rect(x,y,width,vertical,fill);
  shapes.push(element.planned?block.replace('/>',' stroke-dasharray="6 4"/>'):block);
  if(suction)shapes.push(rect(flat?x:x+width,accessoryTop,flat?width:extra,accessoryHeight,'#e1a747'));
  const hook=x+(suction&&!flat?width+extra/2:width/2);
  const hookY=Math.min(y,accessoryTop)-font*.65;
  const attachmentY=suction?accessoryTop:y;
  if(!element.installed&&!element.planned)shapes.push('<path d="M'+hook+' '+sky+'V'+hookY+'q0 '+(font*.45)+' '+(font*.42)+' '+(font*.22)+
   'M'+hook+' '+(hookY+font*.23)+'L'+hook+' '+attachmentY+'" fill="none" stroke="#39475d" vector-effect="non-scaling-stroke"/>');
  const ref=liftBase+font*1.65;
  if(inner>0)shapes.push(dim([0,liftBase],[inner,liftBase],ref,'Int. '+mm(inner)));
  shapes.push(dim([inner,liftBase],[inner+envelope,liftBase],ref+font*1.65,'Hors tout '+mm(envelope)));
  if(outer>0)shapes.push(dim([inner+envelope,liftBase],[gap,liftBase],ref+font*3.3,'Ext. '+mm(outer)));
 }
 shapes.push(dim([-slabLength,0],[-slabLength,thickness],-slabLength-font,mm(thickness),true));
 shapes.push(dim([-slabLength,thickness],[-slabLength,pitch],-slabLength-font,'Vide '+mm(clearHeight),true));
 const leftEdge=Math.min(-slabLength,liftBase==null?0:element.inner);
 const rightEdge=Math.max(right,liftBase==null?0:element.inner+element.envelope);
 return '<svg role="img" aria-label="Coupe cotée des dalles et de l’échafaudage" preserveAspectRatio="xMidYMin meet" viewBox="'+
  [leftEdge-font*8,sky,rightEdge-leftEdge+font*11,Math.max(bottom,(liftBase??0)+font*5.5)-sky+font*1.2].join(' ')+
  '" class="installation-section-drawing"><defs><pattern id="'+concreteId+'" width="95" height="95" patternUnits="userSpaceOnUse"><path d="M0 0H95V95H0Z" fill="#e3e9ec"/><path d="M0 95L95 0M-48 48L48 -48M48 143L143 48" stroke="#9baeb7" stroke-width="7"/></pattern></defs><g font-size="'+font+
  '" font-family="system-ui,sans-serif">'+shapes.join('')+'</g></svg>';
}

export function elementProfileDepth(project,element,facade){
 const explicit=[element.depth,element.thickness].find(value=>positive(value,null)!==null);
 if(explicit!=null)return Number(explicit);
 const members=facade?[...(facade.posts??[]),...(facade.beams??[])]:
  [element.profile,element.secondary].map(ref=>({ref}));
 const depths=members.filter(member=>member.ref).map(member=>{
  const profile=project.profiles?.find(item=>item.id===member.ref);
  return profile?sectionFaceWidth(profile,90+(Number(member.rotation)||0)):null;
 });
 return depths.length&&depths.every(value=>positive(value,null)!==null)?Math.max(...depths):null;
}

function placementFor(project,data,geometry,depthCache=new Map()){
 const element=project.elements?.find(item=>item.id===data.elementId);
 if(!element)return null;
 if(!depthCache.has(element.id)){
  let depth=elementProfileDepth(project,element);
  try{
   const facade=geometryView(project,element).read.snapshot().facade;
   depth=elementProfileDepth(project,element,facade)??depth;
  }catch{}
  depthCache.set(element.id,depth);
 }
 return installationElement(data,element,positive(data.elementDepth,depthCache.get(element.id)),geometry);
}

const elementStates={planned:'À poser',lifting:'En cours de pose',installed:'Déjà posé'};
function stageElements(project,data){
 const current=data.elementSituation!=='none'&&data.elementId?[{id:data.elementId,state:data.elementSituation}]:[];
 const supplemental=(data.additionalElements??[]).filter(item=>item.id!==data.elementId||!current.length);
 return [...current,...supplemental].flatMap(item=>{
  const element=project.elements?.find(entry=>entry.id===item.id);
  return element&&elementStates[item.state]?[{element,state:item.state}]:[];
 });
}
function elementSchemes(project,data){
 const entries=stageElements(project,data);
 if(!entries.length)return '';
 return '<div class="installation-element-overview"><h3>Éléments de cette étape</h3><div class="installation-element-grid">'+entries.map(({element,state})=>{
  const name=[element.number,element.name,element.elementName].filter(Boolean).join(' · ')||'Élément';
  const w=Number(element.width),h=Number(element.height),scale=w>0&&h>0?Math.min(66/w,80/h):0;
  const width=scale?w*scale:50,height=scale?h*scale:60,x=(100-width)/2,y=89-height;
  const color=state==='installed'?'#408a66':state==='lifting'?'#16868e':'#edf4f8';
  return '<figure><svg role="img" aria-label="'+esc(name+' · '+elementStates[state])+'" viewBox="0 0 100 100" style="width:100%;max-width:110px;height:100px">'+
   '<path d="M12 90h76" stroke="#647985"/>'+
   (state==='lifting'?'<path d="M50 0V'+y+'" stroke="#334955"/>':'')+
   '<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" rx="1" fill="'+color+
   '" stroke="#334955"'+(state==='planned'?' stroke-dasharray="4 3"':'')+'/></svg>'+
   '<figcaption><strong>'+esc(name)+'</strong><br>'+esc(elementStates[state])+
   (scale?'<br>'+mm(w)+' × '+mm(h):'')+'</figcaption></figure>';
 }).join('')+'</div></div>';
}
export function mountInstallation(host,project,save,options={}){
 const data={...defaults,...project.installation};
 const projectElements=project.elements??[];
 data.additionalElements=(data.additionalElements??[]).map(item=>({...item}));
 const selectedInCut=()=>({...data,elementId:data.elementId||options.defaultElementId||''});
 const depthCache=new Map();
 if(project.installation?.slabPitch==null&&project.installation?.clearHeight!=null)
  data.slabPitch=Number(data.thickness)+Number(project.installation.clearHeight);
 const number=(key,label,min,max='')=>'<label class="field">'+label+'<input type="number" name="'+key+
  '" min="'+min+'" '+(max?'max="'+max+'" ':'')+'step="'+(['levels','installLevel'].includes(key)?'1':'any')+'" value="'+esc(data[key]??'')+'"></label>';
 const checkbox=(key,label)=>'<label class="row"><input style="width:auto" type="checkbox" name="'+key+'"'+
  (data[key]?' checked':'')+'> '+label+'</label>';
 const select=(key,label,options)=>'<label class="field">'+label+'<select name="'+key+'">'+
  options.map(([value,text])=>'<option value="'+esc(value)+'"'+(String(data[key])===String(value)?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>';
 host.innerHTML='<section class="panel installation-fields">'+(options.navigation??'')+
  '<div data-study-pane></div><form><div data-stage-fields>'+
  (options.stageNumber?'<h2>Étape de pose</h2><div class="form-grid">'+
   '<label class="field">Nom de l’étape<input name="stageName" value="'+esc(data.stageName)+'"></label>'+
   '<label class="field">Observations<textarea name="stageNotes">'+esc(data.stageNotes)+'</textarea></label></div>':'')+
  '<section data-slab-fields><h2>Dalles en béton</h2><div class="form-grid">'+
  number('thickness','Épaisseur des dalles (mm)',1)+number('slabPitch','De dessus de dalle à dessus de dalle (mm)',1)+
  number('levels','Nombre de dalles',2,12)+'</div>'+
  '<button type="button" data-installation-standard>Appliquer les cotes standard des dalles</button>'+
  '<label class="row"><input style="width:auto" type="checkbox" name="parapet"'+(data.parapet?' checked':'')+'> Parapet en béton en rive de dalle</label>'+
  checkbox('slabGuardrail','Garde-corps sur la dalle')+number('slabGuardrailOffset','Distance de la rive extérieure à l’axe du garde-corps (mm)',0)+
  '<div data-parapet hidden><div class="form-grid">'+number('parapetWidth','Largeur du parapet (mm)',1)+
  number('parapetHeight','Hauteur du parapet (mm)',1)+'</div></div></section><section data-equipment-fields><h2>Échafaudage</h2><div class="form-grid">'+
  select('scaffold','Largeur de l’échafaudage', [['none','Sans échafaudage'],[600,'600 mm'],[900,'900 mm']])+'</div>'+
  '<div data-scaffold hidden><div class="form-grid">'+select('consoleCount','Consoles successives',[[0,'Aucune'],[1,'Une console'],[2,'Deux consoles']])+
  number('gap','Jeu horizontal entre la rive et le bord le plus proche (mm)',0)+
  number('deckOffset','Décalage du premier plateau par rapport à la dalle du bas (mm)',-9999,9999)+'</div><div class="form-grid">'+
  number('console1','Longueur de la première console (mm)',1)+number('console2','Longueur de la deuxième console (mm)',1)+
  '</div>'+checkbox('scaffoldGuardrail','Garde-corps sur le plateau principal, côté bâtiment')+
  checkbox('consoleGuardrail','Garde-corps sur la console, côté bâtiment')+'</div><section data-element-placement><h2>Élément à poser</h2><div class="form-grid">'+
  select('elementId','Élément à afficher dans la coupe',[['',options.defaultElementId?'Élément par défaut · '+(projectElements.find(item=>item.id===options.defaultElementId)?.name??'Données générales'):'Sélectionner dans le projet'],...projectElements.map(item=>[
   item.id,[item.number,item.name].filter(Boolean).join(' · ')||'Élément'])])+
  select('elementSituation','Situation de l’élément',[['none','Sans élément dans la coupe'],['planned','À poser'],['lifting','En cours de pose'],['installed','Déjà posé']])+
  select('orientation','Orientation de l’élément',[['vertical','Verticale'],['horizontal','Horizontale sur chant'],['flat','À plat']])+
  select('attachment','Prise de l’élément',[['slings','Sangles au crochet de la grue'],['vacuum','Ventouse']])+
  number('placementWidth','Largeur de l’élément (mm)',1)+number('placementHeight','Hauteur de l’élément (mm)',1)+number('elementDepth','Épaisseur de l’élément (mm), vide pour utiliser les profilés',1)+
  number('vacuumThickness','Épaisseur de la ventouse (mm)',1)+
  number('installLevel','Niveau de la dalle de pose (1 = dalle du bas)',1,12)+
  number('innerPlay','Jeu intérieur imposé (mm) · vide pour centrer',0)+
  '</div><p data-lift-info></p><fieldset><legend>Autres éléments de cette étape</legend><div data-pose-elements></div></fieldset></section></section></div><p role="status"></p></form></section>'+
  '<section class="panel installation-visual"><h2>Coupe de pose</h2><p data-dimensions></p>'+
  '<p data-rail-warning role="alert" hidden></p><div data-section></div><div data-stage-observations></div><div data-element-overview></div>'+
  '<details data-deck-table><summary>Altitudes des plateaux</summary><div data-deck-levels></div></details></section>';
 const form=host.querySelector('form');
 if(options.pane){
  host.querySelector('[data-slab-fields]').hidden=options.pane!=='situation';
  host.querySelector('[data-equipment-fields]').hidden=options.pane!=='stage';
 }

 const extraHost=host.querySelector('[data-pose-elements]');
 function updateAdditional(){
  const current=selectedInCut();
  const activeIds=new Map(data.additionalElements.map(item=>[item.id,item.state]));
  const other=projectElements.filter(item=>item.id!==current.elementId||data.elementSituation==='none');
  extraHost.innerHTML=other.length?other.map(item=>
   '<label class="field">'+esc([item.number,item.name,item.elementName].filter(Boolean).join(' · ')||'Élément')+
   '<select data-extra-element="'+esc(item.id)+'"><option value="">Hors de cette étape</option>'+
   Object.entries(elementStates).map(([state,label])=>'<option value="'+state+'"'+(activeIds.get(item.id)===state?' selected':'')+'>'+label+'</option>').join('')+
   '</select></label>').join(''):'<p>Aucun autre élément disponible.</p>';
 }
 extraHost.addEventListener('change',event=>{
  const field=event.target;
  if(!field.matches('[data-extra-element]'))return;
  const id=field.dataset.extraElement;
  data.additionalElements=data.additionalElements.filter(item=>item.id!==id);
  if(field.value)data.additionalElements.push({id,state:field.value});
  saveAndUpdate();
 });
 updateAdditional();
 function update(){
  const g=installationGeometry(data),rails=installationGuardrails(data,g);
  const warning=host.querySelector('[data-rail-warning]');
  warning.textContent=guardrailMessage(g,rails);
  warning.hidden=!rails.wide;
  warning.classList.toggle('resolved',!rails.slab&&!rails.platform);
  host.querySelector('[data-scaffold]').hidden=!g.width;
  host.querySelector('[data-parapet]').hidden=!g.parapet;
  form.elements.slabGuardrailOffset.closest('label').hidden=!data.slabGuardrail;
  const consoleRail=form.elements.namedItem('consoleGuardrail');
  consoleRail.closest('label').hidden=!g.consoles.length;
  consoleRail.disabled=!g.consoles.length;
  for(const i of [1,2]){
   const field=form.elements.namedItem('console'+i);
   field.closest('label').hidden=i>g.consoles.length;
   field.disabled=i>g.consoles.length;
  }
  host.querySelector('[data-dimensions]').textContent='Niveau à niveau · '+mm(g.pitch)+(g.clearHeight>0?' · Vide entre dalles · '+mm(g.clearHeight):'')+
   (g.parapet?' · '+(g.clearHeight>=g.parapet.height?'Vide au-dessus du parapet · '+mm(g.clearHeight-g.parapet.height):
    'Parapet en conflit avec la dalle supérieure · '+mm(g.parapet.height-g.clearHeight)):'')+
   (g.width?' · Recul du plateau principal · '+mm(g.setback)+(g.consoles.length?' · Consoles · '+g.consoles.map(mm).join(' + '):''):'');
  const active=selectedInCut();
  const placed=projectElements.find(e=>e.id===active.elementId);
  for(const [key,name] of [['width','placementWidth'],['height','placementHeight']]){
   const input=form.elements.namedItem(name);
   input.closest('label').hidden=!placed||data.elementSituation==='none'||Number(placed[key])>0||(key==='width')!==(data.orientation==='horizontal');
   if(input!==document.activeElement)input.value=data.placementSizes?.[placed?.id]?.[key]??'';
  }
  const lift=placementFor(project,active,g,depthCache);
  const visibleElement=data.elementSituation!=='none',lifting=data.elementSituation==='lifting';
  for(const field of ['orientation','installLevel','innerPlay','elementDepth'])
   form.elements.namedItem(field).closest('label').hidden=!visibleElement;
  form.elements.namedItem('attachment').closest('label').hidden=!lifting;
  form.elements.namedItem('vacuumThickness').closest('label').hidden=!lifting||data.attachment!=='vacuum';
  host.querySelector('[data-lift-info]').textContent=lift?(lift.error??
   'Épaisseur élément + accessoire · '+mm(lift.depth+lift.extra)+' · Hors tout dans le passage · '+mm(lift.envelope)+
   ' · Jeu intérieur · '+mm(lift.inner)+(lift.outer==null?'':' · Jeu extérieur · '+mm(lift.outer))+
   (lift.inner<0||lift.outer<0?' · Interférence dans la coupe.':'')):
   visibleElement?'Sélectionner un élément du projet pour afficher sa position.':'';
  host.querySelector('[data-section]').innerHTML=(lift?.error?'<p role="status">'+esc(lift.error)+'</p>':'')+section(data,lift,rails)+
   (data.slabGuardrail||g.width&&(data.scaffoldGuardrail||g.consoles.length&&data.consoleGuardrail)||rails.slab||rails.platform?
    '<p>Orange · garde-corps représenté avec une lisse haute à 1 000 mm au-dessus de la surface représentée.</p>':'');
  host.querySelector('[data-stage-observations]').innerHTML=options.stageNumber?stageObservations(options.stageNumber,data.stageNotes):'';
  host.querySelector('[data-element-overview]').innerHTML=elementSchemes(project,active);
  const decks=g.clearHeight>0?installationDeckLevels(g):[];
  host.querySelector('[data-deck-table]').hidden=!decks.length;
  host.querySelector('[data-deck-levels]').innerHTML=decks.length?
   '<h3>Altitudes par rapport au dessus de la dalle du bas</h3><p>Entraxe des plateaux · '+mm(deckPitch)+'</p>'+
   '<div class="report-table"><table><thead><tr><th>Plateau</th><th>Altitude</th></tr></thead><tbody>'+
   decks.map((altitude,i)=>'<tr><th scope="row">'+(i+1)+'</th><td>'+mm(altitude)+'</td></tr>').join('')+
   '</tbody></table></div>':'';

 }
 function saveAndUpdate(){
  form.querySelector('[role=status]').textContent=save({...data})?'':'Impossible d’enregistrer la coupe.';
  update();
 }
 host.querySelector('[data-installation-standard]').onclick=()=>{
  for(const key of ['thickness','slabPitch']){
   data[key]=defaults[key];
   form.elements.namedItem(key).value=data[key];
  }
  saveAndUpdate();
 };
 form.addEventListener('submit',event=>event.preventDefault());
 form.addEventListener('input',event=>{
  const field=event.target;
  if(!field.name||!field.validity.valid)return;
  if(['placementHeight','placementWidth'].includes(field.name)){
   const id=selectedInCut().elementId,key=field.name==='placementHeight'?'height':'width';
   data.placementSizes={...data.placementSizes,[id]:{...data.placementSizes?.[id],[key]:positive(field.value,null)}};
  }else data[field.name]=field.type==='checkbox'?field.checked:field.value;
  if(field.name==='elementId'&&selectedInCut().elementId&&data.elementSituation==='none'){
   data.elementSituation='planned';
   form.elements.namedItem('elementSituation').value='planned';
  }
  if(['elementId','elementSituation'].includes(field.name))updateAdditional();
  saveAndUpdate();
 });
 update();
 return {update,form};
}

const poseLabel=record=>[record.number,record.name].filter(Boolean).join(' · ');
const stageLabel=(stage,index)=>stage.settings?.stageName?.trim()||'Étape '+(index+1);
const elementLabel=element=>element?[element.number,element.name].filter(Boolean).join(' · '):'';
const generalFields=[
 ['number','Numéro de zone'],['name','Nom de la zone'],['facade','Façade / niveau'],
 ['facadeOrientation','Orientation de la façade'],['quantity','Nombre d’éléments'],['studyDate','Date de l’étude'],
 ['author','Auteur de l’étude'],['comments','Commentaires']
];

export function installationStudies(project){
 if(Array.isArray(project.installationStudies))return project.installationStudies;
 if(!project.installation)return [];
 const {elementId,...settings}=project.installation;
 return [{id:'pose-initiale',number:'1',name:'Pose existante',elementId,
  stages:[{id:'etape-initiale',settings:{...settings,stageName:'Concept de pose'}}]}];
}

const situationKeys=['thickness','slabPitch','levels','parapet','parapetWidth','parapetHeight','slabGuardrail','slabGuardrailOffset'];
function studySituation(record){
 const original=record.stages[0]?.settings??{};
 const values={...defaults,...original,...record.situation};
 if(record.situation?.slabPitch==null&&original.slabPitch==null&&original.clearHeight!=null)
  values.slabPitch=Number(values.thickness)+Number(original.clearHeight);
 return Object.fromEntries(situationKeys.map(key=>[key,values[key]]));
}
function stageObservations(index,notes){
 return notes?.trim()?'<div style="margin-top:.8rem"><strong>Étape '+index+'</strong><p style="white-space:pre-wrap">'+esc(notes)+'</p></div>':'';
}

function stageSnapshot(project,record,stage){
 const data={...defaults,...stage.settings,...(record.situation?studySituation(record):{})};
 if(!record.situation&&stage.settings?.slabPitch==null&&stage.settings?.clearHeight!=null)
  data.slabPitch=Number(data.thickness)+Number(stage.settings.clearHeight);
 data.elementId=data.elementId||record.elementId;
 const element=project.elements?.find(item=>item.id===data.elementId);
 const geometry=installationGeometry(data);
 const rails=installationGuardrails(data,geometry);
 const lift=placementFor(project,data,geometry);
 const checks=[
  ['Dalles',geometry.clearHeight>0?'Cotes cohérentes':'Entraxe inférieur ou égal à l’épaisseur',geometry.clearHeight>0]
 ];
 if(geometry.parapet){
  const fits=geometry.parapet.height<geometry.clearHeight;
  checks.push(['Parapet',fits?'Hauteur compatible avec le vide entre dalles':
   'Vérifier le conflit avec la dalle supérieure',fits]);
 }
 if(geometry.width){
  checks.push(['Plateaux',installationDeckLevels(geometry).length?'Altitudes calculées':'Hauteur représentée à vérifier',installationDeckLevels(geometry).length>0]);
  checks.push(['Garde-corps',guardrailMessage(geometry,rails)||'Jeu inférieur ou égal à '+mm(clearanceLimit)+'.',!(rails.slab||rails.platform)]);
 }
 if(data.elementSituation!=='none'){
   if(!lift||lift.error)checks.push(['Passage de l’élément',lift?.error??'Données à compléter',false]);
   else checks.push(['Passage de l’élément',lift.inner<0||lift.outer<0?'Interférence dans la coupe':geometry.width?'Jeux géométriques positifs ou nuls':'Position par rapport à la dalle renseignée',lift.inner>=0&&lift.outer>=0]);
 }
 return {data,element,geometry,rails,lift,checks};
}

function checksTable(checks){
 const failed=new Set(checks.filter(([, ,passed])=>!passed).map(([label])=>label));
 return table(['Point','Constat'],checks.map(([label,result])=>[label,result]),row=>failed.has(row[0]));
}

const reviewScope='<p>Contrôle de cohérence géométrique et application des seuils de la fiche de pose.</p>';

function studyReport(project,record){
 const commonElement=project.elements?.find(item=>item.id===record.elementId);
 return '<h2>1. Données générales</h2>'+table(['Champ','Valeur'],[
  ...generalFields.map(([key,label])=>[label,record[key]??'']),
  ['Élément du projet',elementLabel(commonElement)]
 ])+'<h2>Situation générale</h2><p>'+esc(record.buildingNotes)+'</p>'+record.stages.map((stage,index)=>{
  const {data,element,geometry:g,rails,lift,checks}=stageSnapshot(project,record,stage);
  const rows=[
   ['Élément',elementLabel(element)],['Épaisseur de dalle',mm(g.thickness)],['Entraxe des dalles',mm(g.pitch)],
   ['Nombre de dalles',g.levels],['Parapet',g.parapet?mm(g.parapet.width)+' × '+mm(g.parapet.height):'Absent'],
   ['Échafaudage',g.width?mm(g.width):'Absent'],
   ['Garde-corps sur la dalle',data.slabGuardrail?'Déclaré · recul '+mm(nonnegative(data.slabGuardrailOffset,g.parapet?.width??0)):'Absent']
  ];
  if(g.width)rows.push(['Consoles',g.consoles.map(mm).join(' + ')||'Aucune'],
   ['Garde-corps sur le plateau principal',data.scaffoldGuardrail?'Déclaré':'Absent'],
   ...(g.consoles.length?[['Garde-corps sur la console',data.consoleGuardrail?'Déclaré':'Absent']]:[]),
   ['Jeu horizontal et recul',mm(g.gap)+' / '+mm(g.setback)],['Décalage du premier plateau',mm(g.deckOffset)],
   ['Altitudes des plateaux',installationDeckLevels(g).map(mm).join(' · ')]);
  rows.push(['Situation de l’élément',({none:'Sans élément',...elementStates})[data.elementSituation]]);
  if(lift&&!lift.error)rows.push(['Orientation',({vertical:'Verticale',horizontal:'Horizontale sur chant',flat:'À plat'})[data.orientation]],
   ['Niveau de pose',lift.level],['Prise',lift.installed?'':lift.suction?'Ventouse · '+mm(lift.extra):'Sangles au crochet'],
   ['Épaisseur élément + accessoire',mm(lift.depth+lift.extra)],['Hors tout dans le passage',mm(lift.envelope)],
   ['Jeu intérieur / extérieur',mm(lift.inner)+(lift.outer==null?' / —':' / '+mm(lift.outer))]);
  return '<h2>Étape '+(index+1)+' · '+esc(stageLabel(stage,index))+'</h2>'+table(['Paramètre','Valeur'],rows)+
   section(data,lift,rails)+stageObservations(index+1,data.stageNotes)+elementSchemes(project,data)+'<h3>Contrôle de plausibilité</h3>'+reviewScope+
   checksTable(checks);
 }).join('');
}

const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
const localDate=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

export function mountInstallationStudies(host,project,save){
 let studies=installationStudies(project);
 let record=studies.find(item=>encodeURIComponent(item.id)===location.hash.split('/')[1]);
 function create(){
  let number=1;
  while(studies.some(item=>String(item.number)===String(number)))number++;
  const next={id:uid(),number:String(number),name:'Pose '+number,quantity:'1',studyDate:localDate(),
   stages:[{id:uid(),settings:{stageName:'Étape 1',elementSituation:'none'}}]};
  if(save([...studies,next]))location.hash='#pose-elements/'+encodeURIComponent(next.id);
  else host.querySelector('[data-create-status]').textContent='Impossible d’enregistrer la fiche de pose.';
 }
 if(!record){
  host.classList.remove('installation-study-open');
  host.innerHTML='<section class="panel installation-list"><div class="row between"><h2>Poses du projet</h2>'+
   '<button class="primary" type="button" data-new-pose>Nouvelle pose</button></div>'+
   (studies.length?'<ul class="list">'+studies.map(item=>'<li class="row between"><strong>'+esc(poseLabel(item))+
    '</strong><a href="#pose-elements/'+encodeURIComponent(item.id)+'">Ouvrir</a>'+revisionSlot(item.id)+'</li>').join('')+'</ul>':'<p>Aucune pose enregistrée.</p>')+
   '<p data-create-status role="status"></p></section>';
  bindRecordRevisions(host,()=>studies,async list=>{
   const next=list.find(item=>!studies.includes(item));
   const annexKey='pose:'+uid();
   await copyAnnexes(project.id,next.annexKey??'pose:'+next.id,annexKey);
   next.annexKey=annexKey;
   return save(list);
  },()=>window.dispatchEvent(new Event('hashchange')));
  host.querySelector('[data-new-pose]').onclick=create;
  return;
 }
 host.classList.add('installation-study-open');
 let pane='general',selected=record.stages[0]?.id;

 function persist(next){
  const updated=studies.map(item=>item.id===next.id?next:item);
  if(!save(updated))return false;
  studies=updated;
  record=next;
  return true;
 }
 function selectPane(name,stageId=selected){
  pane=name;
  selected=stageId;
  render();
 }
 function render(){
  const stage=record.stages.find(item=>item.id===selected)??record.stages[0];
  const paneButton=(key,label,attributes='')=>'<button type="button" '+attributes+(pane===key?' aria-current="step"':'')+'>'+esc(label)+'</button>';
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a class="facade-sidebar-title" href="#pose-elements">'+
   '<strong data-pose-title>'+esc(poseLabel(record))+'</strong><span>Toutes les poses</span></a><nav aria-label="Fiche de pose">'+
   paneButton('general','Données générales','data-pane="general"')+paneButton('situation','Situation','data-pane="situation"')+
   record.stages.map((item,index)=>paneButton(item.id,'Étape '+(index+1)+(stageLabel(item,index)==='Étape '+(index+1)?'':' · '+stageLabel(item,index)),
    'data-stage="'+esc(item.id)+'"')).join('')+
   '<button type="button" data-add-stage>+ Nouvelle étape de pose</button>'+
   paneButton('notes','Notes','data-pane="notes"')+paneButton('annexes','Plans et annexes','data-pane="annexes"')+paneButton('check','Contrôle de plausibilité','data-pane="check"')+
   '</nav></aside><div class="facade-content" data-installation-content></div></div>';
  const content=host.querySelector('[data-installation-content]');
  if(pane==='situation'||pane==='stage'){
   const situation=pane==='situation';
   const stageIndex=record.stages.findIndex(item=>item.id===stage?.id);
   const settings=situation?{...studySituation(record),elementSituation:'none'}:{...stage?.settings,...(record.situation?studySituation(record):{})};
   content.innerHTML='<div class="installation-detail-grid"></div>';
   const detail=content.firstElementChild;
   mountInstallation(detail,{...project,installation:settings},values=>{
    if(situation)return persist({...record,situation:Object.fromEntries(situationKeys.map(key=>[key,values[key]]))});
    const next={...stage,settings:values,reviewed:undefined};
    const ok=persist({...record,stages:record.stages.map(item=>item.id===stage.id?next:item)});
    const button=[...host.querySelectorAll('[data-stage]')].find(item=>item.dataset.stage===stage.id);
    if(ok&&button)button.textContent='Étape '+(stageIndex+1)+(stageLabel(next,stageIndex)==='Étape '+(stageIndex+1)?'':' · '+stageLabel(next,stageIndex));
    return ok;
   },{pane,stageNumber:situation?0:stageIndex+1,defaultElementId:situation?'':record.elementId});
   if(situation){
    const box=detail.querySelector('[data-study-pane]');
    box.innerHTML='<h2>Situation générale</h2><label class="field">Bâtiment / situation des dalles<textarea name="buildingNotes">'+
     esc(record.buildingNotes)+'</textarea></label><p role="status"></p>';
    box.oninput=event=>{
     if(event.target.name==='buildingNotes'&&!persist({...record,buildingNotes:event.target.value}))
      box.querySelector('[role=status]').textContent='Impossible d’enregistrer la situation.';
    };
   }
   if(pane==='stage')host.querySelector('[data-stage][data-stage="'+CSS.escape(stage.id)+'"]')?.setAttribute('aria-current','step');
  }else{
   content.innerHTML='<section class="panel" data-study-pane></section>';
   const panel=content.firstElementChild;
   if(pane==='general')general(panel);
   if(pane==='check')review(panel);
   if(pane==='notes'){panel.innerHTML='<h2>Notes</h2><div data-tool-notes></div>';mountToolNotes(panel.querySelector('[data-tool-notes]'),project,record.id,'Pose des éléments',poseLabel(record),{annexKey:record.annexKey??'pose:'+record.id});}
   if(pane==='annexes')mountAnnexes(panel,project.id,record.annexKey??'pose:'+record.id,{paste:true}).catch(error=>{if(panel.isConnected)panel.textContent=error.message;});
  }
  for(const button of host.querySelectorAll('[data-pane]'))button.onclick=()=>selectPane(button.dataset.pane);
  for(const button of host.querySelectorAll('[data-stage]'))button.onclick=()=>selectPane('stage',button.dataset.stage);
  host.querySelector('[data-add-stage]').onclick=()=>{
   const previous=record.stages.at(-1);
   const next={id:uid(),settings:{...previous?.settings,stageName:'Étape '+(record.stages.length+1),stageNotes:''}};
   if(persist({...record,stages:[...record.stages,next]}))selectPane('stage',next.id);
   else{
    const status=document.createElement('p');
    status.setAttribute('role','alert');status.textContent='Impossible d’enregistrer la nouvelle étape.';
    content.append(status);
   }
  };
 }
 function general(content){
  const orient=['N','NE','E','SE','S','SO','O','NO'];
  const option=(value,label,current)=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';
  const field=(key,label)=>{
   const value=esc(record[key]);
   const input=key==='comments'?'<textarea name="'+key+'">'+value+'</textarea>':
    key==='facadeOrientation'?'<select name="'+key+'">'+option('','Sélectionner',record[key])+
     orient.map(direction=>option(direction,direction,record[key])).join('')+'</select>':
    '<input name="'+key+'" value="'+value+'" type="'+(key==='studyDate'?'date':key==='quantity'?'number':'text')+
     '"'+(key==='quantity'?' min="1" step="1"':'')+'>';
   return '<label class="field">'+label+input+'</label>';
  };
  content.innerHTML='<h2>Données générales</h2><div class="form-grid">'+generalFields.map(([key,label])=>field(key,label)).join('')+
   '<label class="field">Élément du projet<select name="elementId">'+option('','Sélectionner',record.elementId)+
   (project.elements??[]).map(item=>option(item.id,elementLabel(item),record.elementId)).join('')+
   '</select></label></div><p role="status"></p>';
  content.oninput=event=>{
   const field=event.target;
   if(!field.name||!field.validity.valid)return;
   const stages=field.name==='elementId'?record.stages.map(item=>item.settings?.elementId?item:{...item,reviewed:undefined}):record.stages;
   if(!persist({...record,[field.name]:field.value,stages})){
    content.querySelector('[role=status]').textContent='Impossible d’enregistrer les données générales.';
    return;
   }
   content.querySelector('[role=status]').textContent='';
   host.querySelector('[data-pose-title]').textContent=poseLabel(record);
   if(field.name==='elementId')render();
  };
 }
 function review(content){
  const context=()=>record.stages.length?{project:project.id,tool:'Pose des éléments',id:record.id,
   label:poseLabel(record),href:location.hash,signature:fingerprint([record,project.elements,project.profiles])}:null;
  content.innerHTML=plausibilityMarkup(context())+reviewScope+record.stages.map((stage,index)=>{
   const {checks}=stageSnapshot(project,record,stage);
   return '<section><h3>Étape '+(index+1)+' · '+esc(stageLabel(stage,index))+'</h3>'+checksTable(checks)+'</section>';
  }).join('')+(validationFor(context())?reportButtons('data-print-pose'):'')+
   '<p role="status" data-pose-print-status></p>';
  content.querySelector('[data-plausibility]')?.addEventListener('submit',event=>{
   event.preventDefault();
   const error=savePlausibility(context(),event.target);
   if(error)event.target.querySelector('[role=status]').textContent=error;
   else review(content);
  });
  for(const print of content.querySelectorAll('[data-print-pose]'))print.onclick=async()=>{
   const snapshot=record;
   const reportContext=context(),validation=validationFor(reportContext);
   if(!validation)return;
   try{
    const annexKey=snapshot.annexKey??'pose:'+snapshot.id;
    const notes=await toolNotesMarkup(project,snapshot.id,'Pose des éléments',poseLabel(snapshot),{annexKey});
    const annexes=await annexMarkup(project.id,annexKey);
    if(record===snapshot&&print.isConnected&&validationFor(context()))
     printReport(project,'Rapport technique · Pose · '+poseLabel(snapshot),studyReport(project,snapshot)+notes+annexes+'<h2>Contrôle de plausibilité</h2><p>'+esc(attestationText)+'</p>',{record:snapshot,archive:print.hasAttribute('data-archive-report')?{button:print,context:reportContext,validation}:null});
   }catch(error){content.querySelector('[data-pose-print-status]').textContent=error.message;}
  };
 }
 render();
}
