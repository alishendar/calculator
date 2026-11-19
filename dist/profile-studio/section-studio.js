import {geometricSection} from './statics.js';
import {sectionModulusY,connectedSection,profileThumbnail} from './connection-models.js';
import {materialGrade,MATERIAL_GRADES} from './material-grades.js';
import {sectionDimensions} from './section-dimensions.js';
import {mbuCalculationHtml,bindMbuWorksheetControls} from './mbu-worksheet-view.js';
export function initSectionStudio({getBank,api,persist,bankOps}){
const q=s=>document.querySelector(s),e=api.escape,f=v=>api.format(v,2),workspace=q('.workspace');document.body.classList.add('section-studio');
const sottas=document.body.classList.contains('sottas-embedded');
const grades=Object.entries(MATERIAL_GRADES).filter(([,g])=>!sottas||g.family==='aluminium');
const top=document.createElement('div');top.className='section-studio-top';top.innerHTML='<button id="studioImportDXF" class="primary">＋ Importer les coques DXF</button><label>Modèle de connexion<select id="studioMethod"><option value="rigid">Rigide</option><option value="rate">Taux de rigidité</option><option value="en">EN 14024 · charge uniforme</option><option value="mbu">MBU · charge sinusoïdale</option></select></label>';q('.canvas-head').after(top);q('#studioImportDXF').onclick=()=>q('#dxfInput').click();function selectModel(mode){
 api.update(state=>{
  state.connectionModel??={};
  state.connectionModel.mode=mode;
  if(sottas)state.sottasReportMode=mode;
 });
 if(sottas)window.dispatchEvent(new Event('sottas-profile-model-changed'));
}
q('#studioMethod').onchange=ev=>selectModel(ev.target.value);
const shells=document.createElement('section');shells.id='studioShells';shells.className='studio-shells';q('.canvas-footer').after(shells);

const comparison=document.createElement('section');comparison.className='sottas-comparison';
const parameters=document.createElement('section');parameters.className='sottas-comparison sottas-parameters';
let keepParameters=false;
const technical=document.createElement('details');technical.className='studio-technical';technical.innerHTML='<summary>Isolateur et paramètres de la liaison</summary>';workspace.append(technical);technical.append(q('.right'));
const gap=document.createElement('p');gap.className='studio-gap';technical.before(gap);
const table=document.createElement('section');table.className='studio-section-values';workspace.append(table);
if(sottas){
 const shearReview=document.createElement('section');shearReview.id='dxf-shear-review';shearReview.className='sottas-comparison';shearReview.hidden=true;
 const style=document.createElement('style');
 style.textContent='.dxf-shear-overlay{display:flex;flex-wrap:wrap;gap:1rem;align-items:center}.dxf-shear-overlay svg{width:min(100%,260px);height:300px;background:#f4f7f8}.dxf-shear-overlay span{display:inline-block;width:1em;height:.65em}.shear-y{background:#09869c}.shear-z{background:#a54b19}';
 document.head.append(style);
 technical.after(parameters,shearReview,comparison);top.querySelector('label').hidden=true;technical.querySelector('summary').textContent='Géométrie détaillée et exports';}
const coords=document.createElement('details');coords.className='studio-coordinates';coords.innerHTML='<summary>Modifier le contour sélectionné · sommets et coordonnées</summary>';coords.append(q('.editor-bottom'));workspace.append(coords);
const values=r=>r.errors?.length?'<p class="notice">'+r.errors.map(e).join('<br>')+'</p>':`<table class="verification-table"><tr>${['A (mm²)','Iy (mm⁴)','Iz (mm⁴)','Wy (mm³)','Wz (mm³)','Masse (kg/m)'].map(v=>'<th>'+v+'</th>').join('')}</tr><tr>${['A','Iy','Iz','Wy','Wz','mass'].map(k=>'<td>'+f(r[k])+'</td>').join('')}</tr></table>`;
function render(){const s=api.getSection(),dimensions=sectionDimensions(s);gap.textContent=dimensions.bounds?`Encombrement global : ${f(dimensions.width)} × ${f(dimensions.height)} mm · Espace entre coques : ${dimensions.gap?f(dimensions.gap.value)+' mm (axe '+dimensions.gap.axis+')':'à définir par les contours et leur affectation'}`:'';q('#studioMethod').value=(sottas?s.sottasReportMode:null)||s.connectionModel?.mode||'rigid';const solids=s.zones.filter(z=>!z.hole);shells.innerHTML=solids.length?solids.map((z,i)=>{const spec=z.materialSpec||(!sottas?s.materialSpec:null)||{grade:sottas?'':'6060T6',form:'EP',thickness:2},r=geometricSection(s.zones.filter(v=>v.id===z.id||v.parent===z.id),s.materials);return `<article class="studio-shell" data-studio-shell="${e(z.id)}"><h2>Coque ${i+1} · ${e(z.name)}</h2><div class="frame-fields"><label>Matière<select data-shell-grade>${sottas?'<option value="">Choisir un alliage</option>':''}${grades.map(([k,g])=>`<option value="${k}" ${k===spec.grade?'selected':''}>${e(g.name)}</option>`).join('')}</select></label><label>Coque<select data-shell-role><option value="unassigned">À affecter</option><option value="inner" ${z.shell==='inner'?'selected':''}>Intérieure</option><option value="outer" ${z.shell==='outer'?'selected':''}>Extérieure</option></select></label>${sottas?'':`<label>Forme de produit<input data-shell-form value="${e(spec.form)}" placeholder="EP, ET, DT, rolled, hollow"></label><label>Épaisseur (mm)<input data-shell-thickness type="number" step="any" value="${spec.thickness}"></label>`}</div><h3>Valeurs calculées · cavités déduites</h3>${values(r)}</article>`;}).join(''):`<article class="studio-shell"><h2>Section sans contours</h2><p>Importez les coques DXF ou renseignez les propriétés d’un profilé de bibliothèque.</p>${s.manual?values(connectedSection(s)):''}</article>`;
for(const card of shells.querySelectorAll('[data-studio-shell]')){const id=card.dataset.studioShell;card.querySelector('[data-shell-role]').onchange=ev=>api.update(state=>{state.zones.find(z=>z.id===id).shell=ev.target.value;});const apply=()=>{
 const grade=card.querySelector('[data-shell-grade]').value;
 if(sottas){
  const base=MATERIAL_GRADES[grade];
  api.update(state=>{
   const z=state.zones.find(v=>v.id===id);
   if(!base){delete z.materialSpec;z.material='al';return;}
   z.materialSpec=z.materialSpec?.grade===grade?z.materialSpec:{grade};
   z.material='coque-'+id;
   state.materials[z.material]={name:base.name,density:base.density,color:'#8faab7'};
   delete state.materialSpec;
   state.materialFamily=base.family;state.alpha=base.alpha;
   state.mechanics??={};state.mechanics.E??=base.E;
  });
  return;
 }
 const spec={grade,form:card.querySelector('[data-shell-form]').value,thickness:+card.querySelector('[data-shell-thickness]').value};
 const g=materialGrade(grade,spec);
 if(!g.valid){api.toast(g.issues.join(' '));return;}
 api.update(state=>{
  const z=state.zones.find(v=>v.id===id);
  z.materialSpec=spec;z.material='coque-'+id;
  state.materials[z.material]={name:grade,density:g.density,color:'#8faab7'};
  state.materialSpec=spec;state.materialFamily=g.family;state.alpha=g.alpha;
  state.mechanics??={};state.mechanics.E=g.E;
 });
};for(const control of card.querySelectorAll('[data-shell-grade],[data-shell-form],[data-shell-thickness]'))control.onchange=apply;}

if(comparison.isConnected){
 const worksheetOpen=parameters.querySelector('[data-mbu-extra] details')?.open;
 const m=s.mechanics??{},model=s.connectionModel??{};
 const numeric=(group,key,label,value,min=0,max)=>'<label>'+label+'<input type="number" data-group="'+group+'" data-param="'+key+'" min="'+min+'" '+(max==null?'':'max="'+max+'"')+' step="any" '+(['E','L'].includes(key)?'required ':'')+'value="'+e(value??'')+'"></label>';
 const confirmation=(group,key,label,value)=>'<label class="validation"><input type="checkbox" data-group="'+group+'" data-param="'+key+'" '+(value?'checked':'')+'><span>'+label+'</span></label>';
 if(!keepParameters){
 parameters.innerHTML='<h2>Paramètres de calcul</h2><div class="frame-fields">'+
  numeric('mechanics','E','Module E commun (MPa)',m.E??70000,1)+
  numeric('mechanics','L','Portée de comparaison (mm) · EN 14024 et MBU',m.L??3000,1)+
  numeric('sottasSection','j','Constante de torsion J (mm⁴) · valeur documentée',s.sottasSection?.j,0)+
  numeric('sottasSection','Avy','Aire de cisaillement Avy (mm²)',s.sottasSection?.Avy,0)+
  numeric('sottasSection','Avz','Aire de cisaillement Avz (mm²)',s.sottasSection?.Avz,0)+'</div>'+
  '<div class="sottas-comparison-grid"><article><h3>Rigide</h3><p>Liaison complète. Le calcul utilise la géométrie des coques.</p></article>'+
  '<article><h3>Rigidité à choix</h3>'+numeric('connectionModel','eta','Taux de rigidité (0 à 1)',model.eta,0,1)+'</article>'+
  '<article><h3>EN 14024</h3><label>Type de liaison<select data-group="mechanics" data-param="type" aria-describedby="en-type-help">'+
  [['','Choisir'],['A','Type A'],['B','Type B']].map(([value,label])=>'<option value="'+value+'" '+(m.type===value?'selected':'')+'>'+label+'</option>').join('')+
  '</select></label><p id="en-type-help" class="muted sottas-param-help">Les deux types transmettent le cisaillement.<br><strong>Type A</strong> · Après rupture en cisaillement, la résistance à l’arrachement des coques reste sensiblement la même.<br><strong>Type B</strong> · La rupture en cisaillement diminue cette résistance.<br>Reprendre le type indiqué dans le rapport d’essai du système.</p>'+numeric('mechanics','c','Constante d’essai c (N/mm²)',m.c)+
  confirmation('mechanics','scopeConfirmed','Deux coques de même E, une couche de liaison, appuis simples et charge uniforme.',m.scopeConfirmed)+'</article>'+
  '<article><h3>MBU</h3>'+numeric('connectionModel','c20','Constante c₂₀ (N/mm²)',model.c20)+
  confirmation('connectionModel','confirmed','Deux coques séparées suivant z, même E, appuis simples et charge sinusoïdale.',model.confirmed)+'</article></div><div data-mbu-extra></div>';
 const mbuSection={...s,connectionModel:{...model,mode:'mbu'}};
 const worksheet=parameters.querySelector('[data-mbu-extra]');
 bindMbuWorksheetControls(worksheet,api,mbuSection);
 worksheet.querySelector('details').open=!!worksheetOpen;
 parameters.onchange=event=>{
  const control=event.target,{group,param}=control.dataset;
  if(!group)return;
  if(!control.validity.valid){control.reportValidity();return;}
  const value=control.type==='checkbox'?control.checked:control.type==='number'?(control.value===''?null:control.valueAsNumber):control.value;
  keepParameters=true;
  try{api.update(state=>{state[group]={...(group==='connectionModel'?{mode:'rigid'}:{}),...state[group],[param]:value};});}
  finally{keepParameters=false;}
 };
 }
 const modes=[['rigid','Rigide'],['rate','Rigidité à choix'],['en','EN 14024'],['mbu','MBU']];
 const selected=s.sottasReportMode??(s.sottasUseConnection&&['rigid','rate'].includes(model.mode)?model.mode:'');
 const props=[['A','A (mm²)'],['mass','kg/m'],['Iy','Iy (mm⁴)'],['Iz','Iz (mm⁴)'],['Iyz','Iyz (mm⁴)'],['Wy','Wy (mm³)'],['Wz','Wz (mm³)']];
 comparison.innerHTML='<h2>Comparaison des valeurs statiques · L = '+f(s.mechanics?.L)+' mm</h2><div class="sottas-comparison-grid">'+modes.map(([mode,title])=>{
  let r;
  try{r=connectedSection({...s,connectionModel:{...s.connectionModel,mode}});}catch(error){r={issues:[error.message]};}

  const comparable=['rigid','rate','en','mbu'].includes(mode);
  const yExtreme=comparable&&r.bounds?Math.max(r.bounds.ymax-r.cy,r.cy-r.bounds.ymin):null;
  const indicativeValues={Wy:sectionModulusY(r),Wz:yExtreme>0?r.Iz/yExtreme:null};
  return '<article class="sottas-model-card"><h3 id="sottas-model-'+mode+'">'+title+'</h3><button type="button" data-sottas-model="'+mode+'" aria-labelledby="sottas-model-'+mode+'" aria-pressed="'+(selected===mode)+'"></button>'+(r.issues?.length?'<p>'+r.issues.map(e).join('<br>')+'</p>':'<dl>'+props.map(([key,label])=>{
   const indicative=comparable&&Object.hasOwn(indicativeValues,key);
   return '<div><dt>'+(indicative?key+' comparatif (mm³)':label)+'</dt><dd>'+f(indicative?indicativeValues[key]:r[key])+'</dd></div>';
  }).join('')+'</dl>'+(r.invalidWy?'<p class="notice">Wy de la feuille MBU à vérifier. La valeur brute reste visible dans le détail MBU.</p>':''))+'</article>';
 }).join('')+'</div>';
comparison.insertAdjacentHTML('beforeend','<p class="muted">Wy et Wz comparatifs = inertie du modèle divisée par la distance à la fibre extrême de la section géométrique. Ces valeurs servent à comparer les rigidités. En EN 14024 et MBU, la fiche enregistre la méthode et ses paramètres. SOTTAS recalcule les inerties avec la longueur de chaque barre de la façade. La portée ci-dessus sert à la comparaison.</p>');
 for(const card of comparison.querySelectorAll('[data-sottas-model]'))card.onclick=()=>{
  const mode=card.dataset.sottasModel;
  selectModel(mode);
  comparison.querySelector('[data-sottas-model="'+mode+'"]')?.focus({preventScroll:true});
 };
 const mbuDetails=document.createElement('details');
 mbuDetails.innerHTML='<summary>Détail du calcul MBU</summary>'+mbuCalculationHtml(mbuSection);
 comparison.append(mbuDetails);
 table.hidden=true;
}
const mode=s.connectionModel?.mode||'rigid',explain={rigid:'I = Σ (Ii + Ai di²). W = I / distance à la fibre extrême.',rate:'Ieff = Ilibre + η (Irigide − Ilibre). Le taux η est défini dans les paramètres de liaison.',mbu:'ν = 1 − Ilibre/Irigide ; λ² = c20 d² L² / [E Irigide ν(1 − ν)] ; C = λ² / (π² + λ²) ; Ieff = Ilibre/(1 − ν C). Wy,o et Wy,u suivent les expressions signées de votre feuille ; Iz est la somme des inerties propres.',en:'λ² = L² c Irigide d²/[E Ilibre(Irigide − Ilibre)] ; Aq = 1 − 8 tanh(λ/2)tanh(λ/4)/λ² ; Cq = 1 − 48 Aq/(5λ²) ; Ieff = 1/[Cq/Irigide + (1 − Cq)/Ilibre]. Wq provient des contraintes des fibres.'};table.innerHTML=`<h2>Valeurs de la section assemblée · ${e(q('#studioMethod').selectedOptions[0].textContent)}</h2><p>${e(explain[mode])}</p><p>E : ${f(s.mechanics?.E||70000)} N/mm² · ${mode==='mbu'?'c20 : '+f(s.connectionModel?.c20)+' N/mm²':mode==='en'?'c : '+f(s.mechanics?.c)+' N/mm²':mode==='rate'?'η : '+f(s.connectionModel?.eta):'Liaison complète'}</p><div class="verification-table-wrap"><table class="verification-table"><tr><th>L (mm)</th><th>Iy (mm⁴)</th><th>Iz (mm⁴)</th><th>Wy (mm³)</th><th>Wz (mm³)</th><th>État</th></tr>${Array.from({length:8},(_,i)=>{const L=(i+1)*500,r=connectedSection(s,L);return `<tr><td>${L}</td>${['Iy','Iz','Wy','Wz'].map(k=>'<td>'+f(r[k])+'</td>').join('')}<td>${(r.issues||[]).map(e).join('; ')||(r.couplingIgnored?'Calcul scalaire · couplage non résolu':'Calculé')}</td></tr>`;}).join('')}</table></div><p>Pour les contrôles des barres, la longueur exacte du modèle est utilisée.</p>`;
if(mode==='en'){const diagnostic=connectedSection(s,s.mechanics?.L||3000);if(diagnostic.couplingIgnored)table.insertAdjacentHTML('afterbegin','<p class="notice">EN 14024 : calcul séparé par axe. Iyz géométrique = '+f(diagnostic.geometricIyz)+' mm⁴. Le tableau fournit les valeurs scalaires ; la flexion couplée y/z reste à traiter séparément. Le portique équivalent nécessite une confirmation explicite.</p>');}if(mode==='mbu'){table.insertAdjacentHTML('beforeend',mbuCalculationHtml(s));bindMbuWorksheetControls(table,api);}
q('#studioBankDelete')?.remove();const del=document.createElement('button');del.id='studioBankDelete';del.className='danger';del.textContent='Supprimer ce profilé de la banque';del.onclick=()=>q('#removeProfile').click();q('.library-tabs').after(del);persist();}
document.addEventListener('atelier:render',render);render();
}
