import {fingerprint,plausibilityMarkup,validationFor,savePlausibility,clearPlausibility} from './plausibility.mjs';
let template;
async function drawingTemplate(){
  const response=await fetch(new URL('./atelier-de-coupe/index.html',import.meta.url));
  if(!response.ok)throw Error('Atelier indisponible.');
  const doc=new DOMParser().parseFromString(await response.text(),'text/html');
  for(const source of doc.querySelectorAll('script')){
    const script=document.createElement('script');
    if(source.type)script.type=source.type;
    if(source.id)script.id=source.id;
    script.dataset.library='';
    script.textContent=source.textContent;
    source.remove();document.head.append(script);
  }
  const style=doc.querySelector('style');
  style.textContent=style.textContent.replace(':root, #atelier-integrated',':host')+
    ':host{display:block;min-width:0;--ink:#202326;--ground:white;--blue:#b51229;--paper:white}.app-brand{display:none}.appbar{min-height:auto;padding:0 0 12px;justify-content:flex-end}.workspace{width:100%;margin:0;padding:12px 0;gap:12px}.drawing-panel,.profile-register{border-radius:3px}';
  const content=document.createDocumentFragment();content.append(style,...doc.body.children);
  return content;
}
class CutDrawing extends HTMLElement{
  disconnectedCallback(){this.dispose?.();}
}
if(!customElements.get('sottas-cut-drawing'))customElements.define('sottas-cut-drawing',CutDrawing);

export async function mountCut(container,{project,analysis,update,projectContext,uid,esc}){
  const content=await (template??=drawingTemplate().catch(error=>{template=null;throw error;}));
  if(!container.isConnected)return;
  const first=analysis().id;
  const documents=()=>analysis().documents||[{id:first,name:'PDF principal'}];
  let current,editor,view='drawing',queue=Promise.resolve();
  container.innerHTML=`<style>
    #cut-workspace .cut-layout{display:grid;grid-template-columns: minmax(175px,235px) minmax(0,1fr);gap:18px;align-items:start}
    #cut-workspace .cut-nav{display:grid;gap:4px;background:#202426;padding:10px;border-radius:4px}
    #cut-workspace .cut-nav button{background:transparent;color:white;border:0;text-align:left;padding:11px 12px;overflow-wrap:anywhere}
    #cut-workspace .cut-nav button[aria-current=true]{background:#892335}
    #cut-workspace .cut-pane{min-width:0;margin:0}#cut-workspace [hidden]{display:none!important}
    #cut-workspace .profile-detail img{max-height:95mm;max-width:100%;object-fit:contain}
    #cut-workspace table{width:100%;border-collapse:collapse}#cut-workspace td,#cut-workspace th{padding:6px;text-align:left}
    @media(max-width:760px){#cut-workspace .cut-layout{grid-template-columns:1fr}}
    @media print{body:has(#cut-print) *{visibility:hidden}#cut-print,#cut-print *{visibility:visible}#cut-print{position:absolute;inset:0;background:white}#cut-print .profile-detail{break-inside:avoid}}
  </style><div class="cut-layout"><nav class="cut-nav" aria-label="Pages de l’analyse"></nav><section class="panel cut-pane">
  <div data-pane="info"><h2>Informations du projet</h2><dl>${[['Projet',project.name],['N° d’affaire',project.number],['Adresse du chantier',project.address],['Localité',project.location],['Chef de projet',project.projectManager],['Auteur de l’étude',project.author]].filter(([,value])=>value).map(([label,value])=>'<dt>'+label+'</dt><dd>'+esc(value)+'</dd>').join('')}</dl><label>Nom de l’analyse<input id="cut-name" value="${esc(analysis().name)}"></label></div>
  <div data-pane="drawing"></div><div data-pane="review"><div class="attestation"></div><label>Observations<textarea></textarea></label></div>
  <div data-pane="report"><div class="row"><button type="button" class="print">Imprimer / enregistrer en PDF</button><button class="export">Exporter tous les profilés en DXF</button></div><p class="export-status" role="status"></p><div class="report"></div></div>
  </section></div><input hidden type="file" multiple accept=".pdf,application/pdf"><p role="status"></p>`;
  const $=s=>container.querySelector(s), drawing=$('[data-pane=drawing]'),report=$('.report');
  function run(fn){
    queue=queue.then(async()=>{if(!container.isConnected)return;container.inert=true;try{await fn();}finally{container.inert=false;}}).catch(e=>{$('[role=status]').textContent=e.message;});return queue;
  }
  function nav(){
    const n=$('nav');n.replaceChildren();
    function button(label,active,fn){
      const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-current',String(active));b.onclick=fn;n.append(b);
    }
    button('Informations du projet',view==='info',()=>run(()=>show('info')));
    for(const doc of documents())button(doc.name,view==='drawing'&&doc.id===current,()=>run(()=>open(doc.id)));
    button('+ Ajouter un PDF',false,()=>$('input[type=file]').click());
    button('Contrôle de plausibilité',view==='review',()=>run(()=>show('review')));
    button('Rapport technique',view==='report',()=>run(()=>show('report')));
  }
  const checkLabels=['Échelle de chaque PDF vérifiée','Contours extérieurs et évidements vérifiés','Matières, surfaces et poids par mètre vérifiés'];
  async function show(next){
    view=next;for(const el of container.querySelectorAll('[data-pane]'))el.hidden=el.dataset.pane!==view;
    report.removeAttribute('id');nav();
    if(next!=='report' && next!=='review')return;
    const studies=await editor.readStudies(documents().map(d=>d.id));
    const rows=studies.flatMap(s=>s.rows);
    const signature=JSON.stringify([documents(),rows.map(r=>[r.page,r.source,r.number,r.material,r.density,r.area,r.inner,r.outer,r.outline])]);
    const review=analysis().review||{};
    const checks=review.signature===signature?(review.checks||[]):[];
    const context={project:project.id,id:first,tool:'Profilés PDF to DXF',label:analysis().name,href:location.hash,
      context:first,signature:fingerprint([signature,studies.map(s=>s.pages),rows.map(r=>[r.treatmentZones,r.treatedLengthMM])])};
    const validated=()=>checkLabels.every((_,i)=>checks[i]) && !!validationFor(context);
    if(next==='review'){
      $('.attestation').innerHTML=plausibilityMarkup(context);
      const form=$('form[data-plausibility]'),list=document.createElement('div');list.className='checks';form.prepend(list);
      checkLabels.forEach((label,i)=>{
        const field=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=!!checks[i];box.required=true;
        box.onchange=()=>{checks[i]=box.checked;clearPlausibility(context);form.elements.review.checked=false;form.querySelector('[role=status]').textContent='Attestation à confirmer.';
          update(a=>{a.review={...a.review,signature,checks};});};
        field.className='attestation-check';const text=document.createElement('span');text.textContent=label;field.append(box,text);list.append(field);
      });
      form.elements.review.onchange=()=>{if(!form.elements.review.checked){clearPlausibility(context);form.querySelector('[role=status]').textContent='Attestation à confirmer.';}};
      form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())form.querySelector('[role=status]').textContent=savePlausibility(context,form);};
      $('textarea').value=review.notes||'';
    }else{
      report.id='cut-print';
      await editor.reportInto(rows,report);
      studies.forEach((study,i)=>{
        for(const page of study.pages){
          if(!page.dimensions.length)continue;
          const h=document.createElement('h3');h.textContent='Cotations · '+documents()[i].name+' · page '+page.page;report.append(h);
          page.dimensions.forEach(([a,b],j)=>{const p=document.createElement('p');p.textContent='Cote '+(j+1)+' · '+(Math.hypot(b[0]-a[0],b[1]-a[1])*page.mm).toLocaleString('fr-CH',{maximumFractionDigits:3})+' mm';report.append(p);});
        }
      });
      const ok=validated();
      $('.print').disabled=!ok;$('.export').disabled=!ok||!rows.length;
      $('.export-status').textContent=ok?'Attestation enregistrée.':'Valide le contrôle de plausibilité pour imprimer le rapport et exporter les DXF.';
      $('.export').onclick=()=>{if(validated())editor.exportProfiles($('.export-status'));};
      $('.print').onclick=async()=>{
        if(!validated())return;
        container.querySelector('iframe.cut-print-frame')?.remove();
        const frame=document.createElement('iframe');
        frame.className='cut-print-frame';frame.title='Impression du rapport';frame.tabIndex=-1;
        frame.style.cssText='position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;pointer-events:none';
        container.append(frame);
        const win=frame.contentWindow;
        win.addEventListener('afterprint',()=>setTimeout(()=>frame.remove(),0),{once:true});
        const doc=win.document;doc.title=analysis().name+' · Rapport technique';doc.documentElement.lang='fr';
        const css=doc.createElement('style');css.textContent='@page{size:A4 portrait;margin:12mm}body{font:9pt Arial,sans-serif;color:#172d35}h1{font-size:16pt;margin:0 0 2mm}h2{font-size:12pt;margin:4mm 0 2mm}h3{font-size:10pt;margin:3mm 0 1mm}p{margin:1mm 0}tr{break-inside:avoid}thead{display:table-header-group}';
        doc.head.append(css);doc.body.append(doc.importNode(report,true));
        await Promise.all([...doc.images].map(img=>img.decode().catch(()=>{})));await doc.fonts.ready;
        if(frame.isConnected)win.print();
      };
    }
  }
  async function open(id){
    if(id!==current){
      if(editor && !await editor.cutAnalysisSave())throw Error('Le PDF actuel doit être enregistré avant de changer de page.');
      const el=document.createElement('sottas-cut-drawing');current=id;editor=el;
      el.dataset.context=new URLSearchParams({project:project.id,analysis:id});
      el.projectContext=projectContext;el.addFiles=addFiles;el.showReport=()=>run(()=>show('report'));
      el.documentIds=()=>documents().map(d=>d.id);
      el.returnToList=()=>document.getElementById('cut-return').click();
      el.documentOpened=name=>{if(!el.isConnected || id!==current)return;
        if(documents().find(d=>d.id===id)?.name!==name)update(a=>{a.documents=documents().map(d=>d.id===id?{...d,name}:d);});nav();};
      const root=el.attachShadow({mode:'open'});root.append(content.cloneNode(true));
      drawing.replaceChildren(el);await show('drawing');window.mountCutDrawing(root);await el.ready;
    }else await show('drawing');
  }
  function addFiles(files){return run(async()=>{
    for(const file of files){
      if(!file.name.toLowerCase().endsWith('.pdf') && file.type!=='application/pdf')throw Error('Choisis un fichier PDF.');
      const id=editor?.hasDocument()?uid():current;
      if(id!==current){update(a=>{a.documents=[...documents(),{id,name:file.name}];});await open(id);}
      if(!await editor.loadFile(file))throw Error('Impossible de lire ou d’enregistrer '+file.name+'.');
    }
  });}
  $('input[type=file]').onchange=e=>{const files=[...e.target.files];e.target.value='';addFiles(files);};
  $('#cut-name').onchange=e=>{const name=e.target.value.trim();if(name)update(a=>{a.name=name;});e.target.value=analysis().name;};
  $('textarea').onchange=e=>update(a=>{a.review={...a.review,notes:e.target.value};});
  container.save=async()=>{await queue;return await editor?.cutAnalysisSave?.();};
  await run(()=>open(documents()[0].id));
}

export async function copyCutDocuments(project,analysis){
 const source=analysis.documents??[{id:analysis.id,name:'PDF principal'}];
 const documents=source.map(doc=>({...doc,id:crypto.randomUUID()}));
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open('sottas-atelier-de-coupe',1);
  request.onupgradeneeded=()=>{for(const name of ['documents','progress'])request.result.createObjectStore(name);};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(['documents','progress'],'readwrite');
   for(const name of tx.objectStoreNames){
    const store=tx.objectStore(name);
    source.forEach((doc,i)=>{
     const request=store.get([project,doc.id]);
     request.onsuccess=()=>{if(request.result!==undefined)store.add(request.result,[project,documents[i].id]);};
    });
   }
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
  });
 }finally{db.close();}
 return documents;
}
