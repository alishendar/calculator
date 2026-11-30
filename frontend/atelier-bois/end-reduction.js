"use strict";

function endReduction(v){
  const remaining=v.h-v.cutDepth;
  const ratio=remaining/v.h;
  const valid=ratio>=.5 && v.cutOffset<=.4*v.h;
  const reference=v.cutMaterial==="glulam"?45:25;
  let factor=1;
  if(valid && v.cutStress==="tension"){
    if(Math.abs(v.cutOffset-v.cutDepth)<1e-8) factor=Math.min(1,Math.sqrt(ratio*reference/v.cutDepth));
    else factor=Math.min(1,Math.sqrt(reference/v.h)/
      (Math.sqrt(ratio-ratio**2)+.8*v.cutOffset/v.h*Math.sqrt(1/ratio-ratio**2)));
  }
  const demand=1.5*v.cutForce*1000/(v.b*remaining);
  return {remaining,ratio,valid,factor:valid?factor:null,demand,capacity:valid?factor*v.cutFv:null};
}

function endReductionResult(v){
  const r=endReduction(v);
  $("reductionResult").innerHTML='<h3>Réduction rectangulaire à l’appui · ELU</h3>'+identity(v)+
    (r.valid?badge(r.demand<=r.capacity?"Cisaillement vérifié":"Cisaillement insuffisant",r.demand<=r.capacity?"":"bad"):
      badge("Hors du domaine du tableau 16","warn"))+
    '<div class="metrics">'+metric("Hauteur résiduelle hₑf",fmt(r.remaining)+" mm")+
    metric("Rapport hₑf / h",percent(r.ratio))+metric("Coefficient kᵣₑd",r.valid?fmt(r.factor,3):"—")+'</div>'+
    figure("reductionChart","Coupe de la poutre et réduction rectangulaire à l’appui")+
    table(["Contrôle","Demande","Résistance","Taux"],[["Cisaillement de la section réduite",fmt(r.demand)+" MPa",r.valid?fmt(r.capacity)+" MPa":"—",r.valid?utilization(r.demand/r.capacity):"—"]])+
    '<details data-detail="reduction"><summary>Domaine et références</summary><p>SIA 265:2021 § 5.2.2.1, figure 16, tableau 16. Réduction rectangulaire non renforcée. Le calcul requiert hₑf ≥ 0,5 h et c ≤ 0,4 h. Pour une traction perpendiculaire, Δh₀ vaut 25 mm pour le bois massif résineux et 45 mm pour le lamellé-collé résineux. Avec compression perpendiculaire, kᵣₑd = 1 dans ce domaine.</p>'+
    '<p>L’effort tranchant et la résistance fᵥ,d sont des valeurs de calcul. Vérifiez aussi la flexion, l’appui et le besoin de renforcement selon la configuration.</p>'+angleSources+'</details>';
  canvas("reductionChart",(w,h,ctx,trace,label)=>{
    const y=36,bottom=h-48,x0=27,x1=w-45;
    const join=x0+.4*(x1-x0),rise=(bottom-y)*v.cutDepth/v.h;
    const upper=v.cutStress==="compression";
    const pts=upper?[[x0,y+rise],[join,y+rise],[join,y],[x1,y],[x1,bottom],[x0,bottom]]:
      [[x0,y],[x1,y],[x1,bottom],[join,bottom],[join,bottom-rise],[x0,bottom-rise]];
    ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    ctx.fillStyle="#e1bd91";ctx.fill();ctx.strokeStyle="#62452b";ctx.stroke();
    const support=join-Math.min(.32*(x1-x0),v.cutOffset*(bottom-y)/v.h);
    const root=upper?bottom:bottom-rise;
    trace([[support-9,root+11],[support,root],[support+9,root+11],[support-9,root+11]],"#245747");
    trace([[support,root+29],[support,root+13],[support-4,root+18],[support,root+13],[support+4,root+18]],"#245747",2);
    label("VEd",support+8,root+29);
    label("hₑf "+fmt(r.remaining)+" mm",x0+5,(y+bottom)/2);
    label("h "+fmt(v.h)+" mm",x1-57,(y+bottom)/2);
    label("c = "+fmt(v.cutOffset)+" mm",x0+4,h-10);
  });
}
