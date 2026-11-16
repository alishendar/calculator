// Exact first absolute moments for the nominal doubly-symmetric geometry, in cm3.
// Wpl = integral |z| dA (or |y| dA). Not a transcription of catalog Wpl values.
export function plasticModuli(p){
 const rounded=(b,h,r)=>b*h*h/4-4*((h/2-r)*(1-Math.PI/4)*r*r+r**3/6);
 let y,z,A;
 if(p.shape==='RECT'){A=p.b*p.h;y=p.b*p.h**2/4;z=p.h*p.b**2/4;}
 else if(p.shape==='CHS'){A=Math.PI*(p.h**2-(p.h-2*p.t)**2)/4;y=z=(p.h**3-(p.h-2*p.t)**3)/6;}
 else if(p.shape==='RHS'){A=p.b*p.h-(4-Math.PI)*p.r**2-((p.b-2*p.t)*(p.h-2*p.t)-(4-Math.PI)*p.ri**2);y=rounded(p.b,p.h,p.r)-rounded(p.b-2*p.t,p.h-2*p.t,p.ri);z=rounded(p.h,p.b,p.r)-rounded(p.h-2*p.t,p.b-2*p.t,p.ri);}
 else if(p.shape==='I'){const a=(1-Math.PI/4)*p.r**2;A=2*p.b*p.tf+p.tw*(p.h-2*p.tf)+4*a;y=(p.b*p.h**2-(p.b-p.tw)*(p.h-2*p.tf)**2)/4+4*((p.h/2-p.tf-p.r)*a+p.r**3/6);z=p.tf*p.b**2/2+(p.h-2*p.tf)*p.tw**2/4+4*((p.tw/2+p.r)*a-p.r**3/6);}
 else return null;
 return {A:A/100,Wy:y/1000,Wz:z/1000,source:'Wpl géométrique exact de la section nominale, congés inclus ; non tabulé C5'};
}
// A conservative *local* plastic lower bound, not SIA equations (44–48).
// Each pure normal stress field and elastic shear field is statically admissible.
// The sum of their utilization fractions bounds the convex von-Mises yield domain.
export function plasticEnvelope(stations,capacities){
 const terms=f=>({N:Math.abs(f.N)/capacities.N,My:Math.abs(f.My)/capacities.My,Mz:Math.abs(f.Mz)/capacities.Mz,Vy:Math.abs(f.Vy)/capacities.Vy,Vz:Math.abs(f.Vz)/capacities.Vz}),eta=f=>Object.values(terms(f)).reduce((a,b)=>a+b,0);
 let critical=stations[0];for(const f of stations)if(eta(f)>eta(critical))critical=f;
 return {critical,eta:eta(critical),terms:terms(critical)};
}
