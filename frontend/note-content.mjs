import {noteFontFamilies,noteFontSizes} from './note-format.mjs';
import {esc} from './facade-report.mjs';

const allowed=new Set('P BR DIV SPAN OL UL LI B STRONG I EM U TABLE THEAD TBODY TR TD TH INPUT FONT S STRIKE SUB SUP BLOCKQUOTE MARK'.split(' '));
const color=/^(#[0-9a-f]{3,8}|rgba?\([0-9., %]+\)|[a-z]+)$/i;
const simpleStyles={
 color:value=>color.test(value),
 backgroundColor:value=>color.test(value),
 fontFamily:value=>noteFontFamilies.includes(value.replace(/^['"]|['"]$/g,'')),
 fontWeight:value=>/^(normal|bold|[1-9]00)$/.test(value),
 fontStyle:value=>/^(normal|italic|oblique)$/.test(value),
 textDecorationLine:value=>/^(underline|line-through|underline line-through|line-through underline)$/.test(value),
 textDecoration:value=>/^(underline|line-through|underline line-through|line-through underline)$/.test(value),
 textAlign:value=>/^(left|right|center|justify|start|end)$/.test(value),
 marginLeft:value=>/^\d+(\.\d+)?px$/.test(value)&&parseFloat(value)<=320,
 verticalAlign:value=>/^(sub|super)$/.test(value)
};
export function cleanNoteHtml(value){
 const root=document.createElement('template');root.innerHTML=value;
 for(const el of root.content.querySelectorAll('*')){
  const isCheck=el.tagName==='INPUT'&&el.getAttribute('type')==='checkbox';
  if(el.tagName==='INPUT'&&!isCheck){el.remove();continue;}
  if(!allowed.has(el.tagName)){el.replaceWith(...el.childNodes);continue;}
  const checked=isCheck&&el.hasAttribute('checked');
  const size=Number(el.dataset?.noteSize);
  const styles=Object.entries(simpleStyles).flatMap(([key,valid])=>valid(el.style?.[key]??'')?[[key,el.style[key]]]:[]);
  for(const attr of [...el.attributes])el.removeAttribute(attr.name);
  if(isCheck){el.setAttribute('type','checkbox');el.toggleAttribute('checked',checked);continue;}
  for(const [key,value] of styles)el.style[key]=value;
  if(noteFontSizes.includes(size)){
   el.dataset.noteSize=size;
   el.style.fontSize='calc(var(--note-point, 1.512px) * '+size+')';
  }
 }
 return root.innerHTML;
}
export function hasNoteContent(html){
 const root=document.createElement('template');root.innerHTML=html;
 return Boolean(root.content.textContent.replace(/[\u200b\ufeff]/g,'').trim()||root.content.querySelector('table,input[type="checkbox"]'));
}
export const labelHtml=label=>label.html===undefined?esc(label.text).replace(/\r?\n/g,'<br>'):cleanNoteHtml(label.html);
export const noteTextStyles='.sketch-label sub,.sketch-label sup{font-size:.76em}.sketch-label table{width:100%;border-collapse:collapse;table-layout:fixed}.sketch-label :is(td,th){border:1px solid #9aafb7;padding:.18em}.sketch-label :is(ul,ol){margin:.15em 0;padding-inline-start:1.45em}.sketch-label li{margin:0}.sketch-label ul{list-style:disc}.sketch-label ol{list-style:decimal}.sketch-label input[type=checkbox]{width:1em;height:1em;vertical-align:middle;margin:0 .25em 0 0}';

