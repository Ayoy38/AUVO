import {isPreviewStudent} from './auvo-preview-account.mjs?v=22';
import {vacationPaused} from './auvo-vacation.mjs?v=22';
import {uid,validateText} from './core.mjs?v=22';
import {cairoDate,meetingLink,members,markDaily} from './auvo-daily.mjs?v=22';

export const weekDays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function date(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Choose a valid starting date.');const v=new Date(s+'T12:00:00Z');if(!Number.isFinite(+v)||v.toISOString().slice(0,10)!==s)throw Error('Choose a valid date.');return s;}
export function addDays(s,n){const d=new Date(date(s)+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function dayOf(s){return new Date(date(s)+'T12:00:00Z').getUTCDay();}
const min=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
const overlap=(a,b)=>min(a.time)<min(b.time)+b.duration&&min(b.time)<min(a.time)+a.duration;
const slots=s=>s.weeklyTimetable??[];
const roster=(s,target)=>target.startsWith('group:')?s.students.filter(st=>st.active!==false&&!isPreviewStudent(st)&&st.group===target.slice(6)):target.startsWith('student:')?s.students.filter(st=>st.active!==false&&!isPreviewStudent(st)&&st.id===target.slice(8)):[];
export function slotLabel(s,slot){return slot.target.startsWith('group:')?slot.target.slice(6):s.students.find(st=>st.id===slot.target.slice(8))?.name??'Archived student';}
const targetMatches=(sess,slot)=>slot.target.startsWith('group:')?sess.scope!=='individual'&&sess.group===slot.target.slice(6):sess.scope==='individual'&&sess.studentId===slot.target.slice(8);
function protectedSession(s,sess){return s.attendance.some(a=>a.sessionId===sess.id)||s.ledger.some(a=>a.sessionId===sess.id)||sess.status==='cancelled'||Boolean(sess.lessonSummary||sess.nextLesson||sess.lessonPrivate);}
export function createWeeklySlot(s,data,today=cairoDate()){
 const title=validateText(data.title),target=String(data.target??''),weekday=Number(data.weekday),time=String(data.time??''),duration=Number(data.duration),start=date(data.start);
 if(!roster(s,target).length)throw Error('Choose an active student or group.');
 if(!Number.isInteger(weekday)||weekday<0||weekday>6)throw Error('Choose a weekday.');
 if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isInteger(duration)||duration<5||duration>360||min(time)+duration>1440)throw Error('Choose a valid time and duration on the same day.');
 if(start<today)throw Error('Start the weekly schedule today or later.');
 const link=meetingLink(data.link);
 const slot={id:uid(),title,target,weekday,time,duration,start,meetingUrl:link,shareLink:!!link&&!!data.shareLink,active:true};
 if(slots(s).some(x=>x.active!==false&&x.weekday===weekday&&overlap(x,slot)))throw Error('This time overlaps another weekly lesson. Choose a different time.');
 (s.weeklyTimetable??=[]).push(slot);
 return slot;
}
// Materialize a rolling 14-day window and missed dates while the template was active.
// Stable IDs and date/target matching prevent duplicate billing and duplicate sessions.
export function syncWeekly(s,today=cairoDate(),horizonDays=14){
 date(today);const end=addDays(today,horizonDays),conflicts=[];let created=0,changed=false;
 for(const slot of slots(s).filter(x=>x.active!==false)){
  const learners=roster(s,slot.target);
  if(!learners.length){for(const sess of s.sessions.filter(x=>x.weeklySlotId===slot.id&&x.date>=today&&!protectedSession(s,x))){if(sess.memberIds?.length){sess.memberIds=[];changed=true;}}continue;}
  const scope=slot.target.startsWith('group:')?'group':'individual',studentId=scope==='individual'?learners[0].id:null,group=scope==='group'?slot.target.slice(6):learners[0].group;
  const ids=learners.map(st=>st.id);
  let d=addDays(slot.start,(slot.weekday-dayOf(slot.start)+7)%7);
  for(;d<=end;d=addDays(d,7)){
   const id='weekly-'+slot.id+'-'+d,existing=s.sessions.find(x=>x.id===id);
   if(existing){
    // Future lessons reflect group membership changes until attendance is recorded.
    if(d>=today&&!protectedSession(s,existing)&&JSON.stringify(existing.memberIds)!==JSON.stringify(ids)){existing.memberIds=ids;changed=true;}
    continue;
   }
   const matches=s.sessions.find(x=>x.date===d&&targetMatches(x,slot)&&x.time===slot.time&&x.duration===slot.duration);
   if(matches)continue; // Existing manual/cancelled lesson remains the authoritative occurrence.
   const conflict=s.sessions.find(x=>x.date===d&&x.status!=='cancelled'&&overlap(x,slot));
   if(conflict){conflicts.push({date:d,title:slot.title,other:conflict.title});continue;}
   s.sessions.push({id,seriesId:slot.id,weeklySlotId:slot.id,title:slot.title,scope,group,studentId,date:d,time:slot.time,duration:slot.duration,memberIds:ids.slice(),meetingUrl:slot.meetingUrl,shareLink:slot.shareLink,status:'planned'});
   created++;changed=true;
  }
 }
 return {created,changed,conflicts};
}
export function stopWeekly(s,id,today=cairoDate()){
 const slot=slots(s).find(x=>x.id===id&&x.active!==false);if(!slot)throw Error('Weekly lesson not found.');
 slot.active=false;slot.stoppedOn=today;
 // Keep all past, today's, and recorded/cancelled lessons; only remove future untouched generated entries.
 s.sessions=s.sessions.filter(x=>x.weeklySlotId!==id||x.date<=today||protectedSession(s,x));
 return slot;
}
export function markRemainingPresent(s,sid,today=cairoDate()){
 const sess=s.sessions.find(x=>x.id===sid);
 if(!sess||vacationPaused(s,sess)||sess.status==='cancelled'||sess.date>today)throw Error('Choose a lesson that has taken place and is not paused.');
 let n=0;for(const st of members(s,sess)){if(!s.attendance.some(a=>a.sessionId===sid&&a.studentId===st.id)){markDaily(s,sid,st.id,'present');n++;}}return n;
}

export function saveLessonSummary(s,id,data,today=cairoDate()){
 const sess=s.sessions.find(x=>x.id===id);
 if(!sess||vacationPaused(s,sess)||sess.status==='cancelled'||sess.date>today)throw Error('Choose a completed or current lesson that is not paused.');
 const field=(v,max)=>{const t=String(v??'').trim();if(t.length>max)throw Error('Lesson notes are too long.');return t;};
 const lessonSummary=field(data.lessonSummary,1500),nextLesson=field(data.nextLesson,800),lessonPrivate=field(data.lessonPrivate,1000);
 Object.assign(sess,{lessonSummary,nextLesson,lessonPrivate,shareSummary:!!data.shareSummary&&!!lessonSummary});
 return sess;
}
export function previousLessonPlan(s,sess){
 const same=x=>sess.scope==='individual'?x.scope==='individual'&&x.studentId===sess.studentId:x.scope!=='individual'&&x.group===sess.group;
 return s.sessions.filter(x=>x.id!==sess.id&&same(x)&&x.status!=='cancelled'&&!x.termArchiveId&&x.nextLesson&&(x.date+' '+x.time)<(sess.date+' '+sess.time)).sort((a,b)=>(b.date+' '+b.time).localeCompare(a.date+' '+a.time))[0]??null;
}
