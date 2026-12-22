// Release dates are calendar dates, never inferred from import time or PDF metadata.
export function validReleaseDate(value) {
 const m=String(value??"").match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(!m)return "";
 const [,y,mo,d]=m, dt=new Date(Date.UTC(+y,+mo-1,+d));
 return +y>=1900&&+y<=2100&&dt.getUTCFullYear()===+y&&dt.getUTCMonth()+1===+mo&&dt.getUTCDate()===+d?m[0]:"";
}
const months=["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
const numeric=String.raw`(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{4})`;
const written=String.raw`\d{1,2}\s+(?:${months.join("|")})\s+\d{4}`;
const token=new RegExp(numeric+"|"+written,"gi");
function parseDate(raw){
 const s=raw.trim().toLowerCase();
 let y,m,d,parts;
 if((parts=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [,y,m,d]=parts;
 else if((parts=s.match(/^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})$/))) [,d,m,y]=parts;
 else if((parts=s.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/))) {[,d,m,y]=parts;m=months.indexOf(m)+1;}
 else return "";
 return validReleaseDate(String(y)+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0"));
}
export function detectReleaseDate(text){
 const raw=String(text??"").replace(/\u00a0/g," ");
 // Strong labels only. Dates of birth, visits, measurements and expiry are not release dates.
 const strong=/(?:data\s+(?:di\s+)?(?:rilascio|emissione|elaborazione|redazione|stesura|compilazione)|(?:rilasciat[oa]|emess[oa]|redatt[oa]|elaborat[oa])\s+il|(?:piano|scheda|dieta)\s+(?:del|in\s+data)|data\s+(?:della\s+)?(?:scheda|dieta|piano))\s*[:–-]?\s*$/i;
 const found=new Set(), candidates=new Set();
 for(const match of raw.matchAll(token)){
  const value=parseDate(match[0]);if(!value)continue;
  const before=raw.slice(Math.max(0,match.index-90),match.index);
  if(strong.test(before))found.add(value);
  // A generic "Data:" or a bare date alone on a line is only a candidate, never preferred over an explicit label.
  const lineStart=raw.lastIndexOf("\n",match.index-1)+1, end=raw.indexOf("\n",match.index+match[0].length);
  const line=raw.slice(lineStart,end<0?undefined:end).trim();
  const prefix=raw.slice(lineStart,match.index).trim(), suffix=raw.slice(match.index+match[0].length,end<0?undefined:end).trim();
  if((/^data\s*[:–-]?\s*$/i.test(prefix)||!prefix)&&!suffix&&line.length<35)candidates.add(value);
 }
 if(found.size===1)return [...found][0];
 if(found.size>1)return "";
 // Do not guess if the document has multiple distinct date values.
 const all=new Set([...raw.matchAll(token)].map(m=>parseDate(m[0])).filter(Boolean));
 return candidates.size===1&&all.size===1?[...candidates][0]:"";
}
export function formatReleaseDate(value){
 const iso=validReleaseDate(value);return iso?iso.split("-").reverse().join("/"):"";
}
