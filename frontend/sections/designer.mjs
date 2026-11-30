import {elasticSteelResistance} from './resistance.mjs';
import {sectionSketch} from './sketch.mjs';

import {profiles as catalog} from './catalog.mjs';
import {flatProfiles} from './flats.mjs';
import {makeFold,tooling} from './folded.mjs';
import {aluminium,materialForms,materialReference} from './materials.mjs';

const sections={...catalog,...flatProfiles};
const materials={S235:{label:'Acier S235',E:210000,rho:7850,nu:.3},S355:{label:'Acier S355',E:210000,rho:7850,nu:.3},'1.4301':{label:'Inox 1.4301',E:200000,rho:7900,nu:.3},'1.4401':{label:'Inox 1.4401',E:200000,rho:8000,nu:.3},...aluminium};
const families=[...new Set(Object.values(sections).map(s=>s.family))];
const foldTypes=[['L','Cornière L'],['U','U'],['Z','Z'],['OMEGA','Oméga'],['UC','U avec retours']];
const makeOptions=(select,items,value)=>{select.replaceChildren(...items.map(([key,label])=>new Option(label,key)));if(items.some(([key])=>key===value))select.value=value};
const number=(label,key)=>'<label class="field">'+label+'<input name="'+key+'" type="number" step="any" required></label>';

export function mountProfileDesigner(host,folded,previous,unit='mm'){
 const scale=({mm:1,cm:10,m:1000})[unit]??1;
 const saved=previous??{};
 const geometry=folded?
  '<label class="field">Forme<select name="foldType"></select></label><label class="field">Outillage<select name="foldTool"></select></label>'+number('Hauteur H ('+unit+')','foldH')+number('Largeur B ('+unit+')','foldB')+number('Retour C ('+unit+')','foldC'):
  '<label class="field">Famille<select name="catalogFamily"></select></label><label class="field">Filtrer les dimensions<input name="catalogFilter" type="search"></label><label class="field wide">Section du catalogue<select name="catalogSection" required></select></label>';
 host.innerHTML='<div class="profile-designer"><fieldset><legend>Section</legend><div class="form-grid">'+geometry+'</div><p role="status" class="fold-status" hidden></p><div class="section-preview"></div></fieldset><fieldset><legend>Matière</legend><div class="form-grid"><label class="field wide">Nuance<select name="grade"></select></label><label class="field wide">Forme du produit<select name="productForm"></select></label></div><dl class="profile-properties"></dl><p role="status" class="profile-warning"></p></fieldset></div>';
 const get=name=>host.querySelector('[name="'+name+'"]');
 const grade=get('grade'), product=get('productForm');
 makeOptions(grade,Object.entries(materials).map(([key,m])=>[key,m.label]),saved.grade??'S235');
 function updateMaterial(form,tool){
  const forms=materialForms[grade.value]??[['','—']];
  makeOptions(product,forms,form);
  product.parentElement.hidden=forms[0][0]==='';
  if(folded)makeOptions(get('foldTool'),tooling(grade.value).map(t=>[t.id,'M'+t.V+' · t '+t.t+' mm · rᵢ '+t.ri+' mm']),tool??'6');
 }
 updateMaterial(saved.productForm,saved.fold?.tool);
 function filterSections(preferred){
  const query=get('catalogFilter').value.toLowerCase().replace(/[×x]/g,' ').trim().split(/\s+/);
  const names=Object.entries(sections).filter(([name,s])=>s.family===get('catalogFamily').value&&query.every(word=>name.toLowerCase().includes(word)));
  makeOptions(get('catalogSection'),names.map(([name])=>[name,name]),preferred);
 }
 if(folded){
  makeOptions(get('foldType'),foldTypes,saved.fold?.type??'U');
  for(const [key,v] of [['H',60],['B',50],['C',15]])get('fold'+key).value= (saved.fold?.[key]??v)/scale;
 }else{
  makeOptions(get('catalogFamily'),families.map(name=>[name,name]),sections[saved.catalogSection]?.family??families[0]);
  filterSections(saved.catalogSection);
 }
 function read(){
  const material=materials[grade.value];
  const selected=folded?makeFold({type:get('foldType').value,tool:get('foldTool').value,H:get('foldH').valueAsNumber*scale,B:get('foldB').valueAsNumber*scale,C:get('foldC').parentElement.hidden?15:get('foldC').valueAsNumber*scale},grade.value):sections[get('catalogSection').value];
  if(!selected)throw Error('Choisissez une section du catalogue.');
  const reference=materialReference(grade.value,selected,product.value);
  const fy=reference?(reference.valid?reference.fy:null):Number(grade.value.slice(1));
  return {selected,reference,record:{kind:folded?'Tôle pliée':'Standard',material:material.label,grade:grade.value,productForm:product.value,E:material.E,rho:material.rho,nu:material.nu,fy,
   ...(selected.K>0?{j:selected.K*1e4}:{}),area:selected.A*100,iy:selected.Iy*1e4,iz:selected.Iz*1e4,iyz:(selected.Iyz??0)*1e4,wy:selected.Wy*1e3,wz:selected.Wz*1e3,mass:selected.family==='RND'&&material.rho===7850?selected.mass:selected.A*material.rho/1e4,
   sectionName:folded?selected.name:get('catalogSection').value,catalogSection:folded?null:get('catalogSection').value,fold:folded?selected.fold:null,
   source:folded?'Atelier poutres v10 · modèle de tôle pliée':selected.family==='RND'?'SZS C5 2007 · RND · p. 48':'Catalogue C5 SZS 2007 · Atelier poutres v10'}};
 }
 function update(){
  if(folded){const ret=get('foldC');ret.parentElement.hidden=['L','U'].includes(get('foldType').value);ret.disabled=ret.parentElement.hidden;}
  const preview=host.querySelector('.section-preview'), properties=host.querySelector('.profile-properties'), warning=host.querySelector('.profile-warning');
  const folding=host.querySelector('.fold-status');
  folding.hidden=true;
  preview.replaceChildren();properties.replaceChildren();warning.textContent='';
  try{
   const {selected,reference,record:r}=read();
   const fmt=new Intl.NumberFormat(document.documentElement.lang||'fr-CH',{maximumFractionDigits:3});
   const entries=(target,rows)=>{for(const [label,value,unit] of rows){const line=document.createElement('div');line.textContent=label+' : '+(value==null?'—':fmt.format(value)+' '+unit);target.append(line)}};
   preview.innerHTML=sectionSketch(r,selected,{unit});
   entries(preview,[['A',selected.A,'cm²'],['Iy',selected.Iy,'cm⁴'],['Iz',selected.Iz,'cm⁴'],['Wy',selected.Wy,'cm³'],['Wz',selected.Wz,'cm³'],['Masse linéique',r.mass,'kg/m'],...(folded?[['Épaisseur',selected.t,'mm'],['Rayon intérieur',selected.ri,'mm'],['Développé de la section',selected.fabrication.developed,'mm']]:[])]);
   entries(properties,[['E',r.E,'MPa'],['fᵧ / Rₚ₀,₂',r.fy,'MPa'],['ρ',r.rho,'kg/m³'],['ν',r.nu,'']]);
   const rd=elasticSteelResistance(r,folded?null:selected);
   if(rd)entries(properties,[['N brut,Rd',rd.Nt,'kN'],['Vy,Rd',rd.Vy,'kN'],['Vz,Rd',rd.Vz,'kN'],['Mel,y,Rd',rd.My,'kN·m'],['Mel,z,Rd',rd.Mz,'kN·m']].filter(([,v])=>v!=null));
   if(folded){
    folding.textContent='Pliable selon le tableau d’encombrement et l’outillage sélectionné.';
    folding.style.color='#205a3b';folding.hidden=false;
   }
   if(reference&&!reference.valid)warning.textContent=reference.note;
  }catch(error){
   if(!folded){warning.textContent=error.message;return;}
   folding.textContent=error.message;folding.style.color='#9c1830';folding.hidden=false;
  }
 }
 host.addEventListener('change',e=>{
  if(e.target===grade)updateMaterial();
  if(e.target===get('catalogFamily'))filterSections();
  update();
 });
 host.addEventListener('input',e=>{if(e.target===get('catalogFilter'))filterSections(get('catalogSection').value);update()});
 update();
 return ()=>read().record;
}
