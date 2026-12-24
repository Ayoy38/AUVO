import {selectedAudience} from './auvo-groups.mjs';
import {timedWindow} from './auvo-timed.mjs';
import {uid,validateText,publishAssignment} from './core.mjs';
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const optional=(v,max)=>{v=String(v??'').trim();if(v.length>max)throw Error('Text is too long.');return v};
export function academicMembers(s,target,excludedIds=[]){return selectedAudience(s,target,excludedIds)}
export function assignedTo(a,st){return Array.isArray(a.memberIds)?a.memberIds.includes(st.id):a.group===st.group}
export function targetInfo(s,target,excludedIds=[]){let list=academicMembers(s,target,excludedIds);return {memberIds:list.map(st=>st.id),group:list[0].group,targetLabel:target.startsWith('student:')?list[0].name:list[0].group}}
export function createBookHomework(s,d){
 const info=targetInfo(s,d.target,d.excludedIds??[]),title=validateText(d.title),book=validateText(d.book),chapter=optional(d.chapter,160),pages=validateText(d.pages,100),instructions=optional(d.instructions,2000);
 if(!dateOk(d.dueDate))throw Error('Choose a valid due date.');
 const item={...info,id:uid(),title,type:'homework',mode:'book',book,chapter,pages,instructions,dueDate:d.dueDate,createdAt:new Date().toISOString(),published:true,questions:[],reviews:{}};
 s.assignments.push(item);return item;
}
export function createPaperAssessment(s,d){
 if(!dateOk(d.examDate))throw Error('Choose a valid assessment date.');
 const a=createBookHomework(s,{...d,book:d.book||'Paper assessment',pages:d.pages||'—',dueDate:d.examDate});
 a.type='quiz';a.examDate=d.examDate;a.examTime='';a.dueDate='';return a;
}
export function saveBookReview(s,id,stId,d){
 const a=s.assignments.find(a=>a.id===id&&a.mode==='book'),st=s.students.find(st=>st.id===stId);
 if(!a||!st||!assignedTo(a,st))throw Error('Student is not assigned this homework.');
 if(!['complete','incomplete','late','missing','not-recorded'].includes(d.status))throw Error('Choose a status.');
 const scored=d.score!==''||d.max!=='';
 const score=scored?Number(d.score):null,max=scored?Number(d.max):null;
 if(scored&&(d.score===''||d.max===''||!Number.isFinite(score)||!Number.isFinite(max)||max<=0||max>1000||score<0||score>max))throw Error('Enter a score between zero and the maximum, or leave both blank.');
 const submittedAt=s.paperSubmissions?.[stId]?.[id]?.submittedAt??a.reviews?.[stId]?.draft?.submittedAt??a.reviews?.[stId]?.released?.submittedAt;
 const r={status:d.status,score,max,feedback:optional(d.feedback,600),...(d.noScore?{noScore:true}:{}),...(Number.isFinite(submittedAt)&&submittedAt>0?{submittedAt}:{})};
 a.reviews??={};a.reviews[stId]={...a.reviews[stId],draft:r};
 if(d.release)a.reviews[stId].released={...r};
 return r;
}
export function publishOnline(s,d){
 const info=targetInfo(s,d.target||'group:'+d.group,d.excludedIds??[]);
 const dueDate=optional(d.dueDate,10),examDate=optional(d.examDate,10),examTime=optional(d.examTime,5),instructions=optional(d.instructions,2000);
 if(d.type==='homework'&&dueDate&&!dateOk(dueDate))throw Error('Choose a valid due date.');
 if(d.type==='quiz'&&((examDate&&!dateOk(examDate))||(examTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(examTime))||(examDate&&!examTime)||(!examDate&&examTime)))throw Error('Choose both exam date and time, or leave both empty.');
 if(d.questions.length>100)throw Error('Use at most 100 questions.');
 const window=d.type==='quiz'&&d.timed?timedWindow(d):{};
 const item=publishAssignment(s,{...d,group:info.group});
 Object.assign(item,info,window,{mode:'online',instructions,dueDate:d.type==='homework'?dueDate:'',examDate:d.type==='quiz'?examDate:'',examTime:d.type==='quiz'?examTime:'',availability:d.type==='quiz'&&examDate?'upcoming':'open'});
 return item;
}
export function changeExamAvailability(s,id,value){
 const a=s.assignments.find(a=>a.id===id&&a.type==='quiz'&&a.published);
 if(!a||a.timed||!['open','closed'].includes(value))throw Error('Exam unavailable.');
 if(value==='closed'&&(a.availability??'open')!=='open')throw Error('Open the exam first.');
 a.availability=value;
}
export function safeAcademic(a,student){
 const meta={id:a.id,title:a.title,type:a.type,mode:a.mode??'online',instructions:a.instructions??'',dueDate:a.dueDate??'',examDate:a.examDate??'',examTime:a.examTime??'',availability:a.availability??'open',createdAt:a.createdAt??''};
 if(a.timed)return {...meta,timed:true,startMs:a.startMs,endMs:a.endMs,durationMinutes:a.durationMinutes,questions:[]};
 if(a.mode==='book'){
  const r=a.reviews?.[student.id]?.released;
  return {...meta,book:a.book,chapter:a.chapter,pages:a.pages,review:r?{status:r.status,score:r.score,max:r.max,feedback:r.feedback,...(r.submittedAt?{submittedAt:r.submittedAt}:{})}:null,questions:[]};
 }
 // The Firestore submission rules require questionIds; omit it completely when unavailable.
 if(meta.availability!=='open')return {...meta,questions:[]};
 if(!a.questions.length||a.questions.length>100)return null;
 const questions=a.questions.map(q=>({id:q.id,text:q.text,options:q.options.slice()}));
 return {...meta,questions,questionIds:questions.map(q=>q.id)};
}

/** Reversible cancellation: remove student access immediately, retain original questions and results. */
export function cancelExam(s,id,cancelled=true){
 const a=s.assignments.find(x=>x.id===id&&x.type==='quiz');
 if(!a)throw Error('Exam not found.');
 if(cancelled){
  if(a.cancelled)return a;
  a.cancelled=true;a.published=false;a.cancelledAt=new Date().toISOString();
 }else{
  if(!a.cancelled)return a;
  a.cancelled=false;a.published=true;delete a.cancelledAt;
 }
 return a;
}
