import {esc,fmt,table} from './facade-report.mjs';
import {categories,partialFactors,modes,validModes,factorFor} from './sia260-factors.mjs';

const num=(value,attr)=>'<input type="number" step="any" '+attr+' value="'+esc(value??'')+'">';
const option=(value,text,selected)=>'<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(text)+'</option>';
const button=(text,attr)=>'<button type="button" '+attr+'>'+text+'</button>';

export function windTable(rows,selected,supported=()=>true){
  const net=rows.filter(a=>a.zone);
  const cell=a=>a?'<button type="button" class="facade-wind-value" data-wind="'+esc(a.id)+'" aria-pressed="'+selected.includes(a.id)+'"><strong>'+fmt(a.value,3)+'</strong><small>φ = '+fmt(a.angle)+'° · '+esc(a.context)+'</small>'+(!supported(a)?'<small>Application à définir</small>':'')+'</button>':'—';
  const groups=new Map();
  for(const a of net){
   const key=[a.zone,Boolean(a.exteriorOnly)].join(':');
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(a);
  }
  const displayed=new Set();
  return (net.length?'<div class="report-table facade-wind-table"><table><thead><tr><th>Surface</th><th>Pression max. (kN/m²)</th><th>Succion min. (kN/m²)</th><th>Cas le plus fort en valeur absolue</th></tr></thead><tbody>'+
   [...groups.values()].map(list=>{
    const sorted=list.slice().sort((a,b)=>b.value-a.value);
    const first=list[0],high=sorted[0],low=sorted.at(-1),worst=Math.abs(high.value)>=Math.abs(low.value)?high:low;
    for(const a of [high.value>0?high:null,low.value<0?low:null,worst])if(a)displayed.add(a.id);
    return '<tr><th scope="row">'+esc(first.zone)+'<small>'+(first.exteriorOnly?'Extérieur seul':'Pression nette')+(first.local?' · local':'')+'</small></th><td>'+cell(high.value>0?high:null)+'</td><td>'+cell(low.value<0?low:null)+'</td><td>'+cell(worst)+'</td></tr>';
   }).join('')+'</tbody></table></div><p>Les valeurs sélectionnées sont des cas de vent alternatifs. Utilise un seul cas de vent calculé par combinaison.</p>':'')+
   rows.filter(a=>!a.zone).map(a=>'<p><button type="button" class="facade-wind-value" data-wind="'+esc(a.id)+'" aria-pressed="'+selected.includes(a.id)+'">'+esc(a.name)+' · '+fmt(Number(a.value))+' '+esc(a.unit)+'</button></p>').join('')+
   net.filter(a=>selected.includes(a.id)&&!displayed.has(a.id)).map(a=>'<span class="facade-wind-selection">'+cell(a)+'</span>').join('');
 }
function factorReference(){
  const number=v=>fmt(v,4);
  return '<section class="facade-sia-reference" aria-labelledby="facade-sia-heading"><h2 id="facade-sia-heading">Tableaux de référence · SIA 260:2013</h2><div class="facade-sia-tables"><div>'+
   '<h3>Tableau 1 · Facteurs partiels pour les actions courantes</h3>'+
   table(['Effet ou action','Type 1','Type 2','Type 3'],['G défavorable','G favorable','Q variable dominante'].map((n,i)=>[n,...Object.values(partialFactors).map(v=>number(v[i]))]))+
   '<p>Types 1 à 3 · équilibre, résistance de la structure, résistance du terrain. Pour l’ELU durable ou transitoire, les actions variables concomitantes utilisent ψ₀ selon la relation (16).</p>'+
   '</div><div><h3>Tableau 2 · Bâtiments · coefficients de réduction</h3>'+
   table(['Action ou catégorie','ψ₀','ψ₁','ψ₂'],[...Object.entries(categories).map(([n,v])=>[n,...v.map(number)]),['Neige · h₀ en m','1 − 60/h₀','1 − 250/h₀','1 − 1000/h₀']])+
   '</div><div><h3>Combinaisons ELS · § 4.4.4.4</h3>'+table(['Cas','G','Variable dominante','Variables concomitantes'],[['Rare','1','1','ψ₀'],['Fréquent','1','ψ₁','ψ₂'],['Quasi permanent','1','ψ₂','ψ₂']])+
   '</div></div><h3>Autres tableaux de l’annexe A</h3><p>Le tableau 3 concerne les flèches, le tableau 4 les déplacements horizontaux et le tableau 5 les fréquences propres. Ces critères ELS ne sont pas des coefficients de combinaison.</p>'+
   '<p>Les situations accidentelles, sismiques et de fatigue nécessitent des coefficients définis pour l’étude.</p>'+
   '<p><a href="https://shop.sia.ch/collection%20des%20normes/architecte/260_2013_f/F/Product" target="_blank" rel="noopener">Consulter la référence SIA 260:2013</a></p></section>';
 }
export function loadCaseName(cases,state){
 const used=new Set(cases.map(item=>item.name?.trim().toUpperCase()));
 let n=1;
 while(used.has(state+' '+n))n++;
 return state+' '+n;
}

export function newLoadCase(cases,state,id){
 return {id,name:loadCaseName(cases,state),state,siaMode:state==='ELU'?'elu2':'rare',leading:'',terms:{}};
}

export function addLoadCaseButtons(attribute='data-add-case'){
 return '<div class="row">'+['ELU','ELS'].map(state=>
  '<button type="button" '+attribute+'="'+state+'">+ Cas de charge '+state+'</button>').join('')+'</div>';
}

export function combinationGrid(rows,cases,{other=false,elsLimit}={}){
  const families=['Poids propre','Vent','Garde-corps','Ponctuelles','Température','Séisme','Neige','Exploitation','Autres'];
  const family=a=>a.id==='G'||a.family==='Permanente'?'Poids propre':families.includes(a.family)?a.family:
   /température/i.test(a.name)?'Température':a.unit==='kN'?'Ponctuelles':'Autres';
  const columns=families.flatMap(name=>{
   const actions=rows.filter(a=>family(a)===name);
   return actions.length?actions.map(action=>({name,action})):[{name}];
  });
  const suggestion=(action,c)=>{
   const factor=factorFor(action,c);
   if(factor!=null)return button('Utiliser '+fmt(factor,4),'class="facade-factor-preset" data-factor-preset="'+esc(action.id)+'"');
   return action.family==='Garde-corps'&&c.siaMode&&c.siaMode!=='manual'
    ? '<small style="display:block" title="Coefficient de combinaison à justifier selon le projet">ψ à justifier</small>':'';
  };
  return '<p>Coefficients signés appliqués aux actions caractéristiques. Sélectionne les actions dans Actions SIA pour activer leurs coefficients.</p>'+
   addLoadCaseButtons()+
   '<div class="report-table facade-case-grid" tabindex="0" aria-label="Grille des cas de charge"><table><thead><tr><th scope="col">Nom</th><th scope="col">État</th>'+(elsLimit?'<th scope="col">Déplacement maximal admissible</th>':'')+'<th scope="col">Action dominante</th>'+
   columns.map(({name,action})=>'<th scope="col">'+esc(name)+(action&&action.id!=='G'?'<small>'+esc(action.name)+'</small>':'')+'</th>').join('')+'<th scope="col"></th></tr></thead><tbody>'+
   cases.map(c=>'<tr data-case="'+esc(c.id)+'"><td><input aria-label="Nom du cas" data-case-name value="'+esc(c.name)+'"></td>'+
   '<td><div class="facade-case-state"><select aria-label="État limite" data-case-state>'+(other?['ELU','ELS','Autre']:['ELU','ELS']).map(k=>option(k,k,c.state)).join('')+'</select><select aria-label="Situation SIA 260" data-sia-mode>'+(c.state==='Autre'?['manual']:validModes(c.state)).map(k=>option(k,modes[k],c.siaMode??'manual')).join('')+'</select>'+(c.siaMode?.startsWith('elu')?'<label class="facade-favourable"><input type="checkbox" data-sia-favourable '+(c.favourable?'checked':'')+'> G favorable</label>':'')+'</div></td>'+
   (elsLimit?'<td>'+(c.state==='ELS'?elsLimit(c):'—')+'</td>':'')+
   '<td><select aria-label="Action dominante" data-case-leading>'+option('','Non renseignée',c.leading??'')+rows.filter(a=>a.id!=='G').map(a=>option(a.id,a.name,c.leading)).join('')+'</select></td>'+
   columns.map(({name,action})=>'<td>'+(action?num(c.terms[action.id],'data-factor="'+esc(action.id)+'" placeholder="0" aria-label="Coefficient '+esc(action.name)+'"')+suggestion(action,c):'<input type="number" value="0" disabled aria-label="'+esc(name)+' · aucune action sélectionnée">')+'</td>').join('')+
   '<td>'+button('×','data-delete-case="'+esc(c.id)+'" aria-label="Supprimer '+esc(c.name)+'" title="Supprimer le cas"')+'</td></tr>').join('')+'</tbody></table></div>'+factorReference();
 }
