// Original vector drawings. Coefficients remain in WIND_TABLES, independently of drawings.
function windVector(id, miniature=false) {
 const number=parseInt(id,10);
 if(number>=51&&number<=56)return windCanopySheet(id,miniature);
 const t=WIND_TABLES[id],num=number,over=num===57,tower=num===60,stand=num===50,open=num>=46&&num<=49;
 const pitch=t.pitch??t.roofPitchDegrees??(num>=33&&num<=35?10:num>=36&&num<=38?30:num===39?50:0);
 const colors=['#d9ece9','#c4dedb','#e8eee0','#d5e1cb','#e5e5f4','#d2d2eb','#fae6cf','#efd5b9'];
 const txt=(x,y,s,size=13,fill='#244b50')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" dominant-baseline="middle">${esc(s)}</text>`;
 const line=(a,b,c,d,extra='')=>`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#45676b" stroke-width="1.5" ${extra}/>`;
 const poly=(p,c='#e5efeb')=>`<polygon points="${p.map(v=>v.join(',')).join(' ')}" fill="${c}" stroke="#45676b" stroke-width="1.5"/>`;
 const rect=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="#45676b" stroke-width="1.2"/>`;
 const arrow=(x,y,xx,yy,label)=>{const a=Math.atan2(yy-y,xx-x),r=8;return line(x,y,xx,yy)+poly([[xx,yy],[xx-r*Math.cos(a-.45),yy-r*Math.sin(a-.45)],[xx-r*Math.cos(a+.45),yy-r*Math.sin(a+.45)]],'#45676b')+txt(x-8,y-12,label,12)};
 const dim=(x,y,xx,yy,label)=>line(x,y,xx,yy,'stroke-dasharray="3 3"')+line(x-4,y-4,x+4,y+4)+line(xx-4,yy-4,xx+4,yy+4)+txt((x+xx)/2+((x===xx)?15:0),(y+yy)/2+((y===yy)?15:0),label,12);
 const title=(x,y,s)=>txt(x,y,s,12,'#6b817e');
 let roof;
 if(over)roof=[[0,.55],[.5,1],[1,.55]];
 else if(stand)roof=[[0,.9],[1,1]];
 else if(num===40)roof=[[0,1],[1,.4]];
 else if(num===41)roof=[[0,.55],[.3,1],[1,.55]];
 else if(num===42||num===43)roof=Array.from({length:num===42?9:13},(_,i)=>[i/(num===42?8:12),i%2?.72:1]);
 else if(num===44)roof=[[0,.55],[.22,1],[.78,1],[1,.55]];
 else if(num===45)roof=[[0,.55],[.3,.8],[.4,.8],[.4,1],[.6,1],[.6,.8],[.7,.8],[1,.55]];
 else if(pitch>0||open)roof=[[0,.6],[.5,1],[1,.6]];
 else roof=[[0,1],[1,1]];
 // Elevation is schematic; displayed ratios and angles are the actual table conditions.
 let s=title(140,24,'COUPE 2D · d / h');
 const H=tower?175:num===31?40:[34,37,38,39].includes(num)?155:100,W=180,base=240;
 const elev=roof.map(([x,z])=>[50+x*W,base-z*H]);
 s+=poly([[50,base],...elev,[230,base]],open||stand?'#f8faf8':'#e4ece9');
 if(open||stand)s+=line(50,base,elev[0][0],elev[0][1])+line(230,base,elev.at(-1)[0],elev.at(-1)[1]);
 s+=line(30,base+3,250,base+3)+dim(50,266,230,266,'d')+dim(253,base,253,base-H,'h')+arrow(140,47,140,base-H-8,'Q₃');
 if(over)s+=line(230,base-H*.4,270,base-H*.5)+dim(230,base+14,270,base+14,'d₁')+txt(279,base-H*.2,'h₁',11);
 if(pitch)s+=txt(68,elev[0][1]-14,`${pitch}°`,11);
 if(t.zones.includes('o'))s+=txt(37,base-H*.8,'o',12,'#ae6236');
 // Plan view: keep coefficient identifiers as real text, including split facade zones.
 s+=title(440,24,'PLAN 2D · surfaces');
 const x=350,y=77,w=180,h=164,roofZones=t.zones.filter(z=>/^[E-M]$/.test(z));
 if(over){
  s+=rect(x,y,72,h,'#d9ece9')+rect(x+94,y,72,h,'#fae6cf')+line(x,y+h*.75,x+72,y+h*.75)+line(x+94,y+h*.75,x+166,y+h*.75);
  s+=txt(x+36,y+55,'I')+txt(x+36,y+h-18,'J')+txt(x+130,y+55,'K')+txt(x+130,y+h-18,'L')+txt(x+36,55,'Dessus',11)+txt(x+130,55,'Dessous',11)+txt(x-10,y+h-8,'n',11)+txt(x+178,y+h-8,'p',11);
 }else if(stand){
  s+=rect(x,y,w,h,'#f8faf7');const cells=[['A / B',0,0],['E / F',1,0],['C / D',0,1],['G / H',1,1]];cells.forEach(([z,c,r],i)=>{s+=rect(x+c*w/2,y+r*h/2,w/2,h/2,colors[i])+txt(x+(c+.5)*w/2,y+(r+.5)*h/2,z,12)});
  s+=rect(x,y,12,h/2,'#efd5b9')+rect(x+12,y,w-12,10,'#fae6cf')+txt(x-12,y+12,'m')+txt(x+w-12,y-14,'o')+txt(x+w-20,y+30,'J')+txt(x+w+12,y+30,'K')+txt(x+w-20,y+h-15,'L')+txt(x+w+12,y+h-15,'M');
 }else if(tower){
  s+=rect(x,y,w,h,'#f5f7f4');s+=rect(x,y,w/2,h,colors[0])+rect(x+w/2,y,w/2,h,colors[1])+txt(x+w/4,y+h/2,'E')+txt(x+w*.75,y+h/2,'F');
  s+=txt(x+w/2,y-14,'B')+txt(x+w/2,y+h+15,'A')+txt(x-14,y+h/2,'C')+txt(x+w+14,y+h/2,'D');
  s+=rect(x,y+h-10,22,10,'#efd5b9')+txt(x-12,y+h-4,'m',11)+rect(x,y,22,10,'#fae6cf')+txt(x-12,y+4,'n',11);
 }else{
  s+=rect(x,y,w,h,'#f8faf7');
  const zones=num===58?['E1','F1','E2','F2','E3','F3']:roofZones.join(',')==='E,F,G,H'?['E','G','F','H']:num===44?['E','G','F','H']:num===45?['E','K','E','K']:roofZones;
  const cols=(num===42||num===43)?Math.max(zones.length,1):num===50?4:2,rows=Math.ceil(zones.length/cols);
  zones.forEach((z,i)=>{const c=i%cols,r=Math.floor(i/cols),cw=w/cols,ch=h/Math.max(rows,1);s+=rect(x+c*cw,y+r*ch,cw,ch,colors[i%colors.length])+txt(x+(c+.5)*cw,y+(r+.5)*ch,z,cols>6?10:13)});
  if(num===44){s+=poly([[x,y],[x+28,y+28],[x+w-28,y+28],[x+w,y]],colors[4])+txt(x+w/2,y+12,'L')+poly([[x,y+h],[x+28,y+h-28],[x+w-28,y+h-28],[x+w,y+h]],colors[5])+txt(x+w/2,y+h-12,'M')+poly([[x,y],[x+28,y+28],[x+28,y+h-28],[x,y+h]],colors[6])+txt(x+13,y+h/2,'J')+poly([[x+w,y],[x+w-28,y+28],[x+w-28,y+h-28],[x+w,y+h]],colors[7])+txt(x+w-13,y+h/2,'K');}
  if(num===45){s+=rect(x+w*.35,y,w*.3,h,'#d2d2eb')+txt(x+w*.41,y+30,'F',11)+txt(x+w*.59,y+30,'G',11)+txt(x+w*.5,y+70,'H')+txt(x+w*.5,y+110,'J');}
  const face=(prefix,px,py,vertical=false)=>{const zs=t.zones.filter(z=>new RegExp('^'+prefix+'[0-9]*$').test(z));zs.forEach((z,i)=>{const n=zs.length;let xx=px,yy=py;if(vertical)yy=y+(i+.5)*h/n;else if(n>1)xx=x+(i+.5)*w/n;s+=txt(xx,yy,z,n>3?10:12)});};
  face('A',x-21,y+h/2,true);face('B',x+w+21,y+h/2,true);face('C',x+w/2,y-14);face('D',x+w/2,y+h+15);
  if(t.zones.includes('m')){
   if(num===36)s+=rect(x+w-10,y+h/2,10,h/2,'#efd5b9')+txt(x+w+13,y+h*.78,'m',11,'#995b32');
   else s+=rect(x,y,10,[32,33,34,35,37,38,39].includes(num)?h/2:h,'#efd5b9')+txt(x-12,y+12,'m',11,'#995b32');
  }
  if(t.zones.includes('n')){
   if([32,33,34,35,37,38,39].includes(num))s+=rect(x,y+h/2,10,h/2,'#fae6cf')+txt(x-12,y+h-12,'n',11,'#995b32');
   else if(num===36)s+=rect(x+w/2,y,w/2,10,'#fae6cf')+txt(x+w-9,y-13,'n',11,'#995b32');
   else s+=rect(x+10,y,w-10,9,'#fae6cf')+txt(x+w-9,y-13,'n',11,'#995b32');
  }
  if(open){const gaps=num<=47?[0,...(num===47?[1]:[])]:[2,...(num===49?[3]:[])];for(const g of gaps)s+=g===0?line(x,y,x,y+h,'stroke="#fff" stroke-width="5" stroke-dasharray="8 5"'):g===1?line(x+w,y,x+w,y+h,'stroke="#fff" stroke-width="5" stroke-dasharray="8 5"'):g===2?line(x,y,x+w,y,'stroke="#fff" stroke-width="5" stroke-dasharray="8 5"'):line(x,y+h,x+w,y+h,'stroke="#fff" stroke-width="5" stroke-dasharray="8 5"');}
 }
 s+=arrow(292,170,327,170,'Q₁')+arrow(420,48,420,65,'Q₂')+dim(350,279,530,279,over?'d₁':'d')+dim(564,77,564,241,'b')+txt(310,145,'φ',13);
 // Axonometric volume, generated from the same roof profile. No unverified zone mapping on 3D.
 s+=title(737,24,'VOLUME 3D · forme');
 const pr=(a,b,z)=>[652+a*140+b*50,235-b*58-z*(tower?145:95)];
 const front=roof.map(([a,z])=>pr(a,0,z)),back=roof.map(([a,z])=>pr(a,1,z));
 if(!stand&&!open)s+=poly([pr(0,0,0),...front,pr(1,0,0)],'#e3ebe7');
 if(!stand&&!open)s+=poly([pr(1,0,0),front.at(-1),back.at(-1),pr(1,1,0)],'#bfd5ce');
 for(let i=0;i<roof.length-1;i++)s+=poly([front[i],front[i+1],back[i+1],back[i]],colors[i%colors.length]);
 if(stand||open)s+=line(...pr(.1,0,0),...pr(.1,0,.5))+line(...pr(.9,1,0),...pr(.9,1,.5));
 if(over){const p=[pr(1,0,.5),pr(1.35,0,.62),pr(1.35,1,.62),pr(1,1,.5)];s+=poly(p,'#efd5b9')+txt(874,182,'d₁',12);}
 s+=dim(...pr(0,0,0).map((v,i)=>v+(i?20:0)),...pr(1,0,0).map((v,i)=>v+(i?20:0)),'d')+txt(845,257,'b',12);
 if(tower){
  s+=title(460,378,'ÉLÉVATIONS · bandes de façade');
  ['A','B','C','D'].forEach((f,i)=>{const zs=t.zones.filter(z=>new RegExp('^'+f+'[0-9]+$').test(z)),cols=id==='60a'&&['A','B'].includes(f)?2:1,rows=zs.length/cols;zs.forEach((z,j)=>{const xx=95+i*205+(j%cols)*70/cols,yy=405+Math.floor(j/cols)*96/rows;s+=rect(xx,yy,70/cols,96/rows,colors[j%colors.length])+txt(xx+35/cols,yy+48/rows,z,11)});});
 }
 const height=tower?520:300;
 return `<figure class="wind-sheet ${miniature?"wind-sheet-miniature":""}"><svg class="wind-vector${miniature?' wind-miniature':''}" data-wind-vector="${id}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 ${height}" role="img" aria-label="Schémas vectoriels redessinés : ${esc(t.name)}"><rect width="920" height="${height}" fill="#fff"/><g font-family="Arial, sans-serif">${s}</g></svg>${miniature?"":`<figcaption>Tableau ${id} · ${esc(t.name)}<br>Vues de repérage, sans échelle</figcaption>`}</figure>`;
}
function windReference(id){if(specialWindTable(id))return windSelectedReference(id,true);const previous=state.table;try{state.table=id;const t=WIND_TABLES[id];return `<section class="vector-reference"><h2>Tableau ${id} · ${esc(t.name)}</h2>${windVector(id)}<p class="help">Dessins redessinés pour l’atelier. Conditions géométriques : ${geometryDescription(t)}. Les surfaces locales et les faces appariées se vérifient séparément.</p>${coefficientPreview(t)}${(t.notes||[]).map(n=>`<p class="help">${esc(n)}</p>`).join('')}</section>`;}finally{state.table=previous;}}

function snowReference(){return `<section class="vector-reference"><h2>Neige · géométrie et coefficients redessinés</h2>${snowDiagram()}${snowCoefficientChart()}${snowCoefficientCalculation(snowModel(state))}</section>`;}
