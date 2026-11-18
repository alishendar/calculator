import {esc,fmt,table,printReport} from './facade-report.mjs';
import {mountAnnexes,annexMarkup} from './plan-annexes.mjs';

const areas={3:5.03,'3.5':6.78,4:8.78,5:14.2,6:20.1,7:28.9,8:36.6,10:58,12:84.3,14:115,16:157,18:192,20:245,22:303,24:353,27:459,30:561};
const grades={'4.6':400,'5.6':500,'8.8':800,'10.9':1000,'A2-50':500,'A2-70':700,'A2-80':800,'A4-50':500,'A4-70':700,'A4-80':800};
const diameters=Object.keys(areas).sort((a,b)=>Number(a)-Number(b));
const stainless=grade=>grade.startsWith('A');
const sampleCase={name:'ELU 1',vx:12,vy:0,x:80,y:110,m:0,t:0};
const dimensions=[['width','Largeur (mm)'],['height','Hauteur (mm)']];
const loads=[['vx','Vx (kN)'],['vy','Vy (kN)'],['x','Application X (mm)'],['y','Application Y (mm)'],['m','Mz additionnel (kN·m)'],['t','Traction par vis (kN)']];
const assumptions='<p>Assemblage acier–acier, vis non précontraintes à tête non fraisée, un plan de cisaillement. Répartition élastique du cisaillement dans le plan, avec vis de même raideur. Traction par vis saisie directement. Résistances selon EN 1993-1-8:2005 pour l’acier carbone. Pour l’inox ISO 3506-1, calcul avec α = 0,5 sur filet et 0,6 sur tige selon EN 1993-1-4 (approche 2006). Vérifie le domaine d’application et la fiche du produit, en particulier pour les petits diamètres. Contrôles des tôles, des perçages et de l’effet de levier à effectuer séparément.</p>';

export function calculate(d,points,c){
 const diameter=Number(d.diameter),area=areas[diameter],fu=grades[d.grade],gamma=d.gamma;
 if(!area||!fu||!Number.isFinite(gamma)||gamma<=0)throw Error('Vérifie le diamètre, la classe et γM2.');
 if(![d.width,d.height].every(v=>Number.isFinite(v)&&v>0)||!points.length||
  points.some(([x,y])=>!(x>diameter/2&&x<d.width-diameter/2&&y>diameter/2&&y<d.height-diameter/2))||
  new Set(points.map(p=>p.join(','))).size!==points.length)throw Error('Vérifie les coordonnées des vis et les dimensions de la platine.');
 if(!loads.every(([k])=>Number.isFinite(c[k]))||c.t<0)throw Error('Renseigne les efforts et le point d’application.');
 const n=points.length,mean=k=>points.reduce((sum,p)=>sum+p[k],0)/n,cx=mean(0),cy=mean(1);
 const arms=points.map(([x,y])=>[x-cx,y-cy]);
 const polar=arms.reduce((sum,[x,y])=>sum+x*x+y*y,0);
 const moment=c.m*1000+(c.x-cx)*c.vy-(c.y-cy)*c.vx;
 if(!polar&&moment)throw Error('Le moment exige plusieurs vis dans ce modèle.');
 const alpha=d.thread&&(stainless(d.grade)||d.grade==='10.9')?.5:.6;
 const shearArea=d.thread?area:Math.PI*diameter**2/4;
 const vr=fu*alpha*shearArea/gamma/1000,tr=.9*fu*area/gamma/1000;
 const rows=arms.map(([x,y],i)=>{
  const vx=c.vx/n-(polar?moment*y/polar:0),vy=c.vy/n+(polar?moment*x/polar:0),v=Math.hypot(vx,vy);
  return {i,vx,vy,v,ratio:Math.max(v/vr,c.t/tr,v/vr+c.t/(1.4*tr))};
 });
 return {rows,vr,tr,moment:moment/1000};
}

export function mountBolts(host,project){
 const storage='sottas-assemblages:'+ (project?.id??'local');
 const data=JSON.parse(localStorage.getItem(storage)??'null')??{name:'Assemblage 1',width:150,height:150,
  diameter:12,grade:'8.8',gamma:1.25,thread:true,points:'40 40\n110 40\n40 110\n110 110',cases:[{...sampleCase}]};
 let active=0,passed=false;
 const save=()=>localStorage.setItem(storage,JSON.stringify(data));
 const field=(key,label,value,type='number')=>'<label class="field">'+label+'<input data-key="'+key+'" type="'+type+'" step="any" value="'+esc(value)+'"></label>';
 const select=(key,label,list)=>'<label class="field">'+label+'<select data-key="'+key+'">'+list.map(v=>'<option'+(String(data[key])===v?' selected':'')+'>'+v+'</option>').join('')+'</select></label>';
 const points=()=>data.points.trim().split(/\n/).filter(s=>s.trim()).map(line=>{
  const position=line.trim().split(/\s+/).map(x=>Number(x.replace(',','.')));
  if(position.length!==2||!position.every(Number.isFinite))throw Error('Saisis deux coordonnées X Y par ligne.');
  return position;
 });
 const results=(c,r)=>'<h3>'+esc(c.name)+'</h3><p>Moment au centre du groupe '+fmt(r.moment,3)+' kN·m · V<sub>Rd</sub> '+fmt(r.vr,2)+' kN · T<sub>Rd</sub> '+fmt(r.tr,2)+' kN</p>'+
  table(['Vis','Vx (kN)','Vy (kN)','V (kN)','T (kN)','Utilisation'],r.rows.map(v=>[v.i+1,fmt(v.vx,2),fmt(v.vy,2),fmt(v.v,2),fmt(c.t,2),fmt(v.ratio*100,1)+' %']),row=>r.rows[row[0]-1].ratio>1);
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
   '<label class="field">Coordonnées X Y (mm) · une vis par ligne<textarea data-key="points" rows="5">'+esc(data.points)+'</textarea></label>'+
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
  if(!key)return;
  const target=input.closest('[data-load]')?data.cases[active]:data;
  target[key]=input.type==='checkbox'?input.checked:input.type==='number'?(input.value===''?null:input.valueAsNumber):input.value;
  passed=false;
  host.querySelector('[role=status]').textContent='';
  if(target!==data&&key==='name')host.querySelector('[data-case]').options[active].textContent=input.value;
  save();
  refresh();
 };
 host.onclick=async event=>{
  const b=event.target.closest('button');
  if(!b?.matches('[data-add],[data-remove],[data-check],[data-print]'))return;
  const status=host.querySelector('[role=status]');
  try{
   if(b.matches('[data-add],[data-remove]')){
    if(b.matches('[data-add]')){data.cases.push({...sampleCase,name:'ELU '+(data.cases.length+1)});active=data.cases.length-1;}
    else if(data.cases.length>1){data.cases.splice(active,1);active=Math.max(0,active-1);}
    passed=false;save();render();return;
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
   const coords=table(['Vis','X (mm)','Y (mm)'],p.map(([x,y],i)=>[i+1,x,y]));
   const cases=table(['Cas',...loads.map(([,label])=>label)],data.cases.map(c=>[c.name,...loads.map(([k])=>c[k])]));
   const plan=host.querySelector('[data-out] svg')?.outerHTML??'';
   printReport(project??{},data.name,assumptions+geometry+plan+coords+cases+all+(project?await annexMarkup(project.id,'assemblages-visses'):''));
  }catch(error){status.textContent=error.message;}
 };
 render();
}

