import {effortDiagramLegend} from './effort-diagram.mjs';
import {reportSection} from './facade-report.mjs';
import {mountToolNotes,toolNotesMarkup,studyNoteTitle} from './personal-notes.mjs';
import {supportReactions} from './support-reactions.mjs';
import {initialFrame,changeCarrier,addMember,dimensionFields,setDimension,frameView,calculateFrame,frameResults} from './canopy-frame.mjs';
import {bindCalculationVersions} from './calculation-versions.mjs';
import {solveReinforcement} from './cassette-adhesive.mjs?v=controle-barres';
import {polygonProperties} from './sections/geometry.mjs';
import {foldShear,tooling} from './sections/folded.mjs?v=faces-collage';
import {reinforcementTypes,reinforcementProfile,reinforcementOrientation,reinforcementLayout,reinforcementFaceDrawing,reinforcementCut} from './cassette-reinforcement.mjs?v=cotes-extremes';
import {combinationGrid,windTable,newLoadCase} from './charge-tables.mjs?v=elu-els';
import {factorFor} from './sia260-factors.mjs';
import {esc,printReport,reportButtons,table} from './facade-report.mjs?v=impression-directe';
import {aluminium,materialForms,materialReference} from './atelier-poutres/materials.mjs';
import {bayonet,bayonetAxes,cassetteDrawing} from './cassette-drawing.mjs';
import {cassetteAnchorMarkup,cassetteFieldMarkup,bindCassetteField} from './cassette-results.mjs?v=pic-efforts-4';
import {storedSheetResult} from './sheet-result-store.mjs';
import {fingerprint,plausibilityMarkup,savePlausibility,validationFor,attestationText} from './plausibility.mjs';
import {foldedSheetSolve} from './cassette-shell.mjs?v=solveur-disque';
import {canopyResponse,cassetteSelfWeight,pressureCombination} from './metal-study-model.mjs';

const tabs=['Données générales','Actions SIA','Cas de charges ELU / ELS','Géométrie','Répartition des charges','ELU · Résultats','ELS · Résultats','Plans et annexes','Contrôle de plausibilité','Contrôle des renforts','Renforts','ELU · Réactions d’appui','ELU · Contrôle des profilés','Notes'];
const display=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3});
const fmt=(value,unit='')=>Number.isFinite(value)?display.format(value)+(unit?' '+unit:''):'—';
const adhesivePresets={
 'sg20':{label:'Sikasil® SG-20',E:1.05,G:0.35,eta:'ETA-06/0090',tension:0.17,shear:0.12,permanentShear:0.012,url:'https://dnk.sika.com/dam/dms/dk01/p/ETA-06-0090-2025-Sikasil-SG-20-Certificate-EAD-090010-00-0404-CORP-en.pdf'},
 'sg500':{label:'Sikasil® SG-500',E:1.50,G:0.50,eta:'ETA-03/0038',tension:0.14,shear:0.105,permanentShear:0.0105,url:'https://www.dibt.de/pdf_storage/2025/ETA-03%210038%288.04.04-29%2124%29e.pdf'}
};
const adhesivePreset=config=>Object.hasOwn(adhesivePresets,config.adhesiveProduct)?adhesivePresets[config.adhesiveProduct]:null;
const selected=(options,value)=>options.map(([id,text])=>'<option value="'+esc(id)+'"'+(String(id)===String(value??'')?' selected':'')+'>'+esc(text)+'</option>').join('');
const states=['ELU','ELS'];
const degrees='Angle du tirant avec l’horizontale (°)';
const scope={
 marquises:'Modèle plan sous pression uniforme. Vérifications de section élastique et flèche verticale. Le flambement, le déversement, les assemblages, les ancrages et les effets tridimensionnels doivent être justifiés séparément.',
 'toles-baionnettes':'Modèle élastique de coque avec coins ouverts. Les douilles portent par contact unilatéral dans les entailles, avec jeu et glissement libre. Les renforts collés et les concentrations aux entailles restent à vérifier séparément.'
};
const canopyDefaults={quantity:1,support:'fixed',substrate:'Béton',E:'210000',braceE:'210000'};
const cassetteMeshes={
 standard:{label:'Standard',nx:12,ny:18,foldDivisions:3},
 fine:{label:'Fin',nx:18,ny:28,foldDivisions:4},
 veryFine:{label:'Très fin',nx:24,ny:38,foldDivisions:5},
 extraFine:{label:'Extra-fin',nx:36,ny:50,foldDivisions:8},
 ultraFine:{label:'Ultra-fin',nx:52,ny:64,foldDivisions:10},
 localFine:{label:'Raffiné aux baïonnettes',nx:36,ny:56,foldDivisions:13,refineSupports:true},
 mm10:{label:'Pas nominal 10 mm',step:10},mm5:{label:'Pas nominal 5 mm',step:5},mm2:{label:'Pas nominal 2 mm',step:2}
};
const cassetteDefaults={material:'5005',temper:'O',reinforcement:'Aucun'};
const get=(data,key)=>String(data[key]??'').trim()===''?NaN:Number(data[key]);
const safePlan=url=>/^https?:\/\/[^\s]+$/i.test(url??'');
function sectionProperties(data,profiles){
 if(!data.profile)return {E:get(data,'E'),A:get(data,'A'),I:get(data,'I'),W:get(data,'W')};
 const profile=profiles.find(item=>item.id===data.profile)??{};
 const axis=data.axis==='z'?'z':'y';
 return {E:get(profile,'E'),A:get(profile,'area'),I:get(profile,'i'+axis),W:get(profile,'w'+axis)};
}

export function mountMetalStudy(host,project,page,save,uid,siaActions=[],openCatalogueProfile){
 const canopy=page==='marquises';
 const tabTitles=canopy?tabs.map((title,index)=>({5:'ELU · Résultats 3D',6:'ELS · Déformations 3D'})[index]??title):tabs;
 const title=canopy?'Marquises':'Tôles cassettes à entailles baïonnettes';
 let records=project.metalStudies?.[page]??[];
 let record=records.find(item=>encodeURIComponent(item.id)===location.hash.split('/')[1]);
 let active=!canopy&&location.hash.split('/')[2]==='plausibilite'?8:0;
 const actions=[...new Map([...siaActions,...(project.actions??[])].map(action=>[action.id,action])).values()];
 const areaActions=actions.filter(item=>item.unit==='kN/m²');
 let profiles=project.profiles??[];
 let loadState='ELU';
 const resultView={yaw:32,tilt:25,global:true,local:true,basis:'local',amp:''};
 let frameSelected='',frameAngle=32;
 const camera={elevation:25,box:[0,0,800,410],profileCreation:Boolean(openCatalogueProfile)};
 const frameScope='Ossature spatiale élastique au premier ordre. Liaisons panne–traverse selon les mouvements relatifs bloqués dans le repère choisi. Appuis selon la géométrie saisie. Pression verticale répartie selon la portance de couverture sélectionnée, poids propre des barres calculé à partir des masses linéiques. Le poids des tirants est réparti entre leurs deux extrémités. Stabilité, assemblages et résistances des ancrages à justifier séparément.';
 const scopeNote=()=>'<p class="muted">'+(canopy&&record?.frame?frameScope:scope[page])+'</p>';
 function persist(updated,profile){
  if(!save({...project.metalStudies,[page]:updated},profile))return false;
  records=updated;
  return true;
 }
 const field=(key,label,type='text')=>'<label class="field">'+esc(label)+'<input name="'+key+'" type="'+type+'" '+(type==='number'?'step="any" min="0" ':'')+'value="'+esc(record[key])+'"></label>';
 const number=(key,label)=>field(key,label,'number');
 const optional=(key,fallback=null)=>record[key]==null||record[key]===''?fallback:get(record,key);
 const bayonetHeight=()=>optional('bayonetHeight',bayonet.height);
 const bayonetRetention=()=>optional('bayonetRetention',bayonet.retention);
 const bottomAxis=()=>optional('bayonetBottomAxis');
 const topAxis=()=>optional('bayonetTopAxis');
 const notchField=(name,label,value)=>'<label class="field">'+label+'<input type="number" min="0" step="any" name="'+name+'" value="'+esc(value)+'"></label>';
 const select=(key,label,options,value=record[key])=>'<label class="field">'+esc(label)+'<select name="'+key+'">'+selected(options,value)+'</select></label>';
 const notes=(key,label)=>'<label class="field admin-wide">'+esc(label)+'<textarea name="'+key+'">'+esc(record[key])+'</textarea></label>';
 const checkbox=(key,label)=>'<label class="row admin-wide"><input type="checkbox" name="'+key+'"'+(record[key]?' checked':'')+'> '+esc(label)+'</label>';
 const group=fields=>'<div class="form-grid">'+fields+'</div>';
 const elements=project.elements??[];
 const elementLabel=element=>[element.number||element.name,element.elementName||element.title].filter(Boolean).join(' · ')||'Sans intitulé';
 const affiliationLabel=id=>{
  if(!id)return '—';
  const element=elements.find(item=>item.id===id);
  if(!element)return 'Rattachement indisponible';
  const type=element.kind==='Façade ventilée'?'Zone de façade ventilée':element.kind||'Élément';
  return type+' · '+elementLabel(element);
 };
 const affiliation=()=>{
  const groups=[['Éléments du projet',elements.filter(e=>e.kind!=='Façade ventilée')],['Zones de façade ventilée',elements.filter(e=>e.kind==='Façade ventilée')]];
  const missing=record.element&&!elements.some(e=>e.id===record.element);
  return '<label class="field">Rattachement dans le projet<select name="element">'+selected([['','Aucun rattachement'],...(missing?[[record.element,'Rattachement indisponible']]:[])],record.element)+
   groups.filter(([,items])=>items.length).map(([label,items])=>'<optgroup label="'+label+'">'+selected(items.map(e=>[e.id,elementLabel(e)]),record.element)+'</optgroup>').join('')+'</select></label>';
 };
 const general=()=>group((canopy?'':field('sheetNumber','Numéro de la tôle'))+field('title','Intitulé')+
  (canopy?'<label class="field">Nombre de marquises identiques<input name="quantity" type="number" min="1" step="1" required value="'+esc(record.quantity??1)+'"></label>':'')+
  (canopy?select('element','Élément du projet',[['','Sélectionner'],...elements.map(e=>[e.id,elementLabel(e)])]):affiliation())+
  field('zone','Zone / façade')+field('author','Auteur')+field('date','Date','date')+notes('notes','Hypothèses générales'));
 const sheetOrder=new Intl.Collator('fr-CH',{numeric:true,sensitivity:'base'});
 let sheetDescending=false;
 const sheetNumberKey=item=>String(item.sheetNumber??'').trim().replace(/(?<=\d)[\s’'](?=\d)/g,'');
 const studyUrl=item=>'#'+page+'/'+encodeURIComponent(item.id);
 const sheetLabel=item=>[item.sheetNumber,item.title||'Étude'].filter(Boolean).join(' · ');
 const sheetDimensions=item=>[['Largeur','width'],['Hauteur','height'],['Épaisseur','thickness']].map(([label,key])=>{
  const value=get(item,key);
  return label+' '+(value>0?fmt(value,'mm'):'—');
 }).join(' · ');
 function studyList(){
  if(!records.length)return '<p class="muted">Aucune étude enregistrée.</p>';
  if(canopy)return '<ul class="list">'+records.map(item=>'<li class="row between"><strong>'+esc(item.title||'Étude')+'</strong><div class="row"><a class="button" href="'+esc(studyUrl(item))+'">Ouvrir</a><div data-calculation-versions="'+esc(item.id)+'"></div></div></li>').join('')+'</ul>';
  const ordered=[...records].sort((a,b)=>{
   const first=sheetNumberKey(a),second=sheetNumberKey(b);
   return Number(!first)-Number(!second)||(sheetDescending?-1:1)*sheetOrder.compare(first,second)||sheetOrder.compare(a.title??'',b.title??'');
  });
  return '<div class="row"><button type="button" class="compact" data-sheet-sort aria-label="Tri par numéro de tôle, ordre '+(sheetDescending?'décroissant':'croissant')+'">'+
   'Numéro de la tôle '+(sheetDescending?'↓':'↑')+'</button></div><ul class="list">'+
   ordered.map(item=>'<li class="row between"><div><strong>'+esc(sheetLabel(item))+'</strong>'+
    '<span class="muted">'+esc(sheetDimensions(item))+'</span>'+
    (item.element?'<span class="muted">'+esc(affiliationLabel(item.element))+'</span>':'')+'</div>'+
    '<button class="compact" type="button" data-sheet-open="'+esc(studyUrl(item))+'" aria-label="Modifier '+esc(sheetLabel(item))+'">Modifier</button>'+
    '<button class="compact" type="button" data-sheet-open="'+esc(studyUrl(item)+'/plausibilite')+'">Contrôle et rapport</button><div data-calculation-versions="'+esc(item.id)+'"></div></li>').join('')+'</ul>';
 }
 const actionIds=()=>record.actionIds??[...new Set(states.flatMap(state=>Object.keys(record.factors?.[state]??{})))];
 const deadLoad={id:canopy?'canopy-self-weight':'G',name:canopy?'Poids propre des barres':'Poids propre de la cassette',family:'Permanente'};
 const foldKeys=['foldLeft','foldRight','foldTop','foldBottom'];
 const foldMode=()=>record.foldMode??(new Set(foldKeys.map(key=>String(record[key]??''))).size===1?'same':'separate');
 const sharedFold=()=>record.foldCommon??(new Set(foldKeys.map(key=>String(record[key]??''))).size===1?record.foldLeft:'');
 const cassetteFolds=()=>foldMode()==='same'?foldKeys.map(()=>get({value:sharedFold()},'value')):
  foldKeys.map(key=>get(record,key));
 const cassetteWeight=()=>cassetteSelfWeight({
  width:get(record,'width'),height:get(record,'height'),thickness:get(record,'thickness'),
  density:({5005:2700,'6082T6':2700,S235:7850,S355:7850,'1.4301':7900,'1.4401':8000})[record.material],
  folds:cassetteFolds().map(value=>Number.isNaN(value)?0:value)
 });
 const reinforcementConfig=()=>({type:{Équerre:'L',Oméga:'OMEGA'}[record.reinforcement]??record.reinforcement??'Aucun',
  material:'5005',...(record.reinforcementFold??{})});
 const hasReinforcements=()=>reinforcementTypes.some(([type])=>type===reinforcementConfig().type);
 function reinforcementModel(){
  if(!hasReinforcements())return {};
  const config=reinforcementConfig();
  try{
   const profile=reinforcementProfile(config);
   const orientation=reinforcementOrientation(profile,config.face);
   const layout=reinforcementLayout(profile,orientation,config,get(record,'height'),get(record,'reinforcementCount'));
   return {profile,orientation,layout};
  }catch(error){return {error:error.message};}
 }
 function reinforcementSketch(interactive){
  const {profile,orientation,layout,error}=reinforcementModel();
  if(error)return '<p role="status">'+esc(error)+'</p>';
  if(!profile)return '';
  return '<p>Épaisseur '+fmt(profile.t,'mm')+' · Rayon intérieur '+fmt(profile.ri,'mm')+'</p><div class="form-grid">'+
   '<div>'+reinforcementFaceDrawing(profile,orientation,interactive)+'</div><div>'+
   (layout?reinforcementCut(layout,get(record,'height'),Math.max(0,get(record,'thickness')||0),interactive):
    '<p>'+(orientation?'Renseigne le nombre et vérifie que les renforts tiennent sur la hauteur de la cassette.':'Sélectionne une face de collage pour orienter la coupe.')+'</p>')+'</div></div>';
 }
 function withDistances(config,key,value){
  const count=get(record,'reinforcementCount'),height=get(record,'height'),updated={...config,[key]:value};
  if(count===1&&key==='top')updated.first=value===''?'':String(height-Number(value));
  if(key==='top'||key==='first'){
   if(count>1&&!config.top&&config.pitch&&key==='first')
    updated.top=String(height-Number(config.first||height/(count+1))-Number(config.pitch)*(count-1));
   delete updated.pitch;
  }
  return updated;
 }
 function reinforcementFields(){
  const config=reinforcementConfig();
  const option=(key,label,values,value=config[key])=>select('reinforcement.'+key,label,values,value);
  const preset=adhesivePreset(config);
  const modulus=(key,symbol)=>'<label class="field">Module '+symbol+' du collage (MPa)<input type="number" min="0" step="any" name="reinforcement.'+key+
   '" value="'+esc(preset?.[symbol]??config[key])+'"'+(preset?' readonly':'')+'></label>';
  const dimension=(key,label,value='')=>'<label class="field">'+label+'<input type="number" min="0" step="any" name="reinforcement.'+key+'" value="'+esc(config[key]??value)+'"></label>';
  return option('type','Section du renfort',[['Aucun','Aucun'],...reinforcementTypes])+
   (hasReinforcements()?option('material','Nuance de la tôle du renfort',[['5005','Aluminium EN AW-5005'],['6082T6','Aluminium EN AW-6082'],['S235','Acier S235'],['S355','Acier S355'],['1.4301','Inox 1.4301'],['1.4401','Inox 1.4401']])+
    (materialForms[config.material]?option('temper','État / forme du produit',materialForms[config.material],config.temper??materialForms[config.material][0][0]):'')+
    option('tool','Outillage et épaisseur',tooling(config.material).map(tool=>[tool.id,'M'+tool.V+' · t '+fmt(tool.t,'mm')+' · R '+fmt(tool.ri,'mm')]),config.tool??'6')+
    dimension('H','Hauteur H (mm)',40)+dimension('B','Largeur B (mm)',60)+
    (['Z','OMEGA','UC'].includes(config.type)?dimension('C','Retour C (mm)',30):'')+
    number('reinforcementCount','Nombre de renforts')+
    dimension('first','Du bas au premier axe (mm)')+dimension('top','Du haut au dernier axe (mm)')+
    option('adhesiveProduct','Colle',[...Object.entries(adhesivePresets).map(([id,item])=>[id,item.label]),['custom','Autre colle']],config.adhesiveProduct??'custom')+
    dimension('adhesiveThickness','Épaisseur du collage (mm)')+modulus('adhesiveE','E')+modulus('adhesiveG','G')+
    dimension('ribGamma','Coefficient partiel γM du renfort')+
    dimension('ribShearArea','Aᵥz justifiée du renfort (mm²)')+
    notes('reinforcementNotes','Observations sur le collage'):'');
 }

 const deadLoadInfo=()=>{
  const weight=cassetteWeight();
  return '<section class="facade-action-group"><h3>Poids propre de la tôle · G</h3>'+
   (weight?'<p><strong>'+fmt(weight.weight,'kN')+'</strong> · '+fmt(weight.mass,'kg')+' · Surface développée brute '+fmt(weight.developedArea,'m²')+'</p>':
    '<p>Renseigne les dimensions, le matériau et l’épaisseur de la tôle.</p>')+
   '<p>Le développé inclut la face et les plis, avant déduction des découpes. La gravité agit verticalement dans le plan de la cassette.</p>'+
   (hasReinforcements()?'<p>Le poids affiché concerne la tôle. La masse des renforts reste à déterminer à partir de leurs sections et longueurs.</p>':'')+'</section>';
 };
 const includedActions=()=>[...(canopy&&!record.frame?[]:[deadLoad]),...areaActions.filter(action=>actionIds().includes(action.id)&&(canopy||action.id!=='G'))];
 const actionPane=()=>{
  const groups=new Map();
  for(const action of areaActions){if(!canopy&&action.id==='G')continue;
   const group=action.family==='Permanente'?'Poids propre':action.family==='Vent'?'Vent':action.group??action.family??'Valeurs du projet';
   if(!groups.has(group))groups.set(group,[]);
   groups.get(group).push(action);
  }
  return '<p>Sélectionne les actions surfaciques à reprendre dans les cas ELU et ELS.</p><p><a href="#actions">Ouvrir Actions SIA</a></p>'+
   (canopy?(record.frame?'<p>Le poids propre de l’ossature est repris par barre. Vérifie les charges permanentes déjà saisies pour éviter de compter deux fois les profilés.</p>':''):deadLoadInfo())+([...groups].map(([group,rows])=>'<section class="facade-action-group"><h2>'+esc(group)+'</h2>'+
    (group==='Vent'?windTable(rows,actionIds()):rows.map(action=>'<label class="facade-action"><input type="checkbox" data-select-action="'+esc(action.id)+'"'+
     (actionIds().includes(action.id)?' checked':'')+'><span><strong>'+esc(action.name)+'</strong><small>'+
     fmt(Number(action.value),action.unit)+(action.source?' · '+esc(action.source):'')+'</small></span></label>').join(''))+'</section>').join('')||
    '<p>Aucune action surfacique disponible dans Actions SIA.</p>');
 };
 const studyCases=()=>record.loadCases??states.flatMap(state=>{
  const saved=(record.combinations?.[state]??[]).map(item=>({...item,state,terms:item.factors??{}}));
  return record.activeCases?.[state]&&saved.some(item=>item.id===record.activeCases[state])?saved:
   [...saved,{id:'initial-'+state,name:state+' 1',state,terms:record.factors?.[state]??{}}];
 });
 const fixedLimit=item=>item?.deflectionLimit??record.deflectionLimit??'';
 const span=()=>Math.min(...['width','height'].map(key=>get(record,key)));
 const ratioLimit=item=>{
  const n=Number(item?.deflectionDivisor),length=span();
  return n>0&&Number.isFinite(length)&&length>0?length/n:NaN;
 };
 const ratioText=item=>Number.isFinite(ratioLimit(item))?fmt(span(),'')+' / '+fmt(Number(item.deflectionDivisor),'')+' = '+fmt(ratioLimit(item),'mm'):'Renseigner L et un diviseur positif.';
 const elsLimit=item=>{
  const isRatio=item.deflectionMode==='ratio',label=esc(item.name);
  return '<select data-els-mode aria-label="Mode du déplacement admissible · '+label+'">'+
   selected([['mm','mm'],['ratio','L/n']],isRatio?'ratio':'mm')+'</select>'+
   '<input type="number" min="0" step="any" data-els-limit="'+esc(item.id)+'" value="'+esc(isRatio?item.deflectionDivisor:fixedLimit(item))+
   '" aria-label="'+(isRatio?'Diviseur n':'Déplacement maximal admissible (mm)')+' · '+label+'">'+
   (isRatio?'<output data-els-derived style="display:block;white-space:nowrap" aria-live="polite">'+esc(ratioText(item))+'</output>':'');
 };
 const mesh=()=>cassetteMeshes[record.meshPreset]??cassetteMeshes.standard;
 const currentCase=state=>studyCases().find(c=>c.state===state&&c.id===record.activeCases?.[state])??studyCases().find(c=>c.state===state);
 const resolvedCase=c=>{
  if((canopy&&!record.frame)||!c)return c;
  const siaMode=c.siaMode??(c.state==='ELU'?'elu2':'rare');
  const factor=factorFor(deadLoad,{...c,siaMode});
  return {...c,siaMode,terms:{...c.terms,[deadLoad.id]:c.terms?.[deadLoad.id]==null||c.terms[deadLoad.id]===''?factor??'':c.terms[deadLoad.id]}};
 };
 function saveStudyCases(cases,refresh=true){
  const activeCases=Object.fromEntries(states.map(state=>[state,
   (cases.find(c=>c.state===state&&c.id===record.activeCases?.[state])??cases.find(c=>c.state===state))?.id??'']));
  update({loadCases:cases,activeCases},refresh);
 }
 const casePane=()=>(canopy?'<p>Une pression positive agit vers le bas sur la marquise.</p>':'<p>Une pression positive agit vers la cassette. Un cas de succion est saisi avec un signe négatif.</p>')+
  ((project.combos??[]).length?'<label class="field">Importer un cas du projet<select data-import-case>'+
   selected([['','Choisir'],...project.combos.filter(c=>states.includes(c.state)).map(c=>[c.id,c.name])],'')+'</select></label>':'')+
  (canopy?(record.frame?'<p>Le poids propre de l’ossature est repris par barre. Vérifie les charges permanentes déjà saisies pour éviter de compter deux fois les profilés.</p>':''):deadLoadInfo())+combinationGrid(includedActions(),studyCases().map(resolvedCase),canopy?undefined:{elsLimit});
 const caseResult=(state,mode)=> {

  const choices=studyCases().filter(c=>c.state===state);
  return choices.length?'<label class="field">Cas de charge '+state+'<select data-study-result="'+state+'">'+
   selected(choices.map(c=>[c.id,c.name]),currentCase(state)?.id)+'</select></label>'+results(state,mode,undefined,true):
   '<p>Ajoute un cas '+state+' dans Cas de charges ELU / ELS.</p>';
 };
 const canopyGeometry=()=>record.frame?frameView(record.frame,profiles,frameSelected,frameAngle,true,camera)+group(
   select('substrate','Support des ancrages au mur',[['Béton','Béton'],['Acier','Structure métallique']])+field('anchorDetail','Référence / détail des ancrages')+
   number('strength','Résistance normale de calcul commune (MPa)')+number('deflectionLimit','Flèche verticale admissible (mm)'))+'<p>'+frameScope+'</p>':
  '<button data-start-frame type="button">Modéliser l’ossature en 3D</button>'+'<fieldset class="geometry-card"><legend>Dimensions et appuis</legend>'+group(
  select('substrate','Structure porteuse',[['Béton','Béton'],['Acier','Structure métallique']])+
  select('support','Conditions d’appui',[['fixed','Encastrement au mur · nez libre'],['tie','Rotule au mur · tirant supérieur'],['column','Rotule au mur · poteau inférieur']])+
  number('length','Saillie (mm)')+number('width','Largeur tributaire par profil (mm)'))+'</fieldset><fieldset class="geometry-card"><legend>Profilé porteur</legend>'+group(
  select('profile','Profil du projet',[['','Propriétés manuelles'],...profiles.map(p=>[p.id,p.name])])+
  (openCatalogueProfile?'<div class="admin-wide"><button type="button" data-new-canopy-profile>Nouveau profilé du catalogue</button></div>':'')+
  (record.profile?select('axis','Axe de flexion',[['y','Y'],['z','Z']]):number('E','Module E (MPa)')+number('I','Inertie I (mm⁴)')+number('W','Module de section W (mm³)')+number('A','Aire A (mm²)'))+
  number('strength','Résistance élastique de calcul de la section (MPa)')+number('deflectionLimit','Flèche admissible (mm)')
  )+(record.profile?profileSummary():'')+'</fieldset>'+
  (record.support==='fixed'?'':'<fieldset class="geometry-card"><legend>'+ (record.support==='tie'?'Tirant supérieur':'Poteau inférieur')+'</legend>'+group(number('braceLength','Longueur du tirant ou du poteau (mm)')+number('braceE','Module E de l’appui (MPa)')+
   number('braceArea','Aire résistante de l’appui (mm²)')+number('braceStrength','Résistance de calcul de l’appui (kN), stabilité comprise')+
   (record.support==='tie'?number('angle',degrees):checkbox('anchored','Le poteau et ses ancrages reprennent la traction')))+'</fieldset>');
 const profileSummary=()=>{
  const profile=profiles.find(item=>item.id===record.profile);
  if(!profile)return '<p role="status">Le profilé sélectionné est introuvable dans la bibliothèque.</p>';
  const {E,A,I,W}=sectionProperties(record,profiles);
  return table(['Profilé','Matériau','E (MPa)','A (mm²)','I (mm⁴)','W (mm³)'],
   [[profile.name,profile.material??profile.grade??'—',fmt(E),fmt(A),fmt(I),fmt(W)]])+
   '<p><a href="#profils">Ouvrir Profilés et remplissages</a></p>';
 };
 const cassetteSection=(title,fields,after='')=>'<fieldset class="geometry-card" style="margin:0 0 1rem;min-width:0"><legend><strong>'+title+'</strong></legend>'+group(fields)+after+'</fieldset>';
 const cassetteGeometry=()=>cassetteSection('Dimensions de la cassette',
  number('width','Largeur libre entre rives (mm)')+number('height','Hauteur de la cassette (mm)')+number('thickness','Épaisseur (mm)'))+
  cassetteSection('Plis',
  select('foldMode','Configuration des plis',[['same','Quatre plis identiques'],['separate','Quatre plis réglés séparément']],foldMode())+
  (foldMode()==='same'?'<label class="field">Largeur commune des quatre plis (mm)<input name="foldCommon" type="number" min="0" step="any" value="'+esc(sharedFold())+'"></label>':
   number('foldLeft','Pli gauche (mm)')+number('foldRight','Pli droit (mm)')+number('foldTop','Pli haut (mm)')+number('foldBottom','Pli bas (mm)')))+
  cassetteSection('Matière',
   select('material','Nuance',[['5005','Aluminium EN AW-5005'],['6082T6','Aluminium EN AW-6082'],['S235','Acier S235'],['S355','Acier S355'],['1.4301','Inox 1.4301'],['1.4401','Inox 1.4401']])+
   (materialForms[record.material]?select('temper','État / forme de produit',materialForms[record.material]):'')+
   number('gamma','Coefficient partiel γM · remplacer la valeur proposée si justifié')
    .replace('name="gamma"', 'name="gamma"'+(aluminium[record.material]?' placeholder="1,10 · valeur proposée"':'')),
   '<section data-cassette-material>'+materialSummary()+'</section>')+
  cassetteSection('Entailles et implantation',
  number('attachments','Entailles / attaches par long côté')+
  notchField('bayonetHeight','Hauteur de l’entaille au-dessus de la retenue (mm)',bayonetHeight())+
  notchField('bayonetRetention','Largeur de retenue de la tôle (mm)',bayonetRetention())+
  number('bayonetBottomAxis','Du bas à l’axe de la première fixation (mm)')+
  number('bayonetTopAxis','Du haut à l’axe de la dernière fixation (mm)'))+
  cassetteSection('Maillage de calcul',
  select('meshPreset','Finesse du maillage',Object.entries(cassetteMeshes).map(([id,setting])=>[id,setting.step?setting.label:setting.label+' · '+setting.nx+' × '+setting.ny+' divisions nominales'+(setting.refineSupports?' · raffinement du siège arrondi':'')]),record.meshPreset??'standard')+
  '<p>Les retours découpés et leurs entailles font partie du maillage de la coque.</p>'+
  '<p>Entaille de 12,5 mm et douille de Ø 12 mm. Le jeu diamétral est de 0,5 mm. La tôle repose au sommet au départ. Le contact transmet uniquement la compression normale, sans frottement, en petits glissements. Les angles rentrants vifs sont sensibles au maillage.</p>')+
  '<div data-cassette-weight>'+deadLoadInfo()+'</div>';
 function material(){
  const t=get(record,'thickness'),key=record.material;
  const row=materialReference(key,{shape:'PLATE',t},record.temper);
  const E=['5005','6082T6'].includes(key)?70000:key.startsWith('1.')?200000:210000;
  const fy=row?(row.valid?row.fy:NaN):t>0&&t<=16?({S235:235,S355:355})[key]:NaN;
  const nominal=aluminium[key]?1.1:NaN, entered=get(record,'gamma');
  const gamma=record.gamma==null||record.gamma===''?nominal:entered;
  return {E,fy,fu:row?.valid?row.fu:NaN,gamma,nominal,row,nu:aluminium[key]?.nu??.3};
 }
 function materialSummary(){
  const m=material(),density=({S235:7850,S355:7850,'1.4301':7900,'1.4401':8000})[record.material]??aluminium[record.material]?.rho;
  return '<h3>Propriétés et résistance de la tôle</h3>'+table(['Grandeur','Valeur retenue'],[
   ['Épaisseur',fmt(get(record,'thickness'),'mm')],['Module d’élasticité E',fmt(m.E,'MPa')],
   ['Module de cisaillement G = E / [2(1 + ν)]',fmt(m.E/(2*(1+m.nu)),'MPa')],
   ['Coefficient de Poisson ν',fmt(m.nu)],['Masse volumique ρ',fmt(density,'kg/m³')],
   ['Limite conventionnelle f₀ / Rₚ₀,₂',fmt(m.fy,'MPa')],['Résistance à la traction fᵤ / Rₘ',fmt(m.fu,'MPa')],
   ['Coefficient partiel γM retenu',fmt(m.gamma)+(Number.isFinite(m.nominal)&&(record.gamma==null||record.gamma==='')?' · valeur recommandée γM1':'')],
   ['Résistance élastique de calcul f₀ / γM',fmt(m.gamma>0?m.fy/m.gamma:NaN,'MPa')]
  ])+'<p>'+esc(m.row?.note??'Vérifier la nuance et l’épaisseur.')+'</p>'+
  (Number.isFinite(m.nominal)?'<p>Référence de calcul : EN 1999-1-1, valeur recommandée γM1 = 1,10 pour la résistance de section. Vérifier le référentiel du projet. Les résistances des entailles et du collage se justifient séparément.</p>':'');
 }
 const preparedShells=new Map(),savedShells=new Set();
 let displayedShell;
 const shellAddress=(item,key)=>JSON.stringify(['cassette-contact-v3',project.id,record.id,resolvedCase(item),material(),key]);
 function solveCached(options){
  const prepared=preparedShells.get(JSON.stringify(options));
  if(prepared?.error)throw Error(prepared.error);
  return prepared?.result??foldedSheetSolve(options);
 }
 async function queueCalculation(cases,complete){
  if(canopy){complete();return;}
  if(host.querySelector('[data-cassette-calculating]'))return;
  const tasks=new Map(),addresses=[];
  for(const item of cases)snapshot(item.state,resolvedCase(item).terms,options=>{
   const key=JSON.stringify(options);
   if(!preparedShells.has(key)){tasks.set(key,options);addresses.push([key,shellAddress(item,key)]);}
   throw Error('Calcul à préparer');
  });
  if(!tasks.size){complete();return;}
  const overlay=document.createElement('div');
  overlay.dataset.cassetteCalculating='';
  overlay.setAttribute('role','status');
  overlay.setAttribute('aria-live','polite');
  overlay.style.cssText='position:fixed;inset:0;z-index:2000;display:grid;place-items:center;background:#17263040';
  overlay.innerHTML='<div style="display:grid;justify-items:center;gap:12px;background:white;border-radius:10px;padding:24px 36px;box-shadow:0 4px 22px #0003">'+
   '<svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="#dce4e7" stroke-width="4"/>'+
   '<path d="M20 5A15 15 0 0 1 35 20" fill="none" stroke="#bc1327" stroke-width="4" stroke-linecap="round">'+
   '<animateTransform attributeName="transform" type="rotate" from="0 20 20" to="360 20 20" dur=".8s" repeatCount="indefinite"/></path></svg>'+
   '<strong>Calcul en cours…</strong></div>';
  const content=host.firstElementChild;
  if(content)content.inert=true;
  host.append(overlay);
  host.setAttribute('aria-busy','true');
  let worker;
  function finish(){
   worker?.terminate();
   overlay.remove();
   if(content)content.inert=false;
   host.removeAttribute('aria-busy');
   if(host.isConnected)complete();
  }
  try{
   for(const [key,address] of addresses){
    if(!tasks.has(key))continue;
    const stored=await storedSheetResult(address).catch(()=>null);
    if(stored){preparedShells.set(key,{result:stored});savedShells.add(address);tasks.delete(key);}
   }
   if(!tasks.size||!host.isConnected){finish();return;}
   worker=new Worker(new URL('./cassette-calc-worker.mjs?v=solveur-disque',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{
    if(!host.isConnected){finish();return;}
    if(data.progress){overlay.querySelector('strong').textContent=data.progress;return;}
    preparedShells.set(data.key,data);
    if(preparedShells.size>24)preparedShells.delete(preparedShells.keys().next().value);
    tasks.delete(data.key);
    if(!tasks.size)finish();
   };
   worker.onerror=event=>{
    for(const key of tasks.keys())preparedShells.set(key,{error:event.message||'Le calcul de la cassette a été interrompu. Vérifie la mémoire disponible pour ce maillage.'});
    finish();
   };
   worker.postMessage([...tasks]);
  }catch{requestAnimationFrame(()=>requestAnimationFrame(finish));}
 }
 function snapshot(state,factors=resolvedCase(currentCase(state))?.terms,solve=solveCached){
  if(canopy&&!record.frame&&record.profile&&!profiles.some(profile=>profile.id===record.profile))return {error:'Le profilé sélectionné est introuvable dans la bibliothèque.'};
  const transverse=Object.fromEntries(Object.entries(factors??{}).filter(([id])=>id!==deadLoad.id&&actionIds().includes(id)&&(canopy||id!=='G')));
  const hasTransverse=Object.values(transverse).some(value=>String(value??'').trim()!==''&&Number(value)!==0);
  const gammaG=Number(factors?.[deadLoad.id]||0);
  if(!Number.isFinite(gammaG)||gammaG<0)return {error:'Le coefficient du poids propre doit être positif ou nul.'};
  const weight=!canopy&&gammaG?cassetteWeight():null;
  if(!canopy&&gammaG&&!weight)return {error:'Compléter les données de géométrie et de masse pour reprendre le poids propre.'};
  const combination=!hasTransverse&&(weight||canopy&&record.frame&&gammaG)?{pressure:0}:pressureCombination(actions,transverse);
  if(combination.error)return combination;
  const {pressure}=combination;
  if(canopy&&record.frame){
   try{return {frame:calculateFrame(record.frame,profiles,pressure,gammaG),pressure,contributions:Object.entries(transverse).filter(([,v])=>Number(v)).map(([id,v])=>{const a=actions.find(a=>a.id===id);return {name:a.name||a.label||id,value:Number(a.value)*Number(v)};})};}
   catch(error){return {error:error.message};}
  }
  const m=canopy?null:material();
  const input=canopy?{support:record.support,length:get(record,'length'),width:get(record,'width'),...sectionProperties(record,profiles),
   angle:get(record,'angle'),EA:get(record,'braceE')*get(record,'braceArea'),braceLength:get(record,'braceLength'),anchored:record.anchored}:
   {width:get(record,'width'),height:get(record,'height'),thickness:get(record,'thickness'),E:m.E,attachments:get(record,'attachments')};
  let result;
  if(canopy)result=canopyResponse(input,pressure);
  else {
   const layout=bayonetAxes(input.height,input.attachments,bottomAxis(),topAxis(),bayonetHeight());
   const [left,right,top,bottom]=cassetteFolds().map(n=>n>0?n:0);
   const depth=bayonet.opening+bayonetRetention();
   if(!layout||input.attachments>60||!(bayonetRetention()>0)||left<depth||right<depth)
    return {error:'Renseigne une implantation valide des baïonnettes et des plis latéraux assez profonds pour les recevoir.'};
   try{
    const shell=solve({width:input.width,height:input.height,thickness:input.thickness,E:m.E,nu:m.nu,
     pressure:pressure/1000,gamma:1,verticalForce:weight?1000*weight.weight*gammaG:0,levels:Array.from({length:input.attachments},(_,i)=>layout.first+i*layout.pitch),
     returns:{left,right,top,bottom},fixingOffsets:{left:left-bayonetRetention()-bayonet.radius,right:right-bayonetRetention()-bayonet.radius},
     targetStep:mesh().step,nx:mesh().nx,ny:mesh().ny,foldDivisions:mesh().foldDivisions,refineSupports:mesh().refineSupports,notchHeight:bayonetHeight(),excludeRadius:0});
    const deflection=shell.surfaceNodes.reduce((peak,node)=>Math.max(peak,Math.abs(node.w)),0);
    result={shell,E:m.E,nu:m.nu,notchHeight:bayonetHeight(),retention:bayonetRetention(),deflection,stress:shell.sigma,total:pressure*input.width*input.height/1e6};
   }catch(error){return {error:error.message};}
  }
  return {...result,pressure,weight,gammaG,verticalLoad:weight?weight.weight*gammaG:null};
 }
 let plottedCassette;
 function results(state,mode,factors,interactive=false,item=currentCase(state)){
  const r=snapshot(state,factors,!canopy&&interactive?options=>{
   const shell=solveCached(options);
   displayedShell={address:shellAddress(item,JSON.stringify(options)),shell};
   return shell;
  }:solveCached);
  if(r.error)return '<p class="admin-open admin-status">'+esc(r.error)+'</p>';
  if(r.frame)return '<p>Pression combinée · '+fmt(r.pressure,'kN/m²')+'</p>'+frameResults(record.frame,r.frame,state,mode,get(record,'deflectionLimit'),get(record,'strength'),{...resultView,interactive,caseName:item?.name,contributions:r.contributions});
  if(canopy&&mode==='reactions'){
   const L=get(record,'length'),wall=[0,0,0],tip=[-L,0,0],lines=[[wall,tip]];
   const fixed=record.support==='fixed',tie=record.support==='tie',end=tie?[0,0,L*Math.tan(get(record,'angle')*Math.PI/180)]:[-L,0,-get(record,'braceLength')];
   const supports=[{name:'Mur',point:wall,values:[-r.horizontal/1000,0,r.wall/1000,0,fixed?r.moment/1e6:0,0]}];
   if(!fixed){lines.push([tip,end]);supports.push({name:tie?'Ancrage du tirant':'Pied du poteau',point:end,values:[r.horizontal/1000,0,r.vertical/1000,0,0,0]});}
   return supportReactions(lines,supports);
  }
  const rows=[['Pression combinée',fmt(r.pressure,'kN/m²')+(!canopy&&r.pressure?(r.pressure>0?' · pression':' · dépression'):'')]];
  if(!canopy)rows.push(['Poids propre caractéristique de la tôle Gₖ',r.weight?fmt(r.weight.weight,'kN'):'Non repris dans ce cas'],
   ['Coefficient γG',fmt(r.gammaG)],['Effort vertical dû à la tôle, à reprendre par les appuis',r.weight?fmt(r.verticalLoad,'kN'):'—']);
  if(!canopy)rows.push(['Effort transversal transmis aux douilles · ΣY',fmt(r.shell.reactions.reduce((sum,q)=>sum+q.force,0)/1000,'kN')],['Effort vertical transmis aux douilles · ΣZ',fmt(r.shell.reactions.reduce((sum,q)=>sum+q.fz,0)/1000,'kN')]);
  if(!canopy&&state==='ELU'&&r.weight)rows.push(['Résistance des appuis','À déterminer à partir des caractéristiques de la douille, de l’axe et de leur fixation.']);
  if(!canopy&&hasReinforcements()&&r.weight)rows.push(['Renforts','Masse à déterminer à partir des sections et des longueurs.']);
  if(mode==='loads'){
   if(canopy)rows.push(['Charge linéique',fmt(r.q,'kN/m')],['Réaction verticale au mur',fmt(r.wall/1000,'kN')],
    ['Réaction verticale extérieure',fmt(record.support==='fixed'?0:r.vertical/1000,'kN')],['Effort horizontal au mur (valeur absolue)',fmt(Math.abs(r.horizontal)/1000,'kN')]);
   else rows.push(['Résultante sur le panneau',fmt(r.total,'kN')],['Effort transversal maximal par axe',fmt(Math.max(...r.shell.reactions.map(r=>Math.abs(r.force)))/1000,'kN')]);
  }else if(state==='ELU'){
   const m=canopy?null:material();
   const capacity=canopy?get(record,'strength'):m.gamma>0?m.fy/m.gamma:NaN;
   if(canopy)rows.push(['Moment dans le profil',fmt(r.moment/1e6,'kN·m')],['Effort axial dans le profil (valeur absolue)',fmt(Math.abs(r.horizontal)/1000,'kN')]);
   else rows.push(['Module E',fmt(m.E,'MPa')],['Limite caractéristique',fmt(m.fy,'MPa')]);
   rows.push([canopy?'Contrainte élastique maximale':'Von Mises maximale · entailles comprises',fmt(r.stress,'MPa')],['Résistance de calcul',fmt(capacity,'MPa')],
    ['Utilisation de la section',capacity>0?fmt(100*r.stress/capacity,'%'):'Résistance de calcul à renseigner']);
   if(!canopy&&r.shell.stressPeak){
    const peak=r.shell.stressPeak;
    const faces={left:'Retour gauche',right:'Retour droit',bottom:'Retour inférieur',top:'Retour supérieur',face:'Face principale'};
    rows.push(['Position du maximum de von Mises',faces[peak.name]+' · X '+fmt(peak.x,'mm')+' · Y '+fmt(peak.y,'mm')+' · Z '+fmt(peak.z,'mm')]);
   }
   if(canopy&&record.support!=='fixed'){
    const brace=get(record,'braceStrength');
    rows.push(['Effort axial de l’appui extérieur',fmt(r.axial/1000,'kN')],
     ['Utilisation de l’appui extérieur',brace>0?fmt(100*Math.abs(r.axial)/(1000*brace),'%'):'Résistance de calcul à renseigner']);
   }
  }else{
   const limit=canopy?get(record,'deflectionLimit'):(item?.deflectionMode==='ratio'?ratioLimit(item):Number(fixedLimit(item)));
   rows.push([!canopy?'Flèche transversale':record.support!=='fixed'?'Borne supérieure de la flèche verticale':'Flèche verticale',fmt(Math.abs(r.deflection),'mm')],
    [canopy?'Flèche admissible':'Déplacement maximal admissible',limit>0?(!canopy&&item?.deflectionMode==='ratio'?'L/'+item.deflectionDivisor+' · '+ratioText(item):fmt(limit,'mm')):'À renseigner dans Cas de charges ELU / ELS']);
   if(canopy&&record.support!=='fixed')rows.push(['Déplacement vertical de l’appui extérieur',fmt(r.settlement,'mm')]);
   if(limit>0)rows.push(['Utilisation du critère de flèche',fmt(100*Math.abs(r.deflection)/limit,'%')]);
  }
  if(!canopy)rows.push(['Maillage',mesh().label+' · '+r.shell.elementCount+' éléments de coque']);
  const summary=table(['Grandeur','Résultat'],rows)+(!canopy&&state==='ELU'&&mode!=='loads'?
   '<p>Le pic local peut changer de position et de valeur avec le pas du maillage, en particulier au contact des douilles et aux angles des plis. Compare plusieurs pas avant de retenir la contrainte maximale.</p>':'')+(!canopy&&r.shell?.largeDeflection?
   '<p class="admin-status">Le déplacement dépasse la demi-épaisseur. Les résultats élastiques de premier ordre doivent être confirmés par une analyse géométriquement non linéaire.</p>':'');
  if(canopy&&mode==='diagrams')return '<p>Cette étude utilise le modèle plan. Pour afficher les diagrammes 3D, ouvre Géométrie et modélise l’ossature en 3D.</p>'+summary;
  if(canopy)return summary;
  const width=get(record,'width'),height=get(record,'height');
  const geometry={width,height,count:get(record,'attachments'),bottomAxis:bottomAxis(),topAxis:topAxis(),seatHeight:bayonetHeight(),
   retention:bayonetRetention(),thickness:get(record,'thickness'),sideFolds:cassetteFolds().slice(0,2)};
  if(mode==='loads')return summary+cassetteAnchorMarkup(r,geometry);
  const plotted={...r,reinforcementLayout:reinforcementModel().layout,adhesiveThickness:Number(reinforcementConfig().adhesiveThickness)};
  if(interactive)plottedCassette=plotted;
  const anchors=state==='ELU'?cassetteAnchorMarkup(r,geometry,interactive):'';
  const saveControl=interactive?'<button type="button" data-save-cassette>'+ (savedShells.has(displayedShell.address)?'Résultat enregistré':'Enregistrer ce résultat')+'</button>':'';
  return saveControl+summary+cassetteFieldMarkup(plotted,{interactive,kind:state==='ELS'?'displacement':'stress',reinforcementCount:hasReinforcements()?get(record,'reinforcementCount'):0})+
   (anchors?'<details open><summary>Réactions dans les douilles et détail des entailles</summary>'+anchors+'</details>':'');
 }
 const adhesiveCase=()=>studyCases().find(c=>c.id===record.activeAdhesiveCase)??currentCase('ELU')??studyCases()[0];
 function adhesiveDiagram(rows,key,label,unit){
  const direction=key==='V'||key==='M'?1:-1;
  const max=Math.max(...rows.map(row=>Math.abs(row[key])))||1;
  const length=rows.at(-1).x;
  const points=rows.map(row=>[(25+460*row.x/length).toFixed(2),(65+direction*48*row[key]/max).toFixed(2)].join(',')).join(' ');
  return '<figure style="margin:0"><figcaption><strong>'+label+' ('+unit+')</strong></figcaption>'+
   '<svg viewBox="0 0 575 135" role="img" aria-label="'+label+'" style="width:100%;background:#f2f5f7;font:11px system-ui">'+
   '<line x1="25" x2="485" y1="65" y2="65" stroke="#8398a2"/><polyline points="'+points+'" fill="none" stroke="#176477" stroke-width="1.5"/>'+
   '<text x="492" y="20">'+esc(fmt(-direction*max,unit))+'</text><text x="492" y="115">'+esc(fmt(direction*max,unit))+'</text>'+
   '<text x="25" y="130">0</text><text x="485" y="130" text-anchor="end">'+esc(fmt(length,'mm'))+'</text></svg></figure>';
 }
 function reinforcementResults(interactive=true){
  const config=reinforcementConfig(),{layout,profile}=reinforcementModel();
  if(!layout)return '<p>Complète le profilé, les faces de collage et l’implantation dans Renforts.</p>';
  const preset=adhesivePreset(config);
  const adhesive={thickness:Number(config.adhesiveThickness),E:preset?.E??Number(config.adhesiveE),G:preset?.G??Number(config.adhesiveG)};
  if(Object.values(adhesive).some(value=>!(value>0)))return '<p>Renseigne l’épaisseur et les modules E et G du collage dans Renforts.</p>';
  const item=adhesiveCase();
  if(!item)return '<p>Ajoute un cas de charge ELU ou ELS.</p>';
  const chosen=Math.min(Math.max(0,Number(record.activeAdhesiveRib)||0),layout.levels.length-1);
  const picker=interactive?'<div class="form-grid"><label class="field">Cas de charge<select data-adhesive-case>'+
   selected(studyCases().map(c=>[c.id,c.name+' · '+c.state]),item.id)+'</select></label><label class="field">Renfort<select data-adhesive-rib>'+
   selected(layout.levels.map((level,i)=>[i,'Renfort '+(i+1)+' · '+fmt(level,'mm')]),chosen)+'</select></label></div>':'';
  const source=snapshot(item.state,resolvedCase(item).terms);
  if(source.error)return picker+'<p>'+esc(source.error)+'</p>';
  const height=get(record,'height'),length=get(record,'width'),sheetThickness=get(record,'thickness');
  const ribE=config.material.startsWith('1.')?200000:aluminium[config.material]?70000:210000;
  const cache=new Map();
  let results;
  try{
   results=layout.levels.map((level,i)=>{
    const low=i?(layout.levels[i-1]+level)/2:0,high=i+1<layout.levels.length?(level+layout.levels[i+1])/2:height;
    const tributary=high-low;
    if(!cache.has(tributary))cache.set(tributary,solveReinforcement({length,tributary,sheetThickness,sheetE:material().E,ribE,
     boundary:layout.boundary,contacts:layout.contacts,adhesive,pressure:source.pressure}));
    const calc=cache.get(tributary),peak=(key,sign=1)=>Math.max(0,...calc.rows.map(row=>sign*row[key]));
    const abs=key=>Math.max(peak(key),peak(key,-1));
    return {calc,tributary,tau:abs('tau'),tension:peak('sigma'),compression:peak('sigma',-1),
     shearLine:abs('qShear'),normalLine:abs('qNormal'),moment:abs('ribMoment'),axial:abs('ribAxial'),shear:abs('ribShear'),stress:abs('ribStress')};
   });
  }catch(error){return picker+'<p>'+esc(error.message)+'</p>';}
  const detail=results[chosen],rows=detail.calc.rows;
  const grade=config.material,temper=config.temper??materialForms[grade]?.[0][0];
  const mat=materialReference(grade,{shape:'PLATE',t:profile.t},temper);
  const fy=mat?.valid?mat.fy:!mat&&profile.t<=16?({S235:235,S355:355})[grade]:NaN;
  const gamma=Number(config.ribGamma),Av=Number(config.ribShearArea);
  const fyd=gamma>=1&&fy>0&&item.state==='ELU'?fy/gamma:NaN;
  const section=polygonProperties(layout.boundary);
  const fibres=Math.max(...layout.boundary.map(([,z])=>Math.abs(z-section.cz)));
  const flow=foldShear({midline:layout.midline,t:profile.t});
  const shearFactor=Math.max(...flow.segments.flatMap(s=>[Math.abs(s.q0[1]),Math.abs(s.q0[1]+s.dq[1]*s.l)]))/profile.t;
  const peakFactor=Math.max(shearFactor,Av>0?1/Av:0);
  const shearResistance=peakFactor>0?fyd/(Math.sqrt(3)*peakFactor):NaN;
  const utilization=(value,limit)=>limit>0?fmt(value/limit*100,'%'):'—';
  const etaCheck=preset?'<h4>Comparaison aux valeurs de référence '+esc(preset.eta)+'</h4>'+
   '<p><a href="'+esc(preset.url)+'" target="_blank" rel="noopener">'+esc(preset.eta)+'</a> · Traction '+fmt(preset.tension,'MPa')+
   ' · Cisaillement dynamique '+fmt(preset.shear,'MPa')+' · Cisaillement permanent '+fmt(preset.permanentShear,'MPa')+'.</p>'+
   table(['Renfort','Traction / référence','Cisaillement / référence dynamique'],
    results.map((r,i)=>[i+1,utilization(r.tension,preset.tension),utilization(r.tau,preset.shear)]))+
   '<p>Comparaison indicative. Ces ETA évaluent des mastics pour kits de vitrage collé. Le joint métal–métal de la cassette requiert sa propre justification, y compris l’interaction des efforts, l’adhérence sur les finitions et le cisaillement permanent.</p>':
   '<p>Pour une autre colle, la comparaison dépend des résistances de calcul documentées pour le joint.</p>';
  const plots=rows.map(row=>({...row,N:row.ribAxial/1000,V:row.ribShear/1000,M:row.ribMoment/1e6}));
  const stressChecks=[
   ['Nₓ + Mᵧ · contrainte normale',row=>row.ribStress/fyd],
   ['V𝓏 · cisaillement de paroi',row=>Math.sqrt(3)*Math.abs(row.ribShear)*peakFactor/fyd],
   ['Interaction Nₓ / Mᵧ / V𝓏',row=>Math.hypot(row.ribStress,Math.sqrt(3)*Math.abs(row.ribShear)*peakFactor)/fyd]
  ].map(([name,ratio])=>rows.reduce((peak,row)=>{
   const eta=ratio(row);
   return Number.isFinite(eta)&&eta>peak.eta?{name,eta,x:row.x}:peak;
  },{name,eta:-Infinity,x:NaN}));
  const etaMax=Math.max(...stressChecks.map(check=>check.eta));
  const badge=eta=>Number.isFinite(eta)?'<span class="facade-check-status '+(eta<=1?'passed">OK':'failed">Dépassé')+'</span>':'—';
  const elasticCheck=item.state==='ELU'?'<h4>Contrôle élastique ELU · Renfort '+(chosen+1)+'</h4>'+
   '<p>'+esc(grade??'')+' · γM '+fmt(gamma>=1?gamma:NaN)+' · fᵧ,d '+fmt(fyd,'MPa')+'</p>'+
   '<p>'+(stressChecks.every(check=>Number.isFinite(check.eta))?badge(etaMax)+' · η max. '+fmt(etaMax):'À compléter · vérifier la nuance, γM et la géométrie de la section.')+'</p>'+
   table(['Nᴿᵈ brut','Mᵧ,el,Rd','V𝓏,el,Rd'],[[fmt(fyd*section.A/1000,'kN'),fmt(fyd*section.Iy/fibres/1e6,'kN·m'),fmt(shearResistance/1000,'kN')]])+
   table(['Vérification','Taux η','Position du contrôle','Résultat'],stressChecks.map(({name,eta,x})=>[name,fmt(eta),fmt(x,'mm'),Number.isFinite(eta)?eta<=1?'OK':'Dépassé':'—'])):'';
  const barCheck='<h3>Contrôle statique des barres de renfort</h3>'+
   '<p>Repère local du renfort : x longitudinal, z normal à la cassette. Valeurs '+(item.state==='ELU'?'de calcul ELU':'du cas ELS')+'.</p>'+
   table(['Renfort','|Nₓ| max. (kN)','|V𝓏| max. (kN)','|Mᵧ| max. (kN·m)','|σₓ| max. (MPa)','Utilisation σₓ','Utilisation V𝓏'],
    results.map((r,i)=>[i+1,fmt(r.axial/1000),fmt(r.shear/1000),fmt(r.moment/1e6),fmt(r.stress),
     utilization(r.stress,fyd),utilization(r.shear,shearResistance)]))+
   (item.state==='ELU'?'<p>Résistance élastique fᵧ,d : '+(fyd>0?fmt(fyd,'MPa'):'à déterminer avec la nuance, l’épaisseur et γM du renfort')+
    ' · Résistance au cisaillement : '+fmt(shearResistance/1000,'kN')+'.</p>':'')+elasticCheck+
   '<h4>Diagrammes de la barre '+(chosen+1)+'</h4><p>'+effortDiagramLegend+'</p><div class="form-grid">'+
   adhesiveDiagram(plots,'N','Effort normal Nₓ','kN')+adhesiveDiagram(plots,'V','Effort tranchant V𝓏','kN')+
   adhesiveDiagram(plots,'M','Moment fléchissant Mᵧ','kN·m')+'</div>'+
   '<p>L’interaction combine les maxima de contrainte normale et de cisaillement sur la même section. Le modèle plan couvre Nₓ, Mᵧ et V𝓏. Le voilement, le flambement et la torsion restent à justifier.</p>';
  return picker+'<h3>Contrôle du collage</h3><p>'+esc(item.name+' · Pression : '+fmt(source.pressure,'kN/m²')+' · Largeur collée : '+fmt(detail.calc.bondWidth,'mm')+
   ' · Colle : '+(preset?.label??'Autre colle')+' · E : '+fmt(adhesive.E,'MPa')+' · G : '+fmt(adhesive.G,'MPa')+
   ' · Épaisseur : '+fmt(adhesive.thickness,'mm'))+'</p>'+
   table(['Renfort','Bande tributaire (mm)','|τ| max. (MPa)','Traction max. (MPa)','Compression max. (MPa)','|qτ| max. (kN/m)','|qσ| max. (kN/m)'],
    results.map((r,i)=>[i+1,fmt(r.tributary),fmt(r.tau),fmt(r.tension),fmt(r.compression),fmt(r.shearLine),fmt(r.normalLine)]))+
   '<h3>Distribution le long du renfort '+(chosen+1)+'</h3><div class="form-grid">'+
   adhesiveDiagram(rows,'tau','Cisaillement longitudinal τ','MPa')+adhesiveDiagram(rows,'sigma','Contrainte normale σ · traction positive','MPa')+
   adhesiveDiagram(rows,'qShear','Effort de cisaillement par mètre','kN/m')+adhesiveDiagram(rows,'qNormal','Effort normal par mètre','kN/m')+'</div>'+
   etaCheck+barCheck+
   '<p>Calcul indicatif séparé : deux poutres élastiques reliées par le collage continu. Bande de tôle simplement appuyée sur les rives, renfort libre aux extrémités. Contraintes moyennes sur la largeur collée. Les pics de bord, la torsion, le poids propre et les résistances du collage restent à vérifier.</p>';
 }
 function diagram(interactive=false){
  if(canopy){
   const support={fixed:'',tie:'<path d="M43 28L247 95" stroke="#a45228" stroke-width="3"/>',
    column:'<path d="M247 95v53h-17m17 0h17" stroke="#a45228" stroke-width="3"/>'}[record.support];
   const joint=record.support==='fixed'?'<path d="M38 80v30" stroke="#263f4b" stroke-width="5"/>':
    '<circle cx="45" cy="95" r="5" fill="white" stroke="#263f4b" stroke-width="2"/>';
   return '<svg viewBox="0 0 290 168" role="img" aria-label="Coupe de principe de la marquise"><path d="M17 16H41V151H17Z" fill="#d5dde1"/><path d="M42 95H247" stroke="#167c87" stroke-width="8"/>'+support+joint+
    '<path d="M43 124v6h204v-6" fill="none" stroke="#425867"/><text x="116" y="148" fill="#234650">'+esc(fmt(get(record,'length'),'mm'))+'</text></svg>';
  }
  return cassetteDrawing({interactive,width:get(record,'width'),height:get(record,'height'),
   folds:cassetteFolds(),
   count:get(record,'attachments'),seatHeight:bayonetHeight(),retention:bayonetRetention(),
   bottomAxis:bottomAxis(),topAxis:topAxis(),
   reinforcement:record.reinforcement,reinforcementCount:get(record,'reinforcementCount'),reinforcementLayout:reinforcementModel().layout,adhesiveThickness:Number(reinforcementConfig().adhesiveThickness)});
 }
 const annexLines=()=>String(record.plans??'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const annexList=(interactive=false)=>'<ul>'+annexLines().map(line=>'<li>'+(safePlan(line)?'<a href="'+esc(line)+'" target="_blank" rel="noopener">'+esc(line)+'</a>':esc(line))+'</li>').join('')+
  (record.files??[]).map((file,index)=>'<li>'+esc(file.name)+(interactive?' <button type="button" data-plan-download="'+index+'">Télécharger</button> <button type="button" data-plan-remove="'+index+'">Retirer</button>':'')+'</li>').join('')+'</ul>';
 const checksSummary=()=>{
  const cases=studyCases();
  const entries=cases.map(c=>{
   const outcome=snapshot(c.state,resolvedCase(c).terms);
   return '<li>'+esc(c.name+' · '+(outcome.error??'Combinaison calculée pour la géométrie saisie.'))+'</li>';
  });
  const service=snapshot('ELS');
  if(!canopy&&!service.error&&service.shell.largeDeflection){
   entries.push('<li>Le déplacement dépasse la moitié de l’épaisseur. Examiner la validité du calcul au premier ordre.</li>');
  }
  return '<ul>'+entries.join('')+'</ul>';
 };
 const plausibility=()=>{
  const {reviewed,activeCases,activeAdhesiveCase,activeAdhesiveRib,...inputs}=record;
  const cases=studyCases();
  if(!cases.length||cases.some(item=>snapshot(item.state,resolvedCase(item).terms).error))return null;
  return {project:project.id,tool:title,id:record.id,label:record.title||title,href:location.hash,
   signature:fingerprint([canopy?(record.frame?'marquise-poids-barres-v2':'folded-shell-v1'):'douilles-contact-libre-v3',inputs,cases.map(resolvedCase),actions.filter(action=>actionIds().includes(action.id)),canopy?(record.frame?profiles.filter(p=>record.frame.rows.some(r=>r.profile===p.id)):sectionProperties(record,profiles)):material()])};
 };
 const checks=()=>scopeNote()+checksSummary()+'<ul><li>Vérifier le signe des actions et les coefficients saisis.</li>'+
  (canopy?'<li>Vérifier les profils et les ancrages aux appuis, la stabilité et les cas de soulèvement.</li>':
   '<li>Vérifier l’arrachement aux entailles, l’écrasement des appuis, la rigidité dans le plan et les renforts collés. Une grande flèche par rapport à l’épaisseur requiert une analyse adaptée.</li>')+'</ul>';
 const notesOptions=()=>({annexKey:page+':'+record.id});
 async function report(button){
  const context=plausibility(),validation=validationFor(context);
  if(!validation)return;
  if(!validationFor(plausibility()))return;
  const element=(project.elements??[]).find(item=>item.id===record.element);
  const generalRows=[...(canopy?[['Nombre de marquises identiques',record.quantity??1]]:[['Numéro de la tôle',record.sheetNumber]]),['Intitulé',record.title],['Zone',record.zone],[canopy?'Élément':'Rattachement',canopy?element?.name:affiliationLabel(record.element)],['Auteur',record.author],['Date',record.date],['Hypothèses',record.notes]];
  const properties=canopy?sectionProperties(record,profiles):material();
  const geometryRows=canopy?[
   ['Structure porteuse',record.substrate],['Appuis',({fixed:'Encastrement',tie:'Rotule et tirant',column:'Rotule et poteau'})[record.support]],['Saillie',fmt(get(record,'length'),'mm')],['Largeur tributaire',fmt(get(record,'width'),'mm')],
   ['E / I / W / A',[fmt(properties.E,'MPa'),fmt(properties.I,'mm⁴'),fmt(properties.W,'mm³'),fmt(properties.A,'mm²')].join(' / ')],
   ...(record.support==='fixed'?[]:[['Appui extérieur L / E / A',[fmt(get(record,'braceLength'),'mm'),fmt(get(record,'braceE'),'MPa'),fmt(get(record,'braceArea'),'mm²')].join(' / ')],['Angle du tirant',record.support==='tie'?fmt(get(record,'angle'),'°'):'—']])
  ]:[
   ['Largeur × hauteur',[fmt(get(record,'width'),'mm'),fmt(get(record,'height'),'mm')].join(' × ')],['Matière',record.material+' '+(record.temper??'')],['Épaisseur',fmt(get(record,'thickness'),'mm')],
   ['Plis gauche / droit / haut / bas',cassetteFolds().map(value=>fmt(value,'mm')).join(' / ')],['Attaches par rive',record.attachments],
   ['Entaille · hauteur / retenue',[bayonetHeight(),bayonetRetention()].map(value=>fmt(value,'mm')).join(' / ')],
   ['Axes extrêmes depuis le bas / haut',[bottomAxis(),topAxis()].map(value=>fmt(value??NaN,'mm')).join(' / ')],
   ['Entraxe des fixations',get(record,'attachments')>1?fmt(bayonetAxes(get(record,'height'),get(record,'attachments'),bottomAxis(),topAxis(),bayonetHeight())?.pitch,'mm'):'—'],
   ['Renforts',[reinforcementConfig().type,reinforcementConfig().material,record.reinforcementCount,record.reinforcementNotes].filter(Boolean).join(' · ')],['Modèle','Coque pliée au premier ordre']
  ];
  const actionDetails=table(['Action','Valeur caractéristique','Unité'],areaActions.filter(a=>actionIds().includes(a.id)).map(a=>[a.name,a.value,a.unit]));
  const caseDetails=table(['Cas','État limite','Coefficients signés'],studyCases().map(c=>[c.name,c.state,
   Object.entries(resolvedCase(c).terms).filter(([,factor])=>Number(factor)).map(([id,factor])=>(id===deadLoad.id?'Poids propre':actions.find(a=>a.id===id)?.name||id)+' × '+factor).join(' · ')]));
  const perCase=(state,mode)=>studyCases().filter(item=>item.state===state).map(item=>
   '<h3>'+esc(item.name)+'</h3>'+results(state,mode,resolvedCase(item).terms,false,item)).join('');
  const geometry=canopy&&record.frame?
   frameView(record.frame,profiles,frameSelected,frameAngle,false)+table(['Ancrages au mur','Détail'],[[record.substrate,record.anchorDetail]]):
   table(['Champ','Valeur'],geometryRows)+diagram()+(canopy?'':materialSummary());
  const annexFiles=annexList(),notes=await toolNotesMarkup(project,record.id,title,studyNoteTitle(record.sheetNumber??record.number,record.title),notesOptions());
  const out=reportSection(tabTitles[0],table(['Champ','Valeur'],generalRows))+
   reportSection(tabTitles[1],actionDetails)+reportSection(tabTitles[2],caseDetails)+reportSection(tabTitles[3],geometry)+
   (canopy?reportSection(tabTitles[4],states.map(state=>perCase(state,'loads')).join('')):reportSection(tabTitles[10],reinforcementSketch(false)))+
   reportSection(tabTitles[5],perCase('ELU',canopy?'diagrams':undefined))+
   (canopy?reportSection(tabTitles[12],perCase('ELU','profiles'))+reportSection(tabTitles[11],perCase('ELU','reactions')):'')+
   reportSection(tabTitles[6],perCase('ELS',canopy?'diagrams':undefined))+
   (!canopy&&hasReinforcements()?reportSection(tabTitles[9],reinforcementResults(false)):'')+
   notes+reportSection(tabTitles[7],annexFiles)+reportSection(tabTitles[8],scopeNote()+checksSummary()+'<p>'+esc(attestationText)+'</p>');
  printReport(project,title+' · '+(record.title??''),out,{record,archive:button?.hasAttribute('data-archive-report')?{button,context,validation}:null});
 }
 const previewDrawing=()=>'<p class="muted">'+esc(sheetDimensions(record))+'</p>'+diagram(true);
 function render(){
  host.className='admin-dashboard';
  if(!record){
   host.innerHTML='<section class="panel"><div class="row between"><h2>'+(canopy?'Études du projet':'Tôles du projet')+'</h2><button class="primary compact" data-new-study>'+(canopy?'Nouvelle étude':'Ajouter')+'</button></div>'+
    studyList()+
    '<p data-study-status role="status"></p></section>';
   for(const container of host.querySelectorAll('[data-calculation-versions]')){
    bindCalculationVersions(host,{container,read:()=>records.find(item=>item.id===container.dataset.calculationVersions),
     refresh:render,write:next=>{
      next.reviewed=false;
      return persist(records.map(item=>item.id===next.id?next:item));
     }});
   }
   return;
  }
  const bodies=[general,actionPane,casePane,canopy?canopyGeometry:cassetteGeometry,()=>canopy&&record.frame?'<label class="field">Portance de la couverture<select data-roof-distribution>'+selected([['edges','Pannes et traverses · à 45°'],['purlins','Pannes seules · par bandes']],record.frame.roofDistribution||'edges')+'</select></label><label class="field">État limite<select data-load-state>'+selected(states.map(state=>[state,state]),loadState)+'</select></label>'+caseResult(loadState,'loads'):states.map(state=>'<h3>'+state+'</h3>'+caseResult(state,'loads')).join(''),
   ()=>caseResult('ELU',canopy?'diagrams':undefined),()=>caseResult('ELS',canopy?'diagrams':undefined),()=>notes('plans','Références ou liens vers les plans et annexes, un par ligne')+
    '<label class="field">Joindre des plans ou annexes (2 Mo au total)<input type="file" data-study-files multiple></label>'+annexList(true),checks,reinforcementResults,()=>group(reinforcementFields())+'<div data-reinforcement-sketch>'+reinforcementSketch(true)+'</div>',()=>caseResult('ELU','reactions'),()=>caseResult('ELU','profiles'),()=>'<div data-tool-notes></div>'];
  const cassetteResults=!canopy&&(active===5||active===6||active===9);
  const showPreview=!canopy&&!cassetteResults&&active!==7&&active!==13;
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a class="facade-sidebar-title" href="#'+page+'">'+esc(title)+'<span>Toutes les études</span></a><nav aria-label="Étapes du calcul">'+
   [0,1,2,3,10,4,5,12,11,6,9,13,7,8].filter(index=>index===11||index===12?canopy:index===4?canopy:index===10?!canopy:index!==9||!canopy&&hasReinforcements()).map(index=>
    '<button data-study-tab="'+index+'" '+(active===index?' aria-current="step"':'')+'>'+esc(tabTitles[index])+'</button>').join('')+
   '</nav></aside><div class="'+(showPreview?'metal-study-layout':'facade-content')+'"><section class="panel">'+
   (active===8?checks()+plausibilityMarkup(plausibility()):'<h2>'+esc(tabTitles[active])+'</h2><form data-metal-form>'+bodies[active]()+'</form>')+(active===8&&validationFor(plausibility())?reportButtons('data-study-report'):'')+'<p data-study-status role="status"></p></section>'+
   (showPreview?'<section class="panel metal-study-preview"><h2>Schéma de principe</h2><div data-study-drawing>'+previewDrawing()+'</div>'+scopeNote()+'</section>':'')+'</div></div>';
  mountToolNotes(host.querySelector('[data-tool-notes]'),project,record.id,title,studyNoteTitle(record.sheetNumber??record.number,record.title),notesOptions());
  const field=host.querySelector('[data-shell-field]');
  if(field)bindCassetteField(field,plottedCassette);
  host.querySelector('[data-metal-form]')?.addEventListener('submit',event=>event.preventDefault());
  host.querySelector('[data-plausibility]')?.addEventListener('submit',event=>{
   event.preventDefault();
   const error=savePlausibility(plausibility(),event.target);
   if(error)event.target.querySelector('[role=status]').textContent=error;
   else render();
  });
 }
 function update(changes,refresh=false){
  const next={...record,...changes};
  if(!('reviewed' in changes))next.reviewed=false;
  if(!persist(records.map(item=>item.id===next.id?next:item))){
   host.querySelector('[data-study-status]').textContent='Enregistrement impossible.';
   return;
  }
  record=next;
  if(refresh)render();
  else {
   const drawing=host.querySelector('[data-study-drawing]'),properties=host.querySelector('[data-cassette-material]');
   const weight=host.querySelector('[data-cassette-weight]');
   if(drawing)drawing.innerHTML=previewDrawing();
   const reinforcement=host.querySelector('[data-reinforcement-sketch]');
   if(reinforcement)reinforcement.innerHTML=reinforcementSketch(true);
   if(properties)properties.innerHTML=materialSummary();
   if(weight)weight.innerHTML=deadLoadInfo();
  }
 }
 function editDimension(cote){
  if(!cote.isConnected||cote.querySelector('foreignObject'))return;
  const {reinforcementDimension,frameDim,cassetteDimension:key}=cote.dataset;
  const label=frameDim?cote.querySelector('text:last-of-type'):null;
  const field=frameDim?host.querySelector('[data-frame-field="'+frameDim+'"]'):null;
  const value=frameDim?cote.dataset.value:(field?.value??cote.dataset.value);
  const x=label?Number(label.getAttribute('x')):cote.dataset.x;
  const y=label?Number(label.getAttribute('y')):cote.dataset.y;
  const name=foldKeys.includes(key)&&foldMode()==='same'?'foldCommon':key;
  const box=document.createElementNS('http://www.w3.org/2000/svg','foreignObject');
  box.setAttribute('x',frameDim&&x===8?4:Number(x)-33);
  box.setAttribute('y',Number(y)-17);
  box.setAttribute('width','66');
  box.setAttribute('height','27');
  const editor=document.createElement('input');
  editor.type='number';
  editor.step='any';
  editor.min='0';
  editor.value=value;
  editor.setAttribute('aria-label',cote.getAttribute('aria-label')||field?.closest('label')?.textContent.trim());
  editor.style.cssText='width:100%;height:25px;box-sizing:border-box;padding:1px 3px;text-align:center;font:14px system-ui;border:1px solid #125980;border-radius:3px;background:white';
  let cancelled=false;
  box.append(editor);
  if(frameDim){cote.parentNode.append(cote);cote.append(box);}else cote.replaceChildren(box);
  cote.removeAttribute('role');
  cote.removeAttribute('tabindex');
  editor.onkeydown=event=>{
   if(event.key!=='Escape'&&event.key!=='Enter')return;
   event.preventDefault();
   event.stopPropagation();
   cancelled=event.key==='Escape';
   editor.blur();
  };
  editor.onblur=()=>{
   const number=editor.valueAsNumber;
   if(frameDim){
    let error='';
    if(!cancelled&&number!==Number(value)){
     const frame=structuredClone(record.frame);
     const row=frame.rows.find(r=>r.id===cote.dataset.bar);
     try{setDimension(frame,row,frameDim,number);update({frame},true);}
     catch(e){error=e.message;}
    }
    if(cote.isConnected){
     box.remove();cote.setAttribute('role','button');cote.setAttribute('tabindex','0');
    }
    if(error)host.querySelector('[data-study-status]').textContent=error;
    return;
   }
   if(reinforcementDimension){
    const config=reinforcementConfig();
    const {profile,orientation,layout}=reinforcementModel();
    const height=get(record,'height'),count=get(record,'reinforcementCount');
    let changed=false,invalid=false;
    if(!cancelled&&Number.isFinite(number)&&number>=0&&number!==Number(value)&&layout){
     const field=reinforcementDimension==='top'&&count===1?'first':reinforcementDimension;
     const updated=withDistances(config,reinforcementDimension,String(number));
     if(reinforcementLayout(profile,orientation,updated,height,count)){
      update({reinforcementFold:updated});
      changed=record.reinforcementFold===updated;
      const input=host.querySelector('[name="reinforcement.'+field+'"]');
      if(changed&&input)input.value=updated[field];
      if(changed){
       for(const key of ['first','top']){
        const field=host.querySelector('[name="reinforcement.'+key+'"]');
        if(field)field.value=count===1&&key==='top'?String(height-Number(updated.first)):updated[key]??'';
       }
      }
     }else invalid=true;
    }
    if(!changed&&cote.isConnected)host.querySelector('[data-reinforcement-sketch]').innerHTML=reinforcementSketch(true);
    if(invalid){
     const status=document.createElement('p');
     status.setAttribute('role','alert');
     status.textContent='Cette cote fait se chevaucher les renforts ou sortir un renfort de la cassette.';
     host.querySelector('[data-reinforcement-sketch]').prepend(status);
    }
    host.querySelector('[data-reinforcement-dimension="'+reinforcementDimension+'"]')?.focus();
    return;
   }
   const allowsZero=foldKeys.includes(key);
   if(!cancelled&&Number.isFinite(number)&&(allowsZero?number>=0:number>0)&&number!==Number(value)){
    update({[name]:String(number)});
    const field=host.querySelector('[name="'+name+'"]');
    if(field)field.value=String(number);
   }else if(cote.isConnected)host.querySelector('[data-study-drawing]').innerHTML=previewDrawing();
  };
  editor.focus();
  editor.select();
 }
 host.onkeydown=event=>{
  if(camera.remove&&event.key==='Escape'){event.preventDefault();camera.remove=false;render();host.querySelector('[data-frame-remove-mode]')?.focus();return;}
  if(event.target.matches('[data-frame-dim],[data-frame-pick]')&&['Enter',' '].includes(event.key)){
   event.preventDefault();event.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;
  }
  const face=event.target.closest('[data-glue-face]');
  if(face&&['Enter',' '].includes(event.key)){event.preventDefault();glueFace(face);return;}

  const cote=event.target.closest('[data-cassette-dimension],[data-reinforcement-dimension]');
  if(!cote||event.target!==cote||!['Enter',' '].includes(event.key))return;
  event.preventDefault();
  editDimension(cote);
 };
 function glueFace(face){
  update({reinforcementFold:{...reinforcementConfig(),face:face.dataset.glueFace}});
  [...host.querySelectorAll('[data-glue-face]')].find(item=>item.dataset.glueFace===face.dataset.glueFace)?.focus();
 }
 let orbit=null,suppressClick=false;
 function redrawScene(){
  const svg=host.querySelector('[data-canopy-scene]');
  if(svg)svg.outerHTML=frameView(record.frame,profiles,frameSelected,frameAngle,true,{...camera,sceneOnly:true});
 }
 host.onwheel=e=>{
  const svg=e.target.closest('[data-canopy-scene]');
  if(!svg||e.target.closest('foreignObject'))return;
  e.preventDefault();
  const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const [x,y,w,h]=camera.box,delta=(e.deltaY||e.deltaX)*(e.deltaMode===1?16:e.deltaMode===2?400:1);
  const scale=Math.max(12,Math.min(2400,w*Math.exp(Math.max(-2,Math.min(2,delta*.002)))))/w;
  camera.box=[pos.x+(x-pos.x)*scale,pos.y+(y-pos.y)*scale,w*scale,h*scale];
  svg.setAttribute('viewBox',camera.box.join(' '));
 };
 host.onpointerdown=e=>{
  if(e.button!==0||!e.target.closest('[data-canopy-scene]')||e.target.closest('[data-frame-dim],foreignObject'))return;
  suppressClick=false;orbit={id:e.pointerId,x:e.clientX,y:e.clientY,az:frameAngle,el:camera.elevation};
 };
 host.onpointermove=e=>{
  if(!orbit||orbit.id!==e.pointerId||!(e.buttons&1))return;
  const dx=e.clientX-orbit.x,dy=e.clientY-orbit.y;
  if(!orbit.moved&&Math.hypot(dx,dy)<4)return;
  if(!orbit.moved){orbit.moved=true;host.setPointerCapture(e.pointerId);}
  frameAngle=orbit.az+dx*.45;camera.elevation=Math.max(-84,Math.min(84,orbit.el+dy*.35));
  redrawScene();
 };
 host.onpointerup=e=>{
  if(orbit?.id!==e.pointerId)return;
  suppressClick=!!orbit.moved;orbit=null;
  if(host.hasPointerCapture(e.pointerId))host.releasePointerCapture(e.pointerId);
  if(suppressClick)setTimeout(()=>{suppressClick=false;},0);
 };
 host.onpointercancel=()=>{orbit=null;suppressClick=false;};
 host.onclick=async event=>{
  if(suppressClick)return;
  const createProfile=event.target.closest('[data-new-canopy-profile]');
  if(createProfile&&canopy&&openCatalogueProfile){
   const studyId=record.id,memberId=createProfile.dataset.newCanopyProfile;
   await openCatalogueProfile({
    commit(candidate){
     if(!host.isConnected||record.id!==studyId)return false;
     const matching=profiles.find(item=>Object.keys(candidate).every(key=>key==='id'||candidate[key]===item[key]));
     const profile=matching??candidate;
     const next={...record,reviewed:false};
     if(memberId){
      const frame=structuredClone(record.frame),member=frame?.rows.find(item=>item.id===memberId);
      if(!member)return false;
      member.profile=profile.id;
      delete member.properties;
      next.frame=frame;
     }else next.profile=profile.id;
     if(!persist(records.map(item=>item.id===studyId?next:item),matching?undefined:profile))return false;
     if(!matching)profiles=[...profiles,profile];
     record=next;
     frameSelected=memberId;
     return true;
    },
    refresh(){
     render();
     host.querySelector('[data-new-canopy-profile]')?.focus({preventScroll:true});
     host.querySelector('[data-study-status]').textContent='Profilé du projet affecté.';
    }
   });
   return;
  }
  if(event.target.closest('[data-show-joint]')){camera.focusJoint=event.target.closest('[data-joint]').dataset.joint;redrawScene();return;}
  if(event.target.closest('[data-camera-fit]')){frameAngle=32;camera.elevation=25;camera.box=[0,0,800,410];redrawScene();return;}
  if(event.target.closest('[data-start-frame]')){
   const frame=initialFrame();
   if(get(record,'length')>0)for(const r of frame.rows.filter(r=>r.kind==='purlin'))r.length=get(record,'length');
   for(const r of frame.rows)r.profile=record.profile||'';
   update({frame},true);return;
  }
  if(event.target.closest('[data-frame-remove-mode]')){
   camera.remove=!camera.remove;render();host.querySelector('[data-frame-remove-mode]')?.focus();return;
  }
  if(event.target.closest('[data-study-tab]'))camera.remove=false;
  const frameAction=event.target.closest('[data-frame-add],[data-frame-remove],[data-frame-pick],[data-frame-dim]');
  if(frameAction&&record.frame){
   const frame=structuredClone(record.frame);
   const picked=frameAction.dataset.framePick;
   const row=frame.rows.find(r=>r.id===(picked||frameSelected))||frame.rows[0];
   if(picked&&!camera.remove){
    frameSelected=frameAction.dataset.framePick;render();
    const card=host.querySelector('[data-canopy-card]');
    card?.querySelector('[data-frame-field="profile"]')?.focus({preventScroll:true});
    if(card&&card.getBoundingClientRect().top>window.innerHeight)card.scrollIntoView({block:'nearest'});
    return;
   }
   if(frameAction.dataset.frameDim){
    editDimension(frameAction);return;
   }else if(frameAction.hasAttribute('data-frame-add')){
    camera.remove=false;const next=addMember(frame,frameAction.dataset.frameAdd);frame.rows.push(next);frameSelected=next.id;
   }else{
    const linked=frame.rows.filter(r=>[r.parent,r.intersection,r.from,r.to].includes(row.id));
    if(linked.length){
     host.querySelector('[data-removal-status]').textContent=row.id+' porte ou positionne '+linked.map(r=>r.id).join(', ')+'. Réaffecte ou retire ces éléments avant de supprimer '+row.id+'.';return;
    }
    camera.remove=false;
    frame.rows=frame.rows.filter(r=>r.id!==row.id);for(const b of frame.rows)if(b.joints)delete b.joints[row.id];frameSelected=frame.rows[0]?.id||'';
   }
   update({frame},true);return;
  }

  const face=event.target.closest('[data-glue-face]');
  if(face){glueFace(face);return;}

  const cote=event.target.closest('[data-cassette-dimension],[data-reinforcement-dimension]');
  if(cote){editDimension(cote);return;}
  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-save-cassette')){
   const {address,shell}=displayedShell;
   button.disabled=true;
   try{await storedSheetResult(address,shell);savedShells.add(address);button.textContent='Résultat enregistré';}
   catch{button.disabled=false;button.textContent='Enregistrement impossible · Réessayer';}
   return;
  }
  if(button.hasAttribute('data-new-study')){
   const next={...(canopy?{...canopyDefaults,frame:initialFrame()}:cassetteDefaults),id:uid(),title:title+' '+(records.length+1)};
   if(persist([...records,next]))location.hash='#'+page+'/'+encodeURIComponent(next.id);
   else host.querySelector('[data-study-status]').textContent='Enregistrement impossible.';
  }
  if(button.dataset.studyTab!==undefined){
   const next=Number(button.dataset.studyTab);
   const cases=next===8?studyCases():next===9?[adhesiveCase()].filter(Boolean):next===5||next===6?[currentCase(next===5?'ELU':'ELS')].filter(Boolean):[];
   queueCalculation(cases,()=>{active=next;render();host.querySelector('[aria-current=step]')?.focus();});
   return;
  }
  if(button.dataset.sheetOpen){
   location.hash=button.dataset.sheetOpen;
   return;
  }
  if(button.hasAttribute('data-sheet-sort')){
   sheetDescending=!sheetDescending;
   render();
   host.querySelector('[data-sheet-sort]')?.focus();
   return;
  }
  if(button.hasAttribute('data-study-report'))queueCalculation(studyCases(),()=>report(button).catch(error=>{const status=host.querySelector('[data-study-status]');if(status)status.textContent=error.message;}));
  if(button.dataset.wind){
   const ids=new Set(actionIds()),id=button.dataset.wind;
   if(ids.has(id))ids.delete(id);else ids.add(id);
   update({actionIds:[...ids]},true);
   return;
  }
  if(button.matches('[data-add-case],[data-delete-case],[data-factor-preset]')){
   const cases=studyCases();
   if(button.hasAttribute('data-add-case'))saveStudyCases([...cases,{...newLoadCase(cases,button.dataset.addCase,uid()),...(button.dataset.addCase==='ELS'&&!canopy?{deflectionLimit:''}:{})}]);
   else if(button.dataset.deleteCase)saveStudyCases(cases.filter(c=>c.id!==button.dataset.deleteCase));
   else{
    const id=button.closest('[data-case]').dataset.case;
    const action=includedActions().find(a=>a.id===button.dataset.factorPreset);
    saveStudyCases(cases.map(c=>c.id===id?{...c,terms:{...c.terms,[action.id]:factorFor(action,resolvedCase(c))}}:c));
   }
   return;
  }
  if(button.dataset.planDownload!==undefined){
   const file=record.files[Number(button.dataset.planDownload)];
   const a=document.createElement('a');
   a.href=file.data;a.download=file.name;a.click();
  }
  if(button.dataset.planRemove!==undefined&&confirm('Retirer cette annexe ?')){
   update({files:record.files.filter((_,index)=>index!==Number(button.dataset.planRemove))},true);
  }
 };
 host.oninput=event=>{
  const input=event.target;
  if(input.hasAttribute('data-els-limit')){
   if(input.validity.valid){
    const updated=studyCases().map(item=>item.id===input.dataset.elsLimit?{...item,
     [item.deflectionMode==='ratio'?'deflectionDivisor':'deflectionLimit']:input.value}:item);
    saveStudyCases(updated,false);
    const output=input.closest('td').querySelector('[data-els-derived]');
    if(output)output.textContent=ratioText(updated.find(item=>item.id===input.dataset.elsLimit));
   }
   return;
  }
  if(!input.validity?.valid||input.dataset.combo)return;
  if(input.matches('[data-case-name],[data-factor]')){
   const id=input.closest('[data-case]').dataset.case;
   saveStudyCases(studyCases().map(c=>c.id===id?input.hasAttribute('data-case-name')?{...c,name:input.value}:
    {...c,terms:{...c.terms,[input.dataset.factor]:input.value}}:c),false);
   return;
  }
  if(input.dataset.selectAction){
   const id=input.dataset.selectAction;
   const ids=new Set(actionIds());
   if(input.checked)ids.add(id);else ids.delete(id);
   update({actionIds:[...ids]});
   return;
  }
  if(input.name?.startsWith('reinforcement.')){
   const key=input.name.split('.')[1],config=withDistances(reinforcementConfig(),key,input.value);
   if(key==='type'){
    delete config.face;
    if(config.type==='UC')config.C=12;
   }
   if(key==='material'){delete config.temper;delete config.tool;}
   update({reinforcementFold:config},['type','material','adhesiveProduct'].includes(key));
   return;
  }
  if(!input.name)return;
  const changes={[input.name]:input.type==='checkbox'?input.checked:input.value};
  if(input.name==='foldMode'&&input.value==='separate'&&foldKeys.every(key=>record[key]==null||record[key]===''))
   for(const key of foldKeys)changes[key]=sharedFold()??'';
  if(input.name==='material')changes.temper=materialForms[input.value]?.[0][0]??'';
  update(changes,['support','profile','material','reinforcement','foldMode','reviewed'].includes(input.name));
 };
 host.onchange=async event=>{
  const target=event.target;
  if(target.hasAttribute('data-roof-distribution')){update({frame:{...record.frame,roofDistribution:target.value}},true);return;}
  if(target.hasAttribute('data-load-state')){loadState=target.value;render();return;}
  if(target.hasAttribute('data-load-toggle')){
   const group=target.closest('[data-load-overview]').querySelector('[data-load-layer="'+target.dataset.loadToggle+'"]');
   if(group)group.style.display=target.checked?'':'none';
   return;
  }
  if(target.hasAttribute('data-canopy-result')){
   const key=target.dataset.canopyResult;
   if(!target.validity.valid)return;
   resultView[key]=target.type==='checkbox'?target.checked:target.value;
   render();return;
  }
  if(target.hasAttribute('data-frame-rotation')){frameAngle=Number(target.value);render();return;}
  const jointField=target.closest('[data-joint]');
  if(jointField&&(target.hasAttribute('data-joint-basis')||target.hasAttribute('data-joint-dof'))){
   const [crossId,purlinId]=jointField.dataset.joint.split('|'),frame=structuredClone(record.frame);
   const cross=frame.rows.find(b=>b.id===crossId);
   const joints=cross.joints??={},j=joints[purlinId]??={basis:'global',locked:Array(6).fill(true)};
   if(target.hasAttribute('data-joint-basis')){
    if((j.basis==='purlin')!==(target.value==='purlin'))for(const i of [0,3])[j.locked[i],j.locked[i+1]]=[j.locked[i+1],j.locked[i]];
    j.basis=target.value;
   }else j.locked[Number(target.dataset.jointDof)]=target.checked;
   camera.focusJoint=jointField.dataset.joint;update({frame},true);return;
  }
  if(target.hasAttribute('data-brace-dof')||target.dataset.frameField==='jointBasis'){
   const frame=structuredClone(record.frame),row=frame.rows.find(r=>r.id===frameSelected)||frame.rows[0];
   const j=row.connection??={basis:'global',locked:Array(6).fill(true)};
   if(target.dataset.frameField==='jointBasis'){
    if(j.basis!==target.value&&frame.rows.find(p=>p.id===row.parent)?.kind==='purlin')
     for(const i of [0,3])[j.locked[i],j.locked[i+1]]=[j.locked[i+1],j.locked[i]];
    j.basis=target.value;
   }else j.locked[Number(target.dataset.braceDof)]=target.checked;
   update({frame},true);return;
  }
  if(target.dataset.frameProperty){
   const frame=structuredClone(record.frame),row=frame.rows.find(r=>r.id===frameSelected)||frame.rows[0];
   if(!target.validity.valid)return;
   row.properties={...row.properties};
   if(target.value==='')delete row.properties[target.dataset.frameProperty];
   else row.properties[target.dataset.frameProperty]=target.type==='number'?target.valueAsNumber:target.value;
   update({frame},true);return;
  }
  if(target.dataset.frameField){
   const key=target.dataset.frameField;
   if(key==='selected'){frameSelected=target.value;render();return;}
   const frame=structuredClone(record.frame),row=frame.rows.find(r=>r.id===frameSelected)||frame.rows[0];
   if(['profile','parent','face','anchor','position','from','to','intersection'].includes(key)){
    if(key==='parent')changeCarrier(frame,row,target.value);else row[key]=target.value;
    if(key==='profile')delete row.properties;
    if(key==='position'&&row.position==='between'){
     const axes=frame.rows.filter(r=>r.kind==='purlin').sort((a,b)=>a.x-b.x);
     if(axes.length<2){host.querySelector('[data-study-status]').textContent='Ajoute deux pannes pour choisir leurs axes.';target.value=record.frame.rows.find(r=>r.id===row.id).position||'axis';return;}
     row.from=axes[0].id;row.to=axes.at(-1).id;
    }
    if(key==='position'&&row.position!=='between'){delete row.from;delete row.to;}
   }
   else try{setDimension(frame,row,key,target.valueAsNumber);}catch(e){host.querySelector('[data-study-status]').textContent=e.message;return;}
   update({frame},true);return;
  }
  if(target.hasAttribute('data-study-files')){
   const files=[...target.files],existing=record.files??[];
   const bytes=[...files,...existing].reduce((sum,file)=>sum+file.size,0);
   if(bytes>2*1024*1024){
    host.querySelector('[data-study-status]').textContent='La taille totale des annexes dépasse 2 Mo.';
    return;
   }
   target.disabled=true;
   try{
    const prepared=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
     const reader=new FileReader();
     reader.onerror=reject;
     reader.onload=()=>resolve({name:file.name,size:file.size,data:reader.result});
     reader.readAsDataURL(file);
    })));
    if(host.isConnected)update({files:[...(record.files??[]),...prepared]},true);
   }catch{
    host.querySelector('[data-study-status]').textContent='Lecture des annexes impossible.';
   }finally{target.disabled=false;}
   return;
  }
  if(target.matches('[data-case-state],[data-sia-mode],[data-case-leading],[data-sia-favourable]')){
   const id=target.closest('[data-case]').dataset.case;
   const change=target.hasAttribute('data-case-state')?{state:target.value,siaMode:'manual'}:
    target.hasAttribute('data-sia-mode')?{siaMode:target.value}:
    target.hasAttribute('data-case-leading')?{leading:target.value}:{favourable:target.checked};
   saveStudyCases(studyCases().map(c=>c.id===id?{...c,...change}:c));
   return;
  }
  if(target.hasAttribute('data-adhesive-case')){
   const item=studyCases().find(item=>item.id===target.value);
   if(item)queueCalculation([item],()=>update({activeAdhesiveCase:item.id,reviewed:record.reviewed},true));
   return;
  }
  if(target.hasAttribute('data-adhesive-rib')){
   update({activeAdhesiveRib:Number(target.value),reviewed:record.reviewed},true);
   return;
  }
  if(target.hasAttribute('data-els-mode')){
   const id=target.closest('[data-case]').dataset.case;
   saveStudyCases(studyCases().map(item=>item.id===id?{...item,deflectionMode:target.value}:item));
   const row=[...host.querySelectorAll('[data-case]')].find(row=>row.dataset.case===id);
   row?.querySelector('[data-els-limit]')?.focus();
   return;
  }
  if(target.dataset.studyResult){
   const item=studyCases().find(item=>item.id===target.value&&item.state===target.dataset.studyResult);
   if(item)queueCalculation([item],()=>update({activeCases:{...record.activeCases,[item.state]:item.id},reviewed:record.reviewed},true));
   return;
  }
  if(target.hasAttribute('data-import-case')){
   const source=(project.combos??[]).find(c=>c.id===target.value);
   if(!source)return;
   if(source.terms.some(term=>!areaActions.some(action=>action.id===term.action))){
    host.querySelector('[data-study-status]').textContent='Ce cas contient des actions non surfaciques.';
    return;
   }
   const id=uid();
   update({actionIds:[...new Set([...actionIds(),...source.terms.map(term=>term.action)])],
    loadCases:[...studyCases(),{id,name:source.name,state:source.state,terms:Object.fromEntries(source.terms.map(t=>[t.action,t.factor]))}],
    activeCases:{...record.activeCases,[source.state]:id}},true);
   return;
  }
 };
 if(!canopy&&active===8){
  active=0;render();
  queueCalculation(studyCases(),()=>{active=8;render();});
 }else render();
}
