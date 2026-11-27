import {currentLanguage,localizeReport,translatedLabel} from './tool-manuals.mjs';
import {openReportContent} from './report-opening.mjs';
import {mountFacade,supportLocks} from './facade-editor.mjs?v=junction-2';
import {facadeModel} from './facade-model.mjs';

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const fmt=(n,digits=4)=>Number.isFinite(n)?new Intl.NumberFormat('fr-CH',{maximumFractionDigits:digits}).format(n):'—';
export const reportSection=(title,markup)=>markup?'<section><h2>'+esc(title)+'</h2>'+markup+'</section>':'';
export function cloneReportContent(source,{omit='[data-beam-pane]'}={}){
 const copy=source.cloneNode(true);
 const pairs=selector=>[...source.querySelectorAll(selector)].map((element,index)=>[element,copy.querySelectorAll(selector)[index]]);
 for(const [canvas,clone] of pairs('canvas')){
  const image=document.createElement('img');
  image.src=canvas.toDataURL();image.alt=canvas.getAttribute('aria-label')||'Diagramme';
  image.style.maxWidth='100%';clone.replaceWith(image);
 }
 for(const [original,clone] of pairs('input,select,textarea')){
  if(['hidden','file','button','submit','range'].includes(original.type)){clone.remove();continue;}
  const value=document.createElement('span');
  value.className='report-control-value';
  value.textContent=original.tagName==='SELECT'?[...original.selectedOptions].map(option=>option.label).join(', '):
   ['checkbox','radio'].includes(original.type)?(original.checked?'Oui':'Non'):original.value;
  clone.replaceWith(value);
 }
 copy.querySelectorAll('button,[role="status"],[hidden],script').forEach(node=>node.remove());
 if(omit)copy.querySelectorAll(omit).forEach(node=>node.remove());
 copy.querySelectorAll('details').forEach(detail=>{detail.open=true;});
 copy.querySelectorAll('h2').forEach(heading=>{
  const sub=document.createElement('h3');sub.append(...heading.childNodes);heading.replaceWith(sub);
 });
 return copy.innerHTML;
}
export const table=(headers,rows,failed=()=>false)=>'<div class="report-table"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr'+(failed(row)?' class="facade-check-failed"':'')+'>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const units={mm:1000,cm:100,m:1};
export const unit=p=>Object.hasOwn(units,p.preferences?.lengthUnit)?p.preferences.lengthUnit:'mm';
export const length=(p,m)=>fmt(m*units[unit(p)],6);
export const label=e=>[e.name,e.elementName].filter(Boolean).join(' · ');

export function geometryView(project,element){
 const form=document.createElement('form');
 form.innerHTML='<input name="kind" type="hidden"><div><label>Largeur<input type="number" name="width"></label><label>Hauteur<input type="number" name="height"></label></div><div data-facade-grid></div>';
 for(const key of ['width','height'])form.elements[key].value=element[key]/1000*units[unit(project)];
 form.elements.kind.value=element.kind;
 form.onsubmit=e=>e.preventDefault();
 return {form,read:mountFacade(form,project,element,{readOnly:true})};
}

export function geometryReport(project,element,view){
 const drawing=view?.form.querySelector('.facade-editor > div:nth-child(2)')?.cloneNode(true);
 drawing?.querySelector('[data-cut]')?.closest('.pad')?.remove();
 drawing?.querySelectorAll('input,select,button,[role="status"]').forEach(c=>c.remove());
 const u=unit(project),f=view?.read.snapshot().facade;
 let details='';
 if(f){
  const m=facadeModel(f);
  const ref=(rows,id)=>rows.find(r=>r.id===id)?.name??'—';
  details='<h3>Profilés</h3>'+table(['Membre','Référence','Rotation','Largeur vue ('+u+')'],[...m.posts,...m.beams].map(r=>[r.name,ref(project.profiles,r.ref),fmt(Number(r.rotation??0))+'°',length(project,r.face)]))+
  '<h3>Remplissages</h3>'+table(['Baie','Référence','Fabrication ('+u+')','Feuillure G / D / B / H ('+u+')','Appui','Cales G / D / longueur ('+u+')','Masse (kg)'],m.cells.map(c=>{
   const r=c.fill;
   return ['R'+c.index,r.name,length(project,c.fabricationWidth)+' × '+length(project,c.fabricationHeight),['left','right','bottom','top'].map(s=>length(project,(r.customRebate?r.rebateSides?.[s]??r.rebateMm??0:r.rebateMm??0)/1000)).join(' / '),r.bearingMode==='blocks'?'Deux cales':'Linéaire',
   c.bearingBlocks?[c.bearingOffsetsMm.leftFillBlockMm,c.bearingOffsetsMm.rightFillBlockMm,c.bearingBlocks[0].length*1000].map(v=>length(project,v/1000)).join(' / '):'—',fmt(c.mass)];
  }))+'<h3>Attaches</h3>'+table(['Attache','Y / Z ('+u+')','Blocages','Rigidité relative'],f.supports.map(a=>[a.name,length(project,a.x)+' / '+length(project,a.y),supportLocks(a).join(', '),fmt(a.stiffness)]));
 }else if(!['Poutre','Façade ventilée'].includes(element.kind)){
  details=table(['Affectation','Référence'],[['Profilé principal',project.profiles.find(p=>p.id===element.profile)?.name],['Profilé secondaire',project.profiles.find(p=>p.id===element.secondary)?.name],['Remplissage',project.fills.find(p=>p.id===element.fill)?.name]]);
 }
 return '<h2>Géométrie de l’élément</h2>'+table(['Champ','Valeur'],[
  ['Numéro et nom',label(element)],['Type',element.kind],['Date de définition',element.definedAt],['Version géométrique','V'+((element.history?.length??0)+1)],
  ['Façade / niveau',element.facade],['Orientations',element.orientation],...(['Poutre','Façade ventilée'].includes(element.kind)?[]:[['Dimensions ('+u+')',length(project,Number(element.width)/1000)+' × '+length(project,Number(element.height)/1000)]]),
  ...(element.kind==='Verrière'?[['Inclinaison',fmt(element.grid?.slope??0)+'°']]:[]),['Commentaires',element.notes]])+(drawing?.innerHTML??'')+details;
}

export function reportLanguage(){
 try{
  const language=localStorage.getItem('sottas-report-language');
  if(['fr','de','es','en'].includes(language))return language;
 }catch{}
 return currentLanguage();
}

export function reportDocument(project,title,markup,{showMeta=true,record,opening=true,showTitle=true}={}){
 const template=document.createElement('template');
 template.innerHTML=markup;
 const {front,archive}=opening?openReportContent(template.content,project,title,record):{front:'',archive:''};
 const locale=reportLanguage();
 const shell=document.createElement('template');
 shell.innerHTML=front.replace('class="report-opening report-print-only"','class="report-opening"');
 const attachments=document.createElement('template');
 attachments.innerHTML=archive;
 localizeReport(attachments.content,locale);
 localizeReport(shell.content,locale);
 localizeReport(template.content,locale);
 const translatedTitle=translatedLabel(title,locale);
 const heading=showTitle?'<h1>'+esc(translatedTitle)+'</h1>':'';
 const meta=showMeta?'<p>'+esc([project.number,project.name,project.revision,project.author].filter(Boolean).join(' · '))+'</p>':'';
 return '<!doctype html><html lang="'+locale+'"><meta charset="utf-8"><title>'+esc(translatedTitle)+'</title><style>'+
 '@page{size:A4;margin:13mm}body{font:10pt Arial,sans-serif;color:#172d35}h1{font-size:21pt;border-bottom:3px solid #bc1327;padding-bottom:9px}h2{font-size:15pt;margin-top:22px}h3{font-size:11pt}h2,h3{break-after:avoid}table{width:100%;border-collapse:collapse;font-size:8.5pt;margin:8px 0 14px}th,td{text-align:left;border-bottom:1px solid #cbd2d5;padding:5px;overflow-wrap:anywhere}th{background:#edf2f4}tr,svg{break-inside:avoid}thead{display:table-header-group}svg{width:100%;height:auto;max-height:155mm}label{font-size:9pt}label>.report-control-value{display:inline-block;margin-inline:3px;font-weight:700;white-space:pre-line}.report-effort-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5mm;break-inside:avoid}.report-effort-row svg{display:block;max-height:67mm}.report-effort-row p{font-size:8.5pt;margin:2mm 0 4mm}.facade-profile-plots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2mm}.statics-dimension-scheme{display:block}p,td{white-space:pre-line}*{print-color-adjust:exact}.facade-check-status{display:inline-block;margin-left:.45em;padding:.2em .5em;border-radius:4px;font-size:.75em;white-space:nowrap}.facade-check-status.passed{background:#ddf2e3;color:#245c32}.facade-check-status.pending{background:#fff0d4;color:#734a13}.facade-check-status.failed,.facade-check-failed td{background:#fde3e4;color:#8b1827;font-weight:700;print-color-adjust:exact}.report-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2mm 4mm}.report-fields>div{border-bottom:1px solid #d4dce0;padding:2mm 0;break-inside:avoid}.report-fields dd{margin:1mm 0 0;font-weight:700}.report-formula{padding:3mm;background:#edf3f2;break-inside:avoid}.action-report-header{border-bottom:2px solid #bc1327}.action-report-header>span,.action-report-footer{display:none}.summary-column+.summary-column,.load-print-module{margin-top:5mm}.cassette-notch-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3mm}.cassette-notch-card{break-inside:avoid;border:1px solid #b9c8ce;padding:2mm;min-width:0}.cassette-notch-card h5,.cassette-notch-card p{margin:0 0 1.5mm}.cassette-notch-card p{font-size:8pt}.cassette-notch-card svg{display:block;max-height:37mm}.chassis-report-layout{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,1.15fr);gap:3mm;break-inside:avoid}.chassis-report-layout aside{border:1px solid #cbd7dc;background:#f2f6f8;padding:3mm;border-radius:2mm}.chassis-report-layout aside h3{margin-top:0}.chassis-report-layout aside dl div{display:flex;gap:1mm;justify-content:space-between;border-bottom:1px solid #d7e1e5;padding:1mm 0}.chassis-report-layout aside dd{margin:0;font-weight:bold}.chassis-report-layout .chassis-coted-sheet{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2mm}.chassis-report-layout figure{margin:0;border:1px solid #cbd7dc;background:#f4f7f8;padding:1.5mm;text-align:center}.chassis-report-layout figcaption{font-weight:bold}.chassis-report-layout svg{display:block;max-height:53mm}.chassis-report-layout p{margin:1.5mm 0}</style><body>'+
  shell.innerHTML+heading+meta+template.innerHTML+attachments.innerHTML+'</body></html>';
}

export function printReportDocument(title,html){

 const frame=document.createElement('iframe');
 frame.setAttribute('title',title);
 Object.assign(frame.style,{position:'fixed',width:'210mm',height:'297mm',left:'-10000px',top:'0',border:'0'});
 frame.onload=async()=>{
  const target=frame.contentWindow;
  target.addEventListener('afterprint',()=>frame.remove(),{once:true});
  await Promise.allSettled([...target.document.images].map(image=>image.decode()));
  target.focus();
  target.print();
 };
 frame.srcdoc=html;
 document.body.append(frame);
}

export function reportButtons(attributes,{archive=true}={}){
 const button=(text,extra='')=>'<button type="button" class="attestation-print" '+attributes+extra+'>'+text+'</button>';
 return '<div class="attestation-actions">'+button('Imprimer / PDF')+(archive?button('Enregistrer le rapport dans les approbations',' data-archive-report'):'')+'<p role="status" data-approval-status></p></div>';
}
export function printReport(project,title,markup,options={}){
 const html=reportDocument(project,title,markup,options);
 if(!options.archive)return printReportDocument(title,html);
 return archiveReport(project,title,html,options.archive);
}
export function archiveReport(project,title,html,{validation,context,button}){
 if(!validation||!context||!button?.isConnected)return false;
 const signature=JSON.stringify([context.tool,context.id,validation.signature,validation.context]);
 const saved=(window.sottasActions??window.parent.sottasActions)?.saveSiaReport({projectId:project.id,title,signature,validation,html,theme:context.tool,href:context.href});
 const status=button.closest('.attestation-actions')?.querySelector('[data-approval-status]');
 if(status)status.textContent=saved?'Rapport enregistré dans le suivi des approbations.':'Impossible d’enregistrer le rapport dans les approbations.';
 return Boolean(saved);
}

export function printGeometry(project,element){
 const view=['Panneau de façade','Verrière'].includes(element.kind)?geometryView(project,element):null;
 printReport(project,'Rapport de géométrie · '+label(element),geometryReport(project,element,view),{record:element});
}
