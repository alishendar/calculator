import {distance,inside,properties,simple} from './geometry.js';
const n=(e,k,d=0)=>{const v=e.data.find(p=>p[0]===k);return v?Number(v[1]):d;};
const s=(e,k,d='')=>e.data.find(p=>p[0]===k)?.[1]??d;
const id=()=>crypto.randomUUID();
export function readDXF(text){
  if(text.startsWith('AutoCAD Binary DXF'))throw Error('DXF binaire non pris en charge. Exportez en DXF ASCII.');
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);if(lines.length>1500000)throw Error('DXF trop volumineux.');
  const pairs=[];for(let i=0;i+1<lines.length;i+=2){const code=Number(lines[i].trim());if(!Number.isInteger(code)||code<0||code>1071)throw Error('Codes DXF invalides. Exportez un DXF ASCII.');pairs.push([code,lines[i+1].trim()]);}
  if(!pairs.some(p=>p[0]===0&&p[1]==='EOF'))throw Error('DXF incomplet : marqueur EOF manquant.');
  let unit=0;const ui=pairs.findIndex(p=>p[0]===9&&p[1]==='$INSUNITS');if(ui>=0&&pairs[ui+1]?.[0]===70)unit=Number(pairs[ui+1][1]);
  const entities=[],blocks=new Map();let section='',block=null,current=null;
  for(let i=0;i<pairs.length;i++){const [code,value]=pairs[i];if(code===0&&value==='SECTION'){section=pairs[++i]?.[1]||'';current=null;continue;}if(code===0&&value==='ENDSEC'){section='';current=null;continue;}if(!['ENTITIES','BLOCKS'].includes(section))continue;if(code===0){current={type:value,data:[]};if(section==='ENTITIES')entities.push(current);else if(value==='BLOCK'){block={header:current,entities:[]};}else if(value==='ENDBLK'){if(block){blocks.set(s(block.header,2),block);block=null;}}else if(block)block.entities.push(current);}else if(current)current.data.push([code,value]);}
  const drawable=new Set(['LINE','ARC','CIRCLE','LWPOLYLINE','POLYLINE','INSERT','ELLIPSE','SPLINE','HATCH','SOLID','3DFACE']);
  const layers=[...new Set(entities.filter(e=>drawable.has(e.type)&&n(e,67)!==1).map(e=>s(e,8,'0')))];
  const unitMap={1:25.4,2:304.8,4:1,5:10,6:1000,7:1e6,8:.0000254,9:.0254,10:914.4,11:1e-7,12:1e-6,13:.001,14:100,15:10000};
  return {entities,blocks,layers,unit,unitScale:unitMap[unit]??null};
}
const identity=[1,0,0,1,0,0];
function transform(p,m){return {x:m[0]*p.x+m[2]*p.y+m[4],y:m[1]*p.x+m[3]*p.y+m[5]};}
function multiply(a,b){return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
function arcPoints(cx,cy,r,start,sweep,tol){if(!(r>0)||![cx,cy,r,start,sweep].every(Number.isFinite))throw Error('Arc DXF invalide.');const maxAngle=2*Math.acos(Math.max(-1,Math.min(1,1-tol/r))),count=Math.max(2,Math.ceil(Math.abs(sweep)/Math.min(Math.PI/12,maxAngle||.001)));if(count>3000)throw Error('Courbe trop détaillée : augmentez la tolérance de discrétisation.');return Array.from({length:count+1},(_,i)=>({x:cx+r*Math.cos(start+sweep*i/count),y:cy+r*Math.sin(start+sweep*i/count)}));}
function bulgePoints(a,b,bulge,tol){if(Math.abs(bulge)<1e-12)return [a,b];const dx=b.x-a.x,dy=b.y-a.y,chord=distance(a,b);if(chord<1e-10)throw Error('Arc de polyligne dégénéré.');const off=(1-bulge**2)/(4*bulge),cx=(a.x+b.x)/2-dy*off,cy=(a.y+b.y)/2+dx*off,r=chord*(1+bulge**2)/(4*Math.abs(bulge));const pts=arcPoints(cx,cy,r,Math.atan2(a.y-cy,a.x-cx),4*Math.atan(bulge),tol);pts[0]=a;pts[pts.length-1]=b;return pts;}
export function importDXF(doc,{layers=doc.layers,scale=doc.unitScale,tolerance=.01,joinTolerance=.001,shell='unassigned'}={}){
  if(!(scale>0)||!Number.isFinite(scale))throw Error('Définissez les unités du DXF (facteur vers mm).');
  if(!(tolerance>=.0001&&tolerance<=1)||!(joinTolerance>=.000001&&joinTolerance<=.1))throw Error('Tolérances DXF hors limites.');
  const allowed=new Set(layers),closed=[],chains=[],warnings=[],unsupported=new Map();let entitiesUsed=0;
  const ignored=new Set(['TEXT','MTEXT','DIMENSION','POINT','LEADER','MLEADER','VIEWPORT','SEQEND','VERTEX','ATTDEF','ATTRIB','ENDTAB','TABLE','ENDSEC','EOF']);
  function consume(entities,matrix=identity,inherited=null,depth=0){
    if(depth>10)throw Error('Blocs DXF imbriqués trop profondément ou cycliques.');
    for(let i=0;i<entities.length;i++){const e=entities[i];if(depth===0&&n(e,67)===1)continue;const raw=s(e,8,'0'),layer=raw==='0'&&inherited?inherited:raw;if(depth===0&&!allowed.has(layer))continue;
      if([210,220].some(k=>Math.abs(n(e,k))>1e-9)||Math.abs(n(e,230,1)-1)>1e-9)throw Error('Plan DXF orienté en 3D non pris en charge (calque '+layer+').');
      if([30,31,38].some(k=>Math.abs(n(e,k))>1e-7))throw Error('Géométrie hors du plan XY (calque '+layer+'). Aplatissez la coupe 2D avant export.');
      const stretch=Math.max(Math.hypot(matrix[0],matrix[1]),Math.hypot(matrix[2],matrix[3]))*scale,tol=tolerance/stretch;
      let pts=null,isClosed=false;
      if(e.type==='INSERT'){
        if(n(e,70,1)!==1||n(e,71,1)!==1)throw Error('Réseau INSERT non pris en charge : décomposez les blocs dans la CAO.');
        const block=doc.blocks.get(s(e,2));if(!block)throw Error('Bloc DXF introuvable : '+s(e,2));const ang=n(e,50)*Math.PI/180,sx=n(e,41,1),sy=n(e,42,1),c=Math.cos(ang),sine=Math.sin(ang),bx=n(block.header,10),by=n(block.header,20);const local=[c*sx,sine*sx,-sine*sy,c*sy,n(e,10)-c*sx*bx+sine*sy*by,n(e,20)-sine*sx*bx-c*sy*by];if(sx===0||sy===0)throw Error('Échelle de bloc nulle.');consume(block.entities,multiply(matrix,local),layer,depth+1);continue;
      }else if(e.type==='LINE'){
        if(Math.abs(n(e,30)-n(e,31))>1e-7)throw Error('Ligne DXF non plane.');pts=[{x:n(e,10),y:n(e,20)},{x:n(e,11),y:n(e,21)}];
      }else if(e.type==='ARC'||e.type==='CIRCLE'){
        let start=n(e,50)*Math.PI/180,end=n(e,51)*Math.PI/180,sweep=end-start;if(e.type==='CIRCLE'){start=0;sweep=2*Math.PI;isClosed=true;}else {while(sweep<=0)sweep+=2*Math.PI;}
        pts=arcPoints(n(e,10),n(e,20),n(e,40),start,sweep,tol);
      }else if(e.type==='LWPOLYLINE'||e.type==='POLYLINE'){
        if(n(e,43)!==0||e.data.some(p=>[40,41].includes(p[0])&&Number(p[1])!==0))throw Error('Polyligne avec largeur : convertir son enveloppe en contours fermés.');
        if(e.type==='POLYLINE'&&(n(e,70)&(8|16|64)))throw Error('Polyligne 3D ou maillage non pris en charge.');
        const vertices=[];if(e.type==='LWPOLYLINE'){let v;for(const [k,value]of e.data){if(k===10){v={x:Number(value),y:0,bulge:0};vertices.push(v);}else if(v&&k===20)v.y=Number(value);else if(v&&k===42)v.bulge=Number(value);}}else {while(entities[i+1]?.type==='VERTEX'){const v=entities[++i];if(n(v,40)!==0||n(v,41)!==0)throw Error('Sommet avec largeur non pris en charge.');vertices.push({x:n(v,10),y:n(v,20),bulge:n(v,42)});}}
        isClosed=!!(n(e,70)&1);
        // Some CAD exporters repeat the first vertex even with the closed flag.
        // Its outgoing bulge describes a zero-length edge, not another arc.
        if(isClosed&&vertices.length>2&&distance(vertices[0],vertices.at(-1))<1e-9){vertices.pop();warnings.push('Sommet de fermeture répété normalisé dans le calque '+layer+'.');}
        pts=[];for(let j=0;j<vertices.length-(isClosed?0:1);j++){const a=vertices[j],b=vertices[(j+1)%vertices.length];const seg=bulgePoints(a,b,a.bulge,tol);pts.push(...seg.slice(0,-1));}if(vertices.length&&!isClosed)pts.push(vertices.at(-1));
      }else if(!ignored.has(e.type)){unsupported.set(e.type,(unsupported.get(e.type)||0)+1);continue;}else continue;
      if(!pts||pts.length<2)continue;entitiesUsed++;pts=pts.map(p=>{const q=transform(p,matrix);return {x:q.x*scale,y:q.y*scale};});if(pts.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))throw Error('Coordonnées DXF non finies.');
      if(distance(pts[0],pts.at(-1))<=joinTolerance){pts.pop();isClosed=true;}
      pts=pts.filter((p,j)=>!j||distance(p,pts[j-1])>1e-9);
      if(pts.length>3000)throw Error('Contour trop détaillé : simplifiez le DXF ou augmentez la tolérance.');
      if(isClosed)closed.push({points:pts,layer});else chains.push({points:pts,layer});
    }
  }
  consume(doc.entities);
  if(unsupported.size)throw Error('Entités non prises en charge dans les calques sélectionnés : '+[...unsupported].map(([k,v])=>`${k} (${v})`).join(', ')+'. Décomposez-les en lignes/arcs ou excluez leurs calques.');
  // Join only unambiguous degree-2 networks. Never bridge a gap larger than the requested tolerance.
  const nodes=[],edges=[];const lookup=new Map();function endpoint(p){const x=Math.floor(p.x/joinTolerance),y=Math.floor(p.y/joinTolerance);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){for(const idx of lookup.get(`${x+dx},${y+dy}`)||[])if(distance(p,nodes[idx].p)<=joinTolerance)return idx;}const idx=nodes.length;nodes.push({p,edges:[]});const key=`${x},${y}`;if(!lookup.has(key))lookup.set(key,[]);lookup.get(key).push(idx);return idx;}
  const seen=new Set();let duplicates=0;for(const c of chains){if(distance(c.points[0],c.points.at(-1))<1e-10)continue;const a=endpoint(c.points[0]),b=endpoint(c.points.at(-1));const key=c.points.map(p=>`${p.x.toFixed(8)},${p.y.toFixed(8)}`).join(';'),rev=[...c.points].reverse().map(p=>`${p.x.toFixed(8)},${p.y.toFixed(8)}`).join(';');if(seen.has(key)||seen.has(rev)){duplicates++;continue;}seen.add(key);const idx=edges.length;edges.push({...c,a,b,used:false});nodes[a].edges.push(idx);nodes[b].edges.push(idx);}
  const bad=nodes.filter(p=>p.edges.length!==2);if(bad.length)throw Error(`${bad.length} extrémités ouvertes ou embranchements. Vérifiez les contours et les calques (tolérance de raccord ${joinTolerance} mm).`);
  for(let i=0;i<edges.length;i++){if(edges[i].used)continue;let edge=edges[i],nodeIndex=edge.a,start=edge.a,pts=[],layer=edge.layer,guard=0;while(true){if(edge.used)throw Error('Réseau de contours DXF ambigu.');edge.used=true;const forward=edge.a===nodeIndex,segment=forward?edge.points:[...edge.points].reverse();pts.push(...segment.slice(0,-1));nodeIndex=forward?edge.b:edge.a;if(nodeIndex===start)break;edge=edges[nodes[nodeIndex].edges.find(j=>!edges[j].used)];if(!edge||++guard>edges.length)throw Error('Contour ouvert.');}closed.push({points:pts,layer});}
  const unique=[];for(const c of closed){if(!simple(c.points))throw Error('Contour croisé ou dégénéré dans le calque '+c.layer+'.');const p=properties(c.points);if(unique.some(v=>Math.abs(v.area-p.A)<1e-6&&v.points.length===c.points.length&&c.points.every(pt=>v.points.some(q=>distance(pt,q)<1e-7)))){duplicates++;continue;}unique.push({...c,area:p.A});}
  if(!unique.length)throw Error('Aucun contour fermé dans les calques sélectionnés.');if(unique.reduce((v,c)=>v+c.points.length,0)>20000)throw Error('Trop de sommets : simplifiez le dessin.');
  unique.sort((a,b)=>b.area-a.area);const zones=[];for(const c of unique){const parents=zones.filter(z=>c.points.every(p=>inside(p,z.points,true)));const parent=parents.sort((a,b)=>properties(a.points).A-properties(b.points).A)[0];if(parent?.hole)throw Error('Îlot dans une cavité non pris en charge : séparez les pièces.');zones.push({id:id(),name:parent?'Cavité · '+c.layer:'Coque · '+c.layer,points:c.points,...(parent?{hole:true,parent:parent.id}:{material:'al',shell}),sourceLayer:c.layer});}
  if(duplicates)warnings.push(`${duplicates} entité(s) dupliquée(s) supprimée(s).`);
  warnings.push(`Arcs discrétisés : flèche maximale ${tolerance} mm avant raccord (raccord ≤ ${joinTolerance} mm).`);
  return {zones,warnings:[...new Set(warnings)],entitiesUsed,scale,tolerance,joinTolerance};
}
