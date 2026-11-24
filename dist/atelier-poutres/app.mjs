import {bindCalculationVersions} from '../calculation-versions.mjs';
import {reportOpening,reportOpeningStyle,commonCoverStyle} from '../report-opening.mjs';
import {esc,printReport} from '../facade-report.mjs';
import {mountAnnexes,annexMarkup} from '../plan-annexes.mjs';
import {installBeamCombinations,modelForBeamCase} from './beam-combinations.mjs?v=elu-els';
import {beamSignature,beamValidationContext,plausibilityMarkup,savePlausibility,validationFor} from '../plausibility.mjs';
import {restraintSymbol,locksFromBeam} from '../restraint-symbol.mjs';
import{staticScheme}from'../static-scheme.mjs';
import{projectFamilies,projectProfileKey,projectSection}from'./project-profiles.mjs';
import{installTransparency,populateTransparency,readTransparency,renderTransparency,statusClass}from'./transparency-ui.mjs';
import{installCases,populateCases,readCases,renderCases,actionFields,readAction,syncAction,prepareActions}from'./load-cases-ui.mjs';
import{newAction}from'./actions.mjs';
import{criticalStation,consolidateAxial}from'./inspection.mjs';
import{issueElement}from'./diagnostics.mjs';
import{renderSpatial,spatialAbscissa,spatialLoadLegend}from'./spatial-view.mjs';
import {installStability,populateStability,readStability,renderStability,syncStabilityVisibility,invalidateStability} from './stability-ui.mjs';
import {installExtensions,populateExtensions,readExtensions,renderExtensions,refreshMaterialForms,refreshTools} from './extensions-ui.mjs';
import {profiles,materialData,yieldStrength,vector,point,distributed,defaultModel,courseModel,migrate,validate,solve,getSupports,support,supportTypes,restraintKeys} from './mechanics.mjs';
import {createStressKit,drawSection,contains} from './section.mjs';
import {referenceChecks} from './spatial-checks.mjs';
import {checkSIA,defaultDesign} from './sia.mjs';
const $=id=>document.getElementById(id),put=(id,v)=>{$(id).textContent=v;},attr=(el,k,v)=>el.setAttribute(k,String(v));
const fmt=(n,d=2)=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:d}).format(Math.abs(n)<1e-10?0:n),sgn=(n,d=2)=>(n>1e-10?'+':'')+fmt(n,d);
const numeric=el=>el.value.trim()===''?NaN:Number(el.value),stateKeys=['L','E','fy','nu','rho'],sectionKeys=['Iy','Iz','Wy','Wz','A','h','b','tw','tf','t','r','ri','K','Iyz'];
let projectProfiles=[],libraryReceived=false;
const projectFamily=record=>record.category==='sottas-50'?projectFamilies[1]:projectFamilies[0];
const params=new URLSearchParams(location.search),elementKey=params.get('sottasElement');
const saveKey=elementKey?'atelier-poutres-v2:'+elementKey:'atelier-poutres-v2';let state=defaultModel(),calculation,kit,x=3,side='right',plane='3D',charts=[],selected={y:0,z:0},camera=null,combinedProjection,toastTimer,rafPending=false;
installStability(()=>recalculate(),(pos,sd)=>{$('cut-choice').value='manual';x=pos;side=sd;$('side').value=sd;inspect();$('section-combined').scrollIntoView({behavior:'smooth',block:'center'});},()=>state);
installExtensions(()=>recalculate(),p=>{invalidateStability();state.section=p;state.profile='custom';$('family').value='Tôle pliée';fillProfiles();$('profile').value='custom';sectionKeys.forEach(k=>$(k).value=p[k]??0);$('shape').value='FOLD';applyMaterial(false);recalculate();});
installCases(()=>recalculate(),()=>state);
installTransparency();
for(const family of projectFamilies)$('family').append(new Option(family,family));
$('shape').append(new Option('Profilé du projet','PROJECT'));
$('shape').querySelector('[value=PROJECT]').disabled=true;
$('material').append(new Option('Matière du profilé du projet','project'));
$('material').querySelector('[value=project]').disabled=true;
if(window.parent!==window){
 window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='sottas-beam-profiles'||!Array.isArray(event.data.records))return;
  projectProfiles=event.data.records;libraryReceived=true;
  if(projectFamilies.includes($('family').value)){fillProfiles();recalculate();}
 });
 window.parent.postMessage({type:'sottas-beam-profiles-ready'},location.origin);
}
const beamLayout=document.querySelector('.beam-layout');
const assignPane=(pane,selectors)=>document.querySelectorAll(selectors).forEach(panel=>panel.dataset.beamPane=pane);
assignPane('general','#parameters > .input-panel:not(.design-input,.stability-input,.classification-input,.classification-report,.torsion-panel), .oriented-panel');
assignPane('loads','#points, #distributed');
for(const id of ['points','distributed'])$(id).closest('.input-panel').dataset.beamPane='loads';
assignPane('loads','.torsion-panel, .load-summary, .examples');
assignPane('elu','.design-input, .stability-input, .classification-input, .classification-report, .coefficients-report, .sia-panel, .stability-panel, .stress-panel, .methodology, #calculation-results > .metrics');
assignPane('general loads elu','.beam-panel');
const weight=document.createElement('section');
weight.className='panel input-panel';
weight.dataset.beamPane='loads';
weight.innerHTML='<div class="section-heading"><h2>Poids propre</h2></div>';
weight.append($('weight-fields'));
$('parameters').prepend(weight);
document.querySelector('.els-metrics').append($('maxD').closest('.metric'));
const beamCases=installBeamCombinations($('parameters'),()=>state,recalculate);
const casePickers=document.createElement('div');
casePickers.className='two-cols panel';
casePickers.dataset.beamPane='cases';
casePickers.style.gridColumn='1 / -1';
$('parameters').append(casePickers);
for(const limit of ['ELU','ELS']){
 const picker=document.createElement('div');
 casePickers.append(picker);
 beamCases.registerPicker(picker,limit);
}
const beamTabs=[...document.querySelectorAll('[data-beam-tab]')];
for(const button of beamTabs)button.onclick=()=>{
 beamLayout.dataset.activePane=button.dataset.beamTab;
 for(const tab of beamTabs){if(tab===button)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');}
 if(window.parent!==window)window.parent.postMessage({type:'sottas-beam-height',height:beamLayout.getBoundingClientRect().bottom+window.scrollY},location.origin);
};
if(window.parent!==window){
 const reportHeight=()=>window.parent.postMessage({type:'sottas-beam-height',height:Math.ceil(beamLayout.getBoundingClientRect().bottom+window.scrollY)},location.origin);
 new ResizeObserver(reportHeight).observe(beamLayout);
}
try{const raw=localStorage.getItem(saveKey)||(!elementKey&&localStorage.getItem('atelier-poutres-v1'));if(raw){const s=migrate(JSON.parse(raw));if(!validate(s).length){state=s;x=s.L/2;}}else if(elementKey){const length=Number(params.get('lengthMm'))/1000;
 const L=length>0?length:state.L;
 Object.assign(state,{L,xC:L,C:0,points:[],distributed:[]});x=L/2;}}catch{}
function fillProfiles(){
 const family=$('family').value,tokens=$('profile-filter').value.trim().replaceAll(',','.').toLowerCase().split(/\s+/).filter(Boolean),previous=$('profile').value||state.profile;
 const fold=document.querySelector('.fold-panel');
 if(fold)fold.hidden=family!=='Tôle pliée';
 if(projectFamilies.includes(family)){
  const available=projectProfiles.filter(record=>projectFamily(record)===family&&
   (projectProfileKey(record)===previous||tokens.every(token=>record.name.toLowerCase().includes(token))));
  const options=available.map(record=>new Option(record.name,projectProfileKey(record)));
  const cached=!libraryReceived&&state.section?.family===family&&state.profile?.startsWith('sottas:')?new Option(state.section.name,state.profile):null;
  $('profile').replaceChildren(new Option(options.length?'Choisir un profilé prédéfini':'Aucun profilé de cette famille', ''),...options,...(cached?[cached]:[]));
  if(options.some(option=>option.value===previous)||cached?.value===previous)$('profile').value=previous;
  put('profile-note',options.length?'Section issue de la bibliothèque du projet.':family==='SOTTAS 50'?'Les références apparaîtront ici après ajout de la base SOTTAS 50.':'Ajoutez un profilé isolant dans Profilés et remplissages.');
  return;
 }
 const names=Object.keys(profiles).filter(name=>profiles[name].family===family&&tokens.every(t=>name.toLowerCase().includes(t)));
 if(profiles[previous]&&profiles[previous].family===family&&!names.includes(previous))names.unshift(previous);
 $('profile').replaceChildren(...names.map(name=>{const o=document.createElement('option');o.value=o.textContent=name;return o;}));
 const custom=document.createElement('option');custom.value='custom';custom.textContent='Valeurs personnalisées';$('profile').append(custom);
 if(names.includes(previous)||previous==='custom')$('profile').value=previous;
}
function shapeVisibility(){const shape=$('shape').value;$('i-dimensions').hidden=shape!=='I';$('tube-dimensions').hidden=['I','RECT','FOLD','PROJECT'].includes(shape);$('rotate-flat').hidden=shape!=='RECT';$('radius-dimensions').hidden=['CHS','RECT','FOLD','PROJECT'].includes(shape);$('inner-radius-label').hidden=shape!=='RHS';$('b').readOnly=shape==='CHS';}
function numericField(label,key,value,unit){return `<label>${label}<span class="field"><input data-field="${key}" type="number" step="any" value="${Number.isFinite(value)?value:''}" required><span>${unit}</span></span></label>`;}
function loadRow(l,index,type){
 const row=document.createElement('div');row.className='load-card';row.dataset.type=type;row.dataset.combinationId=l.combinationId??crypto.randomUUID();
 row.innerHTML=`<div class="load-card-head"><b>${type==='points'?'P':'q'}${index+1}</b><button type="button" class="remove" aria-label="Supprimer cette charge">×</button></div><div class="two-cols">${numericField(type==='points'?'Intensité caractéristique Pk':'Intensité caractéristique qk','m',l.m,type==='points'?'kN':'kN/m')}${numericField(type==='points'?'Position a':'Début a','a',l.a,'m')}</div>${type==='distributed'?numericField('Fin b','b',l.b,'m'):''}<label>Direction<select data-field="direction"><option value="Z">Axe Z · vers le haut</option><option value="Y">Axe Y · largeur / profondeur</option><option value="X">Axe X · longitudinal</option><option value="angle">Direction par angles</option></select></label><div class="two-cols angles">${numericField('α · de +Z vers +Y','alpha',l.alpha,'°')}${numericField('β · vers +X','beta',l.beta,'°')}</div><p class="angle-note">α=0° : Z ; α=90° : Y ; β=90° : X.</p>${actionFields(l.actionType?l:{...newAction(),...l})}<p class="hint components"></p>`;
 const direction=Math.abs(l.beta-90)<1e-10?'X':l.beta===0&&l.alpha===90?'Y':l.beta===0&&l.alpha===0?'Z':'angle';row.querySelector('select').value=direction;
 const updateMode=()=>{const v=row.querySelector('select').value;if(v!=='angle'){row.querySelector('[data-field=alpha]').value=v==='Y'?90:0;row.querySelector('[data-field=beta]').value=v==='X'?90:0;}row.querySelector('.angles').hidden=v!=='angle';row.querySelector('.angle-note').hidden=v!=='angle';};
 syncAction(row);updateMode();row.querySelector('select').addEventListener('change',()=>{updateMode();recalculate();});
 row.querySelector('.remove').addEventListener('click',()=>{row.remove();renumberLoads();recalculate();});return row;
}
function renumberLoads(){for(const type of ['points','distributed']){
 const root=$(type);root.querySelector('.empty-loads')?.remove();const rows=[...root.querySelectorAll('.load-card')];
 rows.forEach((r,i)=>{const name=`${type==='points'?'P':'q'}${i+1}`;r.querySelector('b').textContent=name;r.querySelector('.remove').setAttribute('aria-label',`Supprimer ${name}`);r.querySelectorAll('input').forEach(el=>el.setAttribute('aria-label',`${name} ${el.closest('label').firstChild.textContent}`));});
 if(!rows.length){const el=document.createElement('p');el.className='empty-loads';el.textContent=type==='points'?'Aucune charge ponctuelle.':'Aucune charge répartie.';root.append(el);}$(type==='points'?'add-point':'add-q').disabled=rows.length>=(type==='points'?24:12);
}}
function supportRow(v,i){
 const row=document.createElement('div');row.className='support-card';
 row.innerHTML=`<div class="load-card-head"><b>S${i+1}</b><button type="button" class="remove" aria-label="Supprimer cet appui">×</button></div>${numericField('Position x depuis l’origine','a',v.a,'m')}<label>Type d’appui<select data-support-type>${Object.entries(supportTypes).map(([k,t])=>`<option value="${k}">${t.label}</option>`).join('')}</select></label><div class="restraints">${restraintKeys.map(k=>`<label><input type="checkbox" data-restraint="${k}" ${v[k]?'checked':''}>${{X:'ux',Y:'uy',Z:'uz',RX:'θx',RY:'θy',RZ:'θz'}[k]}</label>`).join('')}</div><p class="hint">Cases cochées = déplacements ou rotations bloqués.</p>`;
 row.querySelector('select').value=v.type??'custom';
 row.querySelector('select').addEventListener('change',()=>{const preset=support(Number(row.querySelector('[data-field=a]').value),row.querySelector('select').value);row.querySelectorAll('[data-restraint]').forEach(el=>el.checked=preset[el.dataset.restraint]);recalculate();});
 row.querySelectorAll('[data-restraint]').forEach(el=>el.addEventListener('change',()=>{row.querySelector('select').value='custom';recalculate();}));
 row.querySelector('.remove').addEventListener('click',()=>{row.remove();renumberSupports();recalculate();});return row;
}
function renumberSupports(){const rows=[...$('supports').querySelectorAll('.support-card')];rows.forEach((r,i)=>{r.querySelector('b').textContent=`S${i+1}`;r.querySelector('.remove').setAttribute('aria-label',`Supprimer S${i+1}`);r.querySelectorAll('input,select').forEach(el=>el.setAttribute('aria-label',`Appui S${i+1} ${el.dataset.restraint??(el.type==='number'?'position x':'type')}`));});$('add-support').disabled=rows.length>=12;}
function populate(s){
 prepareActions(s);consolidateAxial(s);s.design={...defaultDesign(s.L),...s.design};state=s;populateExtensions(s);populateCases(s);populateTransparency(s);populateStability(s);
 $('section-class').value=s.design.sectionClass;$('section-method').value=s.design.method??'EE';$('loads-Ed').checked=s.design.loadsEd;$('net-section').checked=s.design.netSection;stateKeys.forEach(k=>{$(k).value=s[k];});$('cut-choice').value=s.inspection?.cutMode??'manual';$('fibre-choice').value=s.inspection?.fibreMode??'manual';sectionKeys.forEach(k=>{$(k).value=s.section[k]??0;});$('shape').value=s.section.shape;
 $('material').value=s.material;refreshMaterialForms(s.materialForm);refreshTools(s.section.fold?.tool);$('family').value=s.section.family==='RRW carré'?'RRW carré':s.section.family==='RRW rectangle'?'RRW rectangle':s.section.family??'HEB';$('profile-filter').value='';fillProfiles();$('profile').value=s.profile;
 for(const type of ['points','distributed'])$(type).replaceChildren(...s[type].map((l,i)=>loadRow(l,i,type)));
 $('supports').replaceChildren(...getSupports(s).map(supportRow));renumberSupports();renumberLoads();shapeVisibility();x=s.L/2;side='right';$('side').value=side;chooseFibre(false);recalculate();
}
function read(){
 const s={...state,version:4,...Object.fromEntries(stateKeys.map(k=>[k,numeric($(k))])),profile:$('profile').value,material:$('material').value,materialForm:$('materialForm').value,section:{...state.section,...Object.fromEntries(sectionKeys.map(k=>[k,numeric($(k))])),shape:$('shape').value}};
 s.C=0;s.xC=s.L;s.inspection={cutMode:$('cut-choice').value,fibreMode:$('fibre-choice').value};
 s.design={method:$('section-method').value,loadsEd:$('loads-Ed').checked,netSection:$('net-section').checked,sectionClass:$('section-class').value};
 s.supports=[...$('supports').querySelectorAll('.support-card')].map(row=>({a:numeric(row.querySelector('[data-field=a]')),type:row.querySelector('select').value,...Object.fromEntries([...row.querySelectorAll('[data-restraint]')].map(el=>[el.dataset.restraint,el.checked]))}));
 for(const type of ['points','distributed'])s[type]=[...$(type).querySelectorAll('.load-card')].map(row=>({combinationId:row.dataset.combinationId,...Object.fromEntries([...row.querySelectorAll('input[data-field]')].map(el=>[el.dataset.field,numeric(el)])),...readAction(row)}));
 return readTransparency(readCases(readStability(readExtensions(s))));
}
function applyMaterial(full=true){const key=$('material').value,m=materialData[key];if(full)for(const k of ['E','rho','nu'])$(k).value=m[k];$('fy').value=yieldStrength(key,read().section,$('materialForm').value);state.fyManual=false;}
function loadComponents(){for(const type of ['points','distributed'])[...$(type).querySelectorAll('.load-card')].forEach((row,i)=>{const l=state[type][i],u=type==='points'?'kN':'kN/m',U=vector(l.m*l.gammaU,l.alpha,l.beta),S=vector(l.m*l.psiS,l.alpha,l.beta);row.querySelector('.components').textContent=`ELU (${fmt(l.gammaU,4)}) : X ${sgn(U.X,3)} · Y ${sgn(U.Y,3)} · Z ${sgn(U.Z,3)} ${u} ; ELS (${fmt(l.psiS,4)}) : X ${sgn(S.X,3)} · Y ${sgn(S.Y,3)} · Z ${sgn(S.Z,3)} ${u}`;});}
function recalculate(){
 syncStabilityVisibility();
 let profileError='';
 const key=$('profile').value;
 if(projectFamilies.includes($('family').value)){
  const record=projectProfiles.find(record=>projectProfileKey(record)===key);
  if(record)try{
   const imported=projectSection(record,numeric($('L')));
   state.section=imported.section;
   $('shape').value='PROJECT';$('material').value='project';
   $('material').querySelector('[value=project]').textContent=imported.materialLabel;
   for(const name of ['E','rho','nu'])$(name).value=Number.isFinite(imported[name])?imported[name]:'';
   $('fy').value='';
   for(const name of sectionKeys)$(name).value=Number.isFinite(imported.section[name])?imported.section[name]:'';
  }catch(error){profileError=error.message;}
  else if(libraryReceived||!key)profileError='Choisissez un profilé de cette famille dans la bibliothèque du projet.';
 }
 let s=read();
 const fromProject=s.section.shape==='PROJECT';
 document.body.classList.toggle('beam-project-properties',fromProject);
 for(const id of [...sectionKeys,'E','rho','nu'])$(id).readOnly=fromProject||id==='b'&&s.section.shape==='CHS';
 $('material').disabled=fromProject;
 $('shape').disabled=fromProject;
 if(!fromProject&&!state.fyManual){$('fy').value=yieldStrength(s.material,s.section,s.materialForm);s=read();}const errors=profileError?[profileError]:validate(s);beamCases.refresh(s);let solved;if(!errors.length)try{solved=solve(modelForBeamCase(s,'ELU'));solved.service=solve(modelForBeamCase(s,'ELS'));}catch(e){errors.push(e.message);}$('errors').hidden=!errors.length;$('calculation-results').hidden=!!errors.length;$('export').disabled=!!errors.length;$('print').disabled=!!errors.length;
 if(errors.length){$('errors').replaceChildren();const title=document.createElement('strong');title.textContent='Corrigez les paramètres pour relancer le calcul.';const ul=document.createElement('ul');errors.forEach(e=>ul.append(issueElement(e,s)));$('errors').append(title,ul);put('saved-status','Les paramètres incomplets ne sont pas enregistrés.');return;}
 const shapeChanged=JSON.stringify(s.section)!==JSON.stringify(state.section)||!kit;
 state=s;calculation=solved;refreshBeamAttestation();if(fromProject)kit=null;else if(shapeChanged)kit=createStressKit(s.section);x=Math.max(0,Math.min(s.L,x));$('inspect').max=s.L;$('inspect').step=s.L/10000;$('inspect-exact').max=s.L;
 const p=s.section,r=calculation;shapeVisibility();loadComponents();$('material-form-label').hidden=!s.material.startsWith('1.');
 const cat=profiles[s.profile];put('profile-note',cat?.family==='FLA'?`C5 2007 · p. 66 : dimensions b×t et masse. J calculé par série de Saint-Venant (non tabulé). A=b·h, Iy=b·h³/12, Iz=h·b³/12, Wy=b·h²/6, Wz=h·b²/6 (conversion mm→cm). Section à plat à la sélection ; le bouton 90° permet de la mettre sur chant.`:cat?`C5 2007 · p. ${cat.page}${cat.shape==='I'?`–${cat.page+1}`:''} · dimensions en mm · A, I et W élastiques tabulés.`:'Valeurs personnalisées : contrôlez la cohérence des dimensions, de A, de I et de W.');
 const ey=p.Iy/p.Wy*10,ez=p.Iz/p.Wz*10;put('section-consistency',fromProject?'Données de section reprises de la fiche SOTTAS.':`Iy/Wy = ${fmt(ey)} mm (h/2 = ${fmt(p.h/2)}) ; Iz/Wz = ${fmt(ez)} mm (b/2 = ${fmt(p.b/2)}).`);
 if(fromProject){put('profile-note',p.name+' · Fiche du projet'+(p.connection?' · '+p.connection.method+' · L = '+fmt(s.L,3)+' m':''));}
 const fyRef=yieldStrength(s.material,p,s.materialForm);put('material-note',fromProject?'Propriétés du profilé du projet. Les résultats couvrent les efforts et déplacements. Le contrôle de résistance de cette section reste à faire.':`${['S235','S355'].includes(s.material)?'fy nominal constant · hypothèse choisie':s.material.startsWith('1.')?'Rp0,2 de référence selon le produit':'f0 selon produit / état'} : ${fmt(fyRef)} MPa. Valeur utilisée comme repère : ${fmt(s.fy)} MPa.`);
 put('rigidity',`EIy = ${fmt(r.EIy)} ; EIz = ${fmt(r.EIz)} kN·m². G≈${fmt(s.E/(2*(1+s.nu)))} MPa (E/2(1+ν)). Poids propre indicatif : ${fmt(p.A*1e-4*s.rho*9.80665/1000,4)} kN/m (à ajouter dans q si souhaité).`);
 $('reactions').replaceChildren(...r.reactions.map(v=>{const card=document.createElement('div');const title=document.createElement('small');title.textContent=`${v.label} · x = ${fmt(v.a,3)} m · ${supportTypes[v.type]?.label??'Personnalisé'}`;const force=document.createElement('strong');force.textContent=`Rx ${sgn(v.X)} · Ry ${sgn(v.Y)} · Rz ${sgn(v.Z)} kN`;const moment=document.createElement('span');moment.textContent=`Mx ${sgn(v.MX)} · My ${sgn(v.MY)} · Mz ${sgn(v.MZ)} kNm`;card.append(title,force,moment);return card;}));
 const maxResidual=Math.max(...Object.values(r.residual).map(Math.abs));put('balance',maxResidual<1e-6?'Équilibre vérifié':'Résidu à examiner');put('residual',`Max. |ΣF| = ${fmt(Math.max(...['X','Y','Z'].map(k=>Math.abs(r.residual[k]))),8)} kN ; |ΣM| = ${fmt(Math.max(Math.abs(r.residual.Mx),Math.abs(r.residual.My),Math.abs(r.residual.Mz)),8)} kNm`);
 const e=r.extrema,es=r.service.extrema;$('maxM').innerHTML=`My ${fmt(Math.abs(e.My.My))}<br>Mz ${fmt(Math.abs(e.Mz.Mz))} <small>kNm</small>`;put('maxM-x',`x = ${fmt(e.My.x,3)} / ${fmt(e.Mz.x,3)} m`);$('maxD').innerHTML=`${fmt(es.deflection.deflection)} <em>mm</em>`;put('maxD-x',`ELS · √(uy² + uz²) · x = ${fmt(es.deflection.x,3)} m`);$('maxS').innerHTML=`${fromProject?'—':fmt(e.normal.normal.abs)} <em>MPa</em>`;put('maxS-x',`Recherche numérique · x = ${fmt(e.normal.x,3)} m`);
 put('conversions',`A = ${fmt(p.A*100)} mm² ; Iy = ${fmt(p.Iy*1e4)} mm⁴ ; Iz = ${fmt(p.Iz*1e4)} mm⁴ ; Wy = ${fmt(p.Wy*1000)} mm³ ; Wz = ${fmt(p.Wz*1000)} mm³.`);put('shear-properties',`Inerties géométriques utilisées pour Jourawski : Iy,géom ≈ ${fmt(kit?.Z.inertia/1e4)} cm⁴ ; Iz,géom ≈ ${fmt(kit?.Y.inertia/1e4)} cm⁴.`);put('axial-displacement',`Déplacement axial ELS à l’extrémité x=L : ux(L) = ${sgn(r.service.axialDisplacement,4)} mm ; positif : vers +X.`);
 renderCases(s,r);renderExtensions(s,r);
 const formatted=value=>fmt(value,4)+' m';
 const loads=[
  ...r.pts.map(p=>({label:p.label,position:p.a,sign:Math.sign(p.Z||p.Y||p.X)})),
  ...r.qs.map(q=>({label:q.label,position:q.a,end:q.b,sign:Math.sign(q.Z||q.Y||q.X)})),
  ...((r.axialValue)?[{label:'Fx',position:s.xC,sign:Math.sign(r.axialValue)}]:[]),
  ...(r.torques??[]).map((t,i)=>({label:'Couple T'+(i+1),position:t.a,sign:Math.sign(t.m)})),
  ...(r.torqueQs??[]).map((t,i)=>({label:'Torsion répartie '+(i+1),position:t.a,end:t.b,sign:Math.sign(t.m)}))
 ];
 $('beam-dimensions').innerHTML='<h3>Cotations depuis x = 0</h3>'+staticScheme({length:s.L,stations:r.reactions.map(a=>({label:a.label,position:a.a,kind:'support',locks:locksFromBeam(a.restraints)})),loads,formatLength:formatted});if(!fromProject){renderSIA();renderStability(s,r,kit,r.sia);renderTransparency(s,r,r.sia);if(!contains(p,selected.y,selected.z))chooseFibre(false);}renderBeam();renderPlots();inspect();
 try{localStorage.setItem(saveKey,JSON.stringify(s));put('saved-status','Calcul enregistré dans ce navigateur.');}catch{put('saved-status','Calcul actif ; enregistrement local indisponible.');}
}
function renderSIA(){
 const report=checkSIA(state,calculation,kit,state.design),p=state.section;calculation.sia=report;
 const title=document.querySelector('.sia-panel').querySelector('h2');title.textContent=report.plastic?`${state.design.method} · résistances locales avec Wpl`:state.design.method!=='EE'?`${state.design.method} · calcul plastique hors domaine pour cette géométrie`:'SIA 263 · vérification élastique EE';
 const hasFailure=report.rows.some(r=>r.status==='fail');statusClass($('sia-status'),hasFailure?'fail':report.sectionPass?'pass':'incomplete');
 put('sia-status',report.plastic?(hasFailure?'KO · La borne plastique locale n’est pas satisfaite. La borne choisie ne démontre pas la résistance ; étudier une interaction normative adaptée, le contrôle EE ou une autre section.':report.boundPass?'Borne plastique locale satisfaite · Le contrôle SIA complet reste à compléter. Les efforts proviennent du solveur élastique ; aucune analyse PP globale n’est validée.':'Calcul plastique local à compléter : vérifier la classe, le matériau, la géométrie et les hypothèses ci-dessous.'):hasFailure?'KO · Au moins une vérification calculée est dépassée. Consultez le taux et sa position.':report.sectionPass?'OK · Résistance élastique en section : tous les critères calculés sont satisfaits dans le domaine indiqué. Les contrôles d’appuis, d’assemblages et de stabilité ont leurs conclusions propres ci-dessous.':'Vérification partielle : renseignez les hypothèses ou complétez les contrôles indiqués. Aucune conformité globale annoncée.');
 if(p.shape==='FOLD'){$('sia-capacities').textContent='Tôle dissymétrique : contraintes par le tenseur complet ; les résistances simples Wel ne permettent pas une conclusion normative.';}
 const cap=(name,value,unit)=>`<div>${name}<strong>${fmt(value)} ${unit}</strong></div>`;
 if(report.plastic){const c=report.plasticCapacities,w=report.moduli;$('sia-capacities').innerHTML=cap('NRd · aire retenue',c.N,'kN')+cap('Wpl,y · géométrique',w.Wy,'cm³')+cap('Wpl,z · géométrique',w.Wz,'cm³')+cap('Mpl,y,Rd',c.My,'kNm')+cap('Mpl,z,Rd',c.Mz,'kNm');}else if(p.shape!=='FOLD')$('sia-capacities').innerHTML=cap('NRd · section brute',state.fy*p.A/10/1.05,'kN')+cap('Mel,y,Rd · élastique',state.fy*p.Wy/1000/1.05,'kNm')+cap('Mel,z,Rd · élastique',state.fy*p.Wz/1000/1.05,'kNm');
 const labels={pass:'OK',fail:'KO',incomplete:'À compléter'},short=text=>text.replace(/-?\d+\.\d{5,}/g,n=>fmt(Number(n),3));
 $('sia-rows').replaceChildren(...report.rows.map(r=>{const tr=document.createElement('tr');const name=document.createElement('td');name.textContent=r.name;const note=document.createElement('small');note.textContent=short(r.details)+(r.status==='fail'?` Critère dépassé de ${fmt((r.eta-1)*100,1)} % (η=${fmt(r.eta,3)} > 1). La vérification calculée n’est pas obtenue ; revoir la section, les actions ou une interaction normative adaptée.`:'');name.append(note);const eta=document.createElement('td');eta.textContent=r.eta===null?'—':fmt(r.eta,3);const status=document.createElement('td'),badge=document.createElement('span');badge.className='status '+r.status;badge.textContent=labels[r.status]+(report.plastic&&r.status!=='incomplete'?' · local':'');status.append(badge);const ref=document.createElement('td');ref.textContent=r.ref;const position=document.createElement('td');if(r.location){const button=document.createElement('button');button.className='station-link';button.textContent=`x = ${fmt(r.location.x,4)} m · ${r.location.side==='right'?'x⁺':'x⁻'}`;button.addEventListener('click',()=>{$('cut-choice').value='manual';x=r.location.x;side=r.location.side;$('side').value=side;inspect();$('section-combined').scrollIntoView({behavior:'smooth',block:'center'});});position.append(button);}else position.textContent=r.scope;tr.append(name,eta,position,status,ref);return tr;}));
 $('sia-issues').replaceChildren(...report.issues.map(text=>issueElement(short(text),state)));
 put('sia-method-note',report.plastic?'Wpl est calculé à partir de la géométrie nominale, congés inclus. La somme des taux purs définit une borne plastique locale conservative. Elle ne reproduit pas les équations SIA (44–48). Les cisaillements restent limités par les bornes élastiques, et les cartes de contraintes restent élastiques.':'Le critère EE utilise une borne conservative des contraintes élastiques. La carte 3D approchée de cisaillement ne sert pas à annoncer le verdict normatif.');
 $('sia-formulas').textContent=report.plastic?'Wpl,y = ∫A |zₛ| dA ; Wpl,z = ∫A |yₛ| dA\nMpl,Rd = fy Wpl / 1,05\nNRd = fy min(A saisie ; A géométrique) / 1,05\nVel,Rd = [fy/(√3 × 1,05)] / borne de cisaillement\nηpl,lin = |N|/NRd + |Myₛ|/Mpl,y,Rd + |Mzₛ|/Mpl,z,Rd + |Vyₛ|/Vel,y,Rd + |Vzₛ|/Vel,z,Rd\nCritère local : ηpl,lin ≤ 1. Interactions normatives SIA et PP global à compléter.':'NRd = fy A / 1,05\nMel,y,Rd = fy Wel,y / 1,05 ; Mel,z,Rd = fy Wel,z / 1,05\nσenveloppe = |N|/A + |My|/Wy + |Mz|/Wz\nηEE = √[σenveloppe² + 3(τborne,y²+τborne,z²)] / (fy/1,05)';
 put('sia-critical',`Coupe déterminante pour l’enveloppe combinée : x=${fmt(report.critical.x,4)} m, côté ${report.critical.side==='right'?'droit':'gauche'} ; ${report.plastic?'ηpl,lin':report.indicative?'ηVM indicatif':'ηEE'}=${fmt(report.etaPlastic??report.etaEE,4)}. ${report.plastic?'Maximum de la borne locale calculée ; les interactions normatives SIA et les effets de torsion restent à compléter lorsqu’ils sont présents.':report.indicative?'Maximum indicatif de von Mises recherché sur stations longitudinales et maillage de section ; contrôle normatif à compléter.':'Les extrema sont recherchés aux bornes, aux sauts et aux racines polynomiales par tronçon.'}`);
}
function renderBeam(){
 $('spatial-load-values').hidden=plane!=='3D';if(plane==='3D'){$('spatial-load-values').innerHTML=spatialLoadLegend(state,calculation);renderSpatial($('beam'),state,calculation,x);put('beam-caption','Vue 3D schématique · actions ELU. Coupe agrandie à l’abscisse inspectée, orientation réelle et axes globaux X/Y/Z. Cliquez sur la ligne de la barre ou utilisez le champ x. Les flèches ne sont pas à l’échelle.');return;}
 $('beam').setAttribute('viewBox','0 0 1000 285');
 const s=state,r=calculation,X=a=>70+860*a/s.L,k=plane;
 const arrow=(px,v,tail=65,kind='load')=>v===0?'':`<path d="M${px} ${v>0?134:tail}V${v>0?tail:134}" stroke="${kind==='load'?'#bd7740':'#087e80'}" stroke-width="2" marker-end="url(#${kind})"/>`;
 let loads='';r.qs.forEach((q,i)=>{if(q[k]===0)return;const y=42+(i%2)*22,a=X(q.a),b=X(q.b);loads+=`<path d="M${a} ${y}H${b}" stroke="#bd7740" fill="none"/><text x="${(a+b)/2}" y="${y-8}" text-anchor="middle" font-size="11" fill="#855b36">${q.label}${k} = ${sgn(q[k])} kN/m</text>`;for(let j=0;j<=Math.max(2,Math.round(14*(q.b-q.a)/s.L));j++){const n=Math.max(2,Math.round(14*(q.b-q.a)/s.L));loads+=arrow(a+(b-a)*j/n,q[k],y);}});
 r.pts.forEach((p,i)=>{if(p[k])loads+=arrow(X(p.a),p[k],82+(i%2)*18)+`<text x="${X(p.a)}" y="${74+(i%2)*18}" text-anchor="middle" font-size="11" fill="#855b36">${p.label}${k} ${sgn(p[k])} kN</text>`;});
 const axial=[...r.pts.filter(p=>p.X).map(p=>({a:p.a,value:p.X,label:p.label+'X'})),...(r.axialValue?[{a:s.xC,value:r.axialValue,label:'Fx pondéré'}]:[])];
 for(const p of axial){const a=X(p.a),dir=Math.sign(p.value);loads+=`<path d="M${a-dir*45} 141H${a-dir*4}" stroke="#bd7740" stroke-width="2.5" marker-end="url(#load)"/><text x="${Math.max(85,Math.min(915,a))}" y="165" text-anchor="middle" font-size="10" fill="#855b36">${p.label} ${sgn(p.value)}</text>`;}
 for(const q of r.qs.filter(l=>l.X)){const px=X((q.a+q.b)/2),dir=Math.sign(q.X);loads+=`<path d="M${px-dir*30} 158H${px+dir*30}" stroke="#bd7740" stroke-width="2" marker-end="url(#load)"/><text x="${px}" y="177" text-anchor="middle" font-size="10" fill="#855b36">${q.label}X ${sgn(q.X)} kN/m</text>`;}
 for(const t of r.torques??[]){const a=X(t.a);loads+=`<path d="M${a-13} 120a16 12 0 1 ${t.m>=0?1:0} 25 7" stroke="#95557b" fill="none" stroke-width="2" marker-end="url(#load)"/><text x="${a}" y="109" text-anchor="middle" font-size="10" fill="#95557b">T ${sgn(t.m)} kNm</text>`;}
 let drawings='';r.reactions.forEach(v=>{const px=X(v.a);
  drawings+=restraintSymbol(px,141,locksFromBeam(v.restraints),{scale:2,label:v.label});
  if(v[k])drawings+=`<path d="M${px} ${v[k]>0?228:194}V${v[k]>0?194:228}" stroke="#087e80" stroke-width="2" marker-end="url(#reaction)"/>`;
  const moment=k==='Z'?v.MY:v.MZ;if(Math.abs(moment)>1e-9)drawings+=`<path d="M${px-23} 133a25 25 0 1 ${moment>0?1:0} 15 -19" fill="none" stroke="#087e80" stroke-width="1.6" marker-end="url(#reaction)"/>`;
  drawings+=`<text x="${px+9}" y="211" fill="#087e80" font-size="11">${v.label}</text><text x="${px}" y="244" text-anchor="middle" fill="#607782" font-size="10">${fmt(v.a,3)} m</text>`;
 });
 $('beam').innerHTML=`<title>Projection X${k}, poutre de ${fmt(s.L)} m, ${r.reactions.length} appuis configurés.</title><defs><marker id="load" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#bd7740"/></marker><marker id="reaction" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#087e80"/></marker></defs><path d="M70 141H930" stroke="#1a3240" stroke-width="7" stroke-linecap="round"/>${drawings}${loads}<path d="M70 267H930 M70 260V274 M930 260V274" stroke="#8b9fa4"/><rect x="445" y="256" width="110" height="23" fill="#fff"/><text x="500" y="273" text-anchor="middle" font-size="12" fill="#607782">L = ${fmt(s.L)} m</text><line id="beam-cursor" y1="28" y2="234" stroke="#829b9f" stroke-dasharray="4 5"/><circle id="beam-dot" cy="141" r="5" fill="white" stroke="#087e80" stroke-width="2"/><text x="25" y="38" font-size="11" fill="#607782">+${k} ↑</text>`;
 put('beam-caption',`Projection ${k==='Z'?'verticale XZ : +Z vers le haut':'XY : +Y est représenté vers le haut de cette vue'}. Les flèches montrent les composantes ${k} et X ; l’autre composante se lit dans l’autre vue. Flèches schématiques, sans échelle d’intensité. Couples répartis : ${(r.torqueQs??[]).map(t=>`${sgn(t.m)} kNm/m sur [${fmt(t.a)} ; ${fmt(t.b)}] m`).join(' · ')||'aucun'}.`);
}
const specs=[['T','T','Torsion autour de X','kNm',-1],['phi','φ','Rotation de torsion','°',-1],['N','Nx','Effort normal','kN',-1],['Vy','Vy','Effort tranchant · Y','kN',1],['Vz','Vz','Effort tranchant · Z','kN',1],['My','My','Flexion autour de Y','kNm',-1],['Mz','Mz','Flexion autour de Z','kNm',-1],['uy','uy','Déformée · profondeur Y','mm',-1],['uz','uz','Déformée · verticale Z','mm',-1]];
function renderPlots(){
 charts=specs.map(([key,letter,title,unit,direction])=>{
  const source=['uy','uz','phi'].includes(key)?calculation.service:calculation,peak=Math.abs(source.extrema[key][key]),scale=peak>1e-12?43/peak:1,X=a=>58+864*a/state.L,Y=v=>65+direction*v*scale,points=[];
  source.breaks.slice(0,-1).forEach((a,j)=>{const b=source.breaks[j+1],n=Math.max(4,Math.ceil(160*(b-a)/state.L));for(let i=0;i<=n;i++)points.push(source.at(i===n?b:a+(b-a)*i/n,i===n?'left':'right'));});
  const d=points.map((p,i)=>`${i?'L':'M'}${X(p.x).toFixed(3)} ${Y(p[key]).toFixed(3)}`).join(' '),area=`M58 65 ${d.replace(/^M/,'L')} L922 65Z`,pos=direction===1?'bottom':'top',neg=pos==='top'?'bottom':'top';
  const row=document.createElement('div');row.className='plot-row';row.innerHTML=`<div class="plot-meta"><span class="plot-name"><span class="plot-letter">${letter}</span>${title} · ${['uy','uz','phi'].includes(key)?'ELS':'ELU'}</span><span class="plot-value"></span></div><svg viewBox="0 0 980 139" data-chart="${key}" role="img" aria-label="Diagramme ${letter}, positif vers le ${direction===1?'bas':'haut'}"><defs><clipPath id="${key}-top"><rect x="58" y="14" width="864" height="51"/></clipPath><clipPath id="${key}-bottom"><rect x="58" y="65" width="864" height="51"/></clipPath></defs><path d="M58 22H922 M58 108H922" stroke="#e5ecea" stroke-dasharray="3 5"/><path d="M58 65H922" stroke="#8d9ea3"/><path d="${area}" fill="#4fa6a0" opacity=".2" clip-path="url(#${key}-${pos})"/><path d="${area}" fill="#637fa6" opacity=".22" clip-path="url(#${key}-${neg})"/><path d="${d}" fill="none" stroke="#087e80" stroke-width="2.2" stroke-linejoin="round"/><text x="10" y="${direction===1?108:26}" font-size="11" fill="#087e80">+</text><text x="10" y="${direction===1?26:108}" font-size="11" fill="#637fa6">−</text><text x="30" y="69" font-size="10" fill="#8b9fa4">0</text><text x="934" y="27" font-size="9" fill="#7f9298">± ${fmt(peak)}</text>${[0,.25,.5,.75,1].map(a=>`<text x="${X(a*state.L)}" y="132" text-anchor="middle" font-size="10" fill="#819299">${fmt(a*state.L)}${a===1?' m':''}</text>`).join('')}<line class="plot-cursor" y1="16" y2="114" stroke="#81999d" stroke-dasharray="4 4"/><circle class="plot-dot" r="4.5" fill="#fff" stroke="#087e80" stroke-width="2"/></svg>`;
  return {key,letter,unit,direction,row,X,Y};
 });
 const serviceKeys=['phi','uy','uz'];
 $('plots').replaceChildren(...charts.filter(c=>!serviceKeys.includes(c.key)).map(c=>c.row));
 $('els-plots').replaceChildren(...charts.filter(c=>serviceKeys.includes(c.key)).map(c=>c.row));
}
const detailSpecs=[['T','T · torsion','τT · Saint-Venant','Cisaillements de torsion ; modèle à gauchissement libre.'],['N','Nx · axial','σNx = N/A','Compression en bleu ; traction en rouge.'],['My','Myₛ · flexion','σMyₛ · flexion élastique','Axes de section ; tenseur Iy/Iz/Iyz pour les tôles dissymétriques.'],['Mz','Mzₛ · flexion','σMzₛ · flexion élastique','Axes de section ; tenseur Iy/Iz/Iyz pour les tôles dissymétriques.'],['Vy','Vyₛ · cisaillement','τxy ≈ Vy Qz/(Iz,g h(y))','Axes de section ; par bandes ou flux de paroi mince pour les tôles.'],['Vz','Vzₛ · cisaillement','τxz ≈ Vz Qy/(Iy,g b(z))','Axes de section ; par bandes ou flux de paroi mince pour les tôles.'],['vm','Von Mises','σVM = √(σx² + 3τxy² + 3τxz²)','Équivalent positif ; couleurs de 0 au maximum.']];
for(const [kind,title,formula,note]of detailSpecs){const card=document.createElement('article');card.className=`stress-detail ${kind==='vm'?'vm-card':''}`;card.innerHTML=`<header>${title}<span id="peak-${kind}"></span></header><canvas id="section-${kind}" width="340" height="285" role="img" aria-label="Section 3D : ${title}"></canvas><code>${formula}</code><p>${note}</p><div class="mini-legend"><span>${kind==='vm'?'0':'−'}</span><span id="legend-${kind}"></span><span>${kind==='vm'?'max.':'+'}</span></div>`;$('stress-details').append(card);}
function chooseFibre(update=true){const p=state.section;selected=p.shape==='FOLD'?{y:p.midline[0][0],z:p.midline[0][1]}:p.shape==='RECT'?{y:0,z:0}:p.shape==='I'?{y:p.b*.3,z:p.h/2-p.tf/2}:{y:0,z:p.h/2-p.t/2};$('probe-y').value=selected.y;$('probe-z').value=selected.z;if(update)renderSurfaces();}
function inspect(){
 if(!calculation||$('calculation-results').hidden)return;const auto=kit&&$('cut-choice').value!=='manual'?criticalStation(state,calculation,$('cut-choice').value):null;if(auto){x=auto.x;side=auto.side;$('side').value=side;}x=Math.max(0,Math.min(state.L,x));const f=calculation.at(x,side),fs=calculation.service.at(x,side);$('inspect').value=x;$('inspect-exact').value=Number(x.toFixed(6));attr($('inspect-exact'),'aria-invalid',false);put('inspection-note',auto?`${auto.criterion} : x=${fmt(x,4)} m, ${side==='left'?'x⁻':'x⁺'}. La position est actualisée après chaque calcul. Une saisie de x repasse en mode manuel.`:'Aux sauts et appuis intermédiaires, choisissez x⁻ ou x⁺. Aux extrémités : coupe intérieure à la poutre.');state.inspection={cutMode:$('cut-choice').value,fibreMode:$('fibre-choice').value};put('stress-x',`${fmt(x,3)} m (${f.side==='right'?'x⁺':'x⁻'})`);
 for(const c of charts){const svg=c.row.querySelector('svg'),line=svg.querySelector('.plot-cursor'),dot=svg.querySelector('.plot-dot');attr(line,'x1',c.X(x));attr(line,'x2',c.X(x));attr(dot,'cx',c.X(x));attr(dot,'cy',c.Y((['uy','uz','phi'].includes(c.key)?fs:f)[c.key]));c.row.querySelector('.plot-value').innerHTML=`${sgn((['uy','uz','phi'].includes(c.key)?fs:f)[c.key],3)} <small>${c.unit} · + ${c.direction===1?'↓':'↑'}</small>`;}
 if(plane==='3D'){renderBeam();scheduleSurfaces();return;}const px=70+860*x/state.L;attr($('beam-cursor'),'x1',px);attr($('beam-cursor'),'x2',px);attr($('beam-dot'),'cx',px);scheduleSurfaces();
}
function scheduleSurfaces(){if(rafPending)return;rafPending=true;requestAnimationFrame(()=>{rafPending=false;renderSurfaces();});}
function renderSurfaces(){
 if(!kit||!calculation||$('calculation-results').hidden)return;const f=calculation.at(x,side),p=state.section,peaks=kit.peaks(f),choice=$('fibre-choice').value;
 if(choice!=='manual'){const q=kit.criticalPoint(f,choice);if(q){selected={y:q.y,z:q.z};$('probe-y').value=q.y;$('probe-z').value=q.z;put('fibre-note',!q.active&&choice==='compression'?'Aucune fibre comprimée dans cette coupe.':!q.active&&choice==='tension'?'Aucune fibre tendue dans cette coupe.':`${q.approximate?'Maximum estimé sur le maillage':'Fibre déterminante du champ élastique'} : ${fmt(q.value,4)} MPa ; yₛ=${fmt(q.y,4)}, zₛ=${fmt(q.z,4)} mm. Ce point suit automatiquement la coupe choisie.`);}}else put('fibre-note','Coordonnées locales yₛ / zₛ choisies manuellement, en mm.');
 combinedProjection=drawSection($('section-combined'),p,f,kit,'sigma',camera,selected);
 for(const [kind]of detailSpecs){drawSection($(`section-${kind}`),p,f,kit,kind,camera,selected);put(`peak-${kind}`,`${kind==='vm'?'≈ ':''}${fmt(peaks[kind],2)} MPa`);put(`legend-${kind}`,`${kind==='vm'?'≈ max.':'max. |·|'} ${fmt(peaks[kind])} MPa`);}
 $('normal-range').innerHTML=`σmin <b>${sgn(f.normal.min,3)} MPa</b><br>σmax <b>${sgn(f.normal.max,3)} MPa</b><br>fy / Rp0,2 : ${fmt(state.fy)} MPa`;
 if(!contains(p,selected.y,selected.z)){$('probe-values').textContent=`Le point local yₛ=${fmt(selected.y,3)}, zₛ=${fmt(selected.z,3)} mm n’est pas dans la matière. Encombrement local : yₛ ∈ [${fmt(p.yMin??-p.b/2)} ; ${fmt((p.yMin??-p.b/2)+p.b)}] mm ; zₛ ∈ [${fmt(p.zMin??-p.h/2)} ; ${fmt((p.zMin??-p.h/2)+p.h)}] mm. L’intérieur d’un tube et l’espace entre les semelles d’un I restent vides. Choisissez une fibre automatique ou des coordonnées dans la matière.`;return;}
 const v=kit.stress(f,selected.y,selected.z);$('probe-values').innerHTML=`<b>Au point local yₛ=${fmt(selected.y,2)}, zₛ=${fmt(selected.z,2)} mm</b><br>σNx ${sgn(v.N,3)} ; σMy ${sgn(v.My,3)} ; σMz ${sgn(v.Mz,3)} MPa<br>σx <b>${sgn(v.sigma,3)}</b> ; τxy ${sgn(v.shearY,3)} ; τxz ${sgn(v.shearZ,3)} ; |τT| ${fmt(Math.abs(v.T),3)} ; σVM <b>${fmt(v.vm,3)}</b> MPa`;
}
function chooseFromPointer(event,element,start,end){if(!calculation||$('calculation-results').hidden)return;const rect=element.getBoundingClientRect();if(!rect.width)return;$('cut-choice').value='manual';if(element.id==='beam'&&plane==='3D'){x=spatialAbscissa(event,rect,state.L);inspect();return;}const vw=element.id==='beam'?1000:980,px=(event.clientX-rect.left)/rect.width*vw;const raw=(px-start)/(end-start)*state.L;const snap=calculation.breaks.find(a=>Math.abs(a-raw)<state.L*.004);x=Math.max(0,Math.min(state.L,snap??raw));inspect();}
$('parameters').addEventListener('submit',e=>e.preventDefault());
$('parameters').addEventListener('input',e=>{
 if(e.target.id.startsWith('fold-'))return;
 if(e.target.matches('[data-support-type],[data-restraint],[data-field=direction]'))return;
 if(['profile-filter','family','profile','material','materialForm','shape','section-class','section-method','loads-Ed','net-section','inspect','inspect-exact','side','probe-y','probe-z','cut-choice','fibre-choice'].includes(e.target.id))return;
 if(sectionKeys.includes(e.target.id)||['roll','L'].includes(e.target.id))invalidateStability();
 if(sectionKeys.includes(e.target.id)){$('profile').value='custom';if($('shape').value==='CHS'&&e.target.id==='h')$('b').value=$('h').value;}
 if(e.target.id==='fy')state.fyManual=true;
 recalculate();
});
for(const id of ['section-class','section-method','loads-Ed','net-section'])$(id).addEventListener('change',recalculate);
$('profile-filter').addEventListener('input',fillProfiles);
$('family').addEventListener('change',()=>{$('profile-filter').value='';$('profile').value='';const previous=state.profile;state.profile='';fillProfiles();state.profile=previous;selectProfile();});
function selectProfile(){invalidateStability();const name=$('profile').value,p=profiles[name]??(name==='custom'&&state.section.shape==='PROJECT'?profiles['HEB 200']:null);if(p){if($('material').value==='project'){$('material').value='S235';applyMaterial(true);}state.section={...p};state.profile=name;sectionKeys.forEach(k=>{$(k).value=p[k]??0;});$('shape').value=p.shape;if(!state.fyManual)$('fy').value=yieldStrength($('material').value,p,$('materialForm').value);}recalculate();}
$('rotate-flat').addEventListener('click',()=>{invalidateStability();const p=read().section;for(const [a,b]of [['h','b'],['Iy','Iz'],['Wy','Wz']]){$(a).value=p[b];$(b).value=p[a];}recalculate();});
$('profile').addEventListener('change',selectProfile);
$('shape').addEventListener('change',()=>{invalidateStability();$('profile').value='custom';shapeVisibility();recalculate();});
$('material').addEventListener('change',()=>{refreshMaterialForms();refreshTools();applyMaterial(true);recalculate();});$('materialForm').addEventListener('change',()=>{applyMaterial(false);recalculate();});
for(const [id,type,make]of [['add-point','points',()=>point(-10,state.L/2)],['add-q','distributed',()=>distributed(-5,0,state.L)]])$(id).addEventListener('click',()=>{const count=$(type).querySelectorAll('.load-card').length;if(count>=(type==='points'?24:12))return;$(type).append(loadRow(make(),count,type));renumberLoads();recalculate();});
$('add-support').addEventListener('click',()=>{const count=$('supports').querySelectorAll('.support-card').length;if(count>=12)return;$('supports').append(supportRow(support(state.L/2,'roller'),count));renumberSupports();recalculate();});
$('cut-choice').addEventListener('change',()=>{inspect();try{localStorage.setItem(saveKey,JSON.stringify(state));}catch{}});$('fibre-choice').addEventListener('change',()=>{state.inspection={cutMode:$('cut-choice').value,fibreMode:$('fibre-choice').value};renderSurfaces();try{localStorage.setItem(saveKey,JSON.stringify(state));}catch{}});
$('inspect').addEventListener('input',()=>{$('cut-choice').value='manual';x=Number($('inspect').value);inspect();});$('side').addEventListener('change',()=>{$('cut-choice').value='manual';side=$('side').value;inspect();});$('inspect-exact').addEventListener('change',()=>{const v=numeric($('inspect-exact'));if(!Number.isFinite(v)||v<0||v>state.L){attr($('inspect-exact'),'aria-invalid',true);put('inspection-note',`x doit être compris entre 0 et ${fmt(state.L)} m.`);return;}$('cut-choice').value='manual';x=v;inspect();});
$('calculation-results').addEventListener('pointermove',e=>{if(e.pointerType==='touch'&&!e.buttons)return;const svg=e.target.closest('svg[data-chart]');if(svg)chooseFromPointer(e,svg,58,922);});$('calculation-results').addEventListener('pointerdown',e=>{const svg=e.target.closest('svg[data-chart]');if(svg)chooseFromPointer(e,svg,58,922);});$('beam').addEventListener('pointerdown',e=>chooseFromPointer(e,$('beam'),70,930));
for(const button of document.querySelectorAll('[data-plane]'))button.addEventListener('click',()=>{plane=button.dataset.plane;for(const b of document.querySelectorAll('[data-plane]'))b.classList.toggle('selected',b===button);if(calculation&&!$('calculation-results').hidden){renderBeam();inspect();}});
for(const id of ['probe-y','probe-z'])$(id).addEventListener('change',()=>{const y=numeric($('probe-y')),z=numeric($('probe-z'));if(Number.isFinite(y)&&Number.isFinite(z)){$('fibre-choice').value='manual';selected={y,z};renderSurfaces();}else put('probe-values','Entrez deux coordonnées numériques.');});
$('probe-center').addEventListener('click',()=>{$('fibre-choice').value='sigmaAbs';renderSurfaces();});$('section-combined').addEventListener('pointerdown',e=>{if(!combinedProjection)return;$('fibre-choice').value='manual';const c=$('section-combined'),rect=c.getBoundingClientRect(),p=combinedProjection.unproject((e.clientX-rect.left)*c.width/rect.width,(e.clientY-rect.top)*c.height/rect.height);selected={y:Number(p.y.toFixed(3)),z:Number(p.z.toFixed(3))};$('probe-y').value=selected.y;$('probe-z').value=selected.z;renderSurfaces();});
function toast(msg){put('toast',msg);$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true;},4500);}
$('reset').addEventListener('click',()=>{populate(defaultModel());toast('Cas initial rétabli.');});
for(const button of document.querySelectorAll('[data-example]'))button.addEventListener('click',()=>{let s=defaultModel();s.C=0;s.points=[];s.distributed=[];switch(button.dataset.example){case'course':s=courseModel();break;case'biaxial':s.points=[point(-20,3,35,0),point(-10,4,110,-20)];s.distributed=[distributed(-4,1,5,60,0)];s.C=15;break;case'partial':s.distributed=[distributed(-10,1,4)];break;case'c4':s.distributed=[distributed(-10,0,3)];break;case'continuous':s.supports=[support(0,'pin'),support(3,'roller'),support(6,'roller')];s.distributed=[distributed(-10,0,6)];break;case'cantilever':s.supports=[support(0,'fixed')];s.points=[point(-20,6)];break;default:s.points=[point(-20,3)];}populate(s);toast('Cas de référence chargé.');});
$('export').addEventListener('click',()=>{
 if(!calculation||validate(read()).length)return;const r=calculation,s=state,positions=new Set(r.breaks);for(let i=0;i<=240;i++)positions.add(s.L*i/240);
 const lines=['# Atelier poutres - flexion biaxiale',`# Model_JSON=${JSON.stringify(s)}`,`# Axes=X_longitudinal;Y_largeur;Z_vers_le_haut;N_positif_traction;Axial_via_charges_X`,`# Load_factors=${JSON.stringify(r.loadFactors??[])}`,`# Load_level=ELU_forces_stresses;ELS_displacements`,`# Section_classification=${JSON.stringify(r.classification??{})}`,`# Section_checks=${JSON.stringify(r.sia?.rows??[])}`,`# Plastic_section=${JSON.stringify(r.sia?.plastic?{moduli:r.sia.moduli,capacities:r.sia.plasticCapacities,eta:r.sia.etaPlastic,terms:r.sia.plasticTerms,normativeComplete:false,systemPlastic:false}:null)}`,`# SIA_263_reservations=${JSON.stringify(r.sia?.issues??[])}`,`# Stability_checks=${JSON.stringify(r.stability??{},(key,value)=>typeof value==='number'&&!Number.isFinite(value)?String(value):value)}`,`# Reactions_globales_JSON=${JSON.stringify(r.reactions)}`,`# Point_sonde_y_mm=${selected.y};z_mm=${selected.z}`,'x_m;cote;N_kN;Vy_kN;Vz_kN;My_kNm;Mz_kNm;uy_ELS_mm;uz_ELS_mm;fleche_resultante_ELS_mm;T_kNm;phi_ELS_deg;sigma_min_MPa;sigma_max_MPa;sonde_dans_matiere;sigmaNx_sonde_MPa;sigmaMy_sonde_MPa;sigmaMz_sonde_MPa;sigmaX_sonde_MPa;tauXY_sonde_MPa;tauXZ_sonde_MPa;VM_sonde_MPa'];
 for(const pos of [...positions].sort((a,b)=>a-b))for(const sd of r.breaks.includes(pos)&&pos>0&&pos<s.L?['left','right']:['right']){const f=r.at(pos,sd),fs=r.service.at(pos,sd),inside=!!kit&&contains(s.section,selected.y,selected.z),v=inside?kit.stress(f,selected.y,selected.z):{};lines.push([pos,f.side,...['N','Vy','Vz','My','Mz','uy','uz','deflection','T','phi'].map(k=>(['uy','uz','deflection','phi'].includes(k)?fs:f)[k]),f.normal.min,f.normal.max,inside,...['N','My','Mz','sigma','shearY','shearZ','vm'].map(k=>v[k]??'')].join(';'));}
 const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='atelier-poutres-biaxial.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('CSV préparé : paramètres, composantes, efforts, flèches et contraintes au point sondé.');
});
const beamInfoKey=saveKey+':general';
const beamProjectId=elementKey?.split(':')[0]??'atelier-poutres';
const beamAnnexId=elementKey??'libre';
const beamAnnexHost=$('beam-annex-files');
mountAnnexes(beamAnnexHost,beamProjectId,beamAnnexId,{heading:'',paste:true}).catch(error=>{
 beamAnnexHost.textContent='Impossible de charger les annexes. '+error.message;
});
let beamInfo={};
try{beamInfo=JSON.parse(localStorage.getItem(beamInfoKey))??{};}catch{}
let beamVersionRecord,beamVersionInfo;
 function beamVersionState(){
  const {calculationVersion,...general}=beamInfo;
  if(beamVersionRecord?.model!==state||beamVersionInfo!==beamInfo){
   beamVersionInfo=beamInfo;beamVersionRecord={model:state,general,calculationVersion};
  }
  return beamVersionRecord;
 }
 const versionHost=document.querySelector('.beam-study');
 versionHost.querySelector('h2').insertAdjacentHTML('afterend','<div data-calculation-versions></div>');
 bindCalculationVersions(versionHost,{read:beamVersionState,refresh:()=>location.reload(),write:next=>{
  const previous=localStorage.getItem(saveKey);
  localStorage.setItem(saveKey,JSON.stringify(next.model));
  try{localStorage.setItem(beamInfoKey,JSON.stringify({...next.general,calculationVersion:next.calculationVersion}));}
  catch(error){if(previous==null)localStorage.removeItem(saveKey);else localStorage.setItem(saveKey,previous);throw error;}
  return true;
 }});
 for(const field of document.querySelectorAll('[data-beam-info]')){
 const key=field.dataset.beamInfo;
 field.value=beamInfo[key]??(key==='title'?params.get('studyName')??'':'');
 if(key==='title'&&beamInfo.title==null&&field.value)beamInfo.title=field.value;
 field.addEventListener('input',()=>{
  beamInfo={...beamInfo,[key]:field.value};
  const status=field.closest('section').querySelector('[data-beam-info-status]');
  try{localStorage.setItem(beamInfoKey,JSON.stringify(beamInfo));status.textContent='';}
  catch{status.textContent='Impossible d’enregistrer les données dans ce navigateur.';}
  refreshBeamAttestation();
 });
}
function beamAttestation(){
 const [project,id]=elementKey?.split(':')??['atelier-poutres','libre'];
 const linkedId=params.has('linkedElement')?params.get('linkedElement'):id;
 let record;
 try{record=JSON.parse(localStorage.getItem('sottas-statique-v1'))?.projects?.find(item=>item.id===project);}catch{}
 const element=record?.elements.find(item=>item.id===linkedId);
 const profile=record?.profiles.find(item=>'sottas:'+item.id===state.profile);
 return {project,tool:'Poutre',id,label:beamInfo.title||element?.name||'Atelier poutres',
  href:'#atelier-poutres'+(elementKey?'/'+encodeURIComponent(id):''),signature:beamSignature(state),
  context:beamValidationContext(element?.height,profile,beamInfo)};
}
function refreshBeamAttestation(){
 const context=beamAttestation();
 $('beam-attestation').innerHTML=plausibilityMarkup(calculation?context:null);
 const validation=calculation&&validationFor(context);
 $('print').hidden=!validation;
 $('archive-beam').hidden=!validation||!window.parent.sottasActions?.reportProject()?.id;
}
$('beam-attestation').addEventListener('submit',event=>{
 if(!event.target.matches('[data-plausibility]'))return;
 event.preventDefault();
 const error=calculation?savePlausibility(beamAttestation(),event.target):'Un calcul complet est requis.';
 if(error)event.target.querySelector('[role=status]').textContent=error;
 else refreshBeamAttestation();
});
$('archive-beam').addEventListener('click',async event=>{
 const button=event.currentTarget,context=beamAttestation(),validation=validationFor(context);
 const project=window.parent.sottasActions?.reportProject();
 if(!project||project.id!==context.project||!calculation||!validation)return;
 button.disabled=true;
 try{
  const annexes=await annexMarkup(beamProjectId,beamAnnexId);
  if(validationFor(beamAttestation())?.date!==validation.date)return;
  const source=$('calculation-results'),copy=source.cloneNode(true);
  const originals=[...source.querySelectorAll('canvas')];
  copy.querySelectorAll('canvas').forEach((canvas,i)=>{
   const image=document.createElement('img');
   image.src=originals[i].toDataURL();
   image.alt=originals[i].getAttribute('aria-label')||'Diagramme';
   image.style.maxWidth='100%';
   canvas.replaceWith(image);
  });
  copy.querySelectorAll('button,input,select').forEach(control=>control.remove());
  copy.querySelectorAll('details').forEach(detail=>{detail.open=true;});
  printReport(project,'Rapport de calcul · '+context.label,'<p>Profilé '+esc(state.profile)+' · longueur '+esc(state.L)+' m</p>'+copy.innerHTML+annexes,
   {record:beamVersionState(),archive:{button,context,validation}});
 }catch(error){$('beam-approval-status').textContent=error.message;}
 finally{button.disabled=false;}
});
$('print').addEventListener('click',async()=>{
 const button=$('print');
 if(button.disabled||!calculation||!validationFor(beamAttestation()))return;
 button.disabled=true;
 const annex=document.createElement('div');
 try{
  annex.innerHTML=await annexMarkup(beamProjectId,beamAnnexId);
  if(!calculation||!validationFor(beamAttestation()))return;
  const record=beamVersionState(),opening=document.createElement('div');
  if(record.calculationVersion){
   const project=window.parent.sottasActions?.reportProject()??{};
   opening.innerHTML=reportOpeningStyle+commonCoverStyle+reportOpening(project,'Rapport de calcul · '+beamAttestation().label,record).front;
   document.body.prepend(opening);
  }
  document.body.append(annex);
  await Promise.allSettled([...annex.querySelectorAll('img')].map(img=>img.decode()));
  const sections=[...document.querySelectorAll('details')],previous=sections.map(detail=>detail.open);
  sections.forEach(detail=>detail.open=true);
  const restore=()=>{opening.remove();annex.remove();sections.forEach((detail,i)=>detail.open=previous[i]);};
  window.addEventListener('afterprint',restore,{once:true});
  window.print();
 }catch(error){annex.remove();toast('Impression impossible · '+error.message);}
 finally{button.disabled=false;}
});
put('catalog-count',`${Object.keys(profiles).length} sections proposées : ${Object.keys(profiles).filter(n=>n.startsWith('HEB')).length} HEB, ${Object.keys(profiles).filter(n=>n.startsWith('IPE')).length} IPE, ${Object.keys(profiles).filter(n=>n.startsWith('ROR')).length} ROR , ${Object.keys(profiles).filter(n=>n.startsWith('RRW')).length} RRW et ${Object.keys(profiles).filter(n=>n.startsWith('FLA')).length} FLA.`);
const checks=referenceChecks();put('validation-summary',`${checks.filter(c=>c.pass).length}/${checks.length} contrôles de référence exécutés à l’ouverture : cas du cours, charge centrale, charge répartie, charges partielles C4 p.170, poutre continue, flexion Y, angles, contraintes et vérifications SIA EE. ${checks.every(c=>c.pass)?'Tous concordent avec les solutions de référence.':'Échec de contrôle : résultats à examiner.'}`);
if(!checks.every(c=>c.pass))console.error('Reference checks failed',checks);
populate(state);
