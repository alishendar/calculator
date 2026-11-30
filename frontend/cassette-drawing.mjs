const positive=value=>Number.isFinite(value)&&value>0;
const format=new Intl.NumberFormat('fr-CH',{maximumFractionDigits:3});
export const bayonet={opening:12.5,radius:6.25,axis:12,entry:25,height:9.75,retention:11.748};
const mm=value=>Number.isFinite(value)?format.format(value)+' mm':'à saisir';
const point=([x,y])=>x.toFixed(2)+','+y.toFixed(2);
const line=(a,b,attributes='')=>`<path d="M${point(a)}L${point(b)}" fill="none" ${attributes}/>`;
const surface=(points,fill,extra='')=>`<polygon points="${points.map(point).join(' ')}" fill="${fill}" stroke="#294d62" stroke-width="1.2" ${extra}/>`;
const label=([x,y],text,attributes='')=>`<text x="${x}" y="${y}" ${attributes}>${text}</text>`;
function dimension(a,b,offset,text,edit){
 const add=([x,y])=>[x+offset[0],y+offset[1]];
 const c=add(a),d=add(b),length=Math.hypot(d[0]-c[0],d[1]-c[1]);
 if(length<2)return '';
 const slash=([x,y])=>line([x-3,y+4],[x+3,y-4]);
 const x=(c[0]+d[0])/2,y=(c[1]+d[1])/2-6;
 const caption=edit?`<g role="button" tabindex="0" aria-label="Modifier ${edit.label}" data-cassette-dimension="${edit.key}" data-value="${edit.value}" data-x="${x}" data-y="${y}" style="cursor:text">
  <title>${edit.label} · mm</title><rect x="${x-22}" y="${y-13}" width="44" height="19" rx="3" fill="#fff" stroke="none" opacity=".94"/>
  ${label([x,y],text,'text-anchor="middle" stroke="none" fill="#125980" font-weight="650"')}</g>`:
  label([x,y],text,'text-anchor="middle" stroke="none" fill="#213c4b" paint-order="stroke"');
 return '<g stroke="#36586b" stroke-width="1">'+line(a,c)+line(b,d)+line(c,d)+slash(c)+slash(d)+caption+'</g>';
}

export function bayonetAxes(panelHeight,count,bottomAxis,topAxis,seatHeight){
 if(!Number.isInteger(count)||count<1||!positive(panelHeight)||!positive(seatHeight))return null;
 const axisRise=bayonet.radius-bayonet.axis/2;
 const below=seatHeight+bayonet.entry+axisRise,above=bayonet.axis/2;
 const first=bottomAxis??(count===1&&topAxis!=null?panelHeight-topAxis:NaN);
 const last=topAxis==null?(count===1?first:NaN):panelHeight-topAxis;
 const pitch=count>1?(last-first)/(count-1):0;
 if(!Number.isFinite(first)||!Number.isFinite(last)||first<below||last+above>panelHeight||
  (count>1?pitch<below+above:Math.abs(last-first)>1e-6))return null;
 return {first,last,pitch,below,above};
}

function notchDetail(height,retention,edit,interactive){
 if(!positive(height)||!positive(retention))return '<p>Renseigne une hauteur et une section de retenue positives.</p>';
 const {opening,radius,axis,entry}=bayonet,scale=Math.min(6,270/(height+entry+radius),220/(opening+retention));
 const x=128,y=126,slot=opening*scale,r=radius*scale,edge=x+(opening+retention)*scale;
 const ledge=y+height*scale,base=ledge+entry*scale,centre=x+r,axisY=y-(radius-axis/2)*scale;
 const outline=`M${edge} ${y-r-20}V${ledge}H${x+slot}V${y}A${r} ${r} 0 0 0 ${x} ${y}V${base}H${edge}v20`;
 const vertical=(a,b,offset,value,toggle)=>dimension([edge,a],[edge,b],[offset,0],format.format(value),toggle);
 const cotationY=y-r-34;
 return '<section class="cassette-notch-detail"><h3>Détail de l’entaille baïonnette</h3>'+
  '<svg viewBox="0 0 520 '+Math.ceil(base+59)+'" role="'+(interactive?'group':'img')+'" aria-label="Entaille baïonnette cotée et axe Ø 12 mm en position d’appui" style="font:12px system-ui;width:100%;max-height:32rem">'+
  `<path d="${outline} H45V${y-r-20}Z" fill="#d9e8ee" stroke="none"/><path d="${outline}" fill="none" stroke="#294d62" stroke-width="2"/>`+
  `<circle cx="${centre}" cy="${axisY}" r="${axis*scale/2}" fill="#fff2cb" stroke="#8d6216" stroke-width="2"/>`+
  line([centre-9,axisY],[centre+9,axisY],'stroke="#8d6216"')+line([centre,axisY-9],[centre,axisY+9],'stroke="#8d6216"')+
  dimension([x,y],[x+slot,y],[0,cotationY-y],format.format(opening))+
  dimension([x+slot,ledge],[edge,ledge],[0,cotationY-ledge],format.format(retention),edit('bayonetRetention','la largeur de retenue',retention))+
  vertical(y,ledge,57,height,edit('bayonetHeight','la hauteur de l’entaille',height))+vertical(ledge,base,110,entry)+
  label([centre,axisY+axis*scale/2+19],'Ø '+format.format(axis),'text-anchor="middle" font-weight="700" fill="#724b0b"')+
  line([centre,axisY+axis*scale/2+3],[centre,axisY+axis*scale/2+8],'stroke="#8d6216"')+
  label([centre+66,63],'R '+mm(radius),'fill="#213c4b"')+line([centre+67,68],[centre+r*.65,y-r*.76],'stroke="#36586b"')+
  '</svg><p>Les cotes en façade sont prises à l’axe de la fixation en position d’appui.</p>'+
  '<h4>Montage sur la douille · coupe de principe</h4>'+
  '<svg viewBox="0 0 420 158" role="img" aria-label="Coupe de la douille à épaulements avec la tôle dans sa gorge" style="font:12px system-ui;width:100%">'+
  '<path d="M106 53v66m8-58v51" stroke="#294d62" stroke-width="4"/>'+
  '<rect x="114" y="81" width="173" height="15" rx="5" fill="#bacbd3" stroke="#294d62"/>'+
  '<path d="M139 65H169V79H220V65H250V112H220V98H169V112H139Z" fill="#fbebba" stroke="#87621f" stroke-width="1.5"/>'+
  '<path d="M186 49H201V79H186ZM186 98H201V129H186Z" fill="#789eae" stroke="#294d62" stroke-width="1.5"/>'+
  line([100,88.5],[297,88.5],'stroke="#87621f" stroke-dasharray="5 3"')+
  line([193,49],[193,35])+line([193,35],[227,35])+label([233,39],'Tôle dans la gorge')+
  line([235,111],[264,130])+label([269,134],'Épaulement')+
  label([24,59],'Support')+line([68,55],[105,60])+label([299,93],'Axe Ø 12 mm')+
  '</svg><p>Coupe schématique. Les largeurs de la gorge et des épaulements sont à relever sur la pièce.</p></section>';
}

export function cassetteDrawing(data){
 const {width,height,folds,count,bottomAxis,topAxis,reinforcement,reinforcementCount,reinforcementLayout}=data;
 const edit=(key,label,value)=>data.interactive?{key,label,value}:null;
 const seat=data.seatHeight??bayonet.height,retention=data.retention??bayonet.retention;
 const detail=notchDetail(seat,retention,edit,data.interactive);
 if(!positive(width)||!positive(height))return '<p>Renseigne la largeur et la hauteur pour afficher la cassette.</p>'+detail;
 const [left,right,top,bottom]=folds.map(value=>positive(value)?value:0);
 const scale=Math.min(245/(width+(left+right)*.65),275/(height+width*.23+(top+bottom)*.45));
 const project=(x,y,z=0)=>[120+(x+z*.65)*scale,350-(y-x*.23+z*.45)*scale];
 const countValid=Number.isInteger(count)&&count>0;
 const layout=bayonetAxes(height,count,bottomAxis,topAxis,seat);
 const notchDepth=bayonet.opening+retention;
 const validNotches=Boolean(layout)&&positive(retention);
 const visibleCount=Math.min(countValid?count:0,60);
 const levels=validNotches?Array.from({length:visibleCount},(_,i)=>layout.first+i*layout.pitch):[];
 const clip=(x,depth,y)=>project(x,y,depth);
 function side(x,depth,color){
  if(!depth)return '';
  const contour=[clip(x,0,0),clip(x,depth,0)];
  if(validNotches&&notchDepth<=depth){
   for(const axis of levels){
    const bottomY=axis-layout.below,spring=axis-(bayonet.radius-bayonet.axis/2);
    const far=depth-notchDepth,centre=far+bayonet.radius,ledge=bottomY+bayonet.entry;
    contour.push(clip(x,depth,bottomY),clip(x,far,bottomY),clip(x,far,spring));
    for(let i=1;i<=8;i++){
     const angle=Math.PI*(1-i/8);
     contour.push(clip(x,centre+Math.cos(angle)*bayonet.radius,spring+Math.sin(angle)*bayonet.radius));
    }
    contour.push(clip(x,depth-retention,ledge),clip(x,depth,ledge));
   }
  }
  return surface([...contour,clip(x,depth,height),clip(x,0,height)],color);
 }
 const plane=(y,depth,color)=>depth?surface([project(0,y),project(width,y),project(width,y,depth),project(0,y,depth)],color):'';
 const l=project(0,0),lh=project(0,height),r=project(width,0),rh=project(width,height);
 let svg=surface([l,r,rh,lh],'#dcebf0')+side(0,left,'#9ebcc9')+plane(0,bottom,'#b1ccd6')+plane(height,top,'#adc9d5');
 const angle=reinforcement==='Équerre';
 const withReinforcements=Boolean(reinforcementLayout)||['Équerre','Oméga'].includes(reinforcement)&&positive(reinforcementCount);
 if(reinforcementLayout){
  const left=0,right=width;
  for(const level of reinforcementLayout.levels){
   for(let j=1;j<reinforcementLayout.midline.length;j++){
    const [v,z]=reinforcementLayout.midline[j-1],[w,q]=reinforcementLayout.midline[j];
    svg+=surface([project(left,level+v,z),project(right,level+v,z),project(right,level+w,q),project(left,level+w,q)],'#aac1ca');
   }
   svg+=reinforcementLayout.contacts.map(([[a],[b]])=>surface([project(left,level+a),project(right,level+a),project(right,level+b),project(left,level+b)],'#da4778')).join('');
  }
 }else if(withReinforcements){
  const n=Math.min(Math.floor(reinforcementCount),12);
  for(let i=0;i<n;i++){
   const y=height*(i+1)/(n+1),foot=Math.min(height/(n+1)*.28,36),depth=Math.min(width*.08,65),a=width*.07,b=width*.93;
   const strip=base=>surface([project(a,base),project(b,base),project(b,base+foot*.28),project(a,base+foot*.28)],'#da4778','class="cassette-glue"');
   svg+=strip(y)+(angle?'':strip(y+foot));
   const section=angle?[[0,0],[foot*.23,0],[foot*.23,depth]]:[[0,0],[foot*.3,0],[foot*.43,depth],[foot*.87,depth],[foot,0],[foot*1.28,0]];
   for(let j=1;j<section.length;j++){
    const [v,z]=section[j-1],[w,q]=section[j];
    if(!z&&!q)continue;
    svg+=surface([project(a,y+v,z),project(b,y+v,z),project(b,y+w,q),project(a,y+w,q)],j%2?'#89a8b5':'#becfd7');
   }
  }
 }
 svg+=side(width,right,'#789eae');
 const cote=(a,b,offset,key,name,value)=>dimension(a,b,offset,format.format(value),edit(key,name,value));
 svg+=cote(l,lh,[-42,0],'height','la hauteur',height)+cote(l,r,[0,45],'width','la largeur',width);
 if(top)svg+=cote(lh,project(0,height,top),[-15,-24],'foldTop','le pli haut',top);
 if(right)svg+=cote(r,project(width,0,right),[30,24],'foldRight','le pli droit',right);
 if(left)svg+=cote(l,project(0,0,left),[0,-24],'foldLeft','le pli gauche',left);
 if(bottom)svg+=cote(r,project(width,0,bottom),[0,73],'foldBottom','le pli bas',bottom);
 if(validNotches){
  const edge=right>=notchDepth?width:0, depth=edge?right:left;
  for(const [side,fold] of [[0,left],[width,right]]){
   if(fold<notchDepth)continue;
   const x=fold-retention-bayonet.radius;
   levels.forEach((y,i)=>{
    const [a,b]=clip(side,x,y);
    svg+=`<circle cx="${a}" cy="${b}" r="3.2" fill="#8d6216" stroke="white"><title>Fixation ${i+1} · axe à ${mm(y)} du bas</title></circle>`;
   });
  }
  if(depth>=notchDepth){
   const x=depth-retention-bayonet.radius;
   const axisPoint=y=>clip(edge,x,y);
   const offset=edge?[58,0]:[-60,0];
   svg+=cote(axisPoint(0),axisPoint(layout.first),offset,'bayonetBottomAxis','la distance du bas à l’axe bas',layout.first)+
    cote(axisPoint(layout.last),axisPoint(height),offset,'bayonetTopAxis','la distance du haut à l’axe haut',height-layout.last);
   if(count>1)svg+=dimension(axisPoint(layout.first),axisPoint(layout.last),offset,(count-1)+' × '+format.format(layout.pitch));
  }
 }
 const warning=countValid&&(!validNotches||!left&&!right||left>0&&notchDepth>left||right>0&&notchDepth>right);
 return '<figure class="cassette-figure" style="margin:.5rem 0"><svg viewBox="25 20 455 480" role="'+(data.interactive?'group':'img')+'" aria-label="Vue arrière en perspective de la cassette pliée" style="font:14px system-ui;width:100%;max-height:36rem">'+svg+'</svg>'+
  '<figcaption>Cotes en mm. Points bruns : axes des fixations en position posée.'+(data.interactive?' Clique sur un chiffre bleu pour le modifier.':'')+
  (withReinforcements?' <span style="color:#aa2159">■</span> Rose : zones de collage schématiques. Renforts répartis sur la hauteur.':'')+
  (countValid&&count>visibleCount?' Les 60 premières entailles sont représentées.':'')+'</figcaption></figure>'+
  (warning?'<p class="cassette-diagram-warning">Vérifie les cotes aux axes extrêmes, le dégagement entre entailles et la largeur des plis latéraux.</p>':'')+
  (validNotches?'<p>Axes par rive · '+count+' entaille(s) · bas '+mm(layout.first)+' · haut '+mm(height-layout.last)+
   (count>1?' · entraxe constant '+mm(layout.pitch):'')+'.</p>':'')+detail;
}
