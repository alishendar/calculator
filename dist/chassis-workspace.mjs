import {chassisCatalogue} from './chassis-catalog.mjs';
import {esc} from './facade-report.mjs';

const dimensions=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:1});
const planCache=new Map();
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0;
const labels={plate:'Planche DXF',top:'Vue de dessus',side:'Vue de côté',front:'Élévation'};

function drawing(view){
 const [x,y,width,height]=view.viewBox;
 return '<svg viewBox="'+[x-14,y-14,width+28,height+28].join(' ')+'" role="img" aria-label="Tracé du DXF">'+
  '<path d="'+view.path+'" fill="none" stroke="#263c48" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>';
}

function placementMarkup({length,depth,height,x,y},element,azimuth,elevation,translate){
 const w=Number(element?.width),h=Number(element?.height);
 if(![length,depth,height,w,h].every(positive))return '';
 const L=Number(length),D=Number(depth),H=Number(height),X=Number(x)||0,Y=Number(y)||0;
 const a=azimuth*Math.PI/180,b=elevation*Math.PI/180;
 const scale=285/Math.max(L+w,D,H+h);
 const point=([x,y,z])=>{
  x-=L/2;y-=D/2;z-=H/2;
  return [210+scale*(x*Math.cos(a)+y*Math.sin(a)),170+scale*((x*Math.sin(a)-y*Math.cos(a))*Math.sin(b)-z*Math.cos(b))];
 };
 const polygon=(points,fill,stroke)=>'<polygon points="'+points.map(p=>point(p).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.8"/>';
 const base=[[0,0,0],[L,0,0],[L,D,0],[0,D,0]],top=base.map(([x,y])=>[x,y,H]);
 const fits=X>=0&&Y>=0&&X+w<=L&&Y<=D&&h<=H;
 const elementColor=fits?'#075e71':'#a71930';
 return '<svg viewBox="0 0 420 340" role="img" aria-label="Implantation géométrique schématique">'+
  polygon(base,'#e0e8eb','#526c7c')+
  base.map((p,i)=>'<line x1="'+point(p)[0]+'" y1="'+point(p)[1]+'" x2="'+point(top[i])[0]+'" y2="'+point(top[i])[1]+'" stroke="#526c7c"/>').join('')+
  polygon(top,'none','#526c7c')+
  polygon([[X,Y,0],[X+w,Y,0],[X+w,Y,h],[X,Y,h]],elementColor+'33',elementColor)+'</svg>'+
  '<p role="status">'+esc(translate(fits?'L’élément tient dans l’enveloppe saisie.':'L’élément dépasse l’enveloppe saisie.'))+'</p>';
}

export function mountChassis(host,project,save,translate=s=>s){
 const tr=s=>esc(translate(s));
 let settings=structuredClone(project?.chassisStorage??{});
 settings.configurations??={};
 let view='plate',azimuth=35,elevation=28,request=0;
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
 function persist(){
  if(project&&!save(settings)&&status())status().textContent=translate('Impossible d’enregistrer la configuration.');
 }
 async function renderPlan(record){
  const stamp=++request,target=host.querySelector('[data-chassis-plan]');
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
   const shown=plan.views[view]??plan.plate;
   target.innerHTML='<div class="row">'+Object.keys(labels).filter(key=>key==='plate'||plan.views[key]).map(key=>
    '<button type="button" data-view="'+key+'" aria-pressed="'+(key===view)+'">'+tr(labels[key])+'</button>').join('')+'</div>'+drawing(shown);
  }catch{if(stamp===request&&target.isConnected)target.textContent=translate('Plan indisponible.');}
 }
 function refreshPlacement(){
  const node=host.querySelector('[data-chassis-placement]');
  if(node)node.innerHTML=placementMarkup(configuration(),element(),azimuth,elevation,translate);
 }
 function render(){
  const record=profile(),cfg=configuration();
  const list=project?.elements??[];
  const variables=record.dimensions.map((dimension,i)=>
   '<div>'+input('variable-'+dimension.id,dimension.axis==='vertical'?'Cote verticale':'Cote horizontale',cfg['variable-'+dimension.id]??dimension.reference,' '+(i+1)+' (mm)')+
   '<small>'+tr('Référence DXF')+' · '+dimensions.format(dimension.reference)+' mm</small></div>').join('');
  host.innerHTML='<section class="panel"><h2>'+tr('Catalogue des châssis internes')+'</h2>'+
   '<label class="field">'+tr('Châssis')+'<select data-chassis>'+chassisCatalogue.map(item=>option(item.id,item.name,record.id)).join('')+'</select></label>'+
   '<div class="chassis-plan" data-chassis-plan></div>'+
   (variables?'<h3>'+tr('Cotes variables')+'</h3><p>'+tr('Les cotes du DXF correspondent à la position dessinée. Les plages de réglage ne sont pas cotées.')+'</p><div class="form-grid">'+variables+'</div>':'')+'</section>'+
   (project?'<section class="panel"><h2>'+tr('Placement schématique d’un élément')+'</h2><p>'+tr('Saisir l’enveloppe utile mesurée et la position souhaitée. La comparaison porte sur la géométrie.')+'</p>'+
    '<label class="field">'+tr('Élément du projet')+'<select data-chassis-element>'+option('','—',cfg.element??'')+
    list.map(item=>option(item.id,[item.name,item.elementName].filter(Boolean).join(' · '),cfg.element)).join('')+'</select></label>'+
    '<div class="form-grid">'+[['length','Longueur utile (mm)'],['depth','Profondeur utile (mm)'],['height','Hauteur utile (mm)'],['x','Position longitudinale (mm)'],['y','Position en profondeur (mm)']].map(([key,label])=>input(key,label,cfg[key])).join('')+'</div>'+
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
  else if(input.dataset.chassisField)configuration()[input.dataset.chassisField]=input.value===''?null:input.valueAsNumber;
  else return;
  persist();refreshPlacement();
 };
 host.oninput=event=>{
  if(event.target.hasAttribute('data-chassis-angle'))azimuth=event.target.valueAsNumber;
  else if(event.target.hasAttribute('data-chassis-tilt'))elevation=event.target.valueAsNumber;
  else return;
  refreshPlacement();
 };
 render();
}
