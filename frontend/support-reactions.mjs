import {esc,table} from './facade-report.mjs';
const fmt=v=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3}).format(Math.abs(v)<.0005?0:v);
const axes=['X','Y','Z','Mx','My','Mz'];
export function supportReactions(lines,supports){
 if(!supports.length)return '<p>Aucune réaction d’appui disponible pour ce cas ELU.</p>';
 const project=([x,y,z])=>[y-.55*x,-z+.18*y+.32*x];
 const all=[...lines.flat(),...supports.map(s=>s.point)].map(project);
 const range=i=>[Math.min(...all.map(p=>p[i])),Math.max(...all.map(p=>p[i]))];
 const [xmin,xmax]=range(0),[ymin,ymax]=range(1);
 const scale=Math.min(310/(xmax-xmin||1),235/(ymax-ymin||1));
 const at=p=>{const [x,y]=project(p);return [450+(x-(xmin+xmax)/2)*scale,155+(y-(ymin+ymax)/2)*scale];};
 const line=(p,q,color,w)=>'<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+q[0]+'" y2="'+q[1]+'" stroke="'+color+'" stroke-width="'+w+'"/>';
 let svg=lines.map(([a,b])=>line(at(a),at(b),'#405e6e',2)).join('');
 const marks=supports.map(s=>({...s,p:at(s.point)}));
 let height=305;
 for(const side of [-1,1]){
  let last=10;
  for(const s of marks.filter(m=>(m.p[0]<450?-1:1)===side).sort((a,b)=>a.p[1]-b.p[1])){
   const [x,y]=s.p,labelY=Math.max(y,last+37),endX=450+side*185;
   last=labelY;height=Math.max(height,last+30);
   const components=s.values.slice(0,3).map((v,i)=>axes[i]+' '+fmt(v)).join(' · ');
   const [dx,dy]=project(s.values),mag=Math.hypot(dx,dy);
   if(mag>1e-9){const u=dx/mag,v=dy/mag;svg+=line([x-23*u,y-23*v],s.p,'#186b42',2)+'<path d="M '+(x-7*u+3*v)+' '+(y-7*v-3*u)+' L '+x+' '+y+' L '+(x-7*u-3*v)+' '+(y-7*v+3*u)+'" fill="#186b42"/>';}
   svg+=line(s.p,[endX,labelY],'#8da4a8',1)+'<circle cx="'+x+'" cy="'+y+'" r="3" fill="#17683b"/><text x="'+(endX+side*5)+'" y="'+(labelY-3)+'" text-anchor="'+(side<0?'end':'start')+'"><tspan font-weight="bold">'+esc(s.name)+'</tspan><tspan x="'+(endX+side*5)+'" dy="15">'+components+'</tspan></text>';
  }
 }
 return '<figure style="margin:.8rem 0"><svg role="img" aria-label="Réactions aux appuis ELU" style="width:100%;background:#f2f6f7;font:12px sans-serif" viewBox="0 0 900 '+height+'">'+svg+'</svg><figcaption>Réactions des appuis sur la structure · forces en kN dans le repère global.</figcaption></figure>'+table(['Appui',...axes.map((v,i)=>v+(i<3?' (kN)':' (kN·m)'))],supports.map(s=>[s.name,...s.values.map(fmt)]));
}
