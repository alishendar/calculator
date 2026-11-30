import {lessonFor} from './field-lessons.mjs';
import {specificLesson, renderExamples, helpTable, optionMeaning} from './field-help-examples.mjs';
import {fieldSelector, actionSelector, isAction, contextFor, nearbyAdvice, contextLesson, unitNote, workflowFor} from './field-help-context.mjs';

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
 iy:'Iᵧ décrit la contribution de la forme de la section à la raideur en flexion autour de y. Reprends le moment quadratique dans le catalogue avec le même axe et la même unité que le modèle. À matériau identique, un Iᵧ plus faible augmente généralement la courbure et la flèche dans cette direction.',
 iz:'I𝑧 décrit la contribution de la forme de la section à la raideur en flexion autour de z. Vérifie le repère local du profilé, surtout si celui-ci est tourné. À matériau identique, un I𝑧 plus faible augmente généralement la courbure et la flèche dans cette direction.',
 wy:'Entre le module de section autour de l’axe y, dans l’unité affichée.',
 wz:'Entre le module de section autour de l’axe z, dans l’unité affichée.',
 j:'Entre la constante de torsion de la section dans l’unité affichée.',
 e:'Le module E mesure la raideur élastique du matériau. Reprends la valeur de la matière sélectionnée et vérifie l’unité du champ. Un E plus faible augmente généralement les déplacements à charge identique. E ne représente pas la limite de résistance du matériau.',
 diameter:'Entre le diamètre nominal de la fixation, tel qu’indiqué sur la fiche du produit.',
 hole:'Entre le diamètre de perçage de la plaque. Le diamètre du trou et celui de la fixation sont deux données distinctes.',
 stack:'Indique le nombre de plaques réellement traversées. Le croquis montre le nombre de plans de cisaillement correspondant.',
 etashear:'Reprends la résistance caractéristique au cisaillement par fixation, sur la ligne ETA du montage retenu.',
 etatension:'Reprends la résistance caractéristique en traction par fixation, sur la ligne ETA du montage retenu.',
 etagamma:'Entre le coefficient partiel applicable au montage et à la référence retenue. Il convertit la résistance caractéristique en résistance de calcul.',
 vx:'Entre la composante de l’effort tranchant selon l’axe X du schéma, avec son signe et dans l’unité affichée.',
 vy:'Entre la composante de l’effort tranchant selon l’axe Y du schéma, avec son signe et dans l’unité affichée.',
 span:'Mesure la portée entre les axes des appuis dans l’unité indiquée. Elle sert à placer les appuis sur le modèle. Une portée plus grande augmente généralement les moments et les flèches si la section et la charge restent identiques. Vérifie le schéma après la saisie.',
 support:'Reproduis les mouvements réellement empêchés par la liaison. Par exemple, une rotule laisse tourner la pièce tandis qu’un encastrement retient la rotation dans les axes modélisés. Vérifie sur le schéma quelles translations et rotations sont bloquées. Ce choix change les réactions, les moments et les déplacements.',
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

const caseHelp={
 name:'À quoi ça sert. Donne au cas un nom qui permet de retrouver l’hypothèse dans les résultats et le rapport.\n\nComment choisir. Indique l’état limite, l’action principale et le sens ou la zone si cela distingue deux cas. Exemple : « ELU · Vent en succion · rive nord ».\n\nCe que ça influence. Le nom identifie la combinaison. Les efforts dépendent des actions et de leurs coefficients.',
 state:'À quoi ça sert. L’ELU vérifie la sécurité de la structure, par exemple la résistance d’un profilé ou d’une fixation. L’ELS vérifie son comportement en service, par exemple la flèche d’une traverse.\n\nComment choisir. Prépare un cas ELU pour le contrôle de résistance et un cas ELS pour le contrôle des déplacements. Une même action de vent peut figurer dans les deux.\n\nCe que ça influence. L’état détermine la liste des situations proposées et l’onglet de résultats auquel appartient le cas.',
 mode:'À quoi ça sert. La situation indique à quel type de vérification correspond la combinaison. En ELU, le type 1 vise l’équilibre, le type 2 la résistance de la structure et le type 3 la résistance du terrain.\n\nComment choisir. Pour un contrôle de résistance des profilés de façade, examine le type 2. En ELS, choisis rare, fréquente ou quasi permanente selon le critère de service à vérifier et la base du projet.\n\nCe que ça influence. Le mode et l’action dominante déterminent les coefficients proposés. Vérifie ceux utilisés dans les cellules du cas et applique les propositions avec les boutons « Utiliser » selon le besoin.',
 favourable:'À quoi ça sert. G désigne les actions permanentes, par exemple le poids propre. Elles sont favorables si leur effet aide à satisfaire le contrôle considéré.\n\nComment choisir. Pour un contrôle de soulèvement, le poids peut s’opposer à la succion du vent. Pour un contrôle de flexion, le même poids peut augmenter l’effort à vérifier. Juge son effet pour chaque vérification.\n\nCe que ça influence. La case change le coefficient permanent proposé dans ce cas. Vérifie le coefficient saisi dans la colonne G avant de lire les résultats.',
 leading:'À quoi ça sert. L’action dominante est l’action variable principale de la combinaison, par exemple le vent ou la neige.\n\nComment choisir. Prépare des cas distincts pour les actions susceptibles de gouverner. Compare par exemple un cas avec vent dominant à un cas avec neige dominante si les deux s’appliquent.\n\nCe que ça influence. La règle de combinaison distingue l’action principale des actions accompagnantes. Ce choix modifie les coefficients proposés puis, une fois appliqués, les efforts, réactions et déplacements.',
 factor:'À quoi ça sert. Le coefficient multiplie la valeur caractéristique de l’action pour ce cas. Par exemple, une action de −0,80 kN/m² multipliée par 1,50 donne −1,20 kN/m² et garde le sens de succion.\n\nComment choisir. Vérifie la situation, le rôle de l’action et le tableau de référence. Entre 0 ou laisse vide pour écarter l’action du cas.\n\nCe que ça influence. Les charges ainsi pondérées sont appliquées ensemble et changent directement les réactions d’appui, les efforts et les déplacements.'
};
const caseAttributes={caseName:'name',caseState:'state',siaMode:'mode',siaFavourable:'favourable',caseLeading:'leading',factor:'factor'};
const caseLabels={nomducas:'name',etatlimite:'state',situationsia260:'mode',gfavorable:'favourable',actiondominante:'leading'};
const normalize=value=>String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function caseRole(control,label){
 const kind=Object.keys(caseAttributes).find(key=>Object.hasOwn(control.dataset??{},key));
 if(kind)return caseAttributes[kind];
 if(/^factor-/.test(control.name??'')||control.dataset?.action&&control.dataset?.state)return 'factor';
 return caseLabels[normalize(label)];
}
function describe(control,label){
 const action=isAction(control),section=contextFor(control);
 const role=!action&&caseRole(control,label);
 if(role)return caseHelp[role].split('\n\n').map(p=>p.replace(/^[^.]+\. /,''));
 const keys=['helpKey','key','field','chassisField'].map(key=>control.dataset?.[key]);
 keys.push(control.name,control.id,label);
 const known=action?null:keys.map(normalize).find(key=>Object.hasOwn(helpByKey,key)&&
   (key!=='family'||/action/i.test(label))&&(key!=='area'||/section/i.test(label))&&
   (key!=='number'||!/nombre/i.test(label)));
 const svgDimension=control.ownerSVGElement&&control.hasAttribute('data-value')||control.dataset?.parapetDimension||control.dataset?.cassetteDimension;
 const subject=svgDimension?label.replace(/^Modifier\s+/i,''):label;
 const topic=specificLesson(control)??lessonFor(subject,action&&!svgDimension);
 const lesson=topic??contextLesson(control,label,section,action);
 return known&&!lesson.includes(helpByKey[known])?[lesson[0],helpByKey[known]+' '+lesson[1],lesson[2]]:lesson;
}
export function helpText(control,label){return describe(control,label).join('\n\n');}

function appendLesson(host,control,name){
 const doc=host.ownerDocument;
 function paragraph(heading,value){
  if(!value)return;
  const h=doc.createElement('h3'),p=doc.createElement('p');
  h.textContent=heading;p.textContent=value;host.append(h,p);
 }
 const [meaning,choice,effect]=describe(control,name);
 paragraph('À quoi ça sert',meaning);
 paragraph(isAction(control)?'Quand utiliser cette commande':'Comment choisir',choice);
 paragraph('Ce que ça influence',effect);
 const note=unitNote(name);
 if(note&&!isAction(control))paragraph('Lire l’unité',note);
 renderExamples(host,control,name,isAction(control)?null:caseRole(control,name));
 const choices=[...control.options??[]].filter(option=>!option.disabled&&option.textContent.trim());
 if(choices.length){
  if(choices.length<=16){
   const meanings=choices.map(o=>optionMeaning(control,o));
   const explain=meanings.some(Boolean);
   const rows=choices.map((o,i)=>[o.label,...(explain?[meanings[i]??'—']:[]),o.selected?'Sélectionnée':'—']);
   helpTable(host,'Choix disponibles sur cette fiche',['Option',...(explain?['Interprétation']:[]),'Sélection actuelle'],rows);
  }else paragraph('Choix sur cette fiche',choices.length+' possibilités. Sélection actuelle · '+(control.selectedOptions[0]?.label??'Aucune')+'.');
 }else if(control.type==='number'||control.type==='range'){
  const info=[];
  if(control.value!=='')info.push('Valeur actuelle · '+control.value);
  if(control.min)info.push('Minimum de saisie · '+control.min);
  if(control.max)info.push('Maximum de saisie · '+control.max);
  if(info.length)paragraph('Dans cette fiche',info.join('   /   '));
 }else if(control.type==='file'&&control.accept)paragraph('Formats proposés',control.accept);
 const notes=nearbyAdvice(control);
 if(notes.length)paragraph('Indications de la rubrique',notes.join(' '));
 paragraph('Pour poursuivre le contrôle',workflowFor(control));
}

const preference='sottas-field-help';
const fields=fieldSelector;
const documents=new WeakSet();
const frames=new WeakSet();
function fieldLabel(control){
 const doc=control.ownerDocument;
 const clean=node=>{
  const clone=node?.cloneNode(true);
  clone?.querySelectorAll('input,select,textarea,button,.site-field-help,svg[aria-hidden="true"]').forEach(item=>item.remove());
  clone?.querySelectorAll('span,small').forEach(item=>item.prepend(' '));
  return clone?.textContent.trim().replace(/\s+/g,' ')??'';
 };
 const explicit=[...control.labels??[]].find(item=>!item.classList.contains('site-field-help'));
 const prefix=control.parentElement?.matches('.in,.input-wrap')?control.parentElement:control;
 let previous=prefix.previousElementSibling;
 while(previous?.matches('.site-field-help'))previous=previous.previousElementSibling;
 const label=explicit??(previous?.matches('label:not([for])')?previous:null);
 const labelled=control.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>clean(doc.getElementById(id))).filter(Boolean).join(' ');
 const cell=control.closest('td');
 const column=cell&&[...cell.closest('table')?.tHead?.rows[0]?.cells??[]][cell.cellIndex];
 const action=isAction(control);
 const caption=action?(control.getAttribute('title')||clean(control)||control.value):'';
 const unit=prefix!==control?prefix.querySelector(':scope > span')?.textContent.trim():'';
 const labelText=[clean(label),unit].filter(Boolean).join(' · ');
 const name=control.getAttribute('aria-label')||labelled||caption||labelText||clean(column)||
  control.getAttribute('title')||control.getAttribute('placeholder')||control.name||control.dataset.key||control.id;
 return {label,name:name||'Champ de saisie'};
}
function start(){
 let enabled=true;
 try{enabled=localStorage.getItem(preference)!=='off';}catch{}
 const live=new Set();
 const inspectButton=document.createElement('button');
 inspectButton.type='button';
 inspectButton.className='site-help-inspect';
 inspectButton.title='Afficher l’aide d’un bouton, d’une cote ou d’un paramètre. Au clavier, F1 sur la commande.';
 let inspecting=false;
 function setInspecting(active){
  inspecting=active;
  inspectButton.setAttribute('aria-pressed',String(active));
  inspectButton.textContent=active?'Choisis une commande · Annuler':'? Expliquer une commande';
  for(const doc of live)doc.documentElement.classList.toggle('site-help-inspecting',active);
 }
 setInspecting(false);
 inspectButton.addEventListener('click',()=>setInspecting(!inspecting));
 document.body.append(inspectButton);
 const toggle=document.getElementById('site-help-toggle');
 const apply=doc=>{
  doc.documentElement.classList.toggle('site-help-hidden',!enabled);
  if(!enabled)doc.getElementById('site-field-help-dialog')?.close();
 };
 const refreshPreference=()=>{
  if(!enabled)setInspecting(false);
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
   dialog.innerHTML='<h2 id="site-field-help-title"></h2><div data-help-explanation></div><form method="dialog"><button autofocus>Fermer</button></form>';
   doc.body.append(dialog);
  }
  const {name}=fieldLabel(control);
  dialog.querySelector('h2').textContent=name;
  const explanation=dialog.querySelector('[data-help-explanation]');
  explanation.replaceChildren();
  appendLesson(explanation,control,name);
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
  doc.documentElement.classList.toggle('site-help-inspecting',inspecting);
  if(!doc.querySelector('link[href*="field-help.css"]')){
   const link=doc.createElement('link');
   link.id='site-field-help-style';
   link.rel='stylesheet';
   link.href=new URL('./field-help.css',import.meta.url).href;
   doc.head.append(link);
  }
  const known=new WeakMap();
  const controls=new WeakMap();
  const selectable=fields+','+actionSelector;
  function selected(target){
   if(!target?.closest||target.closest('#site-field-help-dialog,.site-help-inspect,#fieldHelpDialog,[data-no-field-help]'))return null;
   const help=target.closest('.site-field-help');
   if(help)return controls.get(help);
   return target.closest(selectable)??target.closest('label')?.control;
  }
  const view=doc.defaultView;
  if(doc===document){
   const placeInspector=()=>{
    const modals=[...doc.querySelectorAll('dialog:modal')];
    const modal=modals.at(-1);
    if(modal?.id==='site-field-help-dialog')return;
    const parent=modal??doc.body;
    if(inspectButton.parentNode!==parent)parent.append(inspectButton);
   };
   doc.addEventListener('toggle',event=>{if(event.target.localName==='dialog')placeInspector();},true);
   doc.addEventListener('close',placeInspector,true);
  }
  function intercept(event){
   if(!enabled||!inspecting)return;
   const control=selected(event.target);
   if(!control)return;
   event.preventDefault();
   event.stopImmediatePropagation();
   if(event.type==='click'){
    setInspecting(false);
    if(control.matches('.help-button[data-help]'))control.click();
    else show(control,control);
   }
  }
  for(const type of ['pointerdown','pointerup','mousedown','mouseup','click'])
   view.addEventListener(type,intercept,true);
  view.addEventListener('keydown',event=>{
   if(!enabled)return;
   if(inspecting&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();setInspecting(false);inspectButton.focus();return;}
   const control=selected(event.target);
   if(!control||!(event.key==='F1'||inspecting&&['Enter',' '].includes(event.key)))return;
   event.preventDefault();event.stopImmediatePropagation();setInspecting(false);
   if(control.matches('.help-button[data-help]'))control.click();
   else show(control,event.target);
  },true);
  doc.addEventListener('sottas-wood-help-open',event=>{
   const {control,body,title}=event.detail;
   if(control)appendLesson(body,control,title);
  });
  const scan=()=>{
   for(const button of doc.querySelectorAll('.site-field-help')){
    if(!controls.get(button)?.isConnected)button.remove();
   }
   for(const frame of doc.querySelectorAll('iframe'))watchFrame(frame);
   for(const control of doc.querySelectorAll(fields)){
    if(control.closest('#site-field-help-dialog,#fieldHelpDialog,.site-field-help,[inert],[data-no-field-help]')||control.ownerSVGElement)continue;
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
