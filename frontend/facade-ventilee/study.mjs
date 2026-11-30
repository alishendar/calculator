const sottasElement=new URLSearchParams(window.location.search).get('sottasElement');
const sottasStorageKey='trame-study-v1'+(sottasElement?':'+sottasElement:'');
import {checkCladding,claddingSupport,massFor,productFor,GRAVITY} from './cladding.mjs?v=grille-cas-charges';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data,state,windRows=[],ready=false,tab='frame',updating=false,lastSignature='',lastLang='';
const fresh=()=>({version:1,active:false,mode:'custom',productId:'SP_27_111-Acier-0.7',customName:'',customMass:25,span:1.2,spansCount:1,limit:300,endSupport:40,midSupport:60,confirmed:false,resistanceMode:'table',manualCapacity:'',manualReference:'',windState:null,pressureKey:'',suctionKey:'',appliedWind:null,appliedMass:null});
const n=(v,d=3)=>Number(v).toLocaleString(({fr:'fr-CH',de:'de-CH',en:'en-GB',es:'es-ES'})[window.TrameI18n?.lang||'fr'],{maximumFractionDigits:d,useGrouping:false});
const option=(v,text,current)=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?' selected':'')+'>'+esc(text)+'</option>';
const field=(id,label,value,unit='',type='number')=>'<label>'+label+(unit?' · '+unit:'')+'<input id="'+id+'" type="'+type+'"'+(type==='number'?' min="0" step="any"':' maxlength="500" data-no-translate')+' value="'+esc(value)+'"></label>';
const select=(id,label,opts,current)=>'<label>'+label+'<select id="'+id+'">'+opts.map(([v,t])=>option(v,t,current)).join('')+'</select></label>';
const currentPressure=()=>$('w').value.trim()===''?NaN:Number($('w').value),key=r=>JSON.stringify([r.zone,r.case,r.angle,r.ce,r.ci,r.p]);
const windContext=()=>{const model=window.TrameApp.capture();return {direction:model.wind,seismic:Boolean(model.seismic)};};
const checkWind=(settings,support)=>checkCladding(data,settings,currentPressure(),support,windContext());
const windDirection=()=>windContext().direction==='suction'?'Succion':'Pression';
const supportNow=()=>claddingSupport(window.TrameApp.getState(),state.pose,Number(state.spansCount));
const poseField=id=>select(id,'Sens de pose des nervures',[['','Choisir le sens de pose'],['V','Vertical'],['H','Horizontal']],state.pose||'');
function setPose(event){state.pose=event.target.value;state.confirmed=false;save();render();}
function supportText(s){
 if(!s.span)return 'Géométrie des filières à renseigner';
 return s.rail+' · filières '+(s.axis==='H'?'horizontales':'verticales')+' · entraxe maximal '+n(s.span,3)+' m';
}
function comparison(product,support){
 if(!product || state.resistanceMode!=='table')return '';
 const variants=data.products.filter(p=>p.name===product.name&&p.material===product.material&&p.finish===product.finish)
  .sort((a,b)=>a.thickness-b.thickness);
 const format=value=>Number.isFinite(value)?n(value):'—';
 const rows=variants.map(p=>{
  const r=checkWind({...state,productId:p.id},support);
  const fail=r.narrow||r.loadPass===false;
  const status=(fail?(r.narrow?'Appuis insuffisants':'Charge admissible dépassée'):r.pass?'OK':r.loadPass?'Charge OK · montage à confirmer':r.issues.join(' '))+
   (r.belowMinimum?' · comparaison à la portée minimale de '+n(r.referenceSpan,2)+' m':'');
  return '<tr class="'+(fail?'cladding-fail':r.pass?'cladding-pass':'')+'"><th scope="row">'+esc(p.name)+' · '+n(p.thickness,2)+' mm</th><td>'+format(r.referenceSpan)+'</td><td>'+format(r.capacity)+'</td><td>'+format(r.table?.endSupport)+'</td><td>'+format(r.spansCount>1?r.table?.support:null)+'</td><td>'+(r.loadPass===null?'—':n(100*r.eta,1)+' %')+'</td><td>'+esc(status)+'</td><td>'+(r.table?'<a href="data/sp27-statique.pdf#page='+r.table.page+'" target="_blank" rel="noopener">Fiche p. '+r.table.page+'</a>':'—')+'</td></tr>';
 });
 return '<section class="studyCard"><h2>Comparaison des tôles</h2><p>'+esc(product.name+' · '+product.material+' · '+product.finish)+' · '+windDirection()+' · vent caractéristique '+format(currentPressure())+' kN/m²</p><div class="studyTable"><table><thead><tr>'+['Profil · épaisseur','Portée tabulée (m)','Charge admissible (kN/m²)','Appui de rive min. (mm)','Appui intermédiaire min. (mm)','Utilisation','Résultat','Source'].map(s=>'<th scope="col">'+s+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div></section>';
}
function save(mark=true){if(mark)state.active=true;try{localStorage.setItem(sottasStorageKey,JSON.stringify(state));}catch{} $('printReport').innerHTML='';window.TrameApp?.syncAttestation();}
function applyLanguage(){window.TrameI18n?.apply();}
function weight(){const p=productFor(data,state),mass=massFor(data,state),families=[...new Set(data.products.map(p=>p.name))],family=p?.name||'SP 27/111',variants=data.products.filter(p=>p.name===family),model=window.TrameApp.getState()?.v,actual=model?(model.gu==='kg'?model.g:model.g*1000/GRAVITY):null;
 $('weightContent').innerHTML='<div class="studyGrid"><section class="studyCard"><h2>Définir le revêtement</h2>'+select('claddingMode','Origine de la masse',[['bank','Banque de fiches techniques'],['custom','Revêtement personnalisé']],state.mode)+(state.mode==='bank'?select('claddingFamily','Profil',families.map(x=>[x,x]),family)+select('claddingProduct','Matériau · épaisseur · finition',variants.map(p=>[p.id,p.material+' · '+n(p.thickness,2)+' mm · '+p.finish+' · '+n(p.mass,2)+' kg/m²']),p?.id):field('customCladdingName','Nom du revêtement',state.customName,'','text')+field('customCladdingMass','Masse surfacique',state.customMass,'kg/m²'))+poseField('weightPose')+'<button id="applyCladdingMass" class="primary">Appliquer le poids à l’ossature</button><p class="studyFoot">La masse est transférée sans facteur de charge. Les facteurs ELU et ELS restent ceux de l’ossature.</p></section><section class="studyCard"><h2>Poids du revêtement</h2><div class="studyValue">'+(mass===null?'—':n(mass,2))+' <small>kg/m²</small></div><p>'+(mass===null?'Masse indisponible.':n(mass*GRAVITY/1000,4)+' kN/m² · g = m × 9,80665 / 1000')+'</p><div class="studyNotice">Masse actuellement utilisée dans l’ossature : <b>'+(actual===null?'—':n(actual,2))+' kg/m²</b></div>'+(state.mode==='bank'&&p?'<img class="claddingImage" src="'+esc(p.image)+'" alt="Profil du revêtement"><p><b data-no-translate>'+esc(p.name)+' · '+esc(p.material)+'</b><br>'+n(p.thickness,2)+' mm · '+esc(p.finish)+'</p><a href="data/'+esc(p.source)+'#page='+p.page+'" target="_blank" rel="noopener">Ouvrir la fiche technique</a><p class="studyFoot">Source : '+esc(p.source)+' · page '+p.page+'</p><div class="studyNotice">'+(p.tableId?'<button type="button" id="checkMontanaWind">Vérifier le vent avec le tableau Montana</button>':'Masse documentée ; tableau de charges non fourni pour cette variante.')+'</div>':'<p>Le poids seul ne définit pas la résistance du revêtement.</p>')+'<p class="studyFoot">'+data.products.length+' variantes documentées. Les masses perforées proviennent des fiches statiques correspondantes.</p></section></div>';
 if($('checkMontanaWind'))$('checkMontanaWind').onclick=()=>openTab('cladding');
 $('weightPose').onchange=setPose;
 $('claddingMode').onchange=()=>{state.mode=$('claddingMode').value;state.confirmed=false;save();render();};if(state.mode==='bank'){$('claddingFamily').onchange=()=>{state.productId=data.products.find(p=>p.name===$('claddingFamily').value).id;state.confirmed=false;save();render();};$('claddingProduct').onchange=()=>{state.productId=$('claddingProduct').value;state.confirmed=false;save();render();};}else{for(const [id,k]of [['customCladdingName','customName'],['customCladdingMass','customMass']])$(id).onchange=()=>{state[k]=$(id).value;save();render();};}
 $('applyCladdingMass').onclick=()=>{const mass=massFor(data,state);if(mass===null)return;state.appliedMass={mass,productId:state.mode==='bank'?state.productId:null,name:state.mode==='bank'?productFor(data,state)?.name:state.customName};save();window.TrameApp.setActions({mass});render();};
}
function sketch(count,span){const x=i=>60+i*760/count;return '<svg class="supportSketch" viewBox="0 0 880 125" role="img" aria-label="Schéma des portées du revêtement"><line x1="60" y1="42" x2="820" y2="42" stroke="#4d6b55" stroke-width="6"/>'+Array.from({length:count+1},(_,i)=>'<path d="M'+x(i)+' 46l-12 20h24Z" fill="#72866a"/>').join('')+Array.from({length:count},(_,i)=>'<text x="'+(x(i)+x(i+1))/2+'" y="100" text-anchor="middle" fill="#4d6b55" font-size="18">L = '+(span?n(span,3):'—')+' m</text>').join('')+'</svg>';}
function cladding(){const support=supportNow(),p=productFor(data,state),result=checkWind(state,support),t=result.table,issues=result.issues,capacity=result.capacity;
 $('claddingContent').innerHTML='<div class="studyGrid"><section class="studyCard"><h2>Portées et appuis</h2><p><b data-no-translate>'+esc(state.mode==='bank'&&p?p.name+' · '+p.material+' · '+n(p.thickness,2)+' mm · '+p.finish:state.customName||'Revêtement personnalisé')+'</b></p><button id="chooseCladding">Choisir le revêtement dans Poids propre</button>'+select('claddingResistanceMode','Origine de la charge admissible',[['table','Fiche de la banque'],['manual','Valeur documentée saisie']],state.resistanceMode)+'<div class="studyFields">'+poseField('claddingPose')+'<div><strong>Support extérieur du revêtement</strong><p>'+esc(supportText(support))+'</p></div>'+select('claddingSpans','Nombre de travées égales',[[1,'1 travée · 2 appuis'],[2,'2 travées · 3 appuis'],[3,'3 travées · 4 appuis']],state.spansCount)+select('claddingLimit','Limite de flèche',[[150,'L/150'],[300,'L/300']],state.limit)+field('claddingEndSupport','Largeur appuis aux extrémités',state.endSupport,'mm')+(Number(state.spansCount)>1?field('claddingMidSupport','Largeur appuis intermédiaires',state.midSupport,'mm'):'')+'</div>'+sketch(Number(state.spansCount),support.span)+(state.resistanceMode==='manual'?field('claddingManualCapacity','Charge admissible caractéristique',state.manualCapacity,'kN/m²')+field('claddingManualReference','Référence et conditions de la valeur admissible',state.manualReference,'','text'):'')+(windContext().direction==='suction'&&state.resistanceMode==='table'&&t?field('claddingSuctionReference','Référence justifiant la fiche sous succion',state.suctionReference??'','','text'):'')+'<label><input id="claddingConfirmed" type="checkbox"'+(state.confirmed?' checked':'')+'>Montage, portées égales, continuité et sens de charge conformes à la fiche.</label><p class="studyFoot">Le sens de pose, la position positive ou négative et les perforations doivent correspondre au tableau. Une fiche en position positive ne justifie pas automatiquement un chargement inversé.</p></section><section class="studyCard"><h2>Contrôle du vent · Tableau Montana</h2><p>'+windDirection()+'</p><div class="studyValue">'+(Number.isFinite(currentPressure())?n(currentPressure()):'—')+' <small>kN/m² · vent caractéristique</small></div><p>Façade verticale : le poids est parallèle au panneau ; le contrôle de flexion transverse porte sur le vent. Le poids reste transmis à l’ossature.</p>'+(issues.length?'<div class="studyNotice warning"><b>Contrôle indisponible</b><ul>'+issues.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul></div>':'<div class="studyCheck '+(result.pass?'pass':'fail')+'"><h2>'+(result.pass?'Charge admissible non dépassée':'Charge admissible dépassée')+'</h2><div class="studyValue">η = '+n(result.eta)+'</div><p>'+n(result.demand)+' / '+n(capacity)+' kN/m²</p></div>')+(t?'<p>Portée retenue dans le tableau : <b>'+(result.referenceSpan==null?'—':n(result.referenceSpan,2))+' m</b> · '+Number(state.spansCount)+' travée(s) · L/'+Number(state.limit)+'</p><p>Appuis requis : extrémités '+t.endSupport+' mm'+(Number(state.spansCount)>1?' ; intermédiaires '+t.support+' mm':'')+'.</p><p class="studyFoot">'+(t.spanLimit?'Lgr = '+n(t.spanLimit,2)+' m : limite indiquée pour les éléments porteurs de toitures/planchers sans revêtement répartiteur. Ce contrôle concerne uniquement une façade verticale.':'')+'</p><a href="data/sp27-statique.pdf#page='+t.page+'" target="_blank" rel="noopener">Ouvrir le tableau statique</a><p class="studyFoot">Source : '+esc(t.code)+' · page '+t.page+'</p><details><summary>Valeurs exactes de la fiche</summary><div class="studyTable"><table><thead><tr><th>Portée m</th><th>L/150 · kN/m²</th><th>L/300 · kN/m²</th></tr></thead><tbody>'+t.spans.map((span,i)=>'<tr'+(span===result.referenceSpan?' style="font-weight:bold"':'')+'><td>'+n(span,2)+'</td>'+t.rows.map(row=>'<td>'+n(row.values[i],2)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>':'')+'<div class="studyNotice">Les tableaux intègrent leurs coefficients de sécurité. Comparaison aux charges caractéristiques, sans appliquer une seconde fois γQ. Pour une portée plus courte que le minimum, la comparaison utilise la première colonne. Entre deux colonnes, elle utilise la portée supérieure.</div><p class="studyFoot">Prédimensionnement selon la fiche. Fixations, recouvrements, arrachement, effets locaux et résistance globale du revêtement ne sont pas vérifiés par ce seul contrôle.</p></section></div>';
 $('claddingContent').insertAdjacentHTML('beforeend',comparison(p,support));
 $('claddingPose').onchange=setPose;
 $('chooseCladding').onclick=()=>openTab('weight');for(const [id,k]of [['claddingResistanceMode','resistanceMode'],['claddingSpans','spansCount'],['claddingLimit','limit'],['claddingEndSupport','endSupport'],['claddingMidSupport','midSupport'],['claddingManualCapacity','manualCapacity'],['claddingManualReference','manualReference'],['claddingSuctionReference','suctionReference'],['claddingConfirmed','confirmed']])if($(id))$(id).onchange=()=>{state[k]=$(id).type==='checkbox'?$(id).checked:$(id).value;if(k==='confirmed')state.confirmedFor=confirmationKey();else state.confirmed=false;save();render();};

}
const sottasOrigin=location.origin;
let projectActions=null;
const embedded=Boolean(sottasElement&&window.parent!==window);
const hostMenu=embedded&&new URLSearchParams(location.search).get('sottasMenu')==='1';
const tabs=['wind','weight',...(hostMenu?[]:['cases']),'frame','rails','cladding'];
function openTab(name){
 if(hostMenu){
  window.parent.postMessage({type:'sottas-ventile-open-tab',tab:name},sottasOrigin);
 }else show(name);
}

const factorIds=['gg','gw','sg','sq'];
const activeCase=()=>state.cases?.find(item=>item.id===state.caseId);
function saveActiveCase(){
 const item=activeCase();
 if(!item)return;
 item.factors=Object.fromEntries(factorIds.map(id=>[id,$(id).value]));
 item.wind=window.TrameApp.capture().wind;
 item.seismic=window.TrameApp.capture().seismic;
 item.pressure=$('w').value;
 item.windKey=state.sottasWindKey??'';
 item.appliedWind=state.appliedWind;
}
function caseControls(){
 const item=activeCase();
 $('caseControls').innerHTML=select('ventileCase','Cas actif',(state.cases??[]).map(c=>[c.id,c.name]),item?.id)+
  '<div class="studyFields">'+field('ventileCaseName','Nom du cas',item?.name??'','','text')+
  '<div><strong>Vent utilisé</strong><p>'+esc(state.appliedWind?.label??windDirection()+' · '+(Number.isFinite(currentPressure())?n(currentPressure())+' kN/m²':'à renseigner'))+
  '</p><button type="button" id="caseWind">Modifier dans Actions SIA</button></div></div>'+
  '<button type="button" id="addVentileCase">Ajouter un cas</button>';
 $('ventileCaseName').onchange=event=>{if(item&&event.target.value.trim()){item.name=event.target.value.trim();save();}caseControls();};
 $('caseWind').onclick=()=>openTab('wind');
 $('addVentileCase').onclick=()=>{
  saveActiveCase();
  const id=crypto.randomUUID();
  (state.cases??=[]).push({id,name:'Cas '+(state.cases.length+1)});
  state.caseId=id;
  saveActiveCase();save();caseControls();
  $('ventileCaseName').focus();
 };
 $('ventileCase').onchange=event=>{
  const target=state.cases.find(c=>c.id===event.target.value);
  if(!target||target===item)return;
  saveActiveCase();state.caseId=target.id;
  state.sottasWindKey=target.windKey;
  state.appliedWind=target.appliedWind;
  state.confirmed=false;
  for(const id of factorIds)$(id).value=target.factors[id];
  $('w').value=target.pressure;
  window.TrameApp.setActions({wind:target.wind,seismic:target.seismic??null});
  save();render();
  $('ventileCase').focus();
 };
}
function initializeCases(){
 if(hostMenu||activeCase())return;
 const id='initial';
 state.cases=[{id,name:'Cas 1'}];
 state.caseId=id;
 saveActiveCase();
}
function installCaseTabs(){
 const frame=$('study-frame'),factors=frame.querySelector('.loadFactors');
 const setup=factors.closest('section');
 setup.querySelector('h2').textContent='Reprise des charges verticales';
 $('g').closest('label').hidden=true;
 const windControls=document.createElement('section');
 windControls.id='manualWindControls';
 windControls.className='studyCard';
 windControls.setAttribute('data-no-units','');
 windControls.innerHTML='<h2>Vent caractéristique appliqué</h2>';
 windControls.append($('w').closest('label'),frame.querySelector('[data-wind]').parentElement);
 $('windTransfer').after(windControls);
 $('w').setAttribute('form','form');
 $('w').addEventListener('change',()=>{saveActiveCase();save();window.TrameApp.refresh();});
 if(hostMenu){factors.hidden=true;return;}
 const cases=document.createElement('main');
 cases.id='study-cases';cases.className='studyPage';cases.hidden=true;
 cases.innerHTML='<div class="intro"><div><h1>Cas de charges ELU / ELS</h1></div></div><section class="studyCard"><div id="caseControls"></div></section><section class="studyCard"></section>';
 frame.before(cases);cases.lastElementChild.append(factors);
 for(const id of factorIds){
  $(id).setAttribute('form','form');
  $(id).addEventListener('change',()=>{saveActiveCase();save();window.TrameApp.refresh();});
 }
 const selector=document.createElement('button');
 selector.type='button';selector.dataset.studyTab='cases';selector.textContent='Cas de charges ELU / ELS';
 $('studyNav').querySelector('[data-study-tab="frame"]').before(selector);
}
function seismicChoices(){
 const actions=(projectActions??[]).filter(a=>a.family==='Séisme'&&a.unit==='kN'&&/^sia-seismic:element:[01]$/.test(a.id)&&Number.isFinite(Number(a.value))&&Number(a.value)>0);
 const model=window.TrameApp.getState();
 const active=model?.v.seismic;
 const area=model?.r.A;
 return '<section class="seismic-layout"><div><h3>Séisme · ossature et consoles</h3>'+
  (active?'<p><strong>Cas actif · '+esc(active.label)+'</strong> · '+n(active.force)+' kN · '+(active.sign>0?'+X':'−X')+'<br>Charge répartie équivalente : '+n(model.r.qx,4)+' kN/m² sur '+n(area,3)+' m².</p><button type="button" id="clearSeismic">Revenir au vent</button>':'')+
  (actions.length?'<div class="studyFields">'+select('seismicChoice','Force de calcul du projet',[['','Choisir une action'],...actions.map(a=>[a.id,a.name+' · '+n(Number(a.value))+' kN'])],active?.id??'')+
   select('seismicSign','Sens normal dans le repère de la façade',[['','Choisir le sens'],['1','+X · vers le revêtement'],['-1','−X · vers le béton']],active?.sign??'')+'</div>'+
   '<button type="button" id="applySeismic">Appliquer comme charge répartie</button>':
   '<p>Calculez d’abord la force d’un élément non structural dans Actions SIA → Séisme du projet.</p>')+
  '<p class="studyFoot">Choisissez la force correspondant à la façade modélisée. Elle est répartie uniformément sur toute sa surface, en remplacement du vent pour le calcul des efforts de l’ossature et des consoles. Les facteurs de poids restent ceux de l’atelier. Les déplacements ELS et le contrôle sur fiche fabricant restent calculés sous le cas de vent. Les efforts dans le plan et les déplacements imposés de la structure porteuse exigent un modèle distinct.</p></div><figure class="seismic-preview" id="seismicPreview"></figure></section>';
}
function bindSeismicChoices(){
 const clear=$('clearSeismic'),button=$('applySeismic');
 if(clear)clear.onclick=()=>window.TrameApp.setActions({seismic:null});
 const force=$('seismicChoice'),sign=$('seismicSign'),preview=$('seismicPreview');
 const available=()=>projectActions?.find(a=>a.id===force?.value);
 const validate=()=>{
  const model=window.TrameApp.getState(),active=model?.v.seismic,action=available();
  const direction=Number(sign?.value),selected=action&&[-1,1].includes(direction);
  const load=selected?{force:Number(action.value),sign:direction}:active;
  if(button)button.disabled=!selected||!model?.r.A;
  if(!model){preview.innerHTML='<figcaption>Renseignez la géométrie de la façade pour afficher le schéma.</figcaption>';return;}
  const caption=load?'Répartition sur le revêtement · '+(load.sign>0?'+X vers le revêtement':'−X vers le béton')+
   '<br>'+n(load.force)+' kN sur '+n(model.r.A,3)+' m² · '+n(load.sign*load.force/model.r.A,4)+' kN/m²':
   'Choisissez une force et un sens pour afficher les flèches.';
  preview.innerHTML=seismicLoadView(model,load?.sign)+'<figcaption aria-live="polite">'+caption+'</figcaption>';
 };
 if(!button){validate();return;}
 force.onchange=sign.onchange=validate;
 validate();
 button.onclick=()=>{
  const action=available();
  if(!action||button.disabled)return;
  window.TrameApp.setActions({seismic:{id:action.id,label:action.name,force:Number(action.value),sign:Number(sign.value)}});
 };
}
function projectWindActions(){
 return (projectActions??[]).filter(a=>a.family==='Vent'&&a.unit==='kN/m²'&&!a.exteriorOnly&&Number.isFinite(Number(a.value))&&Number(a.value)!==0);
}
function applyProjectWind(id){
 const action=projectWindActions().find(a=>a.id===id);
 if(!action)return;
 const value=Number(action.value),direction=value<0?'suction':'pressure';
 state.sottasWindKey=action.id;
 state.manualWind=false;
 state.appliedWind={value:Math.abs(value),wind:direction,label:action.name+' · '+n(value)+' kN/m² (Actions SIA du projet)'};
 save();
 window.TrameApp.setActions({pressure:Math.abs(value),wind:direction,seismic:null});
 projectActionChoices();
 if(sottasElement&&window.parent!==window)window.parent.postMessage({type:'sottas-ventile-wind',id},sottasOrigin);
}
function projectActionChoices(){
 const wind=projectWindActions();
 const groups=new Map();
 for(const action of wind){
  const zone=action.zone||action.name.split(' · ')[1]||action.name;
  if(!groups.has(zone))groups.set(zone,[]);
  groups.get(zone).push(action);
 }
 const cell=action=>action?'<td><button type="button" data-project-wind="'+esc(action.id)+'" aria-pressed="'+(action.id===state.sottasWindKey&&!window.TrameApp.getState()?.v.seismic)+'"><strong>'+n(Number(action.value))+'</strong><small>'+esc(action.name)+'</small></button></td>':'<td>—</td>';
 const extrema=(actions,sign)=>actions.filter(a=>Number(a.value)*sign>0).reduce((best,a)=>!best||Number(a.value)*sign>Number(best.value)*sign?a:best,null);
 const rows=[...groups].map(([zone,actions])=>{
  const pressure=extrema(actions,1),suction=extrema(actions,-1);
  const strongest=Math.abs(Number(pressure?.value??0))>=Math.abs(Number(suction?.value??0))?pressure:suction;
  return '<tr><th scope="row">'+esc(zone)+'</th>'+cell(pressure)+cell(suction)+cell(strongest)+'</tr>';
 }).join('');
 $('projectActionTransfer').innerHTML='<h2>Charges agissant sur la façade</h2>'+
  seismicChoices()+'<h3>Vent</h3>'+
  (rows?'<p>Sélectionnez une pression ou une succion du projet. La charge surlignée est appliquée au modèle.</p><div class="studyTable projectWind"><table><thead><tr><th>Surface</th><th>Pression max. (kN/m²)</th><th>Succion min. (kN/m²)</th><th>Plus forte en valeur absolue (kN/m²)</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p>Aucune pression disponible. Calculez le vent dans Actions SIA de SOTTAS.</p>')+
  (state.appliedWind?'<p>'+ (window.TrameApp.getState()?.v.seismic?'Vent conservé pour l’ELS':'Vent appliqué') +' · '+esc(state.appliedWind.label)+'</p>':'')+
  '<p>Le poids propre du revêtement se définit dans l’onglet Poids propre.</p>';
 bindSeismicChoices();
 $('projectActionTransfer').querySelectorAll('[data-project-wind]').forEach(button=>button.onclick=()=>{
  applyProjectWind(button.dataset.projectWind);
  [...$('projectActionTransfer').querySelectorAll('[data-project-wind]')].find(el=>el.dataset.projectWind===button.dataset.projectWind)?.focus();
 });
}
function windTransfer(){if(sottasElement&&window.parent!==window)projectActionChoices();const choices=windRows.filter(r=>Number.isFinite(r.p)),pressure=choices.filter(r=>r.p>0),suction=choices.filter(r=>r.p<0),label=r=>'Zone '+r.zone+' · φ '+n(r.angle,1)+'° · '+n(r.p)+' kN/m² · '+r.case;
 const facade=rows=>rows.filter(r=>/^[ABCD](?:\d+)?$/.test(r.zone));for(const [name,list,sign]of [['pressureKey',pressure,1],['suctionKey',suction,-1]])if(!list.some(r=>key(r)===state[name])){const candidates=facade(list).length?facade(list):list;state[name]=candidates.length?key(candidates.reduce((a,b)=>sign*b.p>sign*a.p?b:a)):'';}
 $('windTransfer').innerHTML='<h2>Choisir le vent à transmettre au calcul</h2>'+(choices.length?'<div class="studyFields">'+select('windPressureChoice','Cas de pression',pressure.map(r=>[key(r),label(r)]),state.pressureKey)+select('windSuctionChoice','Cas de succion',suction.map(r=>[key(r),label(r)]),state.suctionKey)+'</div><button id="applyWindPressure"'+(!pressure.length?' disabled':'')+'>Appliquer la pression</button><button id="applyWindSuction"'+(!suction.length?' disabled':'')+'>Appliquer la succion</button>':'<p>Compléter et valider les hypothèses du calcul SIA ci-dessous pour obtenir les cas de vent.</p>')+'<p>Le transfert remplace la charge de vent de l’ossature, puis actualise le contrôle du revêtement. Les cas sont examinés séparément, sans additionner pression et succion.</p><p class="studyFoot">Module de référence repris de l’Atelier Profilés. Ses tableaux et explications détaillées sont présentés en français.</p>'+(state.appliedWind?'<div class="studyNotice">Dernier transfert : '+esc(state.appliedWind.label)+'<br>'+(Math.abs(currentPressure()-state.appliedWind.value)>1e-8||window.TrameApp.getState()?.v?.wind!==state.appliedWind.wind?'La charge du modèle a été modifiée depuis ce transfert.':'La charge du modèle correspond à ce transfert.')+'</div>':'');
 for(const [id,name]of [['windPressureChoice','pressureKey'],['windSuctionChoice','suctionKey']])if($(id))$(id).onchange=()=>{state[name]=$(id).value;save();};for(const [id,name,wind]of [['applyWindPressure','pressureKey','pressure'],['applyWindSuction','suctionKey','suction']])if($(id))$(id).onclick=()=>{const row=choices.find(r=>key(r)===state[name]);if(!row)return;state.appliedWind={value:Math.abs(row.p),wind,label:label(row),table:state.windState?.table,ce:row.ce,ci:row.ci,angle:row.angle,zone:row.zone,input:structuredClone(state.windState)};save();window.TrameApp.setActions({pressure:Math.abs(row.p),wind});render();};
}
function syncProjectLoads(){
 if(!embedded)return;
 const values={},mass=massFor(data,state);
 if(mass!==null&&($('gu').value!=='kg'||Number($('g').value)!==mass))values.mass=mass;
 const actions=projectWindActions();
 const action=actions.find(a=>a.id===state.sottasWindKey)??(!state.manualWind&&actions.length===1?actions[0]:null);
 const missingSelection=projectActions!==null&&!action&&Boolean(state.sottasWindKey);
 if(missingSelection){
  state.sottasWindKey='';
  state.appliedWind=null;
  $('w').value='';
  window.TrameApp.refresh();
  save(false);
 }
 if(action){
  const value=Number(action.value),wind=value<0?'suction':'pressure';
  if(currentPressure()!==Math.abs(value)||window.TrameApp.capture().wind!==wind)Object.assign(values,{pressure:Math.abs(value),wind});
  if(state.sottasWindKey!==action.id||state.appliedWind?.value!==Math.abs(value)||state.appliedWind?.wind!==wind){
   state.sottasWindKey=action.id;
   state.appliedWind={value:Math.abs(value),wind,label:action.name+' · '+n(value)+' kN/m² (Actions SIA du projet)'};
   save(false);
  }
 }
 $('g').readOnly=mass!==null;
 $('gu').disabled=mass!==null;
 $('manualWindControls').hidden=Boolean(action);
 $('w').readOnly=Boolean(action);
 if($('display-w'))$('display-w').readOnly=Boolean(action);
 document.querySelectorAll('[data-wind]').forEach(button=>{button.disabled=Boolean(action);});
 if(Object.keys(values).length)window.TrameApp.setActions(values);
}
function confirmationKey(){const s=supportNow();return JSON.stringify([state.productId,state.pose,s.rail,s.axis,s.gaps,state.spansCount,state.limit,state.endSupport,state.midSupport,state.resistanceMode,state.manualCapacity,state.manualReference,state.suctionReference,window.TrameApp.getState()?.v.wind]);}
function render(){if(!data||updating)return;updating=true;try{syncProjectLoads();if(state.confirmed && state.confirmedFor!==confirmationKey()){state.confirmed=false;save(false);}weight();$('applyCladdingMass').hidden=embedded;cladding();windTransfer();if(tab==='cases')caseControls();applyLanguage();}finally{updating=false;}}
function show(name){tab=tabs.includes(name)?name:'frame';for(const id of tabs.filter(id=>id!=='rails'))$('study-'+id).hidden=id!==tab;const rails=$('study-rails');if(rails)rails.hidden=tab!=='rails';document.querySelectorAll('[data-study-tab]').forEach(button=>{if(button.dataset.studyTab===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});render();window.scrollTo({top:0,behavior:'auto'});}
function sync(){if(!ready||updating)return;const model=window.TrameApp.getState(),v=model?.v,r=model?.r;const base=windContext();const signature=JSON.stringify([$('g').value,$('gu').value,$('w').value,base.direction,base.seismic,model?.loadCases,v?.o1,v?.o2,v?.outerF1,v?.d2,v?.t1,r?.W,r?.H,r?.e,r?.f1pos,r?.f2pos]);if(signature!==lastSignature){lastSignature=signature;render();if(embedded&&!state.sottasWindKey)window.parent.postMessage({type:'sottas-ventile-manual-wind'},sottasOrigin);}}
function reset(){state=fresh();initializeCases();windRows=[];save(false);try{localStorage.removeItem(sottasStorageKey);}catch{}$('siaWindFrame').contentWindow?.postMessage({type:'trame-wind-restore',state:null},location.origin);render();}
function reportCases(){
 const cases=window.TrameApp.getState()?.loadCases;
 if(!cases)return '<p>Cas actif : '+esc(activeCase()?.name??'Cas 1')+'.</p>';
 return '<p>'+['ELU','ELS'].map(type=>type+' · '+esc(cases[type].name)+' · coefficient G '+n(cases[type].g)+
  ' · vent combiné '+n(cases[type].wind)+' kN/m²').join(' / ')+'.</p>';
}
function claddingReport(){
 const support=supportNow(),result=checkWind(state,support),p=result.product,t=result.table;
 const label=p?[p.name,p.material,n(p.thickness,2)+' mm',p.finish].join(' · '):state.customName||'Revêtement personnalisé';
 const image=p?.image?'<figure><img src="'+esc(new URL(p.image,document.baseURI).href)+'" alt="Section et vue du profil '+esc(p.name)+'"><figcaption>'+esc(label)+'</figcaption></figure>':'';
 const row=(label,value)=>'<tr><th scope="row">'+esc(label)+'</th><td>'+value+'</td></tr>';
 const measure=(value,unit)=>Number.isFinite(value)?n(value)+' '+unit:'—';
 const pressure=measure(result.demand,'kN/m²');
 const caption=esc(supportText(support))+' · nervures '+(state.pose==='H'?'horizontales':state.pose==='V'?'verticales':'à renseigner');
 const reference=t?'<a href="'+esc(new URL('data/sp27-statique.pdf#page='+t.page,document.baseURI).href)+'">Montana · '+esc(t.code)+' · p. '+t.page+'</a>':esc(state.manualReference||'À renseigner');
 const headline=result.pass===true?'Charge admissible respectée':result.pass===false?'Charge admissible dépassée':'Contrôle à compléter';
 return '<div class="ventile-report-figures">'+image+'<figure>'+sketch(result.spansCount,result.span)+
  '<figcaption>Portées sur les appuis · '+caption+'</figcaption></figure></div>'+
  '<div class="ventile-report-group"><h3>'+headline+'</h3><table class="reportTable"><tbody>'+
  row(windDirection()+' caractéristique',pressure)+row('Portée réelle',measure(result.span,'m'))+
  row('Configuration',result.spansCount+' travée(s) · L/'+result.limit)+
  row('Portée retenue dans la fiche',measure(result.referenceSpan,'m'))+
  row('Largeurs d’appui disponibles',esc(n(state.endSupport))+' mm en rive'+(result.spansCount>1?' · '+esc(n(state.midSupport))+' mm au milieu':''))+
  (t?row('Largeurs minimales de la fiche',t.endSupport+' mm en rive'+(result.spansCount>1?' · '+t.support+' mm au milieu':'')):'')+
  row('Charge admissible (ligne retenue)',measure(result.capacity,'kN/m²'))+
  row('Utilisation',result.loadPass===null?'—':n(result.eta*100,1)+' %')+row('Source',reference)+
  (state.suctionReference?row('Justificatif sous succion',esc(state.suctionReference)):'')+
  '</tbody></table>'+
  (result.issues.length?'<ul>'+result.issues.map(issue=>'<li>'+esc(issue)+'</li>').join('')+'</ul>':'')+
  (result.belowMinimum?'<p class="reportCaption">Première portée publiée retenue, sans augmentation de la charge admissible.</p>':'')+
  '<p class="reportCaption">Le vent caractéristique provient d’Actions SIA. Les coefficients du fabricant sont déjà intégrés à la charge admissible. Les fixations du revêtement, les recouvrements et les effets locaux font l’objet de vérifications propres.</p></div>';
}
function report(){
 if(!state.active)return {};
 const product=productFor(data,state),mass=massFor(data,state),a=state.appliedWind;
 const label=state.mode==='bank'&&product?[product.name,product.material,product.thickness+' mm',product.finish].join(' · '):state.customName||'Personnalisé';
 const modelMass=window.TrameApp.capture().params.gu==='kg'?Number($('g').value):Number($('g').value)*1000/GRAVITY;
 return {
  weight:'<p>Revêtement · <b data-no-translate>'+esc(label)+'</b></p><p>Masse sélectionnée '+(mass===null?'—':n(mass,2))+
   ' kg/m² · masse du modèle '+n(modelMass,2)+' kg/m².</p>',
  wind:'<p>'+(a?'Vent sélectionné · <span data-no-translate>'+esc(a.label)+'</span>.':'Vent saisi directement dans Actions SIA.')+
   '</p><p>'+windDirection()+' caractéristique · '+(Number.isFinite(currentPressure())?n(currentPressure())+' kN/m²':'à renseigner')+'.</p>',
  cases:reportCases(),
  cladding:claddingReport()
 };
}
export async function initStudy(){try{const response=await fetch('data/cladding.json');if(!response.ok)throw Error('Banque indisponible');data=await response.json();state=fresh();try{state={...state,...JSON.parse(localStorage.getItem(sottasStorageKey)||'{}')};}catch{}
 installCaseTabs();initializeCases();
 const app=window.TrameApp,capture=app.capture,restore=app.restore;app.capture=()=>({...capture(),study:structuredClone(state)});app.restore=record=>{updating=true;try{state={...fresh(),...(record.study||{})};windRows=[];restore(record);initializeCases();state.active=!!record.study?.active;save(false);lastSignature='';}finally{updating=false;}$('siaWindFrame').contentWindow?.postMessage({type:'trame-wind-restore',state:state.windState},location.origin);render();};
 window.TrameStudy={sync,report,capture:()=>structuredClone(state)};ready=true;for(const button of document.querySelectorAll('[data-study-tab]'))button.onclick=()=>show(button.dataset.studyTab);const previousReset=$('reset').onclick;$('reset').onclick=()=>{previousReset?.();reset();};
 if(sottasElement&&window.parent!==window){
  $('projectActionTransfer').hidden=false;
  const button=document.querySelector('[data-study-tab="wind"]');if(button)button.textContent='Actions SIA';
  $('study-wind').querySelector('.eyebrow').textContent='01 / CHARGES DU PROJET';
  $('study-wind').querySelector('h1').textContent='Actions SIA';
  $('study-wind').querySelector('.intro p').textContent='Calcul du vent selon la SIA 261 et application des actions au modèle de façade.';
  window.addEventListener('message',event=>{
   if(event.origin!==sottasOrigin||event.source!==window.parent||event.data?.type!=='sottas-project-actions'||!Array.isArray(event.data.actions))return;
   projectActions=event.data.actions;
   if(['fr','de','en','es'].includes(event.data.language))window.TrameI18n?.setLanguage(event.data.language);
   render();
   window.parent.postMessage({type:'sottas-ventile-wind',id:state.sottasWindKey},sottasOrigin);
  });
  document.body.classList.add('sottas-embedded');
  if(new URLSearchParams(location.search).get('sottasMenu')==='1'){
   const rails=document.createElement('main');
   rails.id='study-rails';
   rails.hidden=true;
   const title=document.createElement('h1');
   title.textContent='Contrôle statique des filières';
   rails.append(title,$('study-rails-content'));
   $('study-frame').after(rails);
   document.body.classList.add('sottas-host-menu');
   window.addEventListener('message',event=>{
    if(event.origin!==sottasOrigin||event.source!==window.parent)return;
    if(event.data?.type==='sottas-study-tab'&&tabs.includes(event.data.tab))show(event.data.tab);
    if(event.data?.type==='sottas-apply-project-wind')applyProjectWind(event.data.id);
    if(event.data?.type==='sottas-clear-project-wind'){
     state.manualWind=true;state.sottasWindKey='';state.appliedWind=null;
     $('w').value='';save();window.TrameApp.refresh();render();
     window.parent.postMessage({type:'sottas-ventile-wind',id:''},sottasOrigin);
    }
   });
  }
  const reportHeight=()=>{
   const content=[...document.querySelectorAll('body > header, body > main:not([hidden])')];
   const height=Math.ceil(Math.max(...content.map(element=>element.getBoundingClientRect().bottom+window.scrollY)));
   if(Number.isFinite(height))window.parent.postMessage({type:'sottas-ventile-height',height},sottasOrigin);
  };
  const observer=new ResizeObserver(reportHeight);
  document.querySelectorAll('body > header, body > main').forEach(element=>observer.observe(element));
  window.parent.postMessage({type:'sottas-actions-ready'},sottasOrigin);
 }
 window.addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==$('siaWindFrame').contentWindow)return;const message=event.data;if(message?.type==='trame-wind-ready')event.source.postMessage({type:'trame-wind-restore',state:state.windState},location.origin);else if(message?.type==='trame-wind-height'&&Number.isFinite(message.height))$('siaWindFrame').style.height=Math.min(18000,Math.max(700,message.height))+'px';else if(message?.type==='trame-wind'&&message.state&&Array.isArray(message.rows)){state.windState=message.state;windRows=message.rows;if(message.dirty)save();windTransfer();applyLanguage();}});
 for(const id of ['language','settingLanguage'])$(id).addEventListener('change',()=>queueMicrotask(render));render();
 }catch(e){$('weightContent').textContent='Banque indisponible : '+e.message;$('claddingContent').textContent='Banque indisponible : '+e.message;}}
