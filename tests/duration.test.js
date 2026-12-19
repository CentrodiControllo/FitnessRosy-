import test from 'node:test';
import assert from 'node:assert/strict';
import {dayKey,resumeToday,todayMinutes,historyMinutes,mergeDailyStarts,historyEstimated} from '../duration.js';
const t=(day,h,m=0)=>+new Date(2026,11,day,h,m);
test('same-day duration and resumed next day',()=>{
 const s={start:t(18,9),log:[{time:t(18,9,30)}]};
 assert.equal(todayMinutes(s,t(18,9,40)),40);
 resumeToday(s,t(19,10)); assert.equal(todayMinutes(s,t(19,10)),0);
 assert.equal(todayMinutes(s,t(19,10,15)),15);
 resumeToday(s,t(19,10,20)); assert.equal(todayMinutes(s,t(19,10,20)),20);
 s.finish=t(19,10,25); assert.equal(historyMinutes(s),55);
 assert.equal(s.start,t(18,9));
 assert.equal(historyEstimated(s),true);
});
test('existing same-day session and legacy history',()=>{
 const s={start:t(18,9),finish:t(18,10),log:[]};
 assert.equal(historyMinutes(s),60); assert.equal(historyEstimated(s),false);
 const old={start:t(18,9),finish:t(19,9,20),log:[{time:t(18,9,30)},{time:t(19,9,10)}]};
 assert.equal(historyMinutes(old),40);
});
test('merge simultaneous resumes without moving first access forward',()=>{
 const k=dayKey(t(19,9));
 assert.deepEqual(mergeDailyStarts({[k]:t(19,10)},{[k]:t(19,9)}),{[k]:t(19,9)});
});
