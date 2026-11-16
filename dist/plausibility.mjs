const storageKey='sottas-plausibility-v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(storageKey))??{}}catch{return {}}};
const id=c=>JSON.stringify([c.project,c.tool,c.id]);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const pn=value=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:5}).format(value);
export function validationFor(c){
 if(!c)return null;
 const record=read()[id(c)];
 return record?.signature===c.signature?record:null;
}
export function validatedCalculations(project){
 return Object.values(read()).filter(v=>v.project===project).sort((a,b)=>b.date.localeCompare(a.date));
}
export function plausibilityMarkup(c){
 if(!c)return '<p>Un calcul complet est nécessaire avant le contrôle de plausibilité.</p>';
 const saved=validationFor(c);
 return '<h2>Contrôle de plausibilité</h2><p>'+esc(c.label)+'</p><form data-plausibility>'+
  c.questions.map((q,i)=>'<p><label>'+esc(q.label)+'<br><small>'+esc(q.hint)+'</small><br><input required inputmode="decimal" name="q'+i+
   '" value="'+esc(saved?.answers[i]??'')+'"></label></p>').join('')+
  '<p><label><input required type="checkbox" name="review" '+(saved?'checked':'')+'> '+esc(c.review)+'</label></p>'+
  '<button type="submit">Valider le contrôle</button><p role="status">'+(saved?'✓ Contrôle validé. Le rapport peut être imprimé.':
   'Réponds aux trois vérifications pour autoriser l’impression du rapport.')+'</p></form>';
}
export function savePlausibility(c,form){
 if(!c)return 'Relance le calcul avant de valider.';
 const answers=[],errors=[];
 c.questions.forEach((q,i)=>{
  const raw=form.elements.namedItem('q'+i).value.trim();
  const answer=Number(raw.replace(/[\s’']/g,'').replace(',','.'));
  answers.push(raw);
  if(!raw||!Number.isFinite(answer)||!Number.isFinite(q.expected)||Math.abs(answer-q.expected)>q.tolerance)errors.push(i+1);
 });
 if(errors.length)return 'Vérifie les réponses '+errors.join(', ')+' et leurs unités.';
 if(!form.elements.namedItem('review').checked)return 'Confirme la vérification du schéma.';
 const records=read(),{project,tool,label,href,signature}=c;
 records[id(c)]={project,tool,id:c.id,label,href,signature,answers,date:new Date().toISOString()};
 try{localStorage.setItem(storageKey,JSON.stringify(records));}catch{return 'Le contrôle ne peut pas être enregistré dans ce navigateur.';}
 return '';
}
