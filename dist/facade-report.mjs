import {currentLanguage,localizeReport,translatedLabel} from './tool-manuals.mjs';
import {paginateReport} from './report-pagination.mjs';
import {openReportContent} from './report-opening.mjs';
import {annexMarkup} from './plan-annexes.mjs';
import {mountFacade,supportLocks} from './facade-editor.mjs';
import {facadeModel} from './facade-model.mjs';

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const fmt=(n,digits=4)=>Number.isFinite(n)?new Intl.NumberFormat('fr-CH',{maximumFractionDigits:digits}).format(n):'—';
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

export function geometryReport(project,element,view,{heading="Géométrie de l’élément",metadata=true}={}){
 const drawing=view?.form.querySelector('.facade-editor > div:nth-child(2)')?.cloneNode(true);
 drawing?.querySelector('.support-coordinates')?.remove();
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
 return '<h2>'+esc(heading)+'</h2>'+(metadata?table(['Champ','Valeur'],[
  ['Numéro et nom',label(element)],['Type',element.kind],['Date de définition',element.definedAt],['Version géométrique','V'+((element.history?.length??0)+1)],
  ['Façade / niveau',element.facadeLocation??(typeof element.facade==='string'?element.facade:'')],['Orientations',element.orientation],...(['Poutre','Façade ventilée'].includes(element.kind)?[]:[['Dimensions ('+u+')',length(project,Number(element.width)/1000)+' × '+length(project,Number(element.height)/1000)]]),
  ...(element.kind==='Verrière'?[['Inclinaison',fmt(element.grid?.slope??0)+'°']]:[]),['Commentaires',element.notes]]):'')+(drawing?.innerHTML??'')+details;
}

export function printReport(project,title,markup,{showMeta=true,record,opening=true,showTitle=true}={}){
 const language=currentLanguage();
 const frame=document.createElement('iframe');
 frame.setAttribute('title',translatedLabel(title,language));
 Object.assign(frame.style,{position:'fixed',width:'210mm',height:'297mm',left:'-10000px',top:'0',border:0});
 frame.onload=async()=>{
  const target=frame.contentWindow;
  localizeReport(target.document.body,language);
  target.addEventListener('afterprint',()=>{
   window.top.postMessage({type:'sottas-overview-print',state:'finished'},location.origin);
   frame.remove();
  },{once:true});
  await Promise.allSettled([...target.document.images].map(img=>img.decode()));
  try{await paginateReport(target);}catch(error){console.error('Pagination du sommaire indisponible',error);}
  target.focus();
  window.top.postMessage({type:'sottas-overview-print',state:'started'},location.origin);
  target.print();
 };
 const template=document.createElement('template');
 template.innerHTML=markup;
 const front=opening?openReportContent(template.content,project,title,record):{front:'',archive:''};
 if(opening)markup=template.innerHTML;
 frame.srcdoc='<!doctype html><html lang="'+language+'"><meta charset="utf-8"><title>'+esc(translatedLabel(title,language))+'</title><style>'+
 '@page{size:A4;margin:13mm}body{font:10pt Arial,sans-serif;color:#172d35}h1{font-size:21pt;border-bottom:3px solid #bc1327;padding-bottom:9px}h2{font-size:15pt;margin-top:22px}h3{font-size:11pt}h2,h3{break-after:avoid}table{width:100%;border-collapse:collapse;font-size:8.5pt;margin:8px 0 14px}th,td{text-align:left;border-bottom:1px solid #cbd2d5;padding:5px;overflow-wrap:anywhere}th{background:#edf2f4}tr,svg{break-inside:avoid}thead{display:table-header-group}svg{width:100%;height:auto;max-height:155mm}label{font-size:9pt}.report-effort-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5mm;break-inside:avoid}.report-effort-row svg{display:block;max-height:67mm}.report-effort-row p{font-size:8.5pt;margin:2mm 0 4mm}.facade-profile-plots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2mm}.statics-dimension-scheme{display:block}p,td{white-space:pre-line}*{print-color-adjust:exact}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.condensation-stage th{background:#e3eaed}.condensation-verdict{padding:8px;border-left:3px solid;background:#fff3dd;color:#633f10;break-inside:avoid}.condensation-verdict[data-state=pass]{background:#e4f4e8;color:#1e5834}.condensation-verdict[data-state=fail]{background:#fff0ef;color:#8f2420}.facade-check-status{display:inline-block;margin-left:.45em;padding:.2em .5em;border-radius:4px;font-size:.75em;white-space:nowrap}.facade-check-status.passed{background:#ddf2e3;color:#245c32}.facade-check-status.pending{background:#fff0d4;color:#734a13}.facade-check-status.failed,.facade-check-failed td{background:#fde3e4;color:#8b1827;font-weight:700;print-color-adjust:exact}</style><body>'+front.front+(showTitle?'<b>SOTTAS SA · STATIQUE</b><h1>'+esc(title)+'</h1>':'')+
 (showMeta?'<p>'+esc([project.number,project.name,project.revision,project.author].filter(Boolean).join(' · '))+'<br>'+
  esc(new Date().toLocaleDateString('fr-CH',{timeZone:'Europe/Zurich'}))+'</p>':'')+markup+front.archive+'</body></html>';
 document.body.append(frame);
}

export async function printGeometry(project,element){
 const view=['Panneau de façade','Verrière'].includes(element.kind)?geometryView(project,element):null;
 const angle=element.corner?(await import('./corner-workspace.mjs')).cornerGeometryReport(element,project):'';
 printReport(project,'Rapport de géométrie · '+label(element),geometryReport(project,element,view)+angle+await annexMarkup(project.id,element.id),{record:element});
}
