import {combinationGrid,newLoadCase} from '../charge-tables.mjs?v=elu-els';
import {esc} from '../facade-report.mjs';
import {factorFor,validModes} from '../sia260-factors.mjs';

const types=['points','distributed','torques','torqueDistributed'];
const labels=['P','q','T','mT'];
const actionId=(type,load,index)=>load.combinationId??type+'-'+index;
const activeCase=(s,state)=>s.beamCases?.find(c=>c.id===s.beamCaseSelection?.[state]&&c.state===state);
function actions(s){
 const rows=s.selfWeight?[{id:'G',name:'Poids propre',...s.selfAction}]:[];
 if(s.C)rows.push({id:'axial',name:'Force axiale',family:'Autres',...s.axialAction});
 types.forEach((type,j)=>(s[type]??[]).forEach((a,i)=>{
  const family={dead:'Permanente',wind:'Vent',snow:'Neige',useful:'Exploitation',guardrail:'Garde-corps'}[a.actionType]??(type==='points'?'Ponctuelles':'Autres');
  rows.push({...a,id:actionId(type,a,i),name:labels[j]+(i+1),family,
   siaCategory:a.actionType==='useful'?({AB:'A',CD:'C'}[a.occupancy]??a.occupancy):family});
 }));
 return rows;
}

export function modelForBeamCase(s,state){
 const active=activeCase(s,state),result={...s,limitState:state};
 if(!active)return result;
 return {...result,beamCaseFactors:active.terms};
}

export function characteristicBeamModel(s){
 return {...s,beamCaseFactors:Object.fromEntries([...actions(s).map(a=>[a.id,1]),['axial',1]])};
}

export function installBeamCombinations(form,getState,recalculate){
 const panel=document.createElement('section');
 panel.dataset.beamPane='cases';
 panel.className='panel facade-workspace beam-combinations';
 panel.style.gridColumn='1 / -1';
 form.append(panel);
 const pickers=[];
 const renderPickers=s=>{
  for(const {el,state} of pickers){
   const current=activeCase(s,state)?.id??'';
   const select=el.querySelector('select');
   select.innerHTML='<option value="">Facteurs saisis avec les charges</option>'+(s.beamCases??[])
    .filter(c=>c.state===state).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');
   select.value=current;
  }
 };
 const refresh=s=>{
  const rows=actions(s),cases=s.beamCases??[];
  const signature=JSON.stringify([rows,cases]);
  if(panel.dataset.signature!==signature){
   panel.dataset.signature=signature;
   panel.innerHTML='<h2>Cas de charge ELU / ELS</h2>'+combinationGrid(rows,cases)
    .replace('Sélectionne les actions dans Actions SIA pour activer leurs coefficients.','Les colonnes reprennent les actions saisies dans Charges.');
  }
  renderPickers(s);
 };
 function mutate(action){
  const s=getState();
  s.beamCases??=[];
  s.beamCaseSelection??={};
  action(s);
  recalculate();
 }
 panel.onchange=event=>{
  const input=event.target,tr=input.closest('[data-case]');
  if(!tr)return;
  mutate(s=>{
   const c=s.beamCases.find(v=>v.id===tr.dataset.case);
   if(input.hasAttribute('data-case-name'))c.name=input.value.trim()||'Cas de charge';
   if(input.hasAttribute('data-case-state')){
    c.state=input.value;
    if(!validModes(c.state).includes(c.siaMode))c.siaMode='manual';
   }
   if(input.hasAttribute('data-sia-mode'))c.siaMode=input.value;
   if(input.hasAttribute('data-sia-favourable'))c.favourable=input.checked;
   if(input.hasAttribute('data-case-leading'))c.leading=input.value;
   if(input.hasAttribute('data-factor'))c.terms[input.dataset.factor]=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:0;
  });
 };
 panel.onclick=event=>{
  const button=event.target.closest('button');
  if(!button)return;
  const {addCase,deleteCase,factorPreset}=button.dataset;
  if(addCase===undefined&&deleteCase===undefined&&factorPreset===undefined)return;
  mutate(s=>{
   if(addCase){
    s.beamCases.push(newLoadCase(s.beamCases,addCase,crypto.randomUUID()));
   }else if(deleteCase)s.beamCases=s.beamCases.filter(c=>c.id!==deleteCase);
   else {
    const c=s.beamCases.find(c=>c.id===button.closest('[data-case]').dataset.case);
    const a=actions(s).find(a=>a.id===factorPreset),factor=a?factorFor(a,c):null;
    if(factor!==null)c.terms[a.id]=factor;
   }
  });
 };
 return {refresh,registerPicker(el,state){
  el.innerHTML='<label>Cas de charge '+state+'<select></select></label>';
  el.querySelector('select').onchange=event=>mutate(s=>{s.beamCaseSelection[state]=event.target.value;});
  pickers.push({el,state});
 }};
}

