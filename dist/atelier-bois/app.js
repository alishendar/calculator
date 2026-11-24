"use strict";

const $ = id => document.getElementById(id);
const num = (key,label,value,min=0,max=null,step="any") => ({key,label,value,min,max,step,type:"number"});
const positive = (key,label,value) => num(key,label,value,0.000001);
const select = (key,label,value,options) => ({key,label,value,options});
const ref = {key:"ref",label:"Référence des données (édition, page ou ETE)",value:"",type:"text"};
const note = {key:"note",label:"Projet / repère",value:"",type:"text"};
const materialSelect = (defaultValue="C24") => select("material","Matériau",defaultValue,[
  ...TimberCatalog.options,["custom","Personnalisé · valeurs de projet"]
]);
const coefficients = [
  select("factorMode","Coefficients de matériau","auto",[["auto","Automatiques · Eurocode 5"],["manual","Saisie manuelle"]]),
  select("serviceClass","Classe de service","1",[["1","1 · Intérieur sec"],["2","2 · Humidité modérée"],["3","3 · Extérieur / forte humidité"]]),
  select("loadDuration","Durée de l’action variable déterminante","2",[["0","Permanente"],["1","Longue"],["2","Moyenne"],["3","Courte"],["4","Instantanée"]]),
  num("kmod","Coefficient de modification kmod",0.8,0.000001,2),
  positive("gammaM","Coefficient de matériau γM",1.3)
];
const actionCoefficients=[
  positive("gammaG","Coefficient ELU γG",1.35),positive("gammaQ","Coefficient ELU γQ",1.5),
  num("psi","Coefficient quasi permanent ψ₂",0.3,0,1)
];
const deformationLimits=[positive("limitI","Limite instantanée L / …",300),positive("limitF","Limite finale L / …",250)];
const forms = {
  beam:[
    ["Identification",[note,ref]],
    ["Géométrie",[positive("L","Portée L [m]",5),positive("b","Largeur b [mm]",120),positive("h","Hauteur h [mm]",280),positive("bearingA","Appui A · longueur [mm]",100),positive("bearingB","Appui B · longueur [mm]",100)]],
    ["Matériau et valeurs de calcul",[materialSelect(),...coefficients,num("creep","Coefficient de fluage kdef",0.6),positive("E","Module moyen E [MPa]",11000),positive("fm","Flexion fₘ,d [MPa]",14),positive("fv","Cisaillement fᵥ,d [MPa]",2),positive("fc","Compression d’appui f꜀,90,d [MPa]",1.5),num("shearFactor","Facteur sur l’aire de cisaillement",1,0.000001,1),positive("density","Poids volumique [kN/m³]",4.2)]],
    ["Poids propre",[select("weight","Poids propre de la poutre","yes",[["yes","Ajouter automatiquement"],["no","Déjà compris / exclu"]]),]],
    ["Coefficients des charges",actionCoefficients],
    ["Limites de déformation",deformationLimits]
  ],
  joint:[
    ["Configuration",[select("connection","Type d’assemblage","wood",[["wood","Bois–bois avec fixations"],["steel","Bois–acier avec plaque"],["contact","100 % bois · joint comprimé"],["notch","100 % bois · embrèvement simple"]])]],
    ["Contact direct entre pièces",[num("contactForce","Compression FEd [kN]",15),num("contactAngle","Angle effort / fil de la pièce A ou β [°]",30,0,90),
      num("contactAngleB","Angle effort / fil de la pièce B [°]",30,0,90),positive("contactArea","Aire réelle de contact [mm²]",3600),
      positive("contactFc0","Compression parallèle fc,0,d [MPa]",12.4),positive("contactFc90","Compression perpendiculaire fc,90,d [MPa]",1.8)]],
    ["Géométrie de l’embrèvement",[select("woodFamily","Famille du bois","solid",[["solid","Bois massif"],["glulam","Lamellé-collé"]]),
      positive("contactFv","Résistance de calcul fv,d [MPa]",1.5),positive("frontLength","Longueur d’avant-bois a [mm]",210),
      positive("notchWidth","Largeur b [mm]",100),positive("notchDepth","Profondeur d’entaille t [mm]",30),
      positive("tieHeight","Hauteur de l’entrait h [mm]",200),positive("rafterHeight","Hauteur de l’arbalétrier [mm]",140)]],
    ["Direction des efforts",[select("forceMode","Mode de saisie des efforts","components",[["components","Composantes axiale et latérale"],["resultant","Résultante et angle β"]]),
      num("forceTotal","Résultante de calcul FEd [kN]",6),num("forceAngle","β · effort / axe de la fixation [°]",60,0,90),
      num("screwGrain","α · axe de la fixation / fil [°]",90,0,90),num("shearGrain","θ · composante latérale / fil [°]",0,0,90)]],
    ["Plaque acier · données de calcul",[
      select("plateMode","Contrôle de plaque","auto",[["auto","Automatique · EC3 et données produit"],["manual","Résistances saisies"]]),
      positive("plateThickness","Épaisseur de plaque [mm]",8),
      select("plateGrade","Nuance de plaque","S235",[["S235","S235"],["S275","S275"],["S355","S355"],["custom","Personnalisée"]]),
      positive("plateFy","Limite d’élasticité fy [MPa]",235),positive("plateFu","Résistance ultime fu [MPa]",360),
      positive("plateDiameter","Diamètre de fixation d [mm]",8),positive("plateHole","Diamètre de trou d₀ [mm]",9),
      positive("plateFub","Résistance ultime du boulon fub [MPa]",800),
      positive("plateGamma0","Coefficient γM0 [–]",1),positive("plateGamma2","Coefficient γM2 [–]",1.25),
      select("platePath","Chemin de l’effort dans la plaque","unknown",[["unknown","À confirmer"],["tension","Traction centrée vers un bord"]]),
      num("plateV","Résistance latérale saisie du groupe [kN]",0),
      num("plateN","Résistance axiale de référence du groupe uniformément chargé [kN]",0)]],
    ["Moment · couple traction–compression",[
      num("plateMoment","Moment de calcul MEd [kN·m]",0),positive("plateLever","Bras de levier z [mm]",100),
      select("plateRow","Rangée tendue","x0",[["x0","Côté X−"],["x1","Côté X+"],["y0","Côté Y−"],["y1","Côté Y+"]]),
      num("plateContactArea","Aire efficace comprimée [mm²]",0),num("plateContactStress","Compression de contact admissible de calcul [MPa]",0)]],
    ["Identification",[note,select("fastener","Type de fixation","screw",[["screw","Vis structurelle"],["bolt","Boulon"],["dowel","Broche"],["nail","Clou"]]),ref]],
    ["Efforts de calcul du groupe",[num("V","Cisaillement VEd [kN]",6),num("N","Traction axiale NEd [kN]",0)]],
    ["Fixation et résistance",[num("Rv","Résistance latérale par fixation [kN]",2.5),num("Rn","Résistance axiale par fixation [kN]",0),num("eff","Facteur de groupe applicable",0.8,0.000001,1),select("rule","Interaction prescrite par la source","unset",[["unset","À renseigner en cas d’efforts combinés"],["linear","Linéaire · ηV + ηN"],["quadratic","Quadratique · ηV² + ηN²"],["siaScrew","Vis · SIA 265 § 6.5.4"]])]],
    ["Visualisation du bois",[select("jointWood","Bois représenté","solid",[["solid","Bois massif"],["glulam","Lamellé-collé"]]),num("jointLayers","Nombre de lamelles visibles",5,2,24,1)]],
    ["Implantation dans la pièce contrôlée",[num("cols","Fixations par rangée",3,1,50,1),num("rows","Nombre de rangées",2,1,50,1),positive("length","Longueur parallèle au fil [mm]",230),positive("width","Largeur perpendiculaire au fil [mm]",120),positive("a1","Entraxe parallèle [mm]",55),positive("a2","Entraxe perpendiculaire [mm]",45),positive("end","Distance au bout gauche [mm]",60)]],
    ["Minima issus de la référence",[positive("minA1","Entraxe parallèle min. [mm]",45),positive("minA2","Entraxe perpendiculaire min. [mm]",35),positive("minEnd","Distance minimale aux bouts [mm]",50),positive("minSide","Distance minimale aux rives [mm]",25)]]
  ],
  plateau:[
    ["Identification",[note,ref]],
    ["Géométrie et matériau",[positive("L","Portée entre appuis [m]",1),positive("h","Épaisseur [mm]",45),select("material","Matériau","C24",[...TimberCatalog.options,...Object.entries(tcbPanels).map(([key,p])=>[key,p.name+" · TCB 1"]),["custom","Personnalisé · valeurs de projet"]]),
      ...coefficients,num("creep","Coefficient de fluage kdef",0.6),
      select("panelHumidity","Classe d’humidité TCB", "1",[["1","1 · Sec"],["2","2 · Humide"],["3","3 · Extérieur"]]),
      select("panelDuration","Durée de sollicitation TCB","2",[["0","Permanente"],["1","Longue"],["2","Moyenne"],["3","Courte"],["4","Très courte"]]),
      select("panelDirection","Sens porteur du panneau","0",[["0","Parallèle aux fibres extérieures"],["1","Perpendiculaire aux fibres extérieures"]]),
      positive("panelDensity","Masse volumique réelle du panneau [kg/m³]",""),
      num("shearFactor","Facteur sur l’aire de cisaillement",1,0.000001,1),
      positive("EI","Rigidité effective EI [kN·m²/m]",""),positive("MR","Résistance Mᵣd [kN·m/m]",""),
      positive("VR","Résistance Vᵣd [kN/m]",""),positive("mass","Masse surfacique [kg/m²]","")]],
    ["Actions caractéristiques",[select("weight","Poids propre du plateau","yes",[["yes","Ajouter automatiquement"],["no","Déjà compris / exclu"]]),
      num("g","Charge permanente gₖ [kN/m²]",0.75),num("q","Charge variable qₖ [kN/m²]",2)]],
    ["Coefficients des charges",actionCoefficients],
    ["Limites de déformation",deformationLimits]
  ],
  stabilityForm:[
    ["Identification",[note,ref]],
    ["Section et famille",[positive("b","Largeur b [mm]",120),positive("h","Hauteur h [mm]",280),
      select("stabFamily","Famille de bois résineux","glulam",[["solid","Bois massif"],["glulam","Lamellé-collé"]])]],
    ["Flambage",[num("stabN","Compression de calcul NEd [kN]",35),
      positive("stabLy","Longueur efficace autour de y [m]",3),positive("stabLz","Longueur efficace autour de z [m]",3),
      positive("stabFc","Compression parallèle fc,0,d [MPa]",12.4)]],
    ["Déversement",[num("stabM","Moment de calcul MEd [kN·m]",10),
      positive("stabBrace","Distance entre maintiens latéraux a [m]",4),positive("stabFm","Flexion fm,d [MPa]",16)]]
  ],
  reductionForm:[
    ["Identification",[note,ref]],
    ["Section et réduction",[positive("b","Largeur b [mm]",120),positive("h","Hauteur entière h [mm]",300),
      positive("cutDepth","Profondeur enlevée Δhₑf [mm]",75),num("cutOffset","Distance réaction–angle c [mm]",75)]],
    ["Matériau et sollicitation",[select("cutMaterial","Bois résineux","solid",[["solid","Bois massif"],["glulam","Lamellé-collé"]]),
      select("cutStress","Sollicitation au droit de la réduction","tension",[["tension","Traction perpendiculaire au fil"],["compression","Compression perpendiculaire au fil"]]),
      positive("cutFv","Résistance au cisaillement fᵥ,d [MPa]",1.5),num("cutForce","Effort tranchant de calcul VEd [kN]",14)]]
  ],
  sectionTool:[
    ["Section rectangulaire",[positive("b","Largeur b [mm]",120),positive("h","Hauteur h [mm]",280)]],
    ["Charge reprise par une poutre",[num("surface","Charge surfacique [kN/m²]",2),positive("width","Largeur tributaire [m]",0.625),positive("density","Poids volumique du bois [kN/m³]",4.2)]]
  ]
};
const fmt = (value, digits=2) => Number.isFinite(value) ? value.toLocaleString("fr-CH",{maximumFractionDigits:digits}) : "—";
const percent = value => Number.isFinite(value) ? fmt(value*100,1)+" %" : "Non couvert";
const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const badge = (value,style="") => '<span class="badge '+style+'">'+value+'</span>';
const metric = (name,value) => '<div class="metric"><small>'+name+'</small><strong>'+value+'</strong></div>';
const table = (headers, rows) => '<table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
const identity = v => '<p class="muted">'+(v.note ? esc(v.note)+' · ' : '')+(v.ref ? 'Référence saisie · '+esc(v.ref) : 'Valeurs d’exemple ou de travail · référence à renseigner')+'</p>';
function materialNote(v,m) {
  return '<p class="muted"><strong>'+v.material+'</strong> · <a href="'+TimberCatalog.source+'" target="_blank" rel="noopener">'+m.family+'</a><br>'+
    'E = '+fmt(m.E,0)+' MPa · ρ = '+fmt(m.rho,0)+' kg/m³<br>'+
    'fₘ,d = '+fmt(m.fm)+' MPa · fᵥ,d = '+fmt(m.fv)+' MPa · f꜀,90,d = '+fmt(m.fc)+' MPa<br>'+
    'kmod = '+fmt(v.kmod)+' '+helpButton("kmod","Coefficient de modification kmod")+
    ' · γM = '+fmt(v.gammaM)+' '+helpButton("gammaM","Coefficient de matériau γM")+
    ' · kdef = '+fmt(v.creep)+' '+helpButton("creep","Coefficient de fluage kdef")+'<br>'+
    (v.factorMode==="auto"?'Coefficients automatiques Eurocode 5. ':'Coefficients saisis manuellement. ')+
    'Résistances calculées par fₖ × kmod / γM.</p>';
}
const utilization = x => badge(percent(x),x>1 ? "bad" : "");
const figure = (id,label) => '<div class="figure"><canvas id="'+id+'" role="img" aria-label="'+label+'"></canvas></div>';
let redraw = () => {};
const openDetails = new Set();

function makeForm(id) {
  const form = $(id);
  form.innerHTML = forms[id].map(([title,fields])=>'<fieldset><legend>'+title+'</legend><div class="fields">'+fields.map(f=>{
    const attrs = ' name="'+f.key+'" id="'+id+'-'+f.key+'"';
    const control = f.options ? '<select'+attrs+'>'+f.options.map(([value,label])=>'<option value="'+value+'"'+(value===f.value?' selected':'')+'>'+label+'</option>').join("")+'</select>' :
      '<input'+attrs+' type="'+f.type+'" value="'+f.value+'"'+(f.type==='number'?' required min="'+f.min+'" step="'+f.step+'"'+(f.max===null?'':' max="'+f.max+'"'):' maxlength="200"')+'>';
    const fieldId=id+'-'+f.key;
    return '<div class="field'+(f.type==="text"?' wide':'')+'"><div class="field-heading"><label for="'+fieldId+'">'+f.label+'</label>'+helpButton(f.key,f.label)+'</div>'+control+'</div>';
  }).join("")+'</div></fieldset>').join("");
  let data;
  try {
    data = JSON.parse(woodStudyStorage.getItem("sottas-wood-v1-"+id));
    if (data) {
      for (const el of form.elements) if (el.name && typeof data[el.name]==="string") el.value=data[el.name];
      // Les saisies de la première version étaient toutes manuelles.
      if (id==="beam" && !Object.hasOwn(data,"material")) form.elements.material.value="custom";
      if (id==="joint" && !Object.hasOwn(data,"plateMode") && (Number(data.plateV)>0 || Number(data.plateN)>0)) form.elements.plateMode.value="manual";
      if (form.elements.material && !form.elements.material.value) form.elements.material.value="custom";
    }
  } catch {}
  if(id==="beam"){initBeamSupports(form);initBeamLoads(form,data);}
  form.addEventListener("submit",e=>e.preventDefault());
  form.addEventListener("input",()=>render(id));
}

function canvas(id, painter) {
  redraw = () => {
    const el = $(id);
    if (!el || !el.clientWidth) return;
    const w=el.clientWidth, h=el.clientHeight, d=Math.min(devicePixelRatio || 1,2);
    el.width=w*d; el.height=h*d;
    const ctx = el.getContext("2d");
    ctx.scale(d,d);
    ctx.font="12px Segoe UI, sans-serif";
    const trace = (points,color,width=1.5) => {
      ctx.beginPath(); ctx.strokeStyle=color; ctx.lineWidth=width;
      points.forEach(([x,y],i)=>i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); ctx.stroke();
    };
    const label = (text,x,y,color="#34534a")=>{ctx.fillStyle=color;ctx.fillText(text,x,y);};
    painter(w,h,ctx,trace,label);
  };
  redraw();
}

function beamResult(v) {
  let r;
  try{r=beamWithLoads(v);}
  catch(error){
    $("beamResult").innerHTML='<h3>Calcul interrompu</h3><p>'+esc(error.message)+'</p>';
    return;
  }
  const {u,instant,final} = r;
  const checks = [
    ["ELU · Flexion",r.stressM,v.fm,"MPa"],["ELU · Cisaillement",r.stressV,v.fv,"MPa"],
    ...r.supportChecks.map(s=>["ELU · Appui "+s.name,s.stress,v.fc,"MPa"]),
    ["ELS · Flèche instantanée",r.instantCheck.demand,r.instantCheck.limit,"mm"],["ELS · Flèche finale",r.finalCheck.demand,r.finalCheck.limit,"mm"]
  ];
  const rows = checks.map(([name,applied,limit,unit])=>[name,fmt(applied)+" "+unit,fmt(limit)+" "+unit,utilization(applied/limit)]);
  const max = checks.reduce((a,b)=>a[1]/a[2]>=b[1]/b[2]?a:b);
  $("beamResult").innerHTML = '<h3>Résultats de la poutre</h3>'+identity(v)+(v.catalog?materialNote(v,v.catalog):'')+badge("Contrôle déterminant · "+max[0]+" · "+percent(max[1]/max[2]),max[1]>max[2]?"bad":"")+
    '<p id="beamSupportCount"><strong>'+r.supportChecks.length+' appuis dans le calcul</strong> · '+(r.supportChecks.length-1)+' travée(s)</p>'+
    table(["Appui","Position depuis A","Réaction ELU"],r.supportChecks.map(s=>[s.name,fmt(s.x,3)+" m",fmt(s.reaction,2)+" kN"]))+
    '<div class="metrics">'+[metric("Moment ELU max.",fmt(u.maxMoment)+" kN·m"),metric("Effort tranchant max.",fmt(u.maxShear)+" kN"),metric("Poids propre ajouté",fmt(r.weight,3)+" kN/m"),metric("Position flèche finale",fmt(final.xDeflection)+" m")].join("")+'</div>'+
    beamViewMarkup(v)+
    (r.supportChecks.some(s=>s.reaction < -1e-7)?'<p class="badge warn">Soulèvement calculé · vérifier la retenue ou revoir le modèle d’appuis.</p>':'')+
    (v.supports.length?'<p class="muted">Les limites L/n sont vérifiées sur la longueur de chaque travée. Le tableau affiche la travée déterminante pour chaque flèche.</p>':'')+
    table(["Contrôle","Demande","Limite","Taux"],rows)+
    '<details data-detail="beam"><summary>Hypothèses et formules</summary><p>Flexion M/W. Cisaillement 1,5 V/A effective. Compression d’appui sur aire de contact b × longueur, sans élargissement de l’aire. Flèches élastiques Euler–Bernoulli, sans déformation de cisaillement.</p><p>ELU : γG × G + γQ × Q. ELS instantané : G + Q. ELS final : G × (1 + kdef) + Q × (1 + ψ₂ × kdef). Les charges verticales saisies sont descendantes. Les charges Q forment une seule action variable dans cette combinaison. Les résistances entrées intègrent les corrections applicables au cas étudié.</p><p>À traiter selon le projet : maintien latéral et déversement, incendie, vibrations, entailles et perçages, combinaisons d’actions multiples.</p></details>';
  drawBeamView(v,r);
}

function jointResult(v) {
  if(v.connection==="contact" || v.connection==="notch"){contactResult(v);return;}
  if(v.forceMode==="resultant")Object.assign(v,resolveFastenerForce(v.forceTotal,v.forceAngle));
  if(v.rule==="siaScrew")v.rule=v.fastener==="screw"?"quadratic":"unset";
  const moment=v.connection==="steel"?steelMoment(v):{force:0,extra:0,count:0};
  const n=v.rows*v.cols;
  const r=Wood.joint({...v,N:v.N+moment.extra*n});
  const steelRows=v.connection==="steel"?steelJointChecks(v,r):[];
  const geometry = r.geometry.every(([,actual,min])=>actual>=min);
  const noResistance = (v.V>0 && !v.Rv)||(v.N>0 && !v.Rn);
  const demand = [["Cisaillement VEd",r.shear,v.eff*v.Rv,r.ratioV],["Traction NEd · fixation la plus sollicitée",r.tension,v.eff*v.Rn,r.ratioN]];
  let status = badge("Contrôles affichés satisfaits");
  if (!geometry || r.ratioV>1 || r.ratioN>1 || r.interaction>1) status=badge("Au moins un contrôle dépasse sa limite","bad");
  if (r.interaction===null && geometry && r.ratioV<=1 && r.ratioN<=1) status=badge("Interaction à renseigner","warn");
  if(steelRows.some(c=>c.capacity!==null && c.demand>c.capacity)){
    status=badge("Au moins un contrôle dépasse sa limite","bad");
  }else if(steelRows.some(c=>c.capacity===null) && !status.includes('"badge bad"')){
    status=badge("Contrôles de plaque ou de contact à compléter","warn");
  }

  $("jointResult").innerHTML = '<h3>Résultats · '+(v.connection==="steel"?"bois–acier":"bois–bois")+'</h3>'+identity(v)+status+
    fastenerAngles(v,r)+plateChecks(v,steelRows,moment)+angleSources+
    '<div class="metrics">'+[metric("Fixations",fmt(r.n,0)),metric("Facteur de groupe",percent(v.eff)),metric("Critère combiné",noResistance ? "Non couvert" : r.interaction===null?"À renseigner":percent(r.interaction))].join("")+'</div>'+
    table(["Effort par fixation","Demande","Résistance réduite","Taux"],demand.map(([name,x,c,ratio])=>[name,fmt(x)+" kN",fmt(c)+" kN",utilization(ratio)]))+
    table(["Implantation","Mesuré","Minimum","État"],r.geometry.map(([name,x,m])=>[name,fmt(x)+" mm",fmt(m)+" mm",x>=m?badge("Satisfait"):badge("Insuffisant","bad")]))+
    '<details data-detail="joint"><summary>Hypothèses et contrôles complémentaires</summary><p>Répartition uniforme des efforts centrés entre fixations. Le facteur saisi réduit chaque résistance unitaire. Utilisez des résistances et minima adaptés au produit, aux épaisseurs, au sens de l’effort par rapport au fil et au nombre de plans de cisaillement.</p><p>Vérifiez aussi l’autre pièce, le fendage, la rupture de bloc, la section nette et les conditions de mise en œuvre. Les efforts excentrés et la détermination des résistances unitaires relèvent d’un calcul séparé.</p></details>';
  drawJointView(v,r,moment);
  wireJointScheme();
}

function sectionResult(v) {
  const s = Wood.section(v.b,v.h);
  $("sectionResult").innerHTML = '<h3>Propriétés et charges linéiques</h3>'+table(["Grandeur","Valeur"],[
    ["Aire A",fmt(s.area/100)+" cm²"],["Inertie sur la hauteur h",fmt(s.inertia/1e4)+" cm⁴"],["Inertie sur la largeur b",fmt(s.weak/1e4)+" cm⁴"],
    ["Module de flexion sur h",fmt(s.modulus/1000)+" cm³"],["Charge linéique issue de la surface",fmt(v.surface*v.width,3)+" kN/m"],
    ["Poids propre",fmt(s.area*1e-6*v.density,3)+" kN/m"]
  ])+'<p class="muted">Charge linéique = charge surfacique × largeur tributaire. Le calcul de poutre utilise l’inertie sur la hauteur h saisie.</p>';
}
const results = {beam:["beamResult",beamResult],joint:["jointResult",jointResult],plateau:["plateauResult",plateauResult],stabilityForm:["stabilityResult",stabilityResult],reductionForm:["reductionResult",endReductionResult],sectionTool:["sectionResult",sectionResult]};

function render(id) {
  const form = $(id);
  const [output,show] = results[id];
  if(id==="beam" || id==="plateau"){
    const custom=form.elements.material.value==="custom";
    const toggle=(names,on)=>{
      for(const name of names){
        const el=form.elements[name];
        el.disabled=!on;
        el.closest(".field").hidden=!on;
      }
    };
    const tcb=id==="plateau" && Object.hasOwn(tcbPanels,form.elements.material.value);
    const auto=!custom && !tcb && form.elements.factorMode.value==="auto";
    const hasVariable=id==="beam"
      ? readBeamLoads(form).some(load=>load.kind==="Q" && load.value>0)
      : form.elements.q.valueAsNumber>0;
    toggle(["factorMode"],!custom && !tcb);
    toggle(["serviceClass"],auto);
    toggle(["loadDuration"],auto && hasVariable);
    toggle(["kmod","gammaM"],!custom && !auto && !tcb);
    toggle(["creep"],!auto && !tcb);
    if(id==="beam")toggle(["E","fm","fv","fc","density"],custom);
    else {
      toggle(["EI","MR","VR","mass"],custom);
      toggle(["shearFactor"],!custom && !tcb);
      toggle(["panelHumidity"],tcb);
      toggle(["panelDuration"],tcb && hasVariable);
      toggle(["panelDirection"],tcb && tcbPanels[form.elements.material.value].fm.length>1);
      toggle(["panelDensity"],tcb && form.elements.weight.value==="yes");
    }
  }
  if(id==="joint"){
    const fields=form.elements;
    const type=fields.connection.value;
    const mechanical=type==="wood" || type==="steel";
    const notch=type==="notch";
    const direct=type==="contact";
    const groups={
      always:["connection","note","ref"],
      contact:["contactForce","contactAngle","contactFc0","contactFc90"],
      direct:["contactAngleB","contactArea"],
      notch:["woodFamily","contactFv","frontLength","notchWidth","notchDepth","tieHeight","rafterHeight"],
      steel:["plateMode","plateThickness","plateV","plateN","plateMoment"],
      steelAuto:["plateGrade","plateDiameter","plateHole","plateGamma0","plateGamma2","platePath"],
      steelCustom:["plateFy","plateFu"],
      steelBolt:["plateFub"],
      bend:["plateLever","plateRow","plateContactArea","plateContactStress"],
      layers:["jointLayers"],
      vector:["forceTotal","forceAngle"],
      components:["V","N"]
    };
    const steel=type==="steel";
    const steelAuto=steel && fields.plateMode.value==="auto";
    const isOn={always:true,contact:!mechanical,direct,notch,steel,steelAuto,
      steelCustom:steelAuto && fields.plateGrade.value==="custom",
      steelBolt:steelAuto && fields.fastener.value==="bolt",
      bend:steel && fields.plateMoment.valueAsNumber>0,layers:mechanical && fields.jointWood.value==="glulam",
      vector:mechanical && fields.forceMode.value==="resultant",
      components:mechanical && fields.forceMode.value==="components"};
    for(const el of fields){
      if(!el.name)continue;
      const group=Object.keys(groups).find(key=>groups[key].includes(el.name));
      const enabled=group?isOn[group]:mechanical;
      el.disabled=!enabled;
      el.closest(".field").hidden=!enabled;
    }
    for(const fieldset of form.querySelectorAll("fieldset"))fieldset.hidden=!fieldset.querySelector(".field:not([hidden])");
    fields.contactAngle.max=notch?60:90;
    fields.contactAngle.setCustomValidity(notch && fields.contactAngle.valueAsNumber<=0?"Saisissez un angle supérieur à 0° pour l’embrèvement.":"");
  }
  const values={}, raw={};
  for(const el of form.elements){
    if(!el.name)continue;
    raw[el.name]=el.value;
    values[el.name]=el.type==="number"?el.valueAsNumber:el.value.trim();
  }
  try{woodStudyStorage.setItem("sottas-wood-v1-"+id,JSON.stringify(raw));}catch{}
  if(id==="beam"){
    validateBeamLoads(form,values.L);
    validateBeamSupports(form,values.L);
    values.supports=readBeamSupports(form).sort((a,b)=>a.x-b.x);
    values.loads=readBeamLoads(form);
  }
  if(id==="reductionForm"){
    const depth=form.elements.cutDepth;
    depth.setCustomValidity(values.cutDepth>=values.h?"La profondeur doit être inférieure à la hauteur entière.":"");
  }
  if(id==="joint"){
    const lever=form.elements.plateLever;
    const x=values.plateRow.startsWith("x");
    const available=x?(values.plateRow==="x0"?values.length-values.end:values.end+(values.cols-1)*values.a1):
      (values.width+(values.rows-1)*values.a2)/2;
    lever.setCustomValidity(values.plateMoment>0 && values.plateLever>available?
      "La résultante de compression doit se trouver dans la plaque, du côté opposé à la rangée tendue.":"");
  }
  const invalid=[...form.elements].find(el=>el.willValidate && !el.validity.valid);
  redraw=()=>{};
  if(invalid){
    $(output).innerHTML='<h3>Saisie à corriger</h3><p>'+esc(invalid.labels[0].textContent)+'. '+esc(invalid.validationMessage)+'</p>';
    return;
  }
  if((id==="beam" || id==="plateau") && values.material!=="custom" && !Object.hasOwn(tcbPanels,values.material) && values.factorMode==="auto"){
    const hasVariable=id==="beam"?values.loads.some(load=>load.kind==="Q" && load.value>0):values.q>0;
    const duration=hasVariable?Number(values.loadDuration):0;
    Object.assign(values,TimberCatalog.factors(values.material,Number(values.serviceClass),duration));
  }
  if(id==="beam" && values.material!=="custom"){
    values.catalog=TimberCatalog.design(values.material,values.kmod,values.gammaM);
    Object.assign(values,values.catalog);
  }
  show(values);
  for(const detail of $(output).querySelectorAll("details")){
    detail.open=openDetails.has(detail.dataset.detail);
    detail.addEventListener("toggle",()=>{
      if(!detail.isConnected)return;
      if(detail.open)openDetails.add(detail.dataset.detail);
      else openDetails.delete(detail.dataset.detail);
    });
  }
}

const pages={poutres:"beam",plateaux:"plateau",assemblages:"joint",stabilite:"stabilityForm",reduction:"reductionForm",outils:"sectionTool"};
function route(){
  const hash=location.hash.slice(1);
  const active=Object.hasOwn(pages,hash)?hash:"poutres";
  for(const id of Object.keys(pages))$(id).hidden=id!==active;
  for(const a of document.querySelectorAll("nav a")){
    if(a.hash==="#"+active)a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  }
  render(pages[active]);
}
enableFieldHelp();
for(const id of Object.keys(forms))makeForm(id);
window.addEventListener("hashchange",route);
window.addEventListener("resize",()=>redraw());
window.addEventListener("beforeprint",()=>redraw());
window.addEventListener("afterprint",()=>redraw());
for(const id of Object.values(pages)){
 const form=$(id),review=document.createElement("section");
 review.className="panel wood-report-review";
 review.innerHTML='<h2>Contrôle de plausibilité</h2><label class="report-review"><input type="checkbox" data-report-review> J’ai vérifié les données, les hypothèses et les résultats par un contrôle de plausibilité indépendant.</label><button type="button" hidden>Imprimer le rapport technique</button>';
 form.closest(".layout").after(review);
 const checkbox=review.querySelector("input"),print=review.querySelector("button");
 const versionHost=document.createElement('div');
 versionHost.innerHTML='<div data-calculation-versions></div>';
 form.before(versionHost);
 const studyKey='sottas-wood-v1-'+id,versionKey=studyKey+':versions';
 let version,previousRaw;
 const versionState=()=>{
  const raw=woodStudyStorage.getItem(studyKey);
  if(!version||previousRaw!==raw){
   previousRaw=raw;
   version={data:JSON.parse(raw||'{}'),calculationVersion:JSON.parse(woodStudyStorage.getItem(versionKey)||'null')};
  }
  return version;
 };
 import('../calculation-versions.mjs').then(({bindCalculationVersions})=>{
  bindCalculationVersions(versionHost,{read:versionState,refresh:()=>location.reload(),write:next=>{
   const prior=woodStudyStorage.getItem(studyKey);
   woodStudyStorage.setItem(studyKey,JSON.stringify(next.data));
   try{woodStudyStorage.setItem(versionKey,JSON.stringify(next.calculationVersion));}
   catch(error){if(prior==null)woodStudyStorage.removeItem(studyKey);else woodStudyStorage.setItem(studyKey,prior);throw error;}
   return true;
  }});
 });
 const reset=()=>{checkbox.checked=false;print.hidden=true;};
 checkbox.onchange=()=>{print.hidden=!checkbox.checked;};
 print.onclick=async()=>{
  if(!checkbox.checked)return;
  const record=versionState();
  if(!record.calculationVersion){window.print();return;}
  const {reportOpening,reportOpeningStyle,commonCoverStyle}=await import('../report-opening.mjs');
  if(!checkbox.checked)return;
  const opening=document.createElement('div');
  const project=window.parent.sottasActions?.reportProject()??{};
  opening.innerHTML=reportOpeningStyle+commonCoverStyle+reportOpening(project,'Atelier bois',record).front;
  document.body.prepend(opening);
  window.addEventListener('afterprint',()=>opening.remove(),{once:true});
  window.print();
 };
 form.addEventListener("input",reset);
 form.addEventListener("change",reset);
 form.addEventListener("click",event=>{if(event.target.closest('button')&&!event.target.closest('.help-button'))reset();});
}
route();
