const positive=(...values)=>values.every(value=>Number.isFinite(value)&&value>0);
const finite=(...values)=>values.every(Number.isFinite);

export function canopyResponse(input,pressure){
 const {length:L,width,E,I,W,A,angle,EA,braceLength,support}=input;
 if(!positive(L,width,E,I,W,A)||!finite(pressure))return {error:'Compléter les dimensions et propriétés du profil.'};
 const q=pressure*width/1000;
 if(support==='fixed'){
  const moment=q*L*L/2;
  return {q,moment,vertical:q*L,wall:q*L,horizontal:0,axial:0,stress:Math.abs(moment)/W,deflection:q*L**4/(8*E*I),settlement:0};
 }
 if(!['tie','column'].includes(support)||!positive(EA,braceLength))return {error:'Compléter la longueur et la rigidité EA de l’appui extérieur.'};
 if(support==='tie'&&(!positive(angle)||angle>=90))return {error:'L’angle du tirant avec l’horizontale doit être compris entre 0° et 90°.'};
 if(support==='tie'&&q<0)return {error:'Soulèvement : le tirant se détend et la configuration articulée perd son appui extérieur.'};
 if(support==='column'&&q<0&&!input.anchored)return {error:'Soulèvement : confirmer la reprise de traction par le poteau et ses ancrages.'};
 const sin=support==='tie'?Math.sin(angle*Math.PI/180):1;
 const vertical=q*L/2;
 const axial=vertical/sin;
 const horizontal=support==='tie'?axial*Math.cos(angle*Math.PI/180):0;
 const moment=q*L*L/8;
 const settlement=axial*braceLength/(EA*sin);
 const bending=5*q*L**4/(384*E*I);
 const displacement=x=>q*x*(L**3-2*L*x*x+x**3)/(24*E*I)+settlement*x/L;
 return {q,moment,vertical,wall:vertical,horizontal,axial,stress:Math.abs(moment)/W+Math.abs(horizontal)/A,
  deflection:Math.abs(settlement)+Math.abs(bending),settlement,midspan:displacement(L/2)};
}

export function cassetteResponse(input,pressure){
 const {width:L,height,thickness:t,E,attachments}=input;
 if(!positive(L,height,t,E,attachments)||!Number.isSafeInteger(attachments)||!finite(pressure))
  return {error:'Compléter les dimensions, le module E et le nombre entier d’attaches par rive.'};
 const q=Math.abs(pressure)/1000;
 const I=t**3/12;
 const linear=5*q*L**4/(384*E*I);
 const moment=q*L*L/8;
 let deflection=linear, bending=moment/(t*t/6), membrane=0;
 if(input.restrained&&q){
  // Une seule forme sinusoïdale, avec entraxe horizontal maintenu constant.
  const k=Math.PI/L;
  const modal=4*q/Math.PI;
  let low=0,high=modal/(E*I*k**4);
  for(let i=0;i<55;i++){
   const w=(low+high)/2;
   const residual=E*I*k**4*w+E*t*k**4*w**3/4;
   if(residual>modal)high=w;
   else low=w;
  }
  deflection=(low+high)/2;
  bending=E*t/2*k*k*deflection;
  membrane=E*k*k*deflection**2/4;
 }
 return {linear,deflection,bending,membrane,stress:bending+membrane,
  total:pressure*L*height/1e6,attachment:pressure*L*height/(2*attachments*1e6)};
}

export function pressureCombination(actions,factors){
 let pressure=0,used=0;
 for(const [id,factor] of Object.entries(factors??{})){
  if(String(factor).trim()===''||Number(factor)===0)continue;
  const action=actions.find(item=>item.id===id);
  if(!action||action.unit!=='kN/m²'||String(action.value??'').trim()===''||!finite(Number(factor),Number(action.value)))
   return {error:'Vérifier la valeur, l’unité ou la présence des actions sélectionnées.'};
  pressure+=Number(factor)*Number(action.value);
  used++;
 }
 return used&&finite(pressure)?{pressure}:{error:'Sélectionner au moins une action surfacique avec un coefficient non nul.'};
}

export function cassetteSelfWeight({width,height,thickness,density,folds}){
 if(!positive(width,height,thickness,density)||!folds.every(v=>Number.isFinite(v)&&v>=0))return null;
 const [left,right,top,bottom]=folds;
 const developedArea=(width*height+height*(left+right)+width*(top+bottom))/1e6;
 const mass=developedArea*thickness/1000*density;
 return {developedArea,mass,weight:mass*9.80665/1000};
}
