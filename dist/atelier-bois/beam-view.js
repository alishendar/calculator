"use strict";

const beamView={angle:24,elevation:29,station:.5};

function initBeamLoads(form,legacy){
  const root=document.createElement("fieldset");
  root.className="beam-load-editor";
  root.innerHTML='<legend>Charges caractéristiques</legend><div id="beamLoadList"></div>'+
    '<div class="load-actions"><button type="button" data-add-load="point">+ Charge ponctuelle</button>'+
    '<button type="button" data-add-load="line">+ Charge répartie</button></div>';
  form.elements.weight.closest("fieldset").after(root);
  const list=root.querySelector("#beamLoadList");
  const storageKey="sottas-wood-beam-loads-v1";
  let saved;
  try{saved=JSON.parse(woodStudyStorage.getItem(storageKey));}catch{}
  function sync(){
    try{woodStudyStorage.setItem(storageKey,JSON.stringify(readBeamLoads(form,true)));}catch{}
  }
  function add(load){
    const row=document.createElement("div");
    row.className="beam-load-row";
    row.dataset.type=load.type;
    const point=load.type==="point";
    const field=(key,label,type,value)=>'<div class="load-field"><label>'+label+'<input type="'+type+'" data-load="'+key+'" value="'+esc(value??"")+'"'+
      (type==="number"?' required min="0" step="any"':' maxlength="60"')+'></label>'+helpButton("beamLoad"+key,label)+'</div>';
    row.innerHTML='<div class="load-heading"><strong>'+(point?"Charge ponctuelle":"Charge répartie")+
      '</strong><button type="button" data-remove-load>Supprimer</button></div><div class="fields">'+
      field("label","Repère","text",load.label)+
      '<div class="load-field"><label>Action<select data-load="kind"><option value="G">G · Permanente</option><option value="Q"'+(load.kind==="Q"?" selected":"")+'>Q · Variable</option></select></label>'+helpButton("beamLoadkind","Action")+'</div>'+
      field("value",point?"Force [kN]":"Intensité [kN/m]","number",load.value)+
      (point?field("start","Position depuis A [m]","number",load.start):
        field("start","Début depuis A [m]","number",load.start)+field("end","Fin depuis A [m]","number",load.end))+
      '</div>';
    list.append(row);
  }
  const L=form.elements.L.valueAsNumber||5;
  const defaults=Array.isArray(saved)?saved.filter(load=>load?.type==="point"||load?.type==="line"):[
    {type:"line",kind:"G",value:Number(legacy?.g??1),start:0,end:L},
    {type:"line",kind:"Q",value:Number(legacy?.q??2),start:0,end:L},
    {type:"point",kind:"Q",value:Number(legacy?.P??3),start:Number(legacy?.a??Math.min(2,L/2))}
  ].filter(l=>l.value>0);
  defaults.slice(0,60).forEach(add);
  sync();
  root.addEventListener("input",sync);
  root.addEventListener("click",event=>{
    const remove=event.target.closest("[data-remove-load]");
    const insert=event.target.closest("[data-add-load]");
    if(!remove && !insert)return;
    if(remove){
      remove.closest(".beam-load-row").remove();
      root.querySelector("[data-add-load]").focus();
    }else{
      if(list.children.length>=60)return;
      const span=form.elements.L.valueAsNumber||5;
      const type=insert.dataset.addLoad;
      add({type,kind:"Q",value:1,start:type==="point"?Number((span/2).toPrecision(12)):0,end:span});
      list.lastElementChild.querySelector("input").focus();
    }
    for(const button of root.querySelectorAll("[data-add-load]"))button.disabled=list.children.length>=60;
    sync();
    render("beam");
  });
  for(const button of root.querySelectorAll("[data-add-load]"))button.disabled=list.children.length>=60;
}

function readBeamLoads(form,raw=false){
  return Array.from(form.querySelectorAll("#beamLoadList > .beam-load-row"),row=>{
    const load={type:row.dataset.type};
    for(const input of row.querySelectorAll("[data-load]")){
      load[input.dataset.load]=raw || input.type!=="number"?input.value:input.valueAsNumber;
    }
    return load;
  });
}

function validateBeamLoads(form,L){
  if(!Number.isFinite(L))return;
  for(const row of form.querySelectorAll("#beamLoadList > .beam-load-row")){
    const start=row.querySelector('[data-load="start"]');
    const end=row.querySelector('[data-load="end"]');
    start.max=L;
    start.setCustomValidity(!end&&(start.valueAsNumber===0||start.valueAsNumber===L)?"Placez la force strictement entre les appuis.":"");
    if(end){
      end.max=L;
      end.setCustomValidity(end.valueAsNumber<=start.valueAsNumber?"La fin doit être après le début.":"");
    }
  }
}

function beamViewMarkup(v){
  const loads=v.loads.map((l,i)=>[l.label?esc(l.label):"Charge "+(i+1),l.kind,
    fmt(l.value,3)+(l.type==="point"?" kN":" kN/m"),l.type==="point"?fmt(l.start)+" m":fmt(l.start)+" – "+fmt(l.end)+" m"]);
  return '<figure class="figure beam-view"><canvas id="beamScene" role="img" aria-label="Vue 3D de la poutre avec appuis et charges, et diagramme des efforts"></canvas>'+
    '<figcaption><div class="view-controls"><label>Orientation <input id="beamAngle" type="range" min="-48" max="48" value="'+beamView.angle+'"></label>'+
    '<label>Inclinaison <input id="beamElevation" type="range" min="12" max="58" value="'+beamView.elevation+'"></label>'+
    '<label>Coupe x / L <input id="beamStation" type="range" min="0" max="1" step=".001" value="'+beamView.station+'"></label></div>'+
    '<p id="beamAtStation" class="muted"></p><small>Marron : charges permanentes G · bleu : charges variables Q · vert : réactions ELU. Géométrie schématique.</small></figcaption></figure>'+
    (loads.length?'<details data-detail="beam-loads"><summary>Charges caractéristiques saisies</summary>'+table(["Repère","Action","Valeur","Position depuis A"],loads)+'</details>':'');
}

function drawBeamView(v,r){
  const options={
    moment:["Moment fléchissant ELU",r.u.moment,r.u.maxMoment,"kN·m",1],
    shear:["Effort tranchant ELU",r.u.shear,r.u.maxShear,"kN",1],
    instant:["Flèche instantanée",r.instant.displacement,r.instant.maxDeflection,"mm",1000],
    final:["Flèche finale",r.final.displacement,r.final.maxDeflection,"mm",1000]
  };
  canvas("beamScene",(w,h,ctx,trace,label)=>{
    const angle=beamView.angle*Math.PI/180;
    const tilt=angleRad(beamView.elevation);
    const rotation=Math.sin(angle);
    const left=59,right=w-42, span=right-left;
    const base=h*.19;
    const depth=Math.max(17,Math.min(55,v.b/(1000*v.L)*span*2.4));
    const thickness=Math.max(19,Math.min(68,v.h/(1000*v.L)*span*1.65));
    const x=t=>left+span*t/v.L;
    const point=(t,y,z)=>[x(t)+y*Math.cos(angle),base+(t/v.L-.5)*rotation*88+y*Math.sin(tilt)-z*Math.cos(tilt)];
    const edge=(a,b,c,width=1)=>trace([point(...a),point(...b)],c,width);
    function face(points,fill){
      ctx.beginPath();points.forEach((p,i)=>{const [a,b]=point(...p);if(i)ctx.lineTo(a,b);else ctx.moveTo(a,b);});
      ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle="#735638";ctx.lineWidth=1;ctx.stroke();
    }
    function arrow(a,b,color){
      const p=point(...a),q=point(...b),d=Math.atan2(q[1]-p[1],q[0]-p[0]);
      trace([p,q,[q[0]-6*Math.cos(d-.5),q[1]-6*Math.sin(d-.5)],q,[q[0]-6*Math.cos(d+.5),q[1]-6*Math.sin(d+.5)]],color,1.5);
    }
    const woodTop=ctx.createLinearGradient(0,base-34,0,base+24);
    woodTop.addColorStop(0,"#f5dfbb");woodTop.addColorStop(1,"#deb683");
    const woodSide=ctx.createLinearGradient(0,base-16,0,base+thickness+45);
    woodSide.addColorStop(0,"#d8ab74");woodSide.addColorStop(1,"#9d683a");
    face([[0,0,0],[v.L,0,0],[v.L,0,-thickness],[0,0,-thickness]],woodSide);
    face([[0,0,0],[v.L,0,0],[v.L,-depth,0],[0,-depth,0]],woodTop);
    face([[0,0,0],[0,-depth,0],[0,-depth,-thickness],[0,0,-thickness]],"#c09160");
    for(let i=1;i<=6;i++){
      const f=i/7;
      for(const onTop of [false,true])trace(Array.from({length:35},(_,j)=>{
        const s=j/34, drift=Math.sin(s*16+i)*1.3;
        return point(s*v.L,onTop?-f*depth+drift:0,onTop?0:-f*thickness+drift);
      }),onTop?"#9a673850":"#75432170",.8);
    }
    if(v.material?.startsWith("GL"))for(let i=1;i<5;i++){
      const z=-i*thickness/5;
      edge([0,0,z],[v.L,0,z],"#795131",1);
      edge([0,0,z],[0,-depth,z],"#795131",1);
    }
    const loads=v.loads.concat(r.weight>0?[{type:"line",kind:"G",value:r.weight,start:0,end:v.L}]:[]).filter(l=>l.value>0);
    const peak=Math.max(0,...loads.map(l=>l.value));
    loads.forEach((l,index)=>{
      const color=l.kind==="G"?"#9b5a2d":"#3c6a9b";
      const height=18+35*Math.sqrt(l.value/peak)+(index%4)*8;
      if(l.type==="point")arrow([l.start,-depth/3,height],[l.start,-depth/3,1],color);
      else{
        edge([l.start,-depth/2,height],[l.end,-depth/2,height],color,1.5);
        const count=Math.max(1,Math.round(8*(l.end-l.start)/v.L));
        for(let j=0;j<=count;j++){
          const s=l.start+(l.end-l.start)*j/count;
          arrow([s,-depth/2,height],[s,-depth/2,1],color);
        }
      }
    });
    r.supportChecks.forEach(({x:s,reaction,name})=>{

      const [px,py]=point(s,-depth/3,-thickness);
      trace([[px,py],[px-8,py+11],[px+8,py+11],[px,py]],"#245747");
      label(name,px-5,py+28);
      if(Math.abs(reaction)>1e-7){
        const p=[s,-depth/3,-thickness-27],q=[s,-depth/3,-thickness-3];
        arrow(reaction>0?p:q,reaction>0?q:p,reaction>0?"#19764f":"#ac3a31");
      }
    });
    const cut=beamView.station*v.L;
    edge([cut,0,-thickness],[cut,0,0],"#704a99",2.5);
    edge([cut,0,0],[cut,-depth,0],"#704a99",2.5);
    const stations=[...new Set([...Array.from({length:101},(_,i)=>v.L*i/100),...v.supports.map(s=>s.x),...loads.flatMap(l=>l.type==="point"?[l.start]:[l.start,l.end])])].sort((a,b)=>a-b);
    const band=(h-240)/4;
    const palette=["#215b49","#a55a2b","#4b6f9d","#704a99"];
    Object.entries(options).forEach(([key,[title,fn,maximum,unit,multiplier]],i)=>{
      const top=225+i*band,y0=top+band*.53,dy=band*.31;
      const color=palette[i];
      ctx.fillStyle=i%2?"#f4f6f2":"#fff";
      ctx.fillRect(9,top,w-18,band-3);
      label(title+" · max. "+fmt(maximum*multiplier)+" "+unit,left,top+17,color);
      trace([[left,y0],[right,y0]],"#a3b5ad");
      if(maximum>0){
        const curve=stations.flatMap(s=>key==="shear"?
          [[x(s),y0-dy*fn(s,true)/maximum],[x(s),y0-dy*fn(s)/maximum]]:
          [[x(s),y0+dy*fn(s)/maximum]]);
        trace(curve,color,2);
      }
      trace([[x(cut),top+22],[x(cut),top+band-7]],"#704a9988",1.1);
      const signed=key==="shear"?-1:1;
      const y=maximum>0?y0+signed*dy*fn(cut)/maximum:y0;
      ctx.beginPath();ctx.arc(x(cut),y,3,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
    });
    const shearBefore=r.u.shear(cut,true),shearAfter=r.u.shear(cut);
    $("beamAtStation").textContent="Coupe x = "+fmt(cut,3)+" m · MEd "+fmt(r.u.moment(cut))+" kN·m · VEd "+
      (shearBefore===shearAfter?fmt(shearAfter):fmt(shearBefore)+" / "+fmt(shearAfter))+
      " kN · flèche finale "+fmt(r.final.displacement(cut)*1000)+" mm";
  });
  const angle=$("beamAngle"),station=$("beamStation"),elevation=$("beamElevation");
  const update=()=>{
    beamView.angle=Number(angle.value);
    beamView.station=Number(station.value);
    beamView.elevation=Number(elevation.value);
    redraw();
  };
  angle.addEventListener("input",update);
  station.addEventListener("input",update);
  elevation.addEventListener("input",update);
}
