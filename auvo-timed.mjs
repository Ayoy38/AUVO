import {safeQuestion,gradeAttempt} from './auvo-written.mjs?v=31';
const cairo=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const MIN=60000, MAX_WINDOW=30*24*60, MAX_ATTEMPT=24*60;
export function cairoMillis(date,time){
 const target=date+' '+time,guess=Date.parse(date+'T'+time+':00Z');
 if(!Number.isFinite(guess))throw Error('Choose a valid exam date and time.');
 const valid=[];
 for(let h=-14;h<=14;h++){let ms=guess+h*3600000;const p=Object.fromEntries(cairo.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));if(p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute===target)valid.push(ms);}
 if(valid.length!==1)throw Error('That Cairo time is invalid or ambiguous. Choose another time.');
 return valid[0];
}
function whole(n,max,label){n=Number(n);if(!Number.isInteger(n)||n<1||n>max)throw Error(label+' must be between 1 and '+max+' minutes.');return n}
export function wall(ms){const p=Object.fromEntries(cairo.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute}}
function setWindow(a,start,end){const b=wall(start),c=wall(end);Object.assign(a,{startMs:start,endMs:end,durationMinutes:(end-start)/MIN,examDate:b.date,examTime:b.time,examEndDate:c.date,examEndTime:c.time});return a}
export function timedWindow(d){
 if(!d.examDate||!d.examTime)throw Error('Automatic exams need a date and time.');
 const start=cairoMillis(d.examDate,d.examTime);
 if(!d.examEndTime)throw Error('Choose the closing time.');
 const end=cairoMillis(d.examEndDate||d.examDate,d.examEndTime);
 whole((end-start)/MIN,MAX_WINDOW,'Availability');
 const attemptMinutes=whole(d.attemptMinutes??30,MAX_ATTEMPT,'Student attempt');
 if(attemptMinutes*MIN>end-start)throw Error('Student attempt time cannot exceed the availability window.');
 return {...setWindow({},start,end),timed:true,attemptMinutes};
}
export function timedExamDoc(a){return {openMs:a.startMs,closeMs:a.endMs,questions:a.questions.map(safeQuestion),questionIds:a.questions.map(q=>q.id)}}
export function policyFor(a,uid){
 if(a.timingPolicy)return a.timingPolicy; // student projection only
 const own=a.retakeGrants?.[uid];
 if(own)return own;
 return Number.isInteger(a.attemptMinutes)?{epoch:0,openMs:a.startMs,closeMs:a.endMs,minutes:a.attemptMinutes,keepAnswers:false}:null;
}
export function timedStatus(a,now,uid){const p=policyFor(a,uid);return now<(p?.openMs??a.startMs)?'upcoming':now>=(p?.closeMs??a.endMs)?'closed':'open'}
export function roundOf(v){return Number.isInteger(v?.epoch)?v.epoch:0}
export function sameRound(a,uid,v){return roundOf(v)===(policyFor(a,uid)?.epoch??0)}
export function personalDeadline(a,uid,v){
 const start=v?.startedAt?.toMillis?.()??v?.startedAt;
 if(Number.isFinite(start)&&Number.isSafeInteger(v?.windowCloseMs)&&Number.isInteger(v?.minutes))return Math.min(start+v.minutes*MIN,v.windowCloseMs);
 return a.legacyEndMs??a.endMs;
}
export function attemptDone(a,uid,v,now){return sameRound(a,uid,v)&&(v.final===true||(!a.cancelled&&now>=personalDeadline(a,uid,v)))}
export function gradeTimed(a,studentId,answers){return gradeAttempt(a,studentId,answers,true)}
export function changeTimedWindow(state,id,action,now,minutes=0,attemptMinutes=null){
 const a=state.assignments.find(x=>x.id===id&&x.timed&&x.published&&!x.cancelled&&!x.termArchiveId);
 if(!a||!Number.isSafeInteger(now))throw Error('Exam or verified time unavailable.');
 const duration=whole(minutes,MAX_WINDOW,'Availability');
 if(action==='open'){
  if(!a.attemptMinutes&&now>=a.startMs&&now<a.endMs)throw Error('This older exam is in progress. Extend its existing window or wait until it ends before switching to personal timers.');
  if(!a.attemptMinutes)a.legacyEndMs=a.endMs;
  a.attemptMinutes=whole(attemptMinutes??a.attemptMinutes??30,MAX_ATTEMPT,'Student attempt');
  if(a.attemptMinutes>duration)throw Error('Availability must be at least the student attempt duration.');
  setWindow(a,now,now+duration*MIN);
 }else if(action==='extend'){
  if(now>=a.endMs||now<a.startMs)throw Error('Use Open / reopen for a new availability window.');
  if(!a.attemptMinutes&&(a.endMs-a.startMs+duration*MIN)>180*MIN)throw Error('Existing fixed-window exams can extend up to 180 minutes. Use Open / reopen after it closes.');
  if(a.endMs-a.startMs+duration*MIN>MAX_WINDOW*MIN)throw Error('Availability cannot exceed 30 days.');
  setWindow(a,a.startMs,a.endMs+duration*MIN);
 }else throw Error('Invalid exam action.');
 return a;
}
export function grantRetake(s,id,studentId,now,availabilityMinutes,attemptMinutes,keepAnswers){
 const a=s.assignments.find(x=>x.id===id&&x.timed&&x.published&&!x.cancelled&&!x.termArchiveId),st=s.students.find(x=>x.id===studentId&&x.active!==false&&!x.replacedBy);
 if(!a||!st||!(Array.isArray(a.memberIds)?a.memberIds.includes(studentId):a.group===st.group)||!Number.isSafeInteger(now))throw Error('This student is not assigned the exam.');
 const w=whole(availabilityMinutes,MAX_WINDOW,'Availability'),m=whole(attemptMinutes,MAX_ATTEMPT,'Student attempt');
 if(m>w)throw Error('Availability must be at least the attempt duration.');
 const old=policyFor(a,studentId),epoch=(old?.epoch??0)+1;
 a.retakeGrants??={};a.retakeGrants[studentId]={epoch,openMs:now,closeMs:now+w*MIN,minutes:m,keepAnswers:!!keepAnswers};
 const removed=s.attempts.filter(t=>t.assignmentId===id&&t.studentId===studentId);
 s.retakeHistory??=[];
 for(const t of removed)s.retakeHistory.push({...t,id:t.id+'__superseded_'+epoch,supersededAt:now,previousAttemptId:t.id});
 s.attempts=s.attempts.filter(t=>t.assignmentId!==id||t.studentId!==studentId);
 return a.retakeGrants[studentId];
}
