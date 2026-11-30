import {partialFactors,categories} from './sia260-factors.mjs';
import {reduction, bucklingCurves} from './atelier-poutres/stability.mjs';
import {mcrPresets, curveDiagram} from './atelier-poutres/stability-explain.mjs';

const fmt=value=>Number(value).toLocaleString('fr-CH',{maximumFractionDigits:3});
export function helpTable(host,caption,headings,rows){
 const doc=host.ownerDocument, table=doc.createElement('table');
 table.createCaption().textContent=caption;
 const head=table.createTHead().insertRow();
 for(const heading of headings){
  const cell=doc.createElement('th');
  cell.scope='col';
  cell.textContent=heading;
  head.append(cell);
 }
 const body=table.createTBody();
 for(const values of rows){
  const row=body.insertRow();
  for(const value of values)row.insertCell().textContent=value;
 }
 const wrap=doc.createElement('div');
 wrap.className='site-help-table';
 wrap.append(table);
 host.append(wrap);
}
const stabilityTopics={
 alphaD:['Le déversement est un déplacement latéral de la zone comprimée accompagné d’une rotation de la poutre. Le coefficient d’imperfection αD représente la sensibilité du profil à ce phénomène dans la courbe de réduction.', 'Identifie le procédé sur le certificat ou le plan de fabrication. L’atelier propose 0,21 pour un profil laminé et 0,49 pour un profil soudé. Vérifie également la longueur entre maintiens et le moment critique du tronçon.', 'Pour le même élancement réduit λ̄D au-delà du plateau, augmenter αD diminue χD. Ce dernier multiplie le moment résistant de section. Le moment solliciteur du cas conserve la même valeur.'],
 C1:['C1 traduit l’influence de la forme du diagramme de moment sur le moment critique élastique de déversement Mcr.', 'Repère la position et la distribution des charges et les appuis dans le plan de flexion. Le tableau ci-dessous reprend les préréglages de cet atelier.', 'Dans la formule utilisée, C1 multiplie directement Mcr, toutes les autres entrées étant identiques. Un Mcr plus élevé diminue l’élancement réduit.'],
 C2:['C2 tient compte de l’effet du point d’application de la charge par rapport au centre de cisaillement.', 'Choisis un cas de chargement compatible et renseigne la hauteur signée zg dans le repère indiqué. Les valeurs du tableau supposent k = kw = 1.', 'C2 intervient par le produit C2 × zg. Si la charge passe par le centre de cisaillement, zg = 0 et ce terme s’annule.'],
 k:['k est le facteur de longueur effective pour la rotation latérale aux extrémités du tronçon.', 'Identifie les dispositifs qui maintiennent réellement cette rotation. Les préréglages présentés utilisent k = 1. Documente tout autre choix.', 'La longueur k × LD intervient dans le calcul du moment critique. Un encastrement dans le seul plan des charges ne justifie pas automatiquement une valeur réduite de k.'],
 kw:['kw est le facteur de longueur effective associé au gauchissement de la section aux extrémités.', 'Examine si le détail empêche effectivement les déplacements longitudinaux relatifs des parties de la section. Les préréglages utilisent kw = 1.', 'Dans ce modèle, kw intervient dans la contribution de Iw à Mcr. Lorsque la contribution de Iw est nulle, modifier kw ne change pas cette contribution.'],
 zg:['zg mesure la hauteur signée du point d’application par rapport au centre de cisaillement C.', 'Mesure cet écart en millimètres. L’atelier prend zg positif si la force est dirigée vers C depuis son point d’application et négatif dans le sens opposé.', 'Dans le modèle à coefficients, changer le signe de zg peut transformer l’effet stabilisant du niveau de charge en effet déstabilisant.'],
 Mcr:['Mcr est le moment critique élastique de déversement du tronçon considéré.', 'Pour une saisie manuelle, reprends une analyse qui représente les mêmes maintiens, charges et hauteurs d’application. Conserve sa référence et contrôle l’unité kN·m.', 'Mcr entre au dénominateur dans le calcul de λ̄D au carré. Si Mcr est multiplié par quatre à section inchangée, λ̄D est divisé par deux.'],
 Iw:['La constante Iw décrit la contribution de la section à la rigidité de gauchissement.', 'Reprends la propriété de la section dans l’unité indiquée, ici cm⁶. Joins la référence ou justifie l’estimation géométrique.', 'Une contribution de gauchissement prise en compte peut relever le moment critique du modèle. Décoche son utilisation si tu veux examiner le résultat avec cette contribution négligée.']
};
export function specificLesson(control) {
 if(['dripSupportLength','dripSupportMode'].includes(control.dataset?.parapetField??control.dataset?.parapetDimension))
  return ['Une tôle engagée dans le pli retient le mouvement normal au contact. Une bande continue porte sur toute la profondeur. Une patte ponctuelle porte seulement sur sa longueur réelle.','Mesure la longueur de contact suivant la profondeur, parallèlement au pli. En mode ponctuel, l’outil centre cette longueur sur chaque axe de rangée. Pour une patte de 40 mm centrée à 100 mm du bord, le contact va de 80 à 120 mm.','Le maillage passe par les deux extrémités de chaque zone d’appui. Dans les intervalles libres, le pli peut se déplacer. Ce changement peut modifier la déformation, les contraintes et les efforts dans les vis.'];
 const key=(control.id??'').replace(/^stability-/,'');
 if(control.id?.startsWith('stability-')&&Object.hasOwn(stabilityTopics,key))return stabilityTopics[key];
 if(control.dataset?.key==='bays'&&control.ownerDocument?.location.pathname.includes('garde-corps'))return ['Une travée de garde-corps est l’intervalle entre deux poteaux consécutifs. Trois travées délimitent quatre axes de poteaux.','Compte les intervalles sur l’élévation et vérifie la position des poteaux aux deux extrémités. En répartition égale, pour 3 000 mm et trois travées, l’entraxe vaut 1 000 mm.','À longueur totale constante, changer le nombre de travées déplace les poteaux et modifie la portée de la main courante entre eux. Vérifie aussi les nouvelles largeurs de remplissage.'];
 if(control.id==='claddingSpans')return ['Une travée est la partie du revêtement entre deux appuis voisins. Un panneau continu sur trois lignes d’appui franchit deux travées.', 'Sur le plan de pose, suis un seul panneau dans son sens porteur. Compte les intervalles entre les appuis et vérifie que les portées sont égales. Deux panneaux qui se rejoignent sur un appui ne constituent pas à eux seuls un panneau continu à deux travées.', 'En mode « Fiche de la banque », ce choix détermine le tableau fabricant consulté. À partir de deux travées, il faut aussi contrôler la largeur des appuis intermédiaires. Pour une portée entre deux valeurs tabulées, l’outil retient la valeur supérieure.'];
}
function spansDrawing(host,control) {
 const figure=host.ownerDocument.createElement('figure');
 const rows=[1,2,3].map((count,i)=>{
  const y=28+i*50, x=135, step=80;
  const supports=Array.from({length:count+1},(_,j)=>{
   const p=x+j*step;
   return '<path d="M'+p+' '+(y+1)+'l-6 9h12z" fill="#36535d"/>';
  }).join('');
  const marks=Array.from({length:count},(_,j)=>'<text x="'+(x+step*(j+.5))+'" y="'+(y-5)+'" text-anchor="middle">L</text>').join('');
  return '<text x="8" y="'+(y+5)+'">'+count+' travée'+(count>1?'s':'')+'</text><path d="M'+x+' '+y+'h'+(step*count)+'" stroke="#076679" stroke-width="4"/>'+marks+supports;
 });
 figure.innerHTML='<svg viewBox="0 0 393 148" role="img" aria-label="Une, deux et trois travées égales entre respectivement deux, trois et quatre appuis">'+rows.join('')+'</svg>';
 const caption=figure.ownerDocument.createElement('figcaption');
 const length=Number(control.ownerDocument.getElementById('claddingSpan')?.value), n=Number(control.value);
 caption.textContent='Chaque triangle représente une ligne d’appui. L mesure un seul intervalle.'+(control.id==='claddingSpans'&&length>0&&[1,2,3].includes(n)?' Avec ta saisie, '+n+' × '+fmt(length)+' m = '+fmt(length*n)+' m entre le premier et le dernier axe.':'');
 figure.append(caption);
 host.append(figure);
}
export function renderExamples(host,control,name,caseRole){
 const id=control.id;
 if(/travée/i.test(name)&&!control.matches('button,a'))spansDrawing(host,control);
 if(id==='stability-alphaD'){
  const lambdas=[.4,.8,1,1.5,2];
  const figure=host.ownerDocument.createElement('figure');
  const lines=[[.21,'#076679'],[.49,'#99354b']].map(([a,color])=>{
   const points=Array.from({length:81},(_,i)=>(50+i*4)+','+(150-110*reduction(i/40,a,.4).chi));
   return '<polyline fill="none" stroke-width="3" stroke="'+color+'" points="'+points.join(' ')+'"/>';
  });
  figure.innerHTML='<svg viewBox="0 0 440 188" role="img" aria-label="Réduction du moment résistant selon l’élancement et le procédé de fabrication"><path d="M50 35V150H370 M50 40H370 M50 95H370" fill="none" stroke="#b5c8cb"/><text x="4" y="44">100 %</text><text x="10" y="99">50 %</text><text x="25" y="152">0 %</text><text x="46" y="168">0</text><text x="202" y="168">1</text><text x="366" y="168">2</text><text x="155" y="185">Élancement réduit λ̄D</text><text x="50" y="20" fill="#076679">Laminé · 0,21</text><text x="215" y="20" fill="#99354b">Soudé · 0,49</text>'+lines.join('')+'</svg>';
  host.append(figure);
  helpTable(host,'Part du moment résistant conservée, χD',['Élancement λ̄D','Laminé · αD = 0,21','Soudé · αD = 0,49'],lambdas.map(x=>[fmt(x),...[.21,.49].map(a=>fmt(100*reduction(x,a,.4).chi)+' %')]));
  const p=host.ownerDocument.createElement('p');
  p.textContent='Exemple à λ̄D = 1 pour un moment résistant de section de 10 kN·m. Le moment résistant au déversement vaut '+fmt(10*reduction(1,.21,.4).chi)+' kN·m avec αD = 0,21 et '+fmt(10*reduction(1,.49,.4).chi)+' kN·m avec αD = 0,49.';
  host.append(p);
 }
 if(['stability-curveY','stability-curveZ'].includes(id)){
  helpTable(host,'Courbes de flambage proposées',['Courbe','Imperfection αK','Réduction χK à λ̄K = 1'],Object.entries(bucklingCurves).map(([curve,a])=>[curve,fmt(a),fmt(reduction(1,a).chi)]));
  const figure=host.ownerDocument.createElement('figure');
  figure.innerHTML=curveDiagram(null,[control.value]);
  host.append(figure);
 }
 if(['stability-C1','stability-C2','stability-preset','stability-k','stability-kw','stability-zg'].includes(id))
  helpTable(host,'Préréglages de déversement de l’atelier pour k = kw = 1',['Chargement et appuis dans le plan','C1','C2'],Object.values(mcrPresets).map(p=>[p.label,fmt(p.C1),fmt(p.C2)]));
 if(['favourable','mode','factor','leading'].includes(caseRole)){
  helpTable(host,'Facteurs partiels du tableau ELU utilisé pour les propositions',['Situation','G défavorable','G favorable','γQ dominante'],Object.entries(partialFactors).map(([k,values])=>['Type '+k,...values.map(fmt)]));
  const p=host.ownerDocument.createElement('p');
  p.textContent='Compare la proposition avec le coefficient effectivement saisi dans le cas. En ELS, la combinaison rare, fréquente ou quasi permanente fait intervenir les facteurs de combinaison de la catégorie d’action.';
  host.append(p);
  if(caseRole==='leading'||caseRole==='mode'||caseRole==='factor')
   helpTable(host,'Exemples de facteurs de combinaison proposés pour les actions variables',['Action ou catégorie','ψ₀ · combinaison','ψ₁ · fréquente','ψ₂ · quasi permanente'],['Vent','Température','A','C','E'].map(k=>[k,...categories[k].map(fmt)]));
 }
}

export function optionMeaning(control,option){
 const value=option.value,id=control.id;
 if(id==='stability-alphaD')return value==='0.21'?'Profil obtenu par laminage.':'Profil composé de plaques assemblées par soudage.';
 if(id==='claddingSpans')return Number(value)===1?'Panneau entre deux appuis de rive.':value+' intervalles égaux, avec continuité du panneau sur '+(Number(value)-1)+' appui(s) intermédiaire(s).';
 if(id==='verticalMode')return value==='top'?'La connexion supérieure de la pièce verticale reprend son poids. Les autres connexions permettent le mouvement vertical.':'Le modèle répartit la reprise verticale entre les connexions.';
 if(/^joint[12]$/.test(id))return value==='free'?'Chaque tronçon de profilé travaille séparément au raccord.':'Les efforts normaux, les efforts tranchants et les moments peuvent passer d’un tronçon au suivant.';
 if(id==='layers')return value==='two'?'Le revêtement charge F2, puis F1 transmet les efforts aux consoles.':'La première filière reprend directement les charges du revêtement.';
 if(id==='claddingLimit')return 'Sur 3 000 mm de portée, ce critère donne une flèche limite de '+fmt(3000/Number(value))+' mm.';
 return ({elu1:'Équilibre global, par exemple un risque de soulèvement.',elu2:'Résistance de la structure ou de ses pièces.',elu3:'Résistance du terrain.',rare:'L’action variable principale intervient à sa valeur caractéristique.',frequent:'L’action principale intervient avec ψ₁ et les accompagnantes avec ψ₂.',quasi:'Les actions variables interviennent avec ψ₂.'})[value];
}

