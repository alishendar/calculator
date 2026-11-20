const library=new URL('./vendor/pagedjs/paged.min.js',import.meta.url);
function loadPaginator(target){
 return new Promise((resolve,reject)=>{
  if(target.PagedModule?.Previewer){resolve();return;}
  const script=target.document.createElement('script');
  script.src=library.href;
  script.onload=resolve;
  script.onerror=()=>reject(Error('Moteur de pagination indisponible.'));
  target.document.head.append(script);
 });
}

function printRules(rules){
 return [...rules].map(rule=>{
  if(rule.type!==4)return rule.cssText;
  const queries=rule.conditionText.split(',');
  if(queries.some(query=>/\bprint\b/.test(query)&&!/^\s*not\b/.test(query)))return printRules(rule.cssRules);
  if(queries.every(query=>/\bscreen\b/.test(query)&&!/^\s*not\b/.test(query)))return '';
  return rule.cssText;
 }).join('\n');
}

export async function paginateReport(target){
 const doc=target.document;
 if(!doc.querySelector('[data-report-page-for]'))return;
 await loadPaginator(target);
 const source=doc.createDocumentFragment();
 const rendered=doc.createElement('main');
 rendered.id='report-paginated';
 const styles=[...doc.styleSheets].filter(sheet=>!sheet.disabled).map(sheet=>{
  const media=sheet.media.mediaText;
  if(media==='screen')return [];
  try{return [{[sheet.href??doc.baseURI]:printRules(sheet.cssRules)}];}
  catch{return sheet.href?[sheet.href]:[];}
 }).flat();
 const moved=[...doc.body.childNodes];
 for(const node of moved)source.append(node);
 doc.body.append(rendered);
 const originalSheets=[...doc.styleSheets].filter(sheet=>!sheet.disabled);
 for(const sheet of originalSheets)sheet.disabled=true;
 try{
  const preview=new target.PagedModule.Previewer();
  await preview.preview(source,[{[doc.baseURI]:'@page{size:A4;margin:13mm}body{margin:0}'},...styles],rendered);
  const pageById=new Map();
  const pages=[...rendered.querySelectorAll('.pagedjs_page')];
  if(!pages.length)throw Error('Aucune page générée.');
  pages.forEach((page,i)=>page.querySelectorAll('[data-report-anchor]').forEach(h=>{
   const id=h.dataset.reportAnchor;
   if(!pageById.has(id))pageById.set(id,i+1);
  }));
  rendered.querySelectorAll('[data-report-page-for]').forEach(cell=>{
   cell.textContent=pageById.get(cell.dataset.reportPageFor)??'—';
  });
 }catch(error){
  rendered.remove();
  for(const sheet of originalSheets)sheet.disabled=false;
  doc.body.append(...moved);
  throw error;
 }
}

export async function printPaginatedClone(source){
 const frame=source.document.createElement('iframe');
 frame.title=source.document.title;
 Object.assign(frame.style,{position:'fixed',width:'210mm',height:'297mm',left:'-10000px',top:'0',border:0});
 const clone=source.document.documentElement.cloneNode(true);
 clone.querySelectorAll('script,iframe,dialog').forEach(el=>el.remove());
 const canvases=[...source.document.querySelectorAll('canvas')];
 clone.querySelectorAll('canvas').forEach((canvas,i)=>{
  try{
   const image=source.document.createElement('img');
   image.className=canvas.className;
   image.id=canvas.id;
   image.src=canvases[i].toDataURL();
   image.setAttribute('width',canvas.width);
   canvas.replaceWith(image);
  }catch{}
 });
 const base=source.document.createElement('base');
 base.href=source.document.baseURI;
 clone.querySelector('head').prepend(base);
 frame.srcdoc='<!doctype html>'+clone.outerHTML;
 const ready=new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}));
 source.document.body.append(frame);
 try{
  await ready;
  const target=frame.contentWindow;
  await Promise.allSettled([...target.document.images].map(img=>img.decode()));
  await paginateReport(target);
  target.addEventListener('afterprint',()=>{
   window.top.postMessage({type:'sottas-overview-print',state:'finished'},location.origin);
   frame.remove();
  },{once:true});
  target.focus();
  window.top.postMessage({type:'sottas-overview-print',state:'started'},location.origin);
  target.print();
 }catch(error){frame.remove();throw error;}
}

