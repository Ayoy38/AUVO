import {isPreviewStudent} from './auvo-preview-account.mjs?v=24';
import {onVacation,vacationPaused} from './auvo-vacation.mjs?v=24';
import {uid,validateText} from './core.mjs?v=24';
export function cairoDate(t=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(t)}
function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Choose a date.');let d=new Date(s+'T12:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)throw Error('Choose a valid date.');return s}
function plusDays(s,n){let d=new Date(validDate(s)+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function validTime(s){if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s))throw Error('Choose valid time.');return s}
export function members(state,session){const ids=session.memberIds;return state.students.filter(st=>!isPreviewStudent(st)&&(Array.isArray(ids)?ids.includes(st.id):st.group===session.group))}
export function meetingLink(raw){if(!String(raw??'').trim())return '';let u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.href.length>1800)throw Error('Use a valid HTTPS meeting link.');return u.href}
export function addSeries(state,data){
 const title=validateText(data.title),date=validDate(data.date),time=validTime(data.time),duration=Number(data.duration),repeat=Number(data.repeat??1),lessonUnits=checkUnits(data.lessonUnits??1);
 if(!Number.isInteger(duration)||duration<5||duration>360)throw Error('Choose 5–360 minutes.');
 if(!Number.isInteger(repeat)||repeat<1||repeat>24)throw Error('Choose 1–24 weekly sessions.');
 const link=meetingLink(data.link),target=String(data.target||'');
 let learners,group,scope,targetId=null;
 if(target.startsWith('student:')){targetId=target.slice(8);learners=state.students.filter(s=>s.id===targetId&&s.active!==false&&!isPreviewStudent(s));group=learners[0]?.group;scope='individual'}
 else if(target.startsWith('group:')){group=target.slice(6);learners=state.students.filter(s=>s.group===group&&s.active!==false&&!isPreviewStudent(s));scope='group'}
 else throw Error('Choose a student or group.');
 if(!learners.length)throw Error('No active students in that selection.');
 const seriesId=uid(),memberIds=learners.map(s=>s.id),sessions=[];const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
 for(let i=0;i<repeat;i++){
  const on=plusDays(date,i*7);
  if(onVacation(state,on))throw Error('That date is during vacation. Choose another date.');
  if(state.sessions.some(s=>s.date===on&&minute(s.time)<minute(time)+duration&&minute(time)<minute(s.time)+s.duration&&s.status!=='cancelled'&&members(state,s).some(m=>memberIds.includes(m.id))))throw Error('An overlapping lesson starts at '+on+' '+time+'. Review scheduling before adding.');
  sessions.push({id:uid(),seriesId,title,group,scope,studentId:targetId,date:on,time,duration,memberIds,meetingUrl:link,status:'planned',shareLink:!!data.shareLink,lessonUnits})
 }
 state.sessions.push(...sessions);return sessions;
}
// A lesson date remains one session. Billing units may be one or two.
export function sessionUnits(sess,a=null){return [1,2].includes(a?.lessonUnits)?a.lessonUnits:sess?.lessonUnits===2?2:1;}
function checkUnits(value){const n=Number(value);if(![1,2].includes(n))throw Error('Choose Normal or Double session.');return n;}
function chargePlan(state,sess,a,units){
 const st=state.students.find(x=>x.id===a.studentId),base=state.ledger.filter(e=>e.kind==='charge'&&e.sessionId===sess.id&&e.studentId===a.studentId).reduce((n,e)=>n+e.amount,0);
 const rate=a.rate??(base>0?base/sessionUnits(sess,a):st?.rate);
 if(!Number.isInteger(rate)||rate<0)throw Error('Check the original lesson rate before changing this session.');
 const target=a.status==='present'&&a.free!==true&&sess.status!=='cancelled'?rate*units:0;
 return {a,rate,units,target,delta:target-base};
}
function applyUnitCharge(state,sess,plan){
 plan.a.rate=plan.rate;if(plan.delta)state.ledger.push({id:uid(),kind:'charge',sessionId:sess.id,studentId:plan.a.studentId,amount:plan.delta,date:sess.date,at:new Date().toISOString(),note:'Lesson unit correction'});
 // On correction, release allocations exceeding the new unit count/fee; never reverse or alter a receipt.
 if(plan.delta<0&&state.paymentAllocations){let room=plan.target;const others=state.paymentAllocations.filter(a=>a.studentId!==plan.a.studentId||a.sessionId!==sess.id),own=state.paymentAllocations.filter(a=>a.studentId===plan.a.studentId&&a.sessionId===sess.id).sort((a,b)=>Number(!!b.unitIndex)-Number(!!a.unitIndex));
  for(const a of own){if((a.unitIndex??1)>plan.units)continue;const amount=Math.min(room,a.amount);if(amount>0)others.push({...a,amount});room-=amount;}state.paymentAllocations=others;
 }
}
export function setSessionUnits(state,sid,value){
 const n=checkUnits(value),sess=state.sessions.find(x=>x.id===sid&&x.status!=='cancelled');if(!sess)throw Error('Lesson not available.');
 if(sessionUnits(sess)===n)return false;
 const plans=state.attendance.filter(a=>a.sessionId===sid&&a.status==='present'&&!isPreviewStudent(state.students.find(st=>st.id===a.studentId))&&![1,2].includes(a.lessonUnits)).map(a=>chargePlan(state,sess,a,n));
 sess.lessonUnits=n;for(const p of plans)applyUnitCharge(state,sess,p);return true;
}
export function setStudentSessionUnits(state,sid,id,value){
 const n=checkUnits(value),sess=state.sessions.find(x=>x.id===sid&&x.status!=='cancelled'),a=state.attendance.find(x=>x.sessionId===sid&&x.studentId===id&&x.status==='present');
 if(!sess||!a||isPreviewStudent(state.students.find(st=>st.id===id)))throw Error('Mark a real student’s attendance first.');
 if(sessionUnits(sess,a)===n)return false;
 const plan=chargePlan(state,sess,a,n);
 if(n===sessionUnits(sess))delete a.lessonUnits;else a.lessonUnits=n;
 applyUnitCharge(state,sess,plan);return true;
}
export function markDaily(state,sid,studentId,status){
 if(!['present','absent','cancelled'].includes(status))throw Error('Invalid attendance.');
 const sess=state.sessions.find(s=>s.id===sid),st=state.students.find(s=>s.id===studentId);
 if(!sess||!st||isPreviewStudent(st)||!members(state,sess).some(x=>x.id===studentId))throw Error('Not in this lesson.');
 if(vacationPaused(state,sess))throw Error('Lesson paused for vacation. Resume vacation first.');
 if(sess.status==='cancelled'&&status!=='cancelled')throw Error('Restore the cancelled lesson first.');
 const old=state.attendance.find(x=>x.sessionId===sid&&x.studentId===studentId);if(old?.status===status)return false;
 const base=state.ledger.filter(x=>x.kind==='charge'&&x.sessionId===sid&&x.studentId===studentId).reduce((a,x)=>a+x.amount,0);
 const own=old?.baseRate??old?.rate??st.rate,rate=sess.price!=null&&st.rate!==0?sess.price:old?.rate??st.rate,target=status==='present'&&old?.free!==true?rate*sessionUnits(sess,old):0;
 if(target!==base)state.ledger.push({id:uid(),kind:'charge',sessionId:sid,studentId,amount:target-base,date:sess.date,at:new Date().toISOString()});
 const mark=old??{sessionId:sid,studentId};Object.assign(mark,{status,rate});if(sess.price!=null)mark.baseRate=own;if(!old)state.attendance.push(mark);
 // A correction removes the lesson charge and releases assigned credit, never deletes money received.
 if(status!=='present'&&state.paymentAllocations)state.paymentAllocations=state.paymentAllocations.filter(a=>a.studentId!==studentId||a.sessionId!==sid);
 return true;
}
export function cancelDaily(state,sid){const s=state.sessions.find(x=>x.id===sid);if(!s)throw Error('Session not found.');if(s.status==='cancelled')return false;for(const st of members(state,s))markDaily(state,sid,st.id,'cancelled');s.status='cancelled';s.shareLink=false;return true}
export function restoreDaily(state,sid){const s=state.sessions.find(x=>x.id===sid);if(!s||s.status!=='cancelled')throw Error('Session not cancelled.');s.status='planned';return true}
export function editStudent(state,id,data){const st=state.students.find(x=>x.id===id);if(!st)throw Error('Student not found.');const name=validateText(data.name),group=validateText(data.group),grade=validateText(data.grade),rate=Number(data.rate);if(!Number.isInteger(rate)||rate<0||rate>10000000)throw Error('Enter a valid rate.');Object.assign(st,{name,group,grade,rate});return st}
export function datedPayment(state,id,amount,date){
 if(!state.students.some(x=>x.id===id&&!isPreviewStudent(x))||!Number.isInteger(amount)||amount<=0||amount>100000000)throw Error('Enter a valid payment.');
 state.ledger.push({id:uid(),kind:'payment',studentId:id,amount,date:validDate(date),at:new Date().toISOString()})
}
function ledgerDate(state,e){return e.date??(e.sessionId?state.sessions.find(s=>s.id===e.sessionId)?.date:undefined)??(e.at?cairoDate(new Date(e.at)):'1970-01-01')}
export function monthSummary(state,id,month){if(!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month))throw Error('Choose a valid month.');if(isPreviewStudent(state.students.find(x=>x.id===id)))return {opening:0,charges:0,paid:0,closing:0,attended:0};let opening=0,charges=0,paid=0;for(const e of state.ledger){if(e.studentId!==id)continue;const d=ledgerDate(state,e).slice(0,7),value=e.kind==='payment'?-e.amount:e.amount;if(d<month)opening+=value;else if(d===month){if(e.kind==='payment')paid+=e.amount;else charges+=e.amount}}
 const attended=state.attendance.filter(a=>a.studentId===id&&a.status==='present'&&state.sessions.find(s=>s.id===a.sessionId)?.date.slice(0,7)===month).reduce((n,a)=>n+sessionUnits(state.sessions.find(s=>s.id===a.sessionId),a),0);
 return {opening,charges,paid,closing:opening+charges-paid,attended};
}
