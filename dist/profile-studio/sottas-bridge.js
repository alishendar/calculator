import {connectedSection} from './connection-models.js';
import {geometricSection} from './statics.js';

export function connectProjectLibrary({api,getBank,replace,blank,sync}){
 const parentOrigin=location.origin;
 const status=document.createElement('p');
 status.className='muted';
 status.setAttribute('role','status');
 const saveRow=document.createElement('div');
 saveRow.className='sottas-profile-save';
 saveRow.append(status);
 document.querySelector('.canvas-head').after(saveRow);
 let ready=false,saving=false,pending=false;
 window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==parentOrigin)return;
  const message=event.data;
  if(message?.type==='sottas-profiles-saved'){
   status.textContent=message.error||'Profilé enregistré dans le projet.';
   saving=false;
   if(pending)saveProfile();
   return;
  }
  if(message?.type!=='sottas-profiles-load'||ready)return;
  const profiles=message.profiles.length?message.profiles:[{id:crypto.randomUUID(),section:blank('Profilé 1')}];
  const activeId=profiles.some(p=>p.id===message.activeId)?message.activeId:profiles[0].id;
  try{
   replace({...getBank(),profiles,activeId});
   ready=true;
  }catch(error){status.textContent=error.message;}
 });
 function saveProfile(){
  if(!ready)return;
  if(saving){pending=true;return;}
  pending=false;
  sync();
  try{
   const profiles=getBank().profiles.map(({id,section})=>{
    if(!section.name.trim())throw Error('Indiquez une référence pour chaque profilé.');
    const geometry=section.zones.length?geometricSection(section.zones,section.materials):null;
    if(geometry?.errors.length)throw Error(section.name+' · '+geometry.errors.join(' '));
    let properties=section.sottasSection&&Object.hasOwn(section.sottasSection,'j')?{j:section.sottasSection.j}:null;
    const mode=section.sottasReportMode??(section.sottasUseConnection?section.connectionModel?.mode:'');
    if(mode){
     if(!geometry)throw Error(section.name+' · importez ou dessinez une section.');
     const r=connectedSection({...section,connectionModel:{...section.connectionModel,mode}});
     if(r.issues.length)throw Error(section.name+' · '+r.issues.join(' '));
     properties={...properties,E:section.mechanics?.E,iy:r.Iy,iz:r.Iz,iyz:r.Iyz,wy:mode==='rate'&&r.eta!==1?null:r.Wy,wz:mode==='rate'&&r.eta!==1?null:r.Wz};
     if(['en','mbu'].includes(mode))Object.assign(properties,{iy:null,iz:null,iyz:null,wy:null,wz:null});
    }
    return {id,section,geometry:geometry?{area:geometry.A,mass:geometry.mass}:null,properties};
   });
   saving=true;
   status.textContent='Enregistrement…';
   window.parent.postMessage({type:'sottas-profiles-save',profiles},parentOrigin);
  }catch(error){status.textContent='Modification à corriger · '+error.message;}
 }
 document.addEventListener('atelier:save',saveProfile);
 window.parent.postMessage({type:'sottas-profiles-ready'},parentOrigin);
 const main=document.querySelector('main');
 const resize=()=>window.parent.postMessage({type:'sottas-profiles-height',height:Math.ceil(main.getBoundingClientRect().bottom+window.scrollY)+8},parentOrigin);
 new ResizeObserver(resize).observe(main);
}
