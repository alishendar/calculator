import {calculationRevisionRows} from './calculation-versions.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(value??'')?value.split('-').reverse().join('.'):value;
const fields=[['name','Repère'],['elementName','Désignation'],['width','Largeur'],['height','Hauteur'],['orientation','Orientation'],['profile','Profilé'],['secondary','Profilé secondaire'],['fill','Remplissage'],['grid','Trame'],['facade','Géométrie de façade et attaches'],['corner','Géométrie de l’angle'],['notes','Hypothèses et remarques']];
export function revisionRows(project={},record){
 if(record?.calculationVersion)return calculationRevisionRows(record).map(([version,day,notes])=>[version,date(day),notes]);
 if(!record){
  const history=project.reportRevisionHistory??[];
  return [...history,project].map((p,i)=>[p.revision||String(i).padStart(2,'0'),date(p.revisionDate||p.date),p.revisionNotes||(i?'':'Émission initiale')]);
 }
 return [...(record.history??[]),record].map((r,i,all)=>{
  const changed=i?fields.filter(([k])=>JSON.stringify(r[k])!==JSON.stringify(all[i-1][k])).map(([key,label])=>{
   if(!['width','height'].includes(key))return label;
   const value=v=>v==null||v===''?'—':String(v)+' mm';
   return label+' '+value(all[i-1][key])+' → '+value(r[key]);
  }):[];
  const modifications=[r.revisionNotes,changed.length?'Modifié · '+changed.join(', '):''].filter(Boolean).join('\n');
  return ['V'+(i+1),date(r.revisionDate||r.definedAt),modifications||(i?'Aucune modification relevée dans les champs suivis.':'Émission initiale')];
 });
}
export function localReportContext(projectId,elementId){
 try{
  const data=JSON.parse(localStorage.getItem('sottas-statique-v1'));
  const project=data?.projects?.find(p=>p.id===(projectId||data.active));
  return {project:project??{},record:project?.elements?.find(e=>e.id===elementId)};
 }catch{return {project:{}};}
}
export const reportOpeningStyle='<style>'+
 '@page{@bottom-left{content:"SOTTAS SA · Statique";font:8pt Arial;color:#6b6769}@bottom-right{content:"Page " counter(page) " / " counter(pages);font:8pt Arial;color:#6b6769}}'+
 '.report-opening{color:#242126;font:10pt/1.45 Arial,sans-serif;text-align:left}'+
 '.report-opening .report-front-page{display:block;break-after:page;min-height:235mm;box-sizing:border-box;padding:5mm 0}'+
 '.report-opening .report-front-head{border-bottom:2px solid #963747;padding-bottom:4mm;margin-bottom:9mm;color:#773141;font-size:11pt;font-weight:700}'+
 '.report-opening h1{font-size:24pt;color:#8b3040;margin:0 0 6mm;border:0;padding:0}.report-opening h2{font-size:18pt;color:#332932;margin:0 0 5mm}'+
 '.report-opening .report-cover-grid{display:grid;grid-template-columns:1fr 2fr;gap:10mm;margin-bottom:8mm}.report-opening .report-company{font-size:9pt;color:#50454c}'+
 '.report-opening .report-cover-data{display:grid;grid-template-columns:34mm minmax(0,1fr);gap:2mm 3mm;margin:0}.report-opening dt{color:#594a53}.report-opening dd{margin:0;overflow-wrap:anywhere}'+
 '.report-opening figure{margin:12mm 0 0;text-align:center}.report-opening img{display:block;margin:auto;max-width:100%;max-height:115mm;object-fit:contain}'+
 '.report-opening table{width:100%;border-collapse:collapse}.report-opening th,.report-opening td{padding:2.5mm;border-bottom:1px solid #dfd5da;text-align:left;vertical-align:top;white-space:pre-wrap}.report-opening th{background:#f4eef0;color:#60414d}'+
 '.report-opening .report-toc{background:#f7f3f4;padding:5mm 7mm;margin:0;list-style:none}.report-opening .report-toc-page{float:right;width:9mm;text-align:right;font-variant-numeric:tabular-nums}.report-opening .report-toc li{border-bottom:1px dotted #d5c7cd;padding:1.3mm 0}.report-opening a{color:#3e2b35;text-decoration:none}.report-opening .report-toc .sub{margin-left:7mm;font-size:9pt}.report-opening .report-toc .sub2{margin-left:14mm;font-size:9pt}'+
 '@media screen{.report-opening.report-print-only{display:none}}@media print{.report-opening.report-print-only{display:block!important}}'+
 '.report-numbered-heading{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.2em}'+
 '</style>';

const loadUnits=/(?:^|\s|\()(?:kN(?:[·.\s]?m(?:\/m)?|\/(?:m(?:[²³23])?))?|N\/mm[²2])(?=$|[\s),;]|\/)/iu;
const loadFormat=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2});
export function reportLoad(value,unit=''){
 if(value==null||typeof value==='number'&&!Number.isFinite(value)||String(value).trim()==='')return '—';
 const number=Number(String(value).replace(/[’\s]/g,'').replace(',','.'));
 return (Number.isFinite(number)?loadFormat.format(number===0?0:number):String(value))+(unit?' '+unit:'');
}
export function formatReportLoads(root){
 const inline=/(?<![\p{L}\d.,])([+−-]?(?:\d{1,3}(?:[’\u00a0\u202f]\d{3})+|\d+)[.,]\d+)(?=\s*(?:kN(?:m)?|N\/mm[²2])(?![\p{L}\d]))/gu;
 const tokens=/^[+−-]?[\d’\s]+[.,]\d+$/u;
 const normalize=value=>reportLoad(value.replace('−','-'));
 for(const table of root.querySelectorAll('table')){
  const header=[...(table.tHead?.rows[0]?.cells??[])];
  const unitIndexes=header.flatMap((cell,i)=>loadUnits.test(cell.textContent)?[i]:[]);
  const unitColumn=header.findIndex(cell=>/^unit[ée]$/i.test(cell.textContent.trim()));
  if(!unitIndexes.length&&unitColumn<0)continue;
  for(const row of table.tBodies)for(const tr of row.rows){
   for(const [i,cell] of [...tr.cells].entries()){
    if(!unitIndexes.includes(i)&&!(unitColumn>=0&&i!==unitColumn&&loadUnits.test(tr.cells[unitColumn]?.textContent??'')))continue;
    const value=cell.textContent.trim();
    if(!cell.children.length&&tokens.test(value))cell.textContent=normalize(value);
   }
  }
 }
 const walker=root.ownerDocument.createTreeWalker(root,4);
 while(walker.nextNode()){
  const node=walker.currentNode;
  if(node.parentElement?.closest('style,script,textarea'))continue;
  const formatted=node.nodeValue.replace(inline,(_,value)=>normalize(value));
  if(formatted!==node.nodeValue)node.nodeValue=formatted;
 }
}

function headingList(body){
 const used=new Set([...body.querySelectorAll('[id]')].map(el=>el.id));
 const entries=[];
 let main=0,sub=0,detail=0,appendix=false;
 for(const heading of body.querySelectorAll('h2,h3,h4')){
  if(heading.closest('[hidden],.report-opening,[aria-hidden="true"],[data-toc-exclude]'))continue;
  if(heading.closest('.annex-print-page')){
   if(appendix)continue;
   appendix=true;
  }
  const text=heading.textContent.trim();
  if(!text)continue;
  const h=Number(heading.tagName.slice(1));
  if(h===2||!main){main++;sub=detail=0;}
  else if(h===3){sub++;detail=0;}
  else {if(!sub)sub=1;detail++;}
  let anchor='rapport-'+(entries.length+1);
  while(used.has(anchor))anchor+='-';
  if(!heading.id)heading.id=anchor;
  used.add(heading.id);
  const number=[main,sub||null,detail||null].filter(Boolean).join('.');
  if(!heading.dataset.reportNumbered){
   const prefix=heading.firstChild;
   if(prefix?.nodeType===3)prefix.nodeValue=prefix.nodeValue.replace(/^\s*\d+(?:\.\d+)*[.\s]+/,'');
   heading.prepend(heading.ownerDocument.createTextNode(number+'. '));
   heading.dataset.reportNumbered=number;
  }
  heading.classList.add('report-numbered-heading');
  heading.dataset.reportAnchor=heading.id;
  entries.push({anchor:heading.id,text:appendix&&heading.closest('.annex-print-page')?'Annexes':text.replace(/^\d+(?:\.\d+)*[.\s]+/,''),
   level:h,page:heading.dataset.reportPage,number});
 }
 return entries;
}

export function projectCoverContent(project={},title){
 const fields=[
  ['number',"N° d’affaire"],['name','Nom du projet'],['date','Date'],
  ['address','Adresse du chantier'],['location','Localité'],['altitude','Altitude du site (m)'],
  ['client',"Maître d’ouvrage"],['engineer','Ingénieur façade'],['projectManager','Chef de projet'],
  ['revisionNotes','Modifications de la révision'],['buildingType','Type de bâtiment'],['author',"Auteur de l’étude"]
 ];
 const image=/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(project.coverImage??'')?
  '<figure class="common-cover-image"><img src="'+esc(project.coverImage)+'" alt="Image du projet"></figure>':'';
 const info=fields.map(([key,label])=>'<div><dt>'+esc(label)+'</dt><dd>'+
  esc((key==='date'?date(project[key]):project[key])||'—')+'</dd></div>').join('');
 return '<div class="report-common-cover"><b>SOTTAS SA · STATIQUE</b><h1>'+esc(project.name||title||'Projet')+'</h1>'+
  image+'<dl class="common-cover-fields">'+info+'</dl>'+
  (title?'<h3>Rapport technique</h3><p>'+esc(title)+'</p>':'<h3>Hypothèses et notes</h3><p>'+esc(project.notes||'—')+'</p>')+'</div>';
}

export const commonCoverStyle='<style>'+
 '.report-common-cover h1{font-size:21pt;color:#172d35;border-bottom:3px solid #bc1327;padding-bottom:3mm;margin:5mm 0}'+
 '.report-common-cover .common-cover-image{margin:4mm auto;text-align:center}.report-common-cover .common-cover-image img{display:block;max-width:100%;max-height:115mm;object-fit:contain;margin:auto}'+
 '.common-cover-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2mm 6mm;margin:0}.common-cover-fields>div{border-top:1px solid #cbd5da;padding:2mm 0;break-inside:avoid}.common-cover-fields dt{font-size:8pt;color:#506770}.common-cover-fields dd{margin:1mm 0 0;font-weight:bold;overflow-wrap:anywhere}.report-common-cover p{white-space:pre-wrap;overflow-wrap:anywhere}.report-common-cover h3{font-size:11pt;margin-bottom:2mm}'+
 '</style>';

export function reportOpening(project={},title,record,entries=[]){
 const r=revisionRows(project,record);
 const rows=r.slice(-10);
 const head='<div class="report-front-head">SOTTAS SA · Statique</div>';
 const revisionTable=rows=>'<table><thead><tr><th>Révision / version</th><th>Date</th><th>Modifications</th></tr></thead><tbody>'+
  rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const front='<div class="report-opening report-print-only"><section class="report-front-page">'+
  projectCoverContent(project,title)+'</section>'+
  '<section class="report-front-page">'+head+'<h2>Vérification et révisions</h2>'+revisionTable(rows)+(r.length>rows.length?'<p>Versions antérieures dans l’historique en fin de rapport.</p>':'')+'</section>'+
  '<section class="report-front-page">'+head+'<h2>Sommaire</h2>'+(entries.length?'<ol class="report-toc">'+entries.map(e=>
   '<li class="'+(e.level===3?'sub':e.level===4?'sub2':'')+'"><a href="#'+esc(e.anchor)+'">'+esc(e.number)+' · '+esc(e.text)+'</a>'+'<span class="report-toc-page" data-report-page-for="'+esc(e.anchor)+'">'+esc(e.page??'')+'</span>'+'</li>').join('')+
   (r.length>rows.length?'<li><a href="#report-revision-archive">Historique des versions antérieures</a><span class="report-toc-page" data-report-page-for="report-revision-archive"></span></li>':'')+'</ol>':'<p>Note de calcul</p>')+'</section></div>';
 return {front,archive:r.length>rows.length?'<section class="report-opening" id="report-revision-archive" data-report-anchor="report-revision-archive" style="break-before:page"><h2>Historique des versions antérieures</h2>'+revisionTable(r.slice(0,-rows.length))+'</section>':''};
}

export function openReportContent(container,project,title,record){
 formatReportLoads(container);
 const entries=headingList(container);
 const {front,archive}=reportOpening(project,title,record,entries);
 return {front:reportOpeningStyle+commonCoverStyle+front,archive};
}

export function installReportOpening(container,project,title,record,node=container){
 node.querySelectorAll(':scope > .report-opening,:scope > [data-report-opening-style]').forEach(el=>el.remove());
 const result=openReportContent(container,project,title,record);
 const template=document.createElement('template');
 template.innerHTML=result.front+result.archive;
 const parts=[...template.content.children];
 for(const style of parts.filter(el=>el.tagName==='STYLE'))style.dataset.reportOpeningStyle='';
 const archive=parts.find(el=>el.id==='report-revision-archive');
 node.prepend(...parts.filter(el=>el!==archive));
 if(archive)node.append(archive);
}

