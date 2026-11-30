const sottasElement=new URLSearchParams(window.location.search).get('sottasElement');
const sottasStorageKey='trame-elastic-v1'+(sottasElement?':'+sottasElement:'');
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];let seismic=null,loadCases=null;
const validSeismic=value=>value&&Number.isFinite(value.force)&&value.force>0&&[-1,1].includes(value.sign);
let wind='suction',view='iso',tab='anchors',current=null,selected='critical';
const ids=['sx','sy','nx','nz','e1','e2','len1','len2','g','w','gg','gw','gap','d1','d2','t1','t2','h','bolts','pitch','o1','o2','gu','p1','p2','joint1','joint2','first1','first2',...ProfileKit.extraFields];const defaults=Object.fromEntries(ids.map(k=>[k,$('#'+k).value]));const millimetreFields=['sx','sy','e1','e2','len1','len2','first1','first2'];
const num=(n,d=3)=>Math.abs(n)<.5*10**(-d)?(0).toLocaleString('fr-CH',{minimumFractionDigits:d,maximumFractionDigits:d,useGrouping:globalThis.window?.TrameI18n?.lang!=='es'}):n.toLocaleString(window.TrameI18n?.lang==='de'?'de-CH':window.TrameI18n?.lang==='en'?'en-GB':window.TrameI18n?.lang==='es'?'es-ES':'fr-CH',{minimumFractionDigits:d,maximumFractionDigits:d,useGrouping:globalThis.window?.TrameI18n?.lang!=='es'});const fmt=(n,u='kN')=>num(n)+' '+u;
const consoleNumbers=$('#showConsoleNumbers');
function storedModel(){
 return {...Object.fromEntries(ids.map(k=>[k,$('#'+k).value])),wind,seismic,showConsoleNumbers:consoleNumbers.checked};
}
function saveLocalModel(){try{localStorage.setItem(sottasStorageKey,JSON.stringify(storedModel()));}catch{}}
consoleNumbers.onchange=()=>{
 saveLocalModel();
 $('#printReport').replaceChildren();
 if(current)draw(current.v,current.r,picked());
};
function get(){return ProfileKit.prepare(Object.fromEntries(ids.map(k=>[k,['o1','o2','gu','p1','p2','joint1','joint2',...ProfileKit.stringFields].includes(k)?$('#'+k).value:Number($('#'+k).value)/(millimetreFields.includes(k)?1000:1)]).concat([['wind',wind],['seismic',seismic]])));}
function syncCountFields(){const horizontal=$('#o1').value==='H';$('#f1count').value=$('#'+(horizontal?'nz':'nx')).value;const extent=Number($('#o2').value==='V'?$('#sx').value:$('#sy').value)*Number($('#o2').value==='V'?$('#nx').value:$('#nz').value);const spacing=Number($('#e2').value);$('#f2count').value=spacing>0&&Number.isFinite(extent)?Math.max(1,Math.ceil(extent/spacing-1e-8)):'';}
function align(){const horizontal=$('#o1').value==='H',linked=horizontal?'sy':'sx';$('#'+linked).value=$('#e1').value;$('#alignment').textContent=`L’entraxe et le nombre de trames F1 suivent les consoles en ${horizontal?'Y':'Z'}. Les modifier met à jour ces paramètres dans le groupe Consoles.`;$('#pitch').disabled=Number($('#bolts').value)===1;syncCountFields();}
function handleParameters(event){const key=event.target.id,linked=$('#o1').value==='H'?'sy':'sx';if(key===linked||key==='o1')$('#e1').value=$('#'+linked).value;if(key==='f1count'){const value=Number($('#f1count').value);if(!Number.isInteger(value)||value<1||value>12){parameterError('Le nombre de trames F1 doit être un entier entre 1 et 12.');return;}$('#'+($('#o1').value==='H'?'nz':'nx')).value=String(value);}if(key==='f2count'){const value=Number($('#f2count').value);if(!Number.isInteger(value)||value<1||value>249){parameterError('Le nombre de trames F2 doit être un entier entre 1 et 249.');return;}const extent=Number($('#o2').value==='V'?$('#sx').value:$('#sy').value)*Number($('#o2').value==='V'?$('#nx').value:$('#nz').value);$('#e2').value=String(extent/value);}update();}
function picked(){return current.r.consoles.find(c=>String(c.id)===selected)||current.r.critical;}
function applyLoadCase(base,item){
 return {...base,seismic:null,gg:item.g,gw:1,w:Math.abs(item.wind),wind:item.wind<0?'suction':'pressure'};
}
function update(){$('#printReport').innerHTML='';syncLayers();syncProfileType();align();ProfileKit.renderBendingAlerts();try{if(!$('#form').checkValidity())throw Error('Corrigez les champs incomplets ou hors limites pour recalculer.');const base=get();const v=loadCases?.ELU?{...applyLoadCase(base,loadCases.ELU),sg:loadCases.ELS?.g??base.sg,sq:1}:base;const service=loadCases?.ELS?applyLoadCase(base,loadCases.ELS):{...base,seismic:null,gg:base.sg,gw:base.sq};if(loadCases&&(!loadCases.ELU||!loadCases.ELS))throw Error('Sélectionne un cas ELU et un cas ELS renseignés.');$('#verticalModeNote').textContent=v.verticalMode==='all'?'Chaque connexion verticale est porteuse. Répartition par rigidité axiale EA constante, sans déplacement imposé ; les charges ne sont pas divisées en parts égales.':'Pour chaque pièce verticale, la connexion du haut reprend tout le poids ; les connexions inférieures sont dilatantes suivant Y.';ProfileKit.renderGeometry(v);const r=Facade.calculate(v);r.els=Facade.calculate(service);r.service=r.valid?ServiceKit.analyse(service,r.els):null;r.elastic=ProfileKit.renderChecks(v,r);current={v,r,loadCases};$('#area').textContent=fmt(r.A,'m²');$('#ecc').textContent=num(r.e*1000,0)+' mm';$('#seismicModelNotice').hidden=!v.seismic;$('#seismicModelNotice').textContent=v.seismic?'Cas sismique · '+fmt(v.seismic.sign*v.seismic.force)+' suivant X · '+fmt(r.qx,'kN/m²')+' · ELS sous vent':'';$('#loadTag').textContent=loadCases?loadCases.ELU.name+' / '+loadCases.ELS.name:v.seismic?'Séisme · force de calcul / ELS vent':'ELU γG '+num(v.gg,2)+' · γQ '+num(v.gw,2)+' / ELS γG '+num(v.sg,2)+' · γQ '+num(v.sq,2);if(selected!=='critical'&&!r.consoles.some(c=>String(c.id)===selected))selected='critical';$('#consoleSelect').innerHTML='<option value="critical">Console critique · forces + moments (indicateur D)</option>'+r.consoles.map(c=>`<option value="${c.id}">C${c.id+1} · Y ${num(c.y,2)} m / Z ${num(c.z,2)} m</option>`).join('');$('#consoleSelect').value=selected;$('#spliceInfo').innerHTML=r.splices.map((sp,i)=>`<div><b>F${i+1}</b> · ${sp.pieces.length} pièce(s) par ligne · ${sp.positions.length} raccord(s)${sp.off?` dont ${sp.off} entre appuis`:''} · ${sp.joint==='continuous'?'raccords rigides':'raccords libres'}</div>`).join('');$('#error').hidden=r.valid;$('#error').textContent=r.valid?'':r.issues.slice(0,5).join(' ')+' Modifiez la longueur, recoupez la première pièce ou définissez un raccord réellement capable de transmettre les moments.';renderSelection();if(r.valid)method(v,r);else $('#method').innerHTML='<p>Géométrie affichée, mais aucun effort ne peut être validé : une ou plusieurs pièces n’ont pas deux appuis transversaux. Le schéma statique reste visible pour corriger le calepinage.</p>';saveLocalModel();}catch(e){parameterError(e.message);}window.TrameSettings?.sync();window.TrameStudy?.sync();syncAttestation();}
function parameterError(message){current=null;$('#error').hidden=false;$('#error').textContent=message;for(const id of ['metrics','results','method','diagram','spliceInfo','sectionDiagram','consoleEnvelope','allConsoles','printReport',...railOutputIds()])$('#'+id).innerHTML='';$('#area').textContent='—';$('#ecc').textContent='—';$('#resultFoot').textContent='';$('#consoleSelect').innerHTML='';$('#selectedInfo').textContent='Résultats indisponibles pour ces paramètres.';}
function renderSelection(){if(!current)return;const {v,r}=current,c=picked();if(!r.valid){$('#metrics').innerHTML='';$('#results').innerHTML='<p style="padding:22px">Aucun effort affiché : corrigez le profil instable.</p>';$('#consoleEnvelope').innerHTML='';$('#resultFoot').textContent='';$('#selectedInfo').textContent='Géométrie affichée, calcul bloqué.';draw(v,r,c);return;}$('#selectedInfo').textContent=`C${c.id+1} · Y = ${num(c.y,2)} m · Z = ${num(c.z,2)} m. Actions simultanées transmises au béton. D = ${num(c.demand)} kN équivalents ; indicateur de sélection, pas un taux de résistance.`;$('#metrics').innerHTML=[['Nx · normal au béton','↗',c.Nx,'kN','+ traction / − compression'],['Vy · cisaillement vertical','↓',c.Vy,'kN','Vz = 0 · pas de charge latérale Z'],['Mz · moment au béton','↻',c.Mz,'kN·m','Mz = e × Vy · My = 0']].map(a=>`<div class="metric"><span class="symbol">${a[1]}</span><label>${a[0]}</label><strong>${num(a[2])}<small>${a[3]}</small></strong><p>${a[4]}</p></div>`).join('');draw(v,r,c);renderTable();renderConsoleEnvelope(v,r);renderAllConsoles(v,r);}
function table(headers,rows){return '<table><thead><tr>'+headers.map(h=>`<th>${h}</th>`).join('')+'</tr></thead><tbody>'+rows.map(a=>'<tr>'+a.map((val,i)=>`<td>${i===0&&Array.isArray(val)?val[0]+'<small>'+val[1]+'</small>':val}</td>`).join('')+'</tr>').join('')+'</tbody></table>';}
function renderTable(){if(!current||!current.r.valid)return;const {v,r}=current,c=picked(),j=r.jointCritical;let html='';if(tab==='anchors'){html=table(['1. Console → béton','Nx','Vy','Vz','My','Mz'],[[['C'+(c.id+1),`Y ${num(c.y,2)} m / Z ${num(c.z,2)} m`],fmt(c.Nx),fmt(c.Vy),fmt(c.Vz),fmt(c.My,'kN·m'),fmt(c.Mz,'kN·m')]]);html+=`<div class="boltDetail"><h3>Vis d’ancrage · une rangée verticale centrée</h3><div class="boltContent">${anchorSVG(v,r)}<div><p>Hauteur console : <b>${num(v.h,0)} mm</b><br>${v.bolts} vis${v.bolts>1?' · entraxe '+num(v.pitch,0)+' mm':''}<br>Bras de levier vis extrême / bord opposé : <b>${num(r.lever*1000,0)} mm</b></p><p>Traction estimée, vis extrême : <b>${fmt(c.T)}</b><br>Cisaillement estimé par vis : <b>${fmt(c.boltV)}</b></p></div></div></div>`;$('#resultFoot').textContent='Estimation conservative : Tvis extrême = max(0, Nx) + |Mz| / a ; Vvis = |Vy| / n. Compression au bord opposé et traction sur la vis extrême, suivant le signe du moment Mz. Sans effet de levier de platine ni vérification de résistance. La hauteur ne modifie pas le moment extérieur, elle modifie le bras de levier.'; }else if(tab==='joints'){html=table(['Liaison','Nx','Vy','Vz'],[[['2. F1 → console C'+(c.id+1),'Actions globales au nu de la console'],fmt(c.Nx),fmt(c.Vy),fmt(c.Vz)],...(j?[[['3. F2 → F1 · J'+(j.id+1),`Y ${num(j.y,2)} / Z ${num(j.z,2)} m`],fmt(j.Nx),fmt(j.Vy),fmt(j.Vz)]]:[])]);html+=`<div class="boltDetail"><p class="micro annotation">Couple local à résoudre : Mz(F1/console) = ${fmt(c.MzLocal,'kN·m')}${j?' ; Mz(F2/F1) = '+fmt(j.MzLocal,'kN·m'):'. Revêtement fixé directement sur F1 ; aucune liaison F2/F1'}. Une rotule parfaite ne transmet pas ce couple ; efforts par vis non déterminés.</p></div>`;$('#resultFoot').textContent='Actions globales : Nx positif vers le revêtement, Vy négatif vers le bas. Vz = 0. Les efforts sont par liaison, pas par vis.'; }else{html=table(['Élément · axes locaux','N max |·| (kN)','My max |·| (kN·m)','Mz max |·| (kN·m)'],r.railResults.map((rr,i)=>{const e=ProfileKit.localEnvelope(rr.spans);return[[`Filière ${i+1}`,`${rr.orientation==='H'?'x local = +Z global':'x local = +Y global'} · ${i?v.p2:v.p1}`],...['N','My','Mz'].map(k=>num(Math.abs(e[k].value)))];}));$('#resultFoot').textContent='ELU · enveloppes des efforts primaires dans le repère local droit de chaque barre : x longitudinal, y vers +X global, z = x × y. Torsion et couples locaux d’excentricité exclus. Les diagrammes portent sur une même ligne et pièce, sous le cas représenté. Les déplacements ci-dessous sont calculés séparément au cas ELS.';}

$('#results').innerHTML=html;}
function anchorSVG(v,r){const top=picked().Mz<=0,extreme=top?v.bolts-1:0,contact=top?135:25,anchor=80-(extreme-(v.bolts-1)/2)*v.pitch/v.h*110;let dots='';for(let i=0;i<v.bolts;i++){const z=(i-(v.bolts-1)/2)*v.pitch/v.h*110;dots+=`<circle cx="85" cy="${80-z}" r="4" fill="${i===extreme?'#c97143':'white'}" stroke="#61776b"/>`;}return `<svg viewBox="0 0 220 165" role="img" aria-label="Hauteur de console et disposition verticale des vis"><rect x="55" y="25" width="60" height="110" fill="#e8ece3" stroke="#8e9d8a"/>${dots}<path d="M42 25H32V135H42 M125 ${contact}H142" fill="none" stroke="#a1aaa0"/><text data-dimension-mm x="10" y="84" fill="#7e897c" font-size="9">${num(v.h,0)}</text><circle cx="105" cy="${contact}" r="4" fill="#72959a"/><path d="M155 ${anchor}h10V${contact}h-10" fill="none" stroke="#c97143"/><text x="174" y="100" fill="#b16c46" font-size="10">a</text><text x="40" y="156" font-size="9" fill="#7e897c">Vue sur béton · cotes en mm</text></svg>`;}
function frenchMethod(v,r){$('#method').innerHTML=`<ol>
<li><b>Deux repères.</b> Global droit : X normal au béton vers le revêtement, Y vers le haut, Z vers la gauche. Un poids −Y déporté vers +X donne Mz négatif au béton. Local droit des profilés : x longitudinal (+Z global pour une horizontale, +Y global pour une verticale), y = +X global, z = x × y (+Y global pour H, −Z global pour V). N, My, Mz, Vy, Vz des filières sont locaux ; les actions des consoles sont globales.</li>
<li><b>Géométrie et pièces.</b> ${v.nx} × ${v.nz} trames, largeur Z ${mm(r.W)} / hauteur Y ${mm(r.H)} mm. F1 (${v.sections[0].p.fold.type}) est alignée sur les consoles. ${v.hasF2?'Les positions F2 et la dernière bande de rive sont conservées exactement.':'Configuration F1 seule : le revêtement se fixe sur la face extérieure du L, sans profondeur F2.'} Les raccords libres séparent les pièces ; un raccord rigide crée une seule pièce mécanique continue. La rotule d’appui ne coupe pas la continuité de la poutre. Sous un raccord libre F1 situé à un croisement, la force ponctuelle est répartie par moitié entre les deux pièces : détail à confirmer.</li>
<li><b>Reprise verticale choisie.</b> ${v.verticalMode==='all'?'Toutes les connexions sont porteuses suivant Y, sans déplacement imposé. Répartition par barre axiale EA constante : moitié du poids d’une travée uniformément chargée à chaque extrémité ; force ponctuelle partagée selon les rigidités EA/L vers les appuis voisins ; porte-à-faux repris par l’appui adjacent. Ce partage n’est pas une division égale entre toutes les connexions.':'Seule la connexion supérieure de chaque pièce verticale bloque Y et reprend son poids total ; les connexions inférieures sont dilatantes suivant Y. Un porte-à-faux au-dessus du point fixe peut être comprimé. Les consoles dilatantes peuvent avoir Vy = Mz = 0.'} Dans les deux modes, tous les appuis reprennent l’action normale suivant X. Un raccord rigide crée une seule pièce mécanique continue ; un raccord libre sépare les pièces.</li>
<li><b>ELU et ELS indépendants.</b> ELU : γG = ${num(v.gg,2)}, γQ = ${num(v.gw,2)} ; g = ${fmt(r.g,'kN/m²')}, ${v.seismic?'séisme équivalent':'vent'} = ${fmt(r.qx,'kN/m²')}. ELS : γG = ${num(v.sg,2)}, γQ = ${num(v.sq,2)} ; g = ${fmt(r.els.g,'kN/m²')}, vent = ${fmt(r.els.qx,'kN/m²')}. Chaque cas repart des charges non pondérées. Les efforts et vérifications de résistance sont ELU ; les déplacements sont ELS. Aucune combinaison réglementaire ni poids propre de l’ossature n’est ajouté automatiquement.</li>
<li><b>Flexion primaire.</b> Euler–Bernoulli, EI constant par ligne et appuis transversaux rigides à rotations libres. ${v.hasF2?'Charges F2 transmises à F1, puis aux consoles, avec signes conservés.':'Revêtement directement sur F1 : q réparti par largeur tributaire aux mi-distances entre lignes F1, avec demi-bandes aux rives. Aucun calcul ou croisement F2.'} Nœuds aux charges ponctuelles et aux appuis, matrice de rigidité par bande ; champs de moment quadratiques et cisaillement linéaires exacts par intervalle. My local = −B(poids) sur H, Mz local = −B(vent) sur H/V ; dMy/dx = Vz et dMz/dx = −Vy. Les extrema et limites unilatérales sont conservés.</li>
<li><b>Section L.</b> ${v.sections[0].p.shape==='T'?'T non plié à angles vifs : aile H×tf et âme (B−tf)×tw, aire et inerties par intégration du contour. Wy=Iy/zmax, Wz=Iz/ymax. Cisaillement moyen de Jourawski VQ/(Ib), aux interfaces et au centre de gravité. Pas de contrôle d’outillage ni de pliage pour le T.':v.sections[0].restrained?'Mode maintenu, demandé pour ce modèle : flexion non déviée suivant les axes géométriques locaux, avec σenv = |N|/A + |My|/Wy + |Mz|/Wz, Wy = Iy/zmax et Wz = Iz/ymax. Le maintien empêche la courbure croisée et la torsion ; ses réactions complémentaires et sa résistance ne sont pas dimensionnées. Le seul blocage en torsion ne suffirait pas à supprimer la flexion déviée.':'Mode libre : flexion déviée traitée par le tenseur local Iy / Iz / Iyz.'} Pour Z et Ω, le tenseur local complet est utilisé. Contrôle élastique brut uniquement, sans classes, stabilité, section efficace ou carte des tensions.</li>
<li><b>Déplacements ELS.</b> Module E du matériau saisi. Champ de déplacement exact quartique sous charge uniforme, avec rotations de nœuds et continuité par pièce. L maintenu : rigidités E·Iy et E·Iz séparées. Autres sections / L libre : souplesse couplée inverse du tenseur. Allongement axial interne par intégration de N/(E·A), déplacement nul aux appuis porteurs du mode choisi. Seule la déformation suivant X global est affichée. Les maxima de composantes et de norme sont recherchés par racines polynomiales. Valeurs relatives aux appuis de chaque filière : ${v.hasF2?'les mouvements de F1, des consoles et des ancrages ne sont pas cumulés à ceux de F2.':'les mouvements de console/ancrage ne sont pas cumulés à ceux de F1.'} Déformations de cisaillement, glissements, torsion et effets locaux exclus ; sans limite prescrite, aucune conformité ELS n’est déclarée.</li>
<li><b>Excentricité et ancrages.</b> e = ${v.consoleLength} + ${v.edgeOffset} + ${v.d2} = ${mm(r.e)} mm. Au béton Mz = e·Vy ; My = 0 dans le détail centré. Couples locaux à résoudre : ${v.hasF2?'Mz(F2/F1) = Vy·d2 ; ':''}Mz(F1/console) = Vy·(a+d2), a = ${v.edgeOffset} mm, avec d2 = ${v.d2} mm. Ils ne sont pas transmis par une rotule parfaite. Bras de levier d’ancrage a = ${mm(r.lever)} mm, Tvis = max(0,Nx) + |Mz|/a, Vvis = |Vy|/${v.bolts}. Estimation conservative, sans calcul de platine ou de résistance du béton/ancrage.</li>
<li><b>Console critique.</b> D = √(Nx²+Vy²+Vz²+(My/a)²+(Mz/a)²), a bras de levier d’ancrage. Indicateur de demande sans résistance, avec forces et moments simultanés ; les enveloppes par composante peuvent concerner des consoles différentes. Équilibre ELU : ΣNx = ${fmt(r.totals.Nx)}, ΣVy = ${fmt(r.totals.Vy)}, ΣMz = ${fmt(r.consoles.reduce((s,c)=>s+c.Mz,0),'kN·m')}.</li></ol>`;}
$('#form').addEventListener('input',handleParameters);$('#form').addEventListener('change',handleParameters);$('#consoleSelect').onchange=()=>{selected=$('#consoleSelect').value;renderSelection();};
$$('[data-wind]').forEach(b=>b.onclick=()=>{wind=b.dataset.wind;$$('[data-wind]').forEach(x=>x.classList.toggle('active',x===b));update();});$$('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;$$('[data-view]').forEach(x=>x.classList.toggle('active',x===b));if(current)draw(current.v,current.r,picked());});$$('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;$$('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));renderTable();});$('#reset').onclick=()=>{consoleNumbers.checked=false;ProfileKit.restoreInputs(defaults);ids.forEach(k=>$('#'+k).value=defaults[k]);selected='critical';wind='suction';seismic=null;$$('[data-wind]').forEach(x=>x.classList.toggle('active',x.dataset.wind===wind));update();};
const annexParent=location.origin;
const requestProjectAnnexes=()=>new Promise((resolve,reject)=>{
 if(window.parent===window||new URLSearchParams(location.search).get('sottasAnnexes')!=='1'){resolve({});return;}
 const request=crypto.randomUUID();
 const timeout=setTimeout(()=>finish(Error('Le chargement des annexes a expiré.')),90000);
 function finish(error,value){
  clearTimeout(timeout);
  window.removeEventListener('message',receive);
  if(error)reject(error);else resolve(value);
 }
 function receive(event){
  const data=event.data;
  if(event.origin!==annexParent||event.source!==window.parent||data?.type!=='sottas-annex-print-result'||data.request!==request)return;
  if(data.error)finish(Error(data.error));else finish(null,data);
 }
 window.addEventListener('message',receive);
 window.parent.postMessage({type:'sottas-annex-print',request},annexParent);
});
const reviewText='J’ai pris connaissance du fait que ce calcul est automatisé et que ses résultats peuvent comporter des erreurs. J’ai vérifié les données, les hypothèses et les résultats par des contrôles de plausibilité indépendants de l’outil. J’assume la responsabilité de ce calcul et de l’utilisation de ses résultats.';
const reviewStorage=sottasStorageKey+':attestation';
const hostReview=new URLSearchParams(location.search).get('sottasMenu')==='1';
let connectionConfiguration,connectionConfigurationReady=!hostReview;
function currentSignature(){
 if(!current?.r.valid||hostReview&&(!window.TrameStudy||!connectionConfigurationReady))return '';
 let hash=0x811c9dc5;
 const inputs=JSON.stringify(hostReview?[current.v,loadCases,window.TrameStudy.capture(),...(connectionConfiguration?[connectionConfiguration]:[])]:current.v);
 for(const char of inputs)hash=Math.imul(hash^char.codePointAt(0),16777619);
 return hash.toString(36);
}
let savedAttestation='';
try{savedAttestation=localStorage.getItem(reviewStorage)??'';}catch{}
const isAttested=()=>Boolean(savedAttestation)&&savedAttestation===currentSignature();
function syncAttestation(){
 if(hostReview&&(!window.TrameStudy||!connectionConfigurationReady))return;
 const signature=currentSignature();
 if(savedAttestation&&savedAttestation!==signature){
  savedAttestation='';
  try{localStorage.removeItem(reviewStorage);}catch{}
 }
 if(sottasElement&&window.parent!==window)
  window.parent.postMessage({type:'sottas-ventile-validation',signature,validated:isAttested()},annexParent);
}
const review=document.createElement('dialog');
review.innerHTML='<form method="dialog"><h2>Contrôle de plausibilité</h2><label class="attestation-check"><input type="checkbox" required><span>'+
 reviewText.split('. ').map((line,i)=>'<span>'+line+(i<2?'.':'')+'</span>').join('')+
 '</span></label><button value="cancel" formnovalidate>Fermer</button> <button value="saved">Enregistrer l’attestation</button> <button class="attestation-print" value="accepted">Confirmer et imprimer le rapport</button></form>';
document.body.append(review);
const openReview=()=>{
 if(!current?.r.valid){$('#error').scrollIntoView({behavior:'smooth'});return;}
 if(review.open)return;
 review.returnValue='';
 review.querySelector('input').checked=isAttested();
 review.showModal();
};
const reviewTab=document.createElement('button');
reviewTab.type='button';reviewTab.textContent='Contrôle de plausibilité';reviewTab.onclick=openReview;
if(window.parent===window)$('#studyNav').append(reviewTab);
$('#print').hidden=true;
$('#print').style.display='none';
window.addEventListener('message',event=>{
 if(event.source!==window.parent||event.origin!==annexParent)return;
 const message=event.data;
 if(message?.type==='sottas-open-review')openReview();
 if(message?.type==='sottas-ventile-connections'){
  const config=message.config??{};
  connectionConfiguration=Object.keys(config).length?config:undefined;
  connectionConfigurationReady=true;
  syncAttestation();
 }
 if(message?.type==='sottas-ventile-status')syncAttestation();
 if(message?.type==='sottas-ventile-attest'){
  if(message.signature===currentSignature()&&current?.r.valid){
   savedAttestation=message.checked?currentSignature():'';
   try{localStorage.setItem(reviewStorage,savedAttestation);}catch{}
  }
  syncAttestation();
 }
 if(message?.type==='sottas-ventile-print'&&isAttested())$('#print').click();
 if(message?.type==='sottas-ventile-archive'&&isAttested())void archiveVentile(message.request);
});
review.addEventListener('close',()=>{
 if(!['accepted','saved'].includes(review.returnValue)||!current?.r.valid)return;
 savedAttestation=currentSignature();
 try{localStorage.setItem(reviewStorage,savedAttestation);}catch{}
 syncAttestation();
 if(review.returnValue==='accepted')$('#print').click();
});
let printContext={},reportOpeningModule;
function preparePrint(){
 if(!current?.r.valid||!isAttested()){$('#printReport').replaceChildren();return;}
 window.TrameI18n?.apply();
 buildPrintReport(current.v,current.r);
 window.TrameI18n?.apply();
 if(typeof printContext.markup==='string')$('#printReport').insertAdjacentHTML('beforeend',printContext.markup);
 $('#printReport').insertAdjacentHTML('beforeend','<section><h2>Contrôle de plausibilité</h2><p>Contrôle de plausibilité confirmé.</p></section>');
 reportOpeningModule?.installReportOpening($('#printReport'),printContext.reportProject??{},'Rapport statique · Façade ventilée',printContext.record);
}
async function archiveVentile(request){
 const button=$('#print');
 if(button.disabled){
  window.parent.postMessage({type:'sottas-ventile-archive-result',request,error:'Un rapport est déjà en cours de préparation.'},annexParent);
  return;
 }
 button.disabled=true;
 try{
  [printContext,reportOpeningModule]=await Promise.all([requestProjectAnnexes(),import('./report-opening.mjs')]);
  if(!current?.r.valid||!isAttested())throw Error('Attestation de plausibilité requise.');
  preparePrint();
  const css=await Promise.all([...document.querySelectorAll('link[rel="stylesheet"]')].map(async link=>{
   const response=await fetch(link.href);
   if(!response.ok)throw Error('Mise en page du rapport indisponible.');
   return (await response.text()).replaceAll('@media print','@media all');
  }));
  if(!isAttested())throw Error('Attestation de plausibilité requise.');
  const markup=$('#printReport').innerHTML;
  const html='<!doctype html><html lang="'+document.documentElement.lang+'"><meta charset="utf-8"><title>Rapport statique · Façade ventilée</title><style>'+
   css.join('\n')+'</style><body><div id="printReport">'+markup+'</div></body></html>';
  window.parent.postMessage({type:'sottas-ventile-archive-result',request,html},annexParent);
 }catch(error){
  window.parent.postMessage({type:'sottas-ventile-archive-result',request,error:error.message},annexParent);
 }finally{button.disabled=false;printContext={};}
}
$('#print').onclick=async()=>{
 if(!current?.r.valid){$('#error').scrollIntoView({behavior:'smooth'});return;}
 const button=$('#print');
 if(button.disabled)return;
 if(!isAttested()){
  review.returnValue='';review.querySelector('input').checked=false;
  if(!review.open)review.showModal();
  return;
 }
 button.disabled=true;
 try{
  [printContext,reportOpeningModule]=await Promise.all([requestProjectAnnexes(),import('./report-opening.mjs')]);
  if(!current?.r.valid||!isAttested())return;
  preparePrint();
  await Promise.all([...document.querySelectorAll('#printReport .annex-print-page img,#printReport .report-opening img')].map(img=>img.decode()));
  const {printPaginatedClone}=await import('../report-pagination.mjs?v=toles-fixations');
  await printPaginatedClone(window);
 }catch(error){alert('Impression interrompue : '+error.message);}
 finally{button.disabled=false;printContext={};}
};
window.addEventListener('beforeprint',preparePrint);
function download(content,type,name){const url=URL.createObjectURL(new Blob(['\ufeff'+content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('#csv').onclick=()=>{if(!current||!current.r.valid)return;const {v,r}=current;
 const consoleRows=(caseName,rc)=>[[caseName+' — CONSOLES GLOBALES'],['Console','Y hauteur m','Z largeur m','Nx kN','Vy kN','Vz kN','My kN.m','Mz kN.m','Tvis kN','Vvis kN','D kN'],...rc.consoles.map(c=>['C'+(c.id+1),c.y,c.z,c.Nx,c.Vy,c.Vz,c.My,c.Mz,c.T,c.boltV,c.demand])];
 const rows=[...(v.seismic?[['Cas sismique',v.seismic.label,v.seismic.sign*v.seismic.force,'kN suivant X']]:[]),['TRAME - Atelier façade v4.3 — Structure de façade ventilée — ELU / ELS'],['GLOBAL','X normal, Y haut, Z gauche. Droit.'],['LOCAL','x dans barre (+Z H / +Y V), y=+X, z=x×y. Droit.'],['HYPOTHESE VERTICALE',v.verticalMode==='all'?'Toutes les connexions porteuses, répartition par rigidité axiale EA constante':'Connexion supérieure seule, connexions inférieures dilatantes Y'],['PARAMETRES'],...Object.entries(v).filter(([k])=>k!=='sections'),...v.sections.flatMap(p=>[['SECTION F'+p.k,'Iy/Iz/Iyz et Wy/Wz locaux'],['A mm2',p.A],['Iy mm4',p.Iy],['Iz mm4',p.Iz],['Iyz mm4',p.Iyz],['Wy mm3',p.Wy],['Wz mm3',p.Wz],['E MPa',p.E],['Maintien flexion',p.restrained?'Non déviée, maintien imposé':'Tenseur complet']]),...consoleRows('ELU',r),...consoleRows('ELS',r.els),[v.hasF2?'F2 F1 — ELU GLOBAL':'F1 SEULE — revêtement directement sur F1'],['Liaison','Y m','Z m','Nx kN','Vy kN','Vz kN','Mz local liaison kN.m'],...r.joints.map(j=>['J'+(j.id+1),j.y,j.z,j.Nx,j.Vy,j.Vz,j.MzLocal]),...csvDiagrams(v,r),['CONTROLE ELASTIQUE ELU'],['Filière','Critère','Taux','Ligne/pièce','x local m'],...r.elastic.flatMap((rep,k)=>rep.rows.map((row,i)=>['F'+(k+1),['N et flexion','Vy','Vz','VM'][i],row.eta,row.s.label,row.x])),['DEFORMATION ELS — X global uniquement, relative aux appuis'],['Filière','Composante globale','Extrême signé mm','Ligne/pièce','x local m'],...r.service.map((rep,k)=>['F'+(k+1),'X global (y local)',rep.peaks.y.value,rep.peaks.y.s.label,rep.peaks.y.x]),['LIMITES','Torsion, couples excentrés et mouvements cumulés des appuis non calculés ; maintien du L à justifier. Sans verdict de conformité ELS.']];
 download(rows.map(row=>row.map(c=>'"'+String(c).replaceAll('"','""')+'"').join(';')).join('\r\n'),'text/csv;charset=utf-8','trame-elu-els.csv');};
$$('[data-expand]').forEach(button=>button.onclick=()=>{const source=$('#'+button.dataset.expand);if(!source||!source.innerHTML)return;$('#dialogDrawing').innerHTML=source.outerHTML;$('#drawingDialog').showModal();});
for(let k=0;k<2;k++){for(const kind of ['Line','Index'])$('#profile'+kind+(k+1)).onchange=()=>{profileFamily=k;if(kind==='Line')lineChoice[k]=$('#profileLine'+(k+1)).value;else profileIndex[k]=Number($('#profileIndex'+(k+1)).value);if(current)draw(current.v,current.r,picked());};}
$$('[data-place]').forEach(button=>button.onclick=()=>{if(!current)return;const [family,mode]=button.dataset.place.split(':'),sp=current.r.splices[Number(family)-1],supportList=Number(family)===1?current.r.cpos:current.r.f1pos;const candidates=mode==='support'?supportList:supportList.slice(0,-1).map((p,i)=>(p+supportList[i+1])/2);const feasible=candidates.filter(p=>p>1e-7&&p<sp.L-1e-7&&p<=sp.len+1e-7);if(!feasible.length){$('#error').hidden=false;$('#error').textContent='Aucun raccord de ce type ne permet une première pièce de longueur inférieure ou égale à la longueur de fabrication.';return;}$('#first'+family).value=String(feasible[feasible.length-1]*1000);update();});
try{const saved=JSON.parse(localStorage.getItem(sottasStorageKey));if(saved){consoleNumbers.checked=saved.showConsoleNumbers===true;ProfileKit.restoreInputs(saved);ids.forEach(k=>{if(saved[k]!==undefined)$('#'+k).value=saved[k];});seismic=validSeismic(saved.seismic)?saved.seismic:null;wind=saved.wind==='pressure'?'pressure':'suction';$$('[data-wind]').forEach(x=>x.classList.toggle('active',x.dataset.wind===wind));}}catch{}update();

function railOutputIds(){return [1,2].flatMap(k=>['railSection'+k,'elasticResults'+k,'serviceResults'+k,...['W','G'].flatMap(load=>['plots'+k+load,'staticDiagram'+k+load,'staticInfo'+k+load])]);}
function renderConsoleEnvelope(v,r){const keys=[['Nx','|Nx|','kN'],['Vy','|Vy|','kN'],['Mz','|Mz|','kN·m'],['T','Traction vis','kN'],['boltV','Cisaillement vis','kN']];$('#consoleEnvelope').innerHTML='<div class="cardhead"><h2>Enveloppes de toutes les consoles</h2><span class="small">Maxima indépendants</span></div>'+table(['Composante','Console gouvernante','Maximum'],keys.map(([key,label,unit])=>{const c=r.consoles.reduce((a,b)=>Math.abs(b[key])>Math.abs(a[key])?b:a);return[label,'C'+(c.id+1),fmt(Math.abs(c[key]),unit)];}))+'<p class="tableFoot">Sélection automatique par D = √(Nx² + Vy² + Vz² + (My/a)² + (Mz/a)²), où a est le bras de levier d’ancrage. D compare les demandes en traction, compression, cisaillement et moment ; ce n’est pas une vérification de résistance. Les maxima du tableau peuvent concerner des consoles différentes.</p>';}

function csvDiagrams(v,r){const keepFamily=profileFamily,keepLoad=loadChoice,out=[];for(let k=0;k<v.sections.length;k++){profileFamily=k;for(const load of ['wind','gravity']){loadChoice=load;const t=studied(v,r);out.push(['DIAGRAMMES F'+(k+1),t.section.label,load,'Courbes d’une même ligne/pièce. Signes des diagrammes locaux.']);if(t.axial){out.push(['Effort normal','N','s m','kN']);const a=t.section.axialModel;for(const x of [...new Set([0,a.L,...a.supports,...a.points.map(p=>p.x)])].sort((a,b)=>a-b))for(const side of ['left','right'])out.push(['N','N',x,ProfileKit.axial(t.section,x,side),side]);}else{out.push(['Moment',t.mAxis,'s m','kN.m'],...Facade.diagram(t.beam,'M',t.mFactor).points.map(p=>['M',t.mAxis,p.x,p.value]),['Cisaillement',t.vAxis,'s m','kN'],...Facade.diagram(t.beam,'V',t.vFactor).points.map(p=>['V',t.vAxis,p.x,p.value]));}}}profileFamily=keepFamily;loadChoice=keepLoad;return out;}

function syncLayers(){const one=$('#layers').value==='one';for(const id of ['f2Geometry','f2Profile']){$('#'+id).hidden=one;$('#'+id).disabled=one;}$('#railColumn2').hidden=one;$('#f2Legend').hidden=one;$('.railBoard').classList.toggle('single',one);$('#installNote').innerHTML=($('#shape1').value==='U'?'Base extérieure du U = bord de console + <b>'+num(Number($('#edgeOffset').value),1)+' mm</b>. Deux ailes vers le béton. ':$('#shape1').value==='T'?'Face extérieure du profilé T = bord de console + <b>'+num(Number($('#edgeOffset').value),1)+' mm</b>. Âme insérée dans la console. ':'Face extérieure de l’équerre = bord de console + <b>'+num(Number($('#edgeOffset').value),1)+' mm</b>. Pli côté revêtement ; retour inséré dans la console. ')+(one?'Revêtement fixé directement sur cette face.':'Z / Ω fixé sur cette face.');$('#layersNote').textContent=one?'Revêtement fixé directement sur F1 ; charges réparties selon les largeurs tributaires des lignes F1.':'Revêtement porté par F2 ; descente de charges F2 → F1 → consoles.';if(one)profileFamily=0;}

function syncProfileType(){const tee=$('#shape1').value==='T';for(const id of ['foldThickness1','foldTool1'])$('#'+id).hidden=tee;for(const id of ['t1','tool1'])$('#'+id).disabled=tee;$('#lRestraint').hidden=$('#shape1').value!=='L';$('#lRestraintNote').hidden=$('#shape1').value!=='L';$('#restraint1').disabled=$('#shape1').value!=='L';$('#teeDimensions').hidden=!tee;for(const id of ['tw1','tf1'])$('#'+id).disabled=!tee;}
function renderAllConsoles(v,r){$('#allConsoles').innerHTML=table(['C','Y m','Z m','Nx','Vy','Mz','Tvis','Vvis'],r.consoles.map(c=>['C'+(c.id+1),num(c.y,2),num(c.z,2),num(c.Nx),num(c.Vy),num(c.Mz),num(c.T),num(c.boltV)]));}
function method(v,r){if(window.TrameI18n&&TrameI18n.lang!=='fr')$('#method').innerHTML=TrameI18n.method(v,r);else frenchMethod(v,r);}
window.TrameApp={syncAttestation,setLoadCases:cases=>{if(JSON.stringify(loadCases)===JSON.stringify(cases))return;loadCases=cases;$('#w').required=!cases;const displayed=$('#display-w');if(displayed)displayed.required=!cases;update();},setActions:values=>{if(values.seismic!==undefined)seismic=validSeismic(values.seismic)?values.seismic:null;if(values.mass!==undefined){if(!Number.isFinite(values.mass)||values.mass<0)return;$('#g').value=String(values.mass);$('#gu').value='kg';}if(values.pressure!==undefined){if(!Number.isFinite(values.pressure)||values.pressure<0)return;$('#w').value=String(values.pressure);}if(['pressure','suction'].includes(values.wind)){wind=values.wind;$$('[data-wind]').forEach(x=>x.classList.toggle('active',x.dataset.wind===wind));}update();},capture:()=>({settings:window.TrameSettings?.capture(),showConsoleNumbers:consoleNumbers.checked,params:Object.fromEntries(ids.map(k=>[k,$('#'+k).value])),wind,seismic}),restore:record=>{consoleNumbers.checked=record.showConsoleNumbers===true;window.TrameSettings?.restore(record.settings||{});const saved={edgeOffset:25,...(record.params||record)};ProfileKit.restoreInputs(saved);ids.forEach(k=>{if(saved[k]!==undefined)$('#'+k).value=String(saved[k]);});seismic=validSeismic(record.seismic)?record.seismic:null;wind=record.wind==='pressure'?'pressure':'suction';selected='critical';$$('[data-wind]').forEach(x=>x.classList.toggle('active',x.dataset.wind===wind));update();},refresh:update,getState:()=>current};

if(new URLSearchParams(location.search).get('printReport')==='1')window.addEventListener('load',()=>$('#print').click(),{once:true});
