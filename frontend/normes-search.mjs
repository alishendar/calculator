const stop=new Set('est sont quel quelle quelles quels dans pour selon avec sans une des les aux sur que qui par pas comment doit peut peux faire trouve cette ce de du la le en un et au il se si on sa ses son quoi quelle quelle quel quelle the what which how can are and for with from this der die das den dem und fur wie ist sind was welche selon quelle chapitre norme'.split(' '));
export const normalizeNormText=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const words=value=>normalizeNormText(value).match(/[a-z0-9]+/g)??[];
const root=token=>token.length>5?token.replace(/(?:ements?|ations?|ages?|ees?|es|s)$/,''):token;
const synonyms=[
 ['vent','pression','depression','succion','wind'],
 ['neige','snow','schnee'],
 ['garde','corps','balustrade','gelander','railing','parapet'],
 ['verre','vitrage','glass','glas'],
 ['cisaillement','tranchant','shear','querkraft'],
 ['bois','holzb','timber'],
 ['aluminium','aluminum'],
 ['assemblage','fixation','ancrage','connection','anchor'],
 ['fleche','deplacement','deformation','flache','deflection'],
 ['elastique','elasticite','elastic'],
 ['epaisseur','thickness','dicke'],
 ['charge','action','load','last']
].map(group=>group.map(root));
const queryTerms=query=>[...new Set(words(query).filter(w=>!stop.has(w)&&(w.length>=3||/^[a-z][0-9]$/.test(w))).map(root))];
const chapterQuery=query=>normalizeNormText(query).match(/(?:chapitre|section|article|§)\s*(\d+(?:\.\d+)*|annexe\s+[a-z])/i)?.[1];
const tokensFor=value=>new Set(words(value).map(root));

export function searchNorms(question,records,{previous='',limit=3}={}){
 const normalized=normalizeNormText(question);
 const exact=queryTerms(question);
 const chapter=chapterQuery(question);
 const ref=normalized.match(/\b(sia\s*\d+(?:\s*[/-]\s*\d+)?|(?:sn\s+)?en\s*\d+(?:[-/]\d+)*)\b/)?.[0].replace(/[\s/-]/g,'');
 const context=exact.length<3?queryTerms(previous).filter(term=>!exact.includes(term)):[];
 const terms=[...exact,...context];
 if(!terms.length&&!chapter)return [];
 const indexed=records.map(({document,passage})=>({
  document,passage,text:tokensFor(passage.text),title:tokensFor(document.reference+' '+document.title+' '+passage.chapter),
  chapter:normalizeNormText(passage.chapter)
 }));
 const rarity=new Map(terms.map(term=>[term,1+Math.log((indexed.length+1)/(1+indexed.filter(hit=>hit.text.has(term)||hit.title.has(term)).length))]));
 const scores=indexed.flatMap(hit=>{
  if(ref&&!normalizeNormText(hit.document.reference).replace(/[\s/-]/g,'').includes(ref))return [];
  const chapterMatch=chapter&&new RegExp('^'+chapter.replaceAll('.','\\.')+'(?=\\s|\\.|$)').test(hit.chapter);
  if(chapter&&!chapterMatch)return [];
  let score=chapterMatch?8:0,matches=0;
  for(const term of terms){
   const primary=exact.includes(term);
   const alternatives=synonyms.find(group=>group.includes(term))??[];
   const direct=hit.text.has(term)||hit.title.has(term);
   if(direct&&primary)matches++;
   const raw=(hit.text.has(term)?1.35:0)+(hit.title.has(term)?1.4:0)+
    (!direct&&alternatives.some(t=>hit.text.has(t)||hit.title.has(t))?.25:0);
   score+=raw*rarity.get(term)*(primary?1:.35);
  }
  if(!chapterMatch&&matches<Math.min(2,exact.length))return [];
  if(hit.document.kind==='norme')score+=.5;
  if(hit.passage.chapter)score+=.35;
  return [{...hit,score}];
 }).sort((a,b)=>b.score-a.score);
 const unique=new Set();
 return scores.filter(hit=>{
  const key=hit.document.id+'|'+hit.passage.page;
  if(unique.has(key))return false;
  unique.add(key);return true;
 }).slice(0,limit).map(({document,passage})=>({document,passage}));
}

export function passageExcerpt(text,question,limit=360){
 if(text.length<=limit)return text;
 const tokens=queryTerms(question);
 const normalized=normalizeNormText(text);
 let bestOffset=0,best=-1;
 for(let offset=0;offset<text.length;offset+=55){
  const slice=normalized.slice(offset,offset+limit);
  const score=tokens.filter(token=>slice.includes(token)).length;
  if(score>best){best=score;bestOffset=offset;}
 }
 const start=bestOffset?Math.max(0,text.lastIndexOf(' ',bestOffset))+1:0;
 const stop=start+limit<text.length?text.lastIndexOf(' ',start+limit):text.length;
 return (start?'… ':'')+text.slice(start,Math.max(start+1,stop))+(stop<text.length?' …':'');
}

export function normArticle(passages,index){
 const match=passages[index];
 if(!match)return null;
 const section=value=>normalizeNormText(value).match(/^(\d+(?:\.\d+)*|annexe [a-z])(?=\s|$)/)?.[1];
 const selected=section(match.chapter);
 const belongs=passage=>{
  if(!selected)return passage.page===match.page;
  const code=section(passage.chapter);
  return code===selected||Boolean(code?.startsWith(selected+'.'));
 };
 let first=index,last=index;
 while(first>0&&belongs(passages[first-1]))first--;
 while(last+1<passages.length&&belongs(passages[last+1]))last++;
 const pages=[];
 for(const {page,text} of passages.slice(first,last+1)){
  if(pages.at(-1)?.number!==page)pages.push({number:page,paragraphs:[]});
  pages.at(-1).paragraphs.push(text);
 }
 return {chapter:selected?match.chapter:'',pages};
}
