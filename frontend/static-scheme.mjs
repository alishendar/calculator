import {restraintSymbol} from './restraint-symbol.mjs';
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const path=(d,color,width=1)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"/>';
const text=(x,y,label,anchor='start')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+escape(label)+'</text>';

export function staticScheme({length,stations,loads,formatLength,loadsOnMember=false,memberPost=false,compactLoads=false}){
 if(!(length>0))return '';
 const left=245,right=690,rowHeight=30;
 const vector=load=>{
  const axis=load.axis;
  const direction=(memberPost?[[.6,-.8],[0,1],[1,0]]:[[.6,-.8],[1,0],[0,-1]])[axis]??[0,-1];
  return direction.map(value=>value*load.sign);
 };
 const loadSide=load=>vector(load)[1]>0?-1:1;
 const topLoads=loadsOnMember?loads.filter(load=>loadSide(load)<0).length:0;
 const bottomLoads=loadsOnMember?loads.length-topLoads:0;
 const axisY=24+topLoads*24;
 const stationStart=axisY+bottomLoads*24;
 const x=value=>left+(right-left)*Math.max(0,Math.min(length,value))/length;
 const positions=[...stations].sort((a,b)=>a.position-b.position);
 const rows=[...positions.map(s=>({...s,row:'station'})),...(loadsOnMember?[]:loads.map(l=>({...l,row:'load'})))];
 const height=76+(topLoads+bottomLoads)*24+rowHeight*rows.length,dimY=height-17;
 const dimension=(a,b,y)=>path('M'+a+' '+(y-5)+'v10 M'+b+' '+(y-5)+'v10 M'+a+' '+y+'H'+b,'#526673');
 const labels=(a,b,y)=>{
  if(b==null)return text(x(a),y,formatLength(a),'middle');
  const first=x(a),last=x(b);
  return last-first<90?text((first+last)/2,y,formatLength(a)+' → '+formatLength(b),'middle'):
   text(first,y,formatLength(a),'middle')+text(last,y,formatLength(b),'middle');
 };
 let content=path('M'+left+' '+axisY+'H'+right,'#253b48',3);
 if(loadsOnMember){
  const lanes=[0,0], palette=['#096b80','#875012','#a32d43'];
  for(const load of loads){
   const from=x(load.position),to=load.end==null?null:x(load.end);
   const [dx,dy]=vector(load),side=loadSide(load);
   if(!dx&&!dy)continue;
   const y=axisY+side*(18+24*lanes[Number(side>0)]++);
   const color=load.color??palette[load.axis]??'#a64d34';
   const points=to==null?[from]:[from,(from+to)/2,to];
   const axial=dy===0;
   const tailX=u=>u-dx*(axial?15:Math.min(125,Math.abs((axisY-y)/dy)));
   const arrow=u=>{
    const start=tailX(u),v=axial?axisY:y;
    return path('M'+start+' '+v+'L'+u+' '+axisY+' M'+(u-5*dx+3*dy)+' '+(axisY-5*dy-3*dx)+
     'L'+u+' '+axisY+' '+(u-5*dx-3*dy)+' '+(axisY-5*dy+3*dx),color,1.4);
   };
   const labelY=y-3;
   const limits=formatLength(load.position)+(load.end==null?'':' à '+formatLength(load.end));
   content+='<g><title>'+escape(load.label+' · '+limits)+'</title>'+
    (compactLoads?'':'<g fill="'+color+'">'+text(8,labelY,load.label)+text(8,labelY+12,limits)+'</g>')+
    (to==null?'':axial?path('M'+from+' '+y+'v-5H'+to+'v5',color):path('M'+tailX(from)+' '+y+'H'+tailX(to),color))+
    points.map(arrow).join('')+'</g>';
  }
 }
 for(const station of positions){
  const u=x(station.position);
  content+=restraintSymbol(u,axisY,station.locks??[],{scale:.85,joint:station.kind!=='support',label:station.label});
 }
 rows.forEach((row,index)=>{
  const y=stationStart+26+index*rowHeight;
  const from=x(row.position),to=row.end==null?null:x(row.end);
  content+='<g>'+(row.details?'<title>'+escape(row.details)+'</title>':'')+text(8,y-3,row.label);
  if(row.row==='station'){
   content+=path('M'+left+' '+y+'H'+right,'#d2dce0')+'<circle cx="'+from+'" cy="'+y+'" r="3.5" fill="#087e80"/>';
  }else{
   const orange='#a64d34',dy=row.sign<0?-10:10;
   const arrow=u=>path('M'+u+' '+(y+dy)+'V'+y+' m-3 '+Math.sign(dy)*4+'l3 '+(-Math.sign(dy)*4)+' 3 '+Math.sign(dy)*4,orange,1.3);
   const heads=to===null?[from]:[from,(from+to)/2,to];
   if(to!==null)content+=path('M'+from+' '+(y+dy)+'H'+to,orange);
   content+=heads.map(arrow).join('');
  }
  content+=labels(row.position,row.end,y+13)+'</g>';
 });
 content+=dimension(left,right,dimY)+text((left+right)/2,dimY-5,'L = '+formatLength(length),'middle');
 return '<svg class="statics-dimension-scheme" viewBox="0 0 740 '+height+'" role="img" aria-label="Schéma statique et cotations depuis le début de la barre"><g font-family="Arial,sans-serif" font-size="12" fill="#233b49">'+content+'</g></svg>';
}
