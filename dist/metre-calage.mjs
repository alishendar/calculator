const turns=a=>(a%360+360)%360;
export const azimuth=([a,b])=>turns(Math.atan2(b[0]-a[0],a[1]-b[1])*180/Math.PI);
export function northAt(v,angle,origin=v.north?.[0]||[v.width/2,v.height/2]){
 const r=Math.PI*angle/180,s=v.width*.055;
 return [origin,[origin[0]+s*Math.sin(r),origin[1]-s*Math.cos(r)]];
}
export function compass(angle){
 const petals=Array.from({length:4},(_,i)=>'<g transform="rotate('+i*90+')"><path d="M0 -34L-6 0H0Z" fill="'+(i?'#456374':'#b51229')+'"/><path d="M0 -34L6 0H0Z" fill="#afbec6"/><text y="-37" text-anchor="middle" font-size="11" font-weight="bold">'+['N','E','S','O'][i]+'</text></g>').join('');
 return '<g data-rose-turn transform="rotate('+angle+')"><circle r="32" stroke="#647986" fill="white" fill-opacity=".8"/>'+petals+'</g>';
}
// Walk a square around nearby ink and find the centerlines of the four arms.
function crossingNear(gray,w,x,y,r){
 const ring=[];
 for(let i=-6;i<6;i++)ring.push([i,-6]);
 for(let i=-6;i<6;i++)ring.push([6,i]);
 for(let i=6;i>-6;i--)ring.push([i,6]);
 for(let i=6;i>-6;i--)ring.push([-6,i]);
 let best=null,limit=r;
 for(let j=Math.ceil(y-r);j<=y+r;j++)for(let i=Math.ceil(x-r);i<=x+r;i++){
  if(gray(j*w+i)>190||Math.hypot(i-x,j-y)>r)continue;
  const dark=ring.map(([dx,dy])=>gray((j+dy)*w+i+dx)<195);
  const gap=dark.indexOf(false);
  if(gap<0)continue;
  const arms=[];
  let count=0,sx=0,sy=0;
  for(let k=1;k<=ring.length;k++){
   const idx=(gap+k)%ring.length;
   if(dark[idx]){count++;sx+=ring[idx][0];sy+=ring[idx][1];}
   else if(count){arms.push([sx/count,sy/count]);count=0;sx=0;sy=0;}
  }
  if(arms.length!==4)continue;
  const [a,b,c,d]=arms,ux=c[0]-a[0],uy=c[1]-a[1],vx=d[0]-b[0],vy=d[1]-b[1];
  const det=ux*vy-uy*vx;
  if(Math.abs(det)<24)continue;
  const t=((b[0]-a[0])*vy-(b[1]-a[1])*vx)/det;
  const dx=a[0]+t*ux,dy=a[1]+t*uy;
  if(Math.hypot(dx,dy)>1.5)continue;
  // Four perimeter hits can also be two parallel strokes. Check each arm
  // continuously from its inferred intersection to the observed perimeter.
  const onInk=(x,y)=>{
   const col=Math.floor(x),row=Math.floor(y),fx=x-col,fy=y-row,k=row*w+col;
   const top=gray(k)*(1-fx)+gray(k+1)*fx,bottom=gray(k+w)*(1-fx)+gray(k+w+1)*fx;
   return top*(1-fy)+bottom*fy<215;
  };
  if(!arms.every(([ax,ay])=>[0,.25,.5,.75,1].every(f=>
   onInk(i+dx+(ax-dx)*f,j+dy+(ay-dy)*f))))continue;
  const dist=Math.hypot(i+dx-x,j+dy-y);
  if(dist<=limit){limit=dist;best=[i+dx,j+dy];}
 }
 return best;
}
export function zoomWheelRatio(e,pageSize){
 const delta=e.deltaX||-e.wheelDeltaX||((e.shiftKey||e.ctrlKey)?e.deltaY:0);
 if(!delta)return 1;
 const unit=e.deltaMode===1?16:e.deltaMode===2?pageSize:1;
 return Math.exp(-Math.max(-240,Math.min(240,delta*unit))*.002);
}
// The stored drawing is a raster. Prefer corners where the surrounding ink
// changes direction, then the nearest visible stroke within the pick radius.
export function inkSnap(){
 let last,ready;
 return async function(view,x,y,radius){
  if(last!==view.blob){
   last=view.blob;
   ready=createImageBitmap(last).then(bitmap=>{
    const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();
    return ctx;
   });
  }
  const ctx=await ready;
  const r=Math.max(1,Math.min(32,radius)),pad=Math.ceil(r)+8;
  const ox=Math.floor(x)-pad,oy=Math.floor(y)-pad,w=2*pad+1;
  const {data}=ctx.getImageData(ox,oy,w,w);
  const gray=(i)=>{const j=4*i;return data[j+3]?(data[j]+2*data[j+1]+data[j+2])/4:255;};
  const crossing=crossingNear(gray,w,x-ox-.5,y-oy-.5,r);
  if(crossing)return [ox+crossing[0]+.5,oy+crossing[1]+.5];
  let corner,stroke,cd=Infinity,sd=Infinity;
  for(let j=3;j<w-3;j++)for(let i=3;i<w-3;i++){
   const px=ox+i+.5,py=oy+j+.5,d=Math.hypot(px-x,py-y),idx=j*w+i;
   if(d>r||gray(idx)>185)continue;
   if(d<sd){stroke=[px,py];sd=d;}
   if(d>=cd)continue;
   let xx=0,yy=0,xy=0;
   for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){
    const k=idx+u+v*w,gx=gray(k+1)-gray(k-1),gy=gray(k+w)-gray(k-w);
    xx+=gx*gx;yy+=gy*gy;xy+=gx*gy;
   }
   if(Math.min(xx,yy)>12000&&(xx*yy-xy*xy)>.12*(xx+yy)**2){corner=[px,py];cd=d;}
  }
  return corner||stroke;
 };
}

// Preserve the crop of each drawing when a newly placed point redraws the board.
export function drawingWheel(host, selector){
 const crops=new Map();
 const crop=(view,key)=>crops.get(key)||[0,0,view.width,view.height];
 host.addEventListener('wheel',event=>{
  const svg=event.target.closest(selector);
  if(!svg)return;
  const ratioStep=zoomWheelRatio(event,svg.clientWidth);
  if(ratioStep===1)return;
  event.preventDefault();
  const image=svg.querySelector('image'),w=image.width.baseVal.value,h=image.height.baseVal.value;
  const current=svg.viewBox.baseVal,point=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const nextWidth=Math.max(w/24,Math.min(w,current.width/ratioStep));
  const ratio=nextWidth/current.width,nextHeight=h*nextWidth/w;
  const left=Math.max(0,Math.min(w-nextWidth,point.x+(current.x-point.x)*ratio));
  const top=Math.max(0,Math.min(h-nextHeight,point.y+(current.y-point.y)*ratio));
  const next=[left,top,nextWidth,nextHeight];
  crops.set(svg.dataset.crop,next);
  svg.setAttribute('viewBox',next.join(' '));
 },{passive:false});
 return (view,key)=>crop(view,key).join(' ');
}
