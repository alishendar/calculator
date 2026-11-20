function technicalWindSheet(id, title, panels, miniature=false){
 const width=panels.length*300;
 const content=panels.map(([caption,svg],i)=>`<g transform="translate(${i*300} 0)"><text x="150" y="23" text-anchor="middle" class="technical-caption">${esc(caption)}</text>${svg}</g>`).join('');
 return `<figure class="wind-sheet ${miniature?"wind-sheet-miniature":""}"><svg class="wind-vector technical-wind${miniature?' wind-miniature':''}" data-wind-vector="${id}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 253" role="img" aria-label="${esc(title)}">
 <style>.technical-wind text{font:12px Arial,sans-serif;fill:#244b50;stroke:none}.technical-wind .technical-caption{font-weight:bold}.technical-wind .force{stroke:#a44725}.technical-wind .datum{stroke-dasharray:4 4}.technical-wind .surface{fill:#d9ece9}.technical-wind .local{fill:#f3d8ba}.technical-wind .ground{stroke:#829895}</style>
 <rect width="${width}" height="253" fill="white"/><g fill="none" stroke="#45676b" stroke-width="1.35" stroke-linejoin="round">${content}</g>
 </svg>${miniature?"":`<figcaption>Tableau ${id} · ${esc(title)} · sans échelle</figcaption>`}</figure>`;
}

function windPanel69Sheet(){
 const dim=windTechnicalDimension, label=windTechnicalLabel, arrow=windTechnicalArrow;
 const panels=['Paroi entre retours','Paroi allongée libre','Panneau carré'].map((title,i)=>{
  const x=i===2?112:55,w=i===2?74:180,h=i===2?60:18,ground=113,base=92,top=base-h;
  const returns=i===0?'<path d="M55 53v60m180-60v60M55 161v39m180-39v39M55 217v28m180-28v28"/>':'';
  const panel=y=>`<rect class="surface" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  const svg=panel(top)+returns+'<path class="ground" d="M41 113H248M41 245H248"/>'+
   dim(x,top-8,x+w,top-8,'b')+dim(x+w+10,top,x+w+10,base,'h')+dim(x+w+10,base,x+w+10,ground,'h₁')+
   label(39,132,'Élévation · h₁ ≥ h/4')+
   `<rect class="surface" x="${x}" y="172" width="${w}" height="5"/><path class="datum" d="M${x+w/2} 151v48"/>`+
   arrow(i===0?145:122,205,i===0?145:151,178,'Q₁')+label(32,169,'Plan')+
   (i?label(156,194,'φ · eₕ'):label(157,192,'b/2'))+
   panel(245-Math.min(h,24)).replace(`height="${h}"`,`height="${Math.min(h,24)}"`)+label(38,242,'h₁ = 0');
  return [title,svg];
 });
 return technicalWindSheet(69,'Parois et panneaux isolés · Aᵣₑ𝒻 = b × h',panels);
}


function windSpecialSheet(id){
 if(Number(id)===70)return windBridge70Sheet();
 if(Number(id)===71)return windSelectedProfileSheet();
 const label=windTechnicalLabel, arrow=windTechnicalArrow, dim=windTechnicalDimension;
 const deck='<path class="surface" d="M55 117h186v16h-22l-27 36h-84l-27-36H55z"/>';
 const lattice=(x,y,n,step,h)=>`<path d="M${x} ${y}h${n*step}v${h}h-${n*step}z${Array.from({length:n},(_,i)=>`M${x+i*step} ${y}l${step} ${h}m-${step} 0l${step} -${h}`).join('')}"/>`;
 const round='<circle class="surface" cx="144" cy="133" r="66"/><path class="datum" d="M56 133h175M144 61v145"/>';
 const cases={
  61:['Tablier · section de principe',deck+arrow(24,143,53,143,'Q₁')+arrow(152,62,152,112,'Q₃')+dim(55,201,241,201,'b')+dim(250,117,250,169,'h')],
  62:['Pont en treillis · élévation',lattice(53,92,5,38,74)+arrow(25,129,49,129,'Q₁')+arrow(147,48,147,88,'Q₃')+dim(53,200,243,200,'l')],
  63:['Hémisphère · coupe méridienne','<path class="surface" d="M62 184a84 84 0 0 1 168 0Z"/><path class="datum" d="M146 86v108"/>'+arrow(23,148,62,148,'Q₁')+arrow(146,49,146,96,'Q₃')+dim(62,211,230,211,'d')],
  64:['Toit semi-cylindrique · axe longitudinal','<path class="surface" d="M53 184a62 62 0 0 1 124 0l62-44a62 62 0 0 0-124 0Z"/><path d="M53 184h124m0 0v-2"/>'+arrow(105,72,105,119,'Q₃')+dim(53,211,177,211,'d')+label(208,173,'b')],
  72:['Fil, barre, tube ou câble · diamètre',round+arrow(21,133,76,133,'Q₁')+dim(78,218,210,218,'d')],
  73:['Treillis plan · panneau et barre',lattice(50,91,4,48,84)+arrow(16,132,47,132,'Q₁')+dim(50,211,242,211,'l')+dim(254,91,254,175,'h')],
  74:['Treillis spatial · faces et inclinaison','<g transform="translate(38 -32)" opacity=".7">'+lattice(48,98,3,52,83)+'</g>'+lattice(48,98,3,52,83)+'<path d="M48 98l38-32m118 32 38-32M48 181l38-32m118 32 38-32"/>'+arrow(16,136,45,136,'Q₁')+label(92,157,'β')],
  75:['Paroi bombée · coupe et projection','<path class="surface" d="M54 164Q146 57 238 164L238 174Q146 73 54 174Z"/><path class="datum" d="M54 174h184M146 80v94"/>'+dim(54,204,238,204,'b')+arrow(146,45,146,105,'Q')],
  76:['Drapeau ou fanion · longueur exposée','<path d="M62 66v163"/><path class="surface" d="M62 73Q106 53 149 74T234 76V135q-43 18-85 0t-87 0z"/>'+arrow(18,109,58,109,'Vent')+dim(63,163,234,163,'l')+dim(246,75,246,135,'h')]
 };
 if(Number(id)===69)return windPanel69Sheet();
 if(id>=65&&id<=68){
  const slender=id===66||id===68, top=slender?47:82;
  const cylinder=`<path class="surface" d="M82 ${top}a44 12 0 0 1 88 0v133a44 12 0 0 1-88 0z"/><ellipse cx="126" cy="${top}" rx="44" ry="12"/><path class="datum" d="M82 ${top+24}h88m-88 24h88m-88 24h88"/>`+
   arrow(34,top+44,79,top+44,'Q₁')+dim(187,top,187,top+133,'h')+dim(82,top+161,170,top+161,'d')+
   ['I','II','III','IV'].map((z,i)=>label(149,top+17+24*i,z)).join('');
  return technicalWindSheet(id,id<=66?'Cylindre lisse':'Cylindre rugueux',[[slender?'Élévation · cylindre élancé':'Élévation · cylindre fermé',cylinder],['Section · angle de pression',round+arrow(25,133,73,133,'Q₁')+label(111,111,'φ')+dim(78,217,210,217,'d')]]);
 }
 const [caption,svg]=cases[id];
 return technicalWindSheet(id,caption,[[caption,svg]]);
}
function windTechnicalLabel(x,y,label){
 return `<text x="${x}" y="${y}">${esc(label)}</text>`;
}
function windTechnicalArrow(x,y,endX,endY,label){
 const angle=Math.atan2(endY-y,endX-x),wing=7;
 const ax=endX-wing*Math.cos(angle-.46),ay=endY-wing*Math.sin(angle-.46);
 const bx=endX-wing*Math.cos(angle+.46),by=endY-wing*Math.sin(angle+.46);
 return `<path class="force" d="M${x} ${y}L${endX} ${endY}M${ax} ${ay}L${endX} ${endY} ${bx} ${by}"/>`+windTechnicalLabel(x+6,y-5,label);
}
function windTechnicalDimension(x,y,endX,endY,label){
 const vertical=x===endX;
 return `<path d="M${x} ${y}L${endX} ${endY}m-4 4l8-8M${x-4} ${y+4}l8-8"/>`+
 windTechnicalLabel((x+endX)/2+(vertical?6:-5),(y+endY)/2+(vertical?0:16),label);
}
function windCanopySheet(id,miniature){
 const number=Number(id), train=number%2===0, inward=number>=55, steep=number<=52;
 const edge=100, ridge=edge+(steep?-33:inward?10:-10);
 const label=windTechnicalLabel, arrow=windTechnicalArrow, dim=windTechnicalDimension;
 const edgeEnd=train?210:176;
 const section=`<path class="ground" d="M35 199H262m-220 0-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8m19-8-8 8"/>
 <path class="surface" d="M62 ${edge}L119 ${ridge} 176 ${edge}V${edge+5}L119 ${ridge+5} 62 ${edge+5}Z"/>
 <path class="datum" d="M62 ${edge+5}V199m114 0V${edge+5}M62 ${edge}Q89 56 119 62T176 ${edge}"/>
 <path d="M111 ${ridge+5}v${194-ridge}m16 0v-${194-ridge}M62 188h114v11H62z"/>
 ${train?'<path class="local" d="M187 191v-42q0-8 8-8h10q8 0 8 8v42h-4v8h-18v-8z"/>':''}
 ${arrow(119,44,119,61,'Q₃')}${label(54,91,'A')}${label(179,91,'B')}${label(100,ridge+20,'C')+label(133,ridge+20,'D')}
 ${label(32,108,steep?'30°':'10°')}${dim(62,225,176,225,'d')}${dim(254,edge,254,199,'h')}
 ${dim(edgeEnd+17,61,edgeEnd+17,edge+5,'hₛ')}${dim(edgeEnd+36,edge,edgeEnd+36,edge+22,'h₁')}${label(35,126,'hᴅ')}`;
 const patch=train?'M92 58H153V70H104V223H92Z':'M127 58h27v165h-27z';
 const plan=`<path class="surface" d="M92 58H188V223H92Z"/><path class="local" d="${patch}"/><path d="M141 58V223"/>
 <path class="datum" d="M84 223h144M92 58H219"/>${label(111,178,'E')}${label(163,178,'G')}${label(train?75:108,129,'m')}
 ${label(137,53,'C')}${label(130,246,'(D)')}${arrow(141,31,141,49,'Q₂')}${arrow(31,223,71,223,'Q₁')}
 ${arrow(107,196,150,235,'Qfr')}${label(66,208,'φ')}${dim(218,58,218,223,'0,5·b')}`;
 const volume=`<path class="ground" d="M39 223h158l66-55H105Z"/><path d="M108 145v59m9-63v56m50-94v51m8-56v49"/>
 <path class="surface" d="M51 150L110 ${steep?119:inward?160:140} 169 150 232 100 173 ${steep?69:inward?110:90} 114 100Z"/>
 <path d="M110 ${steep?119:inward?160:140}L173 ${steep?69:inward?110:90}"/>
 ${train?'<path class="local" d="M175 203v-26l54-42 19 1v26l-54 42z"/><path d="M175 177l19 1 54-42m-54 42v26"/>':''}
 ${label(78,239,'d')}${label(225,198,'b')}`;
 return technicalWindSheet(id,WIND_TABLES[id].name,[['COUPE 2D · transversale',section],['PLAN 2D · demi-plan',plan],['VOLUME 3D · axonométrie',volume]],miniature);
}


function windSelectedProfileSheet(){
 const [name,shape,coefficients]=windProfile71Input();
 const angle=Number(specialWindInput(71).profileAngle);
 const incidence=coefficients[angle/45]?angle:0;
 const label=windTechnicalLabel,arrow=windTechnicalArrow,dim=windTechnicalDimension;
 const outline=`<path class="surface" fill-rule="evenodd" d="${windProfileShapes[shape]}" transform="translate(50 20) scale(5)" vector-effect="non-scaling-stroke"/>`;
 const axes='<path class="datum" d="M62 120H240M150 60V187"/>';
 const diagram=outline+axes+arrow(27,120,58,120,'Q₁')+arrow(150,211,150,188,'Q₂')+
  dim(244,70,244,170,'h')+label(67,111,'0°')+label(64,225,'φ sélectionné : '+incidence+'°');
 return technicalWindSheet(71,name,[['Section et axes de référence',diagram]]);
}

function windBridge70Sheet(){
 const label=windTechnicalLabel, arrow=windTechnicalArrow, dim=windTechnicalDimension;
 const section='<path class="ground" d="M30 210H270M53 210V70H247V210"/><rect class="surface" x="127" y="106" width="46" height="46"/>'+
  arrow(31,129,75,129,'Q₁')+arrow(150,48,150,94,'Q₃')+
  label(112,133,'A')+label(180,133,'B')+label(146,101,'C')+label(146,168,'D')+dim(127,184,173,184,'d');
 const elevation='<path class="ground" d="M42 210H282M66 210V54H48M258 210V54H276"/>'+
  '<rect class="surface" x="66" y="93" width="192" height="39"/>'+
  dim(43,93,43,132,'h')+dim(43,132,43,210,'2·h')+dim(66,233,258,233,'b');

 // The deck is ten section heights long and two section heights above the ground.
 const volume='<path class="ground" d="M30 211H236l35-32H65Z"/><path class="datum" d="M52 171v40m169-40v40"/>'+
  '<path class="surface" d="M52 154H222V171H52ZM52 154l15-12H237l-15 12ZM222 154l15-12v17l-15 12Z"/>'+
  '<path d="M52 138v73m15-85v16m155-4v73m15-85v16M52 138l15-12m155 12 15-12"/>'+
  dim(52,225,222,225,'b')+dim(246,154,246,171,'h')+dim(246,171,246,205,'2·h')+label(240,138,'d');
 return technicalWindSheet(70,'Passerelle de liaison fermée · h:b:d = 1:10:1',[['Coupe transversale · faces chargées',section],['Élévation longitudinale · entre appuis',elevation],['Vue 3D · liaison entre appuis',volume]]);
}
