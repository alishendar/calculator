const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
function snapshot(record){
 const {calculationVersion,...data}=record;
 return structuredClone(data);
}

export function calculationVersionNumber(record){
 return record?.calculationVersion?.number??((record?.calculationVersion?.previous?.length??0)+1);
}

export function calculationRevisions(record){
 const version=record.calculationVersion??{};
 const revisions=(version.previous??[]).map(item=>({...item,date:item.date??'',notes:item.notes??''}));
 revisions.splice(calculationVersionNumber(record)-1,0,{
  data:snapshot(record),date:version.date??record.definedAt??record.date??'',notes:version.notes??''
 });
 return revisions;
}

export function selectCalculationRevision(record,index){
 const revisions=calculationRevisions(record);
 const [selected]=revisions.splice(index,1);
 return {...selected.data,calculationVersion:{number:index+1,date:selected.date,notes:selected.notes,previous:revisions}};
}

export function calculationRevisionRows(record){
 return calculationRevisions(record).map((item,i)=>[
  'V'+(i+1),item.date??'',item.notes||(i?'Nouvelle version':'Émission initiale')
 ]);
}

export function bindCalculationVersions(host,{read,write,refresh,busy=()=>false,container=host.querySelector('[data-calculation-versions]')}){
 const record=read();
 if(!container||!record)return;
 const version=calculationVersionNumber(record);
 container.innerHTML='<div class="row"><strong>Version V'+version+'</strong><button type="button" class="compact" data-new-calculation-version>Nouvelle version</button></div>';
 if(record.calculationVersion?.previous?.length){
  const entries=[...record.calculationVersion.previous];
  entries.splice(version-1,0,record.calculationVersion);
  container.insertAdjacentHTML('beforeend','<details><summary>Historique des versions</summary><ol>'+
   entries.map((entry,i)=>'<li><strong>V'+(i+1)+'</strong>'+[entry.date,entry.notes].filter(Boolean).map(text=>' · '+esc(text)).join('')+'</li>').join('')+'</ol></details>');
 }
 const button=container.querySelector('button');
 button.onclick=event=>{
  event.stopPropagation();
  if(busy()||!read())return;
  const current=read(),history=calculationRevisions(current);
  const dialog=document.createElement('dialog');
  dialog.innerHTML='<form method="dialog"><h2>Créer la version V'+(history.length+1)+'</h2>'+
   '<label class="field">Reprendre les données de<select name="base"><option value="current">Version actuelle · V'+version+'</option>'+
   history.map((item,i)=>i===version-1?'':'<option value="'+i+'">V'+(i+1)+' · '+esc(item.date??'')+(item.notes?' · '+esc(item.notes):'')+'</option>').join('')+
   '</select></label><label class="field">Modifications prévues<textarea name="notes" rows="3"></textarea></label>'+
   '<div class="row"><button value="cancel">Annuler</button><button class="primary" value="create">Créer la version</button></div></form>';
  host.append(dialog);
  dialog.querySelector('form').addEventListener('submit',event=>event.stopPropagation());
  dialog.addEventListener('close',async()=>{
   try{
    if(dialog.returnValue!=='create'||read()!==current)return;
    const base=dialog.querySelector('[name=base]').value;
    const data=base==='current'?snapshot(current):snapshot(history[Number(base)].data);
    data.calculationVersion={date:today(),notes:dialog.querySelector('[name=notes]').value.trim(),previous:history};
    if(await write(data)===false)throw Error('Impossible d’enregistrer la version.');
    refresh();
   }catch(error){
    const status=host.querySelector('[role=status]');
    if(status)status.textContent=error.message||'Création de version impossible.';
   }finally{dialog.remove();}
  },{once:true});
  dialog.showModal();
 };
}

export const revisionSlot=id=>'<div data-record-revisions="'+esc(id)+'"></div>';

export function bindRecordRevisions(host,records,save,refresh){
 for(const container of host.querySelectorAll('[data-record-revisions]')){
  const id=container.dataset.recordRevisions;
  bindCalculationVersions(host,{container,read:()=>records().find(item=>String(item.id)===id),
   write:record=>save(records().map(item=>String(item.id)===id?record:item)),refresh});
 }
}
