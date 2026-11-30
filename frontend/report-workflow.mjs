const printControls='button,a[role="button"],input[type="button"],input[type="submit"]';
const reviewControls='[data-double-context],.attestation-check input[type=checkbox],[data-report-review],[data-geometry-review],[data-reviewed],[data-ventile-review],.logistics-review-card input[type=checkbox],.validation #validated';
const installed=new WeakSet();
const words={
 fr:['Enregistrer dans M-Files','Demander un double contrôle','Personne chargée du double contrôle','Échéance','Commentaires','Enregistrer la demande','Annuler','Demande enregistrée','Enregistrement impossible'],
 de:['In M-Files speichern','Vier-Augen-Prüfung anfordern','Prüfperson','Frist','Kommentare','Anfrage speichern','Abbrechen','Anfrage gespeichert','Speichern fehlgeschlagen'],
 en:['Save to M-Files','Request a second review','Reviewer','Due date','Comments','Save request','Cancel','Request saved','Could not save'],
 es:['Guardar en M-Files','Solicitar una segunda revisión','Persona revisora','Fecha límite','Comentarios','Guardar solicitud','Cancelar','Solicitud guardada','Error al guardar']
};
const labels=()=>words[localStorage.getItem('sottas-language')]??words.fr;
function isPrint(el){
 if(el.hasAttribute('data-archive-report')||el.closest('[data-workflow]'))return false;
 return /^(print|printManual|printProfiles|rprint|print-all-loads|sottas-print-report|manual-print-button)$/i.test(el.id)||
 el.hasAttribute('data-print')||el.classList.contains('print')||el.getAttribute('onclick')?.includes('window.print(')||
 /(?:imprimer|\bprint\b|drucken|imprimir)/i.test([el.textContent,el.value,el.title,el.getAttribute('aria-label')].filter(Boolean).join(' '));
}
function requestKey(el){
 const place=el.closest('[data-double-context]');
 if(place?.dataset.doubleContext)return 'sottas-double-review:'+place.dataset.doubleContext;
 const win=el.ownerDocument.defaultView;
 return 'sottas-double-review:'+JSON.stringify([window.top.sottasActions?.reportProject?.()?.id,window.top.location.hash,win.location.pathname,win.location.search,el.id||el.closest('section')?.previousElementSibling?.id||'review']);
}
function openRequest(trigger,anchor){
 const doc=anchor.ownerDocument,t=labels(),key=requestKey(anchor);
 const previous=JSON.parse(localStorage.getItem(key)||'null');
 const dialog=doc.createElement('dialog');
 dialog.dataset.workflow='dialog';dialog.translate=false;
 dialog.style.cssText='width:min(30rem,90vw);padding:1.3rem;border:1px solid #aaa;border-radius:6px';
 const form=doc.createElement('form');
 const title=doc.createElement('h2');title.textContent=t[1];form.append(title);
 const inputs=['reviewer','due','comments'].map((name,i)=>{
  const label=doc.createElement('label'),field=doc.createElement(i===2?'textarea':'input');
  label.style.cssText='display:grid;gap:.25rem;margin:.8rem 0;font-weight:600';
  label.textContent=t[i+2];field.name=name;field.required=i<2;
  if(i===1)field.type='date';
  if(i===2)field.rows=3;
  field.value=previous?.[name]??'';field.style.width='100%';label.append(field);form.append(label);return field;
 });
 const submit=doc.createElement('button'),cancel=doc.createElement('button'),status=doc.createElement('p');
 submit.type='submit';submit.textContent=t[5];cancel.type='button';cancel.textContent=t[6];
 cancel.onclick=()=>dialog.close();status.setAttribute('role','status');
 form.append(submit,' ',cancel,status);dialog.append(form);doc.body.append(dialog);
 form.onsubmit=e=>{
  e.preventDefault();const [reviewer,due,comments]=inputs.map(f=>f.value.trim());
  if(!reviewer){inputs[0].value='';inputs[0].reportValidity();return;}
  try{localStorage.setItem(key,JSON.stringify({status:'requested',reviewer,due,comments,requestedAt:previous?.requestedAt??new Date().toISOString(),updatedAt:new Date().toISOString()}));}
  catch{status.textContent=t[8];return;}
  trigger.querySelector('small').textContent=t[7]+' · '+reviewer+' · '+due;dialog.close();
 };
 dialog.onclose=()=>{dialog.remove();trigger.querySelector('button').focus();};dialog.showModal();
}
export function bindDoubleReview(form){
 const container=form.querySelector('[data-review-request]');
 const button=container.querySelector('button');
 container.translate=false;
 button.textContent=labels()[1];
 const saved=JSON.parse(localStorage.getItem(requestKey(form))||'null');
 if(saved)container.querySelector('small').textContent=labels()[7]+' · '+saved.reviewer+' · '+saved.due;
 button.onclick=e=>{e.stopPropagation();openRequest(container,form);};
 return {container,button,anchor:form,review:true};
}
export function installWorkflow(root){
 if(!root||installed.has(root))return;
 installed.add(root);
 const doc=root.ownerDocument||document;
 const style=doc.createElement('style');
 style.textContent='[data-workflow=control]{margin-inline-start:.45rem}[data-workflow] small:not(:empty){display:block;margin:.3rem 0}[data-workflow] button,button[data-workflow]{cursor:pointer}[data-workflow][data-review-request]{display:block;margin:8px 0}[data-workflow][data-review-request]>button{display:inline-block;min-height:44px;max-width:100%;padding:10px 16px;border:1px solid #17646b;border-radius:5px;background:#17646b!important;color:white!important;font:inherit;font-weight:700!important;line-height:1.4;white-space:normal}[data-workflow][data-review-request]>button:hover{background:#104f55!important}[data-workflow][data-review-request]>button:focus-visible{outline:3px solid #17646b;outline-offset:2px}[data-workflow][hidden]{display:none!important}@media print{[data-workflow]{display:none!important}}';
 root.append(style);
 const pairs=new Map();
 function attach(el,review){
  if(pairs.has(el))return;
  if(review&&el.matches("form")&&el.querySelector("[data-review-request]")){pairs.set(el,bindDoubleReview(el));return;}
  const anchor=review?(el.matches('input')?el.closest('label')||el:el):el;
  if(!anchor.parentNode)return;
  const container=doc.createElement('span'),button=doc.createElement('button');
  container.dataset.workflow='control';container.translate=false;button.type='button';
  button.textContent=labels()[review?1:0];container.append(button);
  if(review){
   container.setAttribute('data-review-request','');
   const summary=doc.createElement('small');container.append(summary);
   const saved=JSON.parse(localStorage.getItem(requestKey(el))||'null');
   if(saved)summary.textContent=labels()[7]+' · '+saved.reviewer+' · '+saved.due;
   button.onclick=e=>{e.stopPropagation();openRequest(container,el);};
  }else{
   button.onclick=e=>{e.preventDefault();e.stopPropagation();};
  }
  anchor.after(container);pairs.set(el,{container,button,review,anchor});
 }
 function scan(node){
  if(!node.querySelectorAll||node.closest?.('[data-workflow]'))return;
  const visit=el=>{
   if(el.matches(reviewControls)){if(!el.closest('[data-double-context]')||el.hasAttribute('data-double-context'))attach(el,true);}
   else if(el.matches(printControls)&&isPrint(el))attach(el,false);
  };
  if(node.matches)visit(node);
  node.querySelectorAll(printControls+','+reviewControls).forEach(visit);
 }
 function sync(){
  for(const [el,{container,button,review,anchor}] of pairs){
   if(!root.contains(el)){container.remove();pairs.delete(el);continue;}
   const hidden=anchor.hidden||anchor.getAttribute('aria-hidden')==='true'||doc.defaultView.getComputedStyle(anchor).display==='none';
   if(container.hidden!==hidden)container.hidden=hidden;
   const disabled=!review&&Boolean(el.disabled);if(button.disabled!==disabled)button.disabled=disabled;
   const label=labels()[review?1:0];if(button.textContent!==label)button.textContent=label;
  }
 }
 scan(root);sync();
 const observer=new MutationObserver(records=>{
  let relevant=false;
  for(const record of records){
   if(record.target.closest?.('[data-workflow]'))continue;
   if(record.type==='childList'){
    record.addedNodes.forEach(scan);
    const control=record.target.closest?.(printControls);if(control)scan(control);
   }
   relevant=true;
  }
  if(relevant)sync();
 });
 observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','disabled','class','style','aria-hidden']});
 window.addEventListener('sottas-locale-change',sync);
 return ()=>{window.removeEventListener('sottas-locale-change',sync);observer.disconnect();installed.delete(root);};
}
