export const lengthFactors={mm:1,cm:10,m:1000};
export const forceFactors={kN:1,N:.001};
export const lengthIds=['sx','sy','e1','e2','len1','len2','first1','first2','gap','edgeOffset','h','pitch','H1','B1','H2','B2','C2','tw1','tf1','t1','t2'];
export function factor(id,settings,gravityUnit='kg'){return lengthIds.includes(id)?lengthFactors[settings.length]:id==='w'||id==='g'&&gravityUnit==='kn'?forceFactors[settings.force]:1;}
export function parseNumber(value,locale){let s=String(value).replace(/[’'\s]/g,'').replace('−','-');if(locale?.startsWith('en'))s=s.replaceAll(',','');else if(s.includes(',')&&s.includes('.'))s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replaceAll('.','').replace(',','.'):s.replaceAll(',','');else if(s.includes(','))s=s.replace(',','.');return Number(s);}
export function format(value,locale='fr-CH',digits=6){return Number(value).toLocaleString(locale,{maximumFractionDigits:digits,useGrouping:!locale.startsWith('es')});}
const number=String.raw`[+−-]?\d[\d’'.,]*(?:[eE][+−-]?\d+)?`;
const quantity=new RegExp('('+number+'(?:\\s*(?:/|×|à|to|bis|a)\\s*'+number+')*)\\s*(kN|N|mm|cm|m)(?![a-zA-Z²³⁴])','g');
export function convertText(source,settings,locale='fr-CH'){return source.replace(quantity,(all,values,unit)=>{const length=unit in lengthFactors,desired=length?settings.length:settings.force,scale=length?lengthFactors[unit]/lengthFactors[desired]:forceFactors[unit]/forceFactors[desired];if(scale===1&&unit===desired)return all;return values.replace(new RegExp(number,'g'),n=>format(parseNumber(n,locale)*scale,locale))+' '+desired;}).replace(/\bkN\b/g,settings.force);}
