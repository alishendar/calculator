"use strict";

function timberStability(v){
  const s=Wood.section(v.b,v.h);
  const glulam=v.stabFamily==="glulam";
  const compressionAxis=(length,inertia)=>{
    const slenderness=length*1000/Math.sqrt(inertia/s.area);
    const relative=slenderness/(glulam?60:57);
    const k=.5*(1+(glulam?.1:.2)*(relative-.3)+relative**2);
    const factor=relative<=.3?1:1/(k+Math.sqrt(Math.max(0,k*k-relative**2)));
    return {slenderness,relative,factor,capacity:factor*v.stabFc*s.area/1000};
  };
  const y=compressionAxis(v.stabLy,s.inertia),z=compressionAxis(v.stabLz,s.weak);
  const relative=(glulam?.06:.07)*Math.sqrt(v.stabBrace*1000*v.h)/v.b;
  const factor=relative<=.75?1:relative<=1.4?1.56-.75*relative:1/relative**2;
  const bending={relative,factor,capacity:factor*v.stabFm*s.modulus/1e6};
  const compression=v.stabN/Math.min(y.capacity,z.capacity);
  return {y,z,bending,combined:compression+v.stabM/bending.capacity};
}

function stabilityResult(v){
  const r=timberStability(v);
  const rows=[
    ["Flambage y · flexion sur h",r.y,v.stabN,"kN"],
    ["Flambage z · flexion sur b",r.z,v.stabN,"kN"],
    ["Déversement · flexion sur h",r.bending,v.stabM,"kN·m"]
  ];
  const combined=v.stabN>0 && v.stabM>0;
  const ratio=combined?r.combined:Math.max(...rows.map(([,p,d])=>d/p.capacity));
  $("stabilityResult").innerHTML='<h3>Stabilité de la section rectangulaire · ELU</h3>'+identity(v)+
    badge("Taux déterminant · "+percent(ratio),ratio>1?"bad":"")+
    table(["Contrôle","λ géom.","λ relatif","Coefficient","Demande","Résistance","Taux"],rows.map(([label,p,d,unit])=>
      [label,p.slenderness?fmt(p.slenderness,0):"—",fmt(p.relative,3),fmt(p.factor,3),fmt(d)+" "+unit,fmt(p.capacity)+" "+unit,utilization(d/p.capacity)]))+
    (combined?'<p>Interaction compression et flexion · équation (37) · '+utilization(r.combined)+'</p>':"")+
    '<p class="muted">Flambage : longueurs efficaces à définir suivant les liaisons sur chaque axe. Déversement : section rectangulaire résineuse, charges agissant à l’axe et appuis à fourche aux points de maintien. Le calcul utilise la flexion constante de référence et suppose les tolérances de rectitude respectées.</p>'+
    '<p class="muted">SIA 265:2021, § 4.2.8 et 4.2.9. Les résistances de calcul peuvent être relevées dans les TCB 1 pour les conditions du projet.</p>'+angleSources;
}

