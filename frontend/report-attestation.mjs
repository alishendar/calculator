import {attestationCheckbox} from './plausibility.mjs';

export function gatePrintButtons(selectors){
 const dialog=document.createElement('dialog');
 dialog.style.maxWidth='min(580px,90vw)';
 dialog.innerHTML='<form method="dialog"><h2>Contrôle de plausibilité</h2>'+attestationCheckbox()+
  '<button type="submit" value="cancel" formnovalidate>Annuler</button> <button type="submit" value="accepted">Confirmer et ouvrir le rapport</button></form>';
 document.body.append(dialog);
 let target=null,confirmed=false;
 dialog.querySelector('form').addEventListener('submit',event=>{
  if(event.submitter?.value!=='accepted')return;
  event.preventDefault();
  dialog.close();
  confirmed=true;
  try{target?.click();}finally{confirmed=false;}
 });
 document.addEventListener('click',event=>{
  const button=event.target.closest(selectors);
  if(!button||confirmed)return;
  event.preventDefault();
  event.stopImmediatePropagation();
  target=button;
  dialog.querySelector('input').checked=false;
  if(!dialog.open)dialog.showModal();
 },true);
}

