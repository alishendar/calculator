import {defaultModel,courseModel,solve,point,distributed,vector,support} from './mechanics.mjs';
import {createStressKit} from './section.mjs';
import {checkSIA,defaultDesign} from './sia.mjs';
export function referenceChecks(){
 const checks=[],near=(a,b)=>Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),base=()=>({...defaultModel(),C:0,points:[],distributed:[]});
 let s={...base(),points:[point(20,3)]},r=solve(s);
 checks.push({name:'Force centrale : réactions, moment et flèche PL³/48EI',pass:near(r.RA.Z,10)&&near(r.RB.Z,10)&&near(r.extrema.My.My,30)&&near(r.extrema.uz.uz,20*6**3/(48*r.EIy)*1000)});
 s={...base(),distributed:[distributed(10,0,6)]};r=solve(s);
 checks.push({name:'Charge complète : qL²/8 et 5qL⁴/384EI',pass:near(r.extrema.My.My,45)&&near(r.extrema.uz.uz,5*10*6**4/(384*r.EIy)*1000)});
 r=solve(courseModel());checks.push({name:'Cours 7 : charges descendantes −Z, réactions globales +20/+8',pass:near(r.RA.Z,-20)&&near(r.RB.Z,-8)&&near(r.extrema.My.My,-40)&&near(r.at(1).N,-16*Math.cos(Math.PI/6))});
 s={...base(),distributed:[distributed(10,1,4)]};r=solve(s);checks.push({name:'Charge partielle : résultante 30 kN en 2,5 m',pass:near(r.RA.Z,17.5)&&near(r.RB.Z,12.5)&&near(r.at(2).Vz,7.5)&&near(r.at(2).My,30)});
 s={...base(),points:[point(20,3,90)]};r=solve(s);checks.push({name:'Flexion Y : Mz négatif, uy positif',pass:near(r.at(3).Mz,-30)&&near(r.at(3).My,0)&&near(r.at(3).uy,20*6**3/(48*r.EIz)*1000)});
 s={...base(),distributed:[distributed(10,0,3)]};r=solve(s);checks.push({name:'C4 p.170 cas 2 : charge sur demi-portée',pass:near(r.RA.Z,22.5)&&near(r.RB.Z,7.5)&&near(r.extrema.My.My,9/128*10*6**2)&&near(r.at(3).uz,5/768*10*6**4/r.EIy*1000)});
 s={...base(),distributed:[distributed(10,0,2)]};r=solve(s);checks.push({name:'C4 p.170 cas 3 : charge partielle depuis A',pass:near(r.RA.Z,10*2*(1-2/(2*6)))&&near(r.at(3).uz,10*2**2*6**2*(1.5-(2/6)**2)/(48*r.EIy)*1000)});
 const v=vector(20,30,40);checks.push({name:'Angles : norme du vecteur et composantes',pass:near(Math.hypot(v.X,v.Y,v.Z),20)&&near(v.X,20*Math.sin(40*Math.PI/180))&&near(v.Y,20*Math.cos(40*Math.PI/180)*.5)});
 s=base();const kit=createStressKit(s.section),f={N:-30,My:12,Mz:5,Vy:3,Vz:8},a=kit.stress(f,4,5);
 checks.push({name:'σx et von Mises au même point',pass:near(a.sigma,a.N+a.My+a.Mz)&&near(a.vm*a.vm,a.sigma*a.sigma+3*(a.Vy*a.Vy+a.Vz*a.Vz))});
 s={...base(),supports:[support(0,'pin'),support(3,'roller'),support(6,'roller')],distributed:[distributed(10,0,6)]};r=solve(s);checks.push({name:'Poutre continue : moment sur appui −ql²/8',pass:near(r.at(3).My,-11.25)&&near(r.reactions[1].Z,-37.5)});
 const tension=solve({...base(),C:-25,xC:6});checks.push({name:'Force axiale positive : N+ en traction, déplacement +X',pass:near(tension.at(3).N,25)&&tension.at(6).ux>0});
 const st=defaultModel(),sr=solve(st),si=checkSIA(st,sr,createStressKit(st.section),{...defaultDesign(st.L),sectionClass:'3'});checks.push({name:'SIA 263 EE : enveloppe combinée de référence',pass:si.sectionPass&&near(si.etaEE,.5368072300906541)});
 return checks;
}
