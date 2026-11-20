const selector='input[type="file"]';
const controls=new WeakMap();
const inputFor=new WeakMap();
const aliases={'image/jpg':'image/jpeg','image/pjpeg':'image/jpeg','application/x-pdf':'application/pdf'};
const extensions={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','application/pdf':'pdf','application/json':'json','image/vnd.dxf':'dxf','application/dxf':'dxf'};
const messages={
 fr:['Coller depuis le presse-papiers','Utilisez Ctrl+V ou ⌘V sur ce bouton.','Aucun fichier compatible dans le presse-papiers.'],
 de:['Aus Zwischenablage einfügen','Strg+V oder ⌘V auf dieser Schaltfläche verwenden.','Keine passende Datei in der Zwischenablage.'],
 es:['Pegar del portapapeles','Utiliza Ctrl+V o ⌘V en este botón.','No hay ningún archivo compatible en el portapapeles.'],
 en:['Paste from clipboard','Use Ctrl+V or ⌘V on this button.','No compatible file on the clipboard.'],
 it:['Incolla dagli appunti','Usa Ctrl+V o ⌘V su questo pulsante.','Nessun file compatibile negli appunti.']
};
const words=()=>messages[document.documentElement.lang.toLowerCase().split('-')[0]]??messages.fr;
const mime=value=>aliases[value.toLowerCase()]??value.toLowerCase();

export function acceptsFile(accept,file){
 const types=accept.split(',').map(value=>value.trim().toLowerCase()).filter(Boolean);
 const type=mime(file.type??''),name=(file.name??'').toLowerCase();
 return !types.length||types.some(spec=>spec.startsWith('.')?(name.endsWith(spec)||(!name&&type&&'.'+extensions[type]===spec)):
  spec.endsWith('/*')?type.startsWith(spec.slice(0,-1)):type===mime(spec));
}
function compatible(input,files){
 return files.filter(file=>acceptsFile(input.accept,file)).slice(0,input.multiple?files.length:1);
}
function send(input,files){
 if(!input.isConnected||input.disabled||!files.length)return false;
 const transfer=new DataTransfer();
 files.forEach(file=>transfer.items.add(file));
 input.files=transfer.files;
 input.dispatchEvent(new Event('input',{bubbles:true}));
 input.dispatchEvent(new Event('change',{bubbles:true}));
 return true;
}
function show(control,message){
 if(control?.status.isConnected)control.status.textContent=message;
}
function refreshControl(control){
 const [label,hint]=words();
 // Écrire seulement si le texte change : sinon les observateurs de traduction se relancent sans fin.
 if(control.button.textContent!==label)control.button.textContent=label;
 if(control.button.title!==hint)control.button.title=hint;
}
function visible(element){
 return Boolean(element?.getClientRects().length&&!element.closest('[hidden]'));
}
function install(input){
 if(controls.has(input))return;
 const label=[...input.labels??[]].find(el=>visible(el))??input.closest('label');
 const anchor=label??input;
 const wrapper=document.createElement('span');
 wrapper.className='clipboard-import';
 const button=document.createElement('button');
 button.type='button';
 const status=document.createElement('span');
 status.setAttribute('role','status');
 wrapper.append(button,status);
 anchor.insertAdjacentElement('afterend',wrapper);
 const control={wrapper,button,status};
 controls.set(input,control);
 inputFor.set(button,input);
 refreshControl(control);
 input.addEventListener('change',()=>show(control,''));
 button.onclick=async()=>{
  if(!navigator.clipboard?.read){show(control,words()[1]);return;}
  try{
   const clipboard=await navigator.clipboard.read();
   const files=[];
   for(const item of clipboard){
    const type=item.types.find(value=>{
     const ext=extensions[mime(value)];
     return Boolean(ext&&acceptsFile(input.accept,{type:value,name:'clipboard.'+ext}));
    });
    if(!type)continue;
    const blob=await item.getType(type);
    files.push(new File([blob],'clipboard.'+extensions[mime(type)],{type:mime(type)}));
    if(!input.multiple)break;
   }
   if(!send(input,files))show(control,words()[2]);
  }catch{show(control,words()[1]);}
 };
}
function mount(){
 const style=document.createElement('style');
 style.textContent='.clipboard-import{display:flex;flex-wrap:wrap;align-items:center;gap:.35rem .65rem;margin:.3rem 0 .5rem}.clipboard-import button{font-size:.85rem;padding:.3rem .55rem}.clipboard-import [role=status]:empty{display:none}.clipboard-import [role=status]{font-size:.85rem}@media print{.clipboard-import{display:none!important}}';
 document.head.append(style);
 document.querySelectorAll(selector).forEach(install);
 const observer=new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='attributes'){
    document.querySelectorAll(selector).forEach(input=>{const control=controls.get(input);if(control)refreshControl(control);});
    continue;
   }
   for(const node of record.addedNodes)if(node.nodeType===1){
    if(node.matches(selector))install(node);
    node.querySelectorAll(selector).forEach(install);
   }
  }
 });
 observer.observe(document.body,{childList:true,subtree:true});
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('sottas-locale-change',()=>{
  document.querySelectorAll(selector).forEach(input=>{const control=controls.get(input);if(control)refreshControl(control);});
 });
 document.addEventListener('paste',event=>{
  const data=event.clipboardData;
  if(!data)return;
  const files=[...data.files];
  if(!files.length)for(const item of data.items)if(item.kind==='file'){
   const file=item.getAsFile();
   if(file)files.push(file);
  }
  if(!files.length)return;
  const target=event.target;
  let input=inputFor.get(target)??(target.matches?.(selector)?target:null)??target.closest?.('label')?.control;
  if(!input?.matches?.(selector)){
   if(target.closest?.('textarea,input,[contenteditable]:not([contenteditable="false"])'))return;
   const dialog=target.closest?.('dialog[open]')??[...document.querySelectorAll('dialog[open]')].at(-1);
   const candidates=[...(dialog??document).querySelectorAll(selector)].filter(el=>
    !el.disabled&&visible(controls.get(el)?.wrapper)&&compatible(el,files).length);
   if(candidates.length!==1)return;
   [input]=candidates;
  }
  const matching=compatible(input,files);
  if(!matching.length){show(controls.get(input),words()[2]);return;}
  if(send(input,matching))event.preventDefault();
 });
}
if(globalThis.document){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
 else mount();
}
