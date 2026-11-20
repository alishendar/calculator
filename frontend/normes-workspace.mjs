import {searchNorms,passageExcerpt,normArticle} from './normes-search.mjs';
import {mountNormesChat} from './normes-chat.mjs';

const port=new URL('./normes-index/',import.meta.url);
const request=async name=>{
 const response=await fetch(new URL(name,port));
 if(!response.ok)throw Error('Index indisponible.');
 return response.json();
};
const cache=new Map();
function readDocument(doc){
 if(!cache.has(doc.id)){
  const task=request(doc.id+'.json').then(passages=>passages.map((passage,index)=>({document:doc,passage:{...passage,index}}))).catch(error=>{cache.delete(doc.id);throw error;});
  cache.set(doc.id,task);
 }
 return cache.get(doc.id);
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

export async function mountNormes(host,translate=value=>value){
 const tr=value=>esc(translate(value));
 const catalogue=await request('catalogue.json');
 if(!host.isConnected)return;
 const ready=catalogue.filter(doc=>doc.available);
 host.innerHTML='<div class="normes-tabs" role="tablist"><button type="button" role="tab" data-norm-tab="ares" aria-selected="true">'+tr('Assistant Arès – Normes')+'</button>'+
  '<button type="button" role="tab" data-norm-tab="local" aria-selected="false">'+tr('Recherche dans l’index')+'</button></div>'+
  '<section class="panel" data-norm-panel="ares"><h2>'+tr('Assistant Arès – Normes')+'</h2><div data-ares-host><p class="muted">'+tr('Connexion à Arès…')+'</p></div></section>'+
  '<div class="normes-grid" data-norm-panel="local" hidden><section class="panel normes-chat"><h2>'+tr('Questions sur les normes')+'</h2>'+
  '<p>'+tr('Posez une question pour retrouver des passages dans les documents indexés.')+'</p>'+
  '<div class="normes-thread" data-norm-thread role="log" aria-live="polite"></div>'+
  '<form data-norm-form><label class="field">'+tr('Document à interroger')+'<select name="source"><option value="">'+tr('Tous les documents indexés')+'</option>'+
  ready.map(doc=>'<option value="'+esc(doc.id)+'">'+esc(doc.reference+' · '+doc.title)+'</option>').join('')+'</select></label>'+
  '<label class="field">'+tr('Votre question')+'<input type="text" name="question" maxlength="480" required placeholder="'+tr('Ex. Comment la SIA 261 traite-t-elle les charges de neige ?')+'"></label>'+
  '<button type="submit" class="primary">'+tr('Rechercher')+'</button><p data-norm-status role="status"></p></form></section>'+
  '<aside class="panel"><h2>'+tr('Documents de référence')+'</h2><ul class="list">'+catalogue.map(doc=>'<li><strong>'+
  esc(doc.reference)+'</strong><small>'+esc(doc.title)+'</small><small>'+
  tr(doc.kind==='norme'?'Norme':doc.kind==='fabricant'?'Documentation fabricant':'Guide technique')+' · '+
  (doc.available?(doc.ocr?tr('Texte reconnu par OCR'):tr('Texte indexé')):tr('Texte indisponible'))+'</small></li>').join('')+'</ul></aside></div>'+
  '<dialog class="normes-reader" aria-labelledby="normes-reader-title"><div class="normes-reader-head">'+
  '<h2 id="normes-reader-title"></h2><button type="button" data-close-norm>'+tr('Fermer')+'</button></div>'+
  '<div data-norm-reader-content></div></dialog>';
 const tabs=[...host.querySelectorAll('[data-norm-tab]')];
 const show=name=>{
  for(const tab of tabs)tab.setAttribute('aria-selected',String(tab.dataset.normTab===name));
  for(const panel of host.querySelectorAll('[data-norm-panel]'))panel.hidden=panel.dataset.normPanel!==name;
 };
 for(const tab of tabs)tab.onclick=()=>show(tab.dataset.normTab);
 mountNormesChat(host.querySelector('[data-ares-host]'),translate).then(({available})=>{if(!available&&host.isConnected)show('local');})
  .catch(()=>{if(host.isConnected)show('local');});
 const form=host.querySelector('form[data-norm-form]'),thread=host.querySelector('[data-norm-thread]'),status=form.querySelector('[role=status]');
 const control=form.elements.namedItem('question'),source=form.elements.namedItem('source');
 const reader=host.querySelector('dialog'),readerTitle=reader.querySelector('h2');
 const readerContent=reader.querySelector('[data-norm-reader-content]');
 const documents=new Map(catalogue.map(document=>[document.id,document]));
 let previous='',busy=false;
 reader.querySelector('[data-close-norm]').onclick=()=>reader.close();
 thread.onclick=async event=>{
  const button=event.target.closest('[data-norm-article]');
  if(!button)return;
  const document=documents.get(button.dataset.normDocument);
  if(!document)return;
  readerTitle.textContent=document.reference;
  readerContent.textContent=translate('Chargement du texte…');
  if(!reader.open)reader.showModal();
  try{
   const rows=await readDocument(document);
   if(!reader.open||!host.isConnected)return;
   const article=normArticle(rows.map(row=>row.passage),Number(button.dataset.normArticle));
   if(!article)throw Error(translate('Texte indisponible'));
   readerTitle.textContent=document.reference+(article.chapter?' · '+article.chapter:'');
   readerContent.innerHTML=(document.ocr?'<p class="muted">'+tr('Texte reconnu par OCR. Les tableaux et les formules peuvent être incomplets.')+'</p>':'')+
    article.pages.map(({number,paragraphs})=>'<section><h3>'+tr('Page PDF')+' '+number+'</h3>'+
     paragraphs.map(paragraph=>'<p>'+esc(paragraph)+'</p>').join('')+'</section>').join('');
  }catch(error){readerContent.textContent=error.message;}
 };

 function add(question,html){
  thread.insertAdjacentHTML('beforeend','<article><h3>'+esc(question)+'</h3>'+html+'</article>');
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  const question=control.value.trim();
  if(!question||busy)return;
  busy=true;form.querySelector('button').disabled=true;status.textContent=translate('Recherche en cours…');
  try{
   const chosen=source.value?ready.filter(doc=>doc.id===source.value):ready;
   const loaded=await Promise.allSettled(chosen.map(readDocument));
   if(!host.isConnected)return;
   const records=loaded.flatMap(result=>result.status==='fulfilled'?result.value:[]);
   if(!records.length)throw Error(translate('Index indisponible.'));
   const hits=searchNorms(question,records,{previous});
   if(hits.length){
    add(question,'<p>'+tr('Passages retrouvés')+'</p>'+hits.map(({document,passage})=>
     '<section class="normes-source"><h4>'+esc(document.reference)+(passage.chapter?' · '+esc(passage.chapter):' · '+tr('Chapitre non identifié'))+
     ' · '+tr('Page PDF')+' '+passage.page+'</h4><blockquote>'+esc(passageExcerpt(passage.text,question))+'</blockquote>'+
     '<button type="button" data-norm-document="'+esc(document.id)+'" data-norm-article="'+passage.index+'">'+
     tr(/^(?:\d+(?:\.\d+)*|Annexe [A-Z])(?:\s|$)/.test(passage.chapter)?'Lire l’article':'Lire le texte de la page')+'</button>'+
     (document.ocr?'<small>'+tr('Texte reconnu par OCR. Vérifier la citation dans le document original.')+'</small>':'')+'</section>').join(''));
    previous=question;
   }else add(question,'<p>'+tr('Aucun passage suffisamment pertinent. Précisez le sujet, la référence ou le chapitre recherché.')+'</p>');
   status.textContent=loaded.some(result=>result.status==='rejected')?translate('Certains documents étaient indisponibles pendant la recherche.'):'';
   control.value='';control.focus();
  }catch(error){status.textContent=error.message;}
  finally{busy=false;form.querySelector('button').disabled=false;}
 };
}
