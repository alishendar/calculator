const helpByKey={
 number:'Indique la référence utilisée dans le dossier ou sur les plans. Elle sert à retrouver cette fiche dans les autres outils.',
 revision:'Reprends l’indice du document ou du jeu de données utilisé pour ce calcul.',
 author:'Indique le nom de la personne qui prépare ou vérifie la fiche.',
 source:'Indique le document, la norme, la fiche fabricant ou le relevé utilisé. Précise la page ou la référence si elle est connue.',
 notes:'Note les hypothèses, les limites d’utilisation et les informations utiles à la relecture du calcul.',
 project:'Choisis le projet auquel s’appliquent les fiches, calculs et documents affichés.',
 language:'Sélectionne la langue de l’interface.',
 lengthunit:'Choisis l’unité d’affichage et de saisie des longueurs du projet. Vérifie l’unité indiquée à côté de chaque champ.',
 zone:'Associe la fiche à la zone du bâtiment ou à la zone d’action indiquée sur le plan.',
 orientation:'Choisis l’orientation de la façade ou de l’élément telle qu’elle figure sur le plan. Pour une action directionnelle, conserve le même repère.',
 facadeorientation:'Reprends l’orientation de la façade sur le plan orienté du projet.',
 family:'Choisis la famille de l’action : permanente ou variable, puis la nature correspondant au cas étudié.',
 siacategory:'Indique la catégorie d’usage ou d’action pertinente pour le calcul des coefficients de combinaison.',
 value:'Entre la valeur caractéristique de l’action dans l’unité choisie. Utilise le signe correspondant à la convention de l’outil et au sens de l’effort.',
 unit:'Choisis l’unité de la valeur saisie. Distingue les charges surfaciques (kN/m²), linéiques (kN/m) et concentrées (kN).',
 h0:'Entre l’altitude de référence utilisée pour l’action de neige, dans l’unité indiquée.',
 state:'Choisis ELU pour les vérifications de résistance ou de stabilité, ou ELS pour les vérifications en service.',
 element:'Sélectionne la fiche d’élément du projet dont tu veux reprendre la géométrie ou les propriétés.',
 elementid:'Sélectionne la fiche d’élément du projet dont les dimensions seront reprises.',
 profile:'Choisis le profilé du projet ou du catalogue correspondant à la section mise en œuvre. Vérifie sa nuance et son axe de travail.',
 secondary:'Choisis le profilé secondaire qui correspond à la géométrie de l’élément.',
 fill:'Choisis la fiche de remplissage réellement utilisée dans cette baie ou cet élément.',
 material:'Sélectionne la matière effectivement mise en œuvre et complète la nuance lorsqu’elle est demandée.',
 etagrade:'Reprends la nuance exacte de la plaque dans le certificat matière. Elle sert à filtrer les lignes compatibles de l’ETA.',
 thickness:'Indique l’épaisseur de la pièce dans l’unité affichée. Pour une tôle d’assemblage, utilise l’épaisseur métallique hors revêtement lorsque le champ le précise.',
 width:'Mesure la largeur entre les repères indiqués sur le dessin. Pour une largeur tributaire, utilise la portion de surface reprise par la pièce.',
 height:'Mesure la hauteur de l’élément dans l’unité affichée. Pour un volume, c’est la différence entre ses niveaux inférieur et supérieur.',
 area:'Entre l’aire de section du profil dans l’unité du champ. Reprends la propriété du catalogue ou du calcul de section.',
 iy:'Entre le moment quadratique de la section autour de l’axe y. Vérifie le repère et l’unité dans la fiche du profil.',
 iz:'Entre le moment quadratique de la section autour de l’axe z. Vérifie le repère et l’unité dans la fiche du profil.',
 wy:'Entre le module de section autour de l’axe y, dans l’unité affichée.',
 wz:'Entre le module de section autour de l’axe z, dans l’unité affichée.',
 j:'Entre la constante de torsion de la section dans l’unité affichée.',
 e:'Entre le module d’élasticité du matériau dans l’unité du champ.',
 diameter:'Entre le diamètre nominal de la fixation, tel qu’indiqué sur la fiche du produit.',
 hole:'Entre le diamètre de perçage de la plaque. Le diamètre du trou et celui de la fixation sont deux données distinctes.',
 stack:'Indique le nombre de plaques réellement traversées. Le croquis montre le nombre de plans de cisaillement correspondant.',
 etashear:'Reprends la résistance caractéristique au cisaillement par fixation, sur la ligne ETA du montage retenu.',
 etatension:'Reprends la résistance caractéristique en traction par fixation, sur la ligne ETA du montage retenu.',
 etagamma:'Entre le coefficient partiel applicable au montage et à la référence retenue. Il convertit la résistance caractéristique en résistance de calcul.',
 vx:'Entre la composante de l’effort tranchant selon l’axe X du schéma, avec son signe et dans l’unité affichée.',
 vy:'Entre la composante de l’effort tranchant selon l’axe Y du schéma, avec son signe et dans l’unité affichée.',
 span:'Mesure la portée entre les axes des appuis dans l’unité indiquée.',
 support:'Choisis les conditions d’appui correspondant à la liaison réelle et vérifie les mouvements bloqués sur le schéma.',
 slabpitch:'Mesure la distance verticale entre le dessus d’une dalle et le dessus de la suivante.',
 gap:'Entre le jeu libre entre les bords désignés sur le schéma, dans l’unité affichée.',
 parapetheight:'Mesure la hauteur du parapet depuis le dessus de la dalle.',
 deckoffset:'Mesure le décalage vertical entre le premier plateau de l’échafaudage et le dessus de la dalle basse.',
 vacuumthickness:'Entre l’épaisseur de la ventouse utilisée dans la coupe. Elle s’ajoute à l’encombrement de la pièce levée.',
 innerplay:'Entre le jeu côté bâtiment dans la coupe. Laisse vide pour centrer l’élément lorsque le champ le propose.',
 installlevel:'Indique le niveau de la dalle de pose. Le niveau 1 correspond à la dalle la plus basse représentée.',
 metres:'Entre la distance réelle en mètres entre les deux points sélectionnés sur le plan. Elle règle l’échelle du dessin.',
 edge:'Sélectionne la façade repérée F1, F2, etc. sur le contour du niveau en plan.',
 rate:'Indique combien d’éléments de cette phase peuvent être posés par jour. La cadence répartit la quantité sur plusieurs journées.',
 quantity:'Entre le nombre d’éléments ou de pièces concernés par cette fiche.',
 day:'Indique le premier jour du programme auquel cette phase doit commencer.',
 radius:'Entre le rayon d’implantation que tu souhaites représenter autour de la grue. Le cercle sert de repère de planification.',
 due:'Entre la date d’échéance ou de retour attendu pour le suivi.',
 approvaldays:'Indique le délai d’approbation en jours calendaires. Le retour attendu est calculé à partir de la date d’envoi.',
 calculation:'Colle le lien du calcul associé. Pour une page de ce site, tu peux aussi saisir son chemin interne commençant par #.'
};

const normalize=value=>String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function helpText(control,label){
 const keys=['helpKey','key','field','chassisField'].map(key=>control.dataset?.[key]);
 keys.push(control.name,control.id,label);
 if(/^factor-/.test(control.name??'')||control.dataset?.action&&control.dataset?.state)
  return 'Entre le coefficient de cette action dans la combinaison affichée. Laisse le champ vide pour ne pas reprendre l’action.';
 for(const key of keys){
  const normalized=normalize(key);
  if(Object.hasOwn(helpByKey,normalized))return helpByKey[normalized];
 }
 const type=control.type,field=label||'ce champ';
 const title=normalize(field);
 if(title.includes('coefficient'))return 'Reprends le coefficient applicable à ce cas et à l’état limite sélectionné. Vérifie sa source avant de l’utiliser.';
 if(title.includes('masse'))return 'Entre la masse dans l’unité affichée. Vérifie si la valeur s’applique à une pièce, un mètre de longueur ou un mètre carré.';
 if(title.includes('pression'))return 'Entre la pression dans l’unité affichée. Vérifie le signe de la pression ou de la succion pour la face étudiée.';
 if(title.includes('epaisseur'))return helpByKey.thickness;
 if(title.includes('entraxe'))return 'Mesure la distance entre les axes des appuis, fixations ou pièces désignés sur le schéma.';
 if(title.includes('resistance'))return 'Reprends la résistance de la référence du projet dans l’unité du champ. Vérifie si la valeur demandée est caractéristique ou de calcul.';
 if(control.tagName==='SELECT'){
  const choices=[...control.options].filter(item=>!item.disabled&&item.value).map(item=>item.textContent.trim());
  return 'Sélectionne l’option de « '+field+' » correspondant au cas étudié.'+(choices.length&&choices.length<=6?' Choix disponibles : '+choices.join(', ')+'.':'');
 }
 if(type==='number'){
  const unit=field.match(/\(([^()]+)\)|\[([^\[\]]+)\]/u);
  return 'Entre la valeur de « '+field+' » à partir du plan ou de la donnée de projet.'+
   (unit?' Unité affichée : '+(unit[1]??unit[2])+'.':'')+(control.min!==''?' Minimum accepté : '+control.min+'.':'')+
   (control.max!==''?' Maximum accepté : '+control.max+'.':'');
 }
 if(type==='checkbox'||type==='radio')return 'Active « '+field+' » si cette condition s’applique au cas étudié.';
 if(type==='file')return 'Sélectionne le fichier de « '+field+' » depuis ton appareil.'+(control.accept?' Formats proposés : '+control.accept+'.':'');
 if(type==='date'||type==='time')return 'Indique '+(type==='date'?'la date':'l’heure')+' de « '+field+' » pour cette fiche.';
 if(type==='range')return 'Déplace le curseur pour régler « '+field+' » ou utilise les flèches du clavier.';
 return 'Renseigne « '+field+' » avec la référence ou la description à reprendre dans cette fiche.';
}

const preference='sottas-field-help';
const fields='input:not([type="hidden"],[type="button"],[type="submit"],[type="reset"],[type="image"]),select,textarea';
const documents=new WeakSet();
const frames=new WeakSet();
function fieldLabel(control){
 const doc=control.ownerDocument;
 const clean=node=>{
  const clone=node?.cloneNode(true);
  clone?.querySelectorAll('input,select,textarea,button,.site-field-help').forEach(item=>item.remove());
  return clone?.textContent.trim().replace(/\s+/g,' ')??'';
 };
 const label=[...control.labels??[]].find(item=>!item.classList.contains('site-field-help'));
 const labelled=control.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>clean(doc.getElementById(id))).filter(Boolean).join(' ');
 const cell=control.closest('td');
 const column=cell&&[...cell.closest('table')?.tHead?.rows[0]?.cells??[]][cell.cellIndex];
 const name=control.getAttribute('aria-label')||labelled||clean(label)||clean(column)||
  control.placeholder||control.name||control.id;
 return {label,name:name||'Champ de saisie'};
}
function start(){
 let enabled=true;
 try{enabled=localStorage.getItem(preference)!=='off';}catch{}
 const live=new Set();
 const toggle=document.getElementById('site-help-toggle');
 const apply=doc=>{
  doc.documentElement.classList.toggle('site-help-hidden',!enabled);
  if(!enabled)doc.getElementById('site-field-help-dialog')?.close();
 };
 const refreshPreference=()=>{
  for(const doc of live){
   try{if(doc!==document&&!doc.defaultView?.frameElement){live.delete(doc);continue;}apply(doc);}
   catch{live.delete(doc);}
  }
  if(toggle){
   toggle.setAttribute('aria-pressed',String(enabled));
   toggle.textContent=enabled?'Aides activées':'Aides désactivées';
  }
 };
 toggle?.addEventListener('click',()=>{
  enabled=!enabled;
  try{localStorage.setItem(preference,enabled?'on':'off');}catch{}
  refreshPreference();
 });
 addEventListener('sottas-help-change',()=>{try{enabled=localStorage.getItem(preference)!=='off';}catch{}refreshPreference();});
 addEventListener('storage',event=>{
  if(event.key===preference){enabled=event.newValue!=='off';refreshPreference();}
 });
 function show(control,trigger){
  if(!enabled)return;
  const doc=control.ownerDocument;
  let dialog=doc.getElementById('site-field-help-dialog');
  if(!dialog){
   dialog=doc.createElement('dialog');
   dialog.id='site-field-help-dialog';
   dialog.className='site-field-help-dialog';
   dialog.setAttribute('aria-labelledby','site-field-help-title');
   dialog.innerHTML='<h2 id="site-field-help-title"></h2><p></p><form method="dialog"><button autofocus>Fermer</button></form>';
   doc.body.append(dialog);
  }
  const {name}=fieldLabel(control);
  dialog.querySelector('h2').textContent=name;
  dialog.querySelector('p').textContent=helpText(control,name);
  dialog.addEventListener('close',()=>{if(trigger.isConnected&&enabled)trigger.focus();},{once:true});
  if(!dialog.open)dialog.showModal();
 }
 function watchFrame(frame){
  const connect=()=>{
   try{
    const doc=frame.contentDocument;
    if(!doc?.body||doc.URL==='about:blank')return;
    attach(doc);
   }catch{/* Les ateliers hébergés sur une autre origine gèrent leur propre interface. */}
  };
  if(!frames.has(frame)){
   frames.add(frame);
   frame.addEventListener('load',connect);
  }
  connect();
 }
 function attach(doc){
  if(documents.has(doc))return;
  documents.add(doc);
  live.add(doc);
  apply(doc);
  if(doc!==document&&!doc.getElementById('site-field-help-style')){
   const link=doc.createElement('link');
   link.id='site-field-help-style';
   link.rel='stylesheet';
   link.href=new URL('./field-help.css',import.meta.url).href;
   doc.head.append(link);
  }
  const known=new WeakMap();
  const controls=new WeakMap();
  const scan=()=>{
   for(const button of doc.querySelectorAll('.site-field-help')){
    if(!controls.get(button)?.isConnected)button.remove();
   }
   for(const frame of doc.querySelectorAll('iframe'))watchFrame(frame);
   for(const control of doc.querySelectorAll(fields)){
    if(control.closest('#site-field-help-dialog,.site-settings'))continue;
    const {label,name}=fieldLabel(control);
    if(label?.querySelector('.help-button[data-help]')||
       label?.closest('.field-heading')?.querySelector('.help-button[data-help]')||
       label?.parentElement?.matches('.field')&&label.parentElement.querySelector('.field-heading .help-button[data-help]'))continue;
    const existing=known.get(control);
    if(existing?.isConnected){
     const accessibleName='Aide · '+name;
     if(existing.getAttribute('aria-label')!==accessibleName)existing.setAttribute('aria-label',accessibleName);
     continue;
    }
    const wrapped=label?.contains(control);
    const inline=wrapped&&label.querySelectorAll(fields).length===1&&!['checkbox','radio'].includes(control.type);
    const trigger=doc.createElement(wrapped?'span':'button');
    trigger.className='site-field-help'+(inline?' site-help-in-label':'');
    if(wrapped){
     trigger.setAttribute('role','button');
     trigger.tabIndex=0;
     trigger.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();show(control,trigger);}
     });
    }else trigger.type='button';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-label','Aide · '+name);
    trigger.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();show(control,trigger);});
    if(inline)label.append(trigger);
    else if(wrapped)control.after(trigger);
    else (label??control).after(trigger);
    known.set(control,trigger);
    controls.set(trigger,control);
   }
  };
  let pending=false;
  const observer=new MutationObserver(records=>{
   if(pending||!records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&!node.matches('.site-field-help,#site-field-help-dialog')&&
    (node.matches(fields+',iframe,label')||node.querySelector(fields+',iframe,label')))))return;
   pending=true;
   queueMicrotask(()=>{pending=false;scan();});
  });
  observer.observe(doc.body,{childList:true,subtree:true});
  if(doc!==document&&doc.defaultView){
   doc.defaultView.addEventListener('pagehide',()=>{observer.disconnect();live.delete(doc);},{once:true});
  }
  scan();
 }
 attach(document);
 refreshPreference();
}
if(typeof document!=='undefined')start();
