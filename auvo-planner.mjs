import {uid} from './core.mjs';
import {cairoDate,members} from './auvo-daily.mjs';
import {dayOf,addDays} from './auvo-timetable.mjs';
import {assignedTo} from './auvo-academic.mjs';
import {selectedAudience} from './auvo-groups.mjs';
const validTime=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
export function addAvailability(s,{weekday,start,end}){
 weekday=Number(weekday);if(!Number.isInteger(weekday)||weekday<0||weekday>6||!validTime(start)||!validTime(end)||minute(end)<=minute(start))throw Error('Choose a valid day and time range.');
 if((s.availability??[]).some(x=>x.weekday===weekday&&minute(start)<minute(x.end)&&minute(x.start)<minute(end)))throw Error('Availability windows overlap. Remove or choose a different window.');
 const item={id:uid(),weekday,start,end};(s.availability??=[]).push(item);return item;
}
export function removeAvailability(s,id){s.availability=(s.availability??[]).filter(x=>x.id!==id);}
export function availabilityForDate(s,date){
 const windows=(s.availability??[]).filter(x=>x.weekday===dayOf(date)).sort((a,b)=>a.start.localeCompare(b.start));
 const booked=s.sessions.filter(x=>x.date===date&&x.status!=='cancelled').map(x=>({id:x.id,title:x.title,start:minute(x.time),end:minute(x.time)+x.duration}));
 for(const x of (s.weeklyTimetable??[]).filter(x=>x.active!==false&&x.start<=date&&x.weekday===dayOf(date))){const matched=s.sessions.some(z=>z.date===date&&(z.weeklySlotId===x.id||(z.time===x.time&&z.duration===x.duration&&(x.target.startsWith('group:')?z.scope!=='individual'&&z.group===x.target.slice(6):z.scope==='individual'&&z.studentId===x.target.slice(8)))));if(!matched)booked.push({id:x.id,title:x.title,start:minute(x.time),end:minute(x.time)+x.duration});}
 booked.sort((a,b)=>a.start-b.start);
 const free=[];
 for(const w of windows){let cursor=minute(w.start),end=minute(w.end);for(const b of booked){if(b.end<=cursor||b.start>=end)continue;if(b.start>cursor)free.push({start:time(cursor),end:time(Math.min(end,b.start)),minutes:Math.min(end,b.start)-cursor});cursor=Math.max(cursor,b.end);if(cursor>=end)break;}if(cursor<end)free.push({start:time(cursor),end:time(end),minutes:end-cursor});}
 return {windows,free:free.filter(x=>x.minutes>=5),booked:booked.map(b=>({...b,start:time(b.start),end:time(Math.min(b.end,1440))}))};
}
export function checkAvailableBooking(s,{date,time:start,duration,repeat},today=cairoDate()){
 if(date<today||!validTime(start)||!Number.isInteger(Number(duration))||Number(duration)<5||Number(repeat??1)!==1)throw Error('Choose a future/current single lesson during a free slot.');
 const end=minute(start)+Number(duration);
 if(!availabilityForDate(s,date).free.some(x=>minute(x.start)<=minute(start)&&end<=minute(x.end)))throw Error('This time is no longer available. Choose a green slot.');
}
export function sessionTarget(s,sess){return sess.scope==='individual'?'student:'+sess.studentId:'group:'+sess.group;}
function covers(s,a,sess){const eligible=members(s,sess).filter(st=>st.active!==false);return eligible.length>0&&eligible.every(st=>assignedTo(a,st));}
export function readiness(s,sess){
 const match=a=>a.published&&!a.cancelled&&covers(s,a,sess);
 const exam=s.assignments.some(a=>match(a)&&a.type==='quiz'&&(a.sessionId===sess.id||a.examDate===sess.date));
 const homework=s.assignments.some(a=>match(a)&&a.type==='homework'&&(a.sessionId===sess.id||String(a.createdAt??'').slice(0,10)===sess.date));
 return {exam:exam||!!sess.skipExam,homework:homework||!!sess.skipHomework,examSkipped:!!sess.skipExam,homeworkSkipped:!!sess.skipHomework};
}
export function prepAlerts(s,today=cairoDate()){
 return s.sessions.filter(x=>x.status!=='cancelled'&&x.date>=today&&x.date<=addDays(today,1)&&members(s,x).some(st=>st.active!==false)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).map(sess=>({sess,...readiness(s,sess)})).filter(x=>!x.exam||!x.homework);
}
export function togglePrepSkip(s,id,kind){const x=s.sessions.find(x=>x.id===id&&x.status!=='cancelled');if(!x||!['exam','homework'].includes(kind))throw Error('Lesson not available.');const k=kind==='exam'?'skipExam':'skipHomework';x[k]=!x[k];return x[k];}
export function assertSessionAudience(s,target,excluded,id){if(!id)return;const x=s.sessions.find(x=>x.id===id&&x.status!=='cancelled'),ids=selectedAudience(s,target,excluded??[]).map(st=>st.id);if(!x||!members(s,x).filter(st=>st.active!==false).every(st=>ids.includes(st.id)))throw Error('Choose all active students of this lesson.');}
export function linkAssignmentToSession(s,a,id){
 if(!id)return a;const x=s.sessions.find(x=>x.id===id&&x.status!=='cancelled');if(!x||!covers(s,a,x))throw Error('The assignment must include all active learners of this lesson.');a.sessionId=id;return a;
}
export function saveSessionEvaluations(s,id,values,shareIds=[],today=cairoDate()){
 const x=s.sessions.find(x=>x.id===id&&x.status!=='cancelled'&&x.date<=today);if(!x)throw Error('Choose a current or completed lesson.');
 const roster=members(s,x).filter(st=>s.attendance.some(a=>a.studentId===st.id&&a.sessionId===id&&a.status==='present'));
 if(Object.keys(values).some(k=>!roster.some(st=>st.id===k))||shareIds.some(k=>!roster.some(st=>st.id===k)))throw Error('Only present students can be evaluated.');
 const next={...(x.evaluations??{})};for(const st of roster){if(!Object.hasOwn(values,st.id))continue;const raw=String(values[st.id]??'').trim();if(!raw){delete next[st.id];continue;}const score=Number(raw);if(!Number.isFinite(score)||score<0||score>100||Math.abs(Math.round(score*10)-score*10)>1e-7)throw Error('Enter 0–100%, with up to one decimal place.');next[st.id]={score,shared:shareIds.includes(st.id)};}
 x.evaluations=next;return next;
}
export function bookReviewAlerts(s,today=cairoDate()){
 const rows=[];for(const a of s.assignments.filter(a=>a.published&&a.mode==='book'&&!a.cancelled)){
  for(const st of s.students.filter(st=>st.active!==false&&assignedTo(a,st))){
   const check=s.bookChecks?.[st.id]?.[a.id],r=a.reviews?.[st.id],draft=r?.draft,released=r?.released;
   if((check?.completed||(a.type==='quiz'?a.examDate:a.dueDate)<=today)&&(!draft||draft.status==='not-recorded'||!released||JSON.stringify(draft)!==JSON.stringify(released)||(['complete','incomplete','late'].includes(draft.status)&&draft.score===null&&!draft.noScore)))rows.push({assignmentId:a.id,studentId:st.id,student:st.name,title:a.title,completed:!!check?.completed,due:a.type==='quiz'?a.examDate:a.dueDate});
  }
 }
 return rows;
}
