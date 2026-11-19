import {searchNorms,passageExcerpt} from './normes-search.mjs';

const port=new URL('./normes-index/',import.meta.url);
const request=async name=>{
 const response=await fetch(new URL(name,port));
 if(!response.ok)throw Error('Index indisponible.');
 return response.json();
};
const cache=new Map();
function readDocument(doc){
 if(!cache.has(doc.id)){
  const task=request(doc.id+'.json').then(passages=>passages.map(passage=>({document:doc,passage}))).catch(error=>{cache.delete(doc.id);throw error;});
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
 host.innerHTML='<div class="normes-grid"><section class="panel normes-chat"><h2>'+tr('Questions sur les normes')+'</h2>'+
  '<p>'+tr('Posez une question pour retrouver des passages dans les documents indexés.')+'</p>'+
  '<div class="normes-thread" data-norm-thread role="log" aria-live="polite"></div>'+
  '<form data-norm-form><label class="field">'+tr('Document à interroger')+'<select name="source"><option value="">'+tr('Tous les documents indexés')+'</option>'+
  ready.map(doc=>'<option value="'+esc(doc.id)+'">'+esc(doc.reference+' · '+doc.title)+'</option>').join('')+'</select></label>'+
  '<label class="field">'+tr('Votre question')+'<input type="text" name="question" maxlength="480" required placeholder="'+tr('Ex. Comment la SIA 261 traite-t-elle les charges de neige ?')+'"></label>'+
  '<button type="submit" class="primary">'+tr('Rechercher')+'</button><p data-norm-status role="status"></p></form></section>'+
  '<aside class="panel"><h2>'+tr('Documents de référence')+'</h2><ul class="list">'+catalogue.map(doc=>'<li><strong>'+
  esc(doc.reference)+'</strong><small>'+esc(doc.title)+'</small><small>'+
  tr(doc.kind==='norme'?'Norme':doc.kind==='fabricant'?'Documentation fabricant':'Guide technique')+' · '+
  (doc.available?(doc.ocr?tr('Texte reconnu par OCR'):tr('Texte indexé')):tr('Texte indisponible'))+'</small></li>').join('')+'</ul></aside></div>';
 const form=host.querySelector('form'),thread=host.querySelector('[data-norm-thread]'),status=form.querySelector('[role=status]');
 const control=form.elements.namedItem('question'),source=form.elements.namedItem('source');
 let previous='',busy=false;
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
     (document.ocr?'<small>'+tr('Texte reconnu par OCR. Vérifier la citation dans le document original.')+'</small>':'')+'</section>').join(''));
    previous=question;
   }else add(question,'<p>'+tr('Aucun passage suffisamment pertinent. Précisez le sujet, la référence ou le chapitre recherché.')+'</p>');
   status.textContent=loaded.some(result=>result.status==='rejected')?translate('Certains documents étaient indisponibles pendant la recherche.'):'';
   control.value='';control.focus();
  }catch(error){status.textContent=error.message;}
  finally{busy=false;form.querySelector('button').disabled=false;}
 };
}
