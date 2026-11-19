import {printReport} from './facade-report.mjs';
import {projectCoverContent,commonCoverStyle} from './report-opening.mjs';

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

export function printProjectCover(project){
 printReport(project,project.name,commonCoverStyle+projectCoverContent(project),{showMeta:false,opening:false,showTitle:false});
}
