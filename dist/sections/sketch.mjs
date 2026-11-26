import {sectionAxes} from './axes.mjs';

import {profiles} from './catalog.mjs';
import {flatProfiles} from './flats.mjs';
import {makeFold} from './folded.mjs';

export function sectionOutline(record,section){
 let p;
 try {p=section??(record.fold?makeFold(record.fold,record.grade):profiles[record.catalogSection]??flatProfiles[record.catalogSection]);} catch {return null}
 if(!p||!(p.b>0&&p.h>0))return null;
 const {b,h,t,tw,tf}=p;
 const x=p.shape==='FOLD'?p.yMin:-b/2, y=p.shape==='FOLD'?-p.zMax:-h/2;
 const radius=(value,limit)=>Math.min(Math.max(0,value??0),limit);
 const rect=(x,y,w,h,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'"/>';
 let shape;
 if(p.shape==='FOLD')shape='<polygon points="'+p.boundary.map(([u,v])=>u+','+-v).join(' ')+'"/>';
 else if(p.shape==='ROUND')shape='<circle r="'+b/2+'"/>';
 else if(p.shape==='CHS')shape='<circle r="'+b/2+'"/><circle r="'+(b/2-t)+'" class="section-hole"/>';
 else if(p.shape==='RHS')shape=rect(x,y,b,h,radius(p.r,Math.min(b,h)/2))+rect(x+t,y+t,b-2*t,h-2*t,radius(p.ri,Math.min(b-2*t,h-2*t)/2)).replace('<rect','<rect class="section-hole"');
 else if(p.shape==='I'){
  const r=radius(p.r,Math.min((b-tw)/2,(h-2*tf)/2)),l=-tw/2,k=tw/2,u=y+tf,v=y+h-tf,R=x+b;
  shape='<path d="M '+x+' '+y+' H '+R+' V '+u+' H '+(k+r)+' Q '+k+' '+u+' '+k+' '+(u+r)+' V '+(v-r)+' Q '+k+' '+v+' '+(k+r)+' '+v+' H '+R+' V '+(y+h)+' H '+x+' V '+v+' H '+(l-r)+' Q '+l+' '+v+' '+l+' '+(v-r)+' V '+(u+r)+' Q '+l+' '+u+' '+(l-r)+' '+u+' H '+x+' Z"/>';
 }else shape=rect(x,y,b,h);
 return {p,x,y,shape};
}

export function sectionSketch(record,section,{compact=false,unit='mm'}={}){
 const outline=sectionOutline(record,section);
 if(!outline)return '';
 const {p,x,y,shape}=outline,{b,h,t,tw,tf}=p;
 const scale=[1,2,5,10,20].find(k=>Math.max(b,h)/k<=85)??50;
 const u=scale, line=(a,b,c,d)=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'"/>';
 const text=(a,b,label)=>'<text x="'+a+'" y="'+b+'" font-size="'+(3.3*u)+'" text-anchor="middle">'+label+'</text>';
 const unitFactor=({mm:1,cm:10,m:1000})[unit]??1;
 const fmt=n=>new Intl.NumberFormat('fr-CH',{maximumFractionDigits:6}).format(n/unitFactor);
 const bottom=y+h+8*u,right=x+b+8*u;
 const dimensions=line(x,y+h,x,bottom+2*u)+line(x+b,y+h,x+b,bottom+2*u)+line(x,bottom,x+b,bottom)+
 line(x,y,right+2*u,y)+line(x,y+h,right+2*u,y+h)+line(right,y,right,y+h)+text(x+b/2,bottom+5*u,fmt(b))+text(right+7*u,y+h/2,fmt(h));
 const foldNotes=p.fold?['H '+fmt(p.fold.H)+' '+unit,'B '+fmt(p.fold.B)+' '+unit,...(['L','U'].includes(p.fold.type)?[]:['Retour C '+fmt(p.fold.C)+' '+unit]),'Rayon intérieur '+fmt(p.ri)+' '+unit].join(' · '):'';
 const notes=p.shape==='ROUND'?'Ø '+fmt(b)+' '+unit:p.shape==='I'?'Âme '+fmt(tw)+' mm · Semelle '+fmt(tf)+' '+unit:p.shape==='CHS'?'Ø '+fmt(b)+' mm · Épaisseur '+fmt(t)+' '+unit:p.shape==='FOLD'||p.shape==='RHS'?'Épaisseur '+fmt(t)+' '+unit:'';
 return '<figure class="profile-sketch"><svg role="img" aria-label="Section cotée en millimètres" style="width:'+((b+28*u)/scale)+'mm" viewBox="'+[x-3*u,y-4*u,b+28*u,h+19*u].join(' ')+'"><g class="section-outline">'+shape+'</g><g class="section-dimensions">'+dimensions+'</g>'+sectionAxes(0,0,x+b+3*u,y-2*u,2.1*u)+'</svg><figcaption>'+[foldNotes,notes,compact?'Cotes en '+unit:'Cotes en '+unit+' · Échelle nominale 1:'+scale].filter(Boolean).join(' · ')+'</figcaption></figure>';
}

export function sectionFaceWidth(record, rotation=0){
 const section=sectionOutline(record)?.p;
 const angle=(Number.isFinite(rotation)?rotation%360:0)*Math.PI/180;
 const c=Math.cos(angle),s=Math.sin(angle);
 if(section?.shape==='CHS'||section?.shape==='ROUND')return section.b;
 if(section&&section.shape!=='FOLD'){
  const {b,h}=section;
  const r=section.shape==='RHS'?Math.min(Math.max(0,section.r??0),Math.min(b,h)/2):0;
  return (b-2*r)*Math.abs(c)+(h-2*r)*Math.abs(s)+2*r;
 }
 const points=section?.boundary??record.dxfSection?.flat();
 if(!points?.length)return Number.isFinite(record.faceWidth)&&record.faceWidth>0&&Math.abs(s)<1e-8?record.faceWidth:null;
 let min=Infinity,max=-Infinity;
 for(const [y,z] of points){
  const projection=y*c-z*s;
  min=Math.min(min,projection);
  max=Math.max(max,projection);
 }
 return Number.isFinite(max-min)&&max>min?max-min:null;
}
