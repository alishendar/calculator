"use strict";

const tcbPanels={
  swp:{name:"Multicouche résineux · SWP",page:31,min:12,inclusive:true,etaRef:.8,
    max:[20,30,42,Infinity],fm:[[21.5,18.5,9.8,7.4],[3.1,3.1,5.5,5.5]],
    fr:[[1,1,.75,.75],[.85,.85,.85,.85]],E:[[10000,8200,7600,7100],[550,550,1500,1500]],G:[41,41,41,41],
    creep:[.6,.8,2],eta:[[.6,.7,.8,.9,1.1],[.5,.55,.65,.7,.9],[.35,.4,.5,.55,.65]]},
  osb3:{name:"OSB/3",page:33,min:10,etaRef:.7,max:[18,25],fm:[[9.6,8.6],[4.8,4.3]],
    fr:[[.6,.6],[.6,.6]],E:[[4930,4930],[1980,1980]],G:[50,50]},
  osb4:{name:"OSB/4",page:33,min:10,etaRef:.7,max:[18,25],fm:[[13.4,12.3],[7.1,6.7]],
    fr:[[.65,.65],[.65,.65]],E:[[6780,6780],[2680,2680]],G:[60,60]},
  p5:{name:"Particules liées à la résine · P5",page:32,min:13,etaRef:.65,max:[20,25,32],
    fm:[[6.7,5.9,5]],fr:[[.85,.75,.65]],E:[[3300,3000,2600]],G:[200,200,100],
    creep:[2.25,3],eta:[[.3,.45,.65,.85,1.1],[.2,.3,.45,.6,.8]]},
  p7:{name:"Particules liées à la résine · P7",page:32,min:13,etaRef:.7,max:[20,25,32],
    fm:[[9,8.3,7.6]],fr:[[1.2,1.1,1]],E:[[4200,4000,3900]],G:[200,100,100]}
};
const standardPanelEta=[[.4,.5,.7,.9,1.1],[.3,.4,.55,.7,.9]];

function tcbPanelProperties(v){
  const p=tcbPanels[v.material];
  const i=p.max.findIndex(max=>v.h<=max), humid=Number(v.panelHumidity)-1;
  if(i<0 || (p.inclusive?v.h<p.min:v.h<=p.min))return {error:"L’épaisseur sort des plages TCB pour ce panneau."};
  const etaRow=(p.eta??standardPanelEta)[humid];
  if(!etaRow)return {error:"La classe d’humidité choisie est hors domaine pour ce panneau."};
  const direction=p.fm.length===1?0:Number(v.panelDirection);
  const eta=etaRow[v.q>0?Number(v.panelDuration):0];
  return {name:p.name,page:p.page,eta,creep:(p.creep??[1.5,2.25])[humid],
    E:p.E[direction][i],G:p.G[i],fm:p.fm[direction][i]*eta/p.etaRef,fr:p.fr[direction][i]*eta/p.etaRef};
}

