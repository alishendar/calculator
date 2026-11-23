"use strict";

const jointView={azimuth:-32,elevation:28};

function jointViewMarkup() {
  return '<figure class="figure joint-view"><canvas id="jointView" role="img" aria-label="Vue 3D des pièces, des axes, des fixations et des forces"></canvas>'+
    '<figcaption><div class="view-controls"><label>Rotation <input id="jointAzimuth" aria-label="Rotation de la vue" type="range" min="-180" max="180" value="'+jointView.azimuth+'"></label>'+
    '<label>Inclinaison <input id="jointElevation" aria-label="Inclinaison de la vue" type="range" min="8" max="85" value="'+jointView.elevation+'"></label>'+
    '<button type="button" id="jointReset">Vue initiale</button></div>'+
    '<small>Orange : résultante du groupe · bleu : traction axiale · vert : cisaillement. Les flèches par fixation représentent la répartition uniforme du modèle. Les fibres et les lamelles sont des repères visuels.</small></figcaption></figure>';
}

function drawJointView(v,r,moment={force:0}) {
  const length=v.length,width=v.width,size=Math.max(length,width);
  const woodDepth=.16*size;
  const topDepth=v.connection==="steel"?Math.max(v.plateThickness,.015*size):.09*size;
  const steel=v.connection==="steel";
  const axisGrain=Math.cos(angleRad(v.screwGrain)), planeGrain=Math.sin(angleRad(v.screwGrain));
  const grainLateral=Math.cos(angleRad(v.shearGrain));
  const directionPossible=v.V===0 || grainLateral<=planeGrain+1e-9;
  const lateralAzimuth=directionPossible && planeGrain>1e-9 ?
    Math.acos(Math.min(1,grainLateral/planeGrain)) : Math.PI/2;
  const lateral=[Math.cos(lateralAzimuth),Math.sin(lateralAzimuth),0];
  const force=Math.hypot(v.V,v.N);
  const az=$("jointAzimuth"), el=$("jointElevation");
  canvas("jointView",(w,h,ctx,trace,label)=>{
    const a=angleRad(jointView.azimuth),e=angleRad(jointView.elevation);
    const scale=Math.min(w/(size*1.8),h/(size*1.52+topDepth+woodDepth));
    const project=([x,y,z])=>{
      x-=length/2;y-=width/2;
      const u=x*Math.cos(a)-y*Math.sin(a), q=x*Math.sin(a)+y*Math.cos(a);
      return [w*.48+u*scale,h*.52+(q*Math.sin(e)-z*Math.cos(e))*scale,q*Math.cos(e)+z*Math.sin(e)];
    };
    const point=(p)=>project(p).slice(0,2);
    const line=(p,q,color,weight)=>trace([point(p),point(q)],color,weight);
    const arrow=(p,q,color,weight=2)=>{
      const [x,y]=point(p),[u,v]=point(q);
      if(Math.hypot(u-x,v-y)<2)return;
      const d=Math.atan2(v-y,u-x),l=6;
      trace([[x,y],[u,v],[u-l*Math.cos(d-.48),v-l*Math.sin(d-.48)],[u,v],[u-l*Math.cos(d+.48),v-l*Math.sin(d+.48)]],color,weight);
    };
    const faces=[];
    function box(z0,z1,palette,wood=false) {
      const p=[[0,0,z0],[length,0,z0],[length,width,z0],[0,width,z0],[0,0,z1],[length,0,z1],[length,width,z1],[0,width,z1]];
      [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]].forEach((face,i)=>{
        const points=face.map(j=>project(p[j]));
        faces.push({points,i,z0,z1,wood,color:palette[i===4?0:i%2+1],depth:points.reduce((sum,s)=>sum+s[2],0)/4});
      });
    }
    box(-woodDepth,0,["#e2c49a","#c59b69","#d6af80"],true);
    box(0,topDepth,steel?["#b8c7d0","#83939f","#9daeb8"]:["#efdbb9","#be9767","#d9b788"],!steel);
    for(const {points,color,i,z0,z1,wood} of faces.sort((p,q)=>p.depth-q.depth)){
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.strokeStyle="#5a6561";ctx.lineWidth=1;ctx.stroke();
      if(!wood)continue;
      ctx.save();
      ctx.clip();
      const layers=v.jointWood==="glulam" && z0<0 ? v.jointLayers : 1;
      if(i<4 && layers>1){
        const ends=[
          [[0,0],[length,0]],[[length,0],[length,width]],
          [[0,width],[length,width]],[[0,0],[0,width]]
        ][i];
        for(let j=1;j<layers;j++){
          const z=z0+(z1-z0)*j/layers;
          line([...ends[0],z],[...ends[1],z],"#775332",1.1);
        }
      }
      if(i===0 || i===2 || i===4){
        const stripes=i===4?8:Math.min(18,layers*2+2);
        for(let j=1;j<=stripes;j++){
          const t=j/(stripes+1);
          trace(Array.from({length:25},(_,k)=>{
            const s=k/24,wave=Math.sin(s*14+j);
            const drift=(s-.5)*planeGrain*axisGrain*1.2;
            return i===4?point([s*length,width*(t+.012*wave),z1]):
              point([s*length,i===0?0:width,z0+(z1-z0)*(t+.018*wave+drift)]);
          }),"#80502d80",.7);
        }
      }
      ctx.restore();
    }
    const origin=[0,0,topDepth];
    for(const [index,key,color] of [[0,"X","#aa4a3c"],[1,"Y","#286a56"],[2,"Z","#375f9d"]]){
      const end=[...origin];end[index]+=.20*size;
      arrow(origin,end,color);const [x,y]=point(end);label(key,x+3,y-3,color);
    }
    const grainStart=[length*.14,width*.85,topDepth+size*.015];
    const grainEnd=[grainStart[0]+.23*size*planeGrain,grainStart[1],grainStart[2]+.23*size*axisGrain];
    arrow(grainStart,grainEnd,"#62451e");
    const [gx,gy]=point(grainEnd);label("Fil",gx+4,gy-3,"#62451e");
    if(r.side>=0 && r.far>=0){
      for(let i=0;i<v.rows;i++)for(let j=0;j<v.cols;j++){
        const x=v.end+j*v.a1,y=r.side+i*v.a2;
        const start=[x,y,topDepth];
        if(r.n<=100){
          ctx.setLineDash([3,3]);line(start,[x,y,-woodDepth*.65],"#42534e",1);ctx.setLineDash([]);
        }
        const [px,py]=point(start);
        ctx.beginPath();ctx.ellipse(px,py,r.n>100?2:4,r.n>100?1.5:3,0,0,2*Math.PI);
        ctx.fillStyle="#263f38";ctx.fill();
        if(moment.force>0 && r.n<=100 && momentTensionRow(v,i,j)){
          arrow(start,[x,y,topDepth+size*.19],"#704a99",2);
        }
        if(force>0 && r.n<=100){
          const a=.12*size*v.N/force,b=.12*size*v.V/force;
          arrow(start,[x,y,topDepth+a],"#285da6",1.3);
          if(directionPossible)arrow(start,[x+b*lateral[0],y+b*lateral[1],topDepth],"#08704d",1.3);
        }
      }
    }
    if(force>0 && directionPossible){
      const start=[length/2,width/2,topDepth+.035*size],s=.32*size;
      const end=[start[0]+s*v.V/force*lateral[0],start[1]+s*v.V/force*lateral[1],start[2]+s*v.N/force];
      arrow(start,end,"#af511f",3);
      const [x,y]=point(end);label("FEd "+fmt(force)+" kN",Math.max(8,Math.min(w-107,x+5)),Math.max(17,y-8),"#783710");
    }
    if(moment.force>0){
      const onX=v.plateRow[0]==="x";
      const first=v.plateRow.endsWith("0");
      const base=onX?(first?v.end:v.end+(v.cols-1)*v.a1):(first?r.side:v.width-r.side);
      const coordinate=base+(first?1:-1)*v.plateLever;
      const extent=onX?length:width;
      if(coordinate>=0 && coordinate<=extent){
        const p=onX?[coordinate,width/2,topDepth]:[length/2,coordinate,topDepth];
        arrow([p[0],p[1],topDepth+size*.20],p,"#704a99",3);
      }
      label("Violet : traction et compression dues au moment",12,40,"#704a99");
    }
    label((steel?"Plaque acier sur bois":"Deux pièces de bois")+
      (v.jointWood==="glulam"?" · lamellé-collé":" · bois massif"),12,20);
    if(!directionPossible) label("Angles α et θ incompatibles pour la direction latérale.",12,h-12,"#892e25");
    else if(r.side<0 || r.far<0) label("Implantation hors de la pièce contrôlée.",12,h-12,"#892e25");
    else if(r.n>100) label("Groupe dense : positions affichées, efforts par fixation dans le tableau.",12,h-12);
  });
  const update=()=>{
    jointView.azimuth=Number(az.value);
    jointView.elevation=Number(el.value);
    redraw();
  };
  az.addEventListener("input",update);
  el.addEventListener("input",update);
  $("jointReset").addEventListener("click",()=>{az.value=-32;el.value=28;update();});
}
