import {historyMinutes} from "./duration.js";
import {priorLoads,difference} from "./loads.js";
export const monthKey=t=>{const d=new Date(t);return Number.isFinite(+d)?d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"):"";};
export function historyKey(h){return String(h.id || JSON.stringify([h.version,h.day,h.start]));}
export function selectHistory(history,{month="",day="",trainingWeek=""}={}){
 return history.filter(h=>(!month||monthKey(h.finish)===month)&&(!day||String(h.day)===day)&&(!trainingWeek||String(h.trainingWeek||"")===trainingWeek)).slice().sort((a,b)=>b.finish-a.finish);
}
export function totals(sessions){
 const minutes=sessions.reduce((n,h)=>n+historyMinutes(h),0);
 return {count:sessions.length,minutes,average:sessions.length?Math.round(minutes/sessions.length):0,sets:sessions.reduce((n,h)=>n+h.log.length,0)};
}
export function monthFrequency(sessions,month){
 if(!month){const counts=new Map();for(const h of sessions){const k=monthKey(h.finish);counts.set(k,(counts.get(k)||0)+1);}
 return [...counts].sort(([a],[b])=>a.localeCompare(b)).slice(-6).map(([key,count])=>({key,label:key,count}));}
 const [y,m]=month.split("-").map(Number),first=new Date(y,m-1,1),last=new Date(y,m,0);
 const start=new Date(first);start.setDate(start.getDate()-((start.getDay()+6)%7));
 const bins=[];
 for(let d=new Date(start);d<=last;d.setDate(d.getDate()+7)){
   const end=new Date(d);end.setDate(end.getDate()+7);
   const from=new Date(Math.max(+first,+d)),to=new Date(Math.min(+last,+end-1));
   bins.push({key:+d,label:from.getDate()+"–"+to.getDate(),count:sessions.filter(h=>h.finish>=+d&&h.finish<+end).length});
 }
 return bins;
}
export function peak(sets){const n=sets.map(s=>s.kg).filter(Number.isFinite);return n.length?Math.max(...n):null;}
export function historicalRecords(history,session,index){
 const position=history.indexOf(session);
 const earlier=history.filter((h,i)=>h.finish<session.finish||(h.finish===session.finish&&i<position)).sort((a,b)=>a.finish-b.finish);
 return priorLoads(earlier,session,index,Infinity);
}
export function sessionComparison(history,h){
 const result={up:0,same:0,down:0,unknown:0};
 for(let i=0;i<h.items.length;i++){
   const past=historicalRecords(history,h,i)[0];
   const diff=difference(peak(h.log.filter(s=>s.i===i)),peak(past?.sets||[]));
   result[diff===null?"unknown":diff>0?"up":diff<0?"down":"same"]++;
 }
 return result;
}
export function exerciseSeries(history,h,i,range="6"){
 const current={finish:h.finish,sets:h.log.filter(s=>s.i===i)};
 const all=[current,...historicalRecords(history,h,i)].map(r=>({finish:r.finish,peak:peak(r.sets)})).filter(r=>r.peak!==null);
 const points=(range==="all"?all:all.slice(0,Number(range)||6)).reverse();
 return {points,last:all[0]?.peak??null,record:all.length?Math.max(...all.map(x=>x.peak)):null,delta:points.length>1?difference(points.at(-1).peak,points[0].peak):null};
}

export function groupHistory(sessions,limits={},pageSize=5){
 const groups=new Map();
 for(const h of selectHistory(sessions)){
  const key=monthKey(h.finish)||"unknown";
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(h);
 }
 return [...groups].map(([key,rows])=>({key,count:rows.length,visible:rows.slice(0,Math.max(pageSize,limits[key]||0)),remaining:Math.max(0,rows.length-Math.max(pageSize,limits[key]||0))}));
}
export function shiftMonth(key,offset){
 const [y,m]=key.split("-").map(Number);
 return monthKey(new Date(y,m-1+offset,1));
}
export function monthlyProgress(sessions,endMonth,count=6){
 return Array.from({length:count},(_,i)=>{
 const key=shiftMonth(endMonth,i-count+1);
 return {key,...totals(sessions.filter(h=>monthKey(h.finish)===key))};
 });
}
// Exact exercise name, day and occurrence; preserve comparison with the same movement in the same workout.
export function exerciseChoices(sessions){
 const options=new Map();
 for(const h of selectHistory(sessions)){
  const counts=new Map();
  h.items.forEach((x,i)=>{
   const n=(counts.get(x.name)||0)+1;counts.set(x.name,n);
   if(!h.log.some(l=>l.i===i))return;
   const key=JSON.stringify([h.day,x.name,n]);
   if(!options.has(key))options.set(key,{key,name:x.name,day:h.day,occurrence:n,h,i});
  });
 }
 return [...options.values()].sort((a,b)=>a.name.localeCompare(b.name,"it")||Number(a.day)-Number(b.day)||a.occurrence-b.occurrence);
}
