export function memberLength(m){return Math.hypot(m.y2-m.y1,m.z2-m.z1);}
export function validateElement(element,profileIds){
  const errors=[];if(!Number.isFinite(element.width)||!Number.isFinite(element.height)||element.width<=0||element.height<=0)errors.push('Largeur et hauteur doivent être positives.');
  const ids=new Set();for(const m of element.members){if(ids.has(m.id))errors.push('Identifiants de barres dupliqués.');ids.add(m.id);if(!profileIds.has(m.profileId))errors.push(`${m.name} : profilé manquant.`);if(['y1','z1','y2','z2'].some(k=>!Number.isFinite(m[k]))||memberLength(m)<1e-6)errors.push(`${m.name} : extrémités invalides ou confondues.`);else if([m.y1,m.y2].some(v=>v<0||v>element.width)||[m.z1,m.z2].some(v=>v<0||v>element.height))errors.push(`${m.name} : extrémité hors de l’élément.`);if(m.kind==='mullion'&&Math.abs(m.y1-m.y2)>1e-7)errors.push(`${m.name} : un montant doit être vertical.`);if(m.kind==='transom'&&Math.abs(m.z1-m.z2)>1e-7)errors.push(`${m.name} : une traverse doit être horizontale.`);}
  return errors;
}
export function cutList(element,profiles){return element.members.map(m=>{const profile=profiles.find(p=>p.id===m.profileId);return {name:m.name,profile:profile?.section.name||'Profilé manquant',kind:m.kind,length:memberLength(m),profileId:m.profileId};});}
