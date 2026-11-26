// Mount the workshop controls in the page while keeping their drawing styles local.
export async function mountWorkshop(host,folder,stylesheet){
 const base=new URL('./'+folder+'/',import.meta.url);
 const [markup,css]=await Promise.all(['index.html',stylesheet].map(async path=>{
  const response=await fetch(new URL(path,base));
  if(!response.ok)throw Error('Chargement impossible · '+path);
  return response.text();
 }));
 const template=new DOMParser().parseFromString(markup,'text/html');
 template.querySelectorAll('script').forEach(script=>script.remove());
 const root=host.attachShadow({mode:'open'}),body=document.createElement('div'),style=document.createElement('style');
 style.textContent=css.replace(/:root/g,':host')+'\n[hidden]{display:none!important} main,main>aside,.workspace{height:auto!important;max-height:none!important;overflow:visible!important;position:static!important}main{max-width:none!important;padding:0!important}';
 body.append(...template.body.childNodes);
 root.append(style,body);
 host.dispatchEvent(new CustomEvent('sottas-editor-mounted',{bubbles:true}));
 return {body,documentElement:body,getElementById:id=>root.getElementById(id),querySelector:s=>root.querySelector(s),
  querySelectorAll:s=>root.querySelectorAll(s),createElement:tag=>document.createElement(tag),
  addEventListener:(...args)=>root.addEventListener(...args),dispatchEvent:event=>root.dispatchEvent(event)};
}
