import {chassisCatalogue} from './chassis-catalog.mjs';
import {esc} from './facade-report.mjs';

const dimensions=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:1});
const planCache=new Map();
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0;
const labels={plate:'Planche DXF',top:'Vue de dessus',side:'Vue de côté',front:'Élévation'};

export function adjustedChassisView(view,value,reference){
 if(!view.adjustment||!positive(value))return view;
 const {scale,top,base}=view.adjustment;
 const delta=(Number(value)-reference)*scale;
 const path=view.path.replace(/([ML])(-?[\d.]+) (-?[\d.]+)/g,(_,command,x,y)=>{
  const z=Number(y),move=Math.min(1,Math.max(0,(base-z)/(base-top)));
  return command+x+' '+(z-delta*move).toFixed(2);
 });
 const [x,y,width,height]=view.viewBox,shift=Math.min(0,-delta);
 return {...view,path,viewBox:[x,y+shift,width,height-shift],adjustment:{...view.adjustment,top:top-delta}};
}
function drawing(view,value,reference){
 const shape=adjustedChassisView(view,value,reference);
 const [x,y,width,height]=shape.viewBox;
 const handle=shape.adjustment;
 const gutter=handle?110:14;
 const dimX=x+width+34;
 const adjust=handle?'<g class="chassis-dimension" data-chassis-grip role="slider" tabindex="0" aria-label="Cote verticale (mm)" aria-valuemin="1" aria-valuenow="'+value+'">'+
  '<path d="M'+dimX+' '+handle.base+'V'+handle.top+'m-10 12l10 -12 10 12 M'+(dimX-12)+' '+handle.base+'h24" fill="none" stroke="#a45c18" stroke-width="2" vector-effect="non-scaling-stroke"/>'+
  '<circle cx="'+dimX+'" cy="'+handle.top+'" r="13" fill="#a45c18"/><text x="'+(dimX+18)+'" y="'+(handle.top+5)+'" font-size="17" fill="#683916">'+dimensions.format(value)+' mm</text></g>':'';
 return '<svg viewBox="'+[x-14,y-20,width+14+gutter,height+40].join(' ')+'" role="img" aria-label="Tracé du DXF">'+
  '<path d="'+shape.path+'" fill="none" stroke="#263c48" stroke-width="1" vector-effect="non-scaling-stroke"/>'+adjust+'</svg>';
}

export function placementDimensions(width,height,thickness,orientation){
 if(orientation==='flat')return [width,height,thickness];
 if(orientation==='edge')return [height,thickness,width];
 return [width,thickness,height];
}

function placementMarkup({length,depth,height,x,y,margin,thickness,orientation},element,azimuth,elevation,translate){
 const w=Number(element?.width),h=Number(element?.height);
 if(![length,depth,height,w,h].every(positive))return '';
 const thicknessValue=positive(thickness)?Number(thickness):0;
 const [l,d,z]=placementDimensions(w,h,thicknessValue,orientation);
 const L=Number(length),D=Number(depth),H=Number(height),M=Math.max(0,Number(margin)||0),X=x==null?M:Number(x),Y=y==null?M:Number(y);
 const a=azimuth*Math.PI/180,b=elevation*Math.PI/180;
 const extent=[Math.max(L,X+l+M),Math.max(D,Y+d+M),Math.max(H,z+M)];
 const scale=260/Math.hypot(...extent);
 const point=([x,y,z])=>{
  x-=extent[0]/2;y-=extent[1]/2;z-=extent[2]/2;
  return [210+scale*(x*Math.cos(a)+y*Math.sin(a)),170+scale*((x*Math.sin(a)-y*Math.cos(a))*Math.sin(b)-z*Math.cos(b))];
 };
 const polygon=(points,fill,stroke,dash='')=>'<polygon points="'+points.map(p=>point(p).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.8" '+dash+'/>';
 const box=(x,y,l,d,h,color,fill,dash='')=>{
  const base=[[x,y,0],[x+l,y,0],[x+l,y+d,0],[x,y+d,0]],top=base.map(([x,y])=>[x,y,h]);
  return polygon(base,fill,color,dash)+polygon(top,fill,color,dash)+
   base.map((p,i)=>'<line x1="'+point(p)[0]+'" y1="'+point(p)[1]+'" x2="'+point(top[i])[0]+'" y2="'+point(top[i])[1]+'" stroke="'+color+'" '+dash+'/>').join('');
 };
 const fits=X>=M&&Y>=M&&X+l+M<=L&&Y+d+M<=D&&z+M<=H;
 const color=fits?'#075e71':'#a71930';
 const status=fits?(thicknessValue?'L’élément tient dans l’enveloppe saisie.':'Encombrement apparent compatible. Renseigner l’épaisseur de l’élément.'):'L’élément dépasse l’enveloppe saisie.';
 return '<svg viewBox="0 0 420 340" role="img" aria-label="Implantation géométrique schématique">'+
  box(0,0,L,D,H,'#526c7c','none')+box(X,Y,l,d,z,color,color+'33')+
  (M?box(X-M,Y-M,l+2*M,d+2*M,z+M,'#a45c18','none','stroke-dasharray="4 3"'):'')+'</svg>'+
  '<p role="status">'+esc(translate(status))+'</p>';
}

export function mountChassis(host,project,save,translate=s=>s){
 const tr=s=>esc(translate(s));
 let settings=structuredClone(project?.chassisStorage??{});
 settings.configurations??={};
 let view='plate',azimuth=35,elevation=28,request=0,drag=null,currentPlan=null;
 const catalogue=new Map(chassisCatalogue.map(record=>[record.id,record]));
 const option=(id,label,active)=>'<option value="'+esc(id)+'"'+(id===active?' selected':'')+'>'+esc(label)+'</option>';
 const input=(key,label,value,number='')=>'<label class="field">'+tr(label)+number+'<input data-chassis-field="'+esc(key)+'" type="number" min="0" step="any" value="'+esc(value??'')+'"></label>';
 const profile=()=>catalogue.get(settings.chassis)??chassisCatalogue[0];
 const configuration=()=>{
  const id=profile().id;
  return Object.hasOwn(settings.configurations,id)?settings.configurations[id]:(settings.configurations[id]={});
 };
 const element=()=>project?.elements.find(item=>item.id===configuration().element);
 const status=()=>host.querySelector('[data-chassis-status]');
 const sharedKey='variable-28040';
 const heightReference=1200;
 const currentHeight=()=>Number(configuration()[sharedKey]??configuration()['variable-2807E']??heightReference);
 const adjustable=record=>record.id==='*U212';
 function drawPlan(){
  const target=host.querySelector('[data-chassis-drawing]');
  if(!target||!currentPlan)return;
  target.innerHTML=drawing(currentPlan.views[view]??currentPlan.plate,currentHeight(),heightReference);
 }
 function changeHeight(value){
  configuration()[sharedKey]=Math.max(1,Math.round(value));
  const input=host.querySelector('[data-chassis-field="'+sharedKey+'"]');
  if(input)input.value=configuration()[sharedKey];
  drawPlan();
 }
 function persist(){
  if(project&&!save(settings)&&status())status().textContent=translate('Impossible d’enregistrer la configuration.');
 }
 async function renderPlan(record){
  const stamp=++request,target=host.querySelector('[data-chassis-plan]');
  currentPlan=null;
  if(!record.plan){target.textContent=translate('Mention d’archive. Aucun tracé associé identifié.');return;}
  try{
   if(!planCache.has(record.plan)){
    const pending=fetch(new URL('./chassis-plans/'+record.plan,import.meta.url)).then(response=>{
     if(!response.ok)throw Error('Plan indisponible.');
     return response.json();
    }).catch(error=>{planCache.delete(record.plan);throw error;});
    planCache.set(record.plan,pending);
   }
   const plan=await planCache.get(record.plan);
   if(stamp!==request||!target.isConnected)return;
   currentPlan=plan;
   target.innerHTML='<div class="row">'+Object.keys(labels).filter(key=>key==='plate'||plan.views[key]).map(key=>
    '<button type="button" data-view="'+key+'" aria-pressed="'+(key===view)+'">'+tr(labels[key])+'</button>').join('')+'</div><div data-chassis-drawing></div>';
   drawPlan();
  }catch{if(stamp===request&&target.isConnected)target.textContent=translate('Plan indisponible.');}
 }
 function refreshPlacement(){
  const node=host.querySelector('[data-chassis-placement]');
  if(node)node.innerHTML=placementMarkup(configuration(),element(),azimuth,elevation,translate);
 }
 function render(){
  const record=profile(),cfg=configuration();
  const list=project?.elements??[];
  const variables=(adjustable(record)?record.dimensions.slice(0,1):record.dimensions).map((dimension,i)=>
   '<div>'+input('variable-'+dimension.id,dimension.axis==='vertical'?'Cote verticale':'Cote horizontale',adjustable(record)?currentHeight():cfg['variable-'+dimension.id]??dimension.reference,' '+(i+1)+' (mm)')+
   '<small>'+tr('Référence DXF')+' · '+dimensions.format(dimension.reference)+' mm</small></div>').join('');
  host.innerHTML='<section class="panel"><h2>'+tr('Catalogue des châssis internes')+'</h2>'+
   '<label class="field">'+tr('Châssis')+'<select data-chassis>'+chassisCatalogue.map(item=>option(item.id,item.name,record.id)).join('')+'</select></label>'+
   '<div class="chassis-plan" data-chassis-plan></div>'+
   (variables?'<h3>'+tr('Cotes variables')+'</h3><p>'+tr('Les cotes du DXF correspondent à la position dessinée. Les plages de réglage ne sont pas cotées.')+'</p><div class="form-grid">'+variables+'</div>':'')+'</section>'+
   (project?'<section class="panel"><h2>'+tr('Placement schématique d’un élément')+'</h2><p>'+tr('Saisir l’enveloppe utile mesurée et la position souhaitée. La comparaison porte sur la géométrie.')+'</p>'+
    '<label class="field">'+tr('Élément du projet')+'<select data-chassis-element>'+option('','—',cfg.element??'')+
    list.map(item=>option(item.id,[item.name,item.elementName].filter(Boolean).join(' · '),cfg.element)).join('')+'</select></label>'+
    '<div class="form-grid">'+[['length','Longueur (mm)'],['depth','Profondeur (mm)'],['height','Hauteur (mm)'],['margin','Marge latérale et haute (mm)'],['thickness','Épaisseur de l’élément (mm)'],['x','Position longitudinale (mm)'],['y','Position en profondeur (mm)']].map(([key,label])=>input(key,label,cfg[key]??(['x','y'].includes(key)?cfg.margin:undefined))).join('')+'</div>'+
    '<label class="field">'+tr('Orientation de pose')+'<select data-chassis-orientation>'+
    [['vertical','Vertical'],['edge','Sur la tranche'],['flat','À plat']].map(([key,label])=>option(key,translate(label),cfg.orientation??'vertical')).join('')+'</select></label>'+
    '<div class="row"><label class="field">'+tr('Rotation horizontale')+'<input type="range" data-chassis-angle min="-180" max="180" value="'+azimuth+'"></label>'+
    '<label class="field">'+tr('Inclinaison verticale')+'<input type="range" data-chassis-tilt min="-80" max="80" value="'+elevation+'"></label></div>'+
    '<div class="chassis-placement" data-chassis-placement></div><p data-chassis-status role="status"></p></section>':'');
  renderPlan(record);
  refreshPlacement();
 }
 host.onclick=event=>{const button=event.target.closest('[data-view]');if(button){view=button.dataset.view;renderPlan(profile());}};
 host.onchange=event=>{
  const input=event.target;
  if(input.hasAttribute('data-chassis')){settings.chassis=input.value;view='plate';persist();render();return;}
  if(input.hasAttribute('data-chassis-element'))configuration().element=input.value;
  else if(input.hasAttribute('data-chassis-orientation'))configuration().orientation=input.value;
  else if(input.dataset.chassisField)configuration()[input.dataset.chassisField]=input.value===''?null:input.valueAsNumber;
  else return;
  persist();
  if(input.dataset.chassisField===sharedKey&&adjustable(profile()))drawPlan();
  refreshPlacement();
 };
 host.onpointerdown=event=>{
  if(!event.target.closest('[data-chassis-grip]'))return;
  const svg=event.target.closest('svg'),shown=currentPlan?.views[view]??currentPlan?.plate;
  const matrix=svg?.getScreenCTM();
  if(!matrix||!shown?.adjustment)return;
  event.preventDefault();
  drag={id:event.pointerId,y:event.clientY,value:currentHeight(),factor:matrix.d*shown.adjustment.scale};
  host.setPointerCapture(event.pointerId);
 };
 host.onpointermove=event=>{
  if(drag?.id===event.pointerId&&drag.factor>0)changeHeight(drag.value+(drag.y-event.clientY)/drag.factor);
 };
 host.onpointerup=host.onpointercancel=event=>{
  if(drag?.id!==event.pointerId)return;
  drag=null;persist();
 };
 host.onkeydown=event=>{
  if(!event.target.closest('[data-chassis-grip]')||!['ArrowUp','ArrowDown'].includes(event.key))return;
  event.preventDefault();
  changeHeight(currentHeight()+(event.key==='ArrowUp'?1:-1)*(event.shiftKey?100:10));
  host.querySelector('[data-chassis-grip]')?.focus();
  persist();
 };
 host.oninput=event=>{
  if(event.target.hasAttribute('data-chassis-angle'))azimuth=event.target.valueAsNumber;
  else if(event.target.hasAttribute('data-chassis-tilt'))elevation=event.target.valueAsNumber;
  else return;
  refreshPlacement();
 };
 render();
}
