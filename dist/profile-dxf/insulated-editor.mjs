import {readDXF,importDXF} from './dxf.js';
import {inside,properties} from './geometry.js';
import {connectedSection} from './connection-models.js';
import {sectionAnnotationLayout,sectionAnnotationsSvg} from './section-dimensions.js';
import {previewFromDxf} from './preview.mjs';

const modes=[['rigid','Rigide'],['rate','Rigidité à choix'],['en','EN 14024'],['mbu','MBU']];
const quantities=[['A','A','mm²'],['mass','Masse','kg/m'],['Iy','Iy','mm⁴'],['Iz','Iz','mm⁴'],['Iyz','Iyz','mm⁴'],['Wy','Wy','mm³'],['Wz','Wz','mm³']];
const fmt=value=>Number.isFinite(value)?value.toLocaleString('fr-CH',{maximumFractionDigits:3}):'—';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const number=(id,label,value,min=0,max)=>'<label class="field">'+label+'<input type="number" id="'+id+'" min="'+min+'" '+(max===undefined?'':'max="'+max+'"')+' step="any" value="'+esc(value)+'"></label>';
const legacyZones=loops=>{
 const zones=[];
 const sorted=(loops??[]).map(loop=>loop.map(([x,y])=>({x,y}))).sort((a,b)=>properties(b).A-properties(a).A);
 for(const points of sorted){
  const parent=zones.findLast(zone=>points.every(point=>inside(point,zone.points,true)));
  zones.push({id:'legacy-'+zones.length,name:'Contour '+(zones.length+1),points,
   ...(parent&&!parent.hole?{hole:true,parent:parent.id}:{material:'al',shell:'unassigned'})});
 }
 return zones;
};

export function mountInsulatedProfile(host,record){
 const stored=record?.insulatedSection;
 let zones=structuredClone(stored?.zones??legacyZones(record?.dxfSection)),doc,reading=false;
 let source=stored?.filename??'';
 const params={L:3000,E:Number(record?.E)||70000,eta:'',c:'',c20:'',type:'',enConfirmed:false,mbuConfirmed:false,...stored?.params};
 const material={al:{name:'Aluminium',density:2700}};
 host.innerHTML='<h3>Section aluminium à rupture thermique</h3><div class="form-grid"><label class="field">Dessin DXF des deux coques<input type="file" accept=".dxf" data-dxf-file></label>'+
  '<label class="field" data-dxf-layers hidden>Calques à lire<select multiple size="4" aria-label="Calques DXF"></select></label></div>'+
  '<p data-dxf-info role="status"></p><div data-dxf-shape></div><div data-dxf-shells class="form-grid"></div>'+
  '<h3>Valeurs statiques de la section</h3><div class="form-grid dxf-parameters">'+number('dxf-L','Portée L (mm)',params.L,1)+number('dxf-E','Module E commun (MPa)',params.E,1)+
  number('dxf-eta','Taux de rigidité (%)',params.eta,0,100)+number('dxf-c','EN 14024 · c mesuré (N/mm²)',params.c)+
  '<label class="field">Type EN 14024<select id="dxf-type"><option value="">Choisir</option><option>A</option><option>B</option></select></label>'+
  number('dxf-c20','MBU · c₂₀ (N/mm²)',params.c20)+'</div>'+
  '<div class="dxf-domains"><label><input type="checkbox" id="dxf-en"> Domaine EN 14024 confirmé · deux coques, même E, appuis simples, charge uniforme</label>'+
  '<label><input type="checkbox" id="dxf-mbu"> Domaine MBU confirmé · deux coques séparées suivant z, même E, appuis simples, charge sinusoïdale</label></div>'+
  '<div class="dxf-comparison" data-dxf-results></div>'+
  '<label class="field">Inerties à reporter dans la fiche<select data-dxf-export><option value="">Conserver les propriétés saisies dans la fiche</option><option value="rigid">Liaison rigide</option><option value="rate">Régler la liaison par le taux de rigidité</option></select></label>'+
  '<p class="muted">Les inerties EN 14024 et MBU sont calculées pour la portée indiquée. Masse des coques en aluminium à 2 700 kg/m³. Les modules de section d’un modèle à taux partiel restent à justifier.</p>';
 const el=selector=>host.querySelector(selector);
 const file=el('[data-dxf-file]'),layers=el('[data-dxf-layers]'),selector=layers.querySelector('select'),info=el('[data-dxf-info]');
 el('#dxf-type').value=params.type;
 el('#dxf-en').checked=params.enConfirmed;
 el('#dxf-mbu').checked=params.mbuConfirmed;
 el('[data-dxf-export]').value=stored?.apply??'';
 const readNum=id=>{const input=el('#dxf-'+id);return input.validity.valid?input.valueAsNumber:NaN;};
 const settings=()=>Object.fromEntries(['L','E','eta','c','c20'].map(key=>[key,Number.isFinite(readNum(key))?readNum(key):'']).concat([
  ['type',el('#dxf-type').value],['enConfirmed',el('#dxf-en').checked],['mbuConfirmed',el('#dxf-mbu').checked]
 ]));
 function calculate(){
  const p=settings(),mechanics={L:p.L,E:p.E,c:p.c,type:p.type,scopeConfirmed:p.enConfirmed};
  const section={zones,materials:material,mechanics};
  return Object.fromEntries(modes.map(([mode])=>{
   try{
    const result=connectedSection({...section,connectionModel:{mode,eta:p.eta===''?NaN:p.eta/100,c20:p.c20,confirmed:p.mbuConfirmed}},p.L);
    if(mode==='rate'&&p.eta!==100){delete result.Wy;delete result.Wz;}
    return [mode,result];
   }catch(error){return [mode,{issues:[error.message]}];}
  }));
 }
 function showResults(){
  const results=zones.length?calculate():{};
  el('[data-dxf-results]').innerHTML=modes.map(([key,label])=>{
   const result=results[key];
   return '<article><h4>'+label+'</h4>'+(!result?'<p>Importez un DXF.</p>':result.issues.length?
    '<p>'+result.issues.map(esc).join('<br>')+'</p>':
    '<dl>'+quantities.map(([prop,name,unit])=>'<div><dt>'+name+'</dt><dd>'+fmt(result[prop])+' <small>'+unit+'</small></dd></div>').join('')+'</dl>'+
     (result.warnings?.length?'<p>'+result.warnings.map(esc).join('<br>')+'</p>':''))+'</article>';
  }).join('');
 }
 function showSection(){
  const section={zones,materials:material};
  const {extent}=sectionAnnotationLayout(section);
  el('[data-dxf-shape]').innerHTML=extent?'<svg class="dxf-section-view" viewBox="'+[extent.xmin,-extent.zmax,extent.xmax-extent.xmin,extent.zmax-extent.zmin].join(' ')+'" role="img" aria-label="Coupe cotée du profilé, axes y et z">'+
   zones.filter(z=>!z.hole).map(z=>'<path fill-rule="evenodd" stroke="#274958" stroke-width="1" vector-effect="non-scaling-stroke" fill="'+(z.shell==='inner'?'#efc7ae':z.shell==='outer'?'#a9cddd':'#b5c2c8')+'" d="'+[z,...zones.filter(h=>h.parent===z.id)].map(loop=>'M'+loop.points.map(p=>p.x+','+(-p.y)).join('L')+'Z').join(' ')+'"/>').join('')+
   sectionAnnotationsSvg(section)+'</svg>':'';
  el('[data-dxf-shells]').innerHTML=zones.filter(z=>!z.hole).map(z=>'<label class="field">'+esc(z.name)+'<select data-role="'+esc(z.id)+'">'+
   [['unassigned','Affecter la coque'],['inner','Intérieure'],['outer','Extérieure']].map(([id,name])=>'<option value="'+id+'" '+(z.shell===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label>').join('');
  for(const control of host.querySelectorAll('[data-role]'))control.onchange=()=>{
   zones.find(z=>z.id===control.dataset.role).shell=control.value;
   showSection();el('[data-role="'+CSS.escape(control.dataset.role)+'"]')?.focus();
  };
  showResults();
 }
 function loadLayers(){
  try{
   const selected=[...selector.selectedOptions].map(option=>option.value);
   if(!selected.length)throw Error('Sélectionnez au moins un calque.');
   const imported=importDXF(doc,{layers:selected,scale:doc.unitScale??1,tolerance:.1});
   zones=imported.zones;
   source=file.files[0].name;
   const sourceField=host.closest('form')?.elements.namedItem('source');
   if(sourceField&&!sourceField.value.trim())sourceField.value='DXF · '+source;
   info.textContent=source+(doc.unitScale==null?' · Unité DXF non précisée, mm retenu':'')+' · '+zones.filter(z=>!z.hole).length+' contour(s) de matière. '+imported.warnings.join(' ');
   showSection();
  }catch(error){info.textContent=error.message;}
 }
 selector.onchange=loadLayers;
 file.onchange=async()=>{
  const chosen=file.files[0];if(!chosen)return;
  reading=true;info.textContent='Lecture du DXF…';
  try{
   if(chosen.size>4000000)throw Error('Le DXF dépasse 4 Mo.');
   const parsed=readDXF(await chosen.text());
   if(file.files[0]!==chosen)return;
   doc=parsed;
   selector.replaceChildren(...doc.layers.map(name=>new Option(name,name,true,true)));
   layers.hidden=false;
   loadLayers();
  }catch(error){info.textContent=error.message;}
  finally{reading=false;}
 };
 host.addEventListener('input',event=>{if(event.target.matches('.dxf-parameters input'))showResults();});
 host.addEventListener('change',event=>{if(event.target.matches('.dxf-parameters select,.dxf-domains input'))showResults();});
 if(source)info.textContent=source;
 showSection();
 return ()=>{
  if(reading)throw Error('Attendez la fin de la lecture du DXF.');
  if(!zones.length)return {};
  const results=calculate(),rigid=results.rigid;
  if(rigid.issues.length)throw Error(rigid.issues.join(' '));
  const p=settings(),apply=el('[data-dxf-export]').value,chosen=results[apply];
  if(chosen?.issues.length)throw Error(chosen.issues.join(' '));
  const dxfSection=zones.map(z=>z.points.map(point=>[point.x,point.y]));
  return {dxfSection,dxfPreview:previewFromDxf('',dxfSection),insulatedSection:{zones,filename:source,params:p,apply},
   area:String(rigid.A),mass:String(rigid.mass),
   ...(chosen?{E:String(p.E),iy:String(chosen.Iy),iz:String(chosen.Iz),iyz:String(chosen.Iyz),wy:chosen.Wy==null?'':String(chosen.Wy),wz:chosen.Wz==null?'':String(chosen.Wz)}:{})};
 };
}
