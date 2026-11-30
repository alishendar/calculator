import {mountToolNotes,toolNotesMarkup,studyNoteTitle} from './personal-notes.mjs';
import {mountParapetSheet,parapetCaseSignature} from './parapet-sheet.mjs?v=solveur-disque';
import {bindCalculationVersions,calculationVersionNumber,calculationRevisions,selectCalculationRevision} from './calculation-versions.mjs';
import {reportLoad} from './report-opening.mjs';
import {plausibilityMarkup,savePlausibility,validationFor,technicalSignature,fingerprint,calculationDependencies,changedProjectActions,inheritedFacadeLoads} from './plausibility.mjs';
import {annexMarkup,mountAnnexes,annexRecordsMarkup,previewAnnexPDF} from './plan-annexes.mjs';
import {windTable,combinationGrid,newLoadCase,addLoadCaseButtons} from './charge-tables.mjs?v=elu-els';
import {factorFor,modes,validModes} from './sia260-factors.mjs';
import {materialForms,materialReference,aluminium} from './sections/materials.mjs';
import {esc,fmt,table,printReport,reportButtons,reportSection} from './facade-report.mjs';

const titles={'sous-constructions':'Sous-constructions',acroteres:'Acrotères'};
const fixings=['U contre U réglable','Oméga posé','Pose sur planche','Autre'];
const specs=[
 ['sheet','Tôle / matériau / nuance'],['sheetThickness','Épaisseur de la tôle (mm)','number'],
 ['spacing','Entraxe des sous-constructions (mm)','number'],['supportSection','Profilé de sous-construction / dimensions'],
 ['supportThickness','Épaisseur de la sous-construction (mm)','number'],['substrate','Support / substrat'],
 ['screws','Vis / référence / diamètre × longueur'],['screwSpacing','Entraxe des vis (mm)','number'],
 ['edgeDistances','Distances aux bords / dispositions particulières']
];
const options=(choices,current)=>choices.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>').join('');
const actionLabel=a=>[a.name,a.zone,a.context].filter(Boolean).join(' · ');
const elementLabel=e=>[e.name,e.elementName,e.kind].filter(Boolean).join(' · ');
const actionValue=a=>a.value==null||a.value===''?'—':String(a.value)+(a.unit?' '+a.unit:'');
const header=(value)=>'<h2>'+esc(value)+'</h2>';
const note=(value)=>value?.trim()?'<p style="white-space:pre-wrap">'+esc(value)+'</p>':'';
const id=()=>crypto.randomUUID();
const imageTypes=['image/png','image/jpeg','image/webp'];
const readImage=file=>new Promise((resolve,reject)=>{
 const reader=new FileReader();
 reader.onload=()=>resolve(reader.result);
 reader.onerror=()=>reject(new Error('Impossible de lire cette image.'));
 reader.readAsDataURL(file);
});

const anchorCaseLabels=(study,anchor)=>anchor.cases.map(ref=>{
 const current=study.cases.find(c=>c.id===ref);
 return current?current.name+' · '+current.state:'Cas supprimé';
});
const anchorTitle=(anchor,i)=>anchor.name.trim()||'Ancrage '+(i+1);
const hasProduct=p=>p.it?.trim()||p.label?.trim();
const usedAnchors=study=>(study.anchors??[]).filter(a=>a.name.trim()||a.cases.length||a.image||a.pdf||a.comment.trim()||a.products.some(hasProduct));
const anchorPDFs=study=>usedAnchors(study).filter(a=>a.pdf);
const blankProduct=()=>({label:'',it:''});
const blankAnchor=()=>({id:id(),name:'',caption:'',comment:'',cases:[],products:[blankProduct()]});
async function printAnchors(study){
 const pdfs=anchorPDFs(study);
 return (await Promise.all(usedAnchors(study).map(async a=>
  '<h3>'+esc(anchorTitle(a,study.anchors.indexOf(a)))+'</h3><p>Cas analysés · '+esc(anchorCaseLabels(study,a).join(', ')||'Non renseignés')+'</p>'+
  (a.products.some(hasProduct)?table(['Code d’article','Désignation'],a.products.filter(hasProduct).map(p=>[p.it,p.label])):'')+
  await figure(a.image,a.caption||'Détail de l’ancrage')+note(a.comment)+
  (a.pdf?'<p>Annexe ancrage '+(pdfs.indexOf(a)+1)+' · '+esc(a.pdf.name)+'</p>':'')))).join('')||'<p>Aucune fiche d’ancrage renseignée.</p>';
}

function openStore(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('sottas-technical-studies',1);
  request.onupgradeneeded=()=>{
   request.result.createObjectStore('studies',{keyPath:'id'}).createIndex('scope',['projectId','kind']);
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}
async function database(mode,operation){
 const db=await openStore();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('studies',mode);
   const request=operation(tx.objectStore('studies'));
   tx.oncomplete=()=>resolve(request.result);
   tx.onabort=()=>reject(tx.error??request.error);
  });
 }finally{db.close();}
}

export async function technicalStudies(projectId){
 const entries=await Promise.all(Object.keys(titles).map(kind=>database('readonly',store=>store.index('scope').getAll([projectId,kind]))));
 return entries.flat();
}
function field(key,label,value,type='text'){
 const input=type==='textarea'?'<textarea rows="4" data-value="'+key+'">'+esc(value)+'</textarea>':
  '<input data-value="'+key+'" type="'+type+'" value="'+esc(value)+'"'+(type==='number'?' min="0" step="any"':'')+'>';
 return '<label class="field">'+esc(label)+input+'</label>';
}
function imageInput(file,key){
 return '<div class="technical-image"><label class="field">Image PNG, JPEG ou WebP<input type="file" accept="'+imageTypes.join(',')+'" data-image="'+key+'"></label>'+
  (file?'<figure><img data-preview="'+key+'" alt="'+esc(file.name)+'"><figcaption>'+esc(file.name)+'</figcaption></figure>'+
   '<button type="button" class="compact" data-clear-image="'+key+'">Retirer l’image</button>':'')+'</div>';
}
const resistanceGrades=[['S235','Acier S235 · EN 10025-2'],['S355','Acier S355 · EN 10025-2'],
 ['1.4301','Inox 1.4301'],['1.4401','Inox 1.4401'],...Object.entries(aluminium).map(([key,value])=>[key,value.label]),['manual','Valeur selon certificat']];
const stressKinds=[['mises','Contrainte équivalente de von Mises'],['uniaxial','Contrainte normale uniaxiale']];
const resistanceForm=key=>materialForms[key]??[];
const positive=value=>value!=null&&value!==''&&Number.isFinite(Number(value))&&Number(value)>0;
function limitFor(c){
 if(c.grade==='manual')return positive(c.characteristic)&&c.source?.trim()?
  {fk:Number(c.characteristic),source:c.source.trim()}:null;
 if(!positive(c.thickness))return null;
 const t=Number(c.thickness);
 if(c.grade==='S235'||c.grade==='S355')return t<=16?
  {fk:Number(c.grade.slice(1)),source:'EN 10025-2 · produit laminé à chaud, t ≤ 16 mm'}:null;
 if(!resistanceForm(c.grade).some(([key])=>key===c.form))return null;
 const ref=materialReference(c.grade,{t},c.form);
 return ref?.valid?{fk:ref.fy,source:'Tableau matière SOTTAS · '+ref.label}:null;
}
function safetyFactor(grade){
 if(grade==='S235'||grade==='S355')return {value:'1.05',label:'SIA 263 · γM1 = 1,05'};
 if(Object.hasOwn(aluminium,grade??''))return {value:'1.1',label:'EN 1999-1-1 · γM1 = 1,10 (valeur recommandée)'};
 return null;
}
function resistanceRatio(c){
 if(!c)return null;
 const limit=limitFor(c),sigma=Number(c.stress),gamma=Number(c.gamma);
 return limit&&gamma>=1&&Number.isFinite(gamma)&&c.stress!=null&&c.stress!==''&&Number.isFinite(sigma)&&sigma>=0&&
  stressKinds.some(([key])=>key===c.kind)?sigma*gamma/limit.fk:null;
}
const imagesOf=r=>r.images??(r.image?[{file:r.image}]:[]);
const resultsFor=(study,caseId)=>study.results.filter(r=>r.reference==='case:'+caseId);
function caseChecks(study,heading=header){
 const cases=study.kind==='acroteres'?study.cases.filter(c=>resultsFor(study,c.id).some(r=>r.title||r.notes||imagesOf(r).length||r.resistance?.stress)):study.cases;
 if(!cases.length)return '';
 return heading(study.kind==='acroteres'?'Contrôle des résultats externes':'Contrôle par cas de charge')+table(['Cas','État limite','Images','Utilisation max.','Contrôle'],cases.map(c=>{
  const results=resultsFor(study,c.id),ratios=results.map(r=>resistanceRatio(r.resistance));
  const complete=ratios.length>0&&ratios.every(v=>v!=null);
  const values=ratios.filter(v=>v!=null);
  const max=values.length?Math.max(...values):null;
  return [c.name,c.state,results.reduce((n,r)=>n+imagesOf(r).length,0),max==null?'—':fmt(max*100,1)+' %',
   max>1?'Dépassé':complete?'OK · contrainte':'À renseigner'];
 }),row=>row[4]==='Dépassé');
}
async function printGallery(images,title){
 return (await Promise.all(images.map((item,i)=>figure(item.file,item.comment?.trim()||title+' · '+(i+1))))).join('');
}
function resistanceSummary(c){
 if(!c?.grade)return '<p class="muted">Choisis une nuance pour vérifier la contrainte saisie.</p>';
 const limit=limitFor(c);
 if(!limit)return '<p>Limite caractéristique indisponible. Vérifie la forme et l’épaisseur, ou saisis une valeur justifiée par un certificat.</p>';
 const name=resistanceGrades.find(([key])=>key===c.grade)?.[1];
 const kind=stressKinds.find(([key])=>key===c.kind)?.[1];
 const design=Number(c.gamma)>=1&&positive(c.gamma)?limit.fk/Number(c.gamma):null;
 const sigma=c.stress!==''&&c.stress!=null&&Number.isFinite(Number(c.stress))&&Number(c.stress)>=0?Number(c.stress):null;
 const ratio=resistanceRatio(c);
 return '<div class="technical-resistance-summary">'+table(['Paramètre','Valeur'],[
  ['Matériau',name],['Épaisseur',positive(c.thickness)?fmt(Number(c.thickness))+' mm':'—'],
  ['Limite caractéristique fᵧ / f₀,₂',fmt(limit.fk)+' MPa'],['Référence',limit.source],
  ['Coefficient partiel γM',design==null?'—':Number(safetyFactor(c.grade)?.value)===Number(c.gamma)?
   safetyFactor(c.grade).label:fmt(Number(c.gamma))],
  ['Résistance de calcul fᵈ',design==null?'—':fmt(design)+' MPa'],
  ['Contrainte maximale de calcul saisie',sigma==null?'—':fmt(sigma)+' MPa'+(kind?' · '+kind:'')]
 ])+(ratio==null?'<p>Renseigne γM selon le référentiel du projet ainsi que le type et la valeur de contrainte pour obtenir le contrôle.</p>':
  '<p><strong class="facade-check-status '+(ratio<=1?'passed':'failed')+'">'+(ratio<=1?'OK · contrainte':'Non OK · contrainte dépassée')+
  ' · '+fmt(100*ratio,1)+' %</strong></p>')+
  '<p class="muted">Comparaison σEd ≤ fᵈ, avec fᵈ = fᵧ ou f₀,₂ divisé par γM. Contrôle de la limite élastique du matériau de base. Stabilité, voilement, soudures et assemblages à vérifier séparément.</p></div>';
}
function resistanceFields(c={}){
 const forms=resistanceForm(c.grade);
 const select=(key,label,choices)=>'<label class="field">'+label+'<select data-resistance="'+key+'">'+options([['','Choisir'],...choices],c[key])+'</select></label>';
 const input=(key,label,type='number')=>'<label class="field">'+label+'<input data-resistance="'+key+'" type="'+type+'" value="'+esc(c[key])+'"'+(type==='number'?' step="any" min="'+(key==='gamma'?'1':'0')+'"':'')+'></label>';
 return '<section class="technical-resistance"><h3>Contrôle de la contrainte maximale</h3><div class="form-grid">'+select('grade','Matériau / nuance',resistanceGrades)+
  (forms.length?select('form','Forme du produit',forms):'')+input('thickness','Épaisseur du produit (mm)')+
  (c.grade==='manual'?input('characteristic','Limite caractéristique fᵧ ou f₀,₂ (MPa)')+input('source','Certificat / référence','text'):'')+
  (safetyFactor(c.grade)?'<label class="field">Coefficient de sécurité de référence<select data-gamma-choice>'+
   options([[safetyFactor(c.grade).value,safetyFactor(c.grade).label],['manual','Autre coefficient']],Number(c.gamma)===Number(safetyFactor(c.grade).value)?safetyFactor(c.grade).value:'manual')+
   '</select></label>':'')+input('gamma','Coefficient partiel γM')+select('kind','Type de contrainte',stressKinds)+input('stress','Contrainte maximale de calcul (MPa)')+
  '</div><div aria-live="polite" data-resistance-summary>'+resistanceSummary(c)+'</div></section>';
}
function referenceOptions(study,current){
 return options([['','Sans association'],...study.actions.map(a=>['action:'+a.id,'Action · '+actionLabel(a)])],current);
}
function resultReference(study,value){
 if(value.startsWith('action:')){
  const a=study.actions.find(a=>a.id===value.slice(7));
  return a?'Action · '+actionLabel(a)+' · '+actionValue(a):'';
 }
 const c=study.cases.find(c=>'case:'+c.id===value);
 return c?'Cas · '+c.name+' ('+c.state+')':'';
}
async function figure(file,caption){
 if(!file)return '';
 return '<figure style="margin:8px 0 12px;break-inside:avoid"><img style="display:block;max-width:100%;max-height:150mm;object-fit:contain" src="'+
  esc(await readImage(file))+'" alt="'+esc(caption)+'"><figcaption>'+esc(caption)+'</figcaption></figure>';
}

const parapetGrades={'5005':'EN AW-5005','6082T6':'EN AW-6082','1.4301':'Inox 1.4301',S235:'S235',S355:'S355'};
function sheetForStudy(study){
 return study.parapet??{
  ...(parapetGrades[study.sheetGrade]?{material:parapetGrades[study.sheetGrade]}:{}),
  ...(positive(study.sheetThickness)?{thickness:Number(study.sheetThickness)}:{})
 };
}
function sheetCaseSignature(study,c){
 return parapetCaseSignature(sheetForStudy(study),{...c,terms:c.factors},study.actions,calculationVersionNumber(study)-1);
}
function savedReportFor(study,c){
 const saved=study.parapetReports?.[c.id];
 if(!saved)return null;
 return (saved.caseSignature?saved.caseSignature===sheetCaseSignature(study,c):saved.signature===integratedSheetSignature(study))?saved:null;
}
function sheetCaseTable(study,report=false){
 if(study.kind!=='acroteres'||!study.cases.length)return '';
 const rows=study.cases.flatMap(c=>{
  const saved=savedReportFor(study,c);
  if(report&&!saved)return [];
  const summary=study.parapetSummaries?.[c.id];
  let value='À calculer',components='—',reaction='—';
  if(summary?.signature===sheetCaseSignature(study,c)){
   value=c.state==='ELU'?fmt(summary.stress,3)+' MPa':fmt(summary.delta,3)+' mm';
   if(c.state==='ELS')components=summary.ranges.map((r,i)=>'XYZ'[i]+' ['+fmt(r.min,3)+' à '+fmt(r.max,3)+']').join(' · ');
   reaction=fmt(summary.screw,3)+' kN';
  }else if(saved){
   // Older validated files contain the original formatted summary in the report.
   const fragment=document.createElement('template');
   fragment.innerHTML=saved.html;
   value=[...fragment.content.querySelectorAll('p')].find(p=>p.textContent.startsWith('Masse '))?.textContent??'Voir le résultat validé';
   if(c.state==='ELS'){
    const lines=[...fragment.content.querySelectorAll('tbody tr')].map(tr=>[...tr.cells].map(td=>td.textContent));
    components=lines.filter(([k])=>['X','Y','Z'].includes(k)).map(([k,min,max])=>k+' ['+min+' à '+max+']').join(' · ')||'—';
   }
  }
  return [[c.name,c.state==='ELU'?'Contrainte équivalente maximale':'Déplacement total maximal',value,components,reaction,saved?'Validée':value==='À calculer'?'—':'À confirmer']];
 });
 return rows.length?'<section data-sheet-case-summary><h3>Résultats calculés de la tôle</h3>'+table(['Cas','Grandeur','Résultat','Déplacements min. à max. (mm)','Réaction max. par vis','Plausibilité'],rows)+'</section>':'';
}
function integratedSheetSignature(study){
 const {caseReviews,...geometry}=study.parapet??{};
 return fingerprint([geometry,study.actions,study.cases,calculationVersionNumber(study)-1]);
}
async function printStudy(project,study,validation,archive){
 const acro=study.kind==='acroteres';
 const specifications=[
  ...specs.filter(([key])=>study[key]||(key==='sheet'&&study.sheetGrade)).map(([key,title])=>[title,
   key==='sheet'?[resistanceGrades.find(([grade])=>grade===study.sheetGrade&&grade!=='manual')?.[1],study.sheet].filter(Boolean).join(' · '):study[key]]),
  ...(study.fixing?[['Type de sous-construction',study.fixing]]:[])
 ];
 const cases=study.cases.flatMap(c=>{
  const rows=study.actions.filter(a=>c.factors[a.id]!=null&&c.factors[a.id]!=='')
   .map(a=>{
    const value=a.value!=null&&a.value!==''?Number(a.value)*Number(c.factors[a.id]):NaN;
    return [actionLabel(a),c.factors[a.id],reportLoad(value,a.unit)];
   });
  return ['<h3>'+esc(c.name)+' · '+esc(c.state)+' · '+esc(modes[c.siaMode]??modes.manual)+'</h3>'+note(c.leading?'Action dominante : '+actionLabel(study.actions.find(a=>a.id===c.leading)??{}):'')+note(c.favourable&&c.siaMode?.startsWith('elu')?'Poids propre favorable':'')+table(['Action','Coefficient','Valeur pondérée'],rows)+note(c.notes)];
 });
 const resultMarkup=async r=>(r.title?'<h4>'+esc(r.title)+'</h4>':'')+
  note(r.notes)+(r.resistance?.grade?resistanceSummary(r.resistance):'')+await printGallery(imagesOf(r),r.title||'Résultat importé');
 const byCase=await Promise.all(study.cases.map(async c=>{
  const details=await Promise.all(resultsFor(study,c.id).map(resultMarkup));
  if(acro&&!details.some(Boolean)&&savedReportFor(study,c))return '';
  return '<h3>'+esc(c.name+' · '+c.state)+'</h3>'+(details.join('')||'<p>Aucun résultat renseigné.</p>');
 }));
 const others=await Promise.all(study.results.filter(r=>!r.reference.startsWith('case:')).map(async r=>
  note(resultReference(study,r.reference))+await resultMarkup(r)));
 const associated=(study.elements??[]).map(e=>elementLabel(project.elements.find(item=>item.id===e.id)??e));
 const sheetMarkup=state=>study.cases.filter(c=>c.state===state).map(c=>savedReportFor(study,c)?.html??'').join('')
  .replace(/<(\/?)h2(?=[\s>])/gi,'<$1h3');
 const out=reportSection('Situation initiale',note(study.location)+note(study.situation)+
  (associated.length?'<h3>Éléments associés</h3><ul>'+associated.map(label=>'<li>'+esc(label)+'</li>').join('')+'</ul>':'')+
  await figure(study.plan,'Plan ou capture de la situation initiale'))+
  (acro?reportSection('Tôle et fixation',(specifications.length?table(['Prescription','Valeur'],specifications):'')+note(study.fixingNotes)):'')+
  reportSection('Actions SIA',study.actions.length?table(['Action','Valeur de référence','Provenance'],study.actions.map(a=>[actionLabel(a),reportLoad(a.value,a.unit),a.source])):'<p>Aucune action renseignée.</p>')+
  reportSection('Cas de charges ELU / ELS',cases.join('')||'<p>Aucun cas de charge renseigné.</p>')+
  (acro?reportSection('ELU · Résultats',sheetMarkup('ELU'))+reportSection('ELS · Résultats',sheetMarkup('ELS')):'')+
  reportSection('Analyse et résultats',(study.parameters?'<h3>Paramètres et hypothèses de l’analyse</h3>'+note(study.parameters):'')+
   sheetCaseTable(study,true)+caseChecks(study,title=>'<h3>'+esc(title)+'</h3>')+byCase.join('')+
   (others.length?'<h3>Autres résultats</h3>'+others.join(''):'')+
   (!byCase.length&&!others.length?'<p>Aucun résultat importé.</p>':''))+
  (acro?'':reportSection('Ancrage béton',await printAnchors(study)))+
  reportSection('Conclusion',note(study.conclusion)+await printGallery(study.conclusionImages??[],'Conclusion'))+
  await toolNotesMarkup(project,study.id,titles[study.kind],studyNoteTitle(study.location,study.name),acro?{legacyKey:'drawing:'+study.id,legacyText:study.drawing}:{})+
  await annexMarkup(project.id,acro?[study.id,'drawing:'+study.id]:study.id)+
  await annexRecordsMarkup(anchorPDFs(study).map(a=>({file:a.pdf,annotation:anchorTitle(a,study.anchors.indexOf(a))})),{heading:'Annexe ancrage'})+
  reportSection('Contrôle de plausibilité',validation?.date?'<p>Attestation enregistrée · '+esc(validation.date)+'</p>':'');
 printReport(project,titles[study.kind]+' · '+study.name,out,{record:study,archive});
}

export async function mountTechnicalWorkspace(host,project,kind,availableActions){
 const title=titles[kind],acro=kind==='acroteres';
 const available=[...new Map([{id:'G',name:'Poids propre',group:'Poids propre',family:'Permanente',unit:'kN',source:'Saisie de la fiche'},...availableActions].map(a=>[a.id,a])).values()];
 const sourceById=new Map(available.map(a=>[a.id,a]));
 let studies=await database('readonly',store=>store.index('scope').getAll([project.id,kind]));
 if(!host.isConnected)return;
 let draft=null,pane=0,busy=false,pending=Promise.resolve(),sheetKey='',sheetResults=new Map();
 const tabs=['Situation initiale',...(acro?['Tôle et fixation']:[]),'Actions SIA','Cas de charges ELU / ELS',...(acro?['ELU · Résultats','ELS · Résultats']:[]),'Analyse et résultats',...(acro?[]:['Ancrage béton']),'Conclusion','Notes','Plans et annexes','Contrôle de plausibilité'];
 const attestation=()=>({project:project.id,id:draft.id,tool:title,label:draft.name||title,
  href:'#'+kind+'/'+encodeURIComponent(draft.id),dependencies:calculationDependencies(project,null,draft.actions,draft.elements),signature:fingerprint(technicalSignature(draft))});
 const inherited=elementId=>inheritedFacadeLoads(project,elementId,availableActions);
 function syncInheritedLoads(){
  if(!draft.inheritedElement)return;
  const loads=inherited(draft.inheritedElement);
  if(loads)Object.assign(draft,loads,{inheritedSignature:fingerprint(loads)});
  else delete draft.inheritedSignature;
 }
 function unlinkLoads(){
  Object.assign(draft,draft.manualLoads??{actions:[],cases:[]});
  delete draft.manualLoads;
  delete draft.inheritedElement;
  delete draft.inheritedSignature;
 }
 const pendingActions=()=>draft.inheritedElement?[]:changedProjectActions(project,draft.actions,available);
 const savedAttestation=()=>(!draft.inheritedElement||Boolean(draft.inheritedSignature))&&!pendingActions().length&&(validationFor(attestation())??validationFor({...attestation(),signature:technicalSignature(draft)}));
 host.onsubmit=async event=>{
  if(!event.target.matches('[data-plausibility]'))return;
  event.preventDefault();
  if(busy||archiveVersion)return;
  busy=true;
  try{
   check();
   if(pendingActions().length)throw Error('Dans Actions SIA, retire puis sélectionne à nouveau les actions modifiées avant de valider.');
   if(!event.target.elements.namedItem('review').checked)return;
   draft.name=draft.name.trim();
   const record=structuredClone(draft);
   await database('readwrite',store=>store.put(record));
   studies=[...studies.filter(s=>s.id!==record.id),record];
   const error=savePlausibility(attestation(),event.target);
   if(error){event.target.querySelector('[role=status]').textContent=error;return;}
   renderEditor();
  }catch(error){message(error.message);}
  finally{busy=false;}
 };
 const gallery=key=>key==='conclusion'?(draft.conclusionImages??=[]):draft.results.find(r=>r.id===key)?.images;
 const imageCount=key=>{
  const result=draft.results.find(r=>r.id===key);
  return result?.reference.startsWith('case:')?resultsFor(draft,result.reference.slice(5)).reduce((n,r)=>n+imagesOf(r).length,0):
   gallery(key)?.length??0;
 };
 const findResult=key=>draft.results.find(r=>r.id===key);
 const makeResult=(reference='')=>{
  const grade=acro?draft.sheetGrade:'';
  return {id:id(),title:'',notes:'',reference,images:[],...(grade&&grade!=='manual'?
   {resistance:{grade,thickness:draft.sheetThickness,gamma:safetyFactor(grade)?.value??''}}:{})};
 };
 function galleryMarkup(key,comments=false){
  const count=imageCount(key);
  return '<div class="technical-image"><p>'+count+' / 4 images</p>'+
   (count<4?'<label class="field">Ajouter des images PNG, JPEG ou WebP<input type="file" multiple accept="'+imageTypes.join(',')+'" data-gallery="'+esc(key)+'"></label><button type="button" class="compact" data-gallery-paste>Cliquer ici, puis coller une capture (Ctrl+V / ⌘V)</button>':'')+
   '<div class="technical-gallery">'+(gallery(key)??[]).map(item=>'<figure><img data-gallery-preview="'+esc(key)+'" data-image-id="'+esc(item.id)+'" alt="'+esc(item.file.name)+'">'+
    '<figcaption>'+esc(item.file.name)+'</figcaption>'+
    (comments?'<label class="field">Commentaire<textarea data-image-comment="'+esc(item.id)+'">'+esc(item.comment)+'</textarea></label>':'')+
    '<button type="button" class="compact" data-gallery-key="'+esc(key)+'" data-remove-image="'+esc(item.id)+'">Retirer l’image</button></figure>').join('')+'</div></div>';
 }
 const pageActions=host.previousElementSibling?.querySelector('[data-technical-page-actions]');
 let archiveVersion=0;
 const openHistories=new Set();
 function versionChanges(previous,current){
  const labels={name:'Référence / nom',location:'Zone / repère',situation:'Situation initiale',actions:'Actions SIA',
   cases:'Cas de charge',results:'Analyse et résultats',elements:'Éléments associés',inheritedElement:'Reprise des charges',
   plan:'Plan',parapet:'Tôle d’acrotère',sheetGrade:'Nuance',sheetThickness:'Épaisseur de la tôle',
   drawing:'Consignes au dessin',conclusion:'Conclusion'};
  const comparable=value=>JSON.stringify(value,(_,item)=>item instanceof Blob?
   {name:item.name,size:item.size,type:item.type,lastModified:item.lastModified}:item);
  return [...new Set([...Object.keys(previous),...Object.keys(current)])]
   .filter(key=>!['id','kind','projectId','definedAt','parapetReports','parapetSummaries'].includes(key)&&comparable(previous[key])!==comparable(current[key]))
   .map(key=>{
    const label=labels[key]??key.replace(/([a-z])([A-Z])/g,'$1 $2');
    const before=previous[key],after=current[key];
    const simple=value=>value==null||['string','number','boolean'].includes(typeof value);
    if(simple(before)&&simple(after))return label+' · '+(before??'—')+' → '+(after??'—');
    if(Array.isArray(before)&&Array.isArray(after)&&['actions','cases','results','elements'].includes(key)){
     const identify=item=>item.name||item.title||item.number||item.id;
     const oldItems=new Map(before.map(item=>[item.id,item]));
     const newItems=new Map(after.map(item=>[item.id,item]));
     const changes=[];
     for(const [id,item] of oldItems){
      const next=newItems.get(id);
      if(!next)changes.push(identify(item)+' (retiré)');
      else if(comparable(item)!==comparable(next))changes.push(identify(next)+' (modifié)');
     }
     for(const [id,item] of newItems)if(!oldItems.has(id))changes.push(identify(item)+' (ajouté)');
     if(changes.length)return label+' · '+changes.join(', ');
    }
    return label+' · modifié';
   });
 }
 function historyMarkup(record){
  const revisions=calculationRevisions(record),active=calculationVersionNumber(record);
  if(revisions.length<2)return '';
  return '<details data-version-history="'+esc(record.id)+'"'+(openHistories.has(record.id)?' open':'')+'><summary>Historique des versions</summary><ul class="list">'+
   revisions.map((entry,index)=>{
    const number=index+1,current=number===active;
    const changes=index?versionChanges(revisions[index-1].data,entry.data):[];
    return '<li><div class="row"><strong>Version V'+number+'</strong>'+
     (current?'<span>Version principale</span>':'')+(entry.date?'<span>'+esc(entry.date)+'</span>':'')+
     '<button type="button" class="compact" data-edit="'+esc(record.id)+'" data-open-version="'+number+'">Ouvrir V'+number+'</button>'+
     (current?'':'<button type="button" class="compact" data-promote-version="'+number+'">Définir comme principale</button>')+'</div>'+
     (entry.notes?'<p>'+esc(entry.notes)+'</p>':'')+
     (index?(changes.length?'<ul>'+changes.map(change=>'<li>'+esc(change)+'</li>').join('')+'</ul>':'<p>Aucune différence détectée avec V'+index+'.</p>'):'')+'</li>';
   }).join('')+'</ul></details>';
 }
 function renderList(){
  draft=null;
  archiveVersion=0;
  if(pageActions)pageActions.replaceChildren();
  host.innerHTML='<section class="panel"><div class="row between"><h2>'+esc(title)+' du projet</h2><button class="primary" type="button" data-new-study>'+
   (acro?'Nouvel acrotère':'Nouvelle sous-construction')+'</button></div>'+
   (acro&&legacyParapet()?'<p><a href="#tole-acrotere">Ouvrir l’ancienne fiche de tôle de ce projet</a></p>':'')+
   (studies.length?'<ul class="list">'+[...studies].sort((a,b)=>a.name.localeCompare(b.name,'fr',{numeric:true})).map(record=>
    '<li class="row between"><div><strong>'+esc(record.name)+'</strong><span class="muted">'+esc(record.location??'')+'</span>'+historyMarkup(record)+'</div>'+
    '<div class="row"><button type="button" data-edit="'+esc(record.id)+'">Ouvrir</button><div data-calculation-versions="'+esc(record.id)+'"></div></div></li>').join('')+'</ul>':'<p>Aucune fiche enregistrée pour ce projet.</p>')+'<p role="status"></p></section>';
  for(const history of host.querySelectorAll('[data-version-history]'))history.ontoggle=()=>{
   const key=history.dataset.versionHistory;
   if(history.open)openHistories.add(key);else openHistories.delete(key);
  };
  for(const slot of host.querySelectorAll('[data-calculation-versions]')){
   bindCalculationVersions(host,{container:slot,read:()=>studies.find(item=>item.id===slot.dataset.calculationVersions),write:saveDraft,refresh:renderList});
  }
 }
 function linkedElements(){
  const elements=[...new Map([...(draft.elements??[]),...project.elements].map(e=>[e.id,e])).values()];
  return '<fieldset><legend>Éléments associés</legend>'+(elements.length?'<div class="technical-actions">'+elements.map(e=>
   '<label><input type="checkbox" data-element-link="'+esc(e.id)+'" '+((draft.elements??[]).some(item=>item.id===e.id)?'checked':'')+
   '><span>'+esc(elementLabel(e))+'</span></label>').join('')+'</div>':'<p>Aucun élément enregistré dans la géométrie du projet.</p>')+'</fieldset>'+
   (draft.elements?.length?'<div class="technical-actions">'+draft.elements.map(e=>{
    const enabled=Boolean(inherited(e.id)),checked=draft.inheritedElement===e.id;
    return '<label><input type="checkbox" data-inherit-loads="'+esc(e.id)+'"'+(checked?' checked':'')+(!enabled&&!checked?' disabled':'')+'><span>Reprendre les charges de l’élément · '+esc(elementLabel(e))+
     (!enabled?' (calcul de façade indisponible)':'')+'</span></label>';
   }).join('')+'</div>':'');
 }
 function lockedLoads(markup){
  if(!draft.inheritedElement)return markup;
  return '<p>'+ (draft.inheritedSignature?'Actions et cas repris du calcul de façade de l’élément associé.':'Calcul de façade source indisponible. Vérifie l’élément associé.')+
   '</p><fieldset disabled data-inherited-loads>'+markup+'</fieldset>';
 }
 function actionPane(){
  const displayed=[...new Map([...available,...draft.actions].map(a=>[a.id,a])).values()];
  const selected=draft.actions.map(a=>a.id);
  const groups=['Poids propre','Vent','Neige','Exploitation','Température','Séisme','Garde-corps','Valeurs du projet'];
  const groupOf=a=>a.id==='G'?'Poids propre':groups.includes(a.group??a.family)?a.group??a.family:'Valeurs du projet';
  const row=a=>'<label class="facade-action"><input type="checkbox" data-action="'+esc(a.id)+'" '+(selected.includes(a.id)?'checked':'')+
   '><span><strong>'+esc(a.name)+'</strong><small>'+esc(a.id==='G'?'Valeur caractéristique à renseigner':[actionValue(a),a.source].filter(Boolean).join(' · '))+'</small></span></label>';
  const weight=draft.actions.find(a=>a.id==='G');
  return header('Actions SIA')+(acro?'<p>Le solveur de la tôle calcule son poids propre à partir de la matière et de la géométrie. Le coefficient G est repris du cas.</p>':'')+'<p>Les actions sélectionnées apparaissent dans les cas ELU et ELS.</p><p><a href="#actions">Ouvrir Actions SIA</a></p>'+
   groups.map(group=>{
    const rows=displayed.filter(a=>groupOf(a)===group);
    return '<section class="facade-action-group"><h2>'+esc(group)+'</h2>'+
     (rows.length?(group==='Vent'?windTable(rows,selected):rows.map(row).join('')):'<p>Aucune valeur disponible dans Actions SIA.</p>')+
     (group==='Poids propre'&&weight?'<div class="row technical-weight"><label class="field">Valeur caractéristique<input type="number" step="any" data-weight="value" value="'+esc(weight.value)+'"></label>'+
      '<label class="field">Unité<select data-weight="unit">'+options(['kN','kN/m','kN/m²'].map(v=>[v,v]),weight.unit)+'</select></label></div>':'')+'</section>';
   }).join('');
 }
 const caseForFactors=c=>({...c,terms:c.factors});
 function casesPane(){
  return header('Cas de charges ELU / ELS')+combinationGrid(draft.actions,draft.cases.map(caseForFactors),{other:true})+
   (draft.cases.length?'<details><summary>Hypothèses des combinaisons</summary>'+draft.cases.map(c=>'<label class="field" data-case="'+esc(c.id)+'">'+
    esc(c.name)+'<textarea data-case-key="notes">'+esc(c.notes)+'</textarea></label>').join('')+'</details>':'');
 }
 function resultsPane(){
  for(const c of draft.cases){
   if(!resultsFor(draft,c.id).length)draft.results.push(makeResult('case:'+c.id));
  }
  const ordered=[...draft.cases.flatMap(c=>resultsFor(draft,c.id)),...draft.results.filter(r=>!r.reference.startsWith('case:'))];
  return header('Analyse et résultats')+field('parameters','Paramètres de l’analyse, hypothèses, appuis et méthode',draft.parameters,'textarea')+
   (acro?sheetCaseTable(draft)+addLoadCaseButtons()+'<details><summary>Analyses externes complémentaires</summary>':'')+
   '<p>Ajoute ici les captures et les valeurs issues d’une analyse externe.</p>'+
   (acro?'':addLoadCaseButtons())+'<div data-case-checks>'+caseChecks(draft)+'</div>'+
   (draft.cases.some(c=>c.state==='ELS')?'<p class="muted">Pour un cas ELS, la comparaison de contraintes ne vérifie pas le déplacement admissible.</p>':'')+
   ordered.map(r=>'<fieldset data-result="'+esc(r.id)+'" class="geometry-card"><legend>'+esc(r.reference.startsWith('case:')?resultReference(draft,r.reference):'Résultat importé')+'</legend><div class="form-grid">'+
    '<label class="field">Titre / grandeur représentée<input data-result-key="title" value="'+esc(r.title)+'"></label>'+
    (r.reference.startsWith('case:')?'':'<label class="field">Action correspondante<select data-result-key="reference">'+referenceOptions(draft,r.reference)+'</select></label>')+'</div>'+
    '<label class="field">Interprétation, unités ou remarques<textarea data-result-key="notes">'+esc(r.notes)+'</textarea></label>'+
    resistanceFields(r.resistance)+galleryMarkup(r.id)+
    (r.reference.startsWith('case:')&&resultsFor(draft,r.reference.slice(5))[0]===r?
     '<button type="button" class="compact" data-add-result="'+esc(r.reference)+'">Ajouter un résultat à ce cas</button>':'')+
    (!r.reference.startsWith('case:')||resultsFor(draft,r.reference.slice(5)).length>1?'<button type="button" class="compact" data-remove-result="'+esc(r.id)+'">Retirer le résultat</button>':'')+'</fieldset>').join('')+
   '<button type="button" data-add-result>Ajouter un autre résultat</button>'+(acro?'</details>':'');
 }
 const anchorFor=target=>draft.anchors?.find(a=>a.id===target.closest('[data-anchor]')?.dataset.anchor);
 function anchorPane(){
  draft.anchors??=[];
  if(!draft.anchors.length)draft.anchors.push(blankAnchor());
  for(const anchor of draft.anchors)if(!anchor.products.length)anchor.products.push(blankProduct());
  return header('Ancrage béton')+
   '<p><a class="technical-profis-link" href="https://profisengineering.hilti.com/" target="_blank" rel="noopener noreferrer">Ouvrir Hilti PROFIS Engineering <span aria-hidden="true">↗</span></a></p>'+
   '<button type="button" data-anchor-add>Ajouter une fiche d’ancrage</button>'+
   (draft.anchors??[]).map((a,i)=>{
    const field=(key,label)=>'<label class="field">'+label+'<input data-anchor-key="'+key+'" value="'+esc(a[key])+'"></label>';
    const file=(key,label,accept)=>'<label class="field">'+label+'<input type="file" data-anchor-file="'+key+'" accept="'+accept+'"></label>'+
     (a[key]?'<p>'+esc(a[key].name)+'</p><button type="button" data-anchor-clear="'+key+'">Retirer '+(key==='pdf'?'le PDF':'l’image')+'</button>':'');
    return '<fieldset data-anchor="'+esc(a.id)+'"><legend>'+esc(anchorTitle(a,i))+'</legend>'+
     field('name','Repère de l’ancrage')+
     '<fieldset><legend>Cas de charge analysés</legend>'+(draft.cases.map(c=>
      '<label class="facade-action"><input type="checkbox" data-anchor-case="'+esc(c.id)+'"'+(a.cases.includes(c.id)?' checked':'')+'>'+esc(c.name+' · '+c.state)+'</label>').join('')||'<p>Ajoute les cas dans Cas de charges ELU / ELS.</p>')+'</fieldset>'+
     '<h3>Image</h3>'+file('image','Ajouter une image',imageTypes.join(','))+field('caption','Légende')+
     (a.image?'<img data-anchor-image alt="Détail de l’ancrage" style="max-width:100%;max-height:300px">':'')+
     '<h3>Articles</h3>'+a.products.map((product,j)=>'<div class="form-grid" data-anchor-product="'+j+'">'+
      [['it','Code d’article'],['label','Désignation']].map(([key,label])=>'<label class="field">'+label+'<input data-product-key="'+key+'" value="'+esc(product[key])+'"></label>').join('')+
      (a.products.length>1?'<button type="button" data-product-remove="'+j+'">Retirer cet article</button>':'')+'</div>').join('')+
     '<button type="button" data-product-add>Ajouter un article</button>'+
     '<h3>Rapport statique</h3>'+file('pdf','Importer le rapport PDF','application/pdf,.pdf')+
     (a.pdf?'<button type="button" data-anchor-open>Ouvrir le PDF original</button><figure><img data-anchor-pdf alt="Première page du rapport" style="max-width:100%;max-height:390px"><figcaption data-anchor-pages></figcaption></figure>':'')+
     '<label class="field">Commentaire<textarea data-anchor-key="comment">'+esc(a.comment)+'</textarea></label>'+
     '<button type="button" data-anchor-remove>Retirer la fiche d’ancrage</button></fieldset>';
   }).join('');
 }
 function conclusionPane(){
  return header('Conclusion')+field('conclusion','Conclusion et remarques',draft.conclusion,'textarea')+galleryMarkup('conclusion',true);
 }
 function legacyParapet(){
  try{return JSON.parse(localStorage.getItem('sottas-tole-acrotere:'+project.id));}
  catch{return null;}
 }

 function sheetAndFixing(){
  const fields=keys=>keys.map(key=>{
   const [,label,type]=specs.find(spec=>spec[0]===key);
   return field(key,label,draft[key],type);
  }).join('');
  const group=(title,content)=>'<fieldset class="geometry-card"><legend>'+title+'</legend><div class="form-grid">'+content+'</div></fieldset>';
  const type='<label class="field">Type de sous-construction<select data-value="fixing">'+
   options([['','Choisir'],...fixings.map(value=>[value,value])],draft.fixing)+'</select></label>';
  return header('Tôle et fixation')+
   (!draft.parapet&&legacyParapet()?'<button type="button" data-import-parapet>Reprendre la tôle de l’ancienne fiche</button>':'')+
   '<div data-embedded-parapet="0"></div>'+group('Référence de la tôle',field('sheet','Référence ou finition de la tôle',draft.sheet))+
   group('Sous-construction et support',type+fields(['supportSection','supportThickness','spacing','substrate']))+
   group('Fixation et montage',fields(['screws','screwSpacing','edgeDistances'])+
    '<div style="grid-column:1 / -1">'+field('fixingNotes','Méthode de fixation / montage',draft.fixingNotes,'textarea')+'</div>');
 }
 function renderEditor(){
  const sheetResultsPane=state=>'<div data-embedded-parapet="'+(state==='ELU'?3:4)+'"></div>'+
   (!draft.cases.some(c=>c.state===state)?'<button type="button" data-pane="'+tabs.indexOf('Cas de charges ELU / ELS')+'">Définir les cas de charge</button>':'');
  const savedSheetReport=caseId=>{
   const c=draft.cases.find(c=>c.id===caseId);
   return c?savedReportFor(draft,c)?.html:null;
  };
  const sheetReview=()=>{
   if(!acro)return '';
   const reviewed=draft.cases.filter(c=>savedSheetReport(c.id));
   return '<h3>Calcul de la tôle · cas retenus pour le rapport</h3>'+
    (reviewed.length?'<ul>'+reviewed.map(c=>'<li>'+esc(c.name)+' · '+esc(c.state)+'</li>').join('')+'</ul>':
     '<p>Valide les cas à intégrer depuis ELU · Résultats et ELS · Résultats.</p>');
  };
  const content=[
   ()=>header('Situation initiale')+'<div class="form-grid">'+field('name','Référence / nom',draft.name)+field('location','Zone / repère sur plan',draft.location)+'</div>'+
    field('situation','Description de la situation initiale',draft.situation,'textarea')+(acro?'':linkedElements())+imageInput(draft.plan,'plan'),
   ...(acro?[sheetAndFixing]:[]),
   ()=>lockedLoads(actionPane()),()=>lockedLoads(casesPane()),
   ...(acro?[()=>sheetResultsPane('ELU'),()=>sheetResultsPane('ELS')]:[]),resultsPane,...(acro?[]:[anchorPane]),conclusionPane,
   ()=>'<h2>Notes</h2><div data-tool-notes></div>',
   ()=>'<div data-technical-annexes></div>'+(acro?'<details><summary>Plans et images des anciennes consignes</summary><section data-drawing-annexes></section></details>':''),
   ()=> (pendingActions().length?'<p>Dans Actions SIA, retire puis sélectionne à nouveau les actions modifiées avant de valider.</p>':'')+sheetReview()+plausibilityMarkup(attestation())+(savedAttestation()?reportButtons('data-print'):'')
  ];
  host.innerHTML='<div class="technical-workspace"><nav aria-label="Étapes de la fiche">'+tabs.map((name,i)=>
   '<button type="button" data-pane="'+i+'"'+(i===pane?' aria-current="step"':'')+'>'+name+'</button>').join('')+'</nav>'+
   '<section class="panel"><strong>'+esc(draft.name||'Nouvelle fiche')+'</strong>'+
   '<p role="status"></p>'+content[pane]()+'</section></div>';
  const back=document.createElement('button');
  back.type='button';
  back.textContent='Retour à la liste';
  back.onclick=()=>pending.then(renderList).catch(error=>message(error.message));
  if(pageActions)pageActions.replaceChildren(back);
  else host.prepend(back);
  if(archiveVersion){
   const panel=host.querySelector('section.panel');
   panel.insertAdjacentHTML('afterbegin','<p><strong>Version V'+archiveVersion+' · lecture seule</strong></p>');
   for(const control of panel.querySelectorAll('input,select,textarea,button'))control.disabled=true;
  }
  const embedded=host.querySelector('[data-embedded-parapet]');
  if(embedded){
   const syncResults=()=>{
    sheetKey=draft.id+':'+integratedSheetSignature(draft);
   };
   const previous=sheetKey;syncResults();
   if(sheetKey!==previous)sheetResults=new Map();
   const record=draft;
   if(archiveVersion)embedded.inert=true;
   mountParapetSheet(embedded,project,draft.actions,{
    tab:Number(embedded.dataset.embeddedParapet),sheet:sheetForStudy(draft),studyId:record.id,results:sheetResults,savedReport:savedSheetReport,revision:calculationVersionNumber(draft)-1,
    cases:draft.cases.filter(c=>c.state==='ELU'||c.state==='ELS').map(caseForFactors),
    save:sheet=>{
     if(archiveVersion||draft!==record)return;
     draft.parapet=sheet;
     draft.sheetThickness=sheet.thickness;
     draft.sheetGrade=Object.keys(parapetGrades).find(k=>parapetGrades[k]===sheet.material)??'manual';
     syncResults();saveDraft(draft);
    },
    isCurrent:(item,signature)=>{
     const c=record.cases.find(c=>c.id===item.id);
     return draft===record&&Boolean(c)&&signature===sheetCaseSignature(record,c);
    },
    calculated:(item,r,signature)=>{
     const c=record.cases.find(c=>c.id===item.id);
     if(archiveVersion||!c||draft!==record||signature!==sheetCaseSignature(record,c))return;
     (record.parapetSummaries??={})[item.id]={signature,stress:r.stress,delta:r.delta,ranges:r.ranges,
      screw:r.reactions.reduce((v,s)=>Math.max(v,s.magnitude),0)/1000};
     saveDraft(record);
    },
    review:(item,html,sheet,signature)=>{
     const c=record.cases.find(c=>c.id===item.id);
     if(!c||signature!==sheetCaseSignature(record,c))return;
     if(archiveVersion||draft!==record)return;
     draft.parapet??=structuredClone(sheet);
     const reviews=draft.parapet.caseReviews??={};
     if(html)reviews[item.id]=sheet.caseReviews[item.id];else delete reviews[item.id];
     syncResults();
     const reports=draft.parapetReports??={};
     if(html)reports[item.id]={caseSignature:signature,html};
     else delete reports[item.id];
     saveDraft(draft);
    }
   });
  }
  for(const img of host.querySelectorAll('[data-anchor-image]')){
   readImage(anchorFor(img).image).then(url=>{if(img.isConnected)img.src=url;}).catch(()=>{});
  }
  for(const img of host.querySelectorAll('[data-anchor-pdf]')){
   const caption=img.parentElement.querySelector('[data-anchor-pages]');
   previewAnnexPDF(anchorFor(img).pdf).then(({src,pages})=>{
    if(img.isConnected){img.src=src;caption.textContent='Aperçu de la première page · '+pages+' page(s)';}
   }).catch(()=>{if(img.isConnected)caption.textContent='Aperçu indisponible.';});
  }
  const notes=host.querySelector('[data-tool-notes]');
  if(notes){
   if(archiveVersion)notes.textContent='Ouvre la version active pour consulter les notes de cette fiche.';
   else mountToolNotes(notes,project,draft.id,title,studyNoteTitle(draft.location,draft.name),acro?{legacyKey:'drawing:'+draft.id,legacyText:draft.drawing}:{});
  }
  for(const annexHost of host.querySelectorAll('[data-technical-annexes],[data-drawing-annexes]')){
   if(archiveVersion){annexHost.textContent='Les annexes sont conservées au niveau de la fiche.';continue;}
   const drawing=annexHost.hasAttribute('data-drawing-annexes');
   const id=drawing?'drawing:'+draft.id:draft.id;
   mountAnnexes(annexHost,project.id,id,{paste:true,...(drawing?{heading:''}:{})}).catch(error=>{
    if(annexHost.isConnected)annexHost.textContent='Impossible de charger les annexes. '+error.message;
   });
  }
  for(const img of host.querySelectorAll('[data-preview]')){
   readImage(draft.plan).then(url=>{if(img.isConnected)img.src=url;}).catch(()=>{});
  }
  for(const img of host.querySelectorAll('[data-gallery-preview]')){
   const item=gallery(img.dataset.galleryPreview)?.find(item=>item.id===img.dataset.imageId);
   if(item)readImage(item.file).then(url=>{if(img.isConnected)img.src=url;}).catch(()=>{});
  }
 }
 function message(text){const status=host.querySelector('[role=status]');if(status)status.textContent=text;}
 function check(){
  if(draft.inheritedElement&&!draft.inheritedSignature)throw Error('Le calcul de façade associé est indisponible.');
  if(!draft.name?.trim())throw Error('Renseigne la référence dans Situation initiale.');
  if(specs.some(([key,,type])=>type==='number'&&draft[key]!==''&&draft[key]!=null&&!(Number(draft[key])>0)))
   throw Error('Les épaisseurs et entraxes renseignés doivent être positifs.');
  if(draft.cases.some(c=>!c.name.trim()))throw Error('Donne un nom à chaque cas de charge.');
  if(draft.cases.some(c=>Object.values(c.factors).some(v=>v!==''&&!Number.isFinite(Number(v)))))throw Error('Vérifie les coefficients des cas.');
 }
 function saveDraft(record){
  const snapshot=structuredClone(record);
  pending=pending.catch(()=>{}).then(async()=>{
   await database('readwrite',store=>store.put(snapshot));
   studies=[...studies.filter(s=>s.id!==snapshot.id),snapshot];
   if(draft===record)message('Enregistrement automatique effectué.');
  });
  pending.catch(error=>{if(draft===record)message(error.message||'Enregistrement automatique impossible.');});
  return pending;
 }
 async function printSavedStudy(button){
  if(busy)return;
  busy=true;
  try{
   check();
   const validation=savedAttestation();
   if(!validation){
    pane=tabs.indexOf('Contrôle de plausibilité');renderEditor();return;
   }
   await saveDraft(draft);
   await printStudy(project,draft,validation,button?.hasAttribute('data-archive-report')?{button,context:attestation(),validation}:null);
  }catch(error){message(error.message||'Impression indisponible.');}
  finally{busy=false;}
 }
 host.oninput=event=>{
  const {target}=event,d=target.dataset;
  if(d.anchorKey){anchorFor(target)[d.anchorKey]=target.value;return;}
  if(d.productKey){anchorFor(target).products[Number(target.closest('[data-anchor-product]').dataset.anchorProduct)][d.productKey]=target.value;return;}
  if(d.imageComment){
   const item=gallery('conclusion').find(item=>item.id===d.imageComment);
   if(item)item.comment=target.value;
  }else if(d.value)draft[d.value]=target.value;
  else if(d.weight)draft.actions.find(a=>a.id==='G')[d.weight]=target.value;
  else if(d.caseKey||d.factor||d.caseName!=null){
   const c=draft.cases.find(c=>c.id===target.closest('[data-case]').dataset.case);
   if(d.caseKey)c[d.caseKey]=target.value;
   else if(d.caseName!=null)c.name=target.value;
   else c.factors[d.factor]=target.value;
  }else if(d.resultKey){
   const result=draft.results.find(r=>r.id===target.closest('[data-result]').dataset.result);
   result[d.resultKey]=target.value;
  }else if(d.resistance){
   const result=draft.results.find(r=>r.id===target.closest('[data-result]').dataset.result);
   const check=result.resistance??={};
   check[d.resistance]=target.value;
   target.closest('[data-result]').querySelector('[data-resistance-summary]').innerHTML=resistanceSummary(check);
   host.querySelector('[data-case-checks]').innerHTML=caseChecks(draft);
  }
 };
 host.onchange=async event=>{
  const {target}=event,d=target.dataset;
  if(d.anchorCase){
   const anchor=anchorFor(target);
   anchor.cases=target.checked?[...new Set([...anchor.cases,d.anchorCase])]:anchor.cases.filter(ref=>ref!==d.anchorCase);
   return;
  }
  if(d.anchorFile){
   const file=target.files?.[0],anchor=anchorFor(target),editing=draft;
   if(!file||busy)return;
   busy=true;
   try{
    if(d.anchorFile==='pdf')await previewAnnexPDF(file);
    else{
     if(!imageTypes.includes(file.type))throw Error('Choisis une image PNG, JPEG ou WebP.');
     const bitmap=await createImageBitmap(file);bitmap.close();
    }
    if(host.isConnected&&draft===editing){anchor[d.anchorFile]=file;renderEditor();}
   }catch(error){target.value='';message(error.message||'Impossible de lire le fichier.');}
   finally{busy=false;}
   return;
  }
  if(d.action){
   if(!selectAction(d.action,target.checked)){target.checked=true;return;}
   if(d.action==='G'){renderEditor();return;}
  }
  if(d.caseState!=null||d.siaMode!=null||d.caseLeading!=null||d.siaFavourable!=null){
   const c=draft.cases.find(c=>c.id===target.closest('[data-case]').dataset.case);
   if(d.caseState!=null){c.state=target.value;if(!validModes(c.state).includes(c.siaMode)||c.state==='Autre')c.siaMode='manual';}
   else if(d.siaMode!=null)c.siaMode=target.value;
   else if(d.caseLeading!=null)c.leading=target.value;
   else c.favourable=target.checked;
   renderEditor();
   return;
  }
  if(d.gammaChoice!=null){
   const result=findResult(target.closest('[data-result]').dataset.result);
   result.resistance.gamma=target.value==='manual'?'':target.value;
   renderEditor();
   return;
  }
  if(d.resistance==='grade'){
   const result=draft.results.find(r=>r.id===target.closest('[data-result]').dataset.result);
   const check=result.resistance??={};
   check.grade=target.value;
   delete check.form;
   check.gamma=safetyFactor(check.grade)?.value??'';
   renderEditor();
   return;
  }
  if(d.inheritLoads){
   if(target.checked){
    if(!inherited(d.inheritLoads))return;
    draft.manualLoads??={actions:draft.actions,cases:draft.cases};
    draft.inheritedElement=d.inheritLoads;
    syncInheritedLoads();
   }else if(draft.inheritedElement===d.inheritLoads)unlinkLoads();
   renderEditor();
   return;
  }
  if(d.elementLink){
   draft.elements=(draft.elements??[]).filter(e=>e.id!==d.elementLink);
   const element=project.elements.find(e=>e.id===d.elementLink);
   if(target.checked&&element){
    const {id,name,elementName,kind}=element;
    draft.elements.push({id,name,elementName,kind});
   }
   if(!target.checked&&draft.inheritedElement===d.elementLink)unlinkLoads();
   renderEditor();
   return;
  }
  const files=[...(target.files??[])];
  if((!d.image&&!d.gallery)||!files.length||busy)return;
  const editing=draft;
  busy=true;
  try{
   if(d.gallery&&imageCount(d.gallery)+files.length>4)throw Error('Quatre images au maximum pour ce cas ou cette section.');
   for(const file of files){
    if(!imageTypes.includes(file.type))throw Error('Choisis des images PNG, JPEG ou WebP.');
    const image=await createImageBitmap(file);
    image.close();
   }
   if(!host.isConnected||editing!==draft)return;
   if(d.gallery)gallery(d.gallery).push(...files.map(file=>({id:id(),file,comment:''})));
   else draft.plan=files[0];
   renderEditor();
  }catch(error){target.value='';message(error.message||'Impossible d’ouvrir l’image.');}
  finally{busy=false;}
 };
 function selectAction(ref,enabled){
  if(enabled){
   const item=sourceById.get(ref);
   if(item&&!draft.actions.some(a=>a.id===ref))draft.actions.push({...item});
   return true;
  }
  const linked=draft.results.some(r=>r.reference==='action:'+ref)||draft.cases.some(c=>c.factors[ref]!=null&&c.factors[ref]!=='');
  if(linked){message('Retire d’abord cette action des cas et des résultats qui la référencent.');return false;}
  draft.actions=draft.actions.filter(a=>a.id!==ref);
  for(const c of draft.cases){delete c.factors[ref];if(c.leading===ref)c.leading='';}
  return true;
 }
 host.onclick=event=>{
  const button=event.target.closest('button');
  if(!button||busy)return;
  const d=button.dataset;
  if(archiveVersion&&d.pane==null)return;
  if(d.promoteVersion){
   const key=button.closest('[data-version-history]').dataset.versionHistory;
   const record=studies.find(item=>item.id===key);
   if(!record)return;
   busy=true;
   openHistories.add(key);
   return saveDraft(selectCalculationRevision(record,Number(d.promoteVersion)-1))
    .then(renderList).catch(error=>message(error.message)).finally(()=>{busy=false;});
  }
  if(d.newStudy!=null||d.edit){
   const old=studies.find(s=>s.id===d.edit);
   const selected=Number(d.openVersion)||0;
   archiveVersion=old&&selected&&selected!==calculationVersionNumber(old)?selected:0;
   draft=archiveVersion?calculationRevisions(old)[archiveVersion-1].data:old?structuredClone(old):{id:id(),name:'',kind,projectId:project.id,actions:[],cases:[],results:[]};
   draft.results=draft.results.map(({image,...r})=>({...r,reference:r.reference??'',images:r.images??(image?[{id:id(),file:image,comment:''}]:[])}));
   if(!archiveVersion)draft.actions=draft.actions.map(a=>({...sourceById.get(a.id),...a}));
   if(acro&&!old&&!draft.actions.some(a=>a.id==='G'))draft.actions.unshift({...sourceById.get('G')});
   if(!archiveVersion)syncInheritedLoads();
   pane=0;renderEditor();return;
  }
  if(d.importParapet!=null){
   const legacy=legacyParapet();
   if(!legacy||!draft||draft.parapet)return;
   const {cases,caseReviews,calculationVersion,windIds,factors,wind,...geometry}=legacy;
   draft.parapet=geometry;
   const availableWind=available.filter(a=>a.family==='Vent'&&(windIds??[]).includes(a.id));
   for(const action of availableWind)if(!draft.actions.some(a=>a.id===action.id))draft.actions.push({...action});
   if(!draft.cases.length){
    if(!draft.actions.some(a=>a.id==='G'))draft.actions.unshift({...available.find(a=>a.id==='G')});
    const allowed=new Set(draft.actions.map(a=>a.id));
    const oldCases=cases??availableWind.flatMap(action=>['ELU','ELS'].map(state=>{
     const row=factors?.[state]?.[action.id];
     return {...newLoadCase([],state,id()),leading:action.id,terms:{G:row?.G??(state==='ELU'?1.35:1),[action.id]:row?.W??(state==='ELU'?1.5:1)}};
    }));
    draft.cases=oldCases.map(({terms,...item},i)=>({...item,name:item.name||item.state+' '+(i+1),
     factors:Object.fromEntries(Object.entries(terms??{}).filter(([key])=>allowed.has(key))),notes:''}));
   }
   renderEditor();return;
  }
  if(d.print!=null){printSavedStudy(button);return;}
  const anchor=anchorFor(button);
  if(d.anchorOpen!=null){
   const url=URL.createObjectURL(anchor.pdf);
   window.open(url,'_blank','noopener');
   setTimeout(()=>URL.revokeObjectURL(url),60000);
   return;
  }
  if(d.anchorAdd!=null||d.anchorRemove!=null||d.anchorClear||d.productAdd!=null||d.productRemove!=null){
   draft.anchors??=[];
   if(d.anchorAdd!=null)draft.anchors.push(blankAnchor());
   else if(d.anchorRemove!=null){if(!confirm('Retirer cette fiche d’ancrage et ses justificatifs ?'))return;draft.anchors=draft.anchors.filter(a=>a!==anchor);}
   else if(d.anchorClear)delete anchor[d.anchorClear];
   else if(d.productAdd!=null)anchor.products.push(blankProduct());
   else anchor.products.splice(Number(d.productRemove),1);
   renderEditor();return;
  }
  if(d.wind){
   if(!selectAction(d.wind,!draft.actions.some(a=>a.id===d.wind)))return;
   renderEditor();
   [...host.querySelectorAll('[data-wind]')].find(el=>el.dataset.wind===d.wind)?.focus();
   return;
  }
  if(d.factorPreset){
   const c=draft.cases.find(c=>c.id===button.closest('[data-case]').dataset.case);
   const value=factorFor(draft.actions.find(a=>a.id===d.factorPreset),c);
   if(value!=null)c.factors[d.factorPreset]=String(value);
  }
  else if(d.pane!=null)pane=Number(d.pane);
  else if(d.clearImage)draft.plan=null;
  else if(d.removeImage){
   const images=gallery(d.galleryKey);
   const index=images.findIndex(item=>item.id===d.removeImage);
   if(index>=0)images.splice(index,1);
  }
  else if(d.addCase!=null){
   const item={...newLoadCase(draft.cases,d.addCase,id()),factors:{},notes:''};
   if(acro){
    const winds=draft.actions.filter(a=>a.family==='Vent'&&a.unit==='kN/m²'&&!a.exteriorOnly);
    if(winds.length===1)item.leading=winds[0].id;
    for(const action of draft.actions.filter(a=>a.id==='G'||a.id===item.leading)){
     const factor=factorFor(action,item);
     if(factor!=null)item.factors[action.id]=factor;
    }
   }
   draft.cases.push(item);
  }
  else if(d.deleteCase){
   const linked=resultsFor(draft,d.deleteCase);
   if((draft.anchors??[]).some(a=>a.cases.includes(d.deleteCase))){message('Retire ce cas des fiches d’ancrage qui le référencent avant de le supprimer.');return;}
   if(linked.some(r=>r.images.length||r.title.trim()||r.notes.trim()||Object.values(r.resistance??{}).some(Boolean))&&
      !confirm('Supprimer ce cas et les résultats qui lui sont associés ?'))return;
   draft.results=draft.results.filter(r=>!linked.includes(r));
   draft.cases=draft.cases.filter(c=>c.id!==d.deleteCase);
  }
  else if(d.addResult!=null)draft.results.push(makeResult(d.addResult));
  else if(d.removeResult)draft.results=draft.results.filter(r=>r.id!==d.removeResult);
  else return;
  renderEditor();
 };
 host.onpaste=event=>{
  const zone=event.target.closest('[data-gallery-paste]');
  if(!zone)return;
  const files=[...(event.clipboardData?.files??[])].filter(file=>imageTypes.includes(file.type));
  if(!files.length)return;
  const input=zone.parentElement.querySelector('[data-gallery]');
  const transfer=new DataTransfer();
  files.forEach(file=>transfer.items.add(file));
  event.preventDefault();
  input.files=transfer.files;
  input.dispatchEvent(new Event('change',{bubbles:true}));
 };
 for(const type of ['input','change','click']){
  const handler=host['on'+type];
  host['on'+type]=event=>{
   const current=draft,control=event.target.closest('button');
   const before=type==='click'&&current?JSON.stringify(current):null;
   const result=handler(event);
   const finish=()=>{
    if(archiveVersion||!current||draft!==current)return;
    if(type==='click'&&(!control||before===JSON.stringify(current)))return;
    if(type!=='click'&&!Object.keys(event.target.dataset).some(key=>/^(anchor|product|image|gallery|value|weight|case|factor|sia|result|resistance|gammaChoice|action|elementLink|inheritLoads)/.test(key)))return;
    saveDraft(current);
   };
   if(result?.then)result.then(finish).catch(error=>message(error.message));
   else finish();
  };
 }
 renderList();
 const [,requested,operation]=location.hash.split('/');
 const link=[...host.querySelectorAll('[data-edit]:not([data-open-version])')].find(button=>encodeURIComponent(button.dataset.edit)===requested);
 if(link){
  link.click();
  if(operation==='imprimer'){
   history.replaceState(history.state,'',location.hash.replace(/[/]imprimer$/,''));
   pane=tabs.indexOf('Contrôle de plausibilité');
   renderEditor();
   host.querySelector('[data-print]')?.click();
  }
 }
}
