function snowMu1(angle,blocked=false){return blocked?.8:angle<=30?.8:angle<60?.8*(60-angle)/30:0}
function snowMu2(angle){return Math.min(1.6,.8+.8*angle/30)}
function largeRoofMu(length,depth,pitch){return length>20&&depth>20&&pitch<10?Math.min(1,.8+.04*(Math.max(length,depth)-20)):.8}
function snowZone(name,length,width,muStart,muEnd=muStart){return {name,length,width,muStart,muEnd}}
function snowModel(s){
 const issues=[],warnings=[],h0=s.snowInput==='reference'?s.snowH0:s.altitude+ +s.correction;
 if(!s.snowMapOK)issues.push('Confirmer h₀ ou la correction d’altitude sur la carte SIA actuelle.');
 if(!Number.isFinite(s.altitude)||s.altitude<0||s.altitude>2000)issues.push('Altitude à renseigner entre 0 et 2000 m ; au-delà, une étude spécifique est requise.');
 if(!Number.isFinite(h0)||s.snowInput==='reference'&&h0<0)issues.push('Renseigner une altitude de référence h₀ valide.');
 if(s.snowSpecial)warnings.push('Conditions particulières signalées : les modèles affichés sont des modèles de préparation ; compléter l’étude des effets locaux propres au projet.');
 const sk=snowGround(h0),factor=sk* +s.exposure,mu1=snowMu1(s.pitch,s.snowObstruct),mu2=snowMu1(s.pitch2,s.snowObstruct),L=s.snowLength,run1=s.snowRun1,run2=s.snowRun2,D=s.snowDepth,cases=[];
 const positive=(value,label)=>{if(!Number.isFinite(value)||value<=0)issues.push(label+' doit être strictement positif.');};positive(L,'La longueur de toiture');
 if(!Number.isFinite(+s.exposure)||+s.exposure<=0)issues.push('Vérifier le coefficient d’exposition.');
 const pitch=a=>{if(!Number.isFinite(a)||a<0||a>90)issues.push('Les pentes doivent être comprises entre 0° et 90°.');};
 if(['single','two','multi','stepped'].includes(s.roof)){if(s.roof!=='stepped'||s.upperRoof!=='flat')pitch(s.pitch);positive(run1,'La projection horizontale du versant 1');}
 if(['two','multi'].includes(s.roof)){pitch(s.pitch2);positive(run2,'La projection horizontale du versant 2');}
 if(s.roof==='flat'){
  positive(D,'La profondeur horizontale');const m=largeRoofMu(L,D,0);if(m>.8)warnings.push('Toit plat : μ₁(0°) = 0,8 (figure 2). La figure 4 majore séparément le coefficient retenu à '+m.toFixed(2)+' pour ces grandes dimensions.');
  cases.push({id:'uniform',name:'Toiture plate · répartition uniforme',zones:[{...snowZone('Toiture plate',D,L,m),muBase:.8,dimensionFactor:m/.8}]});
 }else if(s.roof==='single'){
  let m=Math.max(mu1,largeRoofMu(L,run1,s.pitch));if(s.pitch>=10)m=mu1;
  cases.push({id:'uniform',name:'Un pan · modèle uniforme',zones:[snowZone('Versant 1',run1,L,m)]});
 }else if(s.roof==='two'){
  let a=mu1,b=mu2;if(s.pitch<10&&s.pitch2<10){const m=largeRoofMu(L,run1+run2,Math.max(s.pitch,s.pitch2));a=Math.max(a,m);b=Math.max(b,m)}
  cases.push({id:'uniform',name:'Modèle 1 · deux versants chargés',zones:[snowZone('Versant 1',run1,L,a),snowZone('Versant 2',run2,L,b)]},
  {id:'unbalanced1',name:'Modèle 2a · accumulation défavorable sur le versant 2',zones:[snowZone('Versant 1',run1,L,a/2),snowZone('Versant 2',run2,L,b)]},
  {id:'unbalanced2',name:'Modèle 2b · accumulation défavorable sur le versant 1',zones:[snowZone('Versant 1',run1,L,a),snowZone('Versant 2',run2,L,b/2)]});
 }else if(s.roof==='multi'){
  const peak=snowMu2((s.pitch+s.pitch2)/2);
  cases.push({id:'uniform',name:'Modèle 1 · deux modules voisins, répartition uniforme',zones:[snowZone('P1 · extérieur gauche',run1,L,mu1),snowZone('P2 · versant intérieur',run2,L,mu2),snowZone('P3 · versant intérieur',run1,L,mu1),snowZone('P4 · extérieur droit',run2,L,mu2)]},
  {id:'valley',name:'Modèle 2 · accumulation dans la noue étudiée',zones:[snowZone('P1 · extérieur gauche',run1,L,mu1),snowZone('P2 · faîtage → noue',run2,L,0,peak),snowZone('P3 · noue → faîtage',run1,L,peak,0),snowZone('P4 · extérieur droit',run2,L,mu2)]});
  warnings.push('Modèle de deux modules voisins selon la figure 3 : examiner les autres noues et les configurations de rive du projet séparément. Le pic μ₂m est un coefficient total, sans ajout du modèle uniforme.');
 }else if(s.roof==='stepped'){
  positive(D,'La profondeur de toiture basse');positive(s.stepDrop,'La hauteur de décrochement Δh');
  const base=largeRoofMu(L,D,0),ls=2*s.stepDrop,a=Math.min(D,ls),end=base*(1+Math.max(0,1-a/ls));
  const upper=snowZone(s.upperRoof==='flat'?'Toiture supérieure plate':'Versant supérieur vers la toiture basse',run1,L,s.upperRoof==='flat'?largeRoofMu(L,run1,0):mu1);
  cases.push({id:'uniform',name:'Sans amoncellement · référence',zones:[upper,snowZone('Toiture basse',D,L,base)]});
  const zones=[upper,snowZone('Toiture basse · bande d’accumulation 0–'+a.toFixed(2)+' m',a,L,2*base,end)];
  if(D>a)zones.push(snowZone('Toiture basse · hors accumulation',D-a,L,base));
  cases.push({id:'drift',name:'Toiture basse · amoncellement au décrochement',zones,ls,base,lowerResult:factor*base*L*(D+a-a*a/(2*ls)),lowerBase:factor*base*D*L});
  warnings.push('La règle du § 5.3.6 tient compte des éventuels glissements et du transport depuis l’ouvrage supérieur. Ne pas ajouter une seconde masse transférée sans étude spécifique.');
 }else if(s.roof==='custom'){
  positive(D,'La profondeur de toiture');
  if(![s.mu,s.snowPeak].every(v=>Number.isFinite(v)&&v>=0)||s.snowPeak<s.mu)issues.push('Le coefficient de pic doit être supérieur ou égal au coefficient de base, tous deux positifs ou nuls.');
  positive(s.snowDriftLength,'La longueur de la bande d’accumulation');
  const a=Math.min(D,s.snowDriftLength),end=s.mu+(s.snowPeak-s.mu)*Math.max(0,1-a/s.snowDriftLength),zones=[snowZone('Bande locale définie au projet',a,L,s.snowPeak,end)];
  if(D>a)zones.push(snowZone('Hors bande locale',D-a,L,s.mu));
  cases.push({id:'custom',name:'Distribution spécifique justifiée au projet',zones});warnings.push('μ de base, μ de pic et longueur de bande sont des hypothèses du projet, sans détermination normative automatique pour les parapets, équipements ou obstacles.');
 }
 if(!cases.length)issues.push('Choisir une forme de toiture.');
 cases.forEach(c=>{c.zones=c.zones.map(z=>({...z,area:z.length*z.width,qStart:z.muStart*factor,qEnd:z.muEnd*factor,qMean:(z.muStart+z.muEnd)/2*factor,force:(z.muStart+z.muEnd)/2*factor*z.length*z.width}));c.total=c.zones.reduce((v,z)=>v+z.force,0);c.max=Math.max(...c.zones.flatMap(z=>[z.qStart,z.qEnd]));});
 return {issues,warnings,h0,sk,factor,cases,max:cases.length?Math.max(...cases.map(c=>c.max)):0};
}
function snowGraphMarkers(s){
 if(s.roof==='custom')return [];
 const marker=(angle,label,kind='mu1')=>({angle,label,kind,mu:kind==='mu2'?snowMu2(angle):snowMu1(angle),appliedMu:kind==='mu2'?snowMu2(angle):snowMu1(angle,s.snowObstruct)});
 if(s.roof==='flat')return [marker(0,'Toit plat')];
 if(s.roof==='stepped')return [marker(0,'Toiture basse'),marker(s.upperRoof==='flat'?0:s.pitch,'Toiture supérieure')];
 const markers=[marker(s.pitch,'Versant 1')];
 if(['two','multi'].includes(s.roof))markers.push(marker(s.pitch2,'Versant 2'));
 if(s.roof==='multi')markers.push(marker((s.pitch+s.pitch2)/2,'Noue · pente moyenne','mu2'));
 return markers.filter(m=>Number.isFinite(m.angle)&&m.angle>=0&&m.angle<=90);
}
