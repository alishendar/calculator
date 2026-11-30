import {installWorkflow} from './report-workflow.mjs';
import {currentLanguage,preferredReportLanguage,loadInterfaceLanguage,localizeTool} from './tool-manuals.mjs';

// Editors can render in the main document, a shadow tree or a same-origin frame.
// Each tree needs its own observer, and must release it when the editor closes.
const active=new Map();
const frames=new WeakMap();
function watch(root){
 if(!root||active.has(root))return;
 const stop=localizeTool(root),stopWorkflow=installWorkflow(root);
 const discover=node=>{
  if(node.nodeType!==1&&node.nodeType!==11)return;
  for(const el of [node,...node.querySelectorAll('iframe,sottas-cut-drawing,#metre-new')]){
   if(el.shadowRoot)watch(el.shadowRoot);
   if(el.localName!=='iframe'||frames.has(el))continue;
   const load=()=>{
    try{watch(el.contentDocument?.body);}catch{/* External tools control their language. */}
   };
   frames.set(el,load);el.addEventListener('load',load);load();
  }
 };
 const observer=new MutationObserver(records=>{
  for(const record of records)for(const node of record.addedNodes)discover(node);
  for(const [tree,release] of active){
   const doc=tree.ownerDocument;
   if(!(tree.host??tree).isConnected||!doc.defaultView||doc!==document&&!doc.defaultView.frameElement?.isConnected){
    release();active.delete(tree);
   }
  }
 });
 active.set(root,()=>{stopWorkflow?.();stop();observer.disconnect();});
 observer.observe(root,{childList:true,subtree:true});discover(root);
}
document.addEventListener('sottas-editor-mounted',event=>watch(event.target.shadowRoot));
let loaded;
async function refresh(){
 const language=currentLanguage(),report=preferredReportLanguage(),key=language+'-'+report;
 if(loaded===key)return;
 loaded=key;
 await Promise.all([loadInterfaceLanguage(language),loadInterfaceLanguage(report)]);
 if(currentLanguage()===language)window.dispatchEvent(new Event('sottas-locale-change'));
}
window.addEventListener('sottas-locale-change',refresh);
watch(document.body);refresh();
