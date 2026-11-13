function standardWindCalculation(){
  const t=WIND_TABLES[state.table],q0=['custom','alps1','alps2'].includes(state.qzone)?state.qcustom:+state.qzone,ch=profile(state.h,state.terrain),q=q0*ch,issues=[];
  if(![state.b,state.d,state.h,q0].every(x=>Number.isFinite(x)&&x>0))issues.push('Saisir des dimensions et une pression de référence strictement positives.');
  if(state.h>200)issues.push('Hauteur supérieure à 200 m : hors du domaine général de calcul.');
  if(state.special)issues.push('Les conditions particulières du site nécessitent une étude : calcul automatique suspendu.');
  if(!state.zoneOK)issues.push('Confirmer la valeur de référence de vent dans les données du site.');
  
  if(state.qzone==='alps1'&&(q0<1.1||q0>2.7)||state.qzone==='alps2'&&(q0<1.4||q0>3.3))issues.push('La pression doit appartenir à l’intervalle de la zone alpine sélectionnée.');
  const geometryWarnings=state.manual?[]:geometryIssues(state.table,state);
  let items;
  if(state.manual){
    items=Object.entries(state.manualCpMap).filter(([z,v])=>t.zones.includes(z)&&Number.isFinite(v)).map(([zone,ce])=>({zone,ce,ci:state.includeCpi===false?0:state.manualCi,case:'Coefficients spécifiques',local:/^[a-z]/.test(zone),angle:+state.angle,exteriorOnly:false}));
    if(state.directionMode==='all')issues.push('Le mode coefficients spécifiques représente une incidence : sélectionnez une direction ou revenez aux coefficients automatiques.');if(state.includeCpi!==false&&!Number.isFinite(state.manualCi)||!items.length)issues.push('Renseigner au moins un coefficient extérieur et le coefficient intérieur du cas.');
  }else{
    items=(state.directionMode==='all'?tableAngles(state.table):[+state.angle]).flatMap(angle=>selectedWindCases(state,angle));
    if(!items.length)issues.push('Sélectionner une incidence et une face d’ouverture définies par le tableau.');
  }
  return {t,q,issues,geometryWarnings,items};
}
function windSiteCard(){return `${card('01','Le site et son exposition','§ 6.2.1',`<div class="pad">${officialMapLink('vent')}<div class="fields">${field('qzone','Origine de qₚ₀','kN/m²',[
      ['custom','Valeur relevée sur la carte SIA / étude'],['.9','Zone générale · 0,9'],['1.1','Zone générale · 1,1'],['1.3','Zone générale · 1,3'],['2.4','Jura · crêtes et sommets · 2,4'],['alps1','Alpes · transition 1,1–2,7'],['alps2','Alpes · transition 1,4–3,3'],['3.3','Alpes · crêtes et sommets · 3,3']
    ])}${field('terrain','Catégorie de terrain','',[['II','II · Rive lacustre'],['IIa','IIa · Grande plaine'],['III','III · Localité, milieu rural'],['IV','IV · Zone urbaine étendue']])}${['custom','alps1','alps2'].includes(state.qzone)?field('qcustom','qₚ₀ relevé sur la carte / étude','kN/m²'):''}</div><p class="help">Le lien ouvre la carte officielle dans un autre onglet. Reportez sa valeur dans le champ qₚ₀ ; le site SIA ne transmet pas automatiquement votre sélection à ce calculateur.</p>${check('zoneOK','Valeur qₚ₀ vérifiée sur la carte SIA ou justifiée par une étude.')}${check('special','Site exceptionnel : sommet, arête, talus raide ou effets d’interférence.')}<p class="help">Hauteur minimale : 5 m (II–III), 10 m (IV). Au-delà de 30 m en IV : profil III.</p></div>`)}`;}
const SIA_MAPS = {
  vent: 'https://261.sia.ch/?lang=fr&layer=wind',
  neige: 'https://261.sia.ch/?lang=fr&layer=snow&lat=46.813219&lon=8.250732&z=8'
};
function officialMapLink(kind) {
  return `<a class="official-map" href="${esc(SIA_MAPS[kind])}" target="_blank" rel="noopener"><span>↗</span><div><b>Ouvrir la carte SIA ${kind==='vent'?'des pressions dynamiques':'de neige'}</b><small>${kind==='vent'?'Relever qₚ₀ en kN/m², puis le reporter ci-dessous.':'Relever l’altitude de référence h₀ ou la correction de zone.'}</small></div><span>261.sia.ch</span></a>`;
}
function diagram() {
  const t=WIND_TABLES[state.table];
  return `<div class="normative-figure"><button class="figure-zoom" data-figure="${state.table}" aria-label="Agrandir les vues 2D et 3D du tableau ${state.table}">${windVector(state.table)}</button><div class="figure-caption">DESSINS VECTORIELS · TABLEAU ${state.table}<br><span>${esc(t.name)}</span></div></div>`;
}
function geometryDescription(t) {
  const r=tableGeometry(state.table),g=t.geometry;
  if(g?.h1_over_d1) return `h₁/d₁ = ${fmt(g.h1_over_d1,3)} · h₁/h entre ${fmt(g.h1_over_h[0],2)} et ${fmt(g.h1_over_h[1],2)} · pente ${g.pitchRange[0]}° à ${g.pitchRange[1]}°`;
  const band=a=>a[0]===a[1]?fmt(a[0],3):fmt(a[0],3)+' à '+fmt(a[1],3);
  return r?`Géométrie du tableau : h/d = ${band(r.h_over_d)} · b/d = ${band(r.b_over_d)}${t.heightApprox?' · h = '+t.heightApprox+' m':''}${(t.pitch??t.roofPitchDegrees)!==undefined?' · pente '+(t.pitch??t.roofPitchDegrees)+'°':''}`:'';
}
function openingControls(t) {
  if (t.openStructure && !state.manual) {
    return `<div class="configuration-note"><b>Ouvertures définies par la géométrie du tableau</b><p>${String(state.table).startsWith('57')?'L’avant-toit est soumis aux pressions de ses faces supérieure et inférieure. Les coefficients des deux faces sont repris automatiquement.':t.pairedLabels&&state.table==='50'?'Les faces supérieures et inférieures de la tribune sont appariées selon le schéma.':'Les ouvertures de cette structure font partie de la configuration normative. Les pressions intérieures ou sous-face sont reprises surface par surface.'}</p></div>`;
  }
  return `${check('includeCpi','Considérer cₚᵢ (alg./rép. ou lié à l’ouverture choisie)')}${field('doorState','Situation des portes et fenêtres','',[
    ['closed','Fermées pendant la tempête · bâtiment fermé'],
    ['open','Ouverture maintenue ouverte pendant la tempête'],
    ['accidental','Ouverture accidentelle pendant la tempête']
  ])}<p class="help">${state.doorState==='closed'?'Le bâtiment est fermé, avec une perméabilité répartie. Les cₚᵢ « alg./rép. » sont appliqués si la case cₚᵢ est cochée.':state.doorState==='open'?'Une ouverture reste ouverte pendant l’événement de vent : choisissez la face prépondérante.':'La porte était prévue fermée, mais est ouverte dans le scénario accidentel étudié (§ 6.1.10). Dans ce calcul, elle est uniquement ouverte ; les états fermé et ouvert ne sont pas simultanés.'}</p>${state.doorState!=='closed'?`${field('opening','Cas d’ouverture à calculer','',[['dominant','Une face prépondérante'],['cases','Plusieurs faces · scénarios distincts']])}<div class="chips">${['A','B','C','D'].map(f=>`<button data-face="${f}" class="${state.faces.includes(f)?'selected':''}">Face ${f}</button>`).join('')}</div><p class="help">${state.opening==='cases'?'Chaque face est calculée séparément. Il ne s’agit pas d’ouvertures simultanées.':'La face choisie est celle repérée A, B, C ou D sur le schéma du tableau.'} Pour plusieurs ouvertures simultanées comparables, établir un bilan de débits spécifique.</p>`:''}`;
}
function tableSuggestions(){
 const choices=[['auto','Même famille que le tableau choisi'],['all','Toutes les configurations'],['flat','Toit plat'],['gable10','Deux pans 10°'],['gable30','Deux pans 30°'],['gable50','Deux pans 50°'],['mono','Un pan'],['asym','Toiture asymétrique'],['shed','Sheds'],['hip','Pans coupés / aération'],['open','Bâtiment ouvert'],['stand','Tribune'],['canopy','Marquise'],['overhang','Avant-toit']];
 const suggestions=nearbyWindTables(state);
 return `<div class="suggestions">${field('windFamily','Chercher des cas types proches','',choices)}<div class="suggestion-list">${suggestions.map(r=>`<button data-propose-table="${r.id}" class="suggestion">${windVector(r.id,true)}<span><b>Tableau ${r.id}</b><small>${esc(WIND_TABLES[r.id].name)}</small></span><em>${r.id===state.table?'Choisi':'Utiliser →'}</em></button>`).join('')}</div><p class="help">Classement par proximité des rapports h/d et b/d au sein de la famille choisie. Vérifiez aussi la forme, les ouvertures et la pente : ce classement ne vaut pas validation du cas type.</p></div>`;
}
function directionEnvelopeTable(rows=exportedRows){
 const envelope=windEnvelope(rows),value=r=>r?(r.exteriorOnly?r.pe:r.p):null;
 const cell=r=>r?`<b>${fmt(value(r))}</b><span class="case-label">φ = ${fmt(r.angle,r.angle%1?1:0)}° · ${esc(r.case)}</span>`:'—';
 return `<div class="tablewrap"><table><thead><tr><th>Surface</th><th>Pression max.<br>kN/m² / direction</th><th>Succion min.<br>kN/m² / direction</th><th>Cas le plus fort<br>en valeur absolue</th></tr></thead><tbody>${envelope.map(r=>`<tr><td>${r.zone}<span class="case-label">${r.exteriorOnly?'Extérieur seul':'Pression nette'}${r.worst.local?' · local':''}</span></td><td class="pos">${cell(r.pressure)}</td><td class="neg">${cell(r.suction)}</td><td>${cell(r.worst)}</td></tr>`).join('')}</tbody></table></div><p class="help pad">Chaque ligne est une enveloppe de cas distincts. Les maxima des différentes surfaces ne constituent pas un chargement global simultané.</p>`;
}
function wind() {
  const specialTable=specialWindTable(state.table);
  if(specialTable)return windSpecialView(specialTable);
  const t=WIND_TABLES[state.table],angles=tableAngles(state.table);
  return `<div class="grid"><div>
    ${windSiteCard()}
    ${card('02','La géométrie du bâtiment','ANNEXE C',`<div class="pad">${dimensions()}${tableSuggestions()}<div style="margin-top:18px">${field('table','Tableau des coefficients','',windTableChoices())}</div><p class="geometry-description">${geometryDescription(t)}</p>${t.geometry?.h1_over_d1?`<div class="fields three">${field('h1','Hauteur h₁','m')}${field('d1','Saillie d₁','m')}${field('windPitch','Pente de l’avant-toit','°')}</div>`:''}<p class="help">Chaque tableau reprend automatiquement ses surfaces, ses angles et ses coefficients. Les rapports peuvent différer : les écarts sont signalés sans bloquer le calcul. Aucune interpolation des coefficients n’est appliquée.</p><div class="actions">${(t.sourcePages||[t.page]).map(pg=>`<button class="secondary" data-source="${pg}">↗ Tableau redessiné · réf. p. ${pg}</button>`).join('')}</div><details class="advanced"><summary>Coefficients spécifiques justifiés</summary>${check('manual','Remplacer la lecture automatique par des coefficients spécifiques au projet.')}</details></div>`)}
    ${card('03','Incidence et ouvertures','§ 6.2.2',`<div class="pad">${field('directionMode','Directions à analyser','',[['single','Une direction choisie'],['all','Toutes les directions du tableau · enveloppe']])}<p class="help">${state.directionMode==='all'?'Chaque direction est calculée séparément. Le résultat retient la pression et la succion les plus défavorables par surface, avec leurs angles. Les directions ne sont pas additionnées.':'Seule l’incidence choisie ci-dessous est calculée.'}</p><div class="chips">${state.directionMode==='all'?'<span class="pill">Toutes les incidences tabulées</span>':angles.map(a=>`<button data-angle="${a}" class="${a==state.angle?'selected':''}">${fmt(a,a%1?1:0)}°${!t.rows.some(r=>r.angle===a)?' · local':''}</button>`).join('')}</div>${openingControls(t)}<div class="actions"><a class="secondary" href="#coefficient-source">↓ Voir les cases cₚₑ / cₚᵢ utilisées</a></div>${state.manual?`<div class="notice" style="margin-top:18px">Coefficients spécifiques pour φ = ${state.angle}°. Leur justification relève du projet.</div><div class="coeff">${t.zones.map(z=>`<label>cₚₑ ${z}<input type="number" step="any" data-cp-zone="${z}" value="${state.manualCpMap[z]??''}"></label>`).join('')}<label>cₚᵢ du cas<input type="number" step="any" id="manualCi" value="${state.manualCi??''}"></label></div><p class="help">Un seul cas avec pression intérieure commune. Les cellules vides ne sont pas calculées. Pour les faces supérieure et inférieure d’un auvent, utiliser la lecture automatique ou établir une étude spécifique.</p>`:openingInfluenceSummary(t)}</div>`)}
  </div><div>
    ${card('','Repérage des surfaces','TABLEAU '+state.table,diagram())}
    <div id="wind-results"></div>
    ${card('↗','Traçabilité du calcul','SIA 261:2020',`<div class="pad"><p class="help" style="margin:0">pₑ = cₚₑ qₚ ; pᵢ = cₚᵢ qₚ ; pₙₑₜ = (cₚₑ − cₚᵢ) qₚ. Pour les auvents et tribunes, les coefficients supérieur et inférieur sont soustraits selon les faces appariées du schéma.</p><div class="formula">qₚ = cₕ · qₚ₀ &nbsp; | &nbsp; cₕ = 1,6 [(z/zɡ)<sup>αᵣ</sup> + 0,375]²</div><p class="help">Les surfaces localisées se vérifient séparément des grandes surfaces. Les pics ĉₚₑ indiqués sur les planches et les forces globales avec leurs facteurs dynamiques font l’objet de vérifications distinctes.</p></div>`)}
  </div><div class="full" id="coefficient-source">${card('04','Tableau cₚₑ / cₚᵢ · cases utilisées','TABLEAU '+state.table,coefficientPreview(t))}</div></div>`;
}
function windSituation(){
  const t=WIND_TABLES[state.table];
  return t.openStructure&&!state.manual?'Configuration ouverte du tableau':state.doorState==='closed'?'Bâtiment fermé':state.doorState==='accidental'?'Ouverture accidentelle':'Ouverture maintenue ouverte';
}
function windProfileMarkup(headline=''){
 const p=windProfileDetails(state.h,state.terrain);
 return `<div class="profile-calculation">${headline?'<b>'+headline+'</b>':'<b>'+fmt(p.ch)+'</b>'}<div>cₕ = 1,6 [(z/zɡ)<sup>αᵣ</sup> + 0,375]²</div><div>= 1,6 [(${fmt(p.z,2)}/${fmt(p.zg,0)})<sup>${fmt(p.alpha,2)}</sup> + 0,375]² = <strong>${fmt(p.ch)}</strong></div><small>z = max(h ; ${p.zmin} m) = ${fmt(p.z,2)} m · zɡ = ${p.zg} m · αᵣ = ${fmt(p.alpha,2)}${p.effective!==state.terrain?' · profil III appliqué au-delà de 30 m en IV':''}</small></div>`;
}
function windMetricsMarkup(rows,showProfile=true){
 const groups=windGroupExtremes(rows),value=(r,label)=>`<div><small>${label}</small><b>${r?fmt(r.p):'—'} <small>kN/m²</small></b>${r?`<span class="metric-case">Zone ${r.zone} · φ ${fmt(r.angle,r.angle%1?1:0)}°</span>`:'<span class="metric-case">Aucun cas de ce signe / aucune surface correspondante</span>'}</div>`;
 return `<div class="metrics wind-primary-metrics">${showProfile?`<div><small>PROFIL cₕ · CALCUL COMPLET</small>${windProfileMarkup()}</div>`:''}${value(groups.facade.pressure,'PRESSION NETTE MAX. · FAÇADES')}${value(groups.facade.suction,'SUCCION NETTE MIN. · FAÇADES')}</div><div class="metrics wind-zone-metrics">${value(groups.o.suction,'SUCCION NETTE MIN. · ZONE o')}${value(groups.mn.suction,'SUCCION NETTE MIN. · ZONES m/n')}${value(groups.roof.pressure,'PRESSION NETTE MAX. · TOITURE')}${value(groups.roof.suction,'SUCCION NETTE MIN. · TOITURE')}</div>`;
}
function calcWind() {
  const out=$('wind-results');if(!out)return;
  exportedRows=[];
  if(specialWindTable(state.table)){out.innerHTML=specialWindResultMarkup(state.table);return;}
  const {t,q,issues,geometryWarnings,items}=standardWindCalculation();
  if(issues.length){out.innerHTML=card('','Résultats en attente','',`<div class="pad">${issues.map(s=>`<div class="notice">${esc(s)}</div>`).join('')}<p class="help">Les coefficients de l’incidence choisie sont visibles à gauche ; les pressions seront calculées après validation des hypothèses.</p></div>`);refreshActionReport();return;}
  exportedRows=items.map(r=>({...r,type:r.local?'Local':windSurfaceGroup(r)==='facade'?'Façade':'Toiture',pe:q*r.ce,pi:r.ci===null?null:q*r.ci,p:r.ci===null?null:windPressure(q,r.ce,r.ci)}));
  const net=exportedRows.map(r=>r.p).filter(Number.isFinite),min=net.length?Math.min(...net):null,max=net.length?Math.max(...net):null,paired=String(state.table).startsWith('57')||state.table==='50';
  const situation=windSituation();
  const notes=[];
  if(t.pressureCondition)notes.push('Ces coefficients de pression sont donnés '+t.pressureCondition+'. Les modèles de force avec neige sont distincts.');
  if(t.exteriorOnlyZones?.length)notes.push('Surfaces '+t.exteriorOnlyZones.join(', ')+' : pression extérieure seule ; aucune pression intérieure correspondante n’est tabulée.');
  if(t.expertGeometry)notes.push('Bâtiment élevé : le comportement dynamique doit être contrôlé séparément.');
  if(t.specialLocalCases)notes.push('Les cas locaux m (45°) et o (60°) sont distincts des grandes surfaces.');
  if(String(state.table).startsWith('57'))notes.push('Les pressions de sous-face sont des pressions extérieures, pas une pression intérieure de bâtiment.');
  const envelope=[...new Set(exportedRows.filter(r=>r.p!==null).map(r=>r.zone))].map(zone=>{const rows=exportedRows.filter(r=>r.zone===zone&&r.p!==null);return {zone,min:Math.min(...rows.map(r=>r.p)),max:Math.max(...rows.map(r=>r.p))}});
  out.innerHTML=geometryWarnings.map(w=>`<div class="notice">Écart au cas type : ${esc(w)} Le calcul utilise les coefficients du tableau ${state.table} sans les modifier.</div>`).join('')+`<section class="card"><div class="results-top"><div><div class="eyebrow">PRESSION DYNAMIQUE À LA HAUTEUR h</div><div class="big">${fmt(q)} <small>kN/m²</small></div></div><span class="tag">qₚ = cₕ × qₚ₀</span></div>${windMetricsMarkup(exportedRows)}<div class="tabletitle"><b>Pressions par surface</b><button id="csv">↓ CSV</button></div>${state.directionMode==='all'?directionEnvelopeTable():''}<div class="tablewrap" ${state.directionMode==='all'?'hidden':''}><table><thead><tr><th>Zone / cas</th><th>${paired?'c sup.':'cₚₑ'}</th><th>${paired?'c inf.':'cₚᵢ'}</th><th>${paired?'p sup.':'pₑ'}</th><th>${paired?'p inf.':'pᵢ'}</th><th>pₙₑₜ<br>kN/m²</th></tr></thead><tbody>${exportedRows.map(r=>`<tr><td>${r.zone}${r.pairedZone?' / '+r.pairedZone:''}<span class="case-label">${r.type} · ${r.case}</span></td><td>${fmt(r.ce,2)}</td><td>${r.ci===null?'—':fmt(r.ci,2)}</td><td>${fmt(r.pe)}</td><td>${r.pi===null?'—':fmt(r.pi)}</td><td class="${r.p<0?'neg':'pos'}"><b>${r.p===null?'—':fmt(r.p)}</b></td></tr>`).join('')}</tbody></table></div><div class="legend"><span>+ pression vers la paroi</span><span>− succion hors de la paroi</span></div><div class="pad" style="padding-top:0"><p class="help">Tableau ${state.table} · ${state.directionMode==='all'?'Toutes les incidences tabulées':'φ = '+fmt(state.angle,+state.angle%1?1:0)+'°'} · Terrain ${state.terrain} · ${situation} · ${state.manual?'Coefficients spécifiques':'Coefficients repris automatiquement'}.</p>${notes.map(n=>`<p class="help">${n}</p>`).join('')}</div>${openingImpactTable(t,q)}${state.directionMode!=='all'&&exportedRows.length>envelope.length&&envelope.length?`<details class="envelope"><summary>Enveloppe des cas par surface · cette incidence</summary><table><thead><tr><th>Surface</th><th>pₙₑₜ min.</th><th>pₙₑₜ max.</th></tr></thead><tbody>${envelope.map(r=>`<tr><td>${r.zone}</td><td>${fmt(r.min)}</td><td>${fmt(r.max)}</td></tr>`).join('')}</tbody></table></details>`:''}</section>`;
  $('csv').onclick=exportCSV;refreshActionReport();
}
