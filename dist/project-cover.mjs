import {esc,printReport} from './facade-report.mjs';

export async function prepareCoverImage(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choisis une image PNG, JPEG ou WebP.');
 const bitmap=await createImageBitmap(file);
 const canvas=document.createElement('canvas');
 try{
  let scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  let image;
  do{
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d',{alpha:false});
   ctx.fillStyle='#fff';
   ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   image=canvas.toDataURL('image/jpeg',.88);
   scale*=.8;
  }while(image.length>600000);
  return image;
 }finally{bitmap.close();canvas.width=canvas.height=0;}
}

export function printProjectCover(project,fields){
 const date=project.date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 const value=(key)=>key==='date'&&date?[date[3],date[2],date[1]].join('.'):project[key]||'—';
 const image=project.coverImage?.startsWith('data:image/jpeg;base64,')?
  '<figure style="display:flex;justify-content:center;align-items:center;min-height:95mm;margin:5mm 0;break-inside:avoid"><img src="'+
   esc(project.coverImage)+'" alt="Image du projet" style="display:block;max-width:100%;max-height:125mm;object-fit:contain"></figure>':'';
 const labelsByKey=new Map([...fields,{key:'buildingType',label:'Type de bâtiment'},{key:'name',label:'Nom du projet'}].map(field=>[field.key,field]));
 const order=['number','name','date','address','location','altitude','client','engineer','projectManager','revisionNotes','buildingType','author'];
 const labels=order.map(key=>labelsByKey.get(key)).filter(Boolean);
 const info=labels.map(({key,label})=>'<div style="border-top:1px solid #d8dfe2;padding:2mm 0;break-inside:avoid">'+
  '<dt style="font-size:8pt;color:#506770">'+esc(label)+'</dt><dd style="margin:1mm 0 0;font-weight:bold;overflow-wrap:anywhere">'+esc(value(key))+'</dd></div>').join('');
 const markup=image+'<dl style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2mm 6mm;margin:0">'+info+'</dl>'+
  '<h3>Hypothèses et notes</h3><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(value('notes'))+'</p>';
 printReport(project,project.name,markup,{showMeta:false});
}
