import {cameraProjection,hidesPoint} from './shell-projection.mjs';

const fmt=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3});
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const kN=n=>fmt.format(n/1000);
const xy=p=>p.slice(0,2).map(v=>v.toFixed(2)).join(',');
const name=r=>r.face+' · rangée '+r.row+' · axe '+fmt.format(r.axis)+' mm';
const values=r=>['X','Y','Z'].map((s,i)=>s+' '+kN(r.force[i])).join(' · ')+' kN · Résultante '+kN(Math.hypot(...r.force))+' kN';

function reactionView(result,rotation,tilt,selected){
 const {shell,reactions}=result,view=cameraProjection(rotation,tilt);
 const nodes=shell.surfaceNodes;
 const yMin=nodes.reduce((v,p)=>Math.min(v,p.y),Infinity),yMax=nodes.reduce((v,p)=>Math.max(v,p.y),-Infinity);
 // The solver emits one depth strip for each consecutive point of the section.
 const section=[];
 for(const p of nodes.filter(p=>p.y===yMin)){
  const a=section.at(-2),b=section.at(-1);
  if(a&&Math.abs((b.x-a.x)*(p.z-b.z)-(b.z-a.z)*(p.x-b.x))<1e-8)section.pop();
  section.push(p);
 }
 const project=(p,y=p.y)=>view(p.x,y,p.z);
 const ends=section.flatMap(p=>[project(p,yMin),project(p,yMax)]);
 const range=k=>[Math.min(...ends.map(p=>p[k])),Math.max(...ends.map(p=>p[k]))];
 const [xmin,xmax]=range(0),[ymin,ymax]=range(1);
 const scale=Math.min(550/Math.max(1,xmax-xmin),245/Math.max(1,ymax-ymin));
 const place=([x,y,z])=>[350+(x-(xmin+xmax)/2)*scale,165+(y-(ymin+ymax)/2)*scale,z];
 const faces=section.slice(1).map((p,i)=>[section[i],p].map(q=>place(project(q,yMin))).concat([p,section[i]].map(q=>place(project(q,yMax)))));
 const depth=face=>face.reduce((sum,p)=>sum+p[2]/4,0);
 const panels=faces.sort((a,b)=>depth(b)-depth(a)).map(f=>'<polygon points="'+f.map(xy).join(' ')+'" fill="#dceaf0" stroke="#456378" stroke-width="1.25"/>').join('');
 const max=reactions.reduce((v,r)=>Math.max(v,Math.hypot(...r.force)),0);
 const markers=reactions.map((r,i)=>{
  const p=place(project(nodes[r.node])),hidden=faces.some(f=>hidesPoint(f,p,shell.extent*1e-7));
  const dir=view(...r.force),factor=max?41/max:0,dx=dir[0]*factor,dy=dir[1]*factor;
  const len=Math.hypot(dx,dy),active=i===selected,color=active?'#9b3422':'#176345';
  const tip=[p[0]+dx,p[1]+dy],head=Math.min(6,len*.48);
  let arrow='';
  if(len>.2){
   const u=dx/len,v=dy/len;
   arrow='<path d="M'+xy(p)+'L'+xy(tip)+'" fill="none" stroke-width="2" '+(hidden?'stroke-dasharray="3 2"':'')+'/>'+
    '<path d="M'+xy([tip[0]-head*u-head*v*.45,tip[1]-head*v+head*u*.45])+'L'+xy(tip)+'L'+xy([tip[0]-head*u+head*v*.45,tip[1]-head*v-head*u*.45])+'" fill="none" stroke-width="2"/>';
  }
  return {depth:p[2],html:'<g data-parapet-reaction="'+i+'" stroke="'+color+'" style="cursor:pointer"><title>'+escape(name(r))+' · '+values(r)+'</title>'+arrow+
   '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+(active?5:3.5)+'" fill="white" '+(hidden?'stroke-dasharray="2 2"':'')+'/>'+
   '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="9" fill="transparent" stroke="none"/></g>'};
 }).sort((a,b)=>b.depth-a.depth).map(m=>m.html).join('');
 const axes=['X','Y','Z'].map((letter,i)=>{
  const d=view(...[0,1,2].map(k=>Number(k===i)));
  return '<path d="M40 301l'+d[0]*22+' '+d[1]*22+'" stroke="'+['#a82d37','#207b52','#195a8c'][i]+'" stroke-width="2"/><text x="'+(36+32*d[0])+'" y="'+(305+32*d[1])+'">'+letter+'</text>';
 }).join('');
 return '<svg viewBox="0 0 700 340" role="img" aria-label="Réactions en trois dimensions sur toutes les rangées" style="display:block;width:100%;max-width:58rem;background:#f1f5f6;font:12px system-ui;touch-action:none">'+panels+markers+axes+'</svg>';
}

export function reactionDiagram(result,interactive){
 const largest=result.reactions.reduce((best,r)=>!best||r.magnitude>best.magnitude?r:best,null);
 return '<section data-parapet-reaction-diagram><h3>Réactions aux vis de fixation · ELU</h3><p>Chaque flèche représente la réaction de la vis sur la tôle. Toutes les rangées utilisent la même échelle. Les fixations derrière une face sont en pointillés.</p>'+
  '<div data-reaction-view>'+reactionView(result,-34,28,interactive?-1:result.reactions.indexOf(largest))+'</div>'+
  (interactive?'<div class="form-grid"><label>Fixation<select data-reaction-select><option value="">Choisir une vis</option>'+result.reactions.map((r,i)=>'<option value="'+i+'">'+escape(name(r))+'</option>').join('')+'</select></label><label>Rotation (°)<input data-reaction-angle type="range" min="-180" max="180" value="-34"></label><label>Inclinaison (°)<input data-reaction-tilt type="range" min="-89" max="89" value="28"></label></div><output data-reaction-values aria-live="polite">Sélectionne une vis pour lire ses efforts.</output>':largest?'<p>Réaction maximale · '+escape(name(largest))+' · '+values(largest)+'</p>':'')+'</section>';
}

export function bindReactionDiagram(panel,result){
 const plot=panel.querySelector('[data-reaction-view]'),select=panel.querySelector('select');
 const angle=panel.querySelector('[data-reaction-angle]'),tilt=panel.querySelector('[data-reaction-tilt]');
 const paint=()=>{
  const i=select.value===''?-1:Number(select.value);
  plot.innerHTML=reactionView(result,+angle.value,+tilt.value,i);
  panel.querySelector('output').textContent=i<0?'Sélectionne une vis pour lire ses efforts.':name(result.reactions[i])+' · '+values(result.reactions[i]);
 };
 panel.addEventListener('input',paint);
 let drag;
 plot.onpointerdown=e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,a:+angle.value,b:+tilt.value,hit:e.target.closest('[data-parapet-reaction]')?.dataset.parapetReaction,moved:false};plot.setPointerCapture(e.pointerId);};
 plot.onpointermove=e=>{
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  drag.moved=true;angle.value=((drag.a+dx*.5+540)%360+360)%360-180;tilt.value=Math.max(-89,Math.min(89,drag.b+dy*.5));paint();
 };
 plot.onpointerup=()=>{if(drag&&!drag.moved&&drag.hit!=null){select.value=drag.hit;paint();}drag=null;};
 plot.onlostpointercapture=()=>{drag=null;};
}
