export function logisticsTabs(host,back,title,workLabel,initial,select){
 const labels=['Informations générales',...[workLabel].flat(),'Contrôle de plausibilité et rapport'];
 host.innerHTML='<div class="facade-workspace"><aside class="facade-sidebar"><a class="facade-sidebar-title" href="'+back+'">'+title+'</a><nav aria-label="Étapes">'+labels.map((label,i)=>'<button type="button" data-logistics-step="'+i+'">'+label+'</button>').join('')+'</nav></aside><div class="facade-content" data-logistics-content></div></div>';
 const buttons=[...host.querySelectorAll('[data-logistics-step]')];
 const show=i=>{
  buttons.forEach((button,j)=>{if(i===j)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');});
  select(i);
 };
 buttons.forEach((button,i)=>button.onclick=()=>show(i));
 return {content:host.querySelector('[data-logistics-content]'),start:()=>show(initial)};
}
