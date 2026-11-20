import {sottasConnectedSection} from './connection-models.js';
import {geometricSection} from './statics.js';

export function connectProjectLibrary({api,getBank,replace,blank,sync}){
 const parentOrigin=location.origin;
 const status=document.createElement('p');
 status.className='muted sottas-profile-save';
 status.setAttribute('role','status');
 document.querySelector('.canvas-head').after(status);
 let ready=false,saving=false,saveAgain=false,scheduled=false,lastSent=null;
 window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==parentOrigin)return;
  const message=event.data;
  if(message?.type==='sottas-profiles-saved'){
   status.textContent=message.error||'Enregistrement automatique effectué.';
   saving=false;
   if(message.error)lastSent=null;
   if(saveAgain){saveAgain=false;saveProfile();}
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
  if(saving){saveAgain=true;return;}
  sync();
  try{
   const profiles=getBank().profiles.map(({id,section})=>{
    if(!section.name.trim())throw Error('Indiquez une référence pour chaque profilé.');
    const geometry=section.zones.length?geometricSection(section.zones,section.materials):null;
    if(geometry?.errors.length)throw Error(section.name+' · '+geometry.errors.join(' '));
    let properties=section.sottasSection&&Object.hasOwn(section.sottasSection,'j')?{j:section.sottasSection.j}:null;
    const mode=section.sottasReportMode??(section.sottasUseConnection?section.connectionModel?.mode:'');
    if(mode){
     const calculated=geometry?sottasConnectedSection({...section,connectionModel:{...section.connectionModel,mode}}):null;
     const r=calculated&&!calculated.issues.length?calculated:{};
     properties={...properties,E:section.mechanics?.E,iy:r.Iy,iz:r.Iz,iyz:r.Iyz,wy:r.Wy,wz:mode==='rate'&&r.eta!==1?null:r.Wz};
     if(['en','mbu'].includes(mode))Object.assign(properties,{iy:null,iz:null,iyz:null,wy:null,wz:null});
    }
    return {id,section,geometry:geometry?{area:geometry.A,mass:geometry.mass}:null,properties};
   });
   const signature=JSON.stringify(profiles.map(({id,section})=>[id,section]));
   if(lastSent===signature)return;
   lastSent=signature;
   saving=true;
   status.textContent='Enregistrement automatique en cours.';
   window.parent.postMessage({type:'sottas-profiles-save',profiles},parentOrigin);
  }catch(error){status.textContent=error.message;}
 };
 const schedule=()=>{
  if(!ready||scheduled)return;
  scheduled=true;
  queueMicrotask(()=>{scheduled=false;saveProfile();});
 };
 document.addEventListener('atelier:save',schedule);
 window.addEventListener('sottas-profile-model-changed',schedule);
 window.parent.postMessage({type:'sottas-profiles-ready'},parentOrigin);
 const main=document.querySelector('main');
 const resize=()=>window.parent.postMessage({type:'sottas-profiles-height',height:Math.ceil(main.getBoundingClientRect().bottom+window.scrollY)+8},parentOrigin);
 new ResizeObserver(resize).observe(main);
}
