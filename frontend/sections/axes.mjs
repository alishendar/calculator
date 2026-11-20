export function sectionAxes(x,y,right,top,size){
 const head=size*.85;
 return '<g class="section-local-axes" aria-label="Axes locaux y et z">'+
  '<path d="M'+x+' '+top+' V'+y+' H'+right+' M'+(x-head)+' '+(top+head)+' L'+x+' '+top+' l'+head+' '+head+
  ' M'+(right-head)+' '+(y-head)+' L'+right+' '+y+' l-'+head+' '+head+'" fill="none" stroke="#174852" stroke-width="1.15" vector-effect="non-scaling-stroke"/>'+
  '<text x="'+(right+size*.5)+'" y="'+(y+size*.3)+'" font-size="'+size*2+'">y</text>'+
  '<text x="'+(x+size*.55)+'" y="'+(top+size*.55)+'" font-size="'+size*2+'">z</text></g>';
}
