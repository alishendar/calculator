import {esc} from './facade-report.mjs';

const materials={
 zinc:'Acier électrozingué',galvanized:'Acier galvanisé à chaud',
 'duplex-steel':'Acier duplex (galvanisé à chaud et thermolaqué)',steel:'Acier brut','painted-steel':'Acier peint ou thermolaqué',
 stainless:'Acier inoxydable','stainless-a2':'Inox A2','stainless-a4':'Inox A4','stainless-a8':'Inox A8',
 aluminium:'Aluminium','anodized-aluminium':'Aluminium éloxé (anodisé)','painted-aluminium':'Aluminium thermolaqué',
 copper:'Cuivre',brass:'Laiton',
 other:'Autre / matériau à confirmer'
};
const base={
 galvanized:'zinc','duplex-steel':'zinc','painted-steel':'steel',
 'painted-aluminium':'aluminium','anodized-aluminium':'aluminium',
 'stainless-a2':'stainless','stainless-a4':'stainless','stainless-a8':'stainless'
};
const material=(key)=>base[key]??key;
const environments={
 location:{'':'À préciser',dry:'Intérieur sec',humid:'Intérieur humide ou condensation',
 sheltered:'Extérieur abrité',outside:'Extérieur exposé',chemical:'Atelier chimique ou laboratoire'},
 stagnant:'Eau stagnante possible',chlorides:'Sels ou chlorures',acid:'Vapeurs acides',
 wash:'Lavages fréquents',aggressive:'Autre exposition agressive',inspection:'Inspection difficile'
};
const numberFormat=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2});
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0;

export function materialFromAssembly(materialName,grade=''){
 const inox=/^A([248])L?(?:\s*[-–]|$)/i.exec(String(grade??'').trim());
 if(inox)return 'stainless-a'+inox[1];
 if(materialName==='Inox')return 'stainless';
 if(materialName==='Aluminium')return 'aluminium';
 if(materialName==='Acier'||/^\d+\.\d+$/.test(grade))return 'steel';
 return '';
}

function assessment(first,second,contact,environment){
 const chemical=environment.location==='chemical'||environment.acid||environment.aggressive;
 const favorable=message=>({status:chemical?'caution':'pass',message});
 if(contact==='isolated')return favorable('Couplage interrompu si l’isolation électrique est continue et durable.');
 if(!materials[first]||!materials[second]||first==='other'||second==='other')
  return {status:'missing',message:'Matériau ou finition à confirmer.'};
 if(!contact||!environment.location)return {status:'missing',message:'Contact électrique ou exposition à préciser.'};
 const a=material(first), b=material(second);
 if(a===b)return favorable('Même famille métallique au contact. Surveiller la corrosion du revêtement et la rétention d’eau.');
 if(environment.location==='dry'&&!environment.stagnant&&!environment.chlorides&&!environment.wash&&!environment.acid&&!environment.aggressive)
  return favorable('Risque galvanique limité tant que l’interface reste sèche.');
 if([a,b].includes('zinc')&&[a,b].includes('aluminium'))
  return {status:'risk',message:'Zinc / aluminium · vigilance en présence d’eau. Vérifier la tenue du zingage, les chants nus et le drainage. Si l’interface reste mouillée, étudier une isolation électrique continue.'};
 return {status:'risk',message:'Couple dissemblable en présence possible d’électrolyte. Vérifier les surfaces réellement mouillées et prévoir une isolation durable ou un matériau compatible.'};
}
export const pairAssessment=(...args)=>assessment(...args).message;
const verdictLabels={pass:'Favorable sous conditions',missing:'Données à compléter',risk:'Risque à traiter',caution:'Exposition chimique à vérifier'};

const checkbox=(key,label,checked)=>'<label class="mc-check"><input type="checkbox" data-mc="'+key+'"'+(checked?' checked':'')+'><span>'+label+'</span></label>';
const select=(key,label,values,value)=>'<label class="field">'+label+'<select data-mc="'+key+'">'+
 Object.entries(values).map(([k,v])=>'<option value="'+k+'"'+(k===(value??'')?' selected':'')+'>'+v+'</option>').join('')+'</select></label>';
const dimension=(key,label,value,integer=false)=>'<label class="field">'+label+'<input type="number" data-mc="'+key+'" min="'+(integer?'1':'0.01')+'" step="'+(integer?'1':'any')+'" value="'+esc(value??'')+'"></label>';
const contacts={'':'À confirmer',direct:'Contact conducteur possible',isolated:'Isolation électrique continue confirmée'};
const finishes={
 '':'À confirmer',bare:'Métal de base exposé',zinc:'Électrozingué',galvanized:'Galvanisé à chaud',
 'duplex-steel':materials['duplex-steel'],paint:'Peint ou thermolaqué',
 'anodized-aluminium':materials['anodized-aluminium'],other:'Autre finition'
};
const neutralFinish={'':'Consulter la référence produit',...Object.fromEntries(Object.entries(materials))};
const headShapes={'':'À préciser',standard:'Tête standard',wide:'Tête large',countersunk:'Tête fraisée'};
function surface(part,finish){
 if(finish==='bare')return part.material;
 if(finish==='paint')return ({steel:'painted-steel',aluminium:'painted-aluminium'})[part.material]??'other';
 return finish;
}

const mm=value=>positive(value)?numberFormat.format(value)+' mm':'à renseigner';
function assemblyDiagram(parts,type,state,fastener){
 const colors=['#58a6d1','#e7af55','#88b793'];
 const hasFixing=type!=='none';
 const quantity=Number(fastener?.quantity??state.quantity);
 const diameter=fastener?.diameter??state.diameter;
 const grip=fastener?.grip??state.grip;
 const count=hasFixing?Math.max(1,Math.min(4,Math.trunc(quantity)||1)):0;
 const centers=Array.from({length:count},(_,i)=>240+(i-(count-1)/2)*55);
 const bottom=114+parts.length*25;
 const radius=positive(diameter)?Math.min(12,Math.max(5,Number(diameter)*.85)):6;
 const headRadius=radius*(state.head==='wide'?2.4:1.8);
 const edge=(points,fill,opacity=1)=>`<polygon points="${points}" fill="${fill}" fill-opacity="${opacity}" stroke="#36566b" stroke-width="1.25"/>`;
 const ellipse=(x,y,r,fill,stroke='#344b60')=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${Math.max(3,r*.38)}" fill="${fill}" stroke="${stroke}"/>`;
 const dim=(x1,y1,x2,y2,label,tx,ty,extensions='')=>`<g stroke="#27455d" stroke-width="1" fill="none">${extensions}<path d="M${x1} ${y1}L${x2} ${y2}" marker-start="url(#mc-arrow)" marker-end="url(#mc-arrow)"/></g><text x="${tx}" y="${ty}" fill="#1b3549" font-weight="650">${esc(label)}</text>`;
 const shafts=centers.map(x=>`<g><rect x="${x-radius}" y="89" width="${radius*2}" height="${bottom-75}" rx="3" fill="#526980" stroke="#243d52"/><path d="M${x-radius/2} 90V${bottom+10}" stroke="#c1d3de" stroke-width="2"/>${type==='sheet'?edge(`${x-radius},${bottom+10} ${x+radius},${bottom+10} ${x},${bottom+24}`,'#526980'):ellipse(x,bottom+11,type==='rivet'?radius*1.5:radius,'#647c91')}</g>`).join('');
 const stack=parts.map((part,i)=>{
  const y=84+i*25;
  const face=edge(`104,${y+50} 359,${y+50} 412,${y} 157,${y}`,colors[i],.27);
  const thickness=edge(`104,${y+50} 359,${y+50} 359,${y+64} 104,${y+64}`,colors[i],.52)+
   edge(`359,${y+50} 412,${y} 412,${y+14} 359,${y+64}`,colors[i],.46);
  const collars=centers.map(x=>ellipse(x,y+28,radius+2,state['fastenerContact'+i]==='isolated'?'#d9f5ee':'none',state['fastenerContact'+i]==='isolated'?'#237b75':'#b33645')).join('');
  const interfaceLine=i<parts.length-1?`<path d="M108 ${y+62}H356" stroke="${state['contact'+i]==='isolated'?'#237b75':'#b33645'}" stroke-width="3.5" stroke-dasharray="5 3"/>`:'';
  return face+thickness+collars+interfaceLine+`<text x="115" y="${y+61}" fill="#1b3549" font-weight="650">${esc(part.label)}</text>`;
 }).reverse().join('');
 const heads=centers.map(x=>{
  const collar=ellipse(x,108,headRadius+3,state.washer&&type==='sheet'?'#d9f5ee':'#f6c5c6',state.washer&&type==='sheet'?'#237b75':'#b33645');
  const head=type==='metric'&&state.head!=='countersunk'?
   edge(`${x-headRadius},100 ${x-headRadius*.55},93 ${x+headRadius*.55},93 ${x+headRadius},100 ${x+headRadius*.55},107 ${x-headRadius*.55},107`,'#8ba0b3'):
   ellipse(x,100,headRadius,'#8ba0b3');
  return collar+head;
 }).join('');
 const last=centers.at(-1);
 const shape=state.head?headShapes[state.head]:'Tête schématique';
 const fixingLabel=hasFixing?(quantity>0?quantity+' × ':'')+({metric:'vis métrique',sheet:'vis à tôle',rivet:'rivet'})[type]+' · '+shape:'Sans fixation';
 return `<figure style="margin:.65rem 0;max-width:48rem">
  <svg viewBox="0 0 560 268" width="100%" role="img" aria-label="Vue en perspective cotée de l’empilage translucide" style="display:block;background:#f5f8fa;border:1px solid #cbd8e0;border-radius:.4rem;font:12px system-ui">
   <defs><marker id="mc-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4 0 8Z" fill="#27455d"/></marker></defs>
   <text x="20" y="26" fill="#1b3549" font-size="14" font-weight="700">${esc(fixingLabel)}</text>
   ${shafts+stack+heads}
   ${dim(104,224,359,224,mm(state.width0),191,243,'<path d="M104 199V230M359 199V230"/>')}
   ${dim(88,132,141,82,mm(state.height0),26,105,'<path d="M82 132H104M137 82H157"/>')}
   ${hasFixing?dim(443,112,443,bottom,'Serrage',453,134,`<path d="M414 112H450M362 ${bottom}H450"/>`)+
    `<text x="453" y="151" fill="#1b3549">${esc(mm(grip))}</text>`+
    dim(last-radius,70,last+radius,70,'Ø '+mm(diameter),last+18,66,`<path d="M${last-radius} 64V92M${last+radius} 64V92"/>`):''}
  </svg>
  <figcaption>Vue de principe hors échelle. Rouge : interfaces et appuis à contrôler. Vert : isolation renseignée ou rondelle représentée. Les cotes en plan correspondent à la première interface.${quantity>4?' Quatre fixations sont représentées.':''}</figcaption>
 </figure>`;
}

export function mountMaterialCompatibility(host,{assembly,storage='sottas-compatibilite-materiaux'}={}){
 let state={};
 try{state=JSON.parse(localStorage.getItem(storage))??{};}catch{}
 const standalone=!assembly;
 const parts=assembly?.plates??Array.from({length:state.partCount==='3'?3:2},(_,i)=>({label:'Pièce '+(i+1)}));
 const pairs=parts.slice(1).map((_,i)=>i);
 const fastenerTypes={none:'Sans fixation',metric:'Vis métrique',sheet:'Vis à tôle',rivet:'Rivet'};
 const fastenerType=assembly?.fastener.type??state.type??'none';
 const active=standalone||state.enabled;
 const plateMaterial=i=>standalone?state['material'+i]:surface(parts[i],state['finish'+i]);
 const fastenerMaterial=assembly?.fastener.material?
  surface(assembly.fastener,state.fastenerFinish):state.fastenerMaterial;
 const plateFields=parts.map((p,i)=>standalone?
  select('material'+i,p.label,{'':'À préciser',...materials},state['material'+i]):
  '<fieldset><legend>'+esc(p.label)+'</legend><p>'+esc(p.description)+'</p>'+
  select('finish'+i,'Finition au contact',finishes,state['finish'+i])+'</fieldset>').join('');
 const fastenerFields=assembly?
  '<p>'+esc(assembly.fastener.description)+'</p>'+
  (assembly.fastener.material?
   select('fastenerFinish','Finition de la fixation au contact',finishes,state.fastenerFinish??(material(assembly.fastener.material)==='stainless'?'bare':'')):
   select('fastenerMaterial','Matériau ou finition de la fixation',neutralFinish,state.fastenerMaterial)):
  select('type','Type de fixation',fastenerTypes,fastenerType)+(fastenerType==='none'?'':
   select('fastenerMaterial','Matériau ou finition de la fixation',neutralFinish,state.fastenerMaterial)+
   dimension('diameter','Diamètre nominal (mm)',state.diameter)+dimension('quantity','Nombre de fixations',state.quantity,true)+
   select('head','Forme de tête',headShapes,state.head)+dimension('grip','Longueur serrée (mm)',state.grip)+
   (fastenerType==='sheet'?checkbox('washer','Rondelle d’étanchéité',state.washer):''));
 const interfaceFields=pairs.map(i=>'<fieldset><legend>'+esc(parts[i].label)+' / '+esc(parts[i+1].label)+'</legend><div class="bolt-fields">'+
  dimension('width'+i,'Largeur de contact (mm)',state['width'+i])+dimension('height'+i,'Hauteur de contact (mm)',state['height'+i])+
  dimension('zones'+i,'Zones identiques',state['zones'+i]??1,true)+select('contact'+i,'Contact électrique',contacts,state['contact'+i])+
  '</div></fieldset>').join('');
 const results=pairs.map(i=>{
  const width=state['width'+i],height=state['height'+i],zones=state['zones'+i]??1;
  const measured=[width,height,zones].every(positive)&&Number.isInteger(Number(zones));
  const area=measured?numberFormat.format(width*height*zones)+' mm²':'Surface à renseigner';
  const verdict=assessment(plateMaterial(i),plateMaterial(i+1),state['contact'+i],state);
  if(!measured&&verdict.status==='pass')verdict.status='missing';
  return [parts[i].label+' / '+parts[i+1].label,area,verdict];
 });
 if(fastenerType!=='none')parts.forEach((p,i)=>results.push([
  fastenerTypes[fastenerType]+' / '+p.label,'—',
  assessment(fastenerMaterial??(material(assembly?.fastener.material)==='stainless'?assembly.fastener.material:''),plateMaterial(i),state['fastenerContact'+i],state)
 ]));
 const diagram=active?assemblyDiagram(parts,fastenerType,state,assembly?.fastener):'';
 const chemical=state.location==='chemical'||state.acid||state.aggressive;
 const summary=(chemical?'<p style="padding:.6rem .8rem;background:#fff3dc;border-left:4px solid #9a5700"><strong>Exposition chimique à vérifier.</strong> Identifie les agents présents et leur concentration, puis vérifie la tenue des nuances et des revêtements auprès des fournisseurs. Le diagnostic galvanique de chaque couple figure ci-dessous.</p>':'')+
  (state.stagnant?'<p><strong>Eau stagnante possible.</strong> Prévoir une évacuation de l’eau et contrôler les zones de rétention autour des perçages.</p>':'');
 const formGrid='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:.35rem .7rem;align-items:start';
 host.innerHTML='<h2>Compatibilité des matériaux</h2>'+
  (standalone?'':checkbox('enabled','Effectuer le contrôle de compatibilité des matériaux (facultatif)',state.enabled))+
  (active?'<h3>Pièces et fixation</h3>'+
  (standalone?select('partCount','Nombre de pièces en contact',{'2':'2 pièces','3':'3 pièces'},state.partCount??'2'):'')+
  '<div style="'+formGrid+'">'+plateFields+'</div>'+
  '<fieldset style="margin:.5rem 0;min-width:0"><legend>Fixation</legend><div style="'+formGrid+'">'+fastenerFields+'</div></fieldset>'+
  '<h3>Interfaces</h3>'+interfaceFields+diagram+
  (fastenerType==='none'?'':'<div class="bolt-fields">'+parts.map((p,i)=>select('fastenerContact'+i,
   'Contact électrique fixation / '+p.label,contacts,state['fastenerContact'+i])).join('')+'</div>')+
  '<fieldset class="mc-exposure"><legend>Exposition</legend>'+select('location','Emplacement',environments.location,state.location)+'<div class="mc-options">'+
  Object.entries(environments).filter(([key])=>key!=='location').map(([key,label])=>checkbox(key,label,state[key])).join('')+'</div></fieldset>'+
  '<h3>Diagnostic galvanique</h3>'+summary+'<div class="mc-results"><table><thead><tr><th>Couple</th><th>Surface géométrique</th><th>Évaluation</th></tr></thead><tbody>'+
  results.map(([pair,area,verdict])=>'<tr><th scope="row">'+esc(pair)+'</th><td>'+esc(area)+'</td><td><strong class="mc-verdict" data-status="'+verdict.status+'">'+verdictLabels[verdict.status]+'</strong><div>'+esc(verdict.message)+'</div></td></tr>').join('')+
  '</tbody></table></div><p>La surface géométrique de contact ne représente pas la surface mouillée. Vérifier aussi les chants, les perçages et la continuité de l’isolation.</p>'+
  (state.inspection?'<p>Inspection difficile. Préciser les mesures de protection et la stratégie d’entretien.</p>':'')+
  '<p><a href="https://www.assda.asn.au/publications/technical-faqs/galvanicdissimilar-metal-corrosion" target="_blank" rel="noopener">Référence technique ASSDA</a></p>':'');
 host.onchange=event=>{
  const input=event.target,key=input.dataset.mc;
  if(!key)return;
  state[key]=input.type==='checkbox'?input.checked:input.value;
  localStorage.setItem(storage,JSON.stringify(state));
  mountMaterialCompatibility(host,{assembly,storage});
  host.querySelector('[data-mc="'+key+'"]')?.focus({preventScroll:true});
 };
}
