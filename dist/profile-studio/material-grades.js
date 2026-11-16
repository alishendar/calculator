// Mechanical data: user's EN 1999-1-1:2007 table 3.2b screenshots (extrusions).
// Strengths in MPa=N/mm², thickness in mm. A source is a data source, not a full verification.
export const MATERIAL_GRADES={
 '6060T6':{name:'EN AW 6060 T6',family:'aluminium',E:70000,nu:.3,density:2700,alpha:23e-6,gammaM:1.1,forms:['EP','ET','ERB','DT']},
 '6060T66':{name:'EN AW 6060 T66',family:'aluminium',E:70000,nu:.3,density:2700,alpha:23e-6,gammaM:1.1,forms:['EP','ET','ERB']},
 '6082T6':{name:'EN AW 6082 T6',family:'aluminium',E:70000,nu:.3,density:2700,alpha:23e-6,gammaM:1.1,forms:['EPO','EPH','ET','ERB','DT']},
 'S235':{name:'S235',family:'steel',E:210000,nu:.3,density:7850,alpha:12e-6,gammaM:1.05,forms:['rolled','hollow']},
 'S355':{name:'S355',family:'steel',E:210000,nu:.3,density:7850,alpha:12e-6,gammaM:1.05,forms:['rolled','hollow']}
};
export const MATERIAL_FORMS={EP:'Profilé filé EP',EPO:'Profilé ouvert filé EP/O',EPH:'Profilé creux filé EP/H',ET:'Tube filé ET',ERB:'Barre / rond filé ER/B',DT:'Tube étiré DT',rolled:'Produit laminé EN 10025',hollow:'Tube structurel · certificat de produit requis'};
const aluSource='Captures utilisateur · EN 1999-1-1:2007, tableau 3.2b · profilés filés et tubes';
export const ALUMINIUM_STRENGTHS=[
 {grade:'6060T6',forms:['EP','ET','ERB'],min:0,max:15,fo:140,fu:170,A:8,foHaz:60,fuHaz:100,rhoO:.43,rhoU:.59,bc:'A',np:24},
 {grade:'6060T6',forms:['DT'],min:0,max:20,fo:160,fu:215,A:12,foHaz:60,fuHaz:100,rhoO:.38,rhoU:.47,bc:'A',np:16},
 {grade:'6060T66',forms:['EP','ET','ERB'],min:0,max:3,fo:160,fu:215,A:8,foHaz:65,fuHaz:110,rhoO:.41,rhoU:.51,bc:'A',np:16},
 {grade:'6060T66',forms:['EP'],min:3,max:25,fo:150,fu:195,A:8,foHaz:65,fuHaz:110,rhoO:.43,rhoU:.56,bc:'A',np:18},
 {grade:'6082T6',forms:['EPO','EPH','ET'],min:0,max:5,fo:250,fu:290,A:8,foHaz:125,fuHaz:185,rhoO:.50,rhoU:.64,bc:'A',np:32},
 {grade:'6082T6',forms:['ET'],min:5,max:15,fo:260,fu:310,A:10,foHaz:125,fuHaz:185,rhoO:.48,rhoU:.60,bc:'A',np:25},
 {grade:'6082T6',forms:['ERB'],min:0,max:20,fo:250,fu:295,A:8,foHaz:125,fuHaz:185,rhoO:.50,rhoU:.63,bc:'A',np:27},
 {grade:'6082T6',forms:['ERB'],min:20,max:150,fo:260,fu:310,A:8,foHaz:125,fuHaz:185,rhoO:.48,rhoU:.60,bc:'A',np:25},
 {grade:'6082T6',forms:['DT'],min:0,max:5,fo:255,fu:310,A:8,foHaz:125,fuHaz:185,rhoO:.49,rhoU:.60,bc:'A',np:22},
 {grade:'6082T6',forms:['DT'],min:5,max:20,fo:240,fu:310,A:10,foHaz:125,fuHaz:185,rhoO:.52,rhoU:.60,bc:'A',np:17}
].map(row=>({...row,source:aluSource}));
export const STEEL_STRENGTHS={S235:[{min:0,max:16,fy:235},{min:16,max:40,fy:225},{min:40,max:100,fy:215},{min:100,max:150,fy:195}],S355:[{min:0,max:16,fy:355},{min:16,max:40,fy:345},{min:40,max:63,fy:335},{min:63,max:80,fy:325},{min:80,max:100,fy:315},{min:100,max:150,fy:295}]};
export const MATERIAL_SOURCES={aluminium:aluSource,S235:'https://britishsteel.co.uk/media/iqsccck2/s235jr.pdf',S355:'https://britishsteel.co.uk/media/mgkkvk1j/s355jr.pdf',steelVerification:'Atelier poutre · dist/sia.mjs · SIA 263:2013, résistance de section ; γM1=1,05, γM2=1,25'};
export function materialGrade(key,{form,thickness,welded=false,certificate=null}={}){
 const grade=MATERIAL_GRADES[key];if(!grade)return {valid:false,issues:['Nuance inconnue.']};const t=Number(thickness),physical={...grade,G:grade.E/(2*(1+grade.nu)),key,form,thickness:t,welded,alphaNote:'Coefficient de dilatation indicatif, modifiable selon données du produit.'};
 if(certificate){if(!(certificate.fy>0&&certificate.fu>=certificate.fy))return {...physical,valid:false,issues:['Certificat : fy > 0 et fu ≥ fy requis.']};return {...physical,...certificate,valid:true,source:certificate.source||'Certificat matière fourni',issues:[],fy:certificate.fy,fu:certificate.fu,certificate:true};}
 if(!Number.isFinite(t)||t<=0)return {...physical,valid:false,issues:['Épaisseur de calcul positive requise.']};if(!grade.forms.includes(form))return {...physical,valid:false,issues:['Choisissez la forme de produit correspondant à la table.']};
 if(grade.family==='aluminium'){const row=ALUMINIUM_STRENGTHS.find(r=>r.grade===key&&r.forms.includes(form)&&t>r.min&&t<=r.max);if(!row)return {...physical,valid:false,issues:['Épaisseur / forme hors domaine du tableau fourni : certificat matière requis, aucune extrapolation.']};return {...physical,...row,valid:true,issues:[],fy:welded?row.foHaz:row.fo,fu:welded?row.fuHaz:row.fu,fo:row.fo,fuBase:row.fu,source:aluSource,note:welded?'Résistances de zone affectée thermiquement retenues ; étendue HAZ et géométrie à justifier.':'Produit non soudé. Les résistances HAZ sont conservées séparément.'};}
 const row=STEEL_STRENGTHS[key].find(r=>t>r.min&&t<=r.max);if(!row)return {...physical,valid:false,issues:['Épaisseur hors des valeurs acier intégrées : certificat matière requis.']};
 const fu=key==='S235'?(t<=100?360:350):(t<3?510:t<=100?470:450);return {...physical,...row,valid:true,issues:[],fy:row.fy,fu,source:MATERIAL_SOURCES[key],certificateRequired:form==='hollow',note:form==='hollow'?'Préréglage nominal EN 10025 ; nuance, état, norme produit EN 10210/10219 et certificat du tube à confirmer.':'Préréglage de produit laminé ; sous-nuance, ténacité et certificat à confirmer.'};
}
export const lookupMaterialGrade=materialGrade;
export function sectionThickness(section){const p=section.manualProperties||section.properties||{};if(p.shape==='I')return Math.max(p.tw||0,p.tf||0);return p.t||section.materialSpec?.thickness||null;}
