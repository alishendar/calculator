const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'});
const clock=new Intl.DateTimeFormat('fr-CH',{timeZone:'Europe/Zurich',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const dateInZurich=(ms=Date.now())=>dayFormat.format(ms);
export const timeInZurich=ms=>clock.format(ms);
export function addDays(day,days){
 const value=new Date(day+'T00:00:00Z');value.setUTCDate(value.getUTCDate()+days);return value.toISOString().slice(0,10);
}
export function inZurich(day,hour='00:00'){
 const mark=Date.parse(day+'T'+hour+':00Z');
 const [h,m]=clock.format(mark).split(':').map(Number),[hh,mm]=hour.split(':').map(Number);
 return mark-(((h*60+m-hh*60-mm+1440)%1440)*60000);
}
export function availableDays({start,days,busy,now=Date.now(),dayStart='08:00',dayEnd='17:00'}){
 const sorted=busy.filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&b>a).sort((a,b)=>a[0]-b[0]);
 return Array.from({length:days},(_,i)=>{
  const date=addDays(start,i),weekday=new Date(date+'T12:00Z').getUTCDay(),slots=[];
  if(!weekday||weekday===6)return {date,slots,closed:true,minutes:0};
  const end=inZurich(date,dayEnd),begin=inZurich(date,dayStart);
  let cursor=Math.max(begin,Math.ceil(now/300000)*300000);
  for(const [a,b] of sorted){
   if(b<=cursor)continue;
   if(a>=end)break;
   if(a>cursor)slots.push([cursor,a]);
   cursor=Math.max(b,cursor);
  }
  if(cursor<end)slots.push([cursor,end]);
  return {date,slots,minutes:Math.floor(slots.reduce((sum,[a,b])=>sum+(b-a)/60000,0))};
 });
}
export const slotLabel=(start,end)=>dateInZurich(start)+' · '+timeInZurich(start)+'–'+timeInZurich(end);

