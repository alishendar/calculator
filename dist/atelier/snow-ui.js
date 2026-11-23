function snowRoofGeometry(s){
 const t=s.roof,run=Math.max(.01,Number(s.snowRun1)||0),run2=Math.max(.01,Number(s.snowRun2)||0),slope=a=>Math.tan(Math.min(89.5,Math.max(0,Number(a)||0))*Math.PI/180),r1=run*slope(s.pitch),r2=run2*slope(s.pitch2);let points;
 if(t==='single')points=[[0,0],[run,r1]];
 else if(t==='two')points=[[0,0],[run,r1],[run+run2,r1-r2]];
 else if(t==='multi')points=[[0,0],[run,r1],[run+run2,r1-r2],[2*run+run2,2*r1-r2],[2*(run+run2),2*(r1-r2)]];
 else if(t==='stepped'){const D=Math.max(.01,Number(s.snowDepth)||0),h=Math.max(.01,Number(s.stepDrop)||0);points=[[0,h+(s.upperRoof==='flat'?0:r1)],[run,h],[run,0],[run+D,0]];}
 else points=[[0,0],[Math.max(.01,Number(s.snowDepth)||0),0]];
 const low=Math.min(...points.map(p=>p[1]));return points.map(([x,y])=>[x,y-low]);
}
function snowDiagram(){
 if(['single','two','multi','stepped'].includes(state.roof)&&(state.pitch>=90||['two','multi'].includes(state.roof)&&state.pitch2>=90))return '<div class="pad"><p class="help">Une pente de 90° ne peut pas être représentée avec une projection horizontale positive. Choisir une pente inférieure à 90° pour afficher la coupe.</p></div>';
 const type=state.roof,points=snowRoofGeometry(state),maxX=Math.max(...points.map(p=>p[0])),maxY=Math.max(...points.map(p=>p[1])),scale=Math.min(390/maxX,maxY?145/maxY:Infinity),W=maxX*scale,ox=(500-W)/2,base=220,xx=x=>ox+x*scale,yy=y=>base-y*scale;
 const path=points.map(([x,y],i)=>(i?'L':'M')+xx(x)+' '+yy(y)).join(' '),body=path+`L${xx(maxX)} 247H${xx(0)}Z`,line=(x1,y1,x2,y2)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#81988b" stroke-width=".8"/>`;
 let labels='',snow='',dimensions='',note='';
 const segments=type==='multi'?[0,1,2,3]:type==='two'?[0,1]:type==='stepped'?[0,2]:[0];
 for(const i of segments){const a=points[i],b=points[i+1];if(!a||!b)continue;const midx=(xx(a[0])+xx(b[0]))/2,midy=(yy(a[1])+yy(b[1]))/2,angle=type==='flat'||type==='custom'||type==='stepped'&&(i===2||state.upperRoof==='flat')?0:i%2===0?state.pitch:state.pitch2;
  labels+=`<text x="${midx}" y="${Math.min(238,midy+24)}" text-anchor="middle">${type==='multi'?'P'+(i+1)+' · ':''}α${type==='multi'?(i%2+1):i+1} = ${fmt(angle,1)}°</text>`;
  if(type!=='multi'&&type!=='custom'&&!(type==='stepped'&&i===2))snow+=`<path d="M${xx(a[0])} ${yy(a[1])-9}L${xx(b[0])} ${yy(b[1])-9}V${yy(b[1])}L${xx(a[0])} ${yy(a[1])}Z" fill="#a7c7dd"/>`;
  dimensions+=line(xx(a[0]),252,xx(a[0]),273)+line(xx(b[0]),252,xx(b[0]),273)+line(xx(a[0]),264,xx(b[0]),264)+`<text x="${midx}" y="281" text-anchor="middle">${type==='stepped'&&i===2?'D':type==='flat'||type==='custom'?'D':'r'+(i%2+1)} = ${fmt(b[0]-a[0],2)} m</text>`;
 }
 if(type==='multi'){const a=points[1],v=points[2],b=points[3];snow=`<path d="M${xx(a[0])} ${yy(a[1])}L${xx(v[0])} ${Math.min(yy(a[1]),yy(b[1]))+12}L${xx(b[0])} ${yy(b[1])}L${xx(v[0])} ${yy(v[1])}Z" fill="#9bbfd8" opacity=".85"/>`;labels+=`<text x="250" y="40" text-anchor="middle">Noue · pic total μ₂m</text>`}
 if(type==='stepped'){const edge=points[2],end=points[3],peak=Math.min(35,Math.max(12,state.stepDrop*scale*.3));snow+=`<path d="M${xx(edge[0])} ${yy(0)-peak}L${xx(end[0])} ${yy(0)-8}V${yy(0)}H${xx(edge[0])}Z" fill="#a4c3da" opacity=".8"/>`;labels+=`<text x="${xx(edge[0])+15}" y="${(yy(points[1][1])+yy(0))/2}" text-anchor="start">Δh ${fmt(state.stepDrop,2)} m</text>`}
 if(type==='custom'){snow=`<path d="M${xx(0)} 175L${xx(maxX*.5)} 210H${xx(maxX)}V220H${xx(0)}Z" fill="#a3c3d9"/>`;labels='<text x="250" y="150" text-anchor="middle">Bande locale définie au projet</text>'}
 if(['two','multi'].includes(type)&&Math.abs(state.snowRun1*Math.tan(state.pitch*Math.PI/180)-state.snowRun2*Math.tan(state.pitch2*Math.PI/180))>.01)note=' Les pentes et projections donnent des niveaux d’égout différents ; le dessin conserve les angles saisis.';
 if(maxY&&scale*maxX<100)note+=' Le schéma est réduit pour conserver la pente très forte.';
 return `<svg class="roof-svg" viewBox="0 0 500 300" role="img" aria-label="Coupe de toiture proportionnelle aux pentes et projections saisies" data-geometry="${esc(JSON.stringify(points))}"><rect width="500" height="300" fill="white"/><path d="${body}" fill="#e0eadf" stroke="#698a75" stroke-linejoin="round"/>${snow}<path d="${path}" fill="none" stroke="#567864" stroke-width="1.5"/><g fill="#4c6d5b" font-size="10">${labels}${dimensions}</g><text x="15" y="20" fill="#89968c" font-size="9">COUPE · MÊME ÉCHELLE HORIZONTALE ET VERTICALE</text></svg><p class="help" style="padding:0 20px 15px">L = ${fmt(state.snowLength,2)} m, perpendiculairement à cette coupe. Géométrie proportionnelle aux pentes et projections ; épaisseur de neige indicative.${note}</p>`;
}
function syncSnowSiteAltitude(){
 const site=window.sottasActions?.snowSite?.();
 if(!site)return;
 const altitude=site.override??site.altitude;
 if(state.altitude!==altitude||state.snowAltitudeProject&&state.snowAltitudeProject!==site.id)state.snowMapOK=false;
 state.altitude=altitude;
 state.snowAltitudeProject=site.id;
}
function snowSiteAltitudeField(){
 const site=window.sottasActions?.snowSite?.();
 const differs=site?.altitude!=null&&state.altitude!=null&&site.altitude!==state.altitude;
 const control=field('altitude','Altitude géographique du site','m',null,true);
 if(!site)return control;
 if(!differs)return control;
 const project=fmt(site.altitude,2)+' m',snow=fmt(state.altitude,2)+' m';
 const warning=seisText(
  'Deux altitudes différentes. Projet : '+project+' · Neige : '+snow+'.',
  'Zwei unterschiedliche Höhen. Projekt: '+project+' · Schnee: '+snow+'.',
  'Dos altitudes distintas. Proyecto: '+project+' · Nieve: '+snow+'.',
  'Two different altitudes. Project: '+project+' · Snow: '+snow+'.'
 );
 const reset=seisText('Reprendre l’altitude du projet','Projekthöhe übernehmen','Usar la altitud del proyecto','Use project altitude');
 return '<div>'+control.replace('<input ','<input aria-describedby="snow-altitude-warning" ')+
  '<p class="notice error" id="snow-altitude-warning" role="status">'+esc(warning)+'</p>'+
  '<button type="button" class="secondary" id="snow-reset-altitude">'+esc(reset)+'</button></div>';
}
function snow(){
 const two=['two','multi'].includes(state.roof),slope=['single','two','multi','stepped'].includes(state.roof),flat=['flat','stepped','custom'].includes(state.roof);
 return `<div class="grid"><div>${card('01','Localisation et climat','§ 5.2',`<div class="pad">${officialMapLink('neige')}${field('snowInput','Valeur relevée sur la carte SIA','',[['zone','Correction par rapport à l’altitude du site'],['reference','Altitude de référence h₀ directement relevée']])}<div class="fields" style="margin-top:18px">${snowSiteAltitudeField()}${state.snowInput==='reference'?field('snowH0','Altitude de référence h₀ lue','m'):field('correction','Correction de la carte','m',[[-200,'−200 m'],[0,'±0 m'],[200,'+200 m'],[400,'+400 m'],[500,'+500 m']])}${field('exposure','Exposition au vent','',[['1','Normale · Cₑ = 1,0'],['.8','Fortement exposée · Cₑ = 0,8'],['1.2','Protégée · Cₑ = 1,2']])}</div><p class="help">h₀ est l’altitude de référence du modèle climatique, et non une épaisseur de neige. Cₜ = 1,0.</p>${check('snowMapOK','Valeur vérifiée sur la carte SIA actuelle, après contrôle des adaptations locales de 2026.')}</div>`)}
 ${card('02','Forme de toiture et dimensions','FIG. 2–5',`<div class="pad">${field('roof','Situation à étudier','',[['flat','Toiture plate'],['single','Toiture à un pan'],['two','Deux pans · symétriques ou dissymétriques'],['multi','Deux modules voisins · noue / sheds'],['stepped','Toiture basse sous un ouvrage plus élevé'],['custom','Accumulation locale définie par le projet']])}<div class="dimension-guide"><b>Quelles dimensions saisir ?</b><p>Les charges de neige se rapportent à la <strong>projection horizontale</strong>. L est la longueur le long du faîtage ou du décrochement ; r₁ et r₂ sont les distances horizontales entre égout et faîtage. D est la profondeur en plan d’une toiture plate. La hauteur totale du bâtiment n’est pas nécessaire ; seul le décrochement Δh intervient pour une toiture étagée.</p></div><div class="fields">${field('snowLength',state.roof==='stepped'?'Longueur du décrochement L':'Longueur de toiture L','m')}${flat?field('snowDepth',state.roof==='stepped'?'Profondeur de toiture basse D':'Profondeur horizontale D','m'):''}${slope?field('snowRun1',state.roof==='stepped'?'Projection du toit supérieur r₁':'Projection horizontale du versant 1 r₁','m'):''}${two?field('snowRun2','Projection horizontale du versant 2 r₂','m'):''}${slope&&(state.roof!=='stepped'||state.upperRoof!=='flat')?field('pitch',state.roof==='stepped'?'Pente du toit supérieur α₁':'Pente du versant 1 α₁','°'):''}${two?field('pitch2','Pente du versant 2 α₂','°'):''}${state.roof==='stepped'?field('upperRoof','Ouvrage supérieur','',[['pitched','Toit en pente vers la toiture basse'],['flat','Toit plat / ouvrage voisin plus haut']])+field('stepDrop','Décrochement vertical Δh','m'):''}${state.roof==='custom'?field('mu','Coefficient μ de base','')+field('snowPeak','Coefficient μ de pic total','')+field('snowDriftLength','Longueur de la bande triangulaire','m'):''}</div>${slope?check('snowObstruct','Glissement empêché par arrêts de neige ou parapet · μ₁ = 0,8.'):''}${check('snowSpecial','Autres effets locaux à examiner : obstacles, équipements, vent exceptionnel ou situation particulière.')}<p class="help">Δh est la différence de niveau entre le toit bas et le bord du toit ou de l’ouvrage supérieur au droit du décrochement. Les cas uniforme et dissymétriques sont des cas de charge séparés. Pour la toiture basse, la surcharge triangulaire est tronquée à la limite réelle du toit, sans raccourcir sa longueur théorique.</p><div class="actions"><button class="secondary" data-snow-source="28">↗ Figures 2 et 3</button><button class="secondary" data-snow-source="29">↗ Figures 4 et 5</button></div></div>`)}
 </div><div>${card('','Repérage de la toiture','COUPE',snowDiagram())}${card('','Coefficient μ selon la pente','FIG. 2',snowCoefficientChart())}<div id="snow-results"></div></div></div>`;
}
function calcSnow(){
 const model=snowModel(state);window.snowExportModel=model;refreshActionReport();
 if(model.issues.length){$('snow-results').innerHTML=card('','Résultats en attente','',`<div class="pad">${model.issues.map(i=>`<div class="notice">${esc(i)}</div>`).join('')}</div>`);return;}
 $('snow-results').innerHTML=snowResultsMarkup(model);
 $('snowDensity').onchange=e=>{state.snowDensity=e.target.value;persist();calcSnow()};$('snow-case').onchange=e=>{state.snowCase=e.target.value;persist();calcSnow()};
 $('snow-csv').onclick=()=>{const rows=[['Atelier charge selon SIA 261 · Neige'],['Projet',state.project],['h0 (m)',model.h0],['sk (kN/m²)',model.sk],['Ce',state.exposure],['Ct',1],['Toiture',state.roof],[],['Cas','Zone','Longueur (m)','Largeur (m)','mu début','mu fin','q début (kN/m²)','q fin (kN/m²)','q moyen (kN/m²)','Résultante (kN)'],...model.cases.flatMap(c=>c.zones.map(z=>[c.name,z.name,z.length,z.width,z.muStart,z.muEnd,z.qStart,z.qEnd,z.qMean,z.force]))];download('sia-261-neige.csv','\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\r\n'),'text/csv;charset=utf-8')};
}

function snowResultsMarkup(model,summary=false){
 const selected=model.cases.find(c=>c.id===state.snowCase)||model.cases[0];
 const options=model.cases.map(c=>`<option value="${c.id}" ${c.id===selected.id?'selected':''}>${esc(c.name)}</option>`).join('');
 const row=z=>`<tr><td>${esc(z.name)}<span class="case-label">${fmt(z.length,2)} × ${fmt(z.width,2)} m · ${fmt(z.area,2)} m²</span></td><td>${z.muBase!==undefined?`<b>μ₁ = ${fmt(z.muBase,2)}</b><span class="case-label">0° = 0 %${z.dimensionFactor>1?'<br>Figure 4 : × '+fmt(z.dimensionFactor,3)+'<br>μ retenu = '+fmt(z.muStart,2):''}</span>`:fmt(z.muStart,2)+' → '+fmt(z.muEnd,2)}</td><td>${fmt(z.qStart)} → ${fmt(z.qEnd)}</td><td>${fmt(z.qMean)}</td><td>${fmt(z.force,2)}</td></tr>`;
 const depth=model.max/+state.snowDensity;
 return card('','Charge de neige et dispositions','kN/m²',`<div class="results-top"><div><div class="eyebrow">NEIGE SUR TOITURE · qₖ,max</div><div class="big">${fmt(selected.max)} <small>kN/m²</small></div></div><span>h₀ = ${fmt(model.h0,0)} m</span></div><div class="snow-secondary">Cas : <b>${esc(selected.name)}</b> · maximum local<br>Neige au sol sₖ = ${fmt(model.sk)} kN/m²</div><div class="pad"><div class="formula">qₖ = μ Cₑ Cₜ sₖ<br><br>sₖ = max [0,9 ; 0,4 (1 + (h₀/350)²)]</div>${summary?'':`<label class="field" style="margin-top:18px">Disposition de charge affichée<select id="snow-case">${options}</select></label>`}${selected.ls?`<div class="configuration-note" style="margin-top:15px">ℓs = 2 Δh = ${fmt(selected.ls,2)} m · pic total 2 μ₁ au décrochement.<br>Résultante sur toiture basse : <b>${fmt(selected.lowerResult,2)} kN</b>, dont surcharge ${fmt(selected.lowerResult-selected.lowerBase,2)} kN.</div>`:''}</div><div class="tablewrap"><table><thead><tr><th>Zone</th><th>Coefficient μ<br>pente / majoration</th><th>q début → fin<br>kN/m²</th><th>q moyen<br>kN/m²</th><th>Résultante<br>kN</th></tr></thead><tbody>${selected.zones.map(row).join('')}<tr class="totalrow"><td colspan="4">Total du cas affiché</td><td>${fmt(selected.total,2)}</td></tr></tbody></table></div><div class="pad"><div class="tabletitle" style="padding:0 0 15px"><b>Comparaison des cas distincts</b>${summary?'':'<button id="snow-csv">↓ CSV</button>'}</div><table><thead><tr><th>Cas</th><th>q max.<br>kN/m²</th><th>Résultante<br>kN</th></tr></thead><tbody>${model.cases.map(c=>`<tr><td>${esc(c.name)}</td><td>${fmt(c.max)}</td><td>${fmt(c.total,2)}</td></tr>`).join('')}</tbody></table>${model.warnings.map(w=>`<p class="help">${esc(w)}</p>`).join('')}${summary?'':`<details class="advanced"><summary>Épaisseur indicative et corniches</summary>${field('snowDensity','Charge volumique pour convertir en épaisseur','kN/m³',[[1,'Fraîche · 1,0'],[2,'Tassée · 2,0'],[3,'Valeur moyenne de calcul · 3,0'],[3.5,'Ancienne · 3,5'],[4,'Mouillée · 4,0'],[5,'Artificielle · 5,0']])}<p class="help">Épaisseur équivalente au maximum calculé : qmax / γ = ${fmt(depth,2)} m. Cette conversion ne modifie pas la charge climatique.</p>${state.altitude>800?`<div class="notice">Corniches à examiner (§ 5.3.7). Avec γ = 3 kN/m³, hauteur et saillie indicatives : qmax / 6 = ${fmt(model.max/6,3)} m chacune. Leur charge linéaire reste à déterminer avec la géométrie retenue.</div>`:''}</details>`}</div>`);
}
