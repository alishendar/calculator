import {createSiaReference} from './sia-reference.mjs';
const root=document.getElementById('wind-root');let tool,baseline,restoring=false;
const send=(dirty=true)=>{if(!tool||restoring)return;const {facade,...state}=tool.getState();parent.postMessage({type:'trame-wind',state,rows:tool.getRows(),dirty},location.origin);};
tool=createSiaReference(root,{onChange:()=>send(true),toast:()=>{},download:(name,text,type)=>{const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}});
baseline=structuredClone(tool.getState());
window.addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='trame-wind-restore')return;restoring=true;tool.showWind({...structuredClone(baseline),...(event.data.state||{})});restoring=false;send(false);});
restoring=true;tool.showWind({});restoring=false;parent.postMessage({type:'trame-wind-ready'},location.origin);
new ResizeObserver(()=>parent.postMessage({type:'trame-wind-height',height:Math.min(18000,Math.max(700,document.documentElement.scrollHeight))},location.origin)).observe(root);
