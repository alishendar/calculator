"use strict";

function initBeamSupports(form){
  const editor=document.createElement("fieldset");
  editor.innerHTML='<legend>Appuis</legend><p class="muted">A et B sont aux extrémités. Les appuis intermédiaires bloquent le déplacement vertical et laissent la poutre continue.</p>'+
    '<div id="beamSupportList"></div><button type="button" data-support-add>+ Appui intermédiaire</button>';
  form.elements.bearingB.closest("fieldset").after(editor);
  const list=editor.querySelector("#beamSupportList");
  const storage="sottas-wood-beam-supports";
  function add(s){
    const row=document.createElement("div");
    row.className="beam-support-row beam-load-row";
    row.innerHTML='<div class="load-heading"><strong>Appui intermédiaire</strong><button type="button" data-support-remove>Supprimer</button></div>'+
      '<div class="fields"><label>Position depuis A [m]<input type="number" min="0" step="any" required data-support-x value="'+esc(s.x)+'"></label>'+
      '<label>Longueur d’appui [mm]<input type="number" min="0.000001" step="any" required data-support-bearing value="'+esc(s.bearing)+'"></label></div>';
    list.append(row);
  }
  let saved;
  try{saved=JSON.parse(woodStudyStorage.getItem(storage));}catch{}
  if(Array.isArray(saved))saved.slice(0,12).forEach(add);
  const button=editor.querySelector("[data-support-add]");
  const sync=()=>{
    button.disabled=list.children.length>=12;
    try{woodStudyStorage.setItem(storage,JSON.stringify(readBeamSupports(form,true)));}catch{}
  };
  editor.addEventListener("input",sync);
  editor.addEventListener("change",event=>{
    if(!event.target.matches("[data-support-x],[data-support-bearing]"))return;
    sync();
    render("beam");
  });
  editor.addEventListener("click",event=>{
    const remove=event.target.closest("[data-support-remove]");
    if(!remove && !event.target.closest("[data-support-add]"))return;
    if(remove){remove.closest(".beam-support-row").remove();button.focus();}
    else{
      if(list.children.length>=12)return;
      const L=form.elements.L.valueAsNumber||5;
      const x=[0,...readBeamSupports(form).map(s=>s.x).filter(s=>s>0&&s<L),L].sort((a,b)=>a-b);
      let j=1;
      for(let i=2;i<x.length;i++)if(x[i]-x[i-1]>x[j]-x[j-1])j=i;
      add({x:Number(((x[j]+x[j-1])/2).toPrecision(12)),bearing:100});
      list.lastElementChild.querySelector("input").focus();
    }
    sync();render("beam");
  });
  sync();
}

function readBeamSupports(form,raw=false){
  return Array.from(form.querySelectorAll(".beam-support-row"),row=>{
    const x=row.querySelector("[data-support-x]");
    const bearing=row.querySelector("[data-support-bearing]");
    return {x:raw?x.value:x.valueAsNumber,bearing:raw?bearing.value:bearing.valueAsNumber};
  });
}
function validateBeamSupports(form,L){
  const inputs=[...form.querySelectorAll("[data-support-x]")];
  const spacing=Math.max(1e-5,L*1e-5);
  for(const input of inputs){
    const x=input.valueAsNumber;
    input.setCustomValidity(Number.isFinite(L)&&(x<spacing||x>L-spacing)?"Placez cet appui à l’intérieur de la portée totale.":
      inputs.some(other=>other!==input && Math.abs(x-other.valueAsNumber)<spacing)?"Les appuis doivent avoir des positions distinctes.":"");
  }
}

