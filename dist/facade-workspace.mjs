import {facadeLoads,analyseFacade,torsionConstant} from './facade-analysis.mjs';
import {esc,fmt,table,geometryView,geometryReport,printReport,label,length,unit} from './facade-report.mjs';

const tabs=['Élément à contrôler','Actions SIA','Cas de charges ELU / ELS','Répartition des charges','ELU · Résultats statiques 3D','ELU · Contrôle des profilés','ELS · Résultats statiques 3D'];
const effortNames=['N','Vy','Vz','Mt','My','Mz'];
const zones=['Rx','Ry','Rz','Mx','My','Mz'];
const maxAbs=values=>Math.max(0,...values.map(Math.abs));
const num=(value,attr)=>'<input type="number" step="any" '+attr+' value="'+esc(value??'')+'">';
const option=(value,text,selected)=>'<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(text)+'</option>';
const button=(text,attr)=>'<button type="button" '+attr+'>'+text+'</button>';
const section=(title,html)=>'<h2>'+title+'</h2>'+html;

function diagram(result,kind,view,project,{global=true,local=true,amplification=null}={}){
 const {nodes,pieces,reactions}=result;
 const size=Math.max(...nodes.map(p=>p[1]),...nodes.map(p=>p[2]),.01);
 const peak=maxAbs(pieces.flatMap(p=>p.displacements.flat()));
 const angle=view*Math.PI/180, c=Math.cos(angle),s=Math.sin(angle);
 const point=([x,y,z])=>[260+170*((y/size-.5)*c+x/size*s),230-170*(z/size-.5)+85*((y/size-.5)*s-x/size*c)];
 const path=(points,color,width,dash='')=>'<polyline points="'+points.map(p=>point(p).join(',')).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" '+dash+'/>';
 const scale=amplification??(peak?size*.2/peak:0);
 const original=pieces.map(p=>path(p.ends.map(i=>nodes[i]),'#83959a',1.6)).join('');
 const deformed=kind==='ELS'?pieces.map(p=>{
  const [a,b]=p.ends.map(i=>nodes[i]);
  return path(p.displacements.map((d,i)=>a.map((v,j)=>v+(b[j]-v)*i/(p.displacements.length-1)+d[j]*scale)),'#bc1327',2.7);
 }).join(''):'';
 const largest=maxAbs(pieces.flatMap(p=>p.efforts.map(e=>e[Number(kind)])));
 const efforts=kind!=='ELS'?pieces.map(p=>{
  const [a,b]=p.ends.map(i=>nodes[i]);
  const curve=p.effortCurve.map((e,i)=>[largest?e[Number(kind)]/largest*size*.24:0,a[1]+(b[1]-a[1])*i/16,a[2]+(b[2]-a[2])*i/16]);
  return path([a,...curve,b],'#007f84',2)+curve.filter((_,i)=>i%2===0).map(v=>path([[0,v[1],v[2]],v],'#53919a',.65)).join('');
 }).join(''):'';
 const anchors=reactions.map(a=>{
  const [x,y]=point(nodes[a.n]);
  return '<circle cx="'+x+'" cy="'+y+'" r="4" fill="#153b43"><title>'+esc(a.name)+'</title></circle>';
 }).join('');
 const triad=(origin,vectors,names,color)=>vectors.map((d,i)=>{
  const end=origin.map((v,j)=>v+d[j]*size*.13),[x,y]=point(end);
  return path([origin,end],color,1.5)+'<text x="'+(x+4)+'" y="'+(y+5)+'" fill="'+color+'" font-size="11">'+names[i]+'</text>';
 }).join('');
 const axes=global?triad([0,size*.18,-size*.17],[[1,0,0],[0,1,0],[0,0,1]],['X','Y','Z'],'#18272c'):'';
 const localAxes=local?[...new Set(pieces.map(p=>p.member))].map(id=>{
  const spans=pieces.filter(p=>p.member===id),p=spans[Math.floor(spans.length/2)];
  const [a,b]=p.ends.map(i=>nodes[i]);
  return triad(a.map((v,i)=>(v+b[i])/2),p.T.slice(0,3).map(r=>r.slice(0,3)),['x','y','z'],'#bc1327');
 }).join(''):'';
 return '<svg class="facade-3d" viewBox="100 100 320 285" role="img" aria-label="Ossature et résultats en trois dimensions">'+original+deformed+efforts+anchors+axes+localAxes+'</svg><p class="muted">'+(kind==='ELS'?'Déformée amplifiée × '+fmt(scale,1)+' · déplacement maximal par composante '+length(project,peak)+' '+unit(project):'Diagramme '+effortNames[Number(kind)]+' déporté suivant X · maximum absolu '+fmt(largest)+(Number(kind)<3?' kN':' kN·m')+' · composante locale des barres')+'</p><p class="muted">X, Y, Z en noir · repère global. x, y, z en rouge · repères locaux. x suit la barre, y et z tournent avec le profilé.</p>';
}

function tributaryDiagram(model){
 const colors=['#a4c4d4','#c0d5c4','#efd3ad','#d2c4de'];
 const width=model.posts.at(-1).x, height=model.area/width;
 const polygon=(points,color)=>'<polygon points="'+points.map(([x,y])=>x+','+(-y)).join(' ')+'" fill="'+color+'" stroke="#fff" stroke-width="'+(Math.max(width,height)*.002)+'"/>';
 const bays=model.cells.map(({x,y,width:w,height:h,index})=>{
  const n=Math.min(w,h)/2;
  const p=[[0,0],[w,0],[w,h],[0,h],[n,n],[w-n,n],[w-n,h-n],[n,h-n]];
  return '<g transform="translate('+x+' '+(-y)+')"><title>Baie R'+index+'</title>'+
   [[0,3,7,4],[1,2,6,5],[0,1,5,4],[3,2,6,7]].map((ids,i)=>polygon(ids.map(j=>p[j]),colors[i])).join('')+'</g>';
 }).join('');
 return '<svg class="facade-tributary" viewBox="0 '+(-height)+' '+width+' '+height+'" role="img" aria-label="Surfaces tributaires à 45 degrés par baie">'+bays+'</svg>';
}

function memberPlots(member,result,project){
 const spans=result.pieces.filter(p=>p.member===member.id);
 const L=member.end-member.start;
 if(!spans.length||!(L>0))return '';
 const draw=(component)=>{
  const peak=maxAbs(spans.flatMap(p=>p.effortCurve.map(v=>v[component])));
  const x=s=>40+510*(s-member.start)/L,y=v=>62-(peak?v/peak*36:0);
  const paths=spans.map(p=>p.effortCurve.map((v,i)=>x(p.start+p.L*i/16)+','+y(v[component])).join(' '));
  return '<svg class="facade-profile-plot" viewBox="0 0 600 105" role="img" aria-label="'+effortNames[component]+' en fonction de x local"><path d="M40 62H550" stroke="#98a5a9"/>'+
   paths.map(p=>'<polyline points="'+p+'" fill="none" stroke="#007f84" stroke-width="2"/>').join('')+
   '<text x="40" y="16">'+effortNames[component]+' · |max| '+fmt(peak)+(component<3?' kN':' kN·m')+'</text><text x="40" y="90">0</text><text x="550" y="90" text-anchor="end">'+length(project,L)+' '+unit(project)+' → x local</text></svg>';
 };
 const directions=spans[0].T.slice(0,3).map(r=>r.slice(0,3).map(v=>fmt(v,3)).join(', '));
 return '<p>Axes locaux exprimés dans le repère global (X, Y, Z) · '+directions.map((v,i)=>['x','y','z'][i]+' = ('+v+')').join(' · ')+'</p><div class="facade-profile-plots">'+[4,5,1,2].map(draw).join('')+'</div>';
}

export function mountCalculation(host,project,availableActions,save){
 const facades=project.elements.filter(e=>e.kind==='Panneau de façade');
 const data=structuredClone(project.facadeStudies??{});
 let id=facades.find(e=>e.id===project.lastFacadeStudy)?.id??facades[0].id;
 let selectedMember="";
 const selectedCases={ELU:'',ELS:''};
 let step=0,angle=35,effort='4',message='';
 const groups=['Poids propre','Vent','Neige','Exploitation','Séisme','Garde-corps','Valeurs du projet'];
 const hasValue=a=>a.value!=null&&String(a.value).trim()!==''&&Number.isFinite(Number(a.value));
 const supported=a=>a.id==='G'||(hasValue(a)&&a.unit==='kN/m²'&&(a.normal??!['Neige','Exploitation','Permanente'].includes(a.family)));
 const candidates=[{id:'G',name:'Poids propre · géométrie',source:'Géométrie de l’élément',unit:'kN',group:'Poids propre'},...availableActions.filter(a=>a.id!=='G')];
 const study=()=>data[id]??={actions:['G'],cases:[],properties:{}};
 const element=()=>facades.find(e=>e.id===id);
 let geometry, displayedResult;
 const viewOptions={global:true,local:true,amplification:null};
 const changeElement=()=>{geometry=geometryView(project,element());selectedCases.ELU=selectedCases.ELS='';selectedMember='';};
 changeElement();
 const actionRows=()=>candidates.filter(a=>study().actions.includes(a.id));
 const count=(key)=>study().cases.filter(c=>c.state===key).length;
 function results(){
  const f=geometry.read().facade;
  const included=actionRows();
  if(study().actions.some(id=>!included.some(a=>a.id===id)))throw Error('Une action sélectionnée a disparu des Actions SIA. Vérifier la sélection et les coefficients.');
  const basis=facadeLoads(f,included.filter(supported));
  return {f,basis};
 }
 function run(c,prepared){
  try{
   if(!Object.entries(c.terms).some(([id,v])=>v&&actionRows().some(a=>a.id===id)))throw Error('Renseigner au moins un coefficient non nul.');
   const unassigned=actionRows().filter(a=>c.terms[a.id]&&!supported(a));
   if(unassigned.length)throw Error('Application sur la façade à définir pour : '+unassigned.map(a=>a.name).join(', ')+'.');
   const {f,basis}=prepared??results();
   return {value:analyseFacade(f,basis,project.profiles,c.terms,study().properties)};
  }catch(error){return {error:error.message}}
 }
 function actions(){
  const missing=study().actions.filter(id=>!candidates.some(a=>a.id===id));
  const row=a=>'<label class="facade-action"><input type="checkbox" data-action="'+esc(a.id)+'" '+(study().actions.includes(a.id)?'checked':'')+'><span><strong>'+esc(a.name)+'</strong><small>'+esc(a.id==='G'?'Calculé à partir des masses':(hasValue(a)?fmt(Number(a.value))+' '+a.unit:'Valeur à renseigner')+' · '+a.source)+
   '</small>'+(supported(a)?'':'<small>Application sur la façade à définir</small>')+'</span></label>';
  return '<p>Les actions sélectionnées apparaissent dans les cas ELU et ELS. Les pressions de façade sont appliquées suivant X.</p><p><a href="#actions">Ouvrir Actions SIA</a></p>'+
   groups.map(group=>{
    const rows=candidates.filter(a=>(a.group??a.family)===group);
    return '<section class="facade-action-group"><h2>'+esc(group)+'</h2>'+(rows.length?rows.map(row).join(''):'<p class="muted">Aucune valeur disponible dans Actions SIA.</p>')+'</section>';
   }).join('')+missing.map(id=>'<label class="facade-action"><input type="checkbox" data-action="'+esc(id)+'" checked>Action devenue indisponible · décocher pour la retirer</label>').join('');
 }
 function cases(){
  const rows=actionRows();
  const families=['Poids propre','Vent','Garde-corps','Ponctuelles','Température','Séisme','Neige','Exploitation','Autres'];
  const family=a=>a.id==='G'?'Poids propre':families.includes(a.family)?a.family:
   /température/i.test(a.name)?'Température':a.unit==='kN'?'Ponctuelles':'Autres';
  const columns=families.flatMap(name=>{
   const actions=rows.filter(a=>family(a)===name);
   return actions.length?actions.map(action=>({name,action})):[{name}];
  });
  return '<p>Coefficients signés appliqués aux actions caractéristiques. Sélectionne les actions dans Actions SIA pour activer leurs coefficients.</p>'+
   button('+ Cas de charge','data-add-case="ELU"')+
   '<div class="report-table facade-case-grid" tabindex="0" aria-label="Grille des cas de charge"><table><thead><tr><th scope="col">Nom</th><th scope="col">État</th><th scope="col">Action dominante</th>'+
   columns.map(({name,action})=>'<th scope="col">'+esc(name)+(action&&action.id!=='G'?'<small>'+esc(action.name)+'</small>':'')+'</th>').join('')+'<th scope="col"></th></tr></thead><tbody>'+
   study().cases.map(c=>'<tr data-case="'+esc(c.id)+'"><td><input aria-label="Nom du cas" data-case-name value="'+esc(c.name)+'"></td>'+
   '<td><select aria-label="État limite" data-case-state>'+['ELU','ELS'].map(k=>option(k,k,c.state)).join('')+'</select></td>'+
   '<td><select aria-label="Action dominante" data-case-leading>'+option('','Non renseignée',c.leading??'')+rows.filter(a=>a.id!=='G').map(a=>option(a.id,a.name,c.leading)).join('')+'</select></td>'+
   columns.map(({name,action})=>'<td>'+(action?num(c.terms[action.id],'data-factor="'+esc(action.id)+'" placeholder="0" aria-label="Coefficient '+esc(action.name)+'"'):'<input type="number" value="0" disabled aria-label="'+esc(name)+' · aucune action sélectionnée">')+'</td>').join('')+
   '<td>'+button('Supprimer','data-delete-case="'+esc(c.id)+'"')+'</td></tr>').join('')+'</tbody></table></div>';
 }
 function distribution(basis){
  if(!basis.lines.length)return '<p>Sélectionner des actions pour obtenir leur répartition.</p>';
  const wind=actionRows().find(a=>a.id!=='G'&&supported(a)&&Number(a.value)!==0);
  const totals=basis.members.map(m=>{
   const lines=basis.lines.filter(l=>l.member===m.id),sum=id=>lines.filter(l=>l.id===id).reduce((v,l)=>v+l.value*(l.end-l.start),0);
   return [m.name,wind?fmt(wind.value?sum(wind.id)/wind.value:0):'—',wind?fmt(sum(wind.id)):'—',fmt(sum('G'))];
  });
  return '<p>Le poids propre des remplissages passe par la traverse porteuse ou les deux cales. Le vent est réparti sur les quatre côtés par surfaces tributaires à 45°, avec une charge linéique uniforme équivalente par côté. Les accessoires sont répartis au prorata des masses.</p>'+
   tributaryDiagram(basis.model)+(wind?'<p>Vent de référence du tableau · '+esc(wind.name)+'</p>':'')+
   table(['Profilé porteur','Aire tributaire (m²)','Fx,k (kN)','Fz,k (kN)'],totals)+'<details><summary>Détail des charges linéiques par action</summary>'+
   table(['Action','Origine','Profilé','Début / fin ('+unit(project)+')','Direction','Charge (kN/m)','Résultante (kN)'],basis.lines.map(l=>[actionRows().find(a=>a.id===l.id)?.name,l.source,basis.members.find(m=>m.id===l.member)?.name,length(project,l.start)+' / '+length(project,l.end),l.axis===0?'X':'Z',fmt(l.value),fmt(l.value*(l.end-l.start))]))+'</details>';
 }
 function properties(){
  const ids=[...new Set([...geometry.read.snapshot().facade.posts,...geometry.read.snapshot().facade.beams].map(m=>m.ref))];
  return '<p>Modèle de poutres élastiques 3D, nœuds rigides, sans excentricités ni glissement entre demi-profilés. Pour une section à rupture thermique, saisir uniquement des propriétés effectives justifiées et compatibles avec ce modèle.</p>'+
   ids.map(id=>{
    const p=project.profiles.find(p=>p.id===id),o=study().properties[id]??{};
    return '<div class="facade-case" data-property-profile="'+esc(id)+'"><strong>'+esc(p?.name??'Profilé à définir')+'</strong><div class="form-grid">'+
    '<label class="field">E (MPa)'+num(o.E,'data-property="E" placeholder="'+esc(p?.E??'')+'" min="0"')+'</label><label class="field">J ('+unit(project)+'⁴)'+num(o.J?Number(o.J)/({mm:1,cm:10,m:1000}[unit(project)])**4:'','data-property="J" min="0" placeholder="'+esc(torsionConstant(p)?torsionConstant(p)/({mm:1,cm:10,m:1000}[unit(project)])**4:'')+'"')+'</label></div></div>';
   }).join('');
 }
 function resultView(c,r,basis,printing=false){
  if(!r?.value)return '<p class="muted">'+esc(r?.error??'Créer une combinaison ELU ou ELS.')+'</p>';
  const {value}=r,els=c.state==='ELS',u=unit(project);
  const rows=basis.members.map(m=>{
   const pieces=value.pieces.filter(p=>p.member===m.id);
   return [m.name,...(els?[0,1,2].map(i=>length(project,maxAbs(pieces.flatMap(p=>p.displacements.map(d=>d[i]))))):effortNames.map((_,i)=>fmt(maxAbs(pieces.flatMap(p=>p.efforts.map(e=>e[i]))))))];
  });
  const mode=els?'ELS':effort;
  const view=angle;
  return (printing?'':'<div class="row"><label class="field">Angle de vue<input type="range" min="-180" max="180" value="'+angle+'" data-angle></label><label><input type="checkbox" data-axis="global" '+(viewOptions.global?'checked':'')+'> Repère global</label><label><input type="checkbox" data-axis="local" '+(viewOptions.local?'checked':'')+'> Repères locaux</label>'+(els?'<label class="field">Amplification ELS'+num(viewOptions.amplification,'data-amplification min="0" placeholder="Auto"')+'</label>':'')+
   (els?'':'<label class="field">Diagramme<select data-effort>'+effortNames.map((e,i)=>option(String(i),e,effort)).join('')+'</select></label>')+'</div>')+
   '<div data-facade-3d>'+diagram(value,mode,view,project,viewOptions)+'</div>'+
   '<h3>Maxima absolus par profilé</h3>'+table(['Profilé',...(els?['uX ('+u+')','uY ('+u+')','uZ ('+u+')']:effortNames.map((n,i)=>n+(i<3?' (kN)':' (kN·m)')))],rows)+
   '<h3>Réactions aux attaches</h3>'+table(['Attache',...zones.map((n,i)=>n+(els?',ser':',d')+(i<3?' (kN)':' (kN·m)'))],value.reactions.map(r=>[r.name,...r.values.map(v=>fmt(v))]));
 }
 function checks(basis,printing=false){
  if(!count('ELU'))return '<p>Créer une combinaison ELU dans Cas de charges.</p>';
  const cases=study().cases.filter(c=>c.state==='ELU').map(c=>[c,run(c,basis)]);
  const broken=cases.filter(([,r])=>r.error);
  const resistanceNames=['Nt','Nc','Vy','Vz','Mt','My','Mz'];
  const units=['kN','kN','kN','kN','kN·m','kN·m','kN·m'];
  const reference=p=>/^(?:acier(?: |$)|S[234]\d{2}(?:[^0-9]|$))/i.test(p?.material?.trim()??'');
  const members=basis.basis.members;
  const shown=printing?members:[members.find(m=>m.id===selectedMember)??members[0]].filter(Boolean);
  const picker=printing?'':'<label class="field">Montant ou traverse<select data-check-member>'+members.map(m=>option(m.id,m.name,shown[0]?.id)).join('')+'</select></label>';
  return picker+'<p><strong>SIA 263 · construction en acier.</strong> Comparaison aux résistances de calcul Rd justifiées dans l’étude. Le contrôle porte sur les sollicitations prises séparément. Les interactions, la stabilité et les assemblages demandent une vérification distincte.</p>'+
   broken.map(([c,r])=>'<p>'+esc(c.name+' · '+r.error)+'</p>').join('')+
   shown.map(m=>{
    const p=project.profiles.find(p=>p.id===m.ref),o=study().properties[m.ref]??{};
    const title='<h3>'+esc(m.name+' · '+(p?.name??'Profilé à définir'))+'</h3>';
    const profilePlots=cases.filter(([,r])=>r.value).map(([c,r])=>'<h4>'+esc(c.name)+'</h4>'+memberPlots(m,r.value,project)).join('');
    if(!reference(p))return title+profilePlots+'<p>Hors du contrôle acier SIA 263. Matériau déclaré '+esc(p?.material||'non renseigné')+'.</p>';
    const available=cases.flatMap(([c,r])=>(r.value?.pieces??[]).filter(p=>p.member===m.id).flatMap(p=>p.efforts.map(e=>({c,e}))));
    const rows=resistanceNames.map((n,i)=>{
     const demands=available.map(({c,e})=>({c,d:i===0?Math.max(0,e[0]):i===1?Math.max(0,-e[0]):Math.abs(e[i-1])}));
     const critical=demands.reduce((a,v)=>!a||v.d>a.d?v:a,null);
     const rd=Number(o[n]);
     const ratio=critical&&rd>0&&o.source?.trim()?critical.d/rd:null;
     return [n+' ('+units[i]+')',fmt(critical?.d),critical?.c.name??'—',rd>0?fmt(rd):'—',ratio==null?'—':fmt(100*ratio,1)+' %',ratio==null?'À renseigner':ratio>1?'Dépassé':broken.length?'Partiel':'Dans la limite'];
    });
    const editor=printing?'':'<div class="facade-case" data-property-profile="'+esc(m.ref)+'"><div class="form-grid">'+
     resistanceNames.map((n,i)=>'<label class="field">'+n+',Rd ('+units[i]+')'+num(o[n],'data-resistance="'+n+'" min="0"')+'</label>').join('')+
     '<label class="field">Justification des Rd<input data-resistance-source value="'+esc(o.source??'')+'"></label></div></div>';
    return title+profilePlots+editor+(o.source?'<p>Justification des Rd · '+esc(o.source)+'</p>':'')+table(['Effort','Ed','Cas ELU','Rd','Ed / Rd','Comparaison'],rows);
   }).join('');
 }
 const resultState=()=>step===6?'ELS':'ELU';
 const resultCases=kind=>study().cases.filter(c=>c.state===kind);
 const activeCase=kind=>resultCases(kind).find(c=>c.id===selectedCases[kind])??resultCases(kind)[0];
 function runSection(kind){
  let current;
  try{current=results()}catch(error){return '<p>'+esc(error.message)+'</p>';}
  const c=activeCase(kind);
  displayedResult=c?run(c,current):null;
  return properties()+(c?'<label class="field">Combinaison<select data-result-case>'+resultCases(kind).map(r=>option(r.id,r.name,c.id)).join('')+'</select></label>'+resultView(c,displayedResult,current.basis):'<p>Créer une combinaison '+kind+' dans Cas de charges.</p>');
 }
 function report(){
  let out=geometryReport(project,element(),geometry);
  out+=section(tabs[1],table(['Action','Valeur caractéristique','Provenance'],actionRows().map(a=>[a.name,a.id==='G'?'Selon le bilan des masses':fmt(Number(a.value))+' '+a.unit,a.source])));
  out+=section(tabs[2],table(['Cas','État limite','Action dominante','Coefficients utilisés'],study().cases.map(c=>[c.name,c.state,actionRows().find(a=>a.id===c.leading)?.name,actionRows().filter(a=>c.terms[a.id]).map(a=>a.name+' × '+fmt(c.terms[a.id])).join(' · ')])));
  try{
   const current=results();
   out+=section(tabs[3],distribution(current.basis));
   out+=section('Modèle de calcul 3D','<p>Ossature élastique 3D, nœuds rigides, sans excentricités. Axe X normal, Y horizontal et Z vertical. Les efforts sont exprimés dans les axes locaux. Les déplacements et réactions sont exprimés dans les axes globaux.</p>'+
    table(['Profilé','E (MPa)','A (mm²)','Iy / Iz (mm⁴)','J (mm⁴)'],current.basis.members.map(m=>{
     const p=project.profiles.find(p=>p.id===m.ref),o=study().properties[m.ref]??{};
     return [m.name,o.E||p?.E,p?.area,[p?.iy,p?.iz].join(' / '),o.J||torsionConstant(p)];
    })));
   const resultReport=kind=>resultCases(kind).map(c=>'<h3>'+esc(c.name)+'</h3>'+resultView(c,run(c,current),current.basis,true)).join('')||'<p>Aucune combinaison '+kind+' définie.</p>';
   out+=section(tabs[4],resultReport('ELU'));
   out+=section(tabs[5],checks(current,true));
   out+=section(tabs[6],resultReport('ELS'));
  }catch(error){out+='<h2>Calcul incomplet</h2><p>'+esc(error.message)+'</p>';}
  printReport(project,'Rapport de calcul · '+label(element()),out);
 }
 function render(){
  const content=()=>{
   switch(step){
    case 0:return '<div class="row between"><label class="field">Élément de façade<select data-facade>'+facades.map(e=>option(e.id,label(e),id)).join('')+'</select></label><a href="#geometrie">Modifier la géométrie</a></div>';
    case 1:return actions();
    case 2:return cases();
    case 3:try{return distribution(results().basis)}catch(error){return '<p>'+esc(error.message)+'</p>'}
    case 4:case 6:return runSection(resultState());
    case 5:try{return checks(results())}catch(error){return '<p>'+esc(error.message)+'</p>'}
   }
  };
  host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a href="#calcul-facade" class="facade-sidebar-title">Calcul statique<span>Éléments de façade</span></a><nav aria-label="Étapes du calcul">'+tabs.map((t,i)=>button(t,'data-step="'+i+'"'+(step===i?' aria-current="step"':''))).join('')+'</nav></aside>'+
   '<div class="facade-content"><div class="facade-toolbar"><span>'+esc(project.name)+'</span>'+button('Imprimer le rapport de calcul','data-print-calculation')+'</div>'+
   '<h1>'+tabs[step]+'<span aria-hidden="true">.</span></h1><section class="panel"><p role="status">'+esc(message)+'</p>'+content()+'</section></div></div>';
  if(step===0)host.querySelector('.panel').append(geometry.form);
  const tabsNav=host.querySelector('nav');
  tabsNav.onclick=e=>{const t=e.target.closest('[data-step]');if(t){step=Number(t.dataset.step);render();host.querySelector('[data-step="'+step+'"]').focus();}};
 }
 function persist(){
  message=save(data,id)?'':'Impossible d’enregistrer l’étude dans le projet.';
 }
 host.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-print-calculation'))report();
  if(b.dataset.addCase){
   const kind=b.dataset.addCase;
   study().cases.push({id:crypto.randomUUID(),name:kind+' '+(count(kind)+1),state:kind,terms:{}});
   persist();render();
  }
  if(b.dataset.deleteCase){
   study().cases=study().cases.filter(c=>c.id!==b.dataset.deleteCase);
   persist();render();
  }
 };
 host.onchange=e=>{
  const t=e.target,s=study();
  if(t.hasAttribute('data-facade')){
   id=t.value;changeElement();persist();render();return;
  }
  if(t.hasAttribute('data-check-member')){selectedMember=t.value;render();return;}
  if(t.dataset.axis||t.hasAttribute('data-amplification')){
   if(t.dataset.axis)viewOptions[t.dataset.axis]=t.checked;
   else viewOptions.amplification=t.valueAsNumber>=0?t.valueAsNumber:null;
   render();return;
  }
  if(t.hasAttribute('data-result-case')||t.hasAttribute('data-effort')){
   if(t.hasAttribute('data-result-case'))selectedCases[resultState()]=t.value;
   else effort=t.value;
   render();return;
  }
  if(t.dataset.action){
   s.actions=t.checked?[...new Set([...s.actions,t.dataset.action])]:s.actions.filter(id=>id!==t.dataset.action);
   if(!t.checked)for(const c of s.cases)delete c.terms[t.dataset.action];
  }else if(t.closest('[data-case]')){
   const c=s.cases.find(c=>c.id===t.closest('[data-case]').dataset.case);
   if(t.hasAttribute('data-case-name'))c.name=t.value;
   else if(t.hasAttribute('data-case-state'))c.state=t.value;
   else if(t.hasAttribute('data-case-leading'))c.leading=t.value;
   else if(t.value!==''&&Number.isFinite(t.valueAsNumber))c.terms[t.dataset.factor]=t.valueAsNumber;
   else delete c.terms[t.dataset.factor];
  }else if(t.dataset.resistance||t.hasAttribute('data-resistance-source')){
   const profile=t.closest('[data-property-profile]').dataset.propertyProfile;
   const props=s.properties[profile]??={};
   if(t.hasAttribute('data-resistance-source'))props.source=t.value;
   else if(t.valueAsNumber>0)props[t.dataset.resistance]=t.valueAsNumber;
   else delete props[t.dataset.resistance];
   persist();render();return;
  }else if(t.dataset.property){
   const id=t.closest('[data-property-profile]').dataset.propertyProfile;
   const props=s.properties[id]??={};
   if(t.valueAsNumber>0)props[t.dataset.property]=t.valueAsNumber*(t.dataset.property==='J'?({mm:1,cm:10,m:1000}[unit(project)])**4:1);
   else delete props[t.dataset.property];
   persist();render();return;
  }else return;
  persist();
  host.querySelector('[role=status]').textContent=message;
 };
 host.oninput=e=>{
  if(!e.target.hasAttribute('data-angle'))return;
  angle=Number(e.target.value);
  const c=activeCase(resultState());
  const r=displayedResult;
  if(r?.value)host.querySelector('[data-facade-3d]').innerHTML=diagram(r.value,c.state==='ELS'?'ELS':effort,angle,project,viewOptions);
 };
 render();
}
