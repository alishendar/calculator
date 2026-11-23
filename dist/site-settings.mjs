export function mountSiteSettings({button,cards,layout,layoutKey,translate,project,saveProject,refresh}){
 const read=key=>localStorage.getItem(key);
 button.onclick=()=>{
  const dialog=document.createElement('dialog');
  dialog.className='site-settings';
  dialog.setAttribute('aria-label','Réglages du site');
  const current=project(),prefs=current?.preferences??{};
  let hidden=new Set();
  try{hidden=new Set(JSON.parse(read('sottas-hidden-tools')||'[]'));}catch{}
  const catalogue=new Map(cards()),chapters=layout();
  dialog.innerHTML='<form><h2>Réglages du site</h2><div class="form-grid"><label class="field">Langue du site<select name="site"></select></label><label class="field">Langue des rapports<select name="report"></select></label></div>'+
   '<label><input type="checkbox" name="help"> Afficher les aides à la saisie</label><fieldset><legend>Outils visibles à l’accueil</legend><p>Fais glisser les cartes pour les déplacer. Tu peux aussi choisir leur chapitre et les déplacer à gauche ou à droite.</p><div class="row"><label class="field">Nom du nouveau chapitre<input name="newChapter" maxlength="80"></label><button type="button" data-add-home-chapter>Nouveau chapitre</button></div><div class="site-tool-settings"></div><p data-home-layout-status role="status"></p></fieldset>'+
   (current?'<fieldset><legend>Présentation du projet actif</legend><div class="form-grid"><label class="field">Entreprise<input name="company" maxlength="250"></label><label class="field">Précision des résultats<select name="digits"></select></label><label class="field">Unité de longueur<select name="unit"></select></label><label class="field">Couleur générale<input name="accent" type="color"></label><label class="field">Logo de l’entreprise<input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label></div><label><input type="checkbox" name="removeLogo"> Retirer le logo actuel</label></fieldset>':'')+
   '<div class="row"><button class="primary">Appliquer</button><button type="button" data-close>Fermer</button></div><p role="status"></p></form>';
  const form=dialog.querySelector('form'),fields=form.elements;
  const choices=(field,items,value)=>{for(const [id,name] of items)fields[field].add(new Option(name,id));fields[field].value=value;};
  const languages=[['fr','Français'],['de','Deutsch'],['es','Español'],['en','English']];
  choices('site',languages,window.sottasLanguage);
  choices('report',[['','Identique au site'],...languages],read('sottas-report-language')??'');
  fields.help.checked=read('sottas-field-help')!=='off';
  const editor=dialog.querySelector('.site-tool-settings'),layoutStatus=dialog.querySelector('[data-home-layout-status]');
  const chapterName=chapter=>chapter.custom?chapter.title:translate(chapter.title);
  let dragging=null;
  function findCard(key){return [...editor.querySelectorAll('[data-tool-editor]')].find(card=>card.dataset.toolEditor===key);}
  function move(key,to,index){
   const from=chapters.find(chapter=>chapter.tools.includes(key));
   if(!from||!to)return;
   const old=from.tools.indexOf(key);
   if(from===to&&old<index)index--;
   from.tools.splice(old,1);
   to.tools.splice(Math.max(0,Math.min(index,to.tools.length)),0,key);
   drawChapters();findCard(key)?.focus();
   layoutStatus.textContent=catalogue.get(key).name+' déplacé dans '+chapterName(to)+'.';
  }
  function drawChapters(){
   editor.replaceChildren();
   for(const chapter of chapters){
    const section=document.createElement('section'),title=document.createElement('h3'),grid=document.createElement('div');
    section.dataset.homeChapter=chapter.id;title.className='section-title';title.textContent=chapterName(chapter);
    grid.className='grid'+(chapter.id==='calcul'?' home-calculations':'');
    for(const [index,key] of chapter.tools.entries()){
     const item=catalogue.get(key);
     if(!item)continue;
     const card=document.createElement('div'),controls=document.createElement('div'),visible=document.createElement('label');
     card.className='site-tool-editor';card.dataset.toolEditor=key;card.draggable=true;card.tabIndex=-1;
     card.toggleAttribute('data-tool-hidden',hidden.has(key));card.innerHTML=item.markup;
     controls.className='site-tool-controls';
     const checkbox=document.createElement('input');
     checkbox.type='checkbox';checkbox.checked=!hidden.has(key);checkbox.setAttribute('aria-label','Afficher '+item.name);
     checkbox.onchange=()=>{
      if(checkbox.checked)hidden.delete(key);else hidden.add(key);
      card.toggleAttribute('data-tool-hidden',!checkbox.checked);
     };
     visible.append(checkbox,' Visible');controls.append(visible);
     const arrow=(label,text,target,disabled)=>{
      const button=document.createElement('button');
      button.type='button';button.className='compact';button.textContent=text;button.disabled=disabled;
      button.setAttribute('aria-label',label+' '+item.name);button.onclick=()=>move(key,chapter,target);
      return button;
     };
     controls.append(arrow('Déplacer à gauche','←',index-1,index===0),arrow('Déplacer à droite','→',index+2,index===chapter.tools.length-1));
     const select=document.createElement('select');
     select.setAttribute('aria-label','Chapitre de '+item.name);
     chapters.forEach(dest=>select.add(new Option(chapterName(dest),dest.id,false,dest===chapter)));
     select.onchange=()=>{const dest=chapters.find(c=>c.id===select.value);if(dest)move(key,dest,dest.tools.length);};
     controls.append(select);card.append(controls);grid.append(card);
    }
    if(!chapter.tools.length){const hint=document.createElement('p');hint.className='muted';hint.textContent='Dépose une carte ici.';grid.append(hint);}
    section.append(title,grid);editor.append(section);
   }
  }
  const clearDrop=()=>editor.querySelectorAll('[data-home-drop-active]').forEach(node=>node.removeAttribute('data-home-drop-active'));
  editor.ondragstart=event=>{
   const card=event.target.closest('[data-tool-editor]');
   if(!card||event.target.closest('.site-tool-controls')){event.preventDefault();return;}
   dragging=card.dataset.toolEditor;event.dataTransfer.setData('text/plain',dragging);event.dataTransfer.effectAllowed='move';
  };
  editor.ondragend=()=>{dragging=null;clearDrop();};
  editor.ondragover=event=>{
   const target=event.target.closest('[data-tool-editor],[data-home-chapter]');
   if(!dragging||!target)return;
   event.preventDefault();event.dataTransfer.dropEffect='move';
   clearDrop();target.setAttribute('data-home-drop-active','');
  };
  editor.ondrop=event=>{
   if(!dragging)return;
   const section=event.target.closest('[data-home-chapter]'),card=event.target.closest('[data-tool-editor]');
   const to=chapters.find(chapter=>chapter.id===section?.dataset.homeChapter);
   if(!to)return;
   event.preventDefault();clearDrop();
   const key=dragging;dragging=null;
   const bounds=card?.getBoundingClientRect();
   if(card?.dataset.toolEditor!==key)
    move(key,to,card?to.tools.indexOf(card.dataset.toolEditor)+Number(event.clientX>bounds.left+bounds.width/2):to.tools.length);
  };
  const createChapter=()=>{
   const title=fields.newChapter.value.trim();
   if(!title){fields.newChapter.focus();return;}
   if(chapters.some(chapter=>chapterName(chapter).toLocaleLowerCase()===title.toLocaleLowerCase())){
    layoutStatus.textContent='Ce chapitre existe déjà.';return;
   }
   chapters.push({id:'custom-'+crypto.randomUUID(),title,custom:true,tools:[]});
   fields.newChapter.value='';drawChapters();editor.lastElementChild.scrollIntoView({block:'nearest'});
   layoutStatus.textContent='Chapitre « '+title+' » ajouté.';
  };
  dialog.querySelector('[data-add-home-chapter]').onclick=createChapter;
  fields.newChapter.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();createChapter();}};
  drawChapters();
  if(current){
   fields.company.value=prefs.company??'';
   fields.accent.value=prefs.accent??'#bc1327';
   choices('digits',[2,3,4].map(n=>[n,n+' décimales']),String(prefs.digits??3));
   choices('unit',[['','Unités existantes'],['mm','Millimètres'],['cm','Centimètres'],['m','Mètres']],prefs.lengthUnit??'');
  }
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  form.onsubmit=async event=>{
   event.preventDefault();
   const data=new FormData(form),submit=form.querySelector('.primary');
   submit.disabled=true;
   try{
    if(current){
     let logo=data.has('removeLogo')?'':prefs.logo;
     const file=data.get('logo');
     if(file.size){
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw Error('Choisis un logo PNG, JPEG ou WebP de 5 Mo maximum.');
      logo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Lecture du logo impossible.'));reader.readAsDataURL(file);});
     }
     if(!dialog.open)return;
     if(!saveProject(current.id,{...prefs,logo,company:data.get('company').trim(),digits:Number(data.get('digits')),lengthUnit:data.get('unit'),accent:data.get('accent')}))throw Error('Impossible d’enregistrer les réglages du projet.');
    }
    localStorage.setItem('sottas-hidden-tools',JSON.stringify([...hidden]));
    localStorage.setItem(layoutKey,JSON.stringify(chapters));
    localStorage.setItem('sottas-language',data.get('site'));
    localStorage.setItem('sottas-report-language',data.get('report'));
    localStorage.setItem('sottas-field-help',data.has('help')?'on':'off');
    dialog.close();refresh(data.get('site'));
   }catch(error){form.querySelector('[role=status]').textContent=error.message;}
   finally{submit.disabled=false;}
  };
  document.body.append(dialog);dialog.showModal();
 };
}
