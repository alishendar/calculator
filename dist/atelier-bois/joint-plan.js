"use strict";

let jointDisplay="3d";

function jointSchemeMarkup(v,r){
  return '<div class="joint-scheme"><div class="view-controls" aria-label="Vues de l’assemblage">'+
    '<button type="button" id="jointShow3d" aria-pressed="'+(jointDisplay==="3d")+'">Vue 3D</button>'+
    '<button type="button" id="jointShowPlan" aria-pressed="'+(jointDisplay==="plan")+'">Plan coté · modifier</button></div>'+
    '<div id="joint3dPane"'+(jointDisplay==="plan"?" hidden":"")+'>'+jointViewMarkup()+'</div>'+
    '<div id="jointPlanPane"'+(jointDisplay==="3d"?" hidden":"")+'>'+jointPlan(v,r)+'</div></div>';
}

function jointPlan(v,r){
  const width=580,height=400,scale=Math.min(400/v.length,225/v.width);
  const l=v.length*scale,b=v.width*scale,x=(width-l)/2,y=(height-b)/2+15;
  const fx=t=>x+t*scale,fy=t=>y+b-t*scale;
  const line=(a,b,c,d)=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'"/>';
  const tick=(x,y)=>line(x-4,y+5,x+4,y-5);
  const caption=(px,py,text,key)=>key?
    '<g tabindex="0" role="button" data-dimension="'+key+'" class="dimension-link" aria-label="Modifier '+esc(text.replace(" mm"," millimètres"))+'">'+
    '<rect x="'+(px-37)+'" y="'+(py-15)+'" width="74" height="20" rx="4"/><text x="'+px+'" y="'+py+'">'+esc(text)+'</text></g>':
    '<text class="dimension-passive" x="'+px+'" y="'+py+'">'+esc(text)+'</text>';
  const horizontal=(a,c,level,value,key)=>line(a,level,c,level)+tick(a,level)+tick(c,level)+
    line(a,level-5,a,y-3)+line(c,level-5,c,y-3)+caption((a+c)/2,level-8,fmt(value)+" mm",key);
  const vertical=(a,c,col,value,key)=>line(col,a,col,c)+tick(col,a)+tick(col,c)+
    line(col-5,a,x-3,a)+line(col-5,c,x-3,c)+caption(col-27,(a+c)/2+4,fmt(value)+" mm",key);
  let geometry='<rect class="joint-piece" x="'+x+'" y="'+y+'" width="'+l+'" height="'+b+'"/>';
  geometry+='<g class="joint-centerlines">'+line(x,y+b/2,x+l,y+b/2)+line(x+l/2,y,x+l/2,y+b)+'</g>';
  const fits=r.side>=0&&r.far>=0;
  if(fits){
    for(let i=0;i<v.rows;i++)for(let j=0;j<v.cols;j++){
      const px=fx(v.end+j*v.a1),py=fy(r.side+i*v.a2);
      geometry+='<circle class="plan-fastener" cx="'+px+'" cy="'+py+'" r="'+(r.n>80?2.1:5)+'"/>';
      if(r.n<=18)geometry+='<text class="plan-number" x="'+(px+8)+'" y="'+(py-7)+'">'+(i*v.cols+j+1)+'</text>';
    }
  }
  let dims=horizontal(x,x+l,y-61,v.length,"length")+vertical(y,y+b,x-45,v.width,"width");
  if(fits){
    dims+=horizontal(x,fx(v.end),y-24,v.end,"end");
    if(v.cols>1)dims+=horizontal(fx(v.end),fx(v.end+v.a1),y-24,v.a1,"a1");
    if(v.rows>1){
      const p=fy(r.side),q=fy(r.side+v.a2),right=x+l+24;
      dims+=line(right,q,right,p)+tick(right,q)+tick(right,p)+line(x+l,q,right+4,q)+line(x+l,p,right+4,p)+caption(right+34,(q+p)/2,v.a2+" mm","a2");
    }
  }
  return '<div class="figure plan-view"><svg viewBox="0 0 '+width+' '+height+'" aria-label="Plan coté des fixations avec cotes modifiables">'+
    geometry+'<g class="plan-dimensions">'+dims+'</g><text class="plan-axis" x="'+(x+l-36)+'" y="'+(y+b+22)+'">X → fil</text>'+
    '<text class="plan-axis" x="'+x+'" y="'+(y+b+22)+'">↑ Y</text></svg>'+
    '<p class="muted">Cliquez sur une cote orange pour modifier la trame. Les entraxes restent réguliers.'+
    (!fits?' Le groupe dépasse la pièce. Corrigez ses dimensions ou les entraxes dans les champs ci-contre.':'')+'</p>'+
    '<div class="plan-edit-links">'+["length","width","end",...(v.cols>1?["a1"]:[]),...(v.rows>1?["a2"]:[])].map(key=>
      '<button type="button" data-dimension="'+key+'">'+({length:"Longueur",width:"Largeur",end:"Bout gauche",a1:"Entraxe X",a2:"Entraxe Y"})[key]+'</button>').join("")+'</div></div>';
}

function wireJointScheme(v,r){
  function switchView(show){
    jointDisplay=show;
    $("joint3dPane").hidden=show!=="3d";
    $("jointPlanPane").hidden=show!=="plan";
    $("jointShow3d").setAttribute("aria-pressed",String(show==="3d"));
    $("jointShowPlan").setAttribute("aria-pressed",String(show==="plan"));
    if(show==="3d")redraw();
  }
  $("jointShow3d").addEventListener("click",()=>switchView("3d"));
  $("jointShowPlan").addEventListener("click",()=>switchView("plan"));
  const pane=$("jointPlanPane");
  const dialog=$("jointDimensionDialog");
  const value=$("jointDimensionValue");
  function open(event){
    const target=event.target.closest("[data-dimension]");
    if(!target)return;
    const input=$("joint").elements[target.dataset.dimension];
    dialog.dataset.dimension=target.dataset.dimension;
    $("jointDimensionTitle").textContent=input.labels[0].textContent;
    value.value=input.value;
    value.min=input.min;
    dialog.showModal();
    value.focus();
    value.select();
  }
  pane.addEventListener("click",open);
  pane.addEventListener("keydown",event=>{
    if((event.key===" "||event.key==="Enter")&&event.target.matches("g[data-dimension]")){
      event.preventDefault();open(event);
    }
  });
  $("jointDimensionApply").onsubmit=event=>{
    event.preventDefault();
    const key=dialog.dataset.dimension;
    $("joint").elements[key].value=value.value;
    dialog.close();
    render("joint");
    $("jointPlanPane").querySelector('button[data-dimension="'+key+'"]')?.focus();
  };
}

