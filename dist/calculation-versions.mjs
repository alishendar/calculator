const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
function snapshot(record){
 const copy=structuredClone(record);
 delete copy.calculationVersion;
 return copy;
}

export function calculationVersionNumber(record){
 return (record?.calculationVersion?.previous?.length??0)+1;
}

export function calculationRevisionRows(record){
 const version=record.calculationVersion??{};
 return [...(version.previous??[]),version].map((item,i)=>[
  'V'+(i+1),item.date??record.definedAt??record.date??'',item.notes||(i?'Nouvelle version':'Émission initiale')
 ]);
}

export function bindCalculationVersions(host,{read,write,refresh,busy=()=>false,container=host.querySelector('[data-calculation-versions]')}){
 const record=read();
 if(!container||!record)return;
 const version=calculationVersionNumber(record);
 container.innerHTML='<div class="row"><strong>Version V'+version+'</strong><button type="button" class="compact" data-new-calculation-version>Nouvelle version</button></div>';
 const button=container.querySelector('button');
 button.onclick=event=>{
  event.stopPropagation();
  if(busy()||!read())return;
  const current=read(),history=current.calculationVersion?.previous??[];
  const dialog=document.createElement('dialog');
  dialog.innerHTML='<form method="dialog"><h2>Créer la version V'+(version+1)+'</h2>'+
   '<label class="field">Reprendre les données de<select name="base"><option value="current">Version actuelle · V'+version+'</option>'+
   history.map((item,i)=>'<option value="'+i+'">V'+(i+1)+' · '+esc(item.date??'')+(item.notes?' · '+esc(item.notes):'')+'</option>').join('')+
   '</select></label><label class="field">Modifications prévues<textarea name="notes" rows="3"></textarea></label>'+
   '<div class="row"><button value="cancel">Annuler</button><button class="primary" value="create">Créer la version</button></div></form>';
  host.append(dialog);
  dialog.querySelector('form').addEventListener('submit',event=>event.stopPropagation());
  dialog.addEventListener('close',async()=>{
   try{
    if(dialog.returnValue!=='create'||read()!==current)return;
    const base=dialog.querySelector('[name=base]').value;
    const data=base==='current'?snapshot(current):snapshot(history[Number(base)].data);
    const meta=current.calculationVersion??{};
    data.calculationVersion={date:today(),notes:dialog.querySelector('[name=notes]').value.trim(),
     previous:[...history,{date:meta.date??current.definedAt??current.date??'',notes:meta.notes??'',data:snapshot(current)}]};
    if(await write(data)!==false)refresh();
   }catch(error){
    const status=host.querySelector('[role=status]');
    if(status)status.textContent=error.message||'Création de version impossible.';
   }finally{dialog.remove();}
  },{once:true});
  dialog.showModal();
 };
}
