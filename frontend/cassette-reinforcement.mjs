import {makeFold} from './sections/folded.mjs?v=faces-collage';

export const reinforcementTypes=[['L','Cornière'],['U','U'],['Z','Z'],['OMEGA','Oméga'],['UC','U avec retours']];
const format=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:2});
const number=(value,fallback)=>value==null?fallback:Number(value);
export function reinforcementProfile(config){
 return makeFold({type:config.type,H:number(config.H,40),B:number(config.B,60),C:number(config.C,30),tool:config.tool??'6'},config.material);
}

export function reinforcementOrientation(profile,id){
 const face=profile.flatFaces.find(face=>face.id===id);
 if(!face)return null;
 const dx=face.b[0]-face.a[0],dy=face.b[1]-face.a[1],length=Math.hypot(dx,dy);
 const normal=[-dy/length,dx/length],tangent=[dx/length,dy/length];
 const distance=([x,y])=>(x-face.a[0])*normal[0]+(y-face.a[1])*normal[1];
 const distances=profile.boundary.map(distance);
 const tolerance=.02;
 const sign=Math.min(...distances)>=-tolerance?1:Math.max(...distances)<=tolerance?-1:0;
 if(!sign)return null;
 const place=([x,y])=>[x*tangent[0]+y*tangent[1],sign*distance([x,y])];
 const boundary=profile.boundary.map(place),midline=profile.midline.map(place);
 const glued=profile.flatFaces.filter(side=>Math.abs(distance(side.a))<tolerance&&Math.abs(distance(side.b))<tolerance);
 return {boundary,midline,glued,contacts:glued.map(side=>[place(side.a),place(side.b)])};
}

const line=(a,b,color,extra='')=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" '+extra+'/>';
const polygon=(points,fill)=>'<polygon points="'+points.map(p=>p.join(',')).join(' ')+'" fill="'+fill+'" stroke="#284956" stroke-width="1"/>';
const svg=(title,view,body)=>'<svg viewBox="'+view+'" aria-label="'+title+'" style="width:100%;max-height:32rem;font:13px system-ui">'+body+'</svg>';

export function reinforcementFaceDrawing(profile,orientation,interactive){
 const span=Math.max(profile.b,profile.h),scale=Math.min(290/span,5);
 const point=([x,y])=>[180+x*scale,170-y*scale];
 const faces=interactive?profile.flatFaces.map((face,i)=>{
  const canGlue=Boolean(reinforcementOrientation(profile,face.id));
  const active=orientation?.glued.some(side=>side.id===face.id);
  if(!canGlue)return '';
  const a=point(face.a),b=point(face.b);
  return '<g role="button" tabindex="0" aria-label="Coller sur la face '+(i+1)+'" aria-pressed="'+Boolean(active)+'" data-glue-face="'+face.id+'" style="cursor:pointer">'+
   line(a,b,'transparent','stroke-width="12"')+line(a,b,active?'#ba2159':'#197b85','stroke-width="2.2"')+'</g>';
 }).join(''):'';
 return '<h3>Faces de collage</h3>'+svg('Section du renfort et faces de collage','0 0 360 345',polygon(profile.boundary.map(point),'#bcd5df')+faces)+
  (interactive?'<p>Clique sur une face en bleu. Les faces dans le même plan de collage passent en rose.</p>':'');
}

export function reinforcementLayout(profile,orientation,config,height,count){
 if(!orientation||!(height>0&&Number.isInteger(count)&&count>0&&count<=100))return null;
 const first=number(config.first||null,height/(count+1));
 const top=count===1?height-first:number(config.top||null,config.pitch?height-first-Number(config.pitch)*(count-1):height/(count+1));
 const pitch=count===1?0:(height-first-top)/(count-1);
 const low=Math.min(...orientation.boundary.map(p=>p[0])),high=Math.max(...orientation.boundary.map(p=>p[0]));
 const center=(low+high)/2,half=(high-low)/2;
 const levels=Array.from({length:count},(_,i)=>first+i*pitch);
 if(first-half<0||levels.at(-1)+half>height||count>1&&pitch<2*half)return null;
 const place=([vertical,depth])=>[vertical-center,depth];
 return {levels,pitch,boundary:orientation.boundary.map(place),midline:orientation.midline.map(place),
  contacts:orientation.contacts.map(segment=>segment.map(place))};
}

export function reinforcementCut(layout,height,thickness,interactive=false){
 const depth=Math.max(0,...layout.boundary.map(p=>p[1]));
 const scale=Math.min(340/height,160/Math.max(depth,1)),at=(z,x=0)=>[110+x*scale,380-z*scale];
 const levels=layout.levels;
 const sheet=polygon([at(0,-thickness),at(0),at(height),at(height,-thickness)],'#b8cbd1');
 const profiles=levels.map(z=>polygon(layout.boundary.map(([y,x])=>at(z+y,x)),'#9bc7cf')+
  layout.contacts.map(segment=>line(...segment.map(([y,x])=>at(z+y,x)),'#ba2159','stroke-width="3"')).join('')).join('');
 const labels={first:'la distance du bas au premier axe',pitch:'l’entraxe commun des renforts',top:'la distance du dernier axe au haut'};
 const dimensions=[0,...levels,height].slice(1).map((z,i)=>{
  const base=[0,...levels][i],a=at(base,-22)[1],b=at(z,-22)[1];
  const key=i===0?'first':i===levels.length?'top':'pitch';
  const value=z-base,y=(a+b)/2+4;
  const caption=interactive&&key!=='pitch'?'<g role="button" tabindex="0" data-reinforcement-dimension="'+key+'" data-value="'+value+'" data-x="34" data-y="'+y+
   '" aria-label="Modifier '+labels[key]+'" style="cursor:text"><title>Modifier '+labels[key]+'</title>'+
   '<rect x="5" y="'+(y-13)+'" width="55" height="18" rx="3" fill="#edf5f8"/>'+
   '<text x="55" y="'+y+'" text-anchor="end" fill="#125980" font-weight="650">'+format.format(value)+'</text></g>':
   '<text x="60" y="'+y+'" text-anchor="end">'+format.format(value)+'</text>';
  return line([66,a],[66,b],'#476475')+line([61,b],[71,b],'#476475')+(Math.abs(a-b)>=14?caption:'');
 }).join('');
 return '<h3>Coupe verticale · implantation des renforts</h3>'+svg('Coupe de la cassette et position des renforts','0 0 310 420',sheet+profiles+dimensions)+
  '<p>Premier axe depuis le bas : '+format.format(levels[0])+' mm'+
  (levels.length>1?' · Entraxe : '+format.format(layout.pitch)+' mm':'')+' · Dernier axe depuis le haut : '+format.format(height-levels.at(-1))+' mm.</p>'+(interactive?'<p>Clique sur une cote pour la modifier. Les entraxes intermédiaires sont calculés automatiquement.</p>':'');
}
