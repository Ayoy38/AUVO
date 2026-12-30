import {safeQuestion,validatedTotalMarks} from './auvo-written.mjs?v=31';
import {selectedAudience,audienceOptions,groupNames} from './auvo-groups.mjs?v=31';
import {timedWindow,policyFor,wall} from './auvo-timed.mjs?v=31';
import {uid,validateText,publishAssignment} from './core.mjs?v=31';
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const optional=(v,max)=>{v=String(v??'').trim();if(v.length>max)throw Error('Text is too long.');return v};
export function academicMembers(s,target,excludedIds=[]){return selectedAudience(s,target,excludedIds)}
export function assignedTo(a,st){return Array.isArray(a.memberIds)?a.memberIds.includes(st.id):a.group===st.group}
const multiAudience=d=>d&&typeof d==='object'&&(Object.hasOwn(d,'groupTargets')||Object.hasOwn(d,'extraStudentIds'));
export function examAudienceOptions(s,d){
 if(!multiAudience(d))return audienceOptions(s,d?.target||'group:'+d?.group);
 const groups=Array.isArray(d.groupTargets)?d.groupTargets:[],extras=Array.isArray(d.extraStudentIds)?d.extraStudentIds:[];
 return [...new Map(s.students.filter(st=>st.active!==false&&!st.replacedBy&&(groups.includes(st.group)||extras.includes(st.id))).map(st=>[st.id,st])).values()];
}
export function examAudience(s,d){
 if(!multiAudience(d))return selectedAudience(s,d?.target||'group:'+d?.group,d?.excludedIds??[]);
 const groups=d.groupTargets??[],extras=d.extraStudentIds??[],excluded=d.excludedIds??[];
 const knownGroups=groupNames(s);
 if(!Array.isArray(groups)||groups.some(g=>typeof g!=='string'||!knownGroups.includes(g))||!Array.isArray(extras)||extras.some(id=>typeof id!=='string'||!s.students.some(st=>st.id===id&&st.active!==false&&!st.replacedBy)))throw Error('The selection changed. Choose the groups or individual recipients again.');
 const all=examAudienceOptions(s,d);
 if(!Array.isArray(excluded)||excluded.some(id=>typeof id!=='string'||!all.some(st=>st.id===id)))throw Error('The exclusions changed. Choose the recipients again.');
 const list=all.filter(st=>!excluded.includes(st.id));
 if(!list.length)throw Error('Choose at least one active recipient.');
 return list;
}
export function targetInfo(s,target,excludedIds=[]){
 if(typeof target==='string'){const list=academicMembers(s,target,excludedIds);return {memberIds:list.map(st=>st.id),group:list[0].group,targetLabel:target.startsWith('student:')?list[0].name:list[0].group,audienceGroups:target.startsWith('group:')?[target.slice(6)]:[]};}
 const d=target,list=examAudience(s,d);
 if(!multiAudience(d))return targetInfo(s,d.target||'group:'+d.group,d.excludedIds??[]);
 const groups=[...new Set(d.groupTargets??[])].filter(g=>list.some(st=>st.group===g));
 const extras=list.filter(st=>!groups.includes(st.group));
 const label=[...groups,...(extras.length===1?[extras[0].name]:extras.length?[extras.length+' individual learners']:[])].join(' + ');
 return {memberIds:list.map(st=>st.id),group:list[0].group,targetLabel:label,audienceGroups:groups};
}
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
 const info=targetInfo(s,d);
 const dueDate=optional(d.dueDate,10),examDate=optional(d.examDate,10),examTime=optional(d.examTime,5),instructions=optional(d.instructions,2000);
 if(d.type==='homework'&&dueDate&&!dateOk(dueDate))throw Error('Choose a valid due date.');
 if(d.type==='quiz'&&((examDate&&!dateOk(examDate))||(examTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(examTime))||(examDate&&!examTime)||(!examDate&&examTime)))throw Error('Choose both exam date and time, or leave both empty.');
 if(d.questions.length>100)throw Error('Use at most 100 questions.');
 const totalMarks=validatedTotalMarks(d.totalMarks),window=d.type==='quiz'&&d.timed?timedWindow(d):{};
 const item=publishAssignment(s,{...d,group:info.group});
 Object.assign(item,info,window,...(totalMarks===null?[]:[{totalMarks}]),{mode:'online',instructions,dueDate:d.type==='homework'?dueDate:'',examDate:d.type==='quiz'?examDate:'',examTime:d.type==='quiz'?examTime:'',availability:d.type==='quiz'&&examDate?'upcoming':'open'});
 return item;
}
export function changeExamAvailability(s,id,value){
 const a=s.assignments.find(a=>a.id===id&&a.type==='quiz'&&a.published);
 if(!a||a.timed||!['open','closed'].includes(value))throw Error('Exam unavailable.');
 if(value==='closed'&&(a.availability??'open')!=='open')throw Error('Open the exam first.');
 a.availability=value;
}
export function safeAcademic(a,student){
 const meta={id:a.id,title:a.title,type:a.type,mode:a.mode??'online',instructions:a.instructions??'',dueDate:a.dueDate??'',examDate:a.examDate??'',examTime:a.examTime??'',availability:a.availability??'open',createdAt:a.createdAt??'',...(a.totalMarks!=null?{totalMarks:a.totalMarks}:{}),...(a.examEndTime?{examEndDate:a.examEndDate??a.examDate,examEndTime:a.examEndTime}:{})};
 if(a.timed){const timingPolicy=policyFor(a,student.id);return {...meta,timed:true,startMs:timingPolicy?.openMs??a.startMs,endMs:timingPolicy?.closeMs??a.endMs,durationMinutes:timingPolicy?.minutes??a.durationMinutes,...(timingPolicy?{timingPolicy,examDate:wall(timingPolicy.openMs).date,examTime:wall(timingPolicy.openMs).time,examEndDate:wall(timingPolicy.closeMs).date,examEndTime:wall(timingPolicy.closeMs).time}:{}),...(a.legacyEndMs!=null?{legacyEndMs:a.legacyEndMs}:{}),questions:[]};}
 if(a.mode==='book'){
  const r=a.reviews?.[student.id]?.released;
  return {...meta,book:a.book,chapter:a.chapter,pages:a.pages,review:r?{status:r.status,score:r.score,max:r.max,feedback:r.feedback,...(r.submittedAt?{submittedAt:r.submittedAt}:{})}:null,questions:[]};
 }
 // The Firestore submission rules require questionIds; omit it completely when unavailable.
 if(meta.availability!=='open')return {...meta,questions:[]};
 if(!a.questions.length||a.questions.length>100)return null;
 const questions=a.questions.map(safeQuestion);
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
