import{reduction,bucklingCurves}from'./stability.mjs';
const $=id=>document.getElementById(id),fmt=(n,d=5)=>Number.isFinite(n)?new Intl.NumberFormat('fr-CH',{maximumFractionDigits:d}).format(n):n===Infinity?'∞':'—',esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const mcrPresets={
 uniform:{label:'Moment uniforme conservatif',C1:1,C2:0},
 qSimple:{label:'q uniforme · appuis simples dans le plan',C1:1.127,C2:.454},
 qFixed:{label:'q uniforme · encastrements dans le plan',C1:2.578,C2:1.554},
 pSimple:{label:'P au milieu · appuis simples dans le plan',C1:1.348,C2:.630},
 pFixed:{label:'P au milieu · encastrements dans le plan',C1:1.683,C2:1.645}
};
export function curveDiagram(q,curves){
 const colors={a:'#087e80',b:'#2f6eb4',c:'#b67923',d:'#a83e55'},X=l=>42+l*145,Y=c=>207-c*174;
 let svg='<svg viewBox="0 0 520 255" role="img" aria-label="Courbes de réduction SIA et courbes utilisées">';
 for(let l=0;l<=3;l+=.5)svg+=`<path d="M${X(l)} 33V207" stroke="#e2e9eb"/><text x="${X(l)-7}" y="225" font-size="10">${fmt(l,1)}</text>`;
 for(let c=0;c<=1;c+=.2)svg+=`<path d="M42 ${Y(c)}H477" stroke="#e2e9eb"/><text x="12" y="${Y(c)+3}" font-size="10">${fmt(c,1)}</text>`;
 for(const[curve,alpha]of Object.entries(bucklingCurves)){const points=Array.from({length:151},(_,i)=>`${X(i/50)},${Y(reduction(i/50,alpha).chi)}`).join(' ');svg+=`<polyline points="${points}" fill="none" stroke="${colors[curve]}" stroke-width="${curves.includes(curve)?2.5:1.2}"/><text x="${52+'abcd'.indexOf(curve)*105}" y="18" fill="${colors[curve]}" font-size="11">${curve} · α=${fmt(alpha)}</text>`;}
 for(const axis of ['y','z']){const b=q?.buckling?.[axis];if(!b||b.lambda>3)continue;svg+=`<circle cx="${X(b.lambda)}" cy="${Y(b.chi)}" r="4" fill="${colors[b.curve]}" stroke="white"/><text x="${X(b.lambda)+6}" y="${Y(b.chi)+(axis==='y'?-7:14)}" font-size="10">${axis}ₛ</text>`;}
 return svg+'<text x="435" y="246" font-size="11">λ̄K</text><text x="5" y="20" font-size="11">χK</text></svg>';
}
export function stabilityDemonstration(s,q){
 if(q.invalid)return '<p>Corriger les paramètres pour établir la démonstration numérique.</p>';
 const d=q.config,p=s.section,code=lines=>`<code>${lines.map(esc).join('<br>')}</code>`;let html='';
 if(d.buckling){html+='<h3>1 · Flambage de compression</h3>';for(const axis of ['y','z']){const b=q.buckling[axis];html+=`<h4>Autour de ${axis}ₛ · courbe ${b.curve}</h4>`+code([
  `E=${fmt(s.E)} MPa ; A=${fmt(p.A*100)} mm² ; I=${fmt((axis==='y'?p.Iy:p.Iz)*1e4)} mm⁴ ; Lk=${fmt(b.length*1000)} mm`,
  `i=√(I/A)=${fmt(b.i)} mm ; λk=Lk/i=${fmt(b.slenderness)} (limite ${d.slendernessLimit})`,
  `Ncr=π²EI/Lk²=${fmt(b.Ncr)} kN ; NEd=max(0,−N)=${fmt(q.env.N)} kN`,
  `λ̄K=√(A fy/Ncr)=${fmt(b.lambda)} ; αK=${fmt(b.alpha)}`,
  `ΦK=½[1+αK(λ̄K−0,2)+λ̄K²]=${fmt(b.phi)} ; χK=${fmt(b.chi)}`,
  `NK,Rd=χK A fy/1,05=${fmt(b.NRd)} kN ; η=NEd/NK,Rd=${fmt(q.env.N/b.NRd)}`]);}}
 if(d.lateral){html+='<h3>2 · Déversement en flexion</h3>';if(d.ltbMethod==='restrained')html+='<p>Maintien continu déclaré : aucune réduction de déversement n’est calculée. La résistance élastique de section et la réalité du maintien restent à vérifier.</p>';
  else if(d.ltbMethod==='manual')html+=code([`Mcr=${fmt(q.Mcr)} kNm · valeur externe`,d.mcrReference||'Joindre la justification de Mcr correspondant au tronçon, aux maintiens et aux charges réels.']);
  else if(q.mcrDetail){const m=q.mcrDetail;html+=code([
   `LD=${fmt(d.Ld)} m ; E=${fmt(s.E)} MPa ; ν=${fmt(s.nu)} ; G=${fmt(m.G)} MPa`,
   `Imin=${fmt((q.minor==='y'?p.Iy:p.Iz))} cm⁴ ; J=${fmt(p.K)} cm⁴ ; Iw=${fmt(m.Iw)} cm⁶`,
   d.useIw?`Iw utilisé · ${d.iwSource||'origine à documenter'}`:'Iw favorable négligé ; cela ne signifie pas Iw physique nul.',
   `C1=${fmt(m.C1)} ; C2=${fmt(m.C2)} ; C3=0 (sans effet : zj=0, section bisymétrique)`,
   `k=${fmt(m.k)} ; kw=${fmt(m.kw)} ; zg=${fmt(m.zg)} mm ; zj=0 mm`,
   `P=π² E Imin/(k LD)²=${fmt(m.P)} N`,
   `B=(k/kw)² Iw/Imin=${fmt(m.B)} mm²`,
   `H=(k LD)² GJ/(π² E Imin)=${fmt(m.H)} mm²`,
   `e=C2 zg−C3 zj=${fmt(m.e)} mm ; √(B+H+e²)=${fmt(m.root)} mm`,
   `Mcr=C1 P[√(B+H+e²)−e]/10⁶=${fmt(q.Mcr)} kNm`,
   d.ltbMethod==='factors'?`Référence des coefficients : ${d.mcrReference||'à préciser'}`:'C1=1 ; k=kw=1 ; charge en C ; moment maximal appliqué uniformément, aucun gain de gradient.'
  ]);}
  if(q.Mcr>0)html+=code([`Wλ=${fmt(q.Wlambda)} cm³ · ${['1','2'].includes(s.design?.sectionClass)?'max(Wel,Wpl géométrique), C3:2016':'Wel, classe 3 ou classe non renseignée'}`,
   `λ̄D=√(Wλ fy/Mcr)=${fmt(q.lambdaD)} ; αD=${fmt(d.alphaD)} ; plateau λ̄D0=0,4`,
   `ΦD=½[1+αD(λ̄D−0,4)+λ̄D²]=${fmt(q.phiD)} ; χD=${fmt(q.chiD)}`,
   `MD,Rd=χD Wel,fort fy/1,05=${fmt(q.MD)} kNm (limité à Wel)`,
   `|Mfort|max=${fmt(q.env[q.major==='y'?'My':'Mz'])} kNm ; ηD=|Mfort|max/MD,Rd=${fmt(q.env[q.major==='y'?'My':'Mz']/q.MD)}`]);
  html+='<p>La formule élastique de Mcr peut suivre SN003b ; la réduction de résistance reste SIA 263 avec plateau 0,4. Les courbes Eurocode à plateau 0,2 des documents pédagogiques ne sont pas substituées aux règles SIA. zg positif correspond à une charge agissant depuis son point d’application vers C ; une charge supérieure descendante est déstabilisante.</p>';
 }
 const interactions=q.rows.filter(v=>v.id.startsWith('interaction-'));if(interactions.length){const N=q.env.N,major=q.major,minor=q.minor;html+='<h3>3 · Interaction compression et flexion</h3>'+code([
  `Nmax=${fmt(N)} kN à x=${fmt(q.env.locations.N.x)} m`,
  `|My|max=${fmt(q.env.My)} kNm à x=${fmt(q.env.locations.My.x)} m ; |Mz|max=${fmt(q.env.Mz)} kNm à x=${fmt(q.env.locations.Mz.x)} m`,
  `ωfort=ωfaible=1 ; 1−N/Ncr,fort=${fmt(1-N/q.buckling[major].Ncr)} ; 1−N/Ncr,faible=${fmt(1-N/q.buckling[minor].Ncr)}`,
  ...interactions.map(v=>`${v.name} : η=${fmt(v.eta)} = N/NK,Rd + |Mfort|/[MD,Rd(1−N/Ncr,fort)] + |Mfaible|/[Mel,Rd(1−N/Ncr,faible)]`)
 ])+'<p>Les maxima peuvent être à des coupes différentes ; cette interaction utilise leur enveloppe conservative sur le tronçon, et non une fausse coupe unique. Les flèches restent au premier ordre.</p>';}
 return html;
}
