import {isPreviewStudent} from './auvo-preview-account.mjs?v=24';
import {simpleFinance} from './auvo-payments-simple.mjs?v=24';
import {onVacation,vacationPaused} from './auvo-vacation.mjs?v=24';
import {uid,validateText} from './core.mjs?v=24';
import {cairoDate,members,monthSummary,sessionUnits} from './auvo-daily.mjs?v=24';
import {assignedTo} from './auvo-academic.mjs?v=24';

const validMonth=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const allocations=s=>s.paymentAllocations??[];
const receipts=(s,id)=>s.ledger.filter(e=>e.studentId===id&&e.kind==='payment'&&e.amount>0&&!s.ledger.some(r=>r.kind==='payment'&&r.reversalOf===e.id));
export function receiptCredit(s,id){
 return receipts(s,id).map(p=>({...p,available:p.amount-allocations(s).filter(a=>a.paymentId===p.id).reduce((n,a)=>n+a.amount,0)}));
}
export function paymentRows(s,id,month){
 if(!validMonth(month))throw Error('Choose a valid month.');
 return s.sessions.filter(x=>x.date.slice(0,7)===month&&(members(s,x).some(st=>st.id===id)||s.attendance.some(a=>a.studentId===id&&a.sessionId===x.id))).map(sess=>{
  const a=s.attendance.find(x=>x.studentId===id&&x.sessionId===sess.id),status=sess.status==='cancelled'?'cancelled':a?.status??'unmarked';
  const charge=s.ledger.filter(e=>e.studentId===id&&e.sessionId===sess.id&&e.kind==='charge').reduce((n,e)=>n+e.amount,0);
  const allocated=allocations(s).filter(x=>x.studentId===id&&x.sessionId===sess.id&&receipts(s,id).some(p=>p.id===x.paymentId)).reduce((n,x)=>n+x.amount,0);
  const remaining=Math.max(0,charge-allocated);
  const payment=status!=='present'||charge<=0?'No charge':remaining===0?'Paid':allocated>0?'Part paid':'Unpaid';
  return {sessionId:sess.id,units:sessionUnits(sess,a),date:sess.date,title:sess.title,status,charge,allocated,remaining,payment,free:!!a?.free};
 }).sort((a,b)=>b.date.localeCompare(a.date));
}
function sessionRow(s,id,sid){
 const sess=s.sessions.find(x=>x.id===sid);if(!sess)throw Error('Lesson not found.');
 const r=paymentRows(s,id,sess.date.slice(0,7)).find(x=>x.sessionId===sid);
 if(!r||r.status!=='present'||r.charge<=0)throw Error('Only attended chargeable lessons can be paid.');
 return r;
}
function cents(value){const n=Number(value);const c=Math.round(n*100);if(value===''||!Number.isFinite(n)||c<=0||c>100000000||Math.abs(n*100-c)>0.000001)throw Error('Enter a positive amount (up to two decimals).');return c;}
function paymentDate(d){const t=new Date(String(d)+'T12:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(+t)||t.toISOString().slice(0,10)!==d||d>cairoDate())throw Error('Choose a valid payment date, today or earlier.');return d;}
export function settleSessionPayment(s,id,sid,{method,amount,date}){
 const r=sessionRow(s,id,sid),value=cents(amount);
 if(value>r.remaining)throw Error('Amount exceeds the unpaid portion of this lesson.');
 const available=receiptCredit(s,id).filter(e=>e.available>0).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const added=[];
 if(method==='existing'){
  if(available.reduce((n,p)=>n+p.available,0)<value)throw Error('Not enough unassigned received payments.');
  let left=value;for(const p of available){const take=Math.min(p.available,left);if(take){added.push({id:uid(),studentId:id,sessionId:sid,paymentId:p.id,amount:take});left-=take;}if(!left)break;}
 }else if(method==='new'){
  const receipt={id:uid(),studentId:id,kind:'payment',amount:value,date:paymentDate(date),at:new Date().toISOString(),note:'Received for lesson '+r.date};
  s.ledger.push(receipt);added.push({id:uid(),studentId:id,sessionId:sid,paymentId:receipt.id,amount:value});
 }else throw Error('Choose an existing or new payment.');
 (s.paymentAllocations??=[]).push(...added);return added;
}
export function unassignSessionPayment(s,id,sid){
 const old=allocations(s).length;s.paymentAllocations=allocations(s).filter(a=>a.studentId!==id||a.sessionId!==sid);return old-s.paymentAllocations.length;
}
export function reverseReceipt(s,id,paymentId){
 const e=receipts(s,id).find(x=>x.id===paymentId);if(!e)throw Error('Payment is already reversed or unavailable.');
 // Explicit correction, not a refund action. Original record stays in the ledger.
 s.paymentAllocations=allocations(s).filter(a=>a.paymentId!==paymentId);
 s.ledger.push({id:uid(),studentId:id,kind:'payment',amount:-e.amount,date:e.date,at:new Date().toISOString(),reversalOf:e.id,note:'Payment entry reversed (recording correction)'});
}
export function studentFile(s,id,month){
 const st=s.students.find(x=>x.id===id);if(!st)throw Error('Student not found.');
 const rows=paymentRows(s,id,month),p=receiptCredit(s,id),units=simpleFinance(s,id).unitRows.filter(x=>x.date.startsWith(month)&&x.charge>0);
 return {student:st,month,rows,summary:monthSummary(s,id,month),present:rows.filter(x=>x.status==='present').reduce((n,x)=>n+x.units,0),absent:rows.filter(x=>x.status==='absent').reduce((n,x)=>n+x.units,0),cancelled:rows.filter(x=>x.status==='cancelled').length,unmarked:rows.filter(x=>x.status==='unmarked'&&x.date<=cairoDate()).length,paidLessons:units.filter(x=>x.remaining===0).length,unpaidLessons:units.filter(x=>x.remaining>0).length,receipts:p,unassigned:p.reduce((n,e)=>n+Math.max(0,e.available),0)};
}
export function teacherTodo(s,today=cairoDate()){
 const active=s.students.filter(x=>x.active!==false&&!isPreviewStudent(x));
 const unmarked=onVacation(s,today)?[]:s.sessions.filter(x=>!x.checklistSkipped?.attendance&&!vacationPaused(s,x)&&x.status!=='cancelled'&&!x.termArchiveId&&x.date<=today&&members(s,x).some(st=>!s.attendance.some(a=>a.sessionId===x.id&&a.studentId===st.id)));
 const books=onVacation(s,today)?0:s.assignments.filter(a=>a.published&&!a.cancelled&&a.mode==='book'&&a.dueDate&&a.dueDate<=today).reduce((n,a)=>n+active.filter(st=>assignedTo(a,st)&&!a.reviews?.[st.id]?.released).length,0);
 return {today:unmarked.filter(x=>x.date===today).length,past:unmarked.filter(x=>x.date<today).length,books,results:onVacation(s,today)?0:s.attempts.filter(x=>!x.published&&!x.termArchiveId&&!isPreviewStudent(s.students.find(st=>st.id===x.studentId))).length,receivable:active.filter(st=>monthSummary(s,st.id,today.slice(0,7)).closing>0).length,tasks:(s.teacherTodos??[]).filter(x=>!x.done)};
}
export function addTodo(s,text,due=''){
 if(due){const dt=new Date(due+'T12:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(+dt)||dt.toISOString().slice(0,10)!==due)throw Error('Choose a valid due date.');}
 const entry={id:uid(),text:validateText(text,180),due,done:false};(s.teacherTodos??=[]).push(entry);return entry;
}
export function toggleTodo(s,id){const item=(s.teacherTodos??[]).find(x=>x.id===id);if(!item)throw Error('Task not found.');item.done=!item.done;return item;}

// A private eight-session payment-cycle indicator, based on outstanding chargeable sessions.
// Existing general receipts are applied notionally oldest-first only for this warning, not written as allocations.
export function billingProgress(s,id,today=cairoDate(),target=8){
 const sessionById=new Map(s.sessions.filter(x=>x.date<=today&&x.status!=='cancelled').map(x=>[x.id,x]));
 const charges=new Map(),paid=new Map(),valid=new Set(receipts(s,id).map(x=>x.id));
 for(const e of s.ledger)if(e.studentId===id&&e.kind==='charge'&&sessionById.has(e.sessionId))charges.set(e.sessionId,(charges.get(e.sessionId)??0)+e.amount);
 for(const a of allocations(s))if(a.studentId===id&&valid.has(a.paymentId))paid.set(a.sessionId,(paid.get(a.sessionId)??0)+a.amount);
 const rows=s.attendance.filter(a=>a.studentId===id&&a.status==='present'&&sessionById.has(a.sessionId)).map(a=>({date:sessionById.get(a.sessionId).date,remaining:Math.max(0,(charges.get(a.sessionId)??0)-(paid.get(a.sessionId)??0))})).filter(x=>x.remaining>0).sort((a,b)=>a.date.localeCompare(b.date));
 const balance=monthSummary(s,id,today.slice(0,7)).closing;
 let credit=receiptCredit(s,id).reduce((n,r)=>n+Math.max(0,r.available),0);
 // Monthly adjustments and discounts may reduce the total outstanding account.
 const raw=rows.reduce((n,r)=>n+r.remaining,0);credit=Math.max(credit,raw-Math.max(0,balance));
 let count=0;for(const r of rows){const apply=Math.min(credit,r.remaining);credit-=apply;if(r.remaining>apply)count++;}
 if(balance<=0)count=0;
 return {count,target,ratio:Math.min(1,count/target),due:count>=target&&balance>0,beyond:Math.max(0,count-target),balance};
}

// Historical starting point. Never create a financial charge or a receipt from an estimated count.
// Count only sessions after the latest actual payment or manually recorded historical payment date.
function realDate(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;}
function previousDate(d){let dt=new Date(d+'T12:00:00Z');dt.setUTCDate(dt.getUTCDate()-1);return dt.toISOString().slice(0,10);}
function attendedDates(s,id,today=cairoDate()){
 const ds=new Map(s.sessions.filter(x=>x.status!=='cancelled'&&x.date<=today).map(x=>[x.id,x.date]));
 return s.attendance.filter(a=>a.studentId===id&&a.status==='present'&&ds.has(a.sessionId)).map(a=>({date:ds.get(a.sessionId),free:a.free===true})).sort((a,b)=>a.date.localeCompare(b.date));
}
export function startingRecordDefaults(s,id,today=cairoDate()){
 const st=s.students.find(x=>x.id===id);if(!st)throw Error('Student not found.');const prior=st.paymentStart??{};
 const latest=receiptCredit(s,id).filter(x=>realDate(x.date)&&x.date<=today).sort((a,b)=>b.date.localeCompare(a.date))[0]?.date??'';
 const earliest=attendedDates(s,id,today)[0]?.date;
 const lastPaidDate=prior.lastPaidDate??latest;
 const defaultThrough=earliest?previousDate(earliest):previousDate(today);
 return {lastPaidDate,throughDate:prior.throughDate??(lastPaidDate&&lastPaidDate>defaultThrough?lastPaidDate:defaultThrough),previousLessons:prior.previousLessons??0};
}
export function savePaymentStart(s,id,{lastPaidDate,throughDate,previousLessons},today=cairoDate()){
 const st=s.students.find(x=>x.id===id&&!x.replacedBy);if(!st)throw Error('Student not found.');
 lastPaidDate=String(lastPaidDate??'');throughDate=String(throughDate??'');const n=Number(previousLessons);
 if(lastPaidDate&&(!realDate(lastPaidDate)||lastPaidDate>today))throw Error('Choose a valid past payment date.');
 if(!realDate(throughDate)||throughDate>today||(lastPaidDate&&throughDate<lastPaidDate)||!Number.isInteger(n)||n<0||n>1000)throw Error('Check the starting count and cutoff date.');
 if(n>0&&attendedDates(s,id,today).some(a=>(!lastPaidDate||a.date>lastPaidDate)&&a.date<=throughDate))throw Error('The cutoff overlaps attendance already saved in AUVO. Set the cutoff before the first recorded lesson to avoid counting it twice.');
 st.paymentStart={lastPaidDate,throughDate,previousLessons:n};
 return st.paymentStart;
}
export function paymentCycle(s,id,today=cairoDate(),target=8){
 const st=s.students.find(x=>x.id===id);if(!st)throw Error('Student not found.');
 const opening=st.paymentStart??{},real=receiptCredit(s,id).filter(x=>realDate(x.date)&&x.date<=today).sort((a,b)=>b.date.localeCompare(a.date))[0];
 const lastDate=[opening.lastPaidDate||'',real?.date||''].sort().pop()||'';
 const useOpening=!!st.paymentStart&&(!real?.date||real.date<=(opening.lastPaidDate??''));
 const prior=useOpening?opening.previousLessons??0:0;
 // No count outside AUVO unless explicitly supplied by teacher. Same-date payment/lesson order cannot be inferred.
 const recorded=attendedDates(s,id,today).filter(a=>(!lastDate||a.date>lastDate)&&(!useOpening||!prior||a.date>opening.throughDate)).length;
 const free=attendedDates(s,id,today).filter(a=>a.free&&(!lastDate||a.date>lastDate)&&(!useOpening||!prior||a.date>opening.throughDate)).length;
 const count=prior+recorded,chargeable=Math.max(0,count-free),b=billingProgress(s,id,today,target),due=chargeable>=target||b.due;
 return {lastDate,amount:real?.date===lastDate?real.amount:null,prior,recorded,free,count,chargeable,target,ratio:Math.min(1,chargeable/target),due,beyond:Math.max(0,chargeable-target),outstanding:b.count,balance:b.balance,openingKnown:!!st.paymentStart};
}
