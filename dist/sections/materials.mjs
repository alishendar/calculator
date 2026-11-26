// Mechanical strengths transcribed from the user's supplied tables. MPa, mm.
export const aluminium={
 '5005':{label:'Aluminium EN AW 5005',E:70000,nu:.3,rho:2700},
 '6060T6':{label:'Aluminium EN AW 6060 T6',E:70000,nu:.3,rho:2700},
 '6060T66':{label:'Aluminium EN AW 6060 T66',E:70000,nu:.3,rho:2700},
 '6082T6':{label:'Aluminium EN AW 6082 T6 / T651',E:70000,nu:.3,rho:2700}
};
export const materialForms={
 '1.4301':[['long','Barre / profilé recuit · ≤250 mm'],['cold','Bande à froid · ≤8 mm'],['hot','Bande à chaud · ≤13,5 mm'],['plate','Tôle à chaud · ≤75 mm'],['CP350','Écroui CP350 · certificat requis'],['CP500','Écroui CP500 · certificat requis']],
 '1.4401':[['long','Barre / profilé recuit · ≤250 mm'],['cold','Bande à froid · ≤8 mm'],['hot','Bande à chaud · ≤13,5 mm'],['plate','Tôle à chaud · ≤75 mm'],['CP350','Écroui CP350 · certificat requis'],['CP500','Écroui CP500 · certificat requis']],
 '5005':[['O','Tôle O / H111'],['H12','Tôle H12'],['H22','Tôle H22 / H32'],['H14','Tôle H14'],['H24','Tôle H24 / H34']],
 '6060T6':[['EP','Profilé extrudé EP'],['ET','Tube extrudé ET'],['ERB','Barre / rond extrudé ER/B'],['DT','Tube étiré DT']],
 '6060T66':[['EP','Profilé extrudé EP'],['ET','Tube extrudé ET'],['ERB','Barre / rond extrudé ER/B']],
 '6082T6':[['T6','Tôle T6 / T651 · ≤12,5 mm'],['T651','Plaque T651 · 12,5 à 100 mm']]
};
export function thickness(p){return p.shape==='ROUND'?p.b:p.shape==='I'?Math.max(p.tw,p.tf):p.shape==='RECT'?Math.min(p.h,p.b):p.t;}
export function materialReference(key,p,form){
 const t=thickness(p);let fy,fu,max=Infinity,min=0,extra='';
 if(key.startsWith('1.')){
  const a=key==='1.4301';const row={long:[a?190:200,500,250],cold:[a?230:240,a?540:530,8],hot:[a?210:220,520,13.5],plate:[a?210:220,520,75],CP350:[350,600,Infinity],CP500:[460,650,Infinity]}[form??'long'];
  [fy,fu,max]=row??[NaN,NaN,0];extra=form==='CP500'?'CP500 : fy=460 MPa, valeur conservative du tableau fourni.':form?.startsWith('CP')?'État écroui : vérifier le certificat du produit.':'État recuit.';
 }else if(key==='5005'){
  const row={O:[35,100,50,35,100,15],H12:[95,125,12.5,44,100,2],H22:[80,125,12.5,44,100,4],H14:[120,145,12.5,44,100,2],H24:[110,145,12.5,44,100,3]}[form??'O'];
  [fy,fu,max]=row??[NaN,NaN,0];if(row)extra=`Zone affectée thermiquement : f₀,haz=${row[3]}, fᵤ,haz=${row[4]} MPa ; A50=${row[5]} %.`;
 }else if(key==='6060T6'||key==='6060T66'){
  let haz;
  if(key==='6060T6'){[fy,fu,max]=form==='DT'?[160,215,20]:[140,170,15];haz=[60,100];}else{[fy,fu,max]=t<=3?[160,215,3]:[150,195,form==='EP'?25:3];haz=[65,110];}
  extra=`Zone affectée thermiquement : f₀,haz=${haz[0]}, fᵤ,haz=${haz[1]} MPa ; A50=${form==='DT'?12:8} %.`;
 }else if(key==='6082T6'){
  if(form==='T651'){[fy,fu,max,min]=[240,295,100,12.5];}else [fy,fu,max]=t<=6?[260,310,6]:[255,300,12.5];
  extra='Zone affectée thermiquement : f₀,haz=125, fᵤ,haz=160 MPa ; plaque, état indiqué.';
 }else return null;
 const valid=Number.isFinite(fy)&&t>min&&t<=max;
 return {fy,fu,t,min,max,valid,extra,label:(materialForms[key]?.find(v=>v[0]===form)?.[1]??'État à sélectionner'),note:valid?'Domaine d’épaisseur du tableau respecté.':`Hors domaine du tableau (${min?min+' < t ≤ ': 't ≤ '}${max} mm) : résistance à justifier par certificat ; aucune extrapolation.`};
}
