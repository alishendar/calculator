function specialWindTable(id){
 return windReferenceTables.find(table=>String(table.number)===String(id));
}

function windTableChoices(){
 return [...TABLE_IDS.map(id=>[id,id+' · '+WIND_TABLES[id].name]),
  ...windReferenceTables.map(({number,title})=>[String(number),number+' · '+title])];
}

function specialWindInput(id){
 return state.specialWind?.[id]??{};
}

const windProfiles71=[
 ['Cornière · 0,5h × h',2,[[1.9,.95],[1.8,.8],[2,1.7],[-1.8,-.1],[-2,.1]]],
 ['Cornière égale · h × h',3,[[1.8,1.8],[2.1,1.8],[-1.9,-1],[-2,.3],[-1.4,-1.4]]],
 ['Croix · h × h',4,[[1.75,.1],[.85,.85],[.1,1.75],[-.75,.75],[-1.75,-.1]]],
 ['Té · 0,45h × h',5,[[1.6,0],[1.5,-.1],[-.95,.7],[-.5,1.05],[-1.5,0]]],
 ['Section asymétrique · 1,1h × h',6,[[2,0],[1.2,.9],[-1.6,2.15],[-1.1,2.4],[-1.7,[2.1,-2.1]]]],
 ['U · 0,43h × h',7,[[2.05,0],[1.85,.6],[0,.6],[-1.6,.4],[-1.8,0]]],
 ['Profilé large · 1,6h × h',8,[[1.4,0],[1.2,1.6],[0,2.2]]],
 ['I étroit · 0,48h × h',9,[[2.05,0],[1.95,.6],[[.5,-.5],.9]]],
 ['I large · h × h',10,[[1.6,0],[1.5,1.5],[0,1.9]]],
 ['Rectangle mince · 0,1h × h',11,[[2,0],[1.8,.1],[0,.1]]],
 ['Rectangle · 0,5h × h',12,[[2.1,0],[1.4,.7],[0,.75]]],
 ['Carré · h × h',13,[[2,0],[1.55,1.55],[0,2]]]
];

function windProfile71Input(){
 const input=specialWindInput(71);
 return windProfiles71[Number(input.profileIndex)]??windProfiles71[0];
}
function windProfile71Controls(){
 const input=specialWindInput(71),[name,shape,coefficients]=windProfile71Input();
 const select=(key,title,choices,value)=>`<label class="field">${title}<select data-special-wind="${key}">${choices.map(([key,label])=>`<option value="${key}" ${String(key)===String(value)?'selected':''}>${label}</option>`).join('')}</select></label>`;
 const length=(key,title)=>`<label class="field">${title}<input type="number" min="0" step="any" data-special-wind="${key}" value="${Number.isFinite(input[key])?input[key]:''}"></label>`;
 const projected=shape===2||shape===8;
 const angle=Number(input.profileAngle);
 return `<div class="fields">
 ${field('h','Hauteur de référence z','m')}
 ${select('profileIndex','Profilé',windProfiles71.map(([title],i)=>[i,title]),input.profileIndex??0)}
 ${select('profileAngle','Incidence φ',coefficients.map((_,i)=>[i*45,i*45+'°']),coefficients[angle/45]?angle:0)}
 ${length('profileHeight','Hauteur h (m)')}${length('profileLength','Longueur l (m)')}
 ${projected?length('projectedHeight','Hauteur projetée hφ pour l’élancement (m)'):''}
 </div><p class="help">Section choisie : ${name}. La surface de référence est h × l. Le facteur d’élancement utilise ${projected?'l/hφ':'l/h'}.</p>
 <svg viewBox="0 0 40 40" width="64" height="64" role="img" aria-label="${esc(name)}"><path fill="currentColor" fill-rule="evenodd" d="${windProfileShapes[shape]}"/></svg>`;
}

function windProfile71Result(q){
 const input=specialWindInput(71),[name,shape,coefficients]=windProfile71Input();
 const angle=Number(input.profileAngle), row=coefficients[angle/45]??coefficients[0];
 const h=input.profileHeight,l=input.profileLength;
 const projected=shape===2||shape===8;
 const effective=projected?input.projectedHeight:h;
 const valid=[h,l,effective].every(x=>Number.isFinite(x)&&x>0);
 const ratio=valid?l/effective:null;
 const thresholds=[5,10,20,35,50,100];
 const reductions=[.6,.65,.75,.85,.9,.95];
 const next=valid?thresholds.findIndex(x=>ratio<=x):-1;
 const reduction=next===-1||ratio<5?1:reductions[next];
 const n=x=>fmt(x,3);
 const alternatives=row.flatMap((value,i)=>[value].flat().map(c=>`<tr><th scope="row">Q${i+1}</th><td>${n(c)}</td><td>${valid?n(c*reduction):'—'}</td><td>${valid?n(q*c*reduction*h*l):'—'}</td></tr>`));
 const note=!valid?'Compléter les dimensions pour calculer les forces.':ratio<5?'Élancement inférieur à 5 : hors des valeurs tabulées. Le calcul est affiché sans réduction (cᵣₑd = 1). Vérifier l’applicabilité du cas.':'Entre deux valeurs tabulées, le facteur immédiatement supérieur est retenu par prudence.';
 return `<p>${name} · φ = ${coefficients[angle/45]?angle:0}°</p>
 ${valid?`<p>qₚ = ${n(q)} kN/m² · Aᵣₑ𝒻 = ${n(h*l)} m² · élancement = ${n(ratio)}${' · cᵣₑd = '+n(reduction)}</p>`:''}
 <p class="help">${note}</p><div class="tablewrap"><table><thead><tr><th>Composante</th><th>cᶠ</th><th>cᶠ × cᵣₑd</th><th>Force (kN)</th></tr></thead><tbody>${alternatives.join('')}</tbody></table></div>`;
}


function windPanelAngles(input){
 const between=(input.configuration??'between')==='between';
 return between?[0]:input.panelAngle==='all'?[0,45]:input.panelAngle==='45'?[45]:[0];
}

function windPanelIncidence(input){
 if((input.configuration??'between')==='between')return '<p class="help">Incidence φ : 0° uniquement pour une paroi entre retours.</p>';
 return '<label class="field">Incidence φ<select data-special-wind="panelAngle">'+[['0','0°'],['45','45°'],['all','Toutes les incidences · 0° et 45°']].map(([value,label])=>'<option value="'+value+'" '+((input.panelAngle??'0')===value?'selected':'')+'>'+label+'</option>').join('')+'</select></label>';
}

function automaticWindControls(id){
 if(id===71)return windProfile71Controls();
 if(id!==69&&id!==70)return '';
 const input=specialWindInput(id);
 const options=id===70?[['distributed','Ouvertures réparties'],...['A','B','C','D'].map(face=>[face,'Ouverture dominante · face '+face])]:
 [['between','Paroi allongée entre retours'],['free','Paroi allongée libre'],['square','Panneau carré']];
 const select=`<label class="field">${id===70?'Ouvertures':'Configuration'}<select data-special-wind="configuration">${options.map(([value,label],i)=>`<option value="${value}" ${(input.configuration??options[0][0])===value?'selected':''}>${label}</option>`).join('')}</select></label>`;
 const length=(key,label)=>`<label class="field">${label}<input data-special-wind="${key}" type="number" step="any" min="0" value="${Number.isFinite(input[key])?input[key]:''}"></label>`;
 return `<div class="fields">${field('h','Hauteur du point le plus haut au-dessus du sol z','m')}${length('b','Longueur b (m)')}${length('height','Hauteur de section h (m)')}${id===70?length('d','Profondeur d (m)'):length('clearance','Garde au sol h₁ (m)')}${select}${id===69?windPanelIncidence(input):'<p class="help">Incidence φ : 0° (tableau 70).</p>'}</div><p class="help">${id===70?'Cas tabulé à φ = 0° pour h:b:d = 1:10:1.':'Le tableau comporte six cas : trois géométries, chacune au sol (cas 4 à 6) ou avec une garde au sol h₁ ≥ h/4 (cas 1 à 3). Entre ces deux limites, le calcul affiche les deux cas sans interpolation.'}</p>`;
}

function automaticWindOutput(id,q){
 const {b,height:h,d,clearance,configuration}=specialWindInput(id);
 const positive=value=>Number.isFinite(value)&&value>0;
 const ratioMatch=(value,target)=>Math.abs(value-target)<=target*.001;
 if(!positive(b)||!positive(h)||(id===70?!positive(d):!Number.isFinite(clearance)||clearance<0))return '<p class="notice">Compléter les dimensions de l’ouvrage.</p>';
 const table=(head,rows)=>`<div class="tablewrap"><table><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 const n=x=>fmt(x,3);
 if(id===70){
  const warning=!ratioMatch(b/h,10)||!ratioMatch(d/h,1)?'<p class="notice">Écart aux proportions tabulées h:b:d = 1:10:1. Les résultats appliquent les coefficients du tableau aux dimensions saisies. Vérifier leur applicabilité au projet.</p>':'';
  const ci=({distributed:-.7,A:.8,B:-.9,C:-1.4,D:-1.4})[configuration??'distributed'];
  const pressures=[.8,-.9,-1.4,-1.4].map((ce,i)=>['ABCD'[i],n(ce),n(ci),n(q*(ce-ci))]);
  return warning+table(['Zone','cₚₑ','cₚᵢ','p net (kN/m²)'],pressures)+
   `<p>Pic extérieur local ĉₚₑ = −2,00 · p extérieur = ${n(-2*q)} kN/m²</p>`+
   table(['Composante','Coefficient','Aᵣₑ𝒻 (m²)','Force caractéristique (kN)'],[['Q₁','1,70',n(b*h),n(1.7*q*b*h)],['Q₃','0',n(d*b),n(0)],['Frottement','0',n(d*b),n(0)]]);
 }
 const group=['between','free','square'].indexOf(configuration??'between');
 if(group<0)return '<p class="notice">Choisir une configuration du tableau 69.</p>';
 const outsideRatio=group===2?!ratioMatch(b/h,1):b/h<10;
 const ratioNotice=outsideRatio?'<p class="notice">Rapport b/h = '+n(b/h)+' hors du cas tabulé ('+(group===2?'b/h = 1':'b/h ≥ 10')+'). Les résultats ci-dessous appliquent les coefficients du cas choisi à la géométrie saisie. Vérifier leur applicabilité au projet.</p>':'';
 const rows=[];
 for(const raised of [true,false]){
  if(raised&&clearance===0||!raised&&clearance>=h/4)continue;
  const coefficients=raised?[[2,null],[1.3,1.6],[1.15,1.6]][group]:[[1.2,null],[1.2,1.5],[1.1,1.5]][group];
  coefficients.forEach((cf,i)=>{
   if(cf===null||!windPanelAngles(specialWindInput(69)).includes(i*45))return;
   rows.push(['Cas '+(group+1+(raised?0:3))+' · '+(raised?'h₁ ≥ h/4':'h₁ = 0'),i?'45°':'0°',n(cf),n(raised?0:.1*h),n(i?(group===1?.2:.1)*b:0),n(q*cf*b*h)]);
  });
 }
 return ratioNotice+`<p>Aᵣₑ𝒻 = b × h = ${n(b*h)} m²</p>`+table(['Cas','φ','cᶠ₁','eᵥ (m)','eₕ (m)','Q₁ (kN)'],rows)+(clearance>0&&clearance<h/4?'<p class="help">Retenir le cas qui produit l’effet le plus défavorable, en tenant compte de la force et des excentricités.</p>':'');
}


function specialWindResult(id){
 const input=specialWindInput(id);
 const q0=['custom','alps1','alps2'].includes(state.qzone)?state.qcustom:Number(state.qzone);
 if(!state.zoneOK||state.special||![state.h,q0].every(x=>Number.isFinite(x)&&x>0)||state.h>200)return null;
 if((state.qzone==='alps1'&&(q0<1.1||q0>2.7))||(state.qzone==='alps2'&&(q0<1.4||q0>3.3)))return null;
 const q=q0*profile(state.h,state.terrain);
 if([69,70,71].includes(Number(id)))return {q};
 if(!Number.isFinite(input.coefficient))return null;
 if(input.kind==='pressure')return {q,value:q*input.coefficient,unit:'kN/m²'};
 if(input.kind!=='force'||!Number.isFinite(input.area)||input.area<=0)return null;
 return {q,value:q*input.coefficient*input.area,unit:'kN'};
}

function windSpecialControls(table){
 const {number,title}=table;
 const input=specialWindInput(number);
 if([69,70,71].includes(number))return `<div class="pad">${automaticWindControls(number)}<button class="secondary" data-source="${table.page}">Ouvrir la planche redessinée</button> <a class="secondary" href="#coefficient-source">Voir les coefficients utilisés</a></div>`;
 return `<div class="pad"><p>${esc(title)}</p>
 <div class="fields">
 ${field('h','Hauteur de référence du vent z','m')}
 <label class="field">Action à calculer<select data-special-wind="kind">
 <option value="">Choisir</option>
 <option value="force" ${input.kind==='force'?'selected':''}>Force globale · coefficient de force</option>
 <option value="pressure" ${input.kind==='pressure'?'selected':''}>Pression sur une surface · coefficient de pression</option>
 </select></label>
 <label class="field">Coefficient du cas retenu<input data-special-wind="coefficient" type="number" step="any" value="${Number.isFinite(input.coefficient)?input.coefficient:''}"></label>
 <label class="field" ${input.kind==='force'?'':'hidden'}>Surface de référence Aᵣₑ𝒻 (m²)<input data-special-wind="area" type="number" min="0" step="any" value="${Number.isFinite(input.area)?input.area:''}"></label>
 </div>
 <p class="help">Sélectionner la valeur dans la planche ou saisir le coefficient. Vérifier que la colonne correspond à l’action et au cas géométrique retenus. Pour une force, saisir la surface indiquée dans cette même colonne. Appliquer au préalable les corrections requises pour le cas retenu.</p>
 <div class="actions"><button class="secondary" data-source="${table.page}">Ouvrir la planche redessinée</button></div></div>`;
}

function specialWindResultMarkup(id){
 const result=specialWindResult(id);
 if(!result&&([69,70,71].includes(Number(id))))return '<div class="pad"><p class="notice">Vérifier la pression de référence du site et la hauteur z. Pour un site exceptionnel, utiliser une étude spécifique.</p></div>';
 if(!result)return '<div class="pad"><p class="notice">Vérifier la pression de référence du site, puis renseigner la hauteur, le type d’action et le coefficient. Pour une force, renseigner aussi la surface de référence.</p></div>';
 if([69,70,71].includes(Number(id)))return `<div class="pad"><p>qₚ = ${fmt(result.q,3)} kN/m²</p>${Number(id)===71?windProfile71Result(result.q):automaticWindOutput(Number(id),result.q)}</div>`;
 const input=specialWindInput(id);
 return `<div class="pad"><p>qₚ = ${fmt(result.q,3)} kN/m²</p><p class="formula">${input.kind==='force'?'Fₖ = qₚ × c × Aᵣₑ𝒻':'pₖ = qₚ × c'} = ${fmt(result.q,3)} × ${fmt(input.coefficient,3)}${input.kind==='force'?' × '+fmt(input.area,3):''} = <strong>${fmt(result.value,3)} ${result.unit}</strong></p><p class="help">Action caractéristique du cas saisi. Les combinaisons et vérifications dynamiques se traitent selon le projet.</p></div>`;
}

function bindSpecialWind(){
 document.querySelectorAll('[data-wind-source-cell]').forEach(button=>button.onclick=()=>{
  const {windSourceCell,windSourceValue}=button.dataset;
  const input=specialWindInput(state.table);
  state.specialWind={...state.specialWind,[state.table]:{...input,coefficient:Number(windSourceValue),sourceCell:windSourceCell}};
  render();
  document.querySelector('[data-wind-source-cell="'+windSourceCell+'"]')?.focus({preventScroll:true});
 });
 document.querySelectorAll('[data-special-wind]').forEach(el=>{
  const key=el.dataset.specialWind;
  el.onchange=()=>{
   const value=el.type==='number'?(Number.isFinite(el.valueAsNumber)?el.valueAsNumber:null):el.value;
   state.specialWind={...state.specialWind,[state.table]:{...specialWindInput(state.table),[key]:value,...(key==='coefficient'?{sourceCell:null}:{})}};
   render();
  };
 });
}

function specialWindReport(table){
 return actionSheet('Vent',1,'Tableau '+table.number+' · '+table.title,
  windSpecialSheet(table.number)+specialWindResultMarkup(table.number));
}

function windSpecialView(table){
 return `<div class="grid"><div>${windSiteCard()}
 ${card('02','Géométrie et tableau de calcul','ANNEXE C',`<div class="pad">${field('table','Tableau des coefficients','',windTableChoices())}</div>${windSpecialControls(table)}`)}
 </div><div>${card('','Repérage de la géométrie','TABLEAU '+table.number,windSpecialSheet(table.number))}
 ${card('','Résultat caractéristique','SIA 261:2020','<div id="wind-results"></div>')}</div>
 <div class="full" id="coefficient-source">${card('','Coefficients du tableau sélectionné','TABLEAU '+table.number,`<div class="pad">${windSelectedReference(table.number)}</div>`)}</div></div>`;
}

