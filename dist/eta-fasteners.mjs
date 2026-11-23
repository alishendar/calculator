const steelSheet=['S280GD','S320GD','S350GD'];
const rivetThickness=[.46,.59,.71,.84,.96,1.21,1.46,1.96];
const readMatrix=rows=>rows.map(row=>row.split(' ').map(value=>value==='-'?null:Number(value)));

// ETA-13/0255 (22.07.2022), annexes 3 à 8. Axes : ligne I, colonne II.
const rivet5Shear=readMatrix([
 '- - - - - - - 1.51','- - - - - - - 1.62','- - - - - - - 1.62','- - - - - - - 1.62',
 '- - - - - - 1.62 1.62','- - - - - 1.62 1.62 1.62','- - - - 1.62 1.62 1.62 1.62',
 '1.16 1.62 1.62 1.62 1.62 1.62 1.62 1.62'
]);
const rivetTables=[
 {page:10,annex:3,diameter:4,holeMax:4.1,products:['BN-C ALA2 4,0×L F'],
  n:readMatrix([
   '- - - - .54 .54 .54 .54','- - - - .54 .54 .54 .54',
   '- - .54 .54 .54 .54 .54 .54','- - .54 .54 .54 .54 .54 .54',
   '- - .54 .54 .54 .54 .54 .54','- - .54 .54 .54 .54 .54 .54',
   '.41 .49 .54 .54 .54 .54 .54 .54','.41 .49 .54 .54 .54 .54 .54 .54'
  ]),
  v:readMatrix([
   '- - - - .97 .97 .97 .97','- - - - .97 .97 .97 .97',
   '- - .97 .97 .97 .97 .97 .97','- - .97 .97 .97 .97 .97 .97',
   '- - .97 .97 .97 .97 .97 .97','- - .97 .97 .97 .97 .97 .97',
   '.97 .97 .97 .97 .97 .97 .97 .97','.97 .97 .97 .97 .97 .97 .97 .97'
  ])},
 {page:11,annex:4,diameter:4.8,holeMax:4.9,products:['BN-C ALA2 4,8×L F'],
  n:readMatrix([
   '- - - - - - 1.10 1.10','- - - - - - 1.39 1.39',
   '- - - - - 1.48 1.65 1.65','- - - - - 1.48 1.65 1.65',
   '- - - - - 1.48 1.65 1.65','- - .52 .76 .99 1.48 1.65 1.65',
   '.33 .43 .52 .76 .99 1.48 1.65 1.65','.33 .43 .52 .76 .99 1.48 1.65 1.65'
  ]),
  v:readMatrix([
   '- - - - - - 1.60 1.60','- - - - - - 1.60 1.60',
   '- - - - - 1.55 1.60 1.60','- - - - - 1.55 1.60 1.60',
   '- - - - - 1.55 1.60 1.60','- - 1.45 1.48 1.50 1.55 1.60 1.60',
   '1.06 1.26 1.45 1.48 1.50 1.55 1.60 1.60','1.06 1.26 1.45 1.48 1.50 1.55 1.60 1.60'
  ])},
 {page:12,annex:5,diameter:5,holeMax:5.1,products:['BN-C ALST 5,0×L F','BN-C ALA2 5,0×L F'],
  v:rivet5Shear,n:readMatrix([
   '- - - - - - - 1.10','- - - - - - - 1.10','- - - - - - - 1.65','- - - - - - - 1.65',
   '- - - - - - 1.65 1.65','- - - - - 1.65 1.65 1.65','- - - - 1.65 1.65 1.65 1.65',
   '.41 .95 1.33 1.62 1.65 1.65 1.65 1.65'
  ])},
 {page:13,annex:6,diameter:5,holeMax:5.1,
  products:['BN-C ALST 5,0×L F K11,0','BN-C ALA2 5,0×L F K11,0','BN-C ALST 5,0×L F K14,0','BN-C ALA2 5,0×L F K14,0'],
  v:rivet5Shear,n:readMatrix([
   '- - - - - - - 1.24','- - - - - - - 1.52','- - - - - - - 1.52','- - - - - - - 1.62',
   '- - - - - - 1.81 1.81','- - - - - 2.47 2.47 2.47','- - - - 1.81 2.47 2.47 2.47',
   '.41 .95 1.33 1.62 1.81 2.47 2.47 2.47'
  ])},
 {page:14,annex:7,diameter:4,holeMax:4.1,products:['BN-C A2A2 4,0×L F','BN-C A4A4 4,0×L F'],
  n:readMatrix([
   '.24 .48 .48 .57 .57 .67 .78 .78','.24 .48 .48 .57 .57 .67 .78 .78',
   '.24 .48 .67 .76 .78 .86 .95 .95','.24 .48 .67 .86 .86 .95 1.05 1.05',
   '.24 .48 .67 1.14 .95 1.24 1.33 1.33','.24 .48 .67 1.14 1.14 1.81 2.47 2.47',
   '.24 .48 .67 1.14 1.14 1.81 2.47 2.47','.24 .48 .67 1.14 1.14 1.81 2.47 2.47'
  ]),v:readMatrix([
   '.95 .95 .95 .95 .95 .95 .95 1.22','.95 1.24 1.24 1.33 1.33 1.43 1.43 1.52',
   '.95 1.24 1.43 1.43 1.52 1.71 1.71 1.81','.95 1.24 1.43 1.81 1.81 2 2 2.09',
   '.95 1.24 1.43 1.81 2 2.09 2.09 2.28','.95 1.24 1.43 1.81 2 2.57 2.57 2.57',
   '.95 1.24 1.43 1.81 2 2.57 2.57 2.57','.95 1.24 1.43 1.81 2 2.57 2.57 2.57'
  ])},
 {page:15,annex:8,diameter:4.8,holeMax:4.9,
  products:['BN-C A2A2 4,8×L F','BN-C A4A4 4,8×L F','BN-C A2A2 4,8×L F K15,0','BN-C A4A4 4,8×L F K15,0'],
  n:readMatrix([
   '- - - - .62 .62 .62 .62','- - - .47 .62 .62 .62 .62',
   '- - .30 .47 .62 .62 .62 .62','- - .30 .47 .62 .62 .62 .62',
   '.07 .19 .30 .47 .62 .62 .62 .62','.07 .19 .30 .47 .62 .62 .62 .62',
   '.07 .19 .30 .47 .62 .62 .62 .62','.07 .19 .30 .47 .62 .62 .62 .62'
  ]),
  v:readMatrix([
   '- - - - 1.45 1.45 1.45 1.45','- - - - 1.68 1.68 1.68 1.68',
   '- - 1.89 1.89 1.89 1.89 1.89 1.89','- - 1.89 1.89 1.89 1.89 1.89 1.89',
   '1.03 1.46 1.89 1.89 1.89 1.89 1.89 1.89','1.03 1.46 1.89 1.89 1.89 1.89 1.89 1.89',
   '1.03 1.46 1.89 1.89 1.89 1.89 1.89 1.89','1.03 1.46 1.89 1.89 1.89 1.89 1.89 1.89'
  ])}
];

// ETA-10/0200 (23.03.2018), annexe 8, page 21. Cellules annotées a / A / ac / Ac écartées.
const ejotI=[.63,.75,.88,1,1.13,1.25,1.5,1.75,2];
const ejotII=[.63,.75,.88,1,1.13,1.25,1.5,2];
const ejotV=readMatrix([
 '1.50 1.90 1.90 1.90 1.90 - - -','1.50 1.90 2 2 2 - - -',
 '1.50 1.90 2.30 2.30 2.30 - - -','1.50 1.90 2.30 2.60 2.60 2.60 - -',
 '1.50 1.90 2.30 2.80 2.90 2.90 2.90 2.90','1.50 1.90 2.30 2.80 2.90 3.20 3.20 3.20',
 '1.50 1.90 2.30 2.80 2.90 3.20 3.70 3.70','1.50 1.90 2.30 2.80 2.90 3.20 3.70 3.70',
 '1.50 1.90 2.30 2.80 2.90 3.20 3.70 3.70'
]);
const ejotN=readMatrix([
 '.50 .70 1 1.30 1.40 - - -','.50 .70 1 1.30 1.50 - - -',
 '.50 .70 1 1.30 1.50 - - -','.50 .70 1 1.30 1.50 1.70 - -',
 '.50 .70 1 1.30 1.50 1.70 1.90 1.90','.50 .70 1 1.30 1.50 1.70 2 2',
 '.50 .70 1 1.30 1.50 1.70 2.20 2.20','.50 .70 1 1.30 1.50 1.70 2.20 2.20',
 '.50 .70 1 1.30 1.50 1.70 2.20 2.20'
]);

export function etaPresets(route,screwType,diameter){
 if(route==='assemblages-rives'){
  const sizes=[...new Set(rivetTables.map(table=>table.diameter))];
  const holes=[...new Set(rivetTables.filter(table=>table.diameter===Number(diameter))
   .map(table=>table.holeMax))];
  return {diameters:sizes,holes,thickness:[rivetThickness,rivetThickness]};
 }
 if(route==='vis-tole'&&screwType==='Autoforeuse'){
  return {diameters:[4.2,4.8,4.9,5.5,6,6.3,6.5,6.8],holes:[],thickness:Number(diameter)===4.8?[ejotI,ejotII]:[]};
 }
 if(route==='vis-tole')return {diameters:[6,6.3,6.5,8],holes:[],thickness:[]};
 return {diameters:[],holes:[],thickness:[]};
}

export function etaSuggestions(route,data,points,geometry){
 if(data.stack!=='2'||data.plates.length<2)return [];
 const [first,second]=data.plates;
 const sheets=[first,second];
 if(!sheets.every(sheet=>sheet.material==='Acier'&&sheet.thickness>0))return [];
 const [gradeI,gradeII]=sheets.map(sheet=>sheet.etaGrade?.trim().toUpperCase());
 const [t1,t2]=sheets.map(sheet=>sheet.thickness);
 if(!steelSheet.includes(gradeI))return [];
 if(route==='assemblages-rives'){
  if(!steelSheet.includes(gradeII))return [];
  // Distances conservatives dans les deux directions, car les efforts peuvent changer de sens.
  if(!points.length||!geometry.every(p=>points.every(([x,y])=>Math.min(x-p.originX,y-p.originY,p.originX+p.width-x,p.originY+p.height-y)>=30)))return [];
  const i=rivetThickness.indexOf(Math.min(t1,1.96)),j=rivetThickness.indexOf(Math.min(t2,1.96));
  return rivetTables.filter(t=>t.diameter===Number(data.diameter)&&data.hole>=t.diameter&&data.hole<=t.holeMax)
   .flatMap(t=>t.v[i]?.[j]&&t.n[i]?.[j]?t.products.map(product=>({
    product,page:t.page,annex:t.annex,t1:rivetThickness[i],t2:rivetThickness[j],v:t.v[i][j],n:t.n[i][j],
    note:'Vérifier notamment la longueur et la plage de serrage du rivet, les entraxes et les notes de la cellule.'
   })):[]);
 }
 if(route!=='vis-tole'||data.screwType!=='Autoforeuse'||Number(data.diameter)!==4.8||
  ![...steelSheet,'S235'].includes(gradeII)||t1+t2>4.00000001)return [];
 const i=ejotI.indexOf(t1),j=ejotII.indexOf(t2);
 if(!ejotV[i]?.[j]||!ejotN[i]?.[j])return [];
 return [{product:'JT2-3-4,8×L',page:21,annex:8,t1,t2,v:ejotV[i][j],n:ejotN[i][j],
  note:'Sans rondelle. Vérifier la longueur, la pose et les distances minimales selon l’ETA.'}];
}

export function etaReferenceTables(route,diameter){
 if(route==='assemblages-rives'){
  const matching=rivetTables.filter(table=>table.diameter===Number(diameter));
  return (matching.length?matching:rivetTables).map(table=>({
   ...table,axisI:rivetThickness,axisII:rivetThickness
  }));
 }
 if(route==='vis-tole')return [{
  annex:8,page:21,products:['JT2-3-4,8xL'],axisI:ejotI,axisII:ejotII,v:ejotV,n:ejotN
 }];
 return [];
}
