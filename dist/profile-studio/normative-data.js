// Reference facts transcribed from the user's SIA 260:2013 and SIA 261:2020 PDFs.
// These tables are reference data, not automatic declarations that a project complies.
export const NORMATIVE_SOURCES={
 sia260:{label:'SIA 260:2013 · tableau 1 p.30, formules 16–23 pp.31–32, tableau 2 p.33 · document fourni',file:'SIA 260_2013 - Base pour l’élaboration des projets de structures porteuses.pdf'},
 sia261:{label:'SIA 261:2020 · §16.2, tableaux 24–25 et §16.7 · document fourni',file:'SIA 261_2020 - Actions sur les Structures porteuses.pdf'},
 szs:{label:'SZS · Swiss Annex, Structural basics · pp.2–3',url:'https://shop.szs.ch/CustomUpload/374O357O340O370O356O369O350O338O371O352O359O363O353O352O372O345O356O365O371O369O372O364O338O354O359O374O356O360O377O/SZS_SwissAnnex_Structural_basics.pdf'},
 enie:{label:'OFEV 2023 · Sécurité sismique des ENIE · annexe A5',url:'https://www.bafu.admin.ch/fr/elements-non-structuraux-installations-et-equipements-enie'}
};

// gammaQ applies to the LEADING variable action. An accompanying action uses psi0,
// without another factor 1.50 (SIA 260:2013 eq.16; SZS explicit gammaQ,i = 1.00).
export const SIA260_GAMMA=[
 {id:'type1',label:'ELU type 1 · stabilité d’ensemble',Gsup:1.10,Ginf:.90,Qleading:1.50,Qaccompanying:1.00,source:'SIA 260:2013 tableau 1 et formule 16'},
 {id:'type2',label:'ELU type 2 · résistance de la structure / du composant',Gsup:1.35,Ginf:.80,Qleading:1.50,Qaccompanying:1.00,source:'SIA 260:2013 tableau 1 et formule 16'},
 {id:'type3',label:'ELU type 3 · terrain de fondation',Gsup:1.00,Ginf:1.00,Qleading:1.30,Qaccompanying:1.00,source:'SIA 260:2013 tableau 1 et formule 16'},
 {id:'sls',label:'ELS · valeurs caractéristiques',Gsup:1,Ginf:1,Qleading:1,Qaccompanying:1,source:'SIA 260:2013 §4.4.4 ; appliquer ψ selon le cas rare/fréquent/quasi permanent'},
 {id:'seismic',label:'Situation de projet Séisme · ELU',Gsup:1,Ginf:1,Qleading:null,Qaccompanying:1,source:'SIA 260:2013 formule 17 : Gk + Ad + Σ ψ2,i Qki ; pas une combinaison ELU durable'}
];
export const SIA260_PSI=[
 {id:'A',label:'Charges utiles A · habitation',psi0:.7,psi1:.5,psi2:.3},
 {id:'B',label:'Charges utiles B · bureaux',psi0:.7,psi1:.5,psi2:.3},
 {id:'C',label:'Charges utiles C · réunion',psi0:.7,psi1:.7,psi2:.6},
 {id:'D',label:'Charges utiles D · vente',psi0:.7,psi1:.7,psi2:.6},
 {id:'E',label:'Charges utiles E · entreposage',psi0:1,psi1:.9,psi2:.8},
 {id:'F',label:'Trafic F · véhicules < 3,5 t',psi0:.7,psi1:.7,psi2:.6},
 {id:'G',label:'Trafic G · véhicules 3,5 à 16 t',psi0:.7,psi1:.5,psi2:.3},
 {id:'H',label:'Charges utiles H · toits',psi0:0,psi1:0,psi2:0},
 {id:'snow',label:'Neige · altitude de référence h₀ en m',psi0:null,psi1:null,psi2:null,formula:['max(0, 1 − 60/h₀)','max(0, 1 − 250/h₀)','max(0, 1 − 1000/h₀)']},
 {id:'wind',label:'Vent',psi0:.6,psi1:.5,psi2:0},
 {id:'temperature',label:'Température',psi0:.6,psi1:.5,psi2:0},
 {id:'earth',label:'Poussée des terres',psi0:.7,psi1:.7,psi2:.7},
 {id:'water',label:'Pression hydraulique',psi0:.7,psi1:.7,psi2:.7}
].map(row=>({...row,source:'SIA 260:2013 annexe A, tableau 2 p.33'}));
export const SIA260_COMBINATIONS=[
 {id:'ULS',label:'ELU durable / transitoire',formula:'γG Gk + γQ,1 Qk,1 + Σ ψ0,i Qk,i',note:'Action prépondérante unique ; les accompagnantes ne reçoivent pas γQ,1.'},
 {id:'SLS-rare',label:'ELS rare',formula:'Gk + Qk,1 + Σ ψ0,i Qk,i'},
 {id:'SLS-frequent',label:'ELS fréquent',formula:'Gk + ψ1,1 Qk,1 + Σ ψ2,i Qk,i'},
 {id:'SLS-quasi',label:'ELS quasi permanent',formula:'Gk + Σ ψ2,i Qk,i'},
 {id:'earthquake',label:'Séisme · sécurité structurale',formula:'Gk + Ad + Σ ψ2,i Qk,i',note:'Le calcul de Ad doit correspondre au système étudié ; ENIE et structure porteuse sont distincts.'}
];
export function referencePsi(action,h0){const row=SIA260_PSI.find(v=>v.id===action);if(!row)throw Error('Catégorie ψ inconnue.');if(action!=='snow')return {...row};if(!Number.isFinite(h0)||h0<=0)throw Error('Altitude de référence neige h₀ > 0 m requise.');return {...row,psi0:Math.max(0,1-60/h0),psi1:Math.max(0,1-250/h0),psi2:Math.max(0,1-1000/h0),h0};}

export const SEISMIC_ZONES=[{id:'Z1a',agd:.6},{id:'Z1b',agd:.8},{id:'Z2',agd:1},{id:'Z3a',agd:1.3},{id:'Z3b',agd:1.6}]; // m/s², SIA 261:2020 §16.2.1.2
export const SEISMIC_GROUND=[
 {id:'A',S:1,TB:.07,TC:.25,TD:2,lg:600},
 {id:'B',S:1.2,TB:.08,TC:.35,TD:2,lg:500},
 {id:'C',S:1.45,TB:.10,TC:.40,TD:2,lg:400},
 {id:'D',S:1.70,TB:.10,TC:.50,TD:2,lg:300},
 {id:'E',S:1.70,TB:.09,TC:.25,TD:2,lg:500},
 {id:'F',S:null,TB:null,TC:null,TD:null,lg:null,note:'Étude de site spectrale requise ; aucun spectre générique.'}
]; // SIA 261:2020 tableau 24 p.66. lg in m, periods in s.
export const SEISMIC_IMPORTANCE=[{id:'I',gammaF:1,label:'CO I'},{id:'II',gammaF:1.2,label:'CO II'},{id:'III',gammaF:1.5,label:'CO III'}];

export function elasticSpectrum(T,{agd,S,TB,TC,TD,damping=.05,vertical=false}){
 if(![T,agd,S,TB,TC,TD,damping].every(Number.isFinite)||T<0||agd<0||S<=0||!(0<TB&&TB<=TC&&TC<=TD)||damping<0)throw Error('Paramètres de spectre élastique invalides.');
 const eta=Math.max(.55,Math.sqrt(1/(.5+10*damping)));let Se;if(T<=TB)Se=agd*S*(1+(2.5*eta-1)*T/TB);else if(T<=TC)Se=2.5*agd*S*eta;else if(T<=TD)Se=2.5*agd*S*eta*TC/T;else Se=2.5*agd*S*eta*TC*TD/(T*T);return {Se:Se*(vertical?.7:1),eta,T,unit:'m/s²',source:'SIA 261:2020 §16.2.3, formules 26–30'};
}

// Equivalent horizontal force on a non-structural element (ENIE), not a building analysis.
// qa = 1.5 generally; qa = 1.0 for uplift / overturning (SIA 261:2020 §16.7.3).
// If periods are unknown, explicit resonance=true uses Ta/T1=1 as a conservative bound.
export function seismicENIE({massKg,agd,S,gammaF=1,qa=1.5,za,h,Ta,T1,resonance=false}){
 if(![massKg,agd,S,gammaF,qa,za,h].every(Number.isFinite)||massKg<0||agd<0||S<=0||gammaF<=0||qa<=0||h<=0||za<0||za>h)throw Error('Séisme ENIE : masse, agd, sol, importance, qa, hauteur de pose et hauteur du bâtiment invalides.');
 if(!resonance&&(!Number.isFinite(Ta)||Ta<0||!Number.isFinite(T1)||T1<=0))throw Error('Périodes Ta et T1 requises, ou sélectionner explicitement la borne de résonance.');
 const ratio=resonance?1:Ta/T1,rawAmplification=3*(1+za/h)/(1+(1-ratio)**2)-.5,amplification=Math.max(1,rawAmplification),acceleration=gammaF*agd*S/qa*amplification,forceN=massKg*acceleration;
 return {forceN,forceKN:forceN/1000,weightKN:massKg*9.81/1000,acceleration,coefficient:acceleration/9.81,amplification,rawAmplification,ratio,resonance,source:'SIA 261:2020 §16.7.2, formule 49 ; OFEV 2023 annexe A5',note:'À étudier dans les deux directions horizontales ; les déformations imposées par le bâtiment et les ancrages exigent aussi une vérification.'};
}

// Exact free uniform thermal section response for PERFECTLY BONDED shells with
// piecewise uniform temperature, linear elasticity, Saint-Venant beam kinematics.
// Each shell: A mm²; y,z centroid positions mm; Iy,Iz,Iyz own-centroid mm4;
// E MPa; alpha 1/K; deltaT K relative to the stress-free reference state.
// Local strain: eps_x = eps0 - kappa_z*(y-yE) + kappa_y*(z-zE).
export function thermalRigidShells({shells,L}){
 if(!Array.isArray(shells)||!shells.length||!Number.isFinite(L)||L<=0)throw Error('Thermique : coques et longueur positives requises.');
 for(const s of shells)if(![s.A,s.y,s.z,s.Iy,s.Iz,s.Iyz??0,s.E,s.alpha,s.deltaT].every(Number.isFinite)||s.A<=0||s.E<=0||s.alpha<0||s.Iy<0||s.Iz<0)throw Error('Thermique : données de coque invalides.');
 const EA=shells.reduce((v,s)=>v+s.E*s.A,0),yE=shells.reduce((v,s)=>v+s.E*s.A*s.y,0)/EA,zE=shells.reduce((v,s)=>v+s.E*s.A*s.z,0)/EA;let Hyy=0,Hzz=0,Hyz=0,B0=0,By=0,Bz=0;
 for(const s of shells){const y=s.y-yE,z=s.z-zE,k=s.E*s.A*s.alpha*s.deltaT;Hyy+=s.E*(s.Iz+s.A*y*y);Hzz+=s.E*(s.Iy+s.A*z*z);Hyz+=s.E*((s.Iyz||0)+s.A*y*z);B0+=k;By+=k*y;Bz+=k*z;}
 const determinant=Hyy*Hzz-Hyz*Hyz;if(determinant<=0)throw Error('Thermique : tenseur de rigidité singulier.');const ay=(By*Hzz-Bz*Hyz)/determinant,az=(Bz*Hyy-By*Hyz)/determinant,eps0=B0/EA;
 return {eps0,kappaY:az,kappaZ:-ay,freeDeltaL:eps0*L,yE,zE,EA,EIy:Hzz,EIz:Hyy,EIyz:Hyz,thermalResultant:{N:B0,My:Bz,Mz:-By},fullyBlocked:{N:-B0,My:-Bz,Mz:By},shells:shells.map(s=>({...s,freeDeltaL:s.alpha*s.deltaT*L,stressAtOwnCentroid:s.E*(eps0+ay*(s.y-yE)+az*(s.z-zE)-s.alpha*s.deltaT)})),scope:'Liaison rigide parfaite seulement. Pas de modèle de glissement thermique EN/MBU ; les appuis réels doivent être résolus par le modèle de barres.'};
}
