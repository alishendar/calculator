"use strict";

const angleRad = degrees => degrees*Math.PI/180;
const angleSources = '<p class="muted">Références : <a href="https://cyberlearn.hes-so.ch/pluginfile.php/3559662/mod_resource/content/0/SIA265-Construction%20en%20bois.pdf" target="_blank" rel="noopener">SIA 265:2021, § 6.5 et 6.9</a> · <a href="https://www.lignum.ch/files/shopimages/Rectifications_TCB1_2021_V4.pdf" target="_blank" rel="noopener">Rectifications Lignum TCB 1</a>.</p>';

function resolveFastenerForce(force,angle) {
  if(angle===0) return {N:force,V:0};
  if(angle===90) return {N:0,V:force};
  return {N:force*Math.cos(angleRad(angle)),V:force*Math.sin(angleRad(angle))};
}

function contactChecks(v) {
  const compressionResistance = angle => {
    const a=angleRad(angle);
    const parallel=.8*v.contactFc0;
    return parallel*v.contactFc90/(parallel*Math.sin(a)**2+v.contactFc90*Math.cos(a)**2);
  };
  const beta=v.contactAngle;
  const F=v.contactForce*1000;
  if(v.connection==="contact"){
    return [
      ["Compression · pièce A",F/v.contactArea,compressionResistance(beta),"MPa"],
      ["Compression · pièce B",F/v.contactArea,compressionResistance(v.contactAngleB),"MPa"]
    ];
  }
  const horizontal=F*Math.cos(angleRad(beta));
  const k=v.woodFamily==="glulam"?.8:.6;
  const maxDepth=v.tieHeight*(beta<=50 ? 1/4 : 1/4-(beta-50)/120);
  return [
    ["Avant-bois · longueur minimale",Math.max(150,horizontal/(v.notchWidth*k*v.contactFv)),v.frontLength,"mm"],
    ["Entaille · profondeur minimale",horizontal/(v.notchWidth*compressionResistance(beta/2)),v.notchDepth,"mm"],
    ["Entaille · profondeur maximale",v.notchDepth,maxDepth,"mm"],
    ["Arbalétrier · hauteur minimale",F/(v.notchWidth*compressionResistance(beta)),v.rafterHeight,"mm"]
  ];
}

function contactResult(v) {
  const notch=v.connection==="notch";
  const checks=contactChecks(v);
  const fail=checks.some(([,d,r])=>d>r);
  $("jointResult").innerHTML='<h3>'+(notch?'Embrèvement simple':'Joint bois sur bois')+'</h3>'+identity(v)+
    badge(fail?"Au moins un contrôle dépasse sa limite":"Contrôles affichés satisfaits",fail?"bad":"")+
    figure("contactDiagram",notch?"Principe d’un embrèvement simple":"Contact comprimé entre deux pièces de bois")+
    table(["Contrôle","Demande","Limite","Taux"],checks.map(([name,d,r,unit])=>[name,fmt(d)+" "+unit,fmt(r)+" "+unit,utilization(d/r)]))+
    '<p class="muted">'+(notch?'SIA 265 § 6.9.2. Les résistances saisies sont des valeurs de calcul. Le modèle contrôle la transmission en compression dans l’embrèvement simple.':'SIA 265 § 6.9.1. Contact comprimé normal à la surface, avec une même paire de résistances de calcul pour les deux pièces. Si les matériaux diffèrent, utilisez des résistances communes conservatrices.')+
    ' La stabilité et la tenue en cas d’inversion d’effort sont à vérifier séparément.</p>'+angleSources;
  canvas("contactDiagram",(w,h,ctx,trace,label)=>{
    const x=w*.49,y=105;
    ctx.fillStyle="#e7d3b5";
    if(notch){
      ctx.fillRect(20,y,w-40,44);
      ctx.save();ctx.translate(x,y+8);ctx.rotate(-angleRad(v.contactAngle));ctx.fillRect(0,-20,Math.min(130,w*.3),20);ctx.restore();
      trace([[x-12,y],[x,y+8],[x+18,y]],"#245747",2);
      trace([[25,158],[x,158]],"#95612b",2);label("a · avant-bois",27,177);
      label("t · entaille",x+10,127);
    }else{
      ctx.fillRect(20,y-18,x-21,42);ctx.fillRect(x+1,y-18,w-x-21,42);
      trace([[x,y-22],[x,y+28]],"#245747",2);label("Surface de contact",Math.max(21,x-65),y+45);
    }
    const dx=64*Math.cos(angleRad(v.contactAngle)),dy=64*Math.sin(angleRad(v.contactAngle));
    trace([[x+dx,y-32-dy],[x,y-32]],"#95612b",3);
    label("FEd · "+fmt(v.contactForce)+" kN",22,25);
    label((notch?"β":"α A")+" = "+fmt(v.contactAngle)+"°",22,48);
  });
}

function fastenerAngles(v,r) {
  const grainRows=[
    ["β · effort / axe","0° → traction axiale. 90° → effort latéral."],
    ["α · axe / fil","Détermine la résistance d’arrachement côté ancrage."],
    ["θ · composante latérale / fil","Oriente le choix de la résistance latérale et des distances minimales."]
  ];
  return jointSchemeMarkup(v,r)+
    table(["Angle","Utilisation"],grainRows)+
    '<details><summary>Tableau des composantes selon β</summary>'+
    table(["β","Traction NEd / FEd","Cisaillement VEd / FEd"],
      [0,30,45,60,90].map(a=>{
        const {N,V}=resolveFastenerForce(1,a);
        return [a+"°",percent(N),percent(V)];
      }))+'</details>'+
    '<p class="muted">Pour une résultante inclinée : NEd = FEd × cos β et VEd = FEd × sin β. Pour le bois–bois, retenez les valeurs applicables aux deux pièces. Le tableau 35 de la SIA 265 concerne des vis et des conditions de pose précises, dont une insertion perpendiculaire au fil.</p>';
}

function plateChecks(v,checks,moment) {
  if(v.connection!=="steel")return "";
  const rows=checks.map(({label,demand,capacity,unit})=>[label,
    demand===null?"—":fmt(demand)+" "+unit,capacity===null?"À vérifier":fmt(capacity)+" "+unit,
    capacity>0 && demand!==null?utilization(demand/capacity):capacity===0?badge("Insuffisant","bad"):"—"]);
  const couple=moment.force>0?
    '<p><strong>Moment MEd / z</strong> · traction '+fmt(moment.force)+' kN sur '+moment.count+
    ' fixation(s) (+ '+fmt(moment.extra)+' kN par fixation) · compression '+fmt(moment.force)+' kN au contact.</p>':"";
  return '<h3>Plaque acier · '+(v.plateMode==="auto"?"contrôles automatiques":"résistances saisies")+'</h3>'+couple+
    (rows.length?table(["Contrôle","Demande","Résistance / disponible","Taux"],rows):'<p class="muted">Aucun effort de plaque à vérifier pour ce cas.</p>')+
    '<p class="muted">Le calcul automatique utilise une plaque rectangulaire de mêmes dimensions que le plan, des trous circulaires et une trame régulière. Le matage EC3 est calculé pour les boulons. Pour les vis à bois, renseignez la résistance de plaque applicable au produit. La flexion locale, le poinçonnement sous tête et l’effet de levier doivent être couverts par la résistance axiale saisie.</p>'+
    '<p class="muted"><a href="https://www.phd.eng.br/wp-content/uploads/2015/12/en.1993.1.8.2005-1.pdf" target="_blank" rel="noopener">EN 1993-1-8:2005, tableau 3.4 et § 3.10.2</a> · <a href="https://www.phd.eng.br/wp-content/uploads/2015/12/en.1993.1.1.2005.pdf" target="_blank" rel="noopener">EN 1993-1-1:2005, § 6.2.3</a></p>';
}

if(typeof globalThis!=="undefined") globalThis.TimberJoints={resolveFastenerForce,contactChecks};
