// Three explicit A4 sheets per action, independent of the interactive input layout.
function reportFields(entries){return `<dl class="report-fields">${entries.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v??'—')}</dd></div>`).join('')}</dl>`}
function actionSheet(kind,n,title,body){const heading=state.tab==='summary'&&typeof loadChapter==='function'?loadChapter(kind):kind;return `<section class="print-sheet" data-report-page="${n}"><div class="print-sheet-content"><header class="action-report-header"><div><h1>${esc(heading)} · ${title}</h1></div><span>${new Date().toLocaleDateString('fr-CH')}<br>${n} / 3</span></header>${n===1&&typeof reportProjectIdentity==='function'?reportProjectIdentity():''}${body}</div><div class="action-report-footer">SIA 261:2020 · ${esc(state.building)} · utilisation ${esc(state.usage)} · ${kind} · ${n} / 3</div></section>`}
function reportList(lines){return `<ul class="report-notes-list">${lines.filter(Boolean).map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`}
function windPressurePrintTable(){
 if(state.directionMode!=='all')return `<table class="wind-pressure-print"><thead><tr><th>Surface</th><th>cₚₑ</th><th>cₚᵢ</th><th>p net<br>kN/m²</th></tr></thead><tbody>${[...new Set(exportedRows.map(r=>r.zone))].map(zone=>{const rows=exportedRows.filter(r=>r.zone===zone),lines=prop=>rows.map(r=>prop==='p'?r.p===null?'—':fmt(r.p):r[prop]===null?'—':fmt(r[prop],2)).join('<br>');return `<tr><td>${zone}<small>${rows[0].angle}°${rows.length>1?' · '+rows.length+' cas':''}</small></td><td>${lines('ce')}</td><td>${lines('ci')}</td><td>${lines('p')}</td></tr>`}).join('')}</tbody></table>`;
 const value=r=>r?(r.exteriorOnly?r.pe:r.p):null,cell=r=>r?`<b>${fmt(value(r))}</b> · ${fmt(r.angle,r.angle%1?1:0)}°<small>cₑ ${fmt(r.ce,2)} / cᵢ ${r.ci===null?'—':fmt(r.ci,2)}${r.case.includes('Ouverture face')?' · ouv. '+r.case.match(/Ouverture face ([ABCD])/)?.[1]:''}</small>`:'—';
 return `<table class="wind-pressure-print"><thead><tr><th>Surface</th><th>Pression max.<br>kN/m² · φ</th><th>Succion min.<br>kN/m² · φ</th></tr></thead><tbody>${windEnvelope(exportedRows).map(e=>`<tr><td>${e.zone}${e.worst.local?'<small>locale</small>':''}${e.exteriorOnly?'<small>ext. seul</small>':''}</td><td>${cell(e.pressure)}</td><td>${cell(e.suction)}</td></tr>`).join('')}</tbody></table>`;
}
function windInteriorPrintTable(t,q){
 const range=values=>{const lo=Math.min(...values),hi=Math.max(...values);return Math.abs(hi-lo)<1e-10?fmt(lo):fmt(lo)+' / '+fmt(hi)},open=state.doorState!=='closed'&&!t.openStructure&&!state.manual;
 return `<h2>Influence ${t.openStructure?'de la sous-face / pression intérieure':'de la pression intérieure'}</h2><p>${open?'Comparaison fermé / ouvert au même angle et cₚₑ.':'Comparaison à la pression extérieure seule, cₚᵢ = 0.'} Cas le plus fort en valeur absolue par surface. kN/m².</p><table><thead><tr><th>Surface · φ</th><th>${open?'p net fermé':'p ext.'}</th><th>p net</th><th>Δp</th></tr></thead><tbody>${windEnvelope(exportedRows).map(e=>{const r=e.worst;if(r.ci===null)return `<tr><td>${r.zone} · ${r.angle}°</td><td>${fmt(r.pe)}</td><td>—</td><td>—</td></tr>`;const source=t.rows.find(row=>row.angle===r.angle),cis=open&&state.includeCpi!==false?(source?.internal?.distributed||[0]):[0],reference=cis.map(ci=>q*(r.ce-ci));return `<tr><td>${r.zone} · ${fmt(r.angle,r.angle%1?1:0)}°</td><td>${range(reference)}</td><td>${fmt(r.p)}</td><td>${range(reference.map(p=>r.p-p))}</td></tr>`}).join('')}</tbody></table><p>Δp = p net appliqué − référence. Sans cₚᵢ : Δp = 0. Les cas locaux restent distincts.</p>`;
}
function windPrintReport(){
 const specialTable=specialWindTable(state.table);
 if(specialTable)return specialWindReport(specialTable);
 const t=WIND_TABLES[state.table],q0=['custom','alps1','alps2'].includes(state.qzone)?state.qcustom:+state.qzone,q=q0*profile(state.h,state.terrain),p=windProfileDetails(state.h,state.terrain),warnings=geometryIssues(state.table,state),valid=exportedRows.length>0;
 const entries=[['Bâtiment',state.building],['Utilisation',state.usage+' · '+USES[state.usage][0]],['Largeur b',atelierLength(state.b,3)],['Profondeur d',atelierLength(state.d,3)],['Hauteur h',atelierLength(state.h,3)],['Rapports de dimensions','h/d = '+fmt(state.h/state.d,3)+' · b/d = '+fmt(state.b/state.d,3)],['Terrain',state.terrain+(p.effective!==state.terrain?' → profil '+p.effective:'')],['Pression de référence qₚ₀',fmt(q0)+' kN/m²'],['Origine de qₚ₀',state.qzone==='custom'?'Carte SIA / étude · valeur saisie':state.qzone],['Vérification de qₚ₀',state.zoneOK?'Confirmée':'À confirmer'],['Tableau choisi',state.table+' · '+t.name],['Directions',state.directionMode==='all'?'Toutes les incidences tabulées':fmt(state.angle,+state.angle%1?1:0)+'°'],['Situation des ouvertures',windSituation()],['Face(s) d’ouverture',state.doorState==='closed'?'Perméabilité répartie':state.faces.join(' / ')],['cₚᵢ',state.includeCpi!==false||t.openStructure?'Appliqué':'Non considéré · cₚᵢ = 0'],['Coefficients',state.manual?'Spécifiques au projet':'Tableau intégré'],['Site exceptionnel',state.special?'Oui · étude requise':'Non signalé']];
 if(t.geometry?.h1_over_d1)entries.push(['Avant-toit','h₁ '+fmt(state.h1,3)+' m · d₁ '+fmt(state.d1,3)+' m · pente '+fmt(state.windPitch,1)+'°']);
 const first=actionSheet('Vent',1,'Données d’entrée',reportFields(entries)+`<h2>Profil de pression dynamique</h2><div class="report-formula">${windProfileMarkup('q<sub>k</sub> = '+fmt(q)+' kN/m²')}<p>qₚ = cₕ qₚ₀ = ${fmt(p.ch)} × ${fmt(q0)} = <b>${fmt(q)} kN/m²</b></p></div><p>Carte de référence : <a href="${SIA_MAPS.vent}">${SIA_MAPS.vent}</a></p>`+reportList([...warnings.map(w=>'Écart au cas type : '+w+' Coefficients conservés sans interpolation.'),state.doorState==='accidental'?'Ouverture accidentelle : combinaison à définir selon SIA 260 ; aucun multiplicateur climatique supplémentaire.':'',...(!valid?['Calcul incomplet : vérifier les données et confirmations du site.']:[])])+ (state.manual?`<h2>Coefficients spécifiques</h2><p>${Object.entries(state.manualCpMap).filter(([,v])=>Number.isFinite(v)).map(([z,v])=>z+' : cₚₑ '+fmt(v,2)).join(' · ')} · cₚᵢ ${fmt(state.manualCi,2)}</p>`:''));
 const second=actionSheet('Vent',2,'Repérage et coefficients',`<figure class="wind-report-figure">${windVector(state.table)}<figcaption>Tableau ${state.table} · ${esc(t.name)}</figcaption></figure><div class="print-coefficients">${coefficientPreview(t,true)}</div>`);
 const third=actionSheet('Vent',3,'Pressions par surface',valid?`<div class="print-wind-summary">${windMetricsMarkup(exportedRows)}</div><div class="wind-results-columns ${windEnvelope(exportedRows).length>18?'dense':''}"><div><h2>Pressions par surface</h2>${windPressurePrintTable()}<p>+ pression vers la paroi ; − succion. Les lignes superposées dans une cellule se correspondent et forment des cas distincts. En enveloppe, chaque extrême conserve son angle et ses coefficients. Les cas ne sont pas simultanés.</p></div><div>${windInteriorPrintTable(t,q)}</div></div>`:'<p class="notice error">Résultats indisponibles : compléter les données et les confirmations en page 1.</p>');
 return `<article class="action-report wind-action-report">${first}${second}${third}</article>`;
}
function snowCoefficientCalculation(model){
 const markers=snowGraphMarkers(state),selected=model.cases.find(c=>c.id===state.snowCase)||model.cases[0];
 return `<div class="report-formula">μ₁(α) = 0,8 pour α ≤ 30° ; μ₁ = 0,8 (60° − α) / 30° pour 30° &lt; α &lt; 60° ; μ₁ = 0 pour α ≥ 60°.<br>${state.snowObstruct?'Glissement empêché : μ₁ appliqué = 0,8. Le trait rouge lit la courbe libre ; le coefficient appliqué est distingué.':'Glissement libre : application du coefficient de pente.'}</div><table><thead><tr><th>Versant / lecture</th><th>Pente α</th><th>Calcul</th><th>μ lu</th><th>μ pente retenu</th></tr></thead><tbody>${markers.map(m=>`<tr><td>${esc(m.label)}</td><td>${fmt(m.angle,1)}°</td><td>${m.kind==='mu2'?'min(1,6 ; 0,8 + 0,8 α/30)':m.angle<=30?'0,8':m.angle<60?'0,8 × (60 − '+fmt(m.angle,1)+') / 30':'0'}</td><td>${fmt(m.mu,2)}</td><td>${fmt(m.appliedMu,2)}</td></tr>`).join('')}</tbody></table><p>Lecture de pente avant majoration de dimensions et distribution de charge. Coefficients finaux du cas affiché :</p><table><thead><tr><th>Zone</th><th>μ début</th><th>μ fin</th></tr></thead><tbody>${(selected?.zones||[]).map(z=>`<tr><td>${esc(z.name)}</td><td>${fmt(z.muStart,2)}</td><td>${fmt(z.muEnd,2)}</td></tr>`).join('')}</tbody></table>${state.roof==='multi'?'<p>Noue : μ₂m = min(1,6 ; 0,8 + 0,8 αm/30), αm = (α₁ + α₂)/2. Pic total du cas de noue.</p>':''}${state.roof==='stepped'?`<p>Décrochement : ℓs = 2 Δh = ${fmt(2*state.stepDrop,2)} m. Pic total sur toit bas : 2 × μ de base ; décroissance triangulaire tronquée à la profondeur réelle D.</p>`:''}${state.roof==='custom'?`<p>Distribution du projet : μ base = ${fmt(state.mu,2)}, μ pic = ${fmt(state.snowPeak,2)}, bande = ${fmt(state.snowDriftLength,2)} m.</p>`:''}${selected?.zones.some(z=>z.dimensionFactor>1)?`<p>Grandes dimensions, figure 4 : μ = min[1 ; 0,8 + 0,04 (max(L,D) − 20)] = ${fmt(selected.zones.find(z=>z.dimensionFactor>1).muStart,2)}.</p>`:''}`;
}
function snowPrintReport(){
 const m=snowModel(state),c=m.cases.find(c=>c.id===state.snowCase)||m.cases[0],names={flat:'Toiture plate',single:'Un pan',two:'Deux pans',multi:'Deux modules voisins / noue',stepped:'Toiture étagée',custom:'Accumulation définie au projet'},entries=[['Bâtiment',state.building],['Utilisation',state.usage+' · '+USES[state.usage][0]],['Altitude géographique',atelierLength(state.altitude,0)],['Source de h₀',state.snowInput==='reference'?'Altitude de référence directement relevée':'Altitude du site + correction de zone'],['Correction de zone',state.snowInput==='reference'?'—':atelierLength(+state.correction,0)],['Altitude de référence h₀',atelierLength(m.h0,0)],['Exposition Cₑ',fmt(+state.exposure,2)],['Coefficient thermique Cₜ','1,00'],['Carte vérifiée',state.snowMapOK?'Confirmée':'À confirmer'],['Toiture',names[state.roof]],['Longueur L',atelierLength(state.snowLength,3)],['Glissement',state.snowObstruct?'Empêché':'Libre'],['Effets particuliers',state.snowSpecial?'Signalés · examen complémentaire':'Non signalés']];
 if(['flat','stepped','custom'].includes(state.roof))entries.push(['Profondeur D',fmt(state.snowDepth,3)+' m']);if(['single','two','multi','stepped'].includes(state.roof))entries.push(['Projection r₁ / pente α₁',fmt(state.snowRun1,3)+' m / '+fmt(state.pitch,1)+'°']);if(['two','multi'].includes(state.roof))entries.push(['Projection r₂ / pente α₂',fmt(state.snowRun2,3)+' m / '+fmt(state.pitch2,1)+'°']);if(state.roof==='stepped')entries.push(['Décrochement Δh',fmt(state.stepDrop,3)+' m'],['Toit supérieur',state.upperRoof==='flat'?'Plat':'En pente']);
 const first=actionSheet('Neige',1,'Données d’entrée',reportFields(entries)+`<h2>Charge climatique au sol</h2><div class="report-formula">sₖ = max[0,9 ; 0,4 (1 + (h₀/350)²)]<br>= max[0,9 ; 0,4 (1 + (${fmt(m.h0,0)}/350)²)] = <b>${fmt(m.sk)} kN/m²</b><br>qₖ = μ Cₑ Cₜ sₖ ; charges rapportées à la projection horizontale de la toiture.</div><p>Carte de référence : <a href="${SIA_MAPS.neige}">261.sia.ch · neige</a></p>`+reportList([...m.issues,...m.warnings]));
 const second=actionSheet('Neige',2,'Repérage et coefficient μ',`<div class="snow-report-diagrams"><div><h2>Repérage de la toiture</h2>${snowDiagram()}</div><div><h2>Lecture du coefficient</h2>${snowCoefficientChart()}</div></div><h2>Calcul du coefficient de forme</h2>${snowCoefficientCalculation(m)}`);
 const third=actionSheet('Neige',3,'Charges sur toiture',m.issues.length?reportList(m.issues):`<div class="report-result-hero"><small>qₖ,max · cas affiché : ${esc(c.name)}</small><b>${fmt(c.max)} kN/m²</b><span>sₖ = ${fmt(m.sk)} kN/m² · Cₑ = ${fmt(+state.exposure,2)} · Cₜ = 1,00</span></div><h2>Résultats de tous les cas distincts</h2><table><thead><tr><th>Cas / zone</th><th>Projection<br>L × largeur (m)</th><th>μ début → fin</th><th>qₖ début → fin<br>kN/m²</th><th>qₖ moyen<br>kN/m²</th><th>Force<br>kN</th></tr></thead><tbody>${m.cases.map(v=>`<tr class="report-case-title"><td colspan="6">${esc(v.name)} · qₖ,max = ${fmt(v.max)} kN/m²</td></tr>${v.zones.map(z=>`<tr><td>${esc(z.name)}</td><td>${fmt(z.length,2)} × ${fmt(z.width,2)}</td><td>${fmt(z.muStart,2)} → ${fmt(z.muEnd,2)}</td><td>${fmt(z.qStart)} → ${fmt(z.qEnd)}</td><td>${fmt(z.qMean)}</td><td>${fmt(z.force,2)}</td></tr>`).join('')}<tr class="totalrow"><td colspan="5">Résultante du cas</td><td>${fmt(v.total,2)}</td></tr>`).join('')}</tbody></table><p>Les modèles uniforme et dissymétriques sont des cas de charge distincts : ne pas additionner leurs résultantes.</p>${reportList(m.warnings)}`);
 return `<article class="action-report snow-action-report">${first}${second}${third}</article>`;
}
function refreshActionReport(){const node=$('action-print');if(node)node.innerHTML=state.tab==='wind'?windPrintReport():state.tab==='snow'?snowPrintReport():''}
function fitActionReport(){
 document.querySelectorAll('.print-sheet').forEach(sheet=>{const content=sheet.querySelector('.print-sheet-content'),footer=sheet.querySelector('.action-report-footer');if(!content)return;content.style.transform='none';const available=sheet.clientHeight-(footer?.offsetHeight||0)-12;if(available>0&&content.scrollHeight>available)content.style.transform=`scale(${available/content.scrollHeight})`});
}
function preparePrint(){printContext();const details=$('all-load-reports');if(details){const full=state.tab==='summary'&&printAllLoads;details.innerHTML=full?allLoadReports():'';document.body?.classList.toggle('printing-all-loads',full);if(full&&typeof translateInterface==='function')translateInterface(details);}if(state.tab==='wind')calcWind();else if(state.tab==='snow')calcSnow();else if(state.tab==='dead'&&state.deadMode==='facade')calcDead();refreshActionReport();fitActionReport();fitLoadSummary()}

function fitLoadSummary(){
 const sheet=document.querySelector?.('.summary-print-sheet'), content=sheet?.firstElementChild;
 if(!content)return;
 const measuring=document.body?.classList;
 measuring?.add('measuring-summary');
 try {
  content.style.transform='none';
  const available=sheet.clientHeight-4;
  if(available>0&&content.scrollHeight>available)content.style.transform='scaleY('+available/content.scrollHeight+')';
 } finally {measuring?.remove('measuring-summary');}
}

const actionReportModule=new URL('../facade-report.mjs',document.currentScript.src);
const actionPlausibilityModule=new URL('../plausibility.mjs',document.currentScript.src);
function actionReportTitle(tab,full){
 if(full)return 'Actions SIA 261 · Note de calcul';
 return tab==='summary'?'Résumé des charges':'Actions SIA 261 · '+
  ({wind:'Vent',snow:'Neige',dead:'Poids propre',use:'Exploitation',seismic:'Séisme',railing:'Garde-corps'}[tab]??tab);
}
function actionReportBody(tab,full=false){
 syncSnowSiteAltitude();
 const draft=document.createElement('template');
 if(tab==='summary')draft.innerHTML=loadSummary()+(full?allLoadReports():'');
 else if(tab==='wind'||tab==='snow')draft.innerHTML=$('action-print')?.innerHTML??'';
 else draft.innerHTML=$('app')?.innerHTML??'';
 draft.content.querySelectorAll('button,script,dialog,.summary-print-heading,.site-field-help').forEach(node=>node.remove());
 for(const field of draft.content.querySelectorAll('input,select,textarea')){
  const value=field.type==='checkbox'?(field.checked?'Oui':'Non'):
   field.tagName==='SELECT'?field.selectedOptions[0]?.textContent:field.value;
  field.replaceWith(document.createTextNode(value||'—'));
 }
 for(const header of draft.content.querySelectorAll('.action-report-header h1')){
  const sheet=header.closest('.print-sheet')??header.parentElement;
  for(const current of sheet.querySelectorAll('h2,h3')){
   const nested=document.createElement(current.tagName==='H2'?'h3':'h4');
   nested.innerHTML=current.innerHTML;
   current.replaceWith(nested);
  }
  const heading=document.createElement('h2');
  heading.textContent=header.textContent;
  header.replaceWith(heading);
 }
 draft.content.querySelectorAll('details').forEach(node=>{node.open=true;});
 if(!draft.content.querySelector('h2'))draft.innerHTML='<h2>'+esc(actionReportTitle(tab,full))+'</h2>'+draft.innerHTML;
 return draft.innerHTML;
}
function actionProject(){
 return window.sottasActions?.reportProject?.()??{
  ...state.projectInfo,author:[state.projectInfo?.firstName,state.projectInfo?.lastName].filter(Boolean).join(' '),buildingType:state.building
 };
}
async function printPreparedActionReport(full=false){
 try{
  preparePrint();
  const tab=state.tab, title=actionReportTitle(tab,full),project=actionProject();
  const body=actionReportBody(tab,full);
  const {printReport}=await import(actionReportModule.href);
  printReport(project,title,body,{showMeta:false,showTitle:false});
 }catch(error){toast('Impression interrompue. '+error.message);}
}

async function mountActionsReview(host){
 try{
  const {fingerprint,plausibilityMarkup,savePlausibility,validationFor}=await import(actionPlausibilityModule.href);
  if(!host.isConnected)return;
  const project=actionProject();
  if(!project.id){host.textContent='Sélectionne un projet pour valider et enregistrer cette note.';return;}
  const title=actionReportTitle('summary',true);
  const body=actionReportBody('summary',true);
  const {tab,preferences,projectInfo,points,project:workspaceName,...inputs}=state;
  const context={id:'actions-sia',project:project.id,tool:'Actions SIA',label:title,href:'#actions/plausibilite',signature:fingerprint({
   inputs,actions:project.actions,uses:project.uses,revision:project.revision,site:window.sottasActions?.snowSite?.()
  })};
  const validation=validationFor(context);
  host.innerHTML=plausibilityMarkup(context)+(validation?
   '<div class="actions"><button type="button" class="primary" data-sia-archive>Enregistrer le rapport dans les approbations</button>'+
   '<button type="button" class="secondary" data-sia-print>Imprimer / PDF</button></div><p data-sia-status role="status"></p>':'');
  host.querySelector('[data-plausibility]').onsubmit=event=>{
   event.preventDefault();
   const error=savePlausibility(context,event.currentTarget);
   if(error)event.currentTarget.querySelector('[role=status]').textContent=error;
   else render();
  };
  if(!validation)return;
  const report=async()=>{
   const {reportDocument}=await import(actionReportModule.href);
   const status='<section><h2>Contrôle de plausibilité</h2><p>Attestation enregistrée le '+esc(new Date(validation.date).toLocaleDateString('fr-CH'))+'.</p></section>';
   return reportDocument(project,title,body+status,{showMeta:false,showTitle:false});
  };
  const message=host.querySelector('[data-sia-status]');
  host.querySelector('[data-sia-archive]').onclick=async event=>{
   const button=event.currentTarget;
   button.disabled=true;
   try{
    const html=await report();
    if(!host.isConnected)return;
    message.textContent=window.sottasActions?.saveSiaReport?.({projectId:project.id,title,signature:context.signature,validation,html})?
     'Rapport enregistré dans le suivi des approbations.':'Impossible d’enregistrer le rapport.';
   }catch(error){message.textContent=error.message;}
   finally{button.disabled=false;}
  };
  host.querySelector('[data-sia-print]').onclick=async()=>{
   try{
    const {printReportDocument}=await import(actionReportModule.href);
    printReportDocument(title,await report());
   }catch(error){message.textContent=error.message;}
  };
 }catch(error){if(host.isConnected)host.textContent='Impossible de charger la validation. '+error.message;}
}
