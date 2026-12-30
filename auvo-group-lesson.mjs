// Money decisions about a lesson (double, cancelled, price) belong to the whole group.
// Attendance stays per student.
import {uid} from './core.mjs';
import {cairoDate,members,markDaily,cancelDaily,restoreDaily,sessionUnits} from './auvo-daily.mjs?v=29';
const find=(s,sid)=>{const x=s.sessions.find(e=>e.id===sid);if(!x)throw Error('Lesson not found.');return x};
// Older past lessons were saved one per student; same date and group means the same lesson.
export function lessonPeers(s,sid){
 const x=find(s,sid);if(!x.historical)return [x];
 return s.sessions.filter(e=>e.historical&&e.date===x.date&&e.group===x.group);
}
export function lessonNames(s,sid){return [...new Set(lessonPeers(s,sid).flatMap(e=>members(s,e)).map(st=>st.name))]}
function recharge(s,sess,a,rate){
 const base=s.ledger.filter(e=>e.kind==='charge'&&e.sessionId===sess.id&&e.studentId===a.studentId).reduce((n,e)=>n+e.amount,0);
 a.rate=rate;
 const units=sessionUnits(sess,a),target=a.status==='present'&&a.free!==true&&sess.status!=='cancelled'?rate*units:0;
 if(target!==base)s.ledger.push({id:uid(),kind:'charge',sessionId:sess.id,studentId:a.studentId,amount:target-base,date:sess.date,at:new Date().toISOString(),note:'Group lesson correction'});
 // A lower fee releases the money assigned to this lesson; receipts are never changed.
 if(target<base&&s.paymentAllocations){
  let room=target;const mine=x=>x.studentId===a.studentId&&x.sessionId===sess.id;
  const kept=s.paymentAllocations.filter(x=>!mine(x));
  for(const x of s.paymentAllocations.filter(mine)){if((x.unitIndex??1)>units)continue;const amount=Math.min(room,x.amount);if(amount>0)kept.push({...x,amount});room-=amount;}
  s.paymentAllocations=kept;
 }
}
const marks=(s,sess)=>s.attendance.filter(a=>a.sessionId===sess.id);
const baseCharge=(s,sess,a)=>a.rate??s.students.find(st=>st.id===a.studentId)?.rate??0;
export function setGroupUnits(s,sid,value){
 const n=Number(value);if(![1,2].includes(n))throw Error('Choose Normal or Double session.');
 const peers=lessonPeers(s,sid);if(peers.some(e=>e.status==='cancelled'))throw Error('Restore the cancelled lesson first.');
 for(const sess of peers){sess.lessonUnits=n;for(const a of marks(s,sess)){delete a.lessonUnits;recharge(s,sess,a,baseCharge(s,sess,a));}}
}
// price is for ONE lesson, in piastres. null goes back to each student's own price.
export function setGroupPrice(s,sid,price){
 if(price!==null&&(!Number.isInteger(price)||price<0||price>10000000))throw Error('Enter a valid lesson price.');
 const peers=lessonPeers(s,sid);if(peers.some(e=>e.status==='cancelled'))throw Error('Restore the cancelled lesson first.');
 for(const sess of peers){
  if(price===null)delete sess.price;else sess.price=price;
  for(const a of marks(s,sess)){
   const st=s.students.find(x=>x.id===a.studentId);
   if(price===null){const rate=a.baseRate??baseCharge(s,sess,a);delete a.baseRate;recharge(s,sess,a,rate);}
   else{a.baseRate??=baseCharge(s,sess,a);recharge(s,sess,a,st?.rate===0?0:price);}
  }
 }
}
export function cancelGroup(s,sid){for(const e of lessonPeers(s,sid))cancelDaily(s,e.id)}
export function restoreGroup(s,sid){for(const e of lessonPeers(s,sid))if(e.status==='cancelled')restoreDaily(s,e.id)}
// Saved attendance choices: a "cancelled" choice cancels the lesson for everyone.
export function saveLessonMarks(s,sid,choices){
 if(choices.some(([,status])=>status==='cancelled'))return cancelGroup(s,sid);
 for(const [id,status] of choices)markDaily(s,sid,id,status);
}
