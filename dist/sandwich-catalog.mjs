import {montanaLoadTables} from './montana-load-tables.mjs';
const base='https://www.montana-ag.ch';
const product=(slug)=>base+'/fr/produits/'+slug;
const pdf=base+'/Produkte/Montanatherm/';
export const montanaDocuments={
 brochure:pdf+'Detailprospekt/montanatherm_fr.pdf',
 installation:pdf+'Montageempfehlung/Montageempfehlung_Sandwich_fr.pdf',
 downloads:base+'/fr/services/download-des-documents',
 wall:product('panneaux-de-facade/montanatherm-panneaux-de-facade'),
 roof:product('panneaux-de-toiture/montanatherm-panneaux-de-toiture'),
 tables:new URL('./montana/MONTANATHERM_Statik.pdf',import.meta.url).href,
 technicalRoof:pdf+'MTD_Dach/Technik/MTD_2D.pdf',
 roof85:pdf+'MTD_Dach/Statik/Statik_MTD_TL_85.pdf',
 roof165:pdf+'MTD_Dach/Statik/Statik_MTD_TL_165.pdf',
 wall100:pdf+'MTW_Wand/Statik/Statik_MTW-V-ML_100.pdf',
 wallFire:pdf+'MTW_Wand/Zertifikate/EI30_fr.pdf',
 roofFire:pdf+'MTD_Dach/Zertifikate/MTD_REI30_fr.pdf',
};
const wallRows=[
 [80,13.34,.25,.28,13],[100,14.15,.20,.22,11],[120,14.96,.17,.18,9],
 [140,15.75,.15,.15,8],[160,16.56,.13,.13,7],[180,17.37,.11,.12,6],
];
const roofRows=[
 [85,12.26,.48,.50,16,12],[105,13.19,.33,.34,12,17],[125,14.12,.25,.26,10,17],
 [145,15.05,.20,.20,8,17],[165,15.98,.17,.17,7,17],[185,16.90,.15,.15,6,17]
];
export const montanaPanels=[
 ...wallRows.map(([depth,mass,u,u2,pack])=>({id:'MTW V '+depth+'/1000',kind:'wall',depth,mass,u,u2,pack,maxLength:17,
  width:1000,faceOuter:.63,faceInner:.45,core:'PIR',page:6,aluminiumOnRequest:true,
  docs:['wall','brochure','tables',...(depth===100?['wall100']:[]),...(depth>=140?['wallFire']:[])]})),
 ...roofRows.map(([depth,mass,u,u2,pack,maxLength])=>({id:'MTD TL '+depth+'/1000',kind:'roof',depth,mass,u,u2,pack,maxLength,
  width:1000,rib:44,faceOuter:.63,core:'PIR',page:8,aluminiumOnRequest:true,
  docs:['roof','brochure','tables','technicalRoof',...(depth===85?['roof85']:depth===165?['roof165']:[]),...(depth>=165?['roofFire']:[])]})),
 ...[[83,83,10.6,.38,17],[119,120,12.1,.24,11],[159,160,13.7,.17,8]].map(([name,depth,mass,u,pack])=>({
  id:'MTD SL '+name+'/1000',kind:'roof',depth,mass,u,pack,maxLength:25,width:1000,rib:39,faceOuter:.63,faceInner:.40,core:'PIR',page:10,
  docs:['roof','brochure','tables']})),
 {id:'MTD SG 83/1000 Eco',kind:'roof',depth:83,mass:7.5,u:.38,pack:17,maxLength:18,width:1000,rib:39,faceOuter:.63,
  innerMax:.01,core:'PIR',page:10,docs:['roof','brochure','tables']},
];
export function montanaPanelSource(panel){
 const source=montanaLoadTables[panel.id];
 return source?new URL('./montana/'+source.file+'#page='+source.page,import.meta.url).href:null;
}

export function montanaAdmissibleRows(panel,layout,bearings='limited'){
 const index=['single','double','triple'].indexOf(layout);
 const tables=montanaLoadTables[panel.id]?.tables;
 if(index<0||!tables)return [];
 const pressure=panel.kind==='wall'&&bearings==='variable'?tables.variable:tables.pressure;
 const spans=new Map((pressure?.[index]??[]).map(([span,value,end,middle])=>
  [span,{span,pressure:value,end,middle:middle??null}]));
 for(const [span,value] of tables.suction[tables.suction.length===1?0:index]){
  const row=spans.get(span)??{span,pressure:null,end:null,middle:null};
  row.suction=value;
  spans.set(span,row);
 }
 return [...spans.values()].sort((a,b)=>a.span-b.span);
}
