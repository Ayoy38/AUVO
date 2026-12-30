import {isWritten,maxMarks,needsWrittenReview} from './auvo-written.mjs?v=31';
import {assignedTo} from './auvo-academic.mjs?v=31';
export const REVIEW_VERSION=26;
export function closedForReview(a,now=0,uid){
 return a?.type==='quiz'&&a.published===true&&!a.cancelled&&!a.termArchiveId&&a.mode!=='book'&&(a.timed===true?Number.isFinite(a.endMs)&&Number.isFinite(now)&&now>=Math.max(a.endMs,a.retakeGrants?.[uid]?.closeMs??0):a.availability==='closed');
}
// The teacher's private result and the closed assignment are the only source of a review.
// Each question occurs once in the projection; My Mistakes filters these same records.
export function examReviewItems(s,student,now=0){
 if(!student?.id||student.active===false||student.replacedBy||student.removedAt)return [];
 const seen=new Set(),out=[];
 for(const t of [...(s.attempts??[])].reverse()){
  if(t.studentId!==student.id||t.published!==true||t.termArchiveId||needsWrittenReview(t)||seen.has(t.assignmentId))continue;
  const a=s.assignments.find(x=>x.id===t.assignmentId);
  if(!closedForReview(a,now,student.id)||!assignedTo(a,student)||!Array.isArray(a.questions))continue;
  const rows=[];
  for(const q of a.questions){
   if(!q?.verified||typeof q.text!=='string'||!q.text.trim())continue;
   const max=maxMarks(q);
   if(!Number.isFinite(max)||max<=0)continue;
   const answers=t.answers&&typeof t.answers==='object'&&!Array.isArray(t.answers)?t.answers:null;
   const answer=answers?.[q.id];
   let score=null,model,studentAnswer=null,unanswered=false;
   if(isWritten(q)){
    if(typeof q.modelAnswer!=='string'||!q.modelAnswer.trim()||t.writtenReviewed!==true)continue;
    model=q.modelAnswer;
    const g=t.writtenGrades?.find(g=>g.id===q.id);
    if(g&&typeof g.marks==='number'&&Number.isFinite(g.marks)&&g.marks>=0&&g.marks<=max)score=g.marks;
    if(typeof answer==='string'){studentAnswer=answer||null;unanswered=!answer.trim();}
    else if(t.timed===true&&answers&&!Object.hasOwn(answers,q.id))unanswered=true;
   }else{
    if(!Array.isArray(q.options)||!Number.isInteger(q.answer)||q.answer<0||q.answer>=q.options.length||typeof q.options[q.answer]!=='string')continue;
    model=q.options[q.answer];
    if(Number.isInteger(answer)&&answer>=0&&answer<q.options.length){studentAnswer=q.options[answer];score=answer===q.answer?max:0;}
    else if(t.timed===true&&answers&&!Object.hasOwn(answers,q.id)){score=0;unanswered=true;}
   }
   rows.push({id:q.id,text:q.text,model,studentAnswer,unanswered,score,max,...(isWritten(q)?{format:q.format}:{format:'Multiple choice / True or false'})});
  }
  if(!rows.length)continue;
  seen.add(a.id);
  out.push({id:a.id,title:a.title,date:a.examDate||a.createdAt?.slice(0,10)||'',questions:rows});
 }
 return out.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
export const partialReviewQuestions=items=>items.flatMap(a=>a.questions.filter(q=>typeof q.score==='number'&&q.score<q.max).map(q=>({...q,examId:a.id,title:a.title,date:a.date})));
export function awaitingReviewClock(s){
 const previous=Number.isFinite(s.reviewViewsAt)?s.reviewViewsAt:0;
 const published=new Set((s.attempts??[]).filter(t=>t.published===true&&!t.termArchiveId&&!needsWrittenReview(t)).map(t=>t.assignmentId));
 return (s.assignments??[]).filter(a=>a.timed===true&&a.type==='quiz'&&a.published===true&&!a.cancelled&&!a.termArchiveId&&published.has(a.id)).flatMap(a=>[a.endMs,...Object.values(a.retakeGrants??{}).map(g=>g.closeMs)]).filter(end=>Number.isFinite(end)&&end>previous);
}
export function reviewSyncDue(s,verifiedNow=0){return s.reviewViewsVersion!==REVIEW_VERSION||awaitingReviewClock(s).some(end=>end<=verifiedNow);}
