import {esc,fmt,table,printReport} from './facade-report.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const areas={3:5.03,'3.5':6.78,4:8.78,5:14.2,6:20.1,7:28.9,8:36.6,10:58,12:84.3,14:115,16:157,18:192,20:245,22:303,24:353,27:459,30:561};
const grades={'4.6':400,'5.6':500,'8.8':800,'10.9':1000,'A2-50':500,'A2-70':700,'A2-80':800,'A4-50':500,'A4-70':700,'A4-80':800};
const diameters=Object.keys(areas).sort((a,b)=>Number(a)-Number(b));
const stainless=grade=>grade.startsWith('A');
const sampleCase={name:'ELU 1',vx:12,vy:0,nx:0,n:0,x:80,y:110,m:0,t:0};
const dimensions=[['width','Largeur (mm)'],['height','Hauteur (mm)']];
const loads=[['vx','Vx (kN)'],['vy','Vy (kN)'],['nx','Nx · longitudinal dans le plan (kN)'],['n','N · traction totale hors plan (kN)'],['x','Application X (mm)'],['y','Application Y (mm)'],['m','Mz additionnel (kN·m)'],['t','Traction additionnelle par vis (kN)']];
const assumptions='<p>Assemblage acier–acier, vis non précontraintes à tête non fraisée, un plan pour deux tôles ou deux plans à partage égal pour un sandwich symétrique. Répartition élastique du cisaillement dans le plan, avec vis de même raideur. Nx s’ajoute à Vx dans le plan. N est réparti uniformément entre les vis. Résistances selon EN 1993-1-8:2005 pour l’acier carbone. Pour l’inox ISO 3506-1, calcul avec α = 0,5 sur filet et 0,6 sur tige selon EN 1993-1-4 (approche 2006). Vérifie le domaine d’application et la fiche du produit, en particulier pour les petits diamètres. Vérifier séparément le poinçonnement, l’effet de levier et les autres chemins de rupture.</p>';

export function calculate(d,points,c){
 const diameter=Number(d.diameter),area=areas[diameter],fu=grades[d.grade],gamma=d.gamma;
 if(!area||!fu||!Number.isFinite(gamma)||gamma<=0)throw Error('Vérifie le diamètre, la classe et γM2.');
 if(![d.width,d.height].every(v=>Number.isFinite(v)&&v>0)||!points.length||
  points.some(([x,y])=>!(x>diameter/2&&x<d.width-diameter/2&&y>diameter/2&&y<d.height-diameter/2))||
  new Set(points.map(p=>p.join(','))).size!==points.length)throw Error('Vérifie les coordonnées des vis et les dimensions de la platine.');
 if(!loads.every(([k])=>Number.isFinite(c[k]))||c.t<0||c.n<0)throw Error('Renseigne les efforts et le point d’application.');
 const totalX=c.vx+c.nx;
 const n=points.length,mean=k=>points.reduce((sum,p)=>sum+p[k],0)/n,cx=mean(0),cy=mean(1);
 const arms=points.map(([x,y])=>[x-cx,y-cy]);
 const polar=arms.reduce((sum,[x,y])=>sum+x*x+y*y,0);
 const moment=c.m*1000+(c.x-cx)*c.vy-(c.y-cy)*totalX;
 if(!polar&&moment)throw Error('Le moment exige plusieurs vis dans ce modèle.');
 const alpha=d.thread&&(stainless(d.grade)||d.grade==='10.9')?.5:.6;
 const shearArea=d.thread?area:Math.PI*diameter**2/4;
 const planes=d.stack==='3'?2:1;
 const vr=planes*fu*alpha*shearArea/gamma/1000,tr=.9*fu*area/gamma/1000;
 const tension=c.t+c.n/n;
 const rows=arms.map(([x,y],i)=>{
  const vx=totalX/n-(polar?moment*y/polar:0),vy=c.vy/n+(polar?moment*x/polar:0),v=Math.hypot(vx,vy);
  return {i,vx,vy,v,ratio:Math.max(v/vr,tension/tr,v/vr+tension/(1.4*tr))};
 });
 return {rows,vr,tr,tension,force:Math.hypot(totalX,c.vy),moment:moment/1000};
}

const gridFields=[['columns','Colonnes'],['rows','Rangées'],['startX','Origine X (mm)'],['startY','Origine Y (mm)'],['pitchX','Entraxe X (mm)'],['pitchY','Entraxe Y (mm)']];
const plateFields=[['thickness','Épaisseur (mm)'],['fy','fy / f₀ (MPa)'],['fu','fu (MPa)'],['gm1','γ du terme de cisaillement'],['gm2','γM2'],['lt','Longueur nette en traction (mm)'],['lv','Longueur nette en cisaillement (mm)'],['bearing','Rd locale par trou (kN, facultatif)']];
const blankPlate=()=>({material:'Acier',thickness:null,fy:null,fu:null,gm1:null,gm2:null,lt:null,lv:null,bearing:null});
export function plateRows(data,result){
 return data.plates.slice(0,Number(data.stack)).map((p,i)=>{
  const share=data.stack==='3'&&i!==1?.5:1;
  const force=result.force*share;
  const local=Math.max(...result.rows.map(r=>r.v))*share;
  const positive=['thickness','fy','fu','gm1','gm2','lt','lv'].every(k=>Number.isFinite(p[k])&&p[k]>0);
  const rd=positive?.5*p.fu*p.lt*p.thickness/(1000*p.gm2)+p.fy*p.lv*p.thickness/(1000*Math.sqrt(3)*p.gm1):null;
  const block=rd!==null&&Math.abs(result.moment)<1e-9?fmt(100*force/rd,1)+' %':'À vérifier';
  const hole=p.bearing>0?fmt(100*local/p.bearing,1)+' %':'À vérifier';
  return [i+1,p.material,fmt(p.thickness),fmt(force),fmt(rd),block,fmt(local),hole];
 });
}

export function mountBolts(host,project){
 const storage='sottas-assemblages:'+ (project?.id??'local');
 const data=JSON.parse(localStorage.getItem(storage)??'null')??{name:'Assemblage 1',width:150,height:150,
  diameter:12,grade:'8.8',gamma:1.25,thread:true,points:'40 40\n110 40\n40 110\n110 110',cases:[{...sampleCase}]};
 data.stack??='2';
 data.plates??=Array.from({length:3},blankPlate);
 data.grid??={columns:2,rows:2,startX:40,startY:40,pitchX:70,pitchY:70};
 data.layout??=data.points==='40 40\n110 40\n40 110\n110 110'?'Trame':'Coordonnées';
 for(const c of data.cases){c.nx??=0;c.n??=0;}
 let active=0,passed=false;
 const save=()=>localStorage.setItem(storage,JSON.stringify(data));
 const field=(key,label,value,type='number')=>'<label class="field">'+label+'<input data-key="'+key+'" type="'+type+'" step="any" value="'+esc(value)+'"></label>';
 const select=(key,label,list)=>'<label class="field">'+label+'<select data-key="'+key+'">'+list.map(v=>'<option'+(String(data[key])===v?' selected':'')+'>'+v+'</option>').join('')+'</select></label>';
 const points=()=>{
  if(data.layout==='Coordonnées'){
   return data.points.trim().split(/\n/).filter(line=>line.trim()).map(line=>{
    const xy=line.trim().split(/\s+/).map(v=>Number(v.replace(',','.')));
    if(xy.length!==2||!xy.every(Number.isFinite))throw Error('Renseigne toutes les coordonnées.');
    return xy;
   });
  }
  const {columns,rows,startX,startY,pitchX,pitchY}=data.grid;
  if(![columns,rows].every(v=>Number.isInteger(v)&&v>0&&v<=20)||
   ![startX,startY,pitchX,pitchY].every(Number.isFinite)||columns>1&&pitchX<=0||rows>1&&pitchY<=0)
   throw Error('Vérifie les rangées, les colonnes et les entraxes.');
  return Array.from({length:rows},(_,y)=>Array.from({length:columns},(_,x)=>[startX+x*pitchX,startY+y*pitchY])).flat();
 };
 const plateResults=r=>'<h3>Contrôle des plaques</h3><p>Déchirure en bloc selon EN 1993-1-8 §3.10.2 ou EN 1999-1-1 §8.2.2, avec coefficient de traction 0,5. Saisis les longueurs après déduction des trous pour le chemin de rupture du groupe. Un moment au centre impose une vérification séparée du chemin de rupture. La pression locale compare l’effort maximal à la résistance par trou saisie.</p>'+
  table(['Plaque','Matériau','t (mm)','Effort global (kN)','Bloc Rd (kN)','Déchirure','Effort local (kN)','Pression locale'],plateRows(data,r),row=>[row[5],row[7]].some(v=>parseFloat(v.replace(',','.'))>100));
 const results=(c,r)=>'<h3>'+esc(c.name)+'</h3><p>Moment au centre du groupe '+fmt(r.moment,3)+' kN·m · V<sub>Rd</sub> '+fmt(r.vr,2)+' kN · T<sub>Rd</sub> '+fmt(r.tr,2)+' kN</p>'+
  table(['Vis','Vx (kN)','Vy (kN)','V (kN)','T (kN)','Utilisation'],r.rows.map(v=>[v.i+1,fmt(v.vx,2),fmt(v.vy,2),fmt(v.v,2),fmt(r.tension,2),fmt(v.ratio*100,1)+' %']),row=>r.rows[row[0]-1].ratio>1)+plateResults(r);
 function refresh(){
  const out=host.querySelector('[data-out]');
  try{
   const p=points(),c=data.cases[active],r=calculate(data,p,c),worst=r.rows.reduce((a,b)=>a.ratio>=b.ratio?a:b);
   const scale=Math.min(380/data.width,280/data.height),w=data.width*scale,h=data.height*scale;
   const plot=([x,y])=>[25+x*scale,25+h-y*scale];
   const [lx,ly]=plot([c.x,c.y]);
   out.innerHTML='<svg viewBox="0 0 '+(w+50)+' '+(h+50)+'" style="max-height:320px" aria-label="Plan de la platine">'+
    '<rect x="25" y="25" width="'+w+'" height="'+h+'" fill="#e8eef0" stroke="#355966"/>'+
    p.map((pt,i)=>{const [x,y]=plot(pt);return '<circle cx="'+x+'" cy="'+y+'" r="10" fill="'+(i===worst.i?'#ac2036':'#355966')+'"><title>Vis '+(i+1)+' · '+pt.join(' / ')+' mm</title></circle><text x="'+x+'" y="'+(y+4)+'" text-anchor="middle" fill="white" font-size="11">'+(i+1)+'</text>';}).join('')+
    (lx>0&&ly>0&&lx<w+50&&ly<h+50?'<circle cx="'+lx+'" cy="'+ly+'" r="4" fill="#af5900"><title>Point d’application</title></circle>':'')+'</svg>'+
    '<p><strong>Vis dimensionnante '+(worst.i+1)+' · '+fmt(worst.ratio*100,1)+' %</strong></p>'+results(c,r)+
    '<details><summary>Comparer les diamètres et classes sur tous les cas</summary>'+table(['Diamètre M','Classe','Utilisation maximale'],diameters.flatMap(diameter=>Object.keys(grades).flatMap(grade=>{
     try{return [[diameter,grade,fmt(Math.max(...data.cases.flatMap(load=>calculate({...data,diameter,grade},p,load).rows.map(v=>v.ratio)))*100,1)+' %']];}catch{return [];}
    })))+'</details>';
  }catch(error){out.textContent=error.message;}
 }
 function render(){
  const c=data.cases[active];
  host.innerHTML='<h1>Assemblages vissés</h1><div class="facade-editor"><section class="panel"><h2>Géométrie et visserie</h2>'+
   field('name','Nom',data.name,'text')+'<div class="form-grid">'+dimensions.map(([k,label])=>field(k,label,data[k])).join('')+
   select('diameter','Diamètre métrique à pas gros',diameters)+select('grade','Classe acier / inox',Object.keys(grades))+field('gamma','γM2',data.gamma)+
   '<label class="check"><input type="checkbox" data-key="thread" '+(data.thread?'checked':'')+'> Filetage dans le plan de cisaillement</label></div>'+
   '<label class="field">Plans de cisaillement<select data-key="stack">'+
   [['2','1 plan · 2 plaques'],['3','2 plans · 3 plaques']].map(([value,label])=>
    '<option value="'+value+'"'+(data.stack===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
   data.plates.slice(0,Number(data.stack)).map((plate,i)=>'<fieldset data-plate="'+i+'"><legend>Plaque '+(i+1)+(data.stack==='3'&&i===1?' · centrale':'')+'</legend><div class="form-grid">'+
    '<label class="field">Matériau<select data-key="material">'+['Acier','Inox','Aluminium'].map(m=>'<option'+(plate.material===m?' selected':'')+'>'+m+'</option>').join('')+'</select></label>'+
    plateFields.map(([k,label])=>field(k,label,plate[k])).join('')+'</div></fieldset>').join('')+
   '<h2>Disposition des vis</h2>'+select('layout','Type de disposition',['Trame','Coordonnées'])+
   (data.layout==='Trame'?'<div class="form-grid" data-grid>'+gridFields.map(([k,label])=>field(k,label,data.grid[k])).join('')+'</div>':
    '<div data-points><table><thead><tr><th>Vis</th><th>X (mm)</th><th>Y (mm)</th></tr></thead><tbody>'+
    data.points.split(/\n/).filter(line=>line.trim()).map((line,i)=>'<tr><th>'+(i+1)+'</th>'+line.trim().split(/\s+/).slice(0,2).map((value,j)=>'<td><input type="number" step="any" aria-label="'+(j?'Y':'X')+' vis '+(i+1)+'" value="'+esc(value.replace(',','.'))+'"></td>').join('')+'</tr>').join('')+
    '</tbody></table><button data-point-add>Ajouter une vis</button><button data-point-remove>Retirer la dernière vis</button></div>')+
   '<h2>Cas ELU</h2><div class="row"><select data-case aria-label="Cas ELU">'+data.cases.map((v,i)=>'<option value="'+i+'"'+(i===active?' selected':'')+'>'+esc(v.name)+'</option>').join('')+
   '</select><button data-add>Ajouter</button><button data-remove '+(data.cases.length===1?'disabled':'')+'>Retirer</button></div><div data-load>'+
   field('name','Nom du cas',c.name,'text')+'<div class="form-grid">'+loads.map(([k,label])=>field(k,label,c[k])).join('')+
   '</div></div><h2>Plausibilité</h2><p>Calcule le moment total au centre du groupe pour le cas affiché, en kN·m.</p>'+
   '<input type="number" step="any" aria-label="Moment total" data-answer><button data-check>Vérifier</button> <button data-print>Imprimer le rapport</button><p role="status"></p></section>'+
   '<section class="panel"><h2>Plan et résultats</h2>'+assumptions+'<div data-out></div></section></div>'+(project?'<section class="panel" data-annex></section>':'');
  if(project)mountAnnexes(host.querySelector('[data-annex]'),project.id,'assemblages-visses').catch(error=>{host.querySelector('[role=status]').textContent=error.message;});
  refresh();
 }
 host.onchange=event=>{
  const input=event.target;
  if(input.matches('[data-case]')){active=Number(input.value);passed=false;render();return;}
  const key=input.dataset.key;
  if(input.closest('[data-points]')){
   const fields=[...host.querySelectorAll('[data-points] tbody tr')];
   data.points=fields.map(row=>[...row.querySelectorAll('input')].map(i=>i.value||'?').join(' ')).join('\n');
   passed=false;save();refresh();return;
  }
  if(!key)return;
  const plate=input.closest('[data-plate]');
  const target=plate?data.plates[Number(plate.dataset.plate)]:input.closest('[data-grid]')?data.grid:input.closest('[data-load]')?data.cases[active]:data;
  target[key]=input.type==='checkbox'?input.checked:input.type==='number'?(input.value===''?null:input.valueAsNumber):input.value;
  passed=false;
  host.querySelector('[role=status]').textContent='';
  if(target!==data&&key==='name')host.querySelector('[data-case]').options[active].textContent=input.value;
  save();
  if(key==='stack'||key==='layout'){render();return;}
  refresh();
 };
 host.onclick=async event=>{
  const b=event.target.closest('button');
  if(!b?.matches('[data-add],[data-remove],[data-check],[data-print],[data-point-add],[data-point-remove]'))return;
  const status=host.querySelector('[role=status]');
  try{
   if(b.matches('[data-add],[data-remove]')){
    if(b.matches('[data-add]')){data.cases.push({...sampleCase,name:'ELU '+(data.cases.length+1)});active=data.cases.length-1;}
    else if(data.cases.length>1){data.cases.splice(active,1);active=Math.max(0,active-1);}
    passed=false;save();render();return;
   }
   if(b.matches('[data-point-add],[data-point-remove]')){
    const lines=data.points.split(/\n/).filter(line=>line.trim());
    if(b.matches('[data-point-add]'))lines.push('0 0');
    else if(lines.length>1)lines.pop();
    data.points=lines.join('\n');passed=false;save();render();return;
   }
   const p=points();
   if(b.matches('[data-check]')){
    const expected=calculate(data,p,data.cases[active]).moment;
    passed=Math.abs(host.querySelector('[data-answer]').valueAsNumber-expected)<=.01;
    status.textContent=passed?'Moment vérifié.':'Revois le centre du groupe, le bras de levier et le signe du moment.';
    return;
   }
   if(!passed)throw Error('Valide le contrôle de plausibilité avant l’impression.');
   const all=data.cases.map(c=>results(c,calculate(data,p,c))).join('');
   const geometry=table(['Paramètre','Valeur'],[['Platine (mm)',data.width+' × '+data.height],['Vis','M'+data.diameter+' · '+data.grade],['γM2',data.gamma],['Filetage dans le plan',data.thread?'Oui':'Non']]);
   const plates=table(['Plaque','Matériau',...plateFields.map(([,label])=>label)],data.plates.slice(0,Number(data.stack)).map((p,i)=>[i+1,p.material,...plateFields.map(([k])=>p[k]??'—')]));
   const coords=table(['Vis','X (mm)','Y (mm)'],p.map(([x,y],i)=>[i+1,x,y]));
   const cases=table(['Cas',...loads.map(([,label])=>label)],data.cases.map(c=>[c.name,...loads.map(([k])=>c[k])]));
   const plan=host.querySelector('[data-out] svg')?.outerHTML??'';
   printReport(project??{},data.name,assumptions+geometry+plates+plan+coords+cases+all+(project?await annexMarkup(project.id,'assemblages-visses'):''));
  }catch(error){status.textContent=error.message;}
 };
 render();
}

