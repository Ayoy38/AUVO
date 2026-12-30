import {isPreviewStudent} from './auvo-preview-account.mjs?v=24';
import {uid} from './core.mjs?v=24';
import {cairoDate,members,markDaily,monthSummary,sessionUnits} from './auvo-daily.mjs?v=29';
import {onVacation,vacationPaused} from './auvo-vacation.mjs?v=24';
import {cancelGroup} from './auvo-group-lesson.mjs?v=29';
const student=(s,id)=>{const st=s.students.find(x=>x.id===id&&!x.replacedBy);if(!st)throw Error('Student not found.');return st};
export const paymentFrequency=st=>[1,2,8].includes(st?.paymentEvery)?st.paymentEvery:8;
export function setPaymentFrequency(s,id,value){const n=Number(value);if(![1,2,8].includes(n))throw Error('Choose 1, 2 or 8 lessons.');student(s,id).paymentEvery=n;return n;}
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
export function lessonRows(s,id,today=cairoDate()){
 const st=student(s,id);if(isPreviewStudent(st))return [];
 const attendance=new Map(s.attendance.filter(a=>a.studentId===id).map(a=>[a.sessionId,a]));
 const charges=new Map();for(const e of s.ledger)if(e.studentId===id&&e.kind==='charge')charges.set(e.sessionId,(charges.get(e.sessionId)??0)+e.amount);
 return s.sessions.filter(x=>x.date<=today&&(attendance.has(x.id)||(Array.isArray(x.memberIds)?x.memberIds.includes(id):x.group===st.group))).sort((a,b)=>(a.date+(a.time||'')+a.id).localeCompare(b.date+(b.time||'')+b.id)).map(sess=>{
  const a=attendance.get(sess.id);
  const status=sess.status==='cancelled'?'cancelled':vacationPaused(s,sess)?'vacation':a?.status??'unmarked';
  const charge=Math.max(0,charges.get(sess.id)??0);
  return {sessionId:sess.id,units:sessionUnits(sess,a),date:sess.date,time:sess.historical?'':sess.time,title:sess.title,status,charge:status==='present'?charge:0,allocated:0,remaining:status==='present'?charge:0,historical:!!sess.historical,sessionCancelled:sess.status==='cancelled'};
 });
}
// All real, active receipts are applied oldest first after respecting explicit per-lesson assignments.
// This is a read-only display; existing ledger entries and allocations never change on viewing.
export function simpleFinance(s,id,today=cairoDate()){
 const st=student(s,id),rows=lessonRows(s,id,today),entries=isPreviewStudent(st)?[]:s.ledger.filter(e=>e.studentId===id);
 const receipts=entries.filter(e=>e.kind==='payment'&&e.amount>0&&(!validDate(e.date)||e.date<=today)&&!entries.some(r=>r.kind==='payment'&&r.reversalOf===e.id));
 const cash=receipts.reduce((n,p)=>n+p.amount,0),caps=new Map(receipts.map(p=>[p.id,p.amount])),unitRows=[],bySession=new Map();
 // Split only billing units, never actual attendance dates or session records.
 for(const row of rows){
  if(row.status!=='present')continue;
  const list=[];for(let k=1;k<=row.units;k++){const charge=Math.floor(row.charge/row.units)+(k<=row.charge%row.units?1:0);const u={...row,unitIndex:k,unitKey:row.sessionId+(k>1?'~'+k:''),charge,allocated:0,remaining:charge};list.push(u);unitRows.push(u);}
  bySession.set(row.sessionId,list);
 }
 let left=cash;
 // Explicit allocations to a unit first, then older session-level assignments. If a double was corrected
 // back to normal, money tied to its removed second unit remains in the general credit pool.
 const allocations=(s.paymentAllocations??[]).filter(a=>a.studentId===id).sort((a,b)=>Number(!!b.unitIndex)-Number(!!a.unitIndex));
 for(const a of allocations){const list=bySession.get(a.sessionId)??[];let available=Math.min(caps.get(a.paymentId)??0,Math.max(0,a.amount));
  for(const u of list){if(a.unitIndex&&u.unitIndex!==a.unitIndex)continue;const n=Math.min(u.remaining,available);u.allocated+=n;u.remaining-=n;available-=n;caps.set(a.paymentId,(caps.get(a.paymentId)??0)-n);left-=n;}}
 for(const u of unitRows){const n=Math.min(left,u.remaining);u.allocated+=n;u.remaining-=n;left-=n;u.payment=u.charge===0?'Free':u.remaining===0?'Paid':u.allocated>0?'Part paid':'Unpaid';}
 for(const row of rows){const units=bySession.get(row.sessionId)??[];row.allocated=units.reduce((n,r)=>n+r.allocated,0);row.remaining=units.reduce((n,r)=>n+r.remaining,0);row.payment=row.status!=='present'?'—':row.charge===0?'Free':row.remaining===0?'Paid':row.allocated>0?'Part paid':'Unpaid';}
 const present=unitRows,payable=unitRows.filter(r=>r.charge>0);
 const summary=monthSummary(s,id,today.slice(0,7)),balance=summary.closing;
 const dates=receipts.map(p=>p.date).filter(d=>validDate(d)&&d<=today).sort();
 return {rows,unitRows,receipts,attended:present.length,chargeable:payable.length,free:present.length-payable.length,paidLessons:payable.filter(r=>r.remaining===0).length,unpaidLessons:payable.filter(r=>r.remaining>0).length,charged:present.reduce((n,r)=>n+r.charge,0),cash,remaining:Math.max(0,balance),credit:Math.max(0,-balance),balance,unallocated:left,frequency:paymentFrequency(st),lastDate:dates.at(-1)??'',sincePayment:dates.length?present.filter(r=>r.date>dates.at(-1)).length:null,adjustment:entries.some(e=>e.kind!=='payment'&&e.kind!=='charge'),legacyCount:st.paymentStart?.previousLessons??0};
}
export function calendarDays(s,id,month,today=cairoDate()){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Choose a valid month.');
 const st=student(s,id),rows=lessonRows(s,id,today),last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate(),all=[];
 for(let n=1;n<=last;n++){const date=month+'-'+String(n).padStart(2,'0'),weekday=new Date(date+'T12:00:00Z').getUTCDay(),lessons=rows.filter(r=>r.date===date);
 const regular=(s.weeklyTimetable??[]).some(x=>x.active!==false&&x.weekday===weekday&&(x.target==='student:'+id||x.target==='group:'+st.group));
 all.push({date,day:n,weekday,lessons,regular,disabled:date>today||onVacation(s,date),present:lessons.some(r=>r.status==='present')});}
 return all;
}
// Only explicitly selected days are recorded. Reuse existing sessions, never bill a scheduled date twice.
// A date with no existing lesson is a past attendance-only entry, not a fake scheduled class.
export const attendanceCycle=status=>status==='present'?'absent':status==='absent'?'cancelled':'present';
export function markCalendarStatuses(s,id,entries,today=cairoDate()){
 const st=student(s,id);if(isPreviewStudent(st))throw Error('Test accounts are excluded from attendance.');
 const unique=new Map(entries),all=lessonRows(s,id,today),plan=[];
 for(const [date,status] of unique){
  if(!['present','absent','cancelled'].includes(status)||!validDate(date)||date>today||onVacation(s,date))throw Error('Select actual past or current lesson dates outside vacation.');
  const rows=all.filter(r=>r.date===date);
  if(rows.length>1)throw Error('Multiple lessons on '+date+'. Mark each lesson separately.');
  if(rows[0]?.sessionCancelled||rows[0]?.status==='vacation')throw Error('Restore the cancelled or paused lesson first.');
  if(rows[0]?.status===status)continue;
  plan.push({date,status,sid:rows[0]?.sessionId??null});
 }
 for(const p of plan){
  let sid=p.sid;
  if(!sid){
   // One shared past lesson for the whole group, so double, price and cancel apply to everyone.
   const same=s.sessions.filter(x=>x.historical&&x.date===p.date&&x.group===st.group);
   const shared=same.find(x=>x.scope==='group');
   if(shared){sid=shared.id;if(!shared.memberIds.includes(id))shared.memberIds.push(id);}
   else{
    const own=new Set(same.flatMap(x=>x.memberIds??[]));
    const mates=s.students.filter(x=>x.group===st.group&&x.active!==false&&!x.replacedBy&&!isPreviewStudent(x)&&!own.has(x.id)).map(x=>x.id);
    const memberIds=mates.includes(id)?mates:[...mates,id],group=memberIds.length>1||same.length>0;
    sid=uid();s.sessions.push({id:sid,title:'Past lesson',group:st.group,scope:group?'group':'individual',studentId:group?null:id,memberIds,date:p.date,time:'',duration:0,status:'planned',meetingUrl:'',shareLink:false,historical:true});
    // Take over what was already decided for this date (double or a special price).
    const made=s.sessions.at(-1);if(same[0]?.lessonUnits===2)made.lessonUnits=2;if(same[0]?.price!=null)made.price=same[0].price;
   }
  }
  if(p.status==='cancelled')cancelGroup(s,sid);else markDaily(s,sid,id,p.status);
 }
 return plan.length;
}
export function markCalendarDates(s,id,dates,today=cairoDate()){
 return markCalendarStatuses(s,id,dates.map(date=>[date,'present']),today);
}

// Payment frequency controls grouping of real attended lessons, never changes their charges.
// Blocks intentionally continue across calendar-month boundaries.
export function paymentBlocks(s,id,today=cairoDate(),finance=null){
 const f=finance??simpleFinance(s,id,today),present=f.unitRows,out=[];
 for(let i=0;i<present.length;i+=f.frequency){
  const rows=present.slice(i,i+f.frequency),key=rows.map(r=>r.unitKey).join('|');
  const total=rows.reduce((n,r)=>n+r.charge,0),paid=rows.reduce((n,r)=>n+r.allocated,0),remaining=total-paid;
  const payment=total===0?'Free':remaining===0?'Paid':paid>0?'Part paid':'Unpaid';
  const receipts=f.receipts.filter(p=>Array.isArray(p.blockSessionIds)&&p.blockSessionIds.join('|')===key);
  out.push({key,index:out.length+1,rows,total,paid,remaining,payment,target:f.frequency,complete:rows.length===f.frequency,receipts});
 }
 return out;
}
// One recorded receipt per actual block payment, linked to the precise attended lessons.
// Already-received money is never recorded again. The full amount can be edited for a partial payment.
export function recordBlockPayment(s,id,key,{amount,date},today=cairoDate()){
 const block=paymentBlocks(s,id,today).find(b=>b.key===key);
 if(!block||block.remaining<=0)throw Error('This group has already been paid or has changed. Reopen the table.');
 const v=Number(amount),value=Math.round(v*100);
 if(amount===''||!Number.isFinite(v)||value<=0||Math.abs(v*100-value)>1e-6||value>block.remaining||!validDate(date)||date>today)throw Error('Enter an actual received amount up to the unpaid amount, and a valid payment date.');
 const receipt={id:uid(),studentId:id,kind:'payment',amount:value,date,at:new Date().toISOString(),note:'Payment for lessons '+block.rows[0].date+' – '+block.rows.at(-1).date,blockSessionIds:block.rows.map(r=>r.unitKey)};
 const items=[];let left=value;
 for(const r of block.rows){const n=Math.min(left,r.remaining);if(n){items.push({id:uid(),studentId:id,sessionId:r.sessionId,unitIndex:r.unitIndex,paymentId:receipt.id,amount:n});left-=n;}}
 if(left)throw Error('Payment exceeds the unpaid group total.');
 s.ledger.push(receipt);(s.paymentAllocations??=[]).push(...items);return receipt;
}
