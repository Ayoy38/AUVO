import {onVacation} from './auvo-vacation.mjs?v=16';
// Private, device-local reminder state stores only IDs and a day, never titles or results.
const DAY=86400000;
export function dueReminders(s,studentId,today){
 if(onVacation(s,today))return [];
 const start=Date.parse(today+'T00:00:00Z');
 if(!Number.isFinite(start))return [];
 const out=[];
 for(const a of s.assignments??[]){
  if(!a.published||a.cancelled||a.submitted||(s.attempts??[]).some(t=>t.assignmentId===a.id&&t.studentId===studentId))continue;
  if(a.type==='quiz'&&a.examDate&&!onVacation(s,a.examDate)&&a.availability!=='closed'&&!a.review){
   const days=(Date.parse(a.examDate+'T00:00:00Z')-start)/DAY;
   if(days>=0&&days<=3)out.push({id:'exam:'+a.id+':'+a.examDate+':'+(a.examTime??''),kind:'exam',title:a.title,date:a.examDate,time:a.examTime??''});
  }
  if(a.type==='homework'&&a.dueDate&&a.dueDate<=today&&/^\d{4}-\d{2}-\d{2}$/.test(a.dueDate)&&!(a.mode==='book'&&(s.bookCompletion?.[a.id]===true||s.paperSubmissions?.[a.id]||['complete','late'].includes(a.review?.status)||s.bookChecksUnavailable))){
   out.push({id:'homework:'+a.id+':'+a.dueDate,kind:'homework',title:a.title,date:a.dueDate,dueToday:a.dueDate===today});
  }
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)));
}
export function newDueReminders(items,seen,today){
 const known=new Set(seen?.date===today&&Array.isArray(seen.ids)?seen.ids:[]);
 return items.filter(x=>!known.has(x.id));
}
export function recordDueReminders(items,seen,today){
 return {date:today,ids:[...new Set([...(seen?.date===today&&Array.isArray(seen.ids)?seen.ids:[]),...items.map(x=>x.id)])]};
}
