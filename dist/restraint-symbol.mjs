const dofs=['ux','uy','uz','rx','ry','rz'];
const labels=['uX','uY','uZ','θX','θY','θZ'];
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const locksFromIndices=indices=>dofs.filter((_,i)=>indices.includes(i));
export const locksFromBeam=restraints=>dofs.filter((_,i)=>restraints[['X','Y','Z','RX','RY','RZ'][i]]);
export function restraintSymbol(x,y,locks,{scale=1,label='',joint=false}={}){
 const fixed=dofs.filter(d=>locks.includes(d)), translations=fixed.filter(d=>d.startsWith('u'));
 const names=labels.map((name,i)=>fixed.includes(dofs[i])?name:null).filter(Boolean);
 const free=labels.filter(name=>!names.includes(name));
 const tag=label?' · '+label:'';
 const title=(joint?'Jonction':'Appui')+tag+' · Bloqués : '+(names.join(', ')||'aucun')+' · Libres : '+(free.join(', ')||'aucun');
 const hatch='<path d="M-8 9H8m-12 0-3 4m7-4-3 4m7-4-3 4m7-4-3 4"/>';
 const pin='<circle cy="1" r="2.5" fill="#2c7039"/><path d="M0 2L-6 9H6Z" fill="#82b688"/>';
 let shape;
 if(!fixed.length)shape='<path d="M-6 -6L6 6m0-12L-6 6"/><circle r="3" fill="#eaf5ea"/>';
 else if(fixed.length===6)shape=joint?'<rect x="-4" y="-4" width="8" height="8" rx="1" fill="#82b688"/>':hatch+'<path d="M0 0V9"/>';
 else if(joint)shape='<circle r="5" fill="#eaf5ea"/><circle r="1.8" fill="#2c7039"/>';
 else if(!translations.length)shape='<path d="M5 2A5 5 0 1 1 0-5m0 0-2-2m2 2-2 2"/>';
 else if(translations.length===3)shape=pin+hatch+(fixed.length>3?'<path d="M-8 0v-4H8V0"/>':'');
 else shape=pin+'<path d="M-8 12H8"/>'+(fixed.length>translations.length?'<path d="M-8 0v-4H8V0"/>':'');
 const slide=!joint&&translations.length>0&&translations.length<3?free.filter(d=>d.startsWith('u')).map(d=>d.at(-1)).join(' / '):'';
 return '<g transform="translate('+x+' '+y+') scale('+scale+')" stroke="#2c7039" stroke-width="1.35" fill="none">'+
  '<title>'+escape(title)+'</title>'+shape+(slide?'<text x="0" y="22" text-anchor="middle" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke" fill="#265d31" font-size="9" font-weight="700">'+slide+'</text>':'')+'</g>';
}
