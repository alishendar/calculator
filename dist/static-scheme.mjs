const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const path=(d,color,width=1)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"/>';
const text=(x,y,label,anchor='start')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+escape(label)+'</text>';

export function staticScheme({length,stations,loads,formatLength}){
 if(!(length>0))return '';
 const left=245,right=690,axisY=24,rowHeight=30;
 const x=value=>left+(right-left)*Math.max(0,Math.min(length,value))/length;
 const positions=[...stations].sort((a,b)=>a.position-b.position);
 const rows=[...positions.map(s=>({...s,row:'station'})),...loads.map(l=>({...l,row:'load'}))];
 const height=76+rowHeight*rows.length,dimY=height-17;
 const dimension=(a,b,y)=>path('M'+a+' '+(y-5)+'v10 M'+b+' '+(y-5)+'v10 M'+a+' '+y+'H'+b,'#526673');
 const labels=(a,b,y)=>{
  if(b==null)return text(x(a),y,formatLength(a),'middle');
  const first=x(a),last=x(b);
  return last-first<90?text((first+last)/2,y,formatLength(a)+' → '+formatLength(b),'middle'):
   text(first,y,formatLength(a),'middle')+text(last,y,formatLength(b),'middle');
 };
 let content=path('M'+left+' '+axisY+'H'+right,'#253b48',3);
 for(const station of positions){
  const u=x(station.position);
  content+=station.kind==='support'?'<path d="M'+u+' '+axisY+'l-6 9h12Z" fill="#fff" stroke="#087e80"/>':
   '<circle cx="'+u+'" cy="'+axisY+'" r="'+(station.kind==='hinge'?5:3.5)+'" fill="'+(station.kind==='hinge'?'#fff':'#087e80')+'" stroke="#087e80"/>';
 }
 rows.forEach((row,index)=>{
  const y=axisY+26+index*rowHeight;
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
