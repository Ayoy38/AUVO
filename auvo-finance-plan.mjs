import {isPreviewStudent} from './auvo-preview-account.mjs?v=24';
import {uid} from './core.mjs';
import {cairoDate,sessionUnits} from './auvo-daily.mjs?v=29';
const validMonth=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const amountOk=n=>Number.isInteger(n)&&n>=0&&n<=100000000;
function monthOf(s,e){return (e.date??(e.sessionId?s.sessions.find(x=>x.id===e.sessionId)?.date:undefined)??(e.at?cairoDate(new Date(e.at)):'1970-01-01')).slice(0,7)}
function cents(d){const number=Number(d);if(d===''||!Number.isFinite(number)||number<0||Math.abs(number*100-Math.round(number*100))>0.000001)throw Error('Use a valid amount with up to two decimal places.');return Math.round(number*100)}
export function validateMonthlyPlan(s,d){
 if(!validMonth(d.month)||!s.students.some(st=>st.id===d.studentId&&!isPreviewStudent(st)))throw Error('Choose a valid student and month.');
 const expected=Number(d.expected),monthlyFee=cents(d.monthlyFee),deduction=cents(d.deduction),extraRate=cents(d.extraRate);
 if(!Number.isInteger(expected)||expected<1||expected>60||![monthlyFee,deduction,extraRate].every(amountOk))throw Error('Check the monthly amount, expected lessons and rates.');
 // Explicit, independently confirmed rates. No inferred rate or planned-session charge.
 return {studentId:d.studentId,month:d.month,expected,monthlyFee,deduction,extraRate};
}
export function savePlan(s,d){const p=validateMonthlyPlan(s,d);s.monthlyPlans??=[];const old=s.monthlyPlans.find(x=>x.studentId===p.studentId&&x.month===p.month);if(old)Object.assign(old,p);else s.monthlyPlans.push(p);return p}
export function planFor(s,id,month){return (s.monthlyPlans??[]).find(p=>p.studentId===id&&p.month===month)}
export function settlementPreview(s,id,month){
 const p=planFor(s,id,month);if(!p)throw Error('Set the monthly agreement first.');
 const completed=s.attendance.filter(a=>a.studentId===id&&a.status==='present'&&s.sessions.some(sess=>sess.id===a.sessionId&&sess.status!=='cancelled'&&sess.date.slice(0,7)===month&&sess.date<=cairoDate()));
 const count=items=>items.reduce((n,a)=>n+sessionUnits(s.sessions.find(x=>x.id===a.sessionId),a),0);const free=count(completed.filter(a=>a.free===true)),present=count(completed)-free;
 const missing=Math.max(0,p.expected-present),extras=Math.max(0,present-p.expected);
 // No confirmed chargeable attendance -> no tuition debt, regardless of the package fee.
 const target=present===0?0:Math.max(0,p.monthlyFee-missing*p.deduction)+extras*p.extraRate;
 const entries=s.ledger.filter(e=>e.studentId===id&&monthOf(s,e)===month);
 const accrued=entries.filter(e=>e.kind==='charge'||e.kind==='planSettlement').reduce((n,e)=>n+e.amount,0);
 const discounts=Math.max(0,-entries.filter(e=>e.kind==='discount').reduce((n,e)=>n+e.amount,0));
 return {...p,present,free,missing,extras,target,accrued,delta:target-accrued,discounts};
}
export function applySettlement(s,id,month){
 if(month>cairoDate().slice(0,7))throw Error('Future months cannot be settled.');
 const p=settlementPreview(s,id,month);
 if(p.delta===0)return false;
 const date=month===cairoDate().slice(0,7)?cairoDate():month+'-'+new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
 s.ledger.push({id:uid(),studentId:id,kind:'planSettlement',amount:p.delta,date,at:new Date().toISOString(),note:'Reviewed monthly agreement',settlement:{expected:p.expected,present:p.present,free:p.free,monthlyFee:p.monthlyFee,deduction:p.deduction,extraRate:p.extraRate,target:p.target}});
 return true;
}
export function addDiscount(s,id,month,raw,reason){
 if(!s.students.some(st=>st.id===id&&!isPreviewStudent(st))||!validMonth(month)||month>cairoDate().slice(0,7))throw Error('Choose a student and current/past month.');
 const amount=cents(raw),note=String(reason??'').trim();
 if(!amountOk(amount)||amount<=0||!note||note.length>160)throw Error('Enter a positive discount and reason.');
 const date=month===cairoDate().slice(0,7)?cairoDate():month+'-'+new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
 s.ledger.push({id:uid(),studentId:id,kind:'discount',amount:-amount,date,at:new Date().toISOString(),note});
}
export function reverseDiscount(s,id){
 const prior=s.ledger.find(e=>e.id===id&&e.kind==='discount'&&e.amount<0);
 if(!prior||s.ledger.some(e=>e.reversalOf===id))return false;
 s.ledger.push({id:uid(),studentId:prior.studentId,kind:'discount',amount:-prior.amount,date:prior.date,at:new Date().toISOString(),note:'Discount reversed: '+prior.note,reversalOf:id});return true;
}
export function setSessionFree(s,sid,studentId,free){
 const a=s.attendance.find(x=>x.sessionId===sid&&x.studentId===studentId&&x.status==='present'),sess=s.sessions.find(x=>x.id===sid);
 if(!a||!sess||sess.status==='cancelled'||isPreviewStudent(s.students.find(st=>st.id===studentId)))throw Error('Record present attendance before marking a lesson free.');
 if((a.free===true)===free)return false;
 const base=s.ledger.filter(e=>e.kind==='charge'&&e.studentId===studentId&&e.sessionId===sid).reduce((n,e)=>n+e.amount,0);
 const target=free?0:a.rate*sessionUnits(sess,a);
 if(!Number.isInteger(target)||target<0)throw Error('Original charge is not valid.');
 if(target!==base)s.ledger.push({id:uid(),studentId,sessionId:sid,kind:'charge',amount:target-base,date:sess.date,at:new Date().toISOString(),note:free?'Free lesson':'Free lesson reversed'});
 a.free=free;return true;
}
