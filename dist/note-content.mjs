import {esc} from './facade-report.mjs';

const allowed=new Set('P BR DIV SPAN OL UL LI B STRONG I EM U TABLE THEAD TBODY TR TD TH INPUT'.split(' '));
export function cleanNoteHtml(value){
 const root=document.createElement('template');root.innerHTML=value;
 for(const el of root.content.querySelectorAll('*')){
  const isCheck=el.tagName==='INPUT'&&el.getAttribute('type')==='checkbox';
  if(el.tagName==='INPUT'&&!isCheck){el.remove();continue;}
  if(!allowed.has(el.tagName)){el.replaceWith(...el.childNodes);continue;}
  const checked=isCheck&&el.hasAttribute('checked');
  for(const attr of [...el.attributes])el.removeAttribute(attr.name);
  if(isCheck){el.setAttribute('type','checkbox');el.toggleAttribute('checked',checked);}
 }
 return root.innerHTML;
}
export const labelHtml=label=>label.html===undefined?esc(label.text).replace(/\r?\n/g,'<br>'):cleanNoteHtml(label.html);
export const noteTextStyles='.sketch-label table{width:100%;border-collapse:collapse;table-layout:fixed}.sketch-label :is(td,th){border:1px solid #9aafb7;padding:.18em}.sketch-label :is(ul,ol){margin:.15em 0;padding-inline-start:1.45em}.sketch-label li{margin:0}.sketch-label ul{list-style:disc}.sketch-label ol{list-style:decimal}.sketch-label input[type=checkbox]{width:1em;height:1em;vertical-align:middle;margin:0 .25em 0 0}';

