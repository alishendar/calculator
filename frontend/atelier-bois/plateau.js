"use strict";

function plateauResult(v) {
  const custom=v.material==="custom";
  const tcb=Object.hasOwn(tcbPanels,v.material)?tcbPanelProperties(v):null;
  if(tcb?.error){
    $("plateauResult").innerHTML='<h3>Domaine TCB</h3>'+badge("Données hors domaine","warn")+'<p>'+esc(tcb.error)+'</p>';
    return;
  }
  const material=custom || tcb ? null : TimberCatalog.design(v.material,v.kmod,v.gammaM);
  const {area,inertia,modulus}=Wood.section(1000,v.h);
  const EI=custom ? v.EI : (tcb??material).E*inertia*1e-9;
  const MR=custom ? v.MR : (tcb??material).fm*modulus/1e6;
  const VR=custom ? v.VR : tcb ? tcb.fr*area/1500 : material.fv*area*v.shearFactor/1500;
  const mass=custom ? v.mass : tcb ? (Number.isFinite(v.panelDensity)?v.panelDensity*v.h/1000:0) : material.rho*v.h/1000;
  const weight=mass*0.00981;
  const G=v.g+(v.weight==="yes"?weight:0), Q=v.q;
  function run(q){
    const result=Wood.elastic(v.L,v.L/2,q,0,EI);
    if(!tcb)return result;
    const GA=(5/6)*tcb.G*area/1000;
    const elastic=result.displacement;
    result.displacement=x=>elastic(x)+q*x*(v.L-x)/(2*GA);
    result.maxDeflection=result.displacement(v.L/2);
    return result;
  }
  const creep=tcb?.creep??v.creep;
  const u=run(v.gammaG*G+v.gammaQ*Q), i=run(G+Q);
  const f=run(G*(1+creep)+Q*(1+v.psi*creep));
  const checks=[
    ["ELU · Flexion",u.maxMoment,MR,"kN·m/m"],
    ["ELU · Cisaillement",u.maxShear,VR,"kN/m"],
    ["ELS · Flèche instantanée",i.maxDeflection*1000,v.L*1000/v.limitI,"mm"],
    ["ELS · Flèche finale",f.maxDeflection*1000,v.L*1000/v.limitF,"mm"]
  ];
  const governing=Math.max(...checks.map(([,d,r])=>d/r));
  $("plateauResult").innerHTML='<h3>Résultats par mètre de largeur</h3>'+identity(v)+
    (tcb?'<p class="muted"><strong>'+tcb.name+'</strong> · TCB 1, édition 2012, p. '+tcb.page+
      ' · ηmod = '+fmt(tcb.eta)+' · φ = '+fmt(tcb.creep)+'<br>E = '+fmt(tcb.E)+' MPa · G = '+fmt(tcb.G)+
      ' MPa · fm,d = '+fmt(tcb.fm)+' MPa · fr,d = '+fmt(tcb.fr)+' MPa</p>':
      material?materialNote(v,material):'<p class="muted">Caractéristiques du produit saisies manuellement, dans la direction de portée.</p>')+
    badge("Taux maximal affiché · "+percent(governing),governing>1?"bad":"")+
    '<div class="metrics">'+metric("Masse surfacique",mass?fmt(mass)+" kg/m²":"Non renseignée")+metric("Poids propre ajouté",fmt(v.weight==="yes"?weight:0,3)+" kN/m²")+metric("Rigidité EI",fmt(EI)+" kN·m²/m")+metric("Réaction ELU par appui",fmt(u.left)+" kN/m")+'</div>'+
    figure("plateauChart","Plan du plateau entre deux lignes d’appui, avec direction porteuse et flèche finale")+
    table(["Contrôle","Demande","Limite","Taux"],checks.map(([name,d,r,unit])=>[name,fmt(d)+" "+unit,fmt(r)+" "+unit,utilization(d/r)]))+
    '<details data-detail="plateau"><summary>Hypothèses et limites</summary><p>Bande de 1 m simplement appuyée dans un seul sens, chargée uniformément. Les panneaux TCB utilisent les valeurs de calcul corrigées par ηmod / ηmod,réf et incluent la flèche de cisaillement à partir de G. Le fluage vient de la page 26, les facteurs de la page 29. Vérifiez la compatibilité du produit avec la classe d’humidité. Pour le bois massif, le fil suit la portée. Pour un panneau multicouche, utilisez les valeurs EI, M<sub>Rd</sub> et V<sub>Rd</sub> de son produit, dans le sens de portée et pour les conditions de projet.</p><p>Vérifications complémentaires selon le cas : appuis, charges concentrées, déformation de cisaillement, vibrations, ouvertures, continuité et fonctionnement en plaque.</p></details>';
  canvas("plateauChart",(w,h,ctx,trace,label)=>{
    const x0=28,x1=w-28, top=32,bottom=103;
    ctx.fillStyle="#e7d3b5";ctx.fillRect(x0,top,x1-x0,bottom-top);
    for(const x of [x0,x1])trace([[x,top-5],[x,bottom+5]],"#245747",4);
    const middle=(x0+x1)/2;
    trace([[x0+9,70],[x1-9,70],[x1-17,65],[x1-9,70],[x1-17,75]],"#95612b",2);
    ctx.textAlign="center";label("Portée "+fmt(v.L)+" m",middle,59);
    label("Flèche finale · "+fmt(f.maxDeflection*1000)+" mm",middle,133);
    if(f.maxDeflection>0)trace(Array.from({length:81},(_,j)=>[x0+(x1-x0)*j/80,150+25*f.displacement(v.L*j/80)/f.maxDeflection]),"#47658b",2);
  });
}
