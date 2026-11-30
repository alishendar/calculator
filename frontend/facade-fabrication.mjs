export const cutJointTypes={
 'rail-to-post':'Traverse fixée contre montant',
 'post-to-rail':'Montant fixé contre traverse',
 mitre:'Montant et traverse en onglet à 45°'
};

export function facadeFabrication(f,model){
 const eps=1e-8;
 const parts=model.solids.map(rect=>({...rect,ends:[90,90],unconfirmed:false,points:[
  [rect.x,rect.y],[rect.x+rect.width,rect.y],
  [rect.x+rect.width,rect.y+rect.height],[rect.x,rect.y+rect.height]
 ]}));
 const posts=new Map(parts.filter(p=>p.kind==='post').map(p=>[p.owner,p]));
 const joints={},issues=[];
 for(const beam of model.beams){
  const rails=parts.filter(p=>p.kind==='beam'&&p.owner===beam.id);
  if(!rails.length)continue;
  const [low,high]=model.beamRange(beam);
  for(const [side,id] of [beam.start,beam.end].entries()){
   const post=posts.get(id),rail=side?rails.at(-1):rails[0];
   if(!post)continue;
   const key=id+'|'+beam.id;
   const bottom=Math.abs(post.y-low)<eps,top=Math.abs(post.y+post.height-high)<eps;
   if(bottom===top){joints[key]={corner:false};continue;}
   const equal=Math.abs(post.width-rail.height)<eps;
   const selected=f.cutJoints?.[key];
   const confirmed=Object.hasOwn(cutJointTypes,selected)&&(selected!=='mitre'||equal);
   joints[key]={corner:true,selected,confirmed,equal,bottom};
   if(!confirmed){
    issues.push({key,post:id,beam:beam.id,reason:selected==='mitre'?
     'Pour un onglet à 45°, les deux largeurs visibles doivent être égales.':'Type de raccord à valider dans la géométrie.'});
    post.unconfirmed=true;
    rail.unconfirmed=true;
    continue;
   }
   if(selected==='rail-to-post')continue;
   const outerX=side?post.x+post.width:post.x;
   const innerY=bottom?high:low;
   const postOuter=bottom?(side?1:0):(side?2:3);
   const postInner=bottom?(side?0:1):(side?3:2);
   const railOuter=bottom?(side?1:0):(side?2:3);
   const railInner=bottom?(side?2:3):(side?1:0);
   post.points[postInner][1]=innerY;
   rail.points[railOuter][0]=outerX;
   if(selected==='post-to-rail'){
    post.points[postOuter][1]=innerY;
    rail.points[railInner][0]=outerX;
   }else{
    post.ends[bottom?0:1]=45;
    rail.ends[side]=45;
   }
  }
 }
 for(const part of parts){
  // Les deux arêtes longitudinales donnent les longueurs côté pointe courte et pointe longue.
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=part.points;
  const runs=part.kind==='post'?[y3-y0,y2-y1]:[x1-x0,x2-x3];
  const axis=part.kind==='post'?1:0;
  const values=part.points.map(p=>p[axis]);
  part.length=Math.max(...values)-Math.min(...values);
  part.edgeLengths=runs;
  if(runs.some(length=>length<=eps)){
   part.unconfirmed=true;
   issues.push({part,reason:'Les coupes choisies ne laissent pas une longueur positive sur les deux arêtes.'});
  }
 }
 return {parts,joints,issues};
}
