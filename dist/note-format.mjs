const fonts=['Calibri','Arial','Verdana','Georgia','Times New Roman','Courier New'];
const sizes=[8,9,10,11,12,14,16,18,20,24,28,32,36,48,60,72];
const commands=[
 ['bold','Gras','G'],['italic','Italique','I'],['underline','Souligner','S'],
 ['strikeThrough','Barrer','ab'],['subscript','Indice','x₂'],['superscript','Exposant','x²'],
 ['outdent','Réduire le retrait','←'],['indent','Augmenter le retrait','→']
];
const actions=commands.map(([cmd,name,label])=>'<button type="button" data-note-format="'+cmd+'" aria-label="'+name+'" title="'+name+'">'+label+'</button>').join('');
export const noteFontFamilies=fonts;
export const noteFontSizes=sizes;
const choices=options=>options.map(value=>'<option>'+value+'</option>').join('');
export function formatToolbar(){
 return '<div class="note-tools note-format-tools" role="group" aria-label="Mise en forme du texte">'+
  '<label><span>Police</span><select data-note-command="fontName" aria-label="Police"><option value="">Sélectionner</option>'+choices(fonts)+'</select></label>'+
  '<label><span>Taille</span><select data-note-command="fontSize" aria-label="Taille du texte"><option value="">Pt</option>'+choices(sizes)+'</select></label>'+
  actions+
  '<label>Couleur du texte <input type="color" data-note-command="foreColor" value="#203c50"></label>'+
  '<label>Surlignage <input type="color" data-note-command="hiliteColor" value="#fff079"></label>'+
  '<label>Alignement <select data-note-command="justify" aria-label="Alignement"><option value="">Choisir</option><option value="justifyLeft">À gauche</option><option value="justifyCenter">Centré</option><option value="justifyRight">À droite</option><option value="justifyFull">Justifié</option></select></label>'+
  '<button type="button" data-note-format="removeFormat">Effacer la mise en forme</button></div>';
}
export function formatSelection({type,value}){
 if(type==='fontSize'){
  const css=document.queryCommandState('styleWithCSS');
  document.execCommand('styleWithCSS',false,false);
  try{document.execCommand('fontSize',false,'7');}
  finally{document.execCommand('styleWithCSS',false,css);}
  return;
 }
 if(type==='justify'){document.execCommand(value);return;}
 const css=document.queryCommandState('styleWithCSS');
 document.execCommand('styleWithCSS',false,true);
 try{document.execCommand(type,false,value);}
 finally{document.execCommand('styleWithCSS',false,css);}
}
export function rememberFontSize(box,size){
 if(!sizes.includes(Number(size)))return;
 for(const font of box.querySelectorAll('font[size="7"]')){
  font.removeAttribute('size');
  font.dataset.noteSize=size;
  font.style.fontSize='calc(var(--note-point, 1.512px) * '+size+')';
 }
}

