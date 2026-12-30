import {isWritten,validQuestion,assertRelease,maxMarks,needsWrittenReview} from './auvo-written.mjs?v=31';
import {uid} from './core.mjs?v=31';
import {assignedTo} from './auvo-academic.mjs?v=31';
import {cairoDate} from './auvo-daily.mjs?v=31';

export const quickFeedback=['Excellent work!','Well done!','Review the lesson.','Practice a little more.','Check your answers carefully.','Great improvement!'];
export const BANK_MAX=150;
const cleanQ=q=>{
 if(isWritten(q)){if(!validQuestion(q))throw Error('Review the written question and model answer first.');return {kind:'written',format:q.format,text:q.text.trim(),modelAnswer:q.modelAnswer.trim(),marks:Number(q.marks),options:[],answer:null,verified:true};}
 if(!validQuestion(q))throw Error('Review the complete question and answer first.');
 return {text:q.text.trim(),options:q.options.map(o=>o.trim()),answer:q.answer,verified:true,...(q.marks!=null&&q.marks!==''?{marks:maxMarks(q)}:{})};
};
export function saveQuestions(s,questions,topic=''){
 if(!questions?.length)throw Error('Select reviewed questions first.');
 const clean=questions.map(cleanQ), bank=s.questionBank??[];
 const signature=q=>JSON.stringify([q.text,q.options,q.answer,q.kind,q.format,q.modelAnswer,q.marks]);
 const known=new Set(bank.map(signature)), additions=[];
 for(const q of clean)if(!known.has(signature(q))){known.add(signature(q));additions.push({...q,id:uid(),topic:String(topic).trim().slice(0,100)});}
 if(bank.length+additions.length>BANK_MAX)throw Error('Question Bank is full. Remove unused entries first.');
 s.questionBank=[...bank,...additions];return additions.length;
}
export function importBank(s,ids,existing=[]){
 const items=(s.questionBank??[]).filter(q=>ids.includes(q.id));
 if(!items.length)throw Error('Select questions to add.');
 if(items.length+existing.length>100)throw Error('A draft supports up to 100 questions.');
 return items.map(q=>({...cleanQ(q),id:uid()}));
}
export function mistakeItems(s,studentId,now=Date.now()){
 const out=[];
 for(const t of [...(s.attempts??[])].reverse()){
  if(t.studentId!==studentId||t.termArchiveId||t.published!==true||needsWrittenReview(t)||!t.answers||typeof t.answers!=='object')continue;
  const a=s.assignments.find(x=>x.id===t.assignmentId);
  if(!a||a.cancelled||a.termArchiveId||a.mode==='book'||!Array.isArray(a.questions))continue;
  // Do not distribute answer keys while an exam can still be taken.
  if(a.type==='quiz'&&((a.timed&&(!Number.isFinite(a.endMs)||now<Math.max(a.endMs,a.retakeGrants?.[studentId]?.closeMs??0)))||(!a.timed&&(a.availability??'open')!=='closed')))continue;
  for(const q of a.questions){
   if(isWritten(q)||!q.verified||!Number.isInteger(q.answer)||q.answer<0||q.answer>=q.options?.length||t.answers[q.id]===q.answer)continue;
   // Don't invent mistakes for an old incomplete result. An explicit unanswered timed question is distinguishable only when saved answers exist.
   if(!Object.hasOwn(t.answers,q.id)||!Number.isInteger(t.answers[q.id])||t.answers[q.id]<0||t.answers[q.id]>=q.options.length)continue;
   out.push({id:t.id+'_'+q.id,title:a.title,text:q.text,options:[...q.options],answer:q.answer,chosen:t.answers[q.id]});
   if(out.length===60)return out;
  }
 }
 return out;
}
function actualDate(v){return typeof v==='number'&&Number.isFinite(v)&&v>0?cairoDate(new Date(v)):null;}
export function homeworkStreak(s,st,today=cairoDate()){
 const rows=[];
 for(const a of s.assignments??[]){
  if(a.termArchiveId||a.type!=='homework'||a.published!==true||a.cancelled||!assignedTo(a,st)||!/^\d{4}-\d{2}-\d{2}$/.test(a.dueDate??''))continue;
  let status='unknown';
  if(a.mode==='book'){
   const r=a.reviews?.[st.id]?.released??a.review;
   const meta=s.paperSubmissions?.[st.id]?.[a.id]??s.paperSubmissions?.[a.id];
   const date=actualDate(meta?.submittedAt??r?.submittedAt);
   if(r?.status==='late'||r?.status==='missing'||r?.status==='incomplete')status='missed';
   else if(date)status=date<=a.dueDate?'on-time':'missed';
  }else{
   const t=s.attempts.find(t=>t.studentId===st.id&&t.assignmentId===a.id);
   const date=actualDate(t?.submittedAt);
   if(date)status=date<=a.dueDate?'on-time':'missed';
  }
  if(a.dueDate<=today||status!=='unknown')rows.push({date:a.dueDate,id:a.id,status});
 }
 // Equal-date assignments count as a batch. Unknown timelines cannot fabricate a consecutive streak.
 rows.sort((a,b)=>b.date.localeCompare(a.date));let count=0;
 const dates=[...new Set(rows.map(r=>r.date))];
 for(const date of dates){const group=rows.filter(r=>r.date===date);if(group.some(r=>r.status!=='on-time'))break;count+=group.length;}
 return {count,unknown:rows.filter(r=>r.status==='unknown').length,verified:rows.filter(r=>r.status==='on-time').length};
}
export function setAttemptFeedback(s,id,feedback,release=false){
 const t=s.attempts.find(x=>x.id===id);if(!t)throw Error('Result unavailable.');
 const value=String(feedback??'').trim().slice(0,1000);t.feedbackDraft=value;
 if(release){assertRelease(t);t.feedback=value;t.published=true;}
 return t;
}

export function onlineDeliveryStatus(a,t,now=Date.now()){
 if(t){
  const actual=actualDate(t.submittedAt);
  if(a.type==='homework'&&a.dueDate)return actual?actual>a.dueDate?'Submitted late':'Submitted on time':'Submitted · Time not recorded';
  return 'Submitted';
 }
 if(a.type==='homework'&&a.dueDate&&cairoDate(new Date(now))>a.dueDate)return 'Not submitted · Missing';
 if(a.type==='quiz'&&(a.availability==='closed'||(a.timed&&Number.isFinite(a.endMs)&&now>=a.endMs)))return 'Not submitted · Closed';
 return 'Awaiting submission';
}
