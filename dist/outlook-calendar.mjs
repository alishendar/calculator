const platform=tenant=>'https://login.microsoftonline.com/'+tenant+'/oauth2/v2.0/';
const graph='https://graph.microsoft.com/v1.0';
const scope='https://graph.microsoft.com/Calendars.ReadBasic';
const authKey='sottas.outlook.authorization';
const sessionKey='sottas.outlook.session';
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
let session, pending, inProgress;
export let outlookError='';

export function redirectUri(){
 return location.origin+location.pathname;
}
export function configuredClient(){
 return document.querySelector('meta[name="outlook-client-id"]')?.content.trim()||localStorage.getItem('sottas.outlook.client')||'';
}
export function configuredTenant(){
 return document.querySelector('meta[name="outlook-tenant-id"]')?.content.trim()||localStorage.getItem('sottas.outlook.tenant')||'common';
}
export async function connectOutlook(email,clientId=configuredClient(),tenant=configuredTenant()){
 if(!uuid.test(clientId))throw Error('La connexion Outlook nécessite l’identifiant public de l’application Microsoft Entra du site.');
 if(tenant!=='common'&&!uuid.test(tenant))throw Error('L’identifiant de l’annuaire Microsoft Entra est invalide.');
 if(!crypto.subtle)throw Error('Ouvre le site en HTTPS pour te connecter à Outlook.');
 const verifier=random(),state=random(),redirect=redirectUri();
 const challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
 if(clientId!==configuredClient())localStorage.setItem('sottas.outlook.client',clientId);
 if(tenant!==configuredTenant())localStorage.setItem('sottas.outlook.tenant',tenant);
 disconnectOutlook();
 sessionStorage.setItem(authKey,JSON.stringify({state,verifier,clientId,tenant,redirect,hash:location.hash,at:Date.now()}));
 const url=new URL(platform(tenant)+'authorize');
 url.search=new URLSearchParams({client_id:clientId,response_type:'code',response_mode:'query',redirect_uri:redirect,
  scope,state,code_challenge:challenge,code_challenge_method:'S256',login_hint:email});
 location.assign(url);
}
export function restoreOutlookRoute(){
 const url=new URL(location.href);
 if(!url.searchParams.has('code')&&!url.searchParams.has('error'))return;
 const raw=sessionStorage.getItem(authKey);
 if(!raw)return;
 const saved=JSON.parse(raw);
 sessionStorage.removeItem(authKey);
 const state=url.searchParams.get('state'),code=url.searchParams.get('code'),error=url.searchParams.get('error');
 for(const k of ['code','state','error','error_description','error_uri','session_state'])url.searchParams.delete(k);
 url.hash=/^#taches(?:\/|$)/.test(saved.hash)?saved.hash:'#taches/tous';
 history.replaceState(null,'',url);
 if(!state||state!==saved.state||Date.now()-saved.at>15*60*1000){
  outlookError='La demande de connexion a expiré. Reconnecte Outlook.';return true;
 }
 if(error||!code){outlookError='La connexion Microsoft a été refusée ou interrompue.';return true;}
 pending={...saved,code};
 return true;
}
export async function outlookSession(){
 if(pending&&!inProgress){
  const auth=pending;pending=null;
  inProgress=(async()=>{
   const response=await fetch(platform(auth.tenant||'common')+'token',{method:'POST',body:new URLSearchParams({
    client_id:auth.clientId,grant_type:'authorization_code',scope,code:auth.code,redirect_uri:auth.redirect,code_verifier:auth.verifier
   })});
   if(!response.ok)throw Error('Microsoft a refusé la connexion. Vérifie l’autorisation Calendars.ReadBasic et l’adresse de retour de l’application.');
   const token=await response.json();
   session={token:token.access_token,expires:Date.now()+Number(token.expires_in)*1000};
   sessionStorage.setItem(sessionKey,JSON.stringify(session));
  })().catch(error=>{outlookError=error.message;}).finally(()=>{inProgress=null;});
 }
 if(inProgress)await inProgress;
 session??=JSON.parse(sessionStorage.getItem(sessionKey)||'null');
 if(session?.expires>Date.now())return session;
 if(session)disconnectOutlook();
 return null;
}
export function disconnectOutlook(){sessionStorage.removeItem(sessionKey);session=null;outlookError='';}
async function collection(account,path,signal){
 const values=[];
 let url=new URL(graph+path);
 while(url){
  if(url.origin!=='https://graph.microsoft.com'||!url.pathname.startsWith('/v1.0/me/'))throw Error('Adresse de calendrier Microsoft inattendue.');
  const response=await fetch(url,{signal,headers:{Authorization:'Bearer '+account.token,Prefer:'outlook.timezone="UTC"'}});
  if(response.status===401){disconnectOutlook();throw Error('La session Outlook a expiré. Reconnecte ton compte.');}
  if(!response.ok)throw Error('Outlook n’a pas pu lire une partie des calendriers (code '+response.status+').');
  const data=await response.json();
  values.push(...data.value);
  url=data['@odata.nextLink']?new URL(data['@odata.nextLink']):null;
 }
 return values;
}
export const calendars=(account,signal)=>collection(account,'/me/calendars?$select=id,name,isDefaultCalendar',signal);
const utc=value=>Date.parse(/Z$|[+-]\d\d:\d\d$/.test(value)?value:value+'Z');
export async function readBusy(account,ids,from,to,signal){
 const query=new URLSearchParams({startDateTime:new Date(from).toISOString(),endDateTime:new Date(to).toISOString(),
  $select:'start,end,showAs,isCancelled'});
 const events=await Promise.all(ids.map(id=>collection(account,'/me/calendars/'+encodeURIComponent(id)+'/calendarView?'+query,signal)));
 return events.flat().filter(e=>!e.isCancelled&&e.showAs!=='free'&&e.showAs!=='workingElsewhere').map(e=>[utc(e.start.dateTime),utc(e.end.dateTime)]);
}
