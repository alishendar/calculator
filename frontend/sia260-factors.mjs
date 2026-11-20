export const categories={
 Vent:[.6,.5,0],Température:[.6,.5,0],A:[.7,.5,.3],B:[.7,.5,.3],C:[.7,.7,.6],D:[.7,.7,.6],E:[1,.9,.8],F:[.7,.7,.6],G:[.7,.5,.3],H:[0,0,0]
};
export const partialFactors={1:[1.1,.9,1.5],2:[1.35,.8,1.5],3:[1,1,1.3]};
export const modes={manual:'Manuel',elu1:'ELU · Type 1',elu2:'ELU · Type 2',elu3:'ELU · Type 3',rare:'ELS · Rare',frequent:'ELS · Fréquent',quasi:'ELS · Quasi permanent'};
export const validModes=state=>state==='ELU'?['manual','elu1','elu2','elu3']:['manual','rare','frequent','quasi'];

export function factorFor(action,c){
 const mode=c.siaMode;
 if(!mode||mode==='manual'||!validModes(c.state).includes(mode))return null;
 const partial=partialFactors[mode.slice(3)];
 if(action.id==='G'||action.family==='Permanente')return partial?partial[c.favourable?1:0]:1;
 if(action.family==='Séisme')return null;
 // For pedestrian guardrails, the leading ELU and rare ELS factors do not depend on ψ.
 if(action.family==='Garde-corps'&&action.id===c.leading){
  if(partial)return partial[2];
  if(mode==='rare')return 1;
 }
 const kind=action.siaCategory||action.family;
 const category=action.id.startsWith('sia-use:')?action.id.split(':')[1]?.[0]:kind;
 const psi=category==='Neige'
  ? Number(action.h0)>0?[60,250,1000].map(d=>Math.max(0,1-d/Number(action.h0))):null
  : categories[category];
 // Explicit classification is required for project-specific variable actions.
 if(!psi)return null;
 const leading=action.id===c.leading;
 if(mode==='quasi')return psi[2];
 if(!c.leading)return null;
 if(mode==='frequent')return psi[leading?1:2];
 if(leading)return partial?partial[2]:1;
 return psi[0];
}
