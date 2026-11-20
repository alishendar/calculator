function railingValue(kind,saved){
 const entry=railingCases()[kind];
  const crowdAllowed=kind==='c'||kind==='bridge';
  const allowed=['base',...(crowdAllowed?['crowd','custom']:kind==='efg'?['custom']:[]),...(kind==='bridge'?['reduced']:[])];
  const mode=allowed.includes(saved.mode)?saved.mode:'base';
  const needsValue=mode==='crowd'||mode==='custom'||mode==='reduced';
  const min=mode==='crowd'||(mode==='custom'&&crowdAllowed)?3:mode==='reduced'?.8:0;
  const max=mode==='reduced'?1.6:Infinity;
 const raw=needsValue?saved.value:entry?.[0];
 const value=entry&&Number.isFinite(raw)&&raw>0&&raw>=min&&raw<=max?raw:null;
 return {allowed,mode,needsValue,min,max,value};
}

function referenceTable(title, headings, rows, note=''){
 return `<details class="advanced"><summary>${title}</summary><div class="tablewrap"><table><thead><tr>${headings.map(v=>`<th scope="col">${v}</th>`).join('')}</tr></thead><tbody>${rows.map(([name,...cells])=>`<tr><th scope="row">${name}</th>${cells.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${note?'<p class="help">'+note+'</p>':''}</details>`;
}

function seismicSiteTables(){
 const L=seisText;
 const soilNames=[
 L('Rocher','Fels','Roca','Rock'),L('Sables et graviers très compacts ou argile très ferme','Sehr dichter Sand und Kies oder sehr steifer Ton','Arenas y gravas muy densas o arcilla muy firme','Very dense sand and gravel or very stiff clay'),
 L('Sols de compacité moyenne à forte ou argile ferme','Mitteldichter bis dichter Boden oder steifer Ton','Suelos medianamente densos a densos o arcilla firme','Medium dense to dense soils or stiff clay'),
 L('Sols meubles ou cohésifs tendres','Lockere oder weiche bindige Böden','Suelos sueltos o cohesivos blandos','Loose soils or soft cohesive soils'),
 L('Couche superficielle de type C ou D sur un substratum rigide','Oberflächenschicht C oder D über festem Untergrund','Capa superficial C o D sobre sustrato rígido','Surface layer C or D over stiff substrate'),
 L('Dépôts sensibles, organiques ou très tendres','Empfindliche, organische oder sehr weiche Ablagerungen','Depósitos sensibles, orgánicos o muy blandos','Sensitive, organic or very soft deposits')];
 return referenceTable(L('Zones sismiques et accélération a₍gd₎','Erdbebenzonen und Beschleunigung a₍gd₎','Zonas sísmicas y aceleración a₍gd₎','Seismic zones and acceleration a₍gd₎'),[L('Zone','Zone','Zona','Zone'),'a₍gd₎ (m/s²)'],Object.entries(seismicZones).map(([k,v])=>[k,fmt(v,1)]))+
 referenceTable(L('Tableau 24 · classes et facteurs du terrain','Tabelle 24 · Baugrundklassen und Faktoren','Tabla 24 · clases y factores del suelo','Table 24 · soil classes and factors'),[L('Classe','Klasse','Clase','Class'),L('Profil indicatif','Typisches Profil','Perfil orientativo','Indicative profile'),'S','Tᵦ (s)','T꜀ (s)','Tᴅ (s)','lᵍ (m)'],[...Object.entries(seismicSoils).map(([k,v],i)=>[k,soilNames[i],...v.map(x=>fmt(x,2)),seismicLg[k]]),['F',soilNames[5],'—','—','—','—','—']],L('Confirmer la classe dans l’étude géotechnique. Classe F : étude spécifique au site.','Klasse mit dem Baugrundgutachten bestätigen. Klasse F erfordert eine Standortstudie.','Confirme la clase con el estudio geotécnico. La clase F requiere un estudio específico.','Confirm the class with the geotechnical report. Class F requires a site-specific study.'))+
 referenceTable(L('Tableau 25 · classes d’ouvrage et γf','Tabelle 25 · Bauwerksklassen und γf','Tabla 25 · clases de obra y γf','Table 25 · structure classes and γf'),['CO',L('Critère indicatif','Typisches Kriterium','Criterio orientativo','Indicative criterion'),'γf · '+L('Sécurité','Tragsicherheit','Seguridad','Structural safety'),'γf · '+L('Service','Gebrauchstauglichkeit','Servicio','Serviceability')],[
 ['I',L('Ouvrages courants','Übliche Bauwerke','Obras corrientes','Ordinary structures'),fmt(seismicImportance.I,1),'—'],
 ['II',L('Forte occupation, biens de grande valeur ou fonction importante','Hohe Belegung, hohe Sachwerte oder wichtige Funktion','Alta ocupación, bienes de gran valor o función importante','High occupancy, valuable assets or important function'),fmt(seismicImportance.II,1),'—'],
 ['III',L('Infrastructure vitale','Lebenswichtige Infrastruktur','Infraestructura vital','Vital infrastructure'),fmt(seismicImportance.III,1),fmt(1,1)]]);
}

function seismicElementTables(){
 const L=seisText;
 return referenceTable(L('Coefficient qₐ · choix du cas','Beiwert qₐ · Fallwahl','Coeficiente qₐ · selección','Factor qₐ · select a case'),['qₐ',L('Cas','Fall','Caso','Case')],[
 [fmt(1,1),L('Soulèvement, renversement et glissement','Abheben, Kippen und Gleiten','Levantamiento, vuelco y deslizamiento','Uplift, overturning and sliding')],
 [fmt(1.5,1),L('Vérification de résistance de l’élément dans le cas général','Allgemeiner Tragwiderstand des Bauteils','Comprobación general de resistencia del elemento','General component resistance check')]],L('Le coefficient qₐ divise la force calculée. Pour le même élément, qₐ = 1,5 donne deux tiers de la force obtenue avec qₐ = 1,0. Exemple : pour une armoire fixée, vérifier séparément sa résistance et sa stabilité. Reprendre qₐ = 1,0 pour le soulèvement, le renversement et le glissement.','qₐ teilt die Kraft. Mit qₐ = 1,5 beträgt sie zwei Drittel des Werts für qₐ = 1,0. Widerstand und Stabilität getrennt prüfen. Für Abheben, Kippen und Gleiten gilt qₐ = 1,0.','qₐ divide la fuerza. Con qₐ = 1,5 resulta dos tercios de la fuerza con qₐ = 1,0. Compruebe por separado resistencia y estabilidad. Use qₐ = 1,0 para levantamiento, vuelco y deslizamiento.','qₐ divides the force. With qₐ = 1.5 it is two thirds of the force with qₐ = 1.0. Check resistance and stability separately. Use qₐ = 1.0 for uplift, overturning and sliding.'))+
 referenceTable(L('Origine des autres paramètres','Weitere Eingabeparameter','Origen de los demás parámetros','Sources for the other inputs'),[L('Paramètre','Parameter','Parámetro','Parameter'),L('Où prendre la valeur','Herkunft des Werts','Origen del valor','Where to get the value')],[
 ['Gₐ',L('Poids propre de l’élément selon sa composition ou la fiche fabricant','Eigengewicht aus Aufbau oder Herstellerangabe','Peso propio según la composición o la ficha técnica','Component self-weight from its build-up or product data')],
 ['h / zₐ',L('Plans et coupes, depuis le même niveau de référence','Pläne und Schnitte, ab demselben Bezugsniveau','Planos y secciones, desde la misma referencia','Drawings and sections, measured from the same reference level')],
 ['Tₐ / T₁',L('Périodes fondamentales issues de l’analyse de l’élément et du bâtiment','Grundperioden aus der Analyse von Bauteil und Bauwerk','Períodos fundamentales del análisis del elemento y del edificio','Fundamental periods from the component and building analysis')],
 ['g','9.81 m/s²']]);
}

function railingCases(){
 const L=seisText;
 return {
  abd:[.8,L('Bâtiments A, B, D · logements, bureaux, commerces','Gebäude A, B, D · Wohnen, Büro, Verkauf','Edificios A, B, D · vivienda, oficina, comercio','Buildings A, B, D · housing, offices, retail')],
  c:[1.6,L('Bâtiments C · espaces de réunion','Gebäude C · Versammlungsräume','Edificios C · espacios de reunión','Buildings C · assembly spaces')],
  efg:[.8,L('Bâtiments E, F, G · stockage, fabrication, véhicules','Gebäude E, F, G · Lager, Produktion, Fahrzeuge','Edificios E, F, G · almacenes, industria, vehículos','Buildings E, F, G · storage, manufacturing, vehicles')],
  bridge:[1.6,L('Ponts · tous trafics','Brücken · alle Verkehrsarten','Puentes · todo tráfico','Bridges · all traffic types')],
  service:[.4,L('Passerelles de service hors accès public','Nicht öffentliche Dienststege','Pasarelas de servicio sin acceso público','Service walkways without public access')]
 };
}
function railing(){
 const L=seisText,cases=railingCases(), saved=state.railing??{}, kind=Object.hasOwn(cases,saved.kind)?saved.kind:'';
 const options=Object.entries(cases).map(([key,[,label]])=>`<option value="${key}" ${kind===key?'selected':''}>${label}</option>`).join('');
 const rules=L('Catégorie C et ponts : retenir au moins 3,0 kN/m si un rassemblement est possible. Pour un pont où il est impossible, une réduction de 50 % au maximum peut être justifiée. Foule dense et usages particuliers des locaux de stockage ou de fabrication : définir la valeur dans la base du projet.','Kategorie C und Brücken: bei möglichen Ansammlungen mindestens 3,0 kN/m. Bei Brücken ohne diese Möglichkeit sind höchstens 50 % Abminderung begründbar. Dichte Menschenmengen und spezielle Lager- oder Produktionsnutzungen projektspezifisch festlegen.','Categoría C y puentes: al menos 3,0 kN/m si puede haber concentración. En puentes sin esa posibilidad se admite justificar una reducción máxima del 50 %. Defina en el proyecto multitudes densas y usos especiales de almacenes o fabricación.','Category C and bridges: at least 3.0 kN/m if people can congregate. A reduction of at most 50% can be justified for bridges where gatherings are impossible. Specify dense crowds and unusual storage or manufacturing uses in the design basis.');
 return card('',L('Charge horizontale des personnes','Horizontale Personenlast','Carga horizontal de personas','Horizontal load from people'),'SIA 261:2020 § 13 · Tableau 20',`<div class="pad">
 <div class="fields"><label class="field">${L('Utilisation','Nutzung','Uso','Use')}<select id="rail-kind"><option value="">—</option>${options}</select></label><div id="rail-controls"></div></div>
 <div id="rail-result" aria-live="polite"></div>
 <svg viewBox="0 0 320 132" width="320" style="max-width:100%" role="img" aria-label="qₖ"><path d="M48 110h210M80 108V40h150v68M130 108V40m50 68V40" fill="none" stroke="currentColor" stroke-width="3"/><path d="M58 15l22 25m-10-5 10 5-3-10m31-15 22 25m-10-5 10 5-3-10m31-15 22 25m-10-5 10 5-3-10m31-15 22 25m-10-5 10 5-3-10" fill="none" stroke="#d87543" stroke-width="2"/><text x="240" y="28" fill="currentColor">qₖ</text></svg>
 <p class="help">${L('Charge uniformément répartie à la main courante ou au couronnement, à 1,20 m maximum au-dessus du sol. Les chocs de véhicules relèvent du chapitre 14.','Gleichmässig verteilte Last am Handlauf oder an der Brüstungskrone, maximal 1,20 m über Boden. Fahrzeuganprall siehe Kapitel 14.','Carga uniforme en el pasamanos o coronación, como máximo a 1,20 m sobre el suelo. Impactos de vehículos: capítulo 14.','Uniform load at handrail or parapet top, at most 1.20 m above the floor. See Chapter 14 for vehicle impact.')}</p>
 ${referenceTable(L('Ouvrir le tableau 20','Tabelle 20 öffnen','Abrir la tabla 20','Open Table 20'),[L('Utilisation','Nutzung','Uso','Use'),'qₖ (kN/m)'],Object.values(cases).map(([v,label])=>[label,fmt(v,1)]),rules).replace('<details class="advanced"><summary>','<section class="advanced"><h3>').replace('</summary>','</h3>').replace('</details>','</section>')}
</div>`);
}
function bindRailing(){
 const L=seisText,select=$('rail-kind'), controls=$('rail-controls'), result=$('rail-result'), cases=railingCases();
 function show(){
  const kind=select.value, entry=cases[kind], saved=state.railing??{};
  const modes={base:L('Valeur du tableau','Tabellenwert','Valor de la tabla','Table value'),crowd:L('Rassemblement possible','Ansammlung möglich','Concentración posible','Gathering possible'),custom:L('Valeur justifiée dans la base du projet','Wert gemäss Projektbasis','Valor justificado en el proyecto','Value justified in the design basis'),reduced:L('Pont sans rassemblement · réduction justifiée','Brücke ohne Ansammlung · begründete Abminderung','Puente sin concentración · reducción justificada','Bridge without gatherings · justified reduction')};
  const {allowed,mode,needsValue,min,max}=railingValue(kind,saved);
  controls.innerHTML=entry&&allowed.length>1?`<label class="field">${L('Situation','Situation','Situación','Situation')}<select id="rail-mode">${allowed.map(k=>`<option value="${k}" ${k===mode?'selected':''}>${modes[k]}</option>`).join('')}</select></label>${needsValue?`<label class="field">qₖ (kN/m)<input id="rail-value" type="number" min="${min}" ${Number.isFinite(max)?'max="'+max+'"':''} step="any" value="${Number.isFinite(saved.value)?saved.value:''}"></label>`:''}`:'';
  const renderValue=()=>{
   const {value}=railingValue(kind,state.railing??{});
   result.innerHTML=entry&&Number.isFinite(value)&&value>0&&value>=min&&value<=max?`<p class="formula">qₖ = <strong>${fmt(value,2)} kN/m</strong></p>`:entry&&needsValue?`<p class="notice">${L('Saisir la valeur retenue dans la base du projet.','Wert aus der Projektbasis eingeben.','Introduzca el valor adoptado en el proyecto.','Enter the value specified in the design basis.')} ${min?'qₖ ≥ '+fmt(min,1)+' kN/m':''}${Number.isFinite(max)?' · qₖ ≤ '+fmt(max,1)+' kN/m':''}</p>`:'';
  };
  if($('rail-mode'))$('rail-mode').onchange=ev=>{state.railing={kind,mode:ev.target.value,value:null};show();persist()};
  if($('rail-value'))$('rail-value').oninput=ev=>{state.railing={kind,mode,value:Number.isFinite(ev.target.valueAsNumber)?ev.target.valueAsNumber:null};renderValue();persist()};
  renderValue();
 }
 select.onchange=()=>{state.railing={kind:select.value,mode:'base',value:null};show();persist()};
 show();
}

function seismicPeriodHelp(){
 const L=seisText;
 return `<details class="advanced"><summary>${L('Comment déterminer la période Tₐ ?','Wie wird Tₐ bestimmt?','¿Cómo determinar Tₐ?','How do I determine Tₐ?')}</summary>
 <p>${L('Tₐ est la période propre de l’élément avec ses fixations, dans la direction étudiée. Utiliser une fréquence issue d’un essai représentatif, d’une fiche fabricant correspondant au montage ou d’une analyse modale de l’élément.','Tₐ ist die Eigenperiode des befestigten Bauteils in der betrachteten Richtung. Verwenden Sie einen repräsentativen Versuch, passende Herstellerdaten oder eine Modalanalyse.','Tₐ es el período propio del elemento con sus fijaciones en la dirección estudiada. Use un ensayo representativo, datos del fabricante para el montaje o un análisis modal.','Tₐ is the natural period of the component with its supports in the direction considered. Use a representative test, manufacturer data for the mounting arrangement, or a modal analysis.')}</p>
 <p class="formula">Tₐ = 1/fₐ &nbsp; · &nbsp; Tₐ ≈ 2π √(m/k)</p>
 <p>${L('fₐ en Hz. Pour un modèle à un degré de liberté, m est la masse participante en kg et k la raideur dans la direction étudiée en N/m. Dans ce modèle, avec un poids Gₐ de 6 kN, m ≈ 612 kg. Si k = 100 000 N/m, Tₐ ≈ 0,49 s.','fₐ in Hz. Beim Einmassenschwinger ist m die mitwirkende Masse in kg und k die Steifigkeit in N/m. Für Gₐ = 6 kN und k = 100 000 N/m ist Tₐ ≈ 0,49 s.','fₐ en Hz. En un modelo de un grado de libertad, m es la masa participante en kg y k la rigidez en N/m. Con Gₐ = 6 kN y k = 100 000 N/m, Tₐ ≈ 0,49 s.','fₐ is in Hz. In a single-degree-of-freedom model, m is the participating mass in kg and k the stiffness in N/m. For Gₐ = 6 kN and k = 100,000 N/m, Tₐ ≈ 0.49 s.')}</p>
 <p>${L('T₁ X et T₁ Y viennent de l’analyse du bâtiment. Si Tₐ est inconnue, calculer séparément chaque direction avec Tₐ = T₁ de cette direction. C’est le cas de résonance qui maximise la formule. Si les fixations ont des raideurs différentes en X et Y, calculer aussi les deux directions séparément.','T₁ X und T₁ Y stammen aus der Gebäudeanalyse. Bei unbekanntem Tₐ jede Richtung separat mit Tₐ = T₁ berechnen. Die Resonanz maximiert die Formel. Bei unterschiedlicher Steifigkeit ebenfalls getrennt rechnen.','T₁ X y T₁ Y vienen del análisis del edificio. Si no se conoce Tₐ, calcule cada dirección por separado con Tₐ = T₁. La resonancia maximiza la fórmula. Separe también los cálculos si la rigidez difiere entre X e Y.','T₁ X and T₁ Y come from the building analysis. If Tₐ is unknown, calculate each direction separately with Tₐ = T₁ for that direction. Resonance maximizes the formula. Also calculate separately when support stiffness differs between X and Y.')}</p></details>`;
}
