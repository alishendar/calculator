
export function mountFacade(form,project,old){
 const host=form.querySelector('[data-facade-grid]');
 const kind=form.elements.kind;
 const legacy=['profile','secondary','fill'].map(key=>form.elements[key]);
 const grid=structuredClone(old.grid??{posts:[{ref:old.profile??''},{ref:old.profile??''}],rails:[{ref:old.secondary??''},{ref:old.secondary??''}],fills:{'0:0':old.fill??''}});
 const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const select=(rows,value,attr)=>'<select '+attr+'><option value="">Sélectionner</option>'+rows.map(r=>'<option value="'+e(r.id)+'"'+(r.id===value?' selected':'')+'>'+e(r.name+(r.sectionName?' · '+r.sectionName:''))+'</option>').join('')+'</select>';
 const size=()=>[form.elements.width.valueAsNumber,form.elements.height.valueAsNumber];
 const axis=(list,length)=>list.map((m,i)=>i===0?0:i===list.length-1?length:Number(m.at??length*i/(list.length-1)));
 function markup(list,key,label,length){
  return '<fieldset><legend>'+label+'</legend>'+list.map((m,i)=>'<div class="form-grid"><label class="field">'+label+' '+(i+1)+' · profilé'+select(project.profiles,m.ref,'data-axis="'+key+'" data-index="'+i+'" data-prop="ref"')+'</label><label class="field">Position (mm)<input type="number" step="any" data-axis="'+key+'" data-index="'+i+'" data-prop="at" value="'+e(axis(list,length)[i])+'" '+(i===0||i===list.length-1?'readonly':'')+'></label></div>').join('')+'<div class="row"><button type="button" data-add="'+key+'">Ajouter</button>'+(list.length>2?'<button type="button" data-remove="'+key+'">Retirer le dernier intermédiaire</button>':'')+'</div></fieldset>';
 }
 function render(){
  host.hidden=kind.value!=='Panneau de façade';
  legacy.forEach(el=>{el.disabled=!host.hidden;el.parentElement.hidden=!host.hidden;el.parentElement.style.display=host.hidden?'':'none'});
  if(host.hidden)return;
  const [w,h]=size();
  host.innerHTML='<h3>Trame de façade</h3><p class="muted">Positions depuis la gauche et depuis le bas. Les dimensions des baies sont mesurées entre axes.</p><div class="facade-editor"><div>'+markup(grid.posts,'posts','Montant',w)+markup(grid.rails,'rails','Traverse',h)+'</div><div><div data-grid-preview></div><fieldset><legend>Remplissages par baie</legend>'+grid.posts.slice(1).map((_,i)=>grid.rails.slice(1).map((_,j)=>'<label class="field">Baie '+(i+1)+' · '+(j+1)+select(project.fills,grid.fills[i+':'+j],'data-bay="'+i+':'+j+'"')+'</label>').join('')).join('')+'</fieldset></div></div>';
  draw();
 }
 function draw(){
  const [w,h]=size(), xs=axis(grid.posts,w),ys=axis(grid.rails,h), target=host.querySelector('[data-grid-preview]');
  if(!target)return;
  if(![xs,ys].every(a=>a.every((v,i)=>Number.isFinite(v)&&(i===0||v>a[i-1])))){target.textContent='Vérifiez les dimensions et l’ordre des positions.';return;}
  const scale=Math.min(340/w,220/h), X=x=>20+x*scale,Y=y=>20+(h-y)*scale;
  let shapes='';
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++){
   const x=X(xs[i]),y=Y(ys[j+1]),bw=(xs[i+1]-xs[i])*scale,bh=(ys[j+1]-ys[j])*scale;
   shapes+='<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+bh+'" fill="'+(grid.fills[i+':'+j]?'#d8e9eb':'#f2f3f4')+'" stroke="#384d57"/>';
   if(bw>35&&bh>20)shapes+='<text x="'+(x+bw/2)+'" y="'+(y+bh/2)+'" text-anchor="middle" font-size="12">'+(i+1)+' · '+(j+1)+'</text>';
  }
  target.innerHTML='<svg viewBox="0 0 380 265" role="img" aria-label="Élévation de la trame de façade">'+shapes+'</svg>';
 }
 host.addEventListener('change',e=>{
  const {axis:key,index,prop,bay}=e.target.dataset;
  if(key)grid[key][index][prop]=prop==='at'?e.target.valueAsNumber:e.target.value;
  if(bay)grid.fills[bay]=e.target.value;
  draw();
 });
 host.addEventListener('click',e=>{
  const {add,remove}=e.target.dataset;
  if(!add&&!remove)return;
  if(add){if(grid[add].length>=12)return;grid[add].splice(-1,0,{ref:''});}
  else grid[remove].splice(-2,1);
  const key=add??remove, last=grid[key].length-2;
  for(const bay of Object.keys(grid.fills))if(Number(bay.split(':')[key==='posts'?0:1])>=last-(add?1:0))delete grid.fills[bay];
  render();
 });
 kind.addEventListener('change',render);
 for(const key of ['width','height'])form.elements[key].addEventListener('change',render);
 render();
 return ()=>{
  if(host.hidden)return {};
  const [w,h]=size();
  const result={fills:{...grid.fills}};
  for(const [key,length] of [['posts',w],['rails',h]]){
   const positions=axis(grid[key],length);
   if(!positions.every((x,i)=>Number.isFinite(x)&&(i===0||x>positions[i-1])))throw Error('Les positions doivent être croissantes et comprises dans le panneau.');
   result[key]=grid[key].map((m,i)=>({at:positions[i],ref:m.ref}));
   if(result[key].some(m=>!project.profiles.some(p=>p.id===m.ref)))throw Error('Sélectionnez un profilé du projet pour chaque montant et traverse.');
  }
  for(let i=0;i<result.posts.length-1;i++)for(let j=0;j<result.rails.length-1;j++)if(!project.fills.some(f=>f.id===result.fills[i+':'+j]))throw Error('Sélectionnez un remplissage du projet pour chaque baie.');
  return {grid:result,profile:'',secondary:'',fill:''};
 };
}
